import { GAS_WEB_APP_URL, API_TIMEOUT } from '../../../core/constants/api';
import {
  saveTransactionsCache,
  loadTransactionsCache,
  normalizeWallet,
} from '../../../core/utils/storage';
import { evaluateIncomeBudgetRecovery } from '../../../core/utils/budgetRebalancer';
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
      return {
        status: 'error',
        message: 'Server mengembalikan respons tidak valid.',
      };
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
        const rawWallet = item.wallet ?? item.Wallet ?? item.WALLET;
        const rawTargetWallet =
          item.targetWallet ?? item.TargetWallet ?? item.target_wallet;

        const cleanType = String(
          item.type ?? item.Type ?? 'expense'
        ).toLowerCase();
        const validType = (['income', 'expense', 'transfer'].includes(cleanType)
          ? cleanType
          : 'expense') as Transaction['type'];

        return {
          id: String(item.id ?? item.ID ?? ''),
          date: String(item.date ?? item.Date ?? ''),
          type: validType,
          category: String(item.category ?? item.Category ?? ''),
          wallet: normalizeWallet(rawWallet),
          targetWallet: rawTargetWallet
            ? normalizeWallet(rawTargetWallet)
            : undefined,
          amount: Number(item.amount ?? item.Amount ?? 0),
          note: String(item.note ?? item.Note ?? ''),
          source: String(item.source ?? item.Source ?? 'Manual'),
          status: (item.status === 'UNDONE' || item.Status === 'UNDONE'
            ? 'UNDONE'
            : 'ACTIVE') as Transaction['status'],
        };
      });

      // Cache ke AsyncStorage
      await saveTransactionsCache(transactions);

      // Evaluasi pemulihan anggaran otomatis jika saldo mencukupi dari pemasukan baru
      try {
        await evaluateIncomeBudgetRecovery(transactions);
      } catch (recoveryErr) {
        // Abaikan error background recovery agar tidak memblok fetch
      }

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
  const normalizedTargetWallet = payload.targetWallet
    ? normalizeWallet(payload.targetWallet)
    : undefined;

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
  const normalizedTargetWallet = transaction.targetWallet
    ? normalizeWallet(transaction.targetWallet)
    : undefined;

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
// PARSE RECEIPT (POST action=parse_receipt)
// ──────────────────────────────────────────

export interface ParseReceiptResult {
  status: 'success' | 'error';
  message?: string;
  data?: {
    isValidTransaction: boolean;
    type?: 'income' | 'expense';
    amount?: number;
    wallet?: string;
    source?: string;
    category?: string;
    date?: string;
    note?: string;
  };
}

/**
 * Mengirim gambar base64 ke Google Apps Script untuk dianalisis
 * secara multimodal menggunakan Gemini 2.5 Flash Vision.
 * Timeout 30 detik untuk image processing.
 */
export const parseTransactionFromImage = async (
  imageBase64: string,
  mimeType: string = 'image/jpeg'
): Promise<ParseReceiptResult> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action: 'parse_receipt',
        imageBase64,
        mimeType,
      }),
      signal: controller.signal,
      redirect: 'follow',
    });

    const text = await response.text();
    try {
      return JSON.parse(text) as ParseReceiptResult;
    } catch {
      console.error('[API] parse_receipt response bukan JSON:', text.substring(0, 500));
      return { status: 'error', message: 'Server mengembalikan respons tidak valid.' };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menghubungi server.';
    console.error('[API] parseTransactionFromImage error:', message);
    return { status: 'error', message };
  } finally {
    clearTimeout(timeoutId);
  }
};

// ──────────────────────────────────────────
// ATOMIC ADD TRANSACTION (Direct Balance Mutation)
// ──────────────────────────────────────────

export interface AddTransactionAtomicPayload {
  tx_id?: string;
  id?: string;
  date?: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  wallet: string;
  targetWallet?: string;
  category: string;
  note?: string;
  source?: string;
}

export const addTransactionAtomic = async (
  payload: AddTransactionAtomicPayload
): Promise<ApiResponse> => {
  const normalizedWallet = normalizeWallet(payload.wallet);
  const normalizedTargetWallet = payload.targetWallet
    ? normalizeWallet(payload.targetWallet)
    : undefined;

  const result = await safeFetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      action: 'ADD_TRANSACTION',
      ...payload,
      tx_id: payload.tx_id || payload.id,
      wallet: normalizedWallet,
      targetWallet: normalizedTargetWallet,
      source: payload.source || 'AUTO_SCREENSHOT',
    }),
  });

  return result;
};

// ──────────────────────────────────────────
// ATOMIC UNDO TRANSACTION (1-Tap Quick Undo)
// ──────────────────────────────────────────

export const undoTransactionAtomic = async (
  tx_id: string
): Promise<ApiResponse> => {
  const result = await safeFetch(GAS_WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      action: 'UNDO_TRANSACTION',
      tx_id,
    }),
  });

  return result;
};

