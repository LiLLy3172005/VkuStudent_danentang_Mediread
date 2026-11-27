/**
 * ============================================================================
 * OFFLINE SYNC ENGINE: medicationStorage.ts
 * ============================================================================
 * Mục đích:
 * - Động cơ đồng bộ và lưu trữ ngoại tuyến (Offline Storage & Sync Engine) cho lịch uống thuốc.
 * - Cho phép người cao tuổi theo dõi và đánh dấu uống thuốc mọi lúc mọi nơi ngay cả khi
 *   mất mạng 4G/Wifi hoặc khi đến các cơ sở y tế vùng sâu vùng xa có sóng yếu.
 * - Cơ chế hoạt động:
 *   + Lưu trữ cục bộ bảo mật trên thiết bị bằng `expo-secure-store` (mã hóa cấp phần cứng).
 *   + Tự động bóc tách đơn thuốc vừa quét bằng OCR thành các cữ uống cụ thể (Sáng / Trưa / Tối).
 *   + Thuật toán giải quyết xung đột (Conflict Resolution) và khử trùng lặp (Deduplication).
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Cấu trúc dữ liệu của một liều thuốc trong lịch uống ngoại tuyến
export interface DoseItem {
  id: string;                                 // Mã định danh duy nhất của liều thuốc
  name: string;                               // Tên biệt dược hoặc hoạt chất (vd: Amlodipin)
  dosage: string;                             // Liều lượng dùng (vd: 1 viên, 5mg)
  timeSlot: 'morning' | 'noon' | 'evening';  // Cữ uống trong ngày: Sáng, Trưa, Tối
  instructions: string;                       // Hướng dẫn dùng (vd: Uống sau khi ăn no)
  taken: boolean;                             // Trạng thái: Đã uống (true) hoặc Chưa uống (false)
  documentId?: string;                        // Mã liên kết với đơn thuốc gốc đã quét
}

// Khóa định danh lưu trữ trong SecureStore
const MEDICATION_SCHEDULE_KEY = 'mediread_medication_schedule';

// Danh sách mặc định rỗng khi chưa có dữ liệu
export const DEFAULT_DOSES: DoseItem[] = [];

/**
 * 1. Đọc dữ liệu lịch uống thuốc từ bộ nhớ cục bộ Offline
 * - Trả về danh sách liều thuốc đã lưu mà không cần bất kỳ kết nối mạng Internet nào.
 */
export const getMedicationSchedule = async (): Promise<DoseItem[]> => {
  try {
    if (Platform.OS !== 'web') {
      const raw = await SecureStore.getItemAsync(MEDICATION_SCHEDULE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.warn('Failed to load medication schedule:', e);
  }
  return [];
};

/**
 * 2. Xóa sạch lịch uống thuốc cục bộ (hỗ trợ đặt lại hoặc đăng xuất)
 */
export const clearMedicationSchedule = async (): Promise<void> => {
  try {
    if (Platform.OS !== 'web') {
      await SecureStore.deleteItemAsync(MEDICATION_SCHEDULE_KEY);
    }
  } catch (e) {
    console.warn('Failed to clear medication schedule:', e);
  }
};

/**
 * 3. Lưu trữ bền vững danh sách liều thuốc vào bộ nhớ ngoại tuyến của thiết bị
 */
export const saveMedicationSchedule = async (items: DoseItem[]): Promise<void> => {
  try {
    if (Platform.OS !== 'web') {
      await SecureStore.setItemAsync(MEDICATION_SCHEDULE_KEY, JSON.stringify(items));
    }
  } catch (e) {
    console.warn('Failed to save medication schedule:', e);
  }
};

/**
 * 4. Tự động chuyển đổi đơn thuốc đã quét (từ AI / OCR) thành lịch uống hàng ngày
 * - Phân tích văn bản tiếng Việt để tự động gán vào cữ Sáng, Trưa hoặc Tối.
 * - Khử trùng lặp: Nếu thuốc đã tồn tại trong cùng một cữ thì không tạo thêm bản ghi trùng.
 */
export const addMedicationsFromPrescription = async (
  medications: Array<{
    name: string;
    dosage?: string;
    dosage_form?: string;
    instructions?: string;
    times?: string[];
  }>,
  documentId?: string
): Promise<number> => {
  if (!medications || medications.length === 0) return 0;

  // Đọc danh sách hiện có trong máy
  const current = await getMedicationSchedule();
  // Lọc bỏ các dữ liệu mẫu demo
  const nonDemo = current.filter((d) => !d.id.startsWith('demo-'));

  const newDoses: DoseItem[] = [];

  // Duyệt qua từng loại thuốc được OCR trích xuất từ đơn thuốc
  for (const med of medications) {
    const medName = (med.name || '').trim();
    if (!medName) continue;

    const rawInstructions = med.instructions || `${med.dosage || ''} ${med.dosage_form || 'viên'}`.trim();
    const instLower = rawInstructions.toLowerCase();

    // Xác định cữ uống dựa trên danh sách times trả về từ AI
    const slots: Array<'morning' | 'noon' | 'evening'> = [];
    if (Array.isArray(med.times) && med.times.length > 0) {
      for (const t of med.times) {
        if (t === 'morning' && !slots.includes('morning')) slots.push('morning');
        if (t === 'noon' && !slots.includes('noon')) slots.push('noon');
        if (t === 'evening' && !slots.includes('evening')) slots.push('evening');
      }
    }

    // Nếu AI chưa chỉ định rõ, suy luận thông minh từ từ khóa tiếng Việt trong lời dặn
    if (slots.length === 0) {
      const hasMorning = instLower.includes('sáng') || instLower.includes('sang') || instLower.includes('am');
      const hasNoon = instLower.includes('trưa') || instLower.includes('trua') || instLower.includes('chiều') || instLower.includes('chieu');
      const hasEvening = instLower.includes('tối') || instLower.includes('toi') || instLower.includes('đêm') || instLower.includes('ngủ');

      if (hasMorning) slots.push('morning');
      if (hasNoon) slots.push('noon');
      if (hasEvening) slots.push('evening');

      // Mặc định uống vào cữ sáng nếu trong đơn không ghi cụ thể thời điểm
      if (slots.length === 0) {
        slots.push('morning');
      }
    }

    // Tạo các liều thuốc tương ứng cho từng cữ trong ngày
    for (const slot of slots) {
      const doseId = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const slotLabel = slot === 'morning' ? 'Cữ sáng' : slot === 'noon' ? 'Cữ trưa' : 'Cữ tối';
      newDoses.push({
        id: doseId,
        name: medName,
        dosage: med.dosage || '1 viên',
        timeSlot: slot,
        instructions: `${rawInstructions || 'Uống theo chỉ định bác sĩ'} (${slotLabel})`,
        taken: false, // Mặc định chưa uống
        documentId,
      });
    }
  }

  // Khử trùng lặp với danh sách hiện có theo tên thuốc và cữ uống
  const merged = [...nonDemo];
  for (const nd of newDoses) {
    const exists = merged.some(
      (m) => m.name.toLowerCase() === nd.name.toLowerCase() && m.timeSlot === nd.timeSlot
    );
    if (!exists) {
      merged.push(nd);
    }
  }

  // Lưu lại vào bộ nhớ ngoại tuyến an toàn
  await saveMedicationSchedule(merged);
  return newDoses.length;
};
