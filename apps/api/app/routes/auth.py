"""
MediRead AI - Authentication & User Registration Routes
Direct integration with Supabase Auth & PostgreSQL Profiles with fallback for local evaluation.
"""

import re
import uuid
import bcrypt
from typing import Optional, List
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
import logging

from app.auth import (
    get_current_user,
    AuthenticatedUser,
    create_access_token,
    DEMO_PATIENT_UUID,
    DEMO_CAREGIVER_UUID,
)
from app.services.supabase_service import db_service
from app.config import settings
from app.security import limiter

logger = logging.getLogger("mediread.auth")
router = APIRouter(prefix="/api/v1/auth", tags=["Auth"])


class AccountSummary(BaseModel):
    id: str
    full_name: str
    role: str
    sex: Optional[str] = None
    birth_year: Optional[int] = None


class LoginRequest(BaseModel):
    user_id: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    role: str = Field("patient", pattern="^(patient|caregiver)$")


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    phone: Optional[str] = None
    email: Optional[str] = None
    password: str = Field(..., min_length=6)
    role: str = Field("patient", pattern="^(patient|caregiver)$")
    sex: str = Field("nam", pattern="^(nam|nu|other)$")
    birth_year: Optional[int] = Field(None, ge=1900, le=2100)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict
    profile: Optional[dict] = None


DEMO_ENVS = ("development", "local", "test")


def _is_demo_mode() -> bool:
    return settings.APP_ENV.lower() in DEMO_ENVS


def _credentials_table_available() -> bool:
    """Check if user_credentials table exists (cached per process life)."""
    if not (db_service.is_connected() and db_service._client):
        return False
    try:
        db_service._client.table("user_credentials").select("user_id").limit(1).execute()
        return True
    except Exception:
        return False


@router.get("/accounts", response_model=List[AccountSummary])
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def list_available_accounts(
    request: Request,
    authorization: Optional[str] = Header(None),
):
    """
    Returns accounts accessible to the caller.
    In production (outside demo mode), requires a valid Bearer JWT and returns ONLY
    the authenticated user's own profile plus accepted care-linked profiles.
    """
    current_user: Optional[AuthenticatedUser] = None
    if not _is_demo_mode():
        current_user = get_current_user(authorization)

    if db_service.is_connected() and db_service._client:
        try:
            if current_user is not None:
                allowed_ids = {str(current_user.id)}
                links = await db_service.get_care_links(current_user.id)
                for link in links:
                    if link.get("status") == "accepted":
                        if link.get("patient_id"):
                            allowed_ids.add(str(link["patient_id"]))
                        if link.get("caregiver_id"):
                            allowed_ids.add(str(link["caregiver_id"]))
                res = (
                    db_service._client.table("profiles")
                    .select("*")
                    .in_("id", list(allowed_ids))
                    .order("role")
                    .execute()
                )
            else:
                res = db_service._client.table("profiles").select("*").order("role").execute()
            if res.data:
                return [
                    AccountSummary(
                        id=p["id"],
                        full_name=p.get("full_name") or ("Bệnh nhân" if p.get("role") == "patient" else "Người chăm sóc"),
                        role=p.get("role", "patient"),
                        sex=p.get("sex"),
                        birth_year=p.get("birth_year"),
                    )
                    for p in res.data
                ]
        except Exception as exc:
            logger.warning("Could not fetch accounts from Supabase: %s", exc)

    if not _is_demo_mode():
        return []

    return [
        AccountSummary(
            id=str(DEMO_PATIENT_UUID),
            full_name="Bác Trần Văn Minh (Tài khoản mẫu Bệnh nhân)",
            role="patient",
            sex="nam",
            birth_year=1954,
        ),
        AccountSummary(
            id=str(DEMO_CAREGIVER_UUID),
            full_name="Trần Minh Tuấn (Tài khoản mẫu Người chăm sóc)",
            role="caregiver",
            sex="nam",
            birth_year=1986,
        ),
    ]


@router.post("/login", response_model=LoginResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def login(request: Request, req: LoginRequest):
    """
    Log in via direct user_id (1-tap evaluation), or via phone/email with password.
    """
    target_uuid = None
    user_name = None
    user_role = req.role
    user_email = req.email or (f"{req.phone.replace(' ', '')}@mediread.ai" if req.phone else None)
    user_sex = None
    user_birth_year = None

    # Case 1: Direct user_id selection (1-tap login from accounts list - demo mode only)
    if req.user_id:
        if not _is_demo_mode():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Đăng nhập không cần mật khẩu không được phép ở môi trường production.",
            )
        try:
            target_uuid = uuid.UUID(req.user_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid_user_id")

        if db_service.is_connected() and db_service._client:
            try:
                prof = db_service._client.table("profiles").select("*").eq("id", str(target_uuid)).limit(1).execute()
                if prof.data:
                    p = prof.data[0]
                    user_name = p.get("full_name")
                    user_role = p.get("role", user_role)
                    user_sex = p.get("sex")
                    user_birth_year = p.get("birth_year")
            except Exception as exc:
                logger.warning("Lookup profile failed: %s", exc)

    # Case 2: Logging in via phone or email – password verification required
    if not target_uuid and (req.phone or req.email):
        if not req.password or not req.password.strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Vui lòng nhập mật khẩu.",
            )
        if not (db_service.is_connected() and db_service._client):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Không thể xác thực tài khoản lúc này.",
            )
        clean_phone = (req.phone or "").replace(" ", "").strip()
        try:
            cred_res = db_service._client.table("user_credentials").select("*").eq(
                "phone", clean_phone
            ).limit(1).execute()

            if cred_res.data:
                cred = cred_res.data[0]
                stored_hash = cred.get("password_hash", "")

                if not stored_hash or not bcrypt.checkpw(req.password.encode(), stored_hash.encode()):
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Mật khẩu không chính xác.",
                    )
                target_uuid = uuid.UUID(cred["user_id"])

                # Fetch profile for this user
                try:
                    prof = db_service._client.table("profiles").select("*").eq("id", str(target_uuid)).limit(1).execute()
                    if prof.data:
                        p = prof.data[0]
                        user_name = p.get("full_name")
                        user_role = p.get("role", user_role)
                        user_sex = p.get("sex")
                        user_birth_year = p.get("birth_year")
                except Exception as exc:
                    logger.warning("Profile fetch after cred check failed: %s", exc)
            else:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Số điện thoại chưa được đăng ký. Vui lòng đăng ký tài khoản mới.",
                )

        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("user_credentials lookup error: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Không thể xác thực tài khoản lúc này.",
            )

    # Fallback to deterministic default UUID only when in demo mode
    if not target_uuid:
        if not _is_demo_mode():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Vui lòng đăng nhập bằng số điện thoại và mật khẩu hợp lệ.",
            )
        target_uuid = DEMO_CAREGIVER_UUID if req.role == "caregiver" else DEMO_PATIENT_UUID

    if not user_name:
        if str(target_uuid) == str(DEMO_CAREGIVER_UUID) or user_role == "caregiver":
            user_name = "Trần Minh Tuấn (Con trai)"
            user_role = "caregiver"
        else:
            user_name = "Bác Trần Văn Minh (Bệnh nhân)"
            user_role = "patient"

    if not user_email:
        user_email = f"user_{str(target_uuid)[:8]}@mediread.ai"

    token = create_access_token(
        user_id=target_uuid,
        email=user_email,
        role=user_role,
    )

    user_obj = {
        "id": str(target_uuid),
        "full_name": user_name,
        "role": user_role,
        "email": user_email,
        "sex": user_sex,
        "birth_year": user_birth_year,
    }
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user=user_obj,
        profile=user_obj,
    )


@router.post("/register", response_model=LoginResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def register(request: Request, req: RegisterRequest):
    """
    Registers a new patient or caregiver directly into Supabase Auth & public.profiles.
    Password is validated, hashed with bcrypt, and stored securely in user_credentials.
    """
    clean_name = req.full_name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Vui lòng nhập họ và tên.")

    clean_password = req.password.strip()
    if len(clean_password) < 6:
        raise HTTPException(status_code=400, detail="Mật khẩu phải có tối thiểu 6 ký tự.")

    clean_phone = (req.phone or "").replace(" ", "").strip()
    phone_slug = re.sub(r"[^0-9a-zA-Z]", "", clean_phone)
    email = (req.email or "").strip() or (
        f"{phone_slug}@mediread.ai" if phone_slug else f"user_{uuid.uuid4().hex[:8]}@mediread.ai"
    )

    # Hash password with bcrypt
    password_hash = bcrypt.hashpw(clean_password.encode(), bcrypt.gensalt()).decode()

    user_uuid = None

    # Supabase must be connected to register real users (never fabricate UUID or mint token on failure)
    if not (db_service.is_connected() and db_service._client):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Hệ thống cơ sở dữ liệu chưa sẵn sàng. Không thể đăng ký tài khoản lúc này.",
        )

    if clean_phone:
        try:
            existing_cred = db_service._client.table("user_credentials").select("user_id").eq("phone", clean_phone).limit(1).execute()
            if existing_cred.data:
                raise HTTPException(status_code=400, detail="Số điện thoại này đã được đăng ký. Vui lòng đăng nhập.")
        except HTTPException:
            raise
        except Exception as exc:
            logger.error("Failed to check existing phone credentials: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Không thể kiểm tra thông tin đăng ký lúc này.",
            )

    try:
        # 1. Create Supabase Auth user via Admin API
        auth_res = db_service._client.auth.admin.create_user({
            "email": email,
            "email_confirm": True,
            "user_metadata": {
                "full_name": clean_name,
                "role": req.role,
            },
        })
        if not auth_res or not auth_res.user:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Không thể tạo tài khoản người dùng trên hệ thống xác thực.",
            )
        user_uuid = uuid.UUID(auth_res.user.id)

        # 2. Update profile fields (sex, birth_year, role)
        db_service._client.table("profiles").upsert({
            "id": str(user_uuid),
            "full_name": clean_name,
            "sex": req.sex,
            "birth_year": req.birth_year,
            "role": req.role,
        }).execute()

        # 3. Store bcrypt hash in user_credentials (required when phone is provided)
        if clean_phone:
            db_service._client.table("user_credentials").upsert({
                "user_id": str(user_uuid),
                "phone": clean_phone,
                "password_hash": password_hash,
            }).execute()
            logger.info("Stored password hash for user %s in user_credentials", user_uuid)

        logger.info("Successfully registered user %s (%s) in Supabase", clean_name, user_uuid)
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Supabase user registration error: %s", exc)
        # Best-effort rollback of partially created auth user
        if user_uuid:
            try:
                db_service._client.table("profiles").delete().eq("id", str(user_uuid)).execute()
            except Exception:
                pass
            try:
                db_service._client.auth.admin.delete_user(str(user_uuid))
            except Exception:
                pass
        err_msg = str(exc).lower()
        if "already been registered" in err_msg or "already exists" in err_msg or "duplicate" in err_msg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Số điện thoại hoặc email này đã được đăng ký. Vui lòng đăng nhập.",
            )
        if "invalid" in err_msg and "email" in err_msg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Số điện thoại hoặc email không hợp lệ. Vui lòng kiểm tra lại.",
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Đăng ký tài khoản thất bại. Vui lòng thử lại sau.",
        )

    token = create_access_token(
        user_id=user_uuid,
        email=email,
        role=req.role,
    )

    user_obj = {
        "id": str(user_uuid),
        "full_name": clean_name,
        "role": req.role,
        "sex": req.sex,
        "birth_year": req.birth_year,
        "email": email,
    }
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user=user_obj,
        profile=user_obj,
    )


@router.get("/me")
async def get_me(current_user: AuthenticatedUser = Depends(get_current_user)):
    """Returns profile for currently authenticated user."""
    profile_data = {
        "id": str(current_user.id),
        "email": current_user.email,
        "role": current_user.role,
        "full_name": "Người dùng MediRead",
    }

    if db_service.is_connected() and db_service._client:
        try:
            p = db_service._client.table("profiles").select("*").eq("id", str(current_user.id)).limit(1).execute()
            if p.data:
                profile_data.update(p.data[0])
        except Exception as exc:
            logger.warning("Failed to fetch full profile: %s", exc)

        try:
            cred = db_service._client.table("user_credentials").select("phone").eq("user_id", str(current_user.id)).limit(1).execute()
            if cred.data and cred.data[0].get("phone"):
                profile_data["phone"] = cred.data[0]["phone"]
        except Exception as exc:
            logger.warning("Failed to fetch phone credential: %s", exc)

    return profile_data


@router.delete("/accounts/{account_id}")
async def delete_account_route(
    account_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Deletes only the authenticated user's own account / profile."""
    if str(current_user.id) != str(account_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có thể xóa tài khoản của chính mình.",
        )
    try:
        await db_service.delete_user_account(current_user.id, account_id)
        return {"message": "Đã xóa tài khoản thành công.", "id": str(account_id)}
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        )
    except Exception as exc:
        logger.error("Failed to delete account %s: %s", account_id, exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Không thể xóa tài khoản: {exc}",
        )
