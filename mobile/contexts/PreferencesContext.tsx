/**
 * ============================================================================
 * [STATE MANAGEMENT - QUẢN LÝ CẤU HÌNH TRỢ NĂNG NGƯỜI CAO TUỔI (PREFERENCES)]
 * ============================================================================
 * Context này chịu trách nhiệm:
 *  1. Quản lý trạng thái toàn cục về:
 *     - fontScale: Hệ số phóng to cỡ chữ (1.0 chuẩn, 1.30 lớn, 1.45 rất lớn).
 *     - ttsRate: Tốc độ đọc to giọng nói tiếng Việt (0.75 chậm, 0.85 vừa, 1.0 bình thường).
 *  2. Lưu trữ cấu hình vào SecureStore để giữ nguyên cài đặt khi mở lại ứng dụng.
 *  3. Cung cấp hàm `fs(baseSize)` để mọi component tự động co giãn kích thước chữ.
 */

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Khóa định danh lưu trong bộ nhớ an toàn của điện thoại
const FONT_SCALE_KEY = 'mediread_font_scale';
const TTS_RATE_KEY = 'mediread_tts_rate';

// Định nghĩa kiểu dữ liệu cho Preferences Context
interface PreferencesContextType {
  fontScale: number; // 1.0 (chuẩn - 100%), 1.30 (lớn - 130%), 1.45 (rất lớn - 145%)
  ttsRate: number;   // Tốc độ giọng đọc Text-to-Speech: 0.75, 0.85, 1.0
  setFontScale: (scale: number) => void; // Hàm cập nhật cỡ chữ
  setTtsRate: (rate: number) => void;     // Hàm cập nhật tốc độ đọc
  fs: (baseSize: number) => number;       // Hàm tính toán kích thước chữ động
}

/**
 * Hàm tính toán kích cỡ chữ thực tế dựa trên hệ số phóng to:
 * - Để người già dễ đọc nhất: Mức 100% được tự động nâng lên ~1.25x so với app thường.
 * - Mức 130% tăng lên ~1.45x.
 * - Mức 145% tăng lên ~1.65x.
 */
const computeScaledSize = (baseSize: number, scale: number): number => {
  let multiplier = 1.25;
  if (scale >= 1.40) {
    multiplier = 1.65;
  } else if (scale >= 1.20) {
    multiplier = 1.45;
  } else {
    multiplier = 1.25;
  }
  return Math.round(baseSize * multiplier * 10) / 10;
};

// Khởi tạo Context với các giá trị mặc định ban đầu
const PreferencesContext = createContext<PreferencesContextType>({
  fontScale: 1.0,
  ttsRate: 0.85,
  setFontScale: () => {},
  setTtsRate: () => {},
  fs: (size: number) => size,
});

/**
 * Provider bao bọc toàn bộ ứng dụng, truyền trạng thái Preferences xuống các màn hình
 */
export const PreferencesProvider = ({ children }: { children: ReactNode }) => {
  // State quản lý hệ số phóng to phông chữ (Mặc định 1.0)
  const [fontScale, setFontScaleState] = useState<number>(1.0);
  // State quản lý tốc độ giọng đọc (Mặc định 0.85 - chậm rãi, rõ ràng cho các cụ)
  const [ttsRate, setTtsRateState] = useState<number>(0.85);

  // Tự động khôi phục cấu hình người dùng đã lưu từ SecureStore khi khởi động app
  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS !== 'web') {
          const [savedScale, savedRate] = await Promise.all([
            SecureStore.getItemAsync(FONT_SCALE_KEY),
            SecureStore.getItemAsync(TTS_RATE_KEY),
          ]);
          if (savedScale) {
            const parsed = parseFloat(savedScale);
            if ([1.0, 1.25, 1.3, 1.30, 1.45].includes(parsed)) {
              setFontScaleState(parsed === 1.25 ? 1.30 : parsed);
            }
          }
          if (savedRate) {
            const parsedRate = parseFloat(savedRate);
            if (!isNaN(parsedRate) && parsedRate >= 0.5 && parsedRate <= 1.5) {
              setTtsRateState(parsedRate);
            }
          }
        }
      } catch {
        // Bỏ qua lỗi đọc bộ nhớ nếu có sự cố
      }
    })();
  }, []);

  // Cập nhật cỡ chữ mới và lưu vĩnh viễn vào thiết bị
  const setFontScale = useCallback((scale: number) => {
    setFontScaleState(scale);
    try {
      if (Platform.OS !== 'web') {
        SecureStore.setItemAsync(FONT_SCALE_KEY, String(scale));
      }
    } catch {}
  }, []);

  // Cập nhật tốc độ đọc TTS mới và lưu vĩnh viễn vào thiết bị
  const setTtsRate = useCallback((rate: number) => {
    setTtsRateState(rate);
    try {
      if (Platform.OS !== 'web') {
        SecureStore.setItemAsync(TTS_RATE_KEY, String(rate));
      }
    } catch {}
  }, []);

  // Hàm tính toán kích cỡ font động được ghi nhớ (memoized) qua useCallback
  const fs = useCallback(
    (baseSize: number) => computeScaledSize(baseSize, fontScale),
    [fontScale]
  );

  return (
    <PreferencesContext.Provider value={{ fontScale, ttsRate, setFontScale, setTtsRate, fs }}>
      {children}
    </PreferencesContext.Provider>
  );
};

// Hook tiện ích để các component con gọi dùng: const { fontScale, fs, setFontScale } = usePreferences();
export const usePreferences = () => useContext(PreferencesContext);
