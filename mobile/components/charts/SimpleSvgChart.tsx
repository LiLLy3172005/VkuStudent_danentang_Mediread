/**
 * ============================================================================
 * COMPONENT: SimpleSvgChart (Presentation Layer & Trực Quan Hóa Đồ Thị Y Khoa)
 * ============================================================================
 * Mục đích:
 * - Vẽ biểu đồ đường (Line Chart) theo dõi biến động các chỉ số sức khỏe định kỳ
 *   (như Đường huyết Glucose, Huyết áp, Cholesterol, Axit Uric,...) bằng Vector SVG thuần.
 * - Tối ưu UX cho người cao tuổi:
 *   + Hiển thị trực quan "Vùng an toàn" (Safe Reference Range) với dải màu xanh lá cây nhạt.
 *   + Các điểm dữ liệu được gắn số đo to, đậm nét, dễ quan sát mà không cần chạm phóng to.
 *   + Tự động co giãn kích thước chữ theo thiết lập trợ năng (`usePreferences().fs`).
 */

import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Line, Circle, Rect, Text as SvgText } from 'react-native-svg';
import { AppText as Text } from '../common/AppText';
import { Colors } from '../../theme/colors';
import { usePreferences } from '../../contexts/PreferencesContext';

// Định dạng điểm dữ liệu đo đạc theo thời gian
interface DataPoint {
  date: string;  // Ngày tháng kiểm tra (vd: '12/10')
  value: number; // Giá trị đo lường thực tế (vd: 5.6)
}

// Thuộc tính đầu vào của đồ thị SVG
interface SimpleSvgChartProps {
  data: DataPoint[]; // Danh sách các mốc lịch sử đo
  unit?: string;     // Đơn vị đo (mặc định: mmol/L)
  refLow?: number;   // Ngưỡng tham chiếu dưới an toàn (vd: 3.9)
  refHigh?: number;  // Ngưỡng tham chiếu trên an toàn (vd: 6.4)
}

export const SimpleSvgChart: React.FC<SimpleSvgChartProps> = ({
  data,
  unit = 'mmol/L',
  refLow = 3.9,
  refHigh = 6.4,
}) => {
  // Lấy hàm fs() để phóng to chữ số trên đồ thị theo fontScale người già
  const { fs } = usePreferences();
  // Lấy kích thước màn hình thiết bị thực tế để tự động tính toán độ rộng biểu đồ
  const { width: screenWidth } = useWindowDimensions();

  // Trạng thái rỗng: Nếu chưa có điểm đo nào, hiển thị thông báo hướng dẫn
  if (!data || data.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, { fontSize: fs(15) }]}>
          Chưa có đủ dữ liệu lịch sử để vẽ biểu đồ.
        </Text>
      </View>
    );
  }

  // Cấu hình kích thước khung đồ thị SVG (tối đa 360dp để vừa vặn với thẻ card)
  const width = Math.min(screenWidth - 64, 360);
  const height = 210;
  const paddingX = 42; // Khoảng đệm 2 bên để không bị cụt nhãn chữ
  const paddingY = 32; // Khoảng đệm trên dưới

  // Tìm giá trị min/max để xác định tỷ lệ trục Y
  const values = data.map((d) => d.value);
  const minVal = Math.min(...values, refLow) * 0.85;
  const maxVal = Math.max(...values, refHigh) * 1.15;

  // Hàm chuyển đổi giá trị số thực sang tọa độ trục Y trên màn hình (đảo ngược vì gốc tọa độ SVG ở góc trên bên trái)
  const getY = (val: number) => {
    return height - paddingY - ((val - minVal) / (maxVal - minVal || 1)) * (height - 2 * paddingY);
  };

  // Hàm chuyển đổi vị trí điểm dữ liệu sang tọa độ trục X
  const getX = (idx: number) => {
    if (data.length === 1) return width / 2;
    return paddingX + (idx / (data.length - 1)) * (width - 2 * paddingX);
  };

  // Tính toán trước danh sách các điểm tọa độ (X, Y)
  const points = data.map((d, idx) => ({
    x: getX(idx),
    y: getY(d.value),
    val: d.value,
    date: d.date,
  }));

  // Tọa độ Y của 2 vạch ngưỡng tham chiếu an toàn
  const refLowY = getY(refLow);
  const refHighY = getY(refHigh);

  // Kích thước chữ cho giá trị đo và nhãn ngày (co giãn theo fontScale)
  const valueFontSize = Math.round(fs(11));
  const dateFontSize = Math.round(fs(9));

  return (
    <View style={styles.container}>
      <Svg width={width} height={height}>
        {/* 1. Vùng an toàn (Dải màu xanh lá cây nhạt giữa ngưỡng cao và thấp) */}
        <Rect
          x={paddingX}
          y={refHighY}
          width={width - 2 * paddingX}
          height={Math.max(refLowY - refHighY, 4)}
          fill="rgba(220, 252, 231, 0.65)"
        />
        {/* Đường kẻ đứt nét báo hiệu Ngưỡng Trên */}
        <Line
          x1={paddingX}
          y1={refHighY}
          x2={width - paddingX}
          y2={refHighY}
          stroke="#15803D"
          strokeDasharray="5, 4"
          strokeWidth="1.5"
        />
        {/* Đường kẻ đứt nét báo hiệu Ngưỡng Dưới */}
        <Line
          x1={paddingX}
          y1={refLowY}
          x2={width - paddingX}
          y2={refLowY}
          stroke="#15803D"
          strokeDasharray="5, 4"
          strokeWidth="1.5"
        />

        {/* 2. Các đoạn thẳng kết nối các mốc đo lường tạo thành đường xu hướng */}
        {points.map((p, idx) => {
          if (idx === 0) return null;
          const prev = points[idx - 1];
          return (
            <Line
              key={`line-${idx}`}
              x1={prev.x}
              y1={prev.y}
              x2={p.x}
              y2={p.y}
              stroke={Colors.primary}
              strokeWidth="4"
            />
          );
        })}

        {/* 3. Các chấm tròn hiển thị điểm đo & nhãn số liệu cụ thể */}
        {points.map((p, idx) => (
          <React.Fragment key={`point-${idx}`}>
            <Circle
              cx={p.x}
              cy={p.y}
              r="7"
              fill="#FFFFFF"
              stroke={Colors.primaryDark}
              strokeWidth="3.5"
            />
            {/* Chữ số hiển thị giá trị đo ngay phía trên chấm tròn */}
            <SvgText
              x={p.x}
              y={p.y - 12}
              fontSize={valueFontSize}
              fontWeight="900"
              fill={Colors.primaryDark}
              textAnchor="middle"
            >
              {p.val}
            </SvgText>
            {/* Nhãn ngày tháng ở đáy đồ thị */}
            <SvgText
              x={p.x}
              y={height - 8}
              fontSize={dateFontSize}
              fontWeight="700"
              fill={Colors.textMuted}
              textAnchor="middle"
            >
              {p.date}
            </SvgText>
          </React.Fragment>
        ))}
      </Svg>

      {/* Chú thích giải thích ý nghĩa vùng an toàn bên dưới đồ thị */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, { backgroundColor: '#DCFCE7', borderColor: '#15803D' }]} />
          <Text style={[styles.legendText, { fontSize: fs(12) }]}>
            Khoảng an toàn ({refLow} - {refHigh} {unit})
          </Text>
        </View>
      </View>
    </View>
  );
};

// Định kiểu dáng card chứa biểu đồ
const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  emptyContainer: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 18,
  },
  emptyText: {
    color: Colors.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendBox: {
    width: 18,
    height: 12,
    borderRadius: 3,
    borderWidth: 1.5,
  },
  legendText: {
    color: '#15803D',
    fontWeight: '700',
  },
});

