import { NativeModules, Platform, AppState, AppStateStatus } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { processScreenshotHeadless, executeUndoTransaction } from './screenshotProcessor';
import { UNDO_ACTION_ID } from './notificationManager';

const { ScreenshotServiceModule } = NativeModules;
const STORAGE_KEY_AUTO_SCAN = '@ft_auto_scan_enabled';
const STORAGE_KEY_LAST_MEDIA_ID = '@ft_last_processed_media_id';

let mediaLibrarySubscription: MediaLibrary.Subscription | null = null;
let notificationSubscription: Notifications.EventSubscription | null = null;
let appStateSubscription: any = null;
let isPollingActive = false;

/**
 * Daftarkan listener notifikasi push untuk aksi 1-Tap Undo.
 */
export const setupNotificationUndoListener = (): (() => void) => {
  if (Platform.OS === 'web') return () => {};

  if (notificationSubscription) {
    notificationSubscription.remove();
  }

  notificationSubscription = Notifications.addNotificationResponseReceivedListener(
    async (response) => {
      const actionIdentifier = response.actionIdentifier;
      if (
        actionIdentifier === UNDO_ACTION_ID ||
        actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER
      ) {
        const data = response.notification.request.content.data as Record<string, unknown>;
        if (actionIdentifier === UNDO_ACTION_ID && typeof data?.tx_id === 'string') {
          console.log('[Monitor] 1-Tap Undo ditekan dari Notifikasi untuk:', data.tx_id);
          await executeUndoTransaction(data.tx_id as string);
        }
      }
    }
  );

  return () => {
    if (notificationSubscription) {
      notificationSubscription.remove();
      notificationSubscription = null;
    }
  };
};

/**
 * Pengecekan screenshot terbaru secara lokal (in-app fallback).
 */
const checkLatestScreenshotInApp = async () => {
  if (Platform.OS === 'web') return;

  try {
    // Batasi pengecekan izin hanya untuk 'photo' agar tidak meminta izin AUDIO
    const { status } = await MediaLibrary.getPermissionsAsync(false, ['photo']);
    if (status !== 'granted') return;

    // Ambil foto terbaru
    const assets = await MediaLibrary.getAssetsAsync({
      first: 3,
      sortBy: [['creationTime', false]],
      mediaType: 'photo',
    });

    if (!assets.assets || assets.assets.length === 0) return;

    const lastProcessedId = await AsyncStorage.getItem(STORAGE_KEY_LAST_MEDIA_ID);
    const nowSec = Date.now() / 1000;

    for (const asset of assets.assets) {
      const filename = (asset.filename || '').toLowerCase();
      const uri = asset.uri || '';
      const isScreenshot =
        filename.includes('screenshot') ||
        uri.toLowerCase().includes('screenshot') ||
        uri.toLowerCase().includes('screenshots');

      // Batasi hanya screenshot dalam 20 detik terakhir
      const isRecent = asset.creationTime ? (nowSec - asset.creationTime / 1000) <= 20 : true;

      if (isScreenshot && isRecent && asset.id !== lastProcessedId) {
        await AsyncStorage.setItem(STORAGE_KEY_LAST_MEDIA_ID, asset.id);
        console.log('[Monitor] In-app fallback mendeteksi screenshot baru:', asset.id);
        await processScreenshotHeadless(asset.uri);
        break;
      }
    }
  } catch (e) {
    console.warn('[Monitor] checkLatestScreenshotInApp error:', e);
  }
};

/**
 * Memulai monitoring screenshot:
 * 1. Minta izin Notifikasi dan Media Library (khusus photo)
 * 2. Nyalakan Android Foreground Service (24/7) jika tersedia
 * 3. Aktifkan in-app listener fallback
 * 4. Simpan preferensi pengguna
 */
export const startAutoScanService = async (): Promise<boolean> => {
  if (Platform.OS === 'web') return false;

  try {
    // 1. Minta izin notifikasi
    try {
      const notifPerm = await Notifications.requestPermissionsAsync();
      if (notifPerm.status !== 'granted') {
        console.warn('[Monitor] Izin notifikasi tidak diberikan');
      }
    } catch (notifErr) {
      console.warn('[Monitor] Request izin notifikasi dilewati:', notifErr);
    }

    // 2. Minta izin akses galeri khusus 'photo' (mencegah error izin AUDIO di Expo Go)
    const mediaPerm = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
    if (mediaPerm.status !== 'granted') {
      console.warn('[Monitor] Izin galeri tidak diberikan');
      return false;
    }

    // 3. Jalankan Native Android Foreground Service jika ada (aktif di APK / Dev Build)
    if (ScreenshotServiceModule?.startMonitorService) {
      await ScreenshotServiceModule.startMonitorService();
      console.log('[Monitor] Native ScreenshotServiceModule berhasil dijalankan');
    }

    // 4. Jalankan in-app fallback listener
    if (!mediaLibrarySubscription) {
      mediaLibrarySubscription = MediaLibrary.addListener(() => {
        checkLatestScreenshotInApp();
      });
    }

    // 5. Jalankan pengecekan saat aplikasi kembali aktif
    if (!appStateSubscription) {
      appStateSubscription = AppState.addEventListener(
        'change',
        (nextAppState: AppStateStatus) => {
          if (nextAppState === 'active') {
            checkLatestScreenshotInApp();
          }
        }
      );
    }

    await AsyncStorage.setItem(STORAGE_KEY_AUTO_SCAN, 'true');
    return true;
  } catch (error) {
    console.warn('[Monitor] Auto-Scan Service tidak aktif penuh di mode preview:', error);
    return false;
  }
};

/**
 * Menghentikan monitoring screenshot.
 */
export const stopAutoScanService = async (): Promise<boolean> => {
  try {
    if (ScreenshotServiceModule?.stopMonitorService) {
      await ScreenshotServiceModule.stopMonitorService();
    }

    if (mediaLibrarySubscription) {
      mediaLibrarySubscription.remove();
      mediaLibrarySubscription = null;
    }

    if (appStateSubscription) {
      appStateSubscription.remove();
      appStateSubscription = null;
    }

    await AsyncStorage.setItem(STORAGE_KEY_AUTO_SCAN, 'false');
    return true;
  } catch (error) {
    console.error('[Monitor] Gagal menghentikan Auto-Scan Service:', error);
    return false;
  }
};

/**
 * Cek apakah layanan auto-scan saat ini aktif.
 */
export const isAutoScanServiceRunning = async (): Promise<boolean> => {
  try {
    if (ScreenshotServiceModule?.isServiceRunning) {
      const isRunning = await ScreenshotServiceModule.isServiceRunning();
      if (isRunning) return true;
    }

    const savedState = await AsyncStorage.getItem(STORAGE_KEY_AUTO_SCAN);
    return savedState !== 'false'; // Default aktif jika belum pernah dimatikan
  } catch {
    return true;
  }
};

/**
 * Meminta user untuk mengabaikan optimasi baterai (Doze mode) pada Android.
 */
export const requestIgnoreBatteryOptimizations = async (): Promise<boolean> => {
  if (Platform.OS === 'android' && ScreenshotServiceModule?.requestIgnoreBatteryOptimizations) {
    try {
      return await ScreenshotServiceModule.requestIgnoreBatteryOptimizations();
    } catch (e) {
      console.warn('[Monitor] requestIgnoreBatteryOptimizations error:', e);
      return false;
    }
  }
  return true;
};