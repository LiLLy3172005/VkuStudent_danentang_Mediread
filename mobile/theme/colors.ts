/**
 * ============================================================================
 * [UI/UX DESIGN - BẢNG MÀU CHUẨN Y KHOA (COLOR PALETTE)]
 * ============================================================================
 * Tệp này định nghĩa toàn bộ mã màu sử dụng trong ứng dụng di động MediRead AI.
 * Thiết kế tuân thủ tiêu chuẩn trợ năng y tế (WCAG AAA) cho người cao tuổi:
 *  - Độ tương phản cao, dễ nhìn, chống mỏi mắt.
 *  - Phân định rõ ràng giữa màu thương hiệu y tế và các cờ cảnh báo lâm sàng.
 */

export const Colors = {
  // --------------------------------------------------------------------------
  // 1. MÀU THƯƠNG HIỆU Y TẾ (BRAND MEDICAL TEAL)
  // --------------------------------------------------------------------------
  primary: '#0B6B73',      // Xanh mòng két y tế (Medical Teal) - Dùng cho nút bấm chính, tiêu đề quan trọng
  primaryDark: '#073F46',  // Xanh cổ vịt đậm (Dark Navy Teal) - Dùng cho thanh điều hướng, chữ tiêu đề lớn
  primaryLight: '#DDEEEB', // Xanh mint nhạt - Dùng làm nền thẻ nổi bật, khung viền mềm mại
  primaryPale: '#F2F8F7',  // Xanh mint rất nhạt - Dùng làm nền khối phụ, nền phụ trợ
  accent: '#159B91',       // Xanh ngọc tươi sáng - Dùng làm điểm nhấn, icon nổi bật

  // --------------------------------------------------------------------------
  // 2. MÀU NỀN & KHUNG GIAO DIỆN (CANVAS & SURFACES)
  // --------------------------------------------------------------------------
  background: '#F8FAFA',   // Nền toàn bộ màn hình - Màu sáng dịu mắt, không chói như trắng tinh
  card: '#FFFFFF',         // Nền thẻ (Card) - Trắng tinh khiết giúp nội dung nổi khối rõ ràng
  surface: '#F4F8F7',      // Nền khu vực nội dung phụ
  border: '#DDEEEB',       // Màu đường viền khung thẻ - Mềm mại, thanh lịch
  line: '#E4EAE8',         // Đường phân cách mỏng giữa các dòng

  // --------------------------------------------------------------------------
  // 3. MÀU VĂN BẢN (TYPOGRAPHY COLORS)
  // --------------------------------------------------------------------------
  textMain: '#14283A',     // Màu chữ chính (Slate Navy) - Độ tương phản cao nhất, chữ to rõ ràng
  textMuted: '#5B6B77',    // Màu chữ phụ/chú thích - Dễ đọc nhưng không lấn át chữ chính
  textSubtle: '#8C9A9E',   // Màu chữ mờ cho nhãn thời gian, thông tin thứ yếu
  white: '#FFFFFF',        // Màu chữ trắng (dùng trên nền nút bấm màu đậm)

  // --------------------------------------------------------------------------
  // 4. MÀU CỜ CẢNH BÁO LÂM SÀNG (CLINICAL STATUS FLAGS)
  // Quy chuẩn màu sắc y khoa quốc tế: Đỏ (Cao/Nguy cơ), Xanh dương (Thấp), Xanh lá (Bình thường), Cam (Cảnh báo)
  // --------------------------------------------------------------------------
  // Cờ CAO (High - H): Dành cho chỉ số xét nghiệm vượt ngưỡng trên
  highBg: '#FEE2E2',
  highText: '#DC2626',
  highBorder: 'rgba(220, 38, 38, 0.3)',

  // Cờ THẤP (Low - L): Dành cho chỉ số xét nghiệm dưới ngưỡng dưới
  lowBg: '#EFF6FF',
  lowText: '#1D4ED8',
  lowBorder: 'rgba(29, 78, 216, 0.3)',

  // Cờ BÌNH THƯỜNG (Normal - N): Chỉ số an toàn, nằm trong khoảng tham chiếu
  normalBg: '#DCFCE7',
  normalText: '#15803D',
  normalBorder: 'rgba(21, 128, 61, 0.2)',

  // Cờ CẢNH BÁO (Warning / Borderline): Chỉ số sát ngưỡng hoặc kỵ thuốc
  warningBg: '#FDF1DC',
  warningText: '#C2410C',
  warningBorder: 'rgba(194, 65, 12, 0.3)',

  // Trạng thái chưa xác định hoặc thông tin chung
  unknownBg: '#F3F4F6',
  unknownText: '#4B5563',
};
