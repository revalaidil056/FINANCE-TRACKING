import { GAS_WEB_APP_URL, API_TIMEOUT } from '../../../core/constants/api';
import {
  saveTransactionsCache,
  loadTransactionsCache,
  normalizeWallet,
} from '../../../core/utils/storage';
import type {
  Transaction,
  CreateTransactionPayload,
  ApiResponse,
} from '../types';

export { normalizeWallet };

/**
 * Baca respons sebagai teks terlebih dahulu sebelum JSON.parse
 * agar aman jika server mengembalikan HTML error.
 */
const safeFetch = async (
  url: string,
  options: RequestInit
): Promise<ApiResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      redirect: 'follow',
    });

    const text = await response.text();

    try {
      return JSON.parse(text) as ApiResponse;
    } catch {
      console.error('[API] Response bukan JSON:', text.substring(0, 500));
      return { status: 'error', message: 'Server mengembalikan respons tidak valid.' };
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Terjadi kesalahan jaringan.';
    console.error('[API] fetch error:', message);
    return { status: 'error', message };
  } finally {
    clearTimeout(timeoutId);
  }
};

// ──────────────────────────────────────────
// FETCH (GET)
// ──────────────────────────────────────────

/**
 * Mengambil seluruh riwayat transaksi dari Google Apps Script.
 * Membaca field `wallet` secara fleksibel (mendukung `wallet` maupun `Wallet`)
 * dan menormalisasikan nilainya menjadi 'Cash' | 'Bank' | 'E-Wallet'.
 */
export const fetchTransactions = async (): Promise<Transaction[]> => {
  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'GET',
      redirect: 'follow',
    });

    const text = await response.text();

    let result: ApiResponse<any[]>;
    try {
      result = JSON.parse(text);
    } catch {
      console.error('[API] GET response bukan JSON');
      return await loadTransactionsCache();
    }

    if (result.status === 'success' && Array.isArray(result.data)) {
      const transactions: Transaction[] = result.data.map((item: any) => {
        // Baca field wallet & targetWallet secara fleksibel (case-insensitive keys)
        const rawWallet = item.wallet ?? item.Wallet ?? item.WALLET;
        const rawTargetWallet = item.targetWallet ?? item.TargetWallet ?? item.target_wallet;

        const cleanType = String(item.type ?? item.Type ?? 'expense').toLowerCase();
        const validType = (['income', 'expense', 'transfer'].includes(cleanType)
          ? cleanType
          : 'expense') as Transaction['type'];

        return {
          id: String(item.id ?? item.ID ?? ''),
          date: String(item.date ?? item.Date ?? ''),
          type: validType,
          category: String(item.category ?? item.Category ?? ''),
          wallet: normalizeWallet(rawWallet),
          targetWallet: rawTargetWallet ? normalizeWallet(rawTargetWallet) : undefined,
          amount: Number(item.amount ?? item.Amount ?? 0),
          note: String(item.note ?? item.Note ?? ''),
          source: String(item.source ?? item.Source ?? 'Manual'),
        };
      });

      // Cache ke AsyncStorage
      await saveTransactionsCache(transactions);
      return transactions;
    }

    console.warn('[API] GET response format tidak sesuai:', result);
    return await loadTransactionsCache();
  } catch (error) {
    console.error('[API] fetchTransactions error:', error);
    return await loadTransactionsCache();
  }
};

/**
 * Alias backward-compatible untuk fetchTransactions.
 */
export const getTransactions = fetchTransactions;

// ──────────────────────────────────────────
// CREATE (POST action=create)
// ──────────────────────────────────────────

export const createTransaction = async (
  payload: CreateTransactionPayload
): Promise<ApiResponse> => {
  const normalizedWallet = normalizeWallet(payload.wallet);
  const normalizedTargetWallet = payload.targetWallet ? normalizeWallet(payload.targetWallet) : undefined;

  const result = await safeFetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      action: 'create',
      ...payload,
      wallet: normalizedWallet,
      targetWallet: normalizedTargetWallet,
      source: payload.source || 'Manual',
    }),
  });

  if (result.status === 'success') {
    await fetchTransactions();
  }

  return result;
};

/**
 * Alias backward-compatible untuk createTransaction.
 */
export const addTransaction = createTransaction;

// ──────────────────────────────────────────
// UPDATE (POST action=update)
// ──────────────────────────────────────────

export const updateTransaction = async (
  transaction: Transaction
): Promise<ApiResponse> => {
  const normalizedWallet = normalizeWallet(transaction.wallet);
  const normalizedTargetWallet = transaction.targetWallet ? normalizeWallet(transaction.targetWallet) : undefined;

  const result = await safeFetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      action: 'update',
      ...transaction,
      wallet: normalizedWallet,
      targetWallet: normalizedTargetWallet,
      source: transaction.source || 'Manual',
    }),
  });

  if (result.status === 'success') {
    await fetchTransactions();
  }

  return result;
};

// ──────────────────────────────────────────
// DELETE (POST action=delete)
// ──────────────────────────────────────────

export const deleteTransaction = async (id: string): Promise<ApiResponse> => {
  const result = await safeFetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ action: 'delete', id }),
  });

  if (result.status === 'success') {
    await fetchTransactions();
  }

  return result;
};

// ──────────────────────────────────────────
// SYNC TRANSACTIONS FROM EMAIL (GMAIL)
// ──────────────────────────────────────────

export interface SyncEmailResult {
  status: 'success' | 'error';
  importedCount: number;
  message?: string;
  items?: any[];
}

/**
 * Memicu Google Apps Script untuk memeriksa email transaksi Gmail terbaru,
 * mengekstraknya menggunakan AI/Regex, dan menyimpan ke spreadsheet.
 */
export const syncTransactionsFromEmail = async (): Promise<SyncEmailResult> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT + 15_000);

  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ action: 'sync_emails' }),
      signal: controller.signal,
      redirect: 'follow',
    });

    const text = await response.text();
    let result: any;

    try {
      result = JSON.parse(text);
    } catch {
      return {
        status: 'error',
        importedCount: 0,
        message: 'Respons server tidak valid.',
      };
    }

    if (result.status === 'success') {
      // Refresh cache transaksi setelah sinkronisasi
      await fetchTransactions();
      return {
        status: 'success',
        importedCount: Number(result.importedCount) || 0,
        items: result.items || [],
        message: result.message,
      };
    }

    return {
      status: 'error',
      importedCount: 0,
      message: result.message || 'Gagal sinkronisasi email.',
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Terjadi kesalahan jaringan saat sync email.';
    return {
      status: 'error',
      importedCount: 0,
      message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
};
