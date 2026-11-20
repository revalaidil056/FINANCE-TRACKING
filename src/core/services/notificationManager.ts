import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const UNDO_CATEGORY_ID = 'TRANSACTION_UNDO_CATEGORY';
export const UNDO_ACTION_ID = 'UNDO_TRANSACTION';

/**
 * Konfigurasi handler notifikasi default.
 * Memastikan notifikasi selalu muncul baik di foreground maupun background.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    priority: Notifications.AndroidNotificationPriority?.HIGH ?? 'high',
  }),
});

/**
 * Inisialisasi Kategori Notifikasi dengan Action Button 1-Tap Undo.
 */
export const initNotificationCategories = async (): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      await Notifications.setNotificationCategoryAsync(UNDO_CATEGORY_ID, [
        {
          identifier: UNDO_ACTION_ID,
          buttonTitle: 'BATALKAN (UNDO)',
          options: {
            opensAppToForeground: false,
          },
        },
      ]);

      // Buat channel notifikasi Android dengan properti yang aman untuk Expo Go & Native Build
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('transaction_alerts', {
          name: 'Notifikasi Transaksi Otomatis',
          importance: Notifications.AndroidImportance?.HIGH ?? 4,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#BFA181',
        });
      }
    }
  } catch (error) {
    console.log('[Notification] Inisialisasi kategori/channel dilewati di mode preview:', error);
  }
};

/**
 * Mengirim notifikasi lokal transaksi tercatat dengan tombol 1-Tap Undo.
 */
export const showTransactionLoggedNotification = async (payload: {
  tx_id: string;
  amount: number;
  type: string;
  wallet: string;
  note?: string;
  category?: string;
}): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    const typeText = payload.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
    const formattedAmount = payload.amount.toLocaleString('id-ID');
    const details = payload.note
      ? `${payload.wallet} • ${payload.note}`
      : `${payload.wallet} • ${payload.category || 'Transaksi'}`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `⚡ Transaksi Tercatat: Rp ${formattedAmount}`,
        body: `${typeText} (${details})`,
        data: {
          tx_id: payload.tx_id,
          amount: payload.amount,
          type: payload.type,
          wallet: payload.wallet,
        },
        categoryIdentifier: UNDO_CATEGORY_ID,
        sound: true,
        priority: Notifications.AndroidNotificationPriority?.HIGH ?? 'high',
      },
      trigger: null, // Segera tampilkan
    });
  } catch (error) {
    console.log('[Notification] Gagal menampilkan notifikasi transaksi:', error);
  }
};

/**
 * Mengirim notifikasi konfirmasi rollback transaksi.
 */
export const showTransactionUndoneNotification = async (payload: {
  amount: number;
  wallet: string;
}): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    const formattedAmount = payload.amount.toLocaleString('id-ID');
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Transaksi Dibatalkan (UNDO) ✅',
        body: `Saldo Rp ${formattedAmount} telah dipulihkan ke dompet ${payload.wallet}.`,
        sound: true,
        priority: Notifications.AndroidNotificationPriority?.HIGH ?? 'high',
      },
      trigger: null,
    });
  } catch (error) {
    console.log('[Notification] Gagal menampilkan notifikasi undo:', error);
  }
};