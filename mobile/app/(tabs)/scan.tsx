/**
 * ============================================================================
 * MODULE: ScanScreen (On-Device Acquisition & AI Pipeline Trigger)
 * ============================================================================
 * Mục đích:
 * - Thu nhận hình ảnh tài liệu y tế (phiếu xét nghiệm / đơn thuốc) trực tiếp từ
 *   phần cứng Camera điện thoại hoặc Thư viện ảnh của người dùng.
 * - Nén và chuẩn hóa ảnh cục bộ trên thiết bị trước khi đưa vào luồng AI.
 * - Khởi động chuỗi xử lý AI đa tầng (Bảo mật PII -> OCR y khoa -> RAG & LLM).
 * - Cơ chế thăm dò bất đồng bộ (Asynchronous Polling) cập nhật tiến trình liên tục
 *   cho người cao tuổi và chuyển trang ngay khi có kết quả số hóa.
 */

import React, { useState } from 'react';
import {
  View,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { AppText as Text } from '../../components/common/AppText';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '../../theme/colors';
import { api } from '../../services/api';
import { HeaderBar } from '../../components/common/HeaderBar';
import { ProcessingModal } from '../../components/scanner/ProcessingModal';
import {
  Camera,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  UploadCloud,
  FileSpreadsheet,
  Pill,
} from 'lucide-react-native';

export default function ScanScreen() {
  const router = useRouter();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [docType, setDocType] = useState<'lab_report' | 'prescription'>('lab_report');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStage, setProcessingStage] = useState<string>('Đang tải ảnh lên máy chủ an toàn...');

  // 1. Thu nhận ảnh từ Camera thiết bị (On-Device Hardware Capture)
  const handlePickCamera = async () => {
    try {
      // Yêu cầu cấp quyền truy cập Camera phần cứng
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Cần quyền máy ảnh', 'Bác vui lòng cho phép ứng dụng dùng máy ảnh để chụp phiếu khám nhé.');
        return;
      }

      // Khởi động Camera với chất lượng nén ảnh tối ưu 90% (vừa rõ nét vừa giảm dung lượng mạng)
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Lỗi chụp ảnh', e.message || 'Không thể mở máy ảnh lúc này.');
    }
  };

  // 2. Thu nhận ảnh từ Thư viện ảnh có sẵn trong máy (Local Photo Gallery)
  const handlePickLibrary = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch (e: any) {
      Alert.alert('Lỗi chọn ảnh', e.message || 'Không thể truy cập thư viện ảnh.');
    }
  };

  // 3. Kích hoạt Pipeline AI số hóa và bóc tách tài liệu y tế
  const handleUploadAndProcess = async () => {
    if (!selectedImage) return;

    setIsProcessing(true);
    setProcessingStage('Đang tải ảnh lên máy chủ & che thông tin cá nhân PII...');

    try {
      const filename = `scan_${Date.now()}.jpg`;
      // Tải ảnh lên và nhận về Document ID để theo dõi tiến trình
      const uploadRes = await api.uploadDocument(selectedImage, filename, docType);
      const documentId = uploadRes.document_id;

      // 4. Cơ chế thăm dò tiến độ xử lý AI (Asynchronous Polling Engine)
      // Dừng ngay khi Worker hoàn tất OCR & trích xuất xong bảng chỉ số/đơn thuốc
      setProcessingStage('AI đang nhận diện chữ & tra cứu RAG...');
      let attempts = 0;
      const POLL_INTERVAL_MS = 2500; // Thăm dò định kỳ 2.5 giây / lần để giảm tải mạng
      const MAX_POLL_ATTEMPTS = 25;  // Giới hạn thời gian tối đa ~60 giây
      let completedDoc = null;

      while (attempts < MAX_POLL_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        attempts += 1;
        try {
          const checkDoc = await api.getDocument(documentId);
          // Kiểm tra xem dữ liệu đã được số hóa xong chưa
          const hasData = (checkDoc?.lab_results && checkDoc.lab_results.length > 0) ||
                          (checkDoc?.medications && checkDoc.medications.length > 0);
          const isDone = checkDoc && (
            checkDoc.status === 'needs_review' ||
            checkDoc.status === 'confirmed' ||
            checkDoc.status === 'rejected' ||
            hasData
          );

          if (isDone) {
            completedDoc = checkDoc;
            break; // Đã xử lý xong -> Thoát vòng lặp ngay lập tức!
          }
          // Cập nhật thông báo tiến trình cho người dùng yên tâm chờ đợi
          if (attempts === 2) setProcessingStage('Đang phân tích chỉ số y khoa bằng AI...');
          if (attempts === 5) setProcessingStage('Đang tra cứu giải thích y khoa (RAG)...');
        } catch {
          // Máy chủ đang trong quá trình xử lý ngầm, tiếp tục chờ lần thăm dò tiếp theo
        }
      }

      setIsProcessing(false);
      setSelectedImage(null);

      // Chuyển hướng người dùng sang trang chi tiết kết quả đã được giải thích
      router.push(`/document/${documentId}` as any);
    } catch (e: any) {
      setIsProcessing(false);
      Alert.alert('Lỗi xử lý', e.message || 'Không thể số hóa tài liệu này. Bác vui lòng thử lại ảnh chụp rõ nét hơn.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <HeaderBar title="Quét & Đọc Tài Liệu" subtitle="Chụp phiếu xét nghiệm hoặc đơn thuốc" />

      <ScrollView contentContainerStyle={styles.container}>
        {/* Document Type Selector */}
        <View style={styles.docTypeWrapper}>
          <Text style={styles.sectionLabel} allowFontScaling={false}>
            Chọn loại phiếu cần đọc:
          </Text>
          <View style={styles.typeButtonsRow}>
            <TouchableOpacity
              style={[styles.typeBtn, docType === 'lab_report' && styles.typeBtnActive]}
              onPress={() => setDocType('lab_report')}
              activeOpacity={0.8}
            >
              <FileSpreadsheet size={16} color={docType === 'lab_report' ? '#FFFFFF' : Colors.primaryDark} style={{ flexShrink: 0 }} />
              <Text
                style={[styles.typeBtnText, docType === 'lab_report' && styles.typeBtnTextActive]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                Phiếu Xét Nghiệm
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.typeBtn, docType === 'prescription' && styles.typeBtnActive]}
              onPress={() => setDocType('prescription')}
              activeOpacity={0.8}
            >
              <Pill size={16} color={docType === 'prescription' ? '#FFFFFF' : Colors.primaryDark} style={{ flexShrink: 0 }} />
              <Text
                style={[styles.typeBtnText, docType === 'prescription' && styles.typeBtnTextActive]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                Đơn Thuốc Bác Sĩ
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Selected Image Preview or Capture Placeholder */}
        {selectedImage ? (
          <View style={styles.previewContainer}>
            <Image source={{ uri: selectedImage }} style={styles.previewImage} resizeMode="contain" />

            <View style={styles.previewControls}>
              <TouchableOpacity
                style={styles.confirmUploadBtn}
                onPress={handleUploadAndProcess}
                activeOpacity={0.85}
              >
                <UploadCloud size={20} color="#FFFFFF" style={{ flexShrink: 0 }} />
                <Text style={styles.confirmUploadText} numberOfLines={1}>
                  Tiến Hành Phân Tích
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.retakeBtn}
                onPress={() => setSelectedImage(null)}
                activeOpacity={0.7}
              >
                <RotateCcw size={18} color={Colors.textMain} style={{ flexShrink: 0 }} />
                <Text style={styles.retakeBtnText} numberOfLines={1}>
                  Chụp lại hoặc chọn ảnh khác
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.cameraPlaceholder}>
            {/* Guide frame */}
            <View style={styles.scanTargetBox}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />

              <Camera size={44} color={Colors.primary} style={{ opacity: 0.8 }} />
              <Text style={styles.guideText} allowFontScaling={false}>
                Đặt phiếu xét nghiệm hoặc đơn thuốc ngay ngắn trong khung hình
              </Text>
            </View>

            {/* Action Buttons: Camera and Library */}
            <View style={styles.actionButtons}>
              <TouchableOpacity
                style={styles.primaryCaptureBtn}
                onPress={handlePickCamera}
                activeOpacity={0.85}
              >
                <Camera size={22} color="#FFFFFF" style={{ flexShrink: 0 }} />
                <Text style={styles.primaryCaptureText} numberOfLines={1} allowFontScaling={false}>
                  Mở Máy Ảnh Chụp Ngay
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryPickerBtn}
                onPress={handlePickLibrary}
                activeOpacity={0.7}
              >
                <ImageIcon size={18} color={Colors.primaryDark} style={{ flexShrink: 0 }} />
                <Text style={styles.secondaryPickerText} numberOfLines={1} allowFontScaling={false}>
                  Chọn ảnh sẵn từ Thư viện
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Elderly Tips Card */}
        <View style={styles.tipsCard}>
          <View style={styles.tipsHeader}>
            <AlertTriangle size={18} color="#C2410C" style={{ flexShrink: 0 }} />
            <Text style={styles.tipsTitle} allowFontScaling={false}>
              Mẹo nhỏ để đọc kết quả chuẩn xác nhất:
            </Text>
          </View>
          <Text style={styles.tipItem} maxFontSizeMultiplier={1.1}>
            • Giữ yên tay, chụp nơi đủ ánh sáng, tránh bị bóng tay che khuất.
          </Text>
          <Text style={styles.tipItem} maxFontSizeMultiplier={1.1}>
            • Trải phẳng tờ giấy trước khi chụp, chụp thẳng đứng từ trên xuống.
          </Text>
          <Text style={styles.tipItem} maxFontSizeMultiplier={1.1}>
            • Hệ thống tự động xóa tên và địa chỉ để bảo vệ thông tin riêng tư.
          </Text>
        </View>
      </ScrollView>

      {/* Processing Modal */}
      <ProcessingModal visible={isProcessing} message={processingStage} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  docTypeWrapper: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  typeButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  typeBtnActive: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
    flexShrink: 1,
  },
  typeBtnTextActive: {
    color: '#FFFFFF',
  },
  cameraPlaceholder: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: 20,
  },
  scanTargetBox: {
    width: '100%',
    height: 240,
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: Colors.primary,
  },
  cornerTL: { top: 12, left: 12, borderTopWidth: 4, borderLeftWidth: 4 },
  cornerTR: { top: 12, right: 12, borderTopWidth: 4, borderRightWidth: 4 },
  cornerBL: { bottom: 12, left: 12, borderBottomWidth: 4, borderLeftWidth: 4 },
  cornerBR: { bottom: 12, right: 12, borderBottomWidth: 4, borderRightWidth: 4 },
  guideText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 14,
    maxWidth: 240,
    lineHeight: 20,
  },
  actionButtons: {
    width: '100%',
    gap: 10,
  },
  primaryCaptureBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryCaptureText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryPickerBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 16,
  },
  secondaryPickerText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  previewContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 16,
  },
  previewImage: {
    width: '100%',
    height: 320,
    borderRadius: 16,
    backgroundColor: '#000',
  },
  previewControls: {
    gap: 12,
    width: '100%',
  },
  confirmUploadBtn: {
    width: '100%',
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 16,
    paddingHorizontal: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmUploadText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    flexShrink: 0,
  },
  retakeBtn: {
    width: '100%',
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  retakeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMain,
  },
  tipsCard: {
    backgroundColor: Colors.warningBg,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
    gap: 6,
  },
  tipsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  tipsTitle: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.warningText,
  },
  tipItem: {
    fontSize: 13,
    color: '#7C2D12',
    lineHeight: 18,
    fontWeight: '500',
  },
});
