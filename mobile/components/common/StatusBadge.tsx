/**
 * ============================================================================
 * COMPONENT: StatusBadge (Presentation Layer & Trực Quan Hóa Y Khoa)
 * ============================================================================
 * Mục đích:
 * - Hiển thị huy hiệu trạng thái của các chỉ số xét nghiệm (CAO, THẤP, BÌNH THƯỜNG, SÁT NGƯỠNG).
 * - Chuẩn UI/UX tiếp cận (WCAG AAA): Không chỉ dùng màu sắc (đỏ/xanh/vàng) mà luôn
 *   kết hợp ký hiệu rõ ràng (▲ Mũi tên lên cho Cao, ▼ Mũi tên xuống cho Thấp, ✓ cho Bình thường)
 *   giúp người cao tuổi bị suy giảm thị lực hoặc mù màu vẫn hiểu kết quả ngay lập tức.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText as Text } from './AppText';
import { Colors } from '../../theme/colors';

// Thuộc tính đầu vào của huy hiệu
interface StatusBadgeProps {
  flag?: string | null; // Cờ báo hiệu y khoa: 'H'/'HIGH', 'L'/'LOW', 'N'/'NORMAL', 'BORDERLINE'
  label?: string;       // Chữ hiển thị tùy biến thay thế
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ flag, label }) => {
  // Chuẩn hóa cờ báo hiệu sang chữ hoa để tránh lỗi so sánh
  const flagUpper = String(flag || '').toUpperCase();
  const isBorderline = flagUpper === 'BORDERLINE' || flagUpper === 'B' || label === 'Sát ngưỡng';
  const isHigh = !isBorderline && (flagUpper === 'H' || flagUpper === 'HIGH');
  const isLow = !isBorderline && (flagUpper === 'L' || flagUpper === 'LOW');
  const isNormal = !isBorderline && (flagUpper === 'N' || flagUpper === 'NORMAL');

  // Trường hợp 1: Sát ngưỡng cảnh báo (màu vàng cam hổ phách, icon ngã ~)
  if (isBorderline) {
    return (
      <View style={[styles.badge, styles.badgeBorderline]}>
        <Text style={[styles.text, styles.textBorderline]} numberOfLines={1} allowFontScaling={false}>
          ~ {label || 'Sát ngưỡng'}
        </Text>
      </View>
    );
  }

  // Trường hợp 2: Chỉ số Vượt ngưỡng cao (màu đỏ tươi, icon tam giác hướng lên ▲)
  if (isHigh) {
    return (
      <View style={[styles.badge, styles.badgeHigh]}>
        <Text style={[styles.text, styles.textHigh]} numberOfLines={1} allowFontScaling={false}>
          ▲ {label || 'CAO (H)'}
        </Text>
      </View>
    );
  }

  // Trường hợp 3: Chỉ số Thấp hơn mức cho phép (màu xanh dương đậm, icon tam giác hướng xuống ▼)
  if (isLow) {
    return (
      <View style={[styles.badge, styles.badgeLow]}>
        <Text style={[styles.text, styles.textLow]} numberOfLines={1} allowFontScaling={false}>
          ▼ {label || 'THẤP (L)'}
        </Text>
      </View>
    );
  }

  // Trường hợp 4: Chỉ số Nằm trong ngưỡng an toàn (màu xanh lá cây y tế, icon tích ✓)
  if (isNormal) {
    return (
      <View style={[styles.badge, styles.badgeNormal]}>
        <Text style={[styles.text, styles.textNormal]} numberOfLines={1} allowFontScaling={false}>
          ✓ {label || 'Bình thường'}
        </Text>
      </View>
    );
  }

  // Trường hợp mặc định: Chưa xác định rõ ngưỡng tham chiếu (màu xám trung tính)
  return (
    <View style={[styles.badge, styles.badgeUnknown]}>
      <Text style={[styles.text, styles.textUnknown]} numberOfLines={1} allowFontScaling={false}>
        {label || 'Chưa rõ'}
      </Text>
    </View>
  );
};

// Định nghĩa bảng màu và khung hiển thị cho từng trạng thái
const styles = StyleSheet.create({
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignSelf: 'flex-start',
    borderWidth: 1,
    flexShrink: 0,
  },
  // Nền & viền cho trạng thái Cao
  badgeHigh: {
    backgroundColor: Colors.highBg,
    borderColor: Colors.highBorder,
  },
  // Nền & viền cho trạng thái Thấp
  badgeLow: {
    backgroundColor: Colors.lowBg,
    borderColor: Colors.lowBorder,
  },
  // Nền & viền cho trạng thái Bình thường
  badgeNormal: {
    backgroundColor: Colors.normalBg,
    borderColor: Colors.normalBorder,
  },
  // Nền & viền cho trạng thái Sát ngưỡng
  badgeBorderline: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  // Nền & viền cho trạng thái Chưa rõ
  badgeUnknown: {
    backgroundColor: Colors.unknownBg,
    borderColor: '#E5E7EB',
  },
  text: {
    fontSize: 11,
    fontWeight: '800',
  },
  textBorderline: {
    color: '#B45309',
  },
  textHigh: {
    color: Colors.highText,
  },
  textLow: {
    color: Colors.lowText,
  },
  textNormal: {
    color: Colors.normalText,
  },
  textUnknown: {
    color: Colors.unknownText,
  },
});
