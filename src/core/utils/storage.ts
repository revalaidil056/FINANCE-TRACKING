import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Transaction, WalletBalance, BudgetMap, WalletType } from '../../features/transactions/types';

const KEYS = {
  TRANSACTIONS: '@ft_transactions_cache',
  WALLET_BALANCES: '@ft_wallet_balances',
  BUDGET: '@ft_budget_monthly',
  BASELINE_SNAPSHOT: '@ft_budget_baseline_snapshot',
  IS_BUDGET_CAPPED: '@ft_is_budget_capped',
  AUTO_ADJUST_TO_BALANCE: '@ft_auto_adjust_to_balance',
  RECOVERY_OFFER: '@ft_budget_recovery_offer',
  RECOVERY_NOTICE: '@ft_budget_recovery_notice',
} as const;

export interface BudgetRecoveryOffer {
  type: 'FULL' | 'PARTIAL';
  shortfallCovered?: number;
  newTotalLimit?: number;
  targetBudget: BudgetMap;
  message: string;
}

export interface BudgetRecoveryNotice {
  mode: 'AUTO_FULL' | 'AUTO_PARTIAL';
  restoredAmount?: number;
  message: string;
}

/**
 * Normalisasi teks dompet (case-insensitive & trim)
 * Memastikan selalu mengembalikan 'Cash' | 'Bank' | 'E-Wallet'.
 */
export const normalizeWallet = (val?: any): WalletType => {
  if (!val) return 'Cash';
  const str = String(val).trim().toLowerCase();
  if (str === 'bank' || str.includes('bank') || str.includes('rekening')) {
    return 'Bank';
  }
  if (
    str === 'e-wallet' ||
    str === 'ewallet' ||
    str === 'e_wallet' ||
    str.includes('wallet') ||
    str.includes('gopay') ||
    str.includes('ovo') ||
    str.includes('dana') ||
    str.includes('shopeepay') ||
    str.includes('shopee')
  ) {
    return 'E-Wallet';
  }
  return 'Cash';
};

// ──────────────────────────────────────────
// Transaksi
// ──────────────────────────────────────────

export const saveTransactionsCache = async (data: Transaction[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.TRANSACTIONS, JSON.stringify(data));
  } catch (e) {
    console.warn('[Storage] saveTransactionsCache error:', e);
  }
};

export const loadTransactionsCache = async (): Promise<Transaction[]> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.TRANSACTIONS);
    if (!raw) return [];
    return JSON.parse(raw) as Transaction[];
  } catch (e) {
    console.warn('[Storage] loadTransactionsCache error:', e);
    return [];
  }
};

export const clearTransactionsCache = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(KEYS.TRANSACTIONS);
  } catch (e) {
    console.warn('[Storage] clearTransactionsCache error:', e);
  }
};

// ──────────────────────────────────────────
// Saldo Dompet
// ──────────────────────────────────────────

const DEFAULT_BALANCES: WalletBalance = {
  Cash: 0,
  Bank: 0,
  'E-Wallet': 0,
};

export const saveWalletBalances = async (balances: WalletBalance): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.WALLET_BALANCES, JSON.stringify(balances));
  } catch (e) {
    console.warn('[Storage] saveWalletBalances error:', e);
  }
};

export const loadWalletBalances = async (): Promise<WalletBalance> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.WALLET_BALANCES);
    if (!raw) return { ...DEFAULT_BALANCES };
    return JSON.parse(raw) as WalletBalance;
  } catch (e) {
    console.warn('[Storage] loadWalletBalances error:', e);
    return { ...DEFAULT_BALANCES };
  }
};

/**
 * Hitung saldo dompet dari array transaksi.
 * Menghitung seluruh transaksi:
 * - income: menambah saldo dompet terkait
 * - expense: mengurangi saldo dompet terkait
 * - transfer: mengurangi wallet asal dan menambah targetWallet
 * Seluruh nama dompet dinormalisasi terlebih dahulu.
 */
export const computeWalletBalances = (transactions: Transaction[]): WalletBalance => {
  const balances: WalletBalance = { Cash: 0, Bank: 0, 'E-Wallet': 0 };

  for (const t of transactions) {
    // Abaikan transaksi yang telah dibatalkan (UNDONE)
    if (t.status === 'UNDONE') {
      continue;
    }

    const w = normalizeWallet(t.wallet);
    const amt = Number(t.amount) || 0;

    if (t.type === 'income') {
      balances[w] = (balances[w] || 0) + amt;
    } else if (t.type === 'expense') {
      balances[w] = (balances[w] || 0) - amt;
    } else if (t.type === 'transfer') {
      balances[w] = (balances[w] || 0) - amt;
      if (t.targetWallet) {
        const tw = normalizeWallet(t.targetWallet);
        balances[tw] = (balances[tw] || 0) + amt;
      }
    }
  }

  return balances;
};

// ──────────────────────────────────────────
// Anggaran Bulanan
// ──────────────────────────────────────────

export const saveBudget = async (budget: BudgetMap): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.BUDGET, JSON.stringify(budget));
  } catch (e) {
    console.warn('[Storage] saveBudget error:', e);
  }
};

export const loadBudget = async (): Promise<BudgetMap> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.BUDGET);
    if (!raw) return {};
    return JSON.parse(raw) as BudgetMap;
  } catch (e) {
    console.warn('[Storage] loadBudget error:', e);
    return {};
  }
};

// ──────────────────────────────────────────
// Baseline Snapshot & Budget Recovery
// ──────────────────────────────────────────

export const saveBaselineSnapshot = async (snapshot: BudgetMap): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.BASELINE_SNAPSHOT, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('[Storage] saveBaselineSnapshot error:', e);
  }
};

export const loadBaselineSnapshot = async (): Promise<BudgetMap | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.BASELINE_SNAPSHOT);
    if (!raw) return null;
    return JSON.parse(raw) as BudgetMap;
  } catch (e) {
    console.warn('[Storage] loadBaselineSnapshot error:', e);
    return null;
  }
};

export const clearBaselineSnapshot = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(KEYS.BASELINE_SNAPSHOT);
  } catch (e) {
    console.warn('[Storage] clearBaselineSnapshot error:', e);
  }
};

export const getIsBudgetCapped = async (): Promise<boolean> => {
  try {
    const val = await AsyncStorage.getItem(KEYS.IS_BUDGET_CAPPED);
    return val === 'true';
  } catch (e) {
    console.warn('[Storage] getIsBudgetCapped error:', e);
    return false;
  }
};

export const setIsBudgetCapped = async (capped: boolean): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.IS_BUDGET_CAPPED, capped ? 'true' : 'false');
  } catch (e) {
    console.warn('[Storage] setIsBudgetCapped error:', e);
  }
};

export const getAutoAdjustToBalance = async (): Promise<boolean> => {
  try {
    const val = await AsyncStorage.getItem(KEYS.AUTO_ADJUST_TO_BALANCE);
    if (val === null) return true; // Default: true (aktif)
    return val === 'true';
  } catch (e) {
    console.warn('[Storage] getAutoAdjustToBalance error:', e);
    return true;
  }
};

export const setAutoAdjustToBalance = async (enabled: boolean): Promise<void> => {
  try {
    await AsyncStorage.setItem(KEYS.AUTO_ADJUST_TO_BALANCE, enabled ? 'true' : 'false');
  } catch (e) {
    console.warn('[Storage] setAutoAdjustToBalance error:', e);
  }
};

export const saveRecoveryOffer = async (offer: BudgetRecoveryOffer | null): Promise<void> => {
  try {
    if (!offer) {
      await AsyncStorage.removeItem(KEYS.RECOVERY_OFFER);
    } else {
      await AsyncStorage.setItem(KEYS.RECOVERY_OFFER, JSON.stringify(offer));
    }
  } catch (e) {
    console.warn('[Storage] saveRecoveryOffer error:', e);
  }
};

export const loadRecoveryOffer = async (): Promise<BudgetRecoveryOffer | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.RECOVERY_OFFER);
    if (!raw) return null;
    return JSON.parse(raw) as BudgetRecoveryOffer;
  } catch (e) {
    console.warn('[Storage] loadRecoveryOffer error:', e);
    return null;
  }
};

export const saveRecoveryNotice = async (notice: BudgetRecoveryNotice | null): Promise<void> => {
  try {
    if (!notice) {
      await AsyncStorage.removeItem(KEYS.RECOVERY_NOTICE);
    } else {
      await AsyncStorage.setItem(KEYS.RECOVERY_NOTICE, JSON.stringify(notice));
    }
  } catch (e) {
    console.warn('[Storage] saveRecoveryNotice error:', e);
  }
};

export const loadRecoveryNotice = async (): Promise<BudgetRecoveryNotice | null> => {
  try {
    const raw = await AsyncStorage.getItem(KEYS.RECOVERY_NOTICE);
    if (!raw) return null;
    return JSON.parse(raw) as BudgetRecoveryNotice;
  } catch (e) {
    console.warn('[Storage] loadRecoveryNotice error:', e);
    return null;
  }
};

// ──────────────────────────────────────────
// Pembersihan Planning Anggaran
// ──────────────────────────────────────────

export const clearBudget = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(KEYS.BUDGET);
  } catch (e) {
    console.warn('[Storage] clearBudget error:', e);
  }
};

/**
 * Hapus seluruh perencanaan anggaran aktif secara tuntas:
 * - Batas anggaran bulanan (@ft_budget_monthly)
 * - Snapshot baseline (@ft_budget_baseline_snapshot)
 * - Status isBudgetCapped (@ft_is_budget_capped)
 * - Tawaran & notifikasi recovery (@ft_budget_recovery_offer, @ft_budget_recovery_notice)
 * - Baseline budget bulanan & log realokasi
 *
 * Catatan: Riwayat transaksi dan saldo dompet TIDAK AKAN DIHAPUS.
 */
export const clearAllBudgetPlanning = async (monthStr?: string): Promise<void> => {
  try {
    const now = new Date();
    const currentMonth =
      monthStr || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    // Hapus key utama anggaran
    await AsyncStorage.multiRemove([
      KEYS.BUDGET,
      KEYS.BASELINE_SNAPSHOT,
      KEYS.IS_BUDGET_CAPPED,
      KEYS.RECOVERY_OFFER,
      KEYS.RECOVERY_NOTICE,
    ]);

    // Hapus baseline & logs untuk bulan terkait serta seluruh key relasi budget
    const allKeys = await AsyncStorage.getAllKeys();
    const keysToRemove = allKeys.filter(
      (k) =>
        k.startsWith('@ft_baseline_budget_') ||
        k.startsWith('@ft_reallocation_logs_')
    );
    if (keysToRemove.length > 0) {
      await AsyncStorage.multiRemove(keysToRemove);
    }
  } catch (e) {
    console.warn('[Storage] clearAllBudgetPlanning error:', e);
  }
};

/**
 * Hapus batas anggaran untuk satu pos kategori tertentu saja.
 */
export const removeCategoryBudget = async (
  categoryName: string,
  monthStr?: string
): Promise<BudgetMap> => {
  try {
    const current = await loadBudget();
    const updated = { ...current };
    delete updated[categoryName];

    await saveBudget(updated);

    const now = new Date();
    const currentMonth =
      monthStr || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    // Update baseline budget bulan ini jika ada
    const baseKey = `@ft_baseline_budget_${currentMonth}`;
    const rawBaseline = await AsyncStorage.getItem(baseKey);
    if (rawBaseline) {
      const baseMap = JSON.parse(rawBaseline) as BudgetMap;
      delete baseMap[categoryName];
      await AsyncStorage.setItem(baseKey, JSON.stringify(baseMap));
    }

    // Update snapshot baseline jika ada
    const snapshot = await loadBaselineSnapshot();
    if (snapshot) {
      const updatedSnapshot = { ...snapshot };
      delete updatedSnapshot[categoryName];
      await saveBaselineSnapshot(updatedSnapshot);
    }

    return updated;
  } catch (e) {
    console.warn('[Storage] removeCategoryBudget error:', e);
    return {};
  }
};
