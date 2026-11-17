import React, { useState } from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  parseTransactionFromScreenshot,
  ParsedScreenshotTransaction,
} from '../utils/receiptParser';

interface ScreenshotScannerButtonProps {
  onExtracted: (data: ParsedScreenshotTransaction) => void;
  extractTextFromBase64: (base64Image: string) => Promise<string>;
}

export const ScreenshotScannerButton: React.FC<
  ScreenshotScannerButtonProps
> = ({ onExtracted, extractTextFromBase64 }) => {
  const [isScanning, setIsScanning] = useState(false);

  const handleSelectScreenshot = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Izin Galeri Diperlukan',
        'Aktifkan izin akses foto agar aplikasi dapat membaca screenshot transaksi.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]?.base64) {
      return;
    }

    try {
      setIsScanning(true);
      const rawText = await extractTextFromBase64(result.assets[0].base64);

      if (!rawText || !rawText.trim()) {
        Alert.alert(
          'Teks Tidak Terbaca',
          'Pastikan gambar adalah screenshot bukti transaksi yang jelas.'
        );
        return;
      }

      const parsed = parseTransactionFromScreenshot(rawText);
      onExtracted(parsed);
      Alert.alert(
        'Berhasil Dipindai',
        'Data transaksi sudah diisi otomatis. Silakan periksa kembali sebelum menyimpan.'
      );
    } catch (error) {
      Alert.alert(
        'Gagal Memindai',
        'Terjadi kendala saat membaca teks dari screenshot.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.button, isScanning && styles.buttonDisabled]}
      onPress={handleSelectScreenshot}
      disabled={isScanning}
      activeOpacity={0.8}
    >
      {isScanning ? (
        <ActivityIndicator color="#1C1C1C" />
      ) : (
        <Text style={styles.buttonText}>Isi Otomatis dari SS Transaksi</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#BFA181',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#1C1C1C',
    fontSize: 15,
    fontWeight: '700',
  },
});