import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Transaction, WalletBalance, BudgetMap, WalletType } from '../../features/transactions/types';

const KEYS = {
  TRANSACTIONS: '@ft_transactions_cache',
  WALLET_BALANCES: '@ft_wallet_balances',
  BUDGET: '@ft_budget_monthly',
} as const;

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
