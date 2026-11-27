/**
 * ============================================================================
 * COMPONENT: TTSButton (Presentation Layer & Trợ Năng Âm Thanh)
 * ============================================================================
 * Mục đích:
 * - Nút bấm đọc to văn bản thành tiếng (Text-to-Speech) dành cho người cao tuổi,
 *   người khiếm thị hoặc người mắt kém không thể đọc chữ nhỏ trên đơn thuốc/kết quả xét nghiệm.
 * - Tự động đồng bộ tốc độ đọc từ State Management (`usePreferences().ttsRate`).
 * - Hỗ trợ 2 chế độ hiển thị: Đầy đủ (có chữ 'Nghe'/'Dừng') hoặc Thu gọn (chỉ hiện icon loa).
 */

import React, { useState } from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { AppText as Text } from './AppText';
import { Volume2, VolumeX } from 'lucide-react-native';
import { speechService } from '../../services/speech';
import { usePreferences } from '../../contexts/PreferencesContext';
import { Colors } from '../../theme/colors';

// Thuộc tính đầu vào của component nút đọc âm thanh
interface TTSButtonProps {
  text: string;      // Nội dung văn bản cần đọc
  label?: string;    // Nhãn nút (mặc định: 'Nghe')
  compact?: boolean; // Hiển thị dạng nhỏ gọn (icon loa)
}

export const TTSButton: React.FC<TTSButtonProps> = ({ text, label = 'Nghe', compact = false }) => {
  // Lấy tốc độ đọc đã lưu trong cài đặt người dùng (State Management)
  const { ttsRate } = usePreferences();
  
  // Quản lý trạng thái đang phát âm thanh để đổi icon & màu nút
  const [isPlaying, setIsPlaying] = useState(false);

  // Xử lý bật/tắt đọc khi người dùng bấm nút
  const handlePress = async () => {
    if (isPlaying) {
      // Nếu đang đọc thì bấm lần 2 sẽ lập tức dừng lại
      await speechService.stop();
      setIsPlaying(false);
    } else {
      // Bắt đầu đọc với nội dung và tốc độ phù hợp cho người già
      setIsPlaying(true);
      await speechService.speak(text, ttsRate);
      setIsPlaying(false); // Đọc xong tự động trả về trạng thái ban đầu
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      style={[styles.container, compact && styles.compact, isPlaying && styles.playing]}
    >
      {/* Đổi icon loa: Khi đang đọc hiện VolumeX (Dừng), khi nghỉ hiện Volume2 (Nghe) */}
      {isPlaying ? (
        <VolumeX size={compact ? 15 : 17} color={isPlaying ? '#FFFFFF' : Colors.primary} style={{ flexShrink: 0 }} />
      ) : (
        <Volume2 size={compact ? 15 : 17} color={isPlaying ? '#FFFFFF' : Colors.primary} style={{ flexShrink: 0 }} />
      )}
      
      {/* Chữ mô tả trạng thái nút (chỉ hiện khi không ở chế độ compact) */}
      {!compact && (
        <Text style={[styles.text, isPlaying && styles.textPlaying]} numberOfLines={1} allowFontScaling={false}>
          {isPlaying ? 'Dừng' : label}
        </Text>
      )}
    </TouchableOpacity>
  );
};

// Định kiểu dáng giao diện: Bo tròn mềm mại, độ tương phản cao, dễ bấm
const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#E6F4F2', // Nền xanh nhạt dịu mắt
    borderWidth: 1,
    borderColor: Colors.border,
    flexShrink: 0,
  },
  compact: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  playing: {
    backgroundColor: Colors.primary, // Đổi màu nổi bật khi đang phát âm thanh
    borderColor: Colors.primary,
  },
  text: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '700',
  },
  textPlaying: {
    color: '#FFFFFF', // Chữ trắng nổi bật trên nền xanh đậm
  },
});
