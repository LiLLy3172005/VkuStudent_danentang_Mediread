/**
 * ============================================================================
 * [PRESENTATION LAYER - THÀNH PHẦN VĂN BẢN TỰ CO GIÃN THEO TRỢ NĂNG (APP TEXT)]
 * ============================================================================
 * Thành phần này thay thế Text mặc định của React Native trong toàn bộ ứng dụng:
 *  - Tự động lấy hệ số phóng to phông chữ từ PreferencesContext thông qua hàm `fs`.
 *  - Tự động nhân cỡ chữ (fontSize) và chiều cao dòng (lineHeight) để chữ to rõ cho các cụ.
 *  - Khóa tính năng tự co giãn của hệ điều hành (allowFontScaling = false) để không bị vỡ khung giao diện.
 *  - Hỗ trợ cờ `fixedSize`: Giữ nguyên kích cỡ cố định cho các nhãn icon hoặc huy hiệu nhỏ.
 */

import React from 'react';
import { Text as RNText, TextProps, StyleSheet } from 'react-native';
import { usePreferences } from '../../contexts/PreferencesContext';

// Mở rộng TextProps với cờ tùy chọn fixedSize
export interface AppTextProps extends TextProps {
  fixedSize?: boolean; // Nếu true: Giữ nguyên cỡ chữ gốc, không phóng to
}

export const AppText: React.FC<AppTextProps> = ({
  style,
  allowFontScaling = false,
  fixedSize = false,
  children,
  ...props
}) => {
  // Lấy hàm tính toán kích cỡ font fs() từ Preferences State
  const { fs } = usePreferences();

  // 1. Trường hợp chữ cố định kích thước
  if (fixedSize) {
    return (
      <RNText {...props} style={style} allowFontScaling={allowFontScaling}>
        {children}
      </RNText>
    );
  }

  // Phẳng hóa style để bóc tách thuộc tính fontSize
  const flat = StyleSheet.flatten(style);
  if (!flat || typeof flat !== 'object') {
    return (
      <RNText {...props} style={style} allowFontScaling={allowFontScaling}>
        {children}
      </RNText>
    );
  }

  // 2. Trường hợp có fontSize: Tự động nhân hệ số phóng to qua hàm fs()
  if (flat.fontSize) {
    const scaledFontSize = fs(flat.fontSize);
    const scaledLineHeight = flat.lineHeight ? Math.round(fs(flat.lineHeight)) : undefined;

    return (
      <RNText
        {...props}
        style={[
          style,
          {
            fontSize: scaledFontSize,
            ...(scaledLineHeight ? { lineHeight: scaledLineHeight } : {}),
          },
        ]}
        allowFontScaling={allowFontScaling}
      >
        {children}
      </RNText>
    );
  }

  return (
    <RNText {...props} style={style} allowFontScaling={allowFontScaling}>
      {children}
    </RNText>
  );
};

export { AppText as Text };
export default AppText;
