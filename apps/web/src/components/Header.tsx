/**
 * ============================================================================
 * COMPONENT: Header (Web Presentation Layer & Accessibility Toolbar)
 * ============================================================================
 * Mục đích:
 * - Thanh điều hướng đầu trang (Navigation Header) của ứng dụng Web.
 * - Tích hợp thanh công cụ Trợ Năng (Accessibility Toolbar) cố định ở vị trí dễ thấy:
 *   + Nút tăng / giảm cỡ chữ tức thì (A- / A+) từ 90% đến 145%.
 *   + Nút bật / tắt và chỉ báo trạng thái phát giọng đọc TTS ('Đang đọc...', 'Bật', 'Tắt').
 * - Menu điều hướng phân luồng trực quan cho bệnh nhân và người chăm sóc.
 * - Hiển thị trạng thái đăng nhập, vai trò (Người bệnh / Chăm sóc) và nút đăng xuất.
 */

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Camera,
  History,
  TrendingUp,
  Clock,
  Users,
  Settings,
  Volume2,
  ZoomIn,
  ZoomOut,
  HeartPulse,
  UserCheck,
  LogOut,
  Pill,
  Sparkles,
  Bot,
} from 'lucide-react';
import { useElderlyPreferences } from './ElderlyPreferencesContext';
import { api } from '../lib/api';
import { UserProfile } from '../lib/types';

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  
  // Trích xuất State trợ năng từ Context (fontScale, ttsEnabled,...)
  const { fontScale, setFontScale, ttsEnabled, setTtsEnabled, stopSpeech, isSpeaking } = useElderlyPreferences();
  // Trạng thái tài khoản người dùng hiện tại
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  // Khi chuyển trang (pathname thay đổi), làm mới thông tin người dùng từ LocalStorage
  useEffect(() => {
    const user = api.getCurrentUser();
    setCurrentUser(user);
  }, [pathname]);

  // Xử lý đăng xuất tài khoản
  const handleLogout = () => {
    if (confirm('Bác hoặc bạn có chắc muốn đăng xuất tài khoản này?')) {
      api.logout();
      setCurrentUser(null);
      router.push('/login');
    }
  };

  // Danh sách các liên kết chức năng chính trên thanh menu
  const navLinks = [
    { href: '/', label: 'Trang chủ', icon: HeartPulse },
    { href: '/scan', label: 'Quét phiếu', icon: Camera },
    { href: '/ai-chat', label: 'Bác Sĩ AI', icon: Sparkles },
    { href: '/history', label: 'Lịch sử', icon: History },
    { href: '/trends', label: 'Xu hướng', icon: TrendingUp },
    { href: '/medications', label: 'Lịch thuốc', icon: Clock },
    { href: '/care', label: 'Người thân', icon: Users },
    { href: '/settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-50 w-full bg-white border-b border-[#DDEEEB] shadow-sm overflow-x-clip">
      {/* 1. Thanh banner trợ năng trên cùng (Accessibility Top Banner) */}
      <div className="w-full bg-[#073F46] text-white px-4 sm:px-6 py-2 text-xs sm:text-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 min-w-0">
          {/* Thông điệp thương hiệu */}
          <div className="flex items-center gap-2 font-medium min-w-0 flex-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <span className="truncate">
              MediRead AI — Trợ lý y tế thông minh & Lịch uống thuốc cho người cao tuổi
            </span>
          </div>

          {/* Cụm công cụ điều khiển nhanh cỡ chữ và giọng đọc */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Bộ điều khiển tăng giảm cỡ chữ A- và A+ */}
            <div className="flex items-center gap-1 bg-white/10 px-2 py-1 rounded-lg whitespace-nowrap">
              <span className="text-xs text-emerald-100 mr-1 hidden md:inline">Cỡ chữ:</span>
              <button
                type="button"
                onClick={() => setFontScale(Math.max(0.9, Number((fontScale - 0.1).toFixed(2))))}
                className="px-1.5 py-1 hover:bg-white/20 rounded flex items-center justify-center text-xs font-bold transition"
                title="Giảm cỡ chữ"
              >
                <ZoomOut className="w-3.5 h-3.5 mr-0.5 shrink-0" /> A-
              </button>
              <span className="text-xs font-bold px-1 min-w-[40px] text-center">
                {Math.round(fontScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setFontScale(Math.min(1.45, Number((fontScale + 0.1).toFixed(2))))}
                className="px-1.5 py-1 hover:bg-white/20 rounded flex items-center justify-center text-xs font-bold transition"
                title="Tăng cỡ chữ"
              >
                <ZoomIn className="w-3.5 h-3.5 mr-0.5 shrink-0" /> A+
              </button>
            </div>

            {/* Nút bật/tắt đọc màn hình */}
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeech();
                setTtsEnabled(!ttsEnabled);
              }}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                ttsEnabled ? 'bg-emerald-600 text-white' : 'bg-white/10 text-gray-300'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{ttsEnabled ? (isSpeaking ? 'Đang đọc...' : 'Giọng đọc: Bật') : 'Giọng đọc: Tắt'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Thanh điều hướng chính (Main Navbar) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between gap-2 xl:gap-3 min-h-[68px] py-2 min-w-0">
          {/* Logo ứng dụng & biểu tượng nhịp tim */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#073F46] to-[#0B6B73] flex items-center justify-center text-white shadow-md group-hover:scale-105 transition shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div className="flex flex-col justify-center">
              <span className="text-lg sm:text-xl font-black text-[#073F46] tracking-tight leading-none whitespace-nowrap">
                MediRead <span className="text-[#0B6B73]">AI</span>
              </span>
              <span className="text-[11px] text-[#5B6B77] font-medium leading-tight mt-0.5 hidden 2xl:block whitespace-nowrap">
                Đọc đơn thuốc & Phiếu xét nghiệm
              </span>
            </div>
          </Link>

          {/* Danh mục menu trên màn hình máy tính để bàn (Desktop >= xl) */}
          <nav className="hidden xl:flex items-center gap-0.5 flex-1 min-w-0 justify-center overflow-x-auto no-scrollbar">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-xl font-bold transition text-[13px] whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#DDEEEB] text-[#073F46] border border-[#0B6B73]/20 shadow-sm'
                      : 'text-[#5B6B77] hover:text-[#0B6B73] hover:bg-[#F2F8F7]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#0B6B73]' : 'text-[#8A8A8A]'}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Khu vực trạng thái tài khoản & đăng nhập */}
          <div className="flex items-center gap-1.5 pl-2.5 border-l border-gray-200 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/login"
                  className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-gray-50 transition"
                  title="Nhấp để đổi tài khoản"
                >
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#073F46] to-[#0B6B73] text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                    {currentUser.full_name?.charAt(0) || 'U'}
                  </div>
                  <div className="hidden md:flex flex-col items-start justify-center min-w-0">
                    <span className="text-xs font-bold text-[#073F46] leading-tight truncate max-w-[115px]">
                      {currentUser.full_name}
                    </span>
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 mt-0.5 rounded bg-[#DDEEEB] text-[#073F46] leading-none whitespace-nowrap">
                      {currentUser.role === 'caregiver' ? 'Chăm sóc' : 'Người bệnh'}
                    </span>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 text-gray-400 hover:text-rose-600 rounded-lg transition shrink-0"
                  title="Đăng xuất"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="flex items-center gap-1.5 bg-[#0B6B73] text-white px-3 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm hover:bg-[#073F46] transition whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Đăng nhập / Đăng ký</span>
                <span className="sm:hidden">Tài khoản</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 3. Menu cuộn ngang phụ trợ cho màn hình di động & máy tính bảng (< xl) */}
      <div className="xl:hidden border-t border-[#DDEEEB]/70 bg-[#F8FAFA]">
        <nav className="max-w-7xl mx-auto px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold transition text-xs sm:text-sm whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#073F46] text-white shadow-sm'
                    : 'bg-white text-[#5B6B77] border border-[#DDEEEB] hover:text-[#0B6B73]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-300' : 'text-[#8A8A8A]'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
