import * as ImageManipulator from 'expo-image-manipulator';
import {
  parseTransactionFromImage,
  addTransactionAtomic,
  undoTransactionAtomic,
} from '../../features/transactions/api/transactionApi';
import {
  loadTransactionsCache,
  saveTransactionsCache,
  computeWalletBalances,
  saveWalletBalances,
  normalizeWallet,
  loadBudget,
} from '../utils/storage';
import {
  evaluateIncomeBudgetRecovery,
  syncBudgetsToWalletBalance,
} from '../utils/budgetRebalancer';
import {
  showTransactionLoggedNotification,
  showTransactionUndoneNotification,
} from './notificationManager';
import type { Transaction } from '../../features/transactions/types';

export type TransactionEventType = 'ADDED' | 'UNDONE';

export interface TransactionEvent {
  type: TransactionEventType;
  transaction: Transaction;
}

type EventListener = (event: TransactionEvent) => void;
const listeners: Set<EventListener> = new Set();

/**
 * Daftarkan listener event transaksi in-app (misalnya untuk Floating Snackbar & Dashboard).
 */
export const subscribeTransactionEvents = (
  listener: EventListener
): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const emitTransactionEvent = (event: TransactionEvent) => {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch (e) {
      console.warn('[Processor] Error in transaction event listener:', e);
    }
  });
};

/**
 * Memproses screenshot secara headless & senyap:
 * 1. Baca gambar ke memori dan kompres
 * 2. Ekstrak data via Gemini Multimodal Vision API di GAS
 * 3. Langsung buang gambar dari memori (tanpa upload / preview UI)
 * 4. Mutasi saldo langsung pada state lokal & Google Sheets
 * 5. Tampilkan push notification dengan tombol 1-Tap Undo
 */
export const processScreenshotHeadless = async (
  imageUri: string
): Promise<boolean> => {
  try {
    console.log('[Processor] Processing screenshot headless:', imageUri);

    // 1. Baca & kompres gambar ke base64 (resolusi optimal untuk OCR Vision)
    const manipulated = await ImageManipulator.manipulateAsync(
      imageUri,
      [{ resize: { width: 1024 } }],
      {
        compress: 0.6,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    const base64Data = manipulated.base64;
    if (!base64Data) {
      console.warn('[Processor] Gagal mengekstrak base64 dari screenshot');
      return false;
    }

    // 2. Kirim ke Vision AI di Google Apps Script
    const parseResult = await parseTransactionFromImage(base64Data, 'image/jpeg');

    // 3. Langsung buang referensi memori gambar (Strict Rule #2)
    manipulated.base64 = undefined;

    if (parseResult.status !== 'success' || !parseResult.data) {
      console.log('[Processor] Server response tidak valid atau gagal');
      return false;
    }

    const data = parseResult.data;
    if (!data.isValidTransaction || !data.amount || data.amount <= 0) {
      console.log('[Processor] Gambar bukan bukti transaksi valid. Diabaikan.');
      return false;
    }

    // 4. Generate client tx_id
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const tx_id = `TX-${Date.now()}-${randomSuffix}`;
    const now = new Date().toISOString();
    const dateStr = data.date || now.split('T')[0];

    const newTransaction: Transaction = {
      id: tx_id,
      date: dateStr,
      type: data.type || 'expense',
      amount: Number(data.amount) || 0,
      wallet: normalizeWallet(data.wallet),
      category: data.category || 'Lainnya',
      note: data.note || 'Auto Screenshot',
      source: data.source || 'AUTO_SCREENSHOT',
      status: 'ACTIVE',
    };

    // 5. Mutasi saldo langsung di Google Sheets secara atomic
    addTransactionAtomic({
      tx_id: newTransaction.id,
      date: newTransaction.date,
      type: newTransaction.type,
      amount: newTransaction.amount,
      wallet: newTransaction.wallet,
      category: newTransaction.category,
      note: newTransaction.note,
      source: newTransaction.source,
    }).catch((err) => {
      console.warn('[Processor] Sync GAS addTransactionAtomic background error:', err);
    });

    // 6. Mutasi saldo langsung di state lokal (AsyncStorage)
    const cachedTransactions = await loadTransactionsCache();
    // Hindari duplikasi jika id sudah ada
    const updatedTransactions = [
      newTransaction,
      ...cachedTransactions.filter((t) => t.id !== tx_id),
    ];
    await saveTransactionsCache(updatedTransactions);

    const updatedBalances = computeWalletBalances(updatedTransactions);
    await saveWalletBalances(updatedBalances);

    // 7. Evaluasi pemulihan anggaran jika ada pemasukan (income) baru
    if (newTransaction.type === 'income') {
      try {
        await evaluateIncomeBudgetRecovery(updatedTransactions);
      } catch (err) {
        console.warn('[Processor] Error in evaluateIncomeBudgetRecovery:', err);
      }
    }

    // 8. Tampilkan push notification dengan tombol 1-Tap Undo
    await showTransactionLoggedNotification({
      tx_id: newTransaction.id,
      amount: newTransaction.amount,
      type: newTransaction.type,
      wallet: newTransaction.wallet,
      note: newTransaction.note,
      category: newTransaction.category,
    });

    // 9. Beri tahu subscriber in-app (Floating Snackbar & Dashboard)
    emitTransactionEvent({
      type: 'ADDED',
      transaction: newTransaction,
    });

    console.log('[Processor] Transaksi berhasil dicatat dan saldo termutasi:', tx_id);
    return true;
  } catch (error) {
    console.error('[Processor] Error processing screenshot headless:', error);
    return false;
  }
};

/**
 * Rollback transaksi secara instan (1-Tap Undo):
 * 1. Revert balance delta di Google Sheets secara atomic
 * 2. Tandai status transaksi lokal sebagai "UNDONE"
 * 3. Update saldo lokal langsung
 * 4. Tampilkan notifikasi konfirmasi dan update UI
 */
export const executeUndoTransaction = async (tx_id: string): Promise<boolean> => {
  try {
    console.log('[Processor] Executing 1-Tap Undo for tx_id:', tx_id);

    // 1. Panggil API rollback di Google Apps Script secara atomic
    undoTransactionAtomic(tx_id).catch((err) => {
      console.warn('[Processor] Sync GAS undoTransactionAtomic background error:', err);
    });

    // 2. Update cache transaksi lokal
    const cachedTransactions = await loadTransactionsCache();
    let undoneTx: Transaction | undefined;

    const updatedTransactions = cachedTransactions.map((tx) => {
      if (tx.id === tx_id) {
        undoneTx = { ...tx, status: 'UNDONE' };
        return undoneTx;
      }
      return tx;
    });

    if (!undoneTx) {
      console.warn('[Processor] Transaksi tidak ditemukan di cache untuk undo:', tx_id);
      return false;
    }

    await saveTransactionsCache(updatedTransactions);

    // 3. Recalculate saldo lokal (transaksi UNDONE otomatis diabaikan)
    const updatedBalances = computeWalletBalances(updatedTransactions);
    await saveWalletBalances(updatedBalances);

    // 4. Evaluasi ulang anggaran saat transaksi dibatalkan (Keamanan Rollback)
    try {
      if (undoneTx.type === 'expense') {
        // Pembatalan pengeluaran menambah saldo, berpotensi memulihkan anggaran yang terpotong
        await evaluateIncomeBudgetRecovery(updatedTransactions);
      } else if (undoneTx.type === 'income') {
        // Pembatalan pemasukan mengurangi saldo, sesuaikan anggaran jika saldo menipis
        const totalBal =
          (updatedBalances.Cash || 0) +
          (updatedBalances.Bank || 0) +
          (updatedBalances['E-Wallet'] || 0);
        const now = new Date();
        const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const catSpent: Record<string, number> = {};
        for (const t of updatedTransactions) {
          if (t.status === 'UNDONE' || t.type !== 'expense') continue;
          if (t.date.startsWith(currentMonth)) {
            catSpent[t.category] = (catSpent[t.category] || 0) + (Number(t.amount) || 0);
          }
        }
        const curBudget = await loadBudget();
        await syncBudgetsToWalletBalance(totalBal, curBudget, catSpent);
      }
    } catch (budgetErr) {
      console.warn('[Processor] Error updating budget on undo rollback:', budgetErr);
    }

    // 5. Kirim notifikasi konfirmasi pembatalan
    await showTransactionUndoneNotification({
      amount: undoneTx.amount,
      wallet: undoneTx.wallet,
    });

    // 6. Beri tahu subscriber in-app
    emitTransactionEvent({
      type: 'UNDONE',
      transaction: undoneTx,
    });

    console.log('[Processor] 1-Tap Undo selesai untuk tx_id:', tx_id);
    return true;
  } catch (error) {
    console.error('[Processor] Error executing undo transaction:', error);
    return false;
  }
};
