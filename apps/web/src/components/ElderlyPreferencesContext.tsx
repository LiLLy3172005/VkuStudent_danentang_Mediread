/**
 * ============================================================================
 * STATE MANAGEMENT (WEB): ElderlyPreferencesContext
 * ============================================================================
 * Mục đích:
 * - Quản lý trạng thái toàn cục (Global State) về trợ năng cho người cao tuổi trên bản Web:
 *   + Tỷ lệ phóng to cỡ chữ (`fontScale`: 1.0 -> 1.45).
 *   + Tốc độ đọc phát âm (`ttsRate`: 0.75 -> 1.0).
 *   + Bật/tắt giọng đọc Text-To-Speech (`ttsEnabled`).
 * - Lưu trữ bền vững vào trình duyệt qua `localStorage`.
 * - Tích hợp Web Speech API (`window.speechSynthesis`) với giọng đọc tiếng Việt ('vi-VN').
 * - Cung cấp biến CSS toàn cục `--font-scale` để toàn bộ trang web tự động co giãn kích thước.
 */

'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { ElderlyPreferences } from '../lib/types';

// Định nghĩa giao diện ngữ cảnh (Context Type) bao gồm trạng thái & hàm cập nhật
interface ContextType extends ElderlyPreferences {
  setFontScale: (scale: number) => void;
  setTtsRate: (rate: number) => void;
  setTtsEnabled: (enabled: boolean) => void;
  speak: (text: string) => void;
  stopSpeech: () => void;
  isSpeaking: boolean;
}

// Giá trị mặc định thân thiện với người già
const defaultPrefs: ElderlyPreferences = {
  fontScale: 1.15,    // Cỡ chữ mặc định phóng to 115% để người lớn tuổi dễ đọc
  ttsRate: 0.85,      // Tốc độ phát âm hơi chậm (85%) để nghe rõ từng từ
  ttsEnabled: true,   // Bật tính năng trợ năng âm thanh mặc định
  highContrast: false,// Tùy chọn tương phản cao
};

// Khởi tạo React Context
const ElderlyContext = createContext<ContextType>({
  ...defaultPrefs,
  setFontScale: () => {},
  setTtsRate: () => {},
  setTtsEnabled: () => {},
  speak: () => {},
  stopSpeech: () => {},
  isSpeaking: false,
});

// Component bọc toàn bộ ứng dụng Web để chia sẻ trạng thái trợ năng
export function ElderlyPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<ElderlyPreferences>(defaultPrefs);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Khôi phục cài đặt trợ năng đã lưu trước đó trong LocalStorage của trình duyệt
  useEffect(() => {
    const saved = localStorage.getItem('mediread_elderly_prefs');
    if (saved) {
      try {
        setPrefs(JSON.parse(saved));
      } catch (e) {}
    }
  }, []);

  // Hàm cập nhật trạng thái và đồng bộ vào LocalStorage
  const updatePrefs = (newPrefs: Partial<ElderlyPreferences>) => {
    setPrefs((prev) => {
      const updated = { ...prev, ...newPrefs };
      localStorage.setItem('mediread_elderly_prefs', JSON.stringify(updated));
      return updated;
    });
  };

  // Hàm phát âm thanh đọc văn bản bằng Web Speech API
  const speak = (text: string) => {
    // Kiểm tra xem trình duyệt có hỗ trợ SpeechSynthesis và người dùng có bật tính năng này không
    if (!prefs.ttsEnabled || typeof window === 'undefined' || !window.speechSynthesis) return;
    
    // Dừng câu nói trước đó để tránh nói chồng chéo
    window.speechSynthesis.cancel();

    // Làm sạch các ký tự đặc biệt của markdown (dấu *, #) để giọng đọc tự nhiên
    const clean = text.replace(/[*#]/g, '').trim();
    if (!clean) return;

    // Cấu hình giọng đọc tiếng Việt
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'vi-VN';
    utter.rate = prefs.ttsRate; // Tốc độ đọc được lấy từ State

    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utter);
  };

  // Hàm dừng phát âm thanh ngay lập tức
  const stopSpeech = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  return (
    <ElderlyContext.Provider
      value={{
        ...prefs,
        setFontScale: (fontScale) => updatePrefs({ fontScale }),
        setTtsRate: (ttsRate) => updatePrefs({ ttsRate }),
        setTtsEnabled: (ttsEnabled) => updatePrefs({ ttsEnabled }),
        speak,
        stopSpeech,
        isSpeaking,
      }}
    >
      {/* Truyền biến CSS --font-scale vào thẻ div gốc để toàn bộ các component con co giãn theo */}
      <div style={{ ['--font-scale' as any]: prefs.fontScale }}>
        {children}
      </div>
    </ElderlyContext.Provider>
  );
}

// Hook tiện ích giúp bất kỳ component nào cũng có thể truy cập cài đặt trợ năng
export const useElderlyPreferences = () => useContext(ElderlyContext);
