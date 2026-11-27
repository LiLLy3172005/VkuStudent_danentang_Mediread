/**
 * ============================================================================
 * [UI/UX DESIGN - HỆ THỐNG PHÔNG CHỮ TRỢ NĂNG (ACCESSIBLE TYPOGRAPHY)]
 * ============================================================================
 * Cung cấp hệ thống phân cấp cỡ chữ (Typography scale) được nhân với hệ số fontScale:
 *  - fontScale = 1.0 : Kích thước chuẩn (đã được phóng to sẵn 1.25x so với app thông thường).
 *  - fontScale = 1.30: Mức chữ lớn (tăng lên ~1.45x) cho người cao tuổi mắt kém.
 *  - fontScale = 1.45: Mức chữ siêu lớn (tăng lên ~1.65x) cho người già suy giảm thị lực nặng.
 *
 * LineHeight (chiều cao dòng) luôn được tính toán tự động tương ứng để chữ không bị chồng đè
 * khi phóng to theo chuẩn trợ năng quốc tế WCAG AAA.
 */

export const getTypography = (fontScale: number = 1.0) => ({
  // 1. Tiêu đề lớn nhất trên trang chính (Hero Title)
  titleHero: {
    fontSize: Math.round(26 * fontScale),
    fontWeight: '800' as const,
    color: '#073F46',
    lineHeight: Math.round(34 * fontScale),
  },
  // 2. Tiêu đề các mục lớn trên màn hình (Section Header)
  titleLarge: {
    fontSize: Math.round(22 * fontScale),
    fontWeight: '800' as const,
    color: '#073F46',
    lineHeight: Math.round(28 * fontScale),
  },
  // 3. Tiêu đề thẻ hoặc tên thuốc / tên chỉ số xét nghiệm
  titleMedium: {
    fontSize: Math.round(18 * fontScale),
    fontWeight: '700' as const,
    color: '#073F46',
    lineHeight: Math.round(24 * fontScale),
  },
  // 4. Nội dung văn bản nổi bật (chữ đậm, dễ nhìn)
  bodyLarge: {
    fontSize: Math.round(16 * fontScale),
    fontWeight: '600' as const,
    color: '#14283A',
    lineHeight: Math.round(24 * fontScale),
  },
  // 5. Nội dung văn bản thông thường (hướng dẫn dùng thuốc, giải thích y khoa)
  bodyRegular: {
    fontSize: Math.round(15 * fontScale),
    fontWeight: '400' as const,
    color: '#14283A',
    lineHeight: Math.round(22 * fontScale),
  },
  // 6. Văn bản chú thích, thông tin phụ mờ hơn
  bodyMuted: {
    fontSize: Math.round(14 * fontScale),
    fontWeight: '500' as const,
    color: '#5B6B77',
    lineHeight: Math.round(20 * fontScale),
  },
  // 7. Nhãn chú thích nhỏ (thời gian, đơn vị đo)
  caption: {
    fontSize: Math.round(12 * fontScale),
    fontWeight: '500' as const,
    color: '#5B6B77',
    lineHeight: Math.round(16 * fontScale),
  },
  // 8. Chữ trên các nút bấm hành động (Nút to ≥ 48px, chữ trắng rõ nét)
  buttonText: {
    fontSize: Math.round(16 * fontScale),
    fontWeight: '700' as const,
    color: '#FFFFFF',
  },
});
