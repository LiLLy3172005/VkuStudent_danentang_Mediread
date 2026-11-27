/**
 * ============================================================================
 * [STATE MANAGEMENT - QUẢN LÝ TRẠNG THÁI XÁC THỰC NGƯỜI DÙNG (AUTH CONTEXT)]
 * ============================================================================
 * Context này quản lý trạng thái phiên đăng nhập toàn cục của ứng dụng:
 *  - Thông tin người dùng hiện tại (user: Profile).
 *  - Phân quyền vai trò người dùng (Role: 'patient' - Bệnh nhân, 'caregiver' - Người chăm sóc).
 *  - Mã thông báo bảo mật JWT Token (token).
 *  - Trạng thái đang tải dữ liệu (loading).
 *  - Các hành động: Đăng nhập (login), Đăng ký (register), Đăng xuất (logout), Cập nhật hồ sơ (refreshProfile).
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api } from '../services/api';
import { Profile } from '../types';

// Định nghĩa giao diện các thuộc tính và hàm của AuthContext
interface AuthContextType {
  user: Profile | null;     // Thông tin hồ sơ người dùng đăng nhập
  token: string | null;     // Chuỗi JWT Bearer token
  loading: boolean;         // Trạng thái đang tải xác thực ban đầu
  login: (payload: { user_id?: string; phone?: string; password?: string }) => Promise<void>;
  register: (payload: { full_name: string; phone?: string; password: string; birth_year?: number; sex?: string; role?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

// Khởi tạo Context với các giá trị rỗng mặc định
const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  refreshProfile: async () => {},
});

/**
 * Provider bao bọc các màn hình, cung cấp thông tin người dùng cho toàn ứng dụng
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  // State lưu trữ hồ sơ người dùng
  const [user, setUser] = useState<Profile | null>(null);
  // State lưu trữ mã token xác thực
  const [token, setToken] = useState<string | null>(null);
  // State cờ báo đang tải dữ liệu khi khởi động app
  const [loading, setLoading] = useState<boolean>(true);

  /**
   * Khởi tạo xác thực khi mở ứng dụng:
   * Đọc token đã lưu trong SecureStore, nếu có token thì gọi API /me để lấy thông tin hồ sơ
   */
  const initAuth = async () => {
    try {
      const savedToken = await api.initToken();
      if (savedToken) {
        setToken(savedToken);
        const me = await api.getMe();
        setUser(me);
      } else {
        setToken(null);
        setUser(null);
      }
    } catch (e) {
      console.warn('Init auth failed:', e);
      await api.clearToken();
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  // Chạy 1 lần duy nhất khi ứng dụng vừa được bật
  useEffect(() => {
    initAuth();
  }, []);

  /**
   * Xử lý Đăng nhập: Gọi API backend, lưu token và cập nhật hồ sơ người dùng vào state
   */
  const login = async (payload: { user_id?: string; phone?: string; password?: string }) => {
    setLoading(true);
    try {
      const res = await api.login(payload);
      setToken(res.access_token);
      setUser(res.profile);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Xử lý Đăng ký tài khoản mới: Tạo tài khoản, tự động đăng nhập và cập nhật state
   */
  const register = async (payload: { full_name: string; phone?: string; password: string; birth_year?: number; sex?: string; role?: string }) => {
    setLoading(true);
    try {
      const res = await api.register(payload);
      setToken(res.access_token);
      setUser(res.profile);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Xử lý Đăng xuất: Xóa sạch token khỏi SecureStore và đưa state về null
   */
  const logout = async () => {
    await api.clearToken();
    setToken(null);
    setUser(null);
  };

  /**
   * Tải lại thông tin hồ sơ mới nhất từ backend (ví dụ sau khi sửa tên, đổi số điện thoại)
   */
  const refreshProfile = async () => {
    try {
      const me = await api.getMe();
      setUser(me);
    } catch {}
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

// Hook tiện ích để lấy thông tin người dùng: const { user, logout } = useAuth();
export const useAuth = () => useContext(AuthContext);
