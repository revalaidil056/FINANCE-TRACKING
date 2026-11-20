import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Transaction, BudgetMap } from '../../features/transactions/types';
import {
  loadBudget,
  saveBudget,
  saveBaselineSnapshot,
  loadBaselineSnapshot,
  clearBaselineSnapshot,
  getIsBudgetCapped,
  setIsBudgetCapped,
  getAutoAdjustToBalance,
  saveRecoveryOffer,
  loadRecoveryOffer,
  saveRecoveryNotice,
  loadRecoveryNotice,
  computeWalletBalances,
  clearAllBudgetPlanning,
  removeCategoryBudget,
  type BudgetRecoveryOffer,
  type BudgetRecoveryNotice,
} from './storage';

export { clearAllBudgetPlanning, removeCategoryBudget };

export interface ReallocationItem {
  id: string;
  fromCategory: string;
  toCategory: string;
  amount: number;
  timestamp: number;
  month: string; // YYYY-MM
}

export interface CategoryBudgetHealth {
  category: string;
  originalLimit: number;
  effectiveLimit: number;
  spent: number;
  remaining: number;
  overrun: number;
  coveredByReallocation: number;
  uncoveredDeficit: number;
  isOverBudget: boolean;
}

export interface RebalanceResult {
  month: string;
  totalOriginalBudget: number;
  totalEffectiveBudget: number;
  totalSpent: number;
  autoRebalanceEnabled: boolean;
  categories: CategoryBudgetHealth[];
  reallocations: ReallocationItem[];
  totalReallocated: number;
  uncoveredDeficit: number;
  hasOverrun: boolean;
  summaryMessage: string;
  isBudgetCapped?: boolean;
  recoveryOffer?: BudgetRecoveryOffer | null;
  recoveryNotice?: BudgetRecoveryNotice | null;
}

const STORAGE_KEYS = {
  AUTO_REBALANCE_ENABLED: '@ft_auto_rebalance_enabled',
  BASELINE_BUDGET: '@ft_baseline_budget_', // prefix + YYYY-MM
  REALLOCATION_LOGS: '@ft_reallocation_logs_', // prefix + YYYY-MM
} as const;

/**
 * Cek apakah mode Auto-Realokasi aktif (default: true).
 */
export const getAutoRebalanceEnabled = async (): Promise<boolean> => {
  try {
    const val = await AsyncStorage.getItem(STORAGE_KEYS.AUTO_REBALANCE_ENABLED);
    if (val === null) return true; // Default true
    return val === 'true';
  } catch (e) {
    console.warn('[BudgetRebalancer] getAutoRebalanceEnabled error:', e);
    return true;
  }
};

/**
 * Ubah mode Auto-Realokasi (true/false).
 */
export const setAutoRebalanceEnabled = async (enabled: boolean): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.AUTO_REBALANCE_ENABLED,
      enabled ? 'true' : 'false'
    );
  } catch (e) {
    console.warn('[BudgetRebalancer] setAutoRebalanceEnabled error:', e);
  }
};

/**
 * Muat atau inisialisasi baseline budget awal bulan sebelum realokasi.
 */
export const getOrInitBaselineBudget = async (
  monthStr: string,
  currentBudget: BudgetMap
): Promise<BudgetMap> => {
  try {
    const key = `${STORAGE_KEYS.BASELINE_BUDGET}${monthStr}`;
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as BudgetMap;
    }
    // Jika belum ada baseline untuk bulan ini, simpan currentBudget sebagai baseline
    if (Object.keys(currentBudget).length > 0) {
      await AsyncStorage.setItem(key, JSON.stringify(currentBudget));
    }
    return { ...currentBudget };
  } catch (e) {
    console.warn('[BudgetRebalancer] getOrInitBaselineBudget error:', e);
    return { ...currentBudget };
  }
};

/**
 * Update baseline budget (misal saat user mengedit budget manual di BudgetScreen).
 */
export const updateBaselineBudget = async (
  monthStr: string,
  newBudget: BudgetMap
): Promise<void> => {
  try {
    const key = `${STORAGE_KEYS.BASELINE_BUDGET}${monthStr}`;
    await AsyncStorage.setItem(key, JSON.stringify(newBudget));
  } catch (e) {
    console.warn('[BudgetRebalancer] updateBaselineBudget error:', e);
  }
};

/**
 * Reset seluruh realokasi dan kembalikan ke baseline budget awal.
 */
export const resetReallocations = async (monthStr: string): Promise<BudgetMap> => {
  try {
    const baseKey = `${STORAGE_KEYS.BASELINE_BUDGET}${monthStr}`;
    const logKey = `${STORAGE_KEYS.REALLOCATION_LOGS}${monthStr}`;
    const rawBaseline = await AsyncStorage.getItem(baseKey);
    const baseline = rawBaseline ? (JSON.parse(rawBaseline) as BudgetMap) : {};

    await AsyncStorage.removeItem(logKey);
    if (Object.keys(baseline).length > 0) {
      await saveBudget(baseline);
    }
    return baseline;
  } catch (e) {
    console.warn('[BudgetRebalancer] resetReallocations error:', e);
    return {};
  }
};

/**
 * Mesin kalkulasi deterministik & idempoten untuk Auto-Realokasi Anggaran Kosong.
 * Dijalankan setiap kali data transaksi atau budget dimuat di Dashboard / BudgetScreen.
 */
export const calculateBudgetRebalance = async (
  transactions: Transaction[],
  monthStr: string
): Promise<RebalanceResult> => {
  const currentBudget = await loadBudget();
  const baselineBudget = await getOrInitBaselineBudget(monthStr, currentBudget);
  const autoRebalanceEnabled = await getAutoRebalanceEnabled();

  // 1. Hitung pengeluaran aktif per kategori di bulan terpilih (hanya ACTIVE, abaikan UNDONE)
  const categorySpent: Record<string, number> = {};
  for (const t of transactions) {
    if (t.status === 'UNDONE') continue;
    if (t.type !== 'expense') continue;
    if (!t.date.startsWith(monthStr)) continue;

    const cat = t.category || 'Lain-lain';
    categorySpent[cat] = (categorySpent[cat] || 0) + (Number(t.amount) || 0);
  }

  // Kumpulkan semua kategori dari baseline dan dari pengeluaran
  const allCategories = Array.from(
    new Set([...Object.keys(baselineBudget), ...Object.keys(categorySpent)])
  );

  // Buat copy working budget yang awalnya persis baseline
  const workingBudget: BudgetMap = { ...baselineBudget };
  allCategories.forEach((cat) => {
    if (workingBudget[cat] === undefined) {
      workingBudget[cat] = 0;
    }
  });

  const reallocations: ReallocationItem[] = [];

  if (autoRebalanceEnabled) {
    // 2. Identifikasi kategori yang mengalami overrun (spent > original limit)
    // dan kategori yang memiliki sisa (slack = limit - spent > 0)
    let needsRebalancing = true;

    while (needsRebalancing) {
      // Cari kategori over-budget terbesar
      const overruns: { category: string; overrun: number }[] = [];
      const slacks: { category: string; slack: number }[] = [];

      for (const cat of allCategories) {
        const spent = categorySpent[cat] || 0;
        const currentLimit = workingBudget[cat] || 0;
        if (spent > currentLimit) {
          overruns.push({ category: cat, overrun: spent - currentLimit });
        } else if (currentLimit > spent) {
          slacks.push({ category: cat, slack: currentLimit - spent });
        }
      }

      // Urutkan overrun dari yang terbesar
      overruns.sort((a, b) => b.overrun - a.overrun);
      // Urutkan slack dari yang terbesar (sesuai instruksi task)
      slacks.sort((a, b) => b.slack - a.slack);

      if (overruns.length === 0 || slacks.length === 0) {
        needsRebalancing = false;
        break;
      }

      const topOverrun = overruns[0];
      const topSlack = slacks[0];

      // Pindahkan dana sebesar Math.min(overrun, availableSlack)
      const transferAmount = Math.min(topOverrun.overrun, topSlack.slack);
      if (transferAmount <= 0) {
        needsRebalancing = false;
        break;
      }

      workingBudget[topSlack.category] =
        (workingBudget[topSlack.category] || 0) - transferAmount;
      workingBudget[topOverrun.category] =
        (workingBudget[topOverrun.category] || 0) + transferAmount;

      reallocations.push({
        id: `${Date.now()}_${reallocations.length}_${topSlack.category}_${topOverrun.category}`,
        fromCategory: topSlack.category,
        toCategory: topOverrun.category,
        amount: transferAmount,
        timestamp: Date.now(),
        month: monthStr,
      });
    }

    // Simpan working budget yang telah disesuaikan & log realokasi
    const logKey = `${STORAGE_KEYS.REALLOCATION_LOGS}${monthStr}`;
    await AsyncStorage.setItem(logKey, JSON.stringify(reallocations));
    await saveBudget(workingBudget);
  }

  // 3. Bangun data status kesehatan per kategori
  let totalOriginalBudget = 0;
  let totalEffectiveBudget = 0;
  let totalSpent = 0;
  let totalReallocated = 0;
  let totalUncoveredDeficit = 0;

  const categoryHealthList: CategoryBudgetHealth[] = allCategories.map((cat) => {
    const originalLimit = baselineBudget[cat] || 0;
    const effectiveLimit = autoRebalanceEnabled
      ? workingBudget[cat] || 0
      : originalLimit;
    const spent = categorySpent[cat] || 0;
    const overrun = Math.max(0, spent - originalLimit);
    const coveredByReallocation = autoRebalanceEnabled
      ? Math.max(0, effectiveLimit - originalLimit)
      : 0;
    const remaining = Math.max(0, effectiveLimit - spent);
    const uncoveredDeficit = Math.max(0, spent - effectiveLimit);

    totalOriginalBudget += originalLimit;
    totalEffectiveBudget += effectiveLimit;
    totalSpent += spent;
    totalReallocated += coveredByReallocation;
    totalUncoveredDeficit += uncoveredDeficit;

    return {
      category: cat,
      originalLimit,
      effectiveLimit,
      spent,
      remaining,
      overrun,
      coveredByReallocation,
      uncoveredDeficit,
      isOverBudget: overrun > 0,
    };
  });

  // Urutkan kategori: yang memiliki defisit / overrun di atas, sisanya berdasarkan pengeluaran
  categoryHealthList.sort((a, b) => {
    if (a.uncoveredDeficit !== b.uncoveredDeficit) {
      return b.uncoveredDeficit - a.uncoveredDeficit;
    }
    if (a.overrun !== b.overrun) {
      return b.overrun - a.overrun;
    }
    return b.spent - a.spent;
  });

  // Buat pesan ringkasan naratif
  let summaryMessage = 'Seluruh pos anggaran dalam batas aman.';
  if (reallocations.length > 0 && totalUncoveredDeficit === 0) {
    const firstRel = reallocations[0];
    summaryMessage = `${firstRel.toCategory} melebihi batas — otomatis ditutup dari sisa anggaran ${firstRel.fromCategory} (Rp ${firstRel.amount.toLocaleString('id-ID')}).`;
  } else if (totalUncoveredDeficit > 0) {
    summaryMessage = `Perhatian: Terdapat defisit tidak tertutup sebesar Rp ${totalUncoveredDeficit.toLocaleString('id-ID')} karena seluruh anggaran kosong telah habis.`;
  }

  const isBudgetCapped = await getIsBudgetCapped();
  const recoveryOffer = await loadRecoveryOffer();
  const recoveryNotice = await loadRecoveryNotice();

  return {
    month: monthStr,
    totalOriginalBudget,
    totalEffectiveBudget,
    totalSpent,
    autoRebalanceEnabled,
    categories: categoryHealthList,
    reallocations,
    totalReallocated,
    uncoveredDeficit: totalUncoveredDeficit,
    hasOverrun: categoryHealthList.some((c) => c.isOverBudget),
    summaryMessage,
    isBudgetCapped,
    recoveryOffer,
    recoveryNotice,
  };
};

export interface RecoveryEvaluationResult {
  recovered: boolean;
  type: 'FULL' | 'PARTIAL';
  auto: boolean;
  notice?: BudgetRecoveryNotice;
  offer?: BudgetRecoveryOffer;
}

/**
 * Pangkas batas anggaran jika saldo dompet total lebih kecil dari sisa kebutuhan anggaran,
 * dan simpan baseline snapshot agar bisa dipulihkan nanti saat income masuk.
 */
export const syncBudgetsToWalletBalance = async (
  totalWalletBalance: number,
  currentBudget: BudgetMap,
  categorySpent: Record<string, number>
): Promise<BudgetMap> => {
  const safeBalance = Math.max(0, totalWalletBalance);

  // Hitung total sisa anggaran yang belum dibelanjakan
  let totalRemaining = 0;
  const categories = Object.keys(currentBudget);
  for (const cat of categories) {
    const limit = currentBudget[cat] || 0;
    const spent = categorySpent[cat] || 0;
    totalRemaining += Math.max(0, limit - spent);
  }

  // Jika sisa anggaran melebihi saldo dompet yang tersedia
  if (totalRemaining > safeBalance) {
    // 1. Simpan baseline snapshot HANYA jika belum ada snapshot untuk siklus pemangkasan ini
    const existingSnapshot = await loadBaselineSnapshot();
    if (!existingSnapshot || Object.keys(existingSnapshot).length === 0) {
      await saveBaselineSnapshot(currentBudget);
    }
    await setIsBudgetCapped(true);

    // 2. Pangkas proporsional sisa anggaran agar totalRemaining == safeBalance
    const cappedBudget: BudgetMap = { ...currentBudget };
    const ratio = totalRemaining > 0 ? safeBalance / totalRemaining : 0;

    for (const cat of categories) {
      const origLimit = currentBudget[cat] || 0;
      const spent = categorySpent[cat] || 0;
      const remaining = Math.max(0, origLimit - spent);
      const cappedRemaining = Math.floor(remaining * ratio);
      cappedBudget[cat] = spent + cappedRemaining;
    }

    await saveBudget(cappedBudget);
    return cappedBudget;
  }

  return currentBudget;
};

/**
 * Mesin Pemulihan Anggaran Otomatis Saat Pemasukan Masuk (Income).
 * Dipanggil setiap kali ada transaksi income baru, sync data, atau rollback expense.
 */
export const evaluateIncomeBudgetRecovery = async (
  transactions: Transaction[],
  monthStr?: string
): Promise<RecoveryEvaluationResult | null> => {
  const isCapped = await getIsBudgetCapped();
  if (!isCapped) {
    return null;
  }

  const baselineSnapshot = await loadBaselineSnapshot();
  if (!baselineSnapshot || Object.keys(baselineSnapshot).length === 0) {
    await setIsBudgetCapped(false);
    return null;
  }

  const now = new Date();
  const currentMonth =
    monthStr || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Hitung saldo dompet total saat ini
  const balances = computeWalletBalances(transactions);
  const totalWalletBalance =
    (balances.Cash || 0) + (balances.Bank || 0) + (balances['E-Wallet'] || 0);

  // Hitung pengeluaran aktif per kategori bulan berjalan
  const categorySpent: Record<string, number> = {};
  for (const t of transactions) {
    if (t.status === 'UNDONE') continue;
    if (t.type !== 'expense') continue;
    if (!t.date.startsWith(currentMonth)) continue;
    const cat = t.category || 'Lain-lain';
    categorySpent[cat] = (categorySpent[cat] || 0) + (Number(t.amount) || 0);
  }

  const currentBudget = await loadBudget();

  // Kebutuhan sisa anggaran jika dipulihkan penuh ke baseline
  let totalBaselineRemaining = 0;
  // Sisa anggaran saat ini
  let currentTotalRemaining = 0;

  const allCategories = Array.from(
    new Set([...Object.keys(baselineSnapshot), ...Object.keys(currentBudget)])
  );

  for (const cat of allCategories) {
    const baseLimit = baselineSnapshot[cat] || 0;
    const currLimit = currentBudget[cat] || 0;
    const spent = categorySpent[cat] || 0;

    totalBaselineRemaining += Math.max(0, baseLimit - spent);
    currentTotalRemaining += Math.max(0, currLimit - spent);
  }

  // Jika saldo belum bertambah melebihi sisa saat ini, belum ada dana untuk dipulihkan
  if (totalWalletBalance <= currentTotalRemaining) {
    return null;
  }

  const autoAdjust = await getAutoAdjustToBalance();

  // ── Skenario A: Saldo Cukup untuk Pemulihan Penuh ──
  if (totalWalletBalance >= totalBaselineRemaining) {
    const restoredAmount = Math.max(0, totalBaselineRemaining - currentTotalRemaining);

    if (autoAdjust) {
      await saveBudget(baselineSnapshot);
      await clearBaselineSnapshot();
      await setIsBudgetCapped(false);

      const notice: BudgetRecoveryNotice = {
        mode: 'AUTO_FULL',
        restoredAmount,
        message: 'Batas anggaran bulanan telah dipulihkan otomatis setelah pemasukan baru masuk.',
      };
      await saveRecoveryNotice(notice);
      await saveRecoveryOffer(null);

      return {
        recovered: true,
        type: 'FULL',
        auto: true,
        notice,
      };
    } else {
      const offer: BudgetRecoveryOffer = {
        type: 'FULL',
        shortfallCovered: restoredAmount,
        targetBudget: baselineSnapshot,
        message: 'Pemasukan baru terdeteksi. Saldo Anda kini mencukupi untuk memulihkan batas anggaran bulanan awal.',
      };
      await saveRecoveryOffer(offer);

      return {
        recovered: false,
        type: 'FULL',
        auto: false,
        offer,
      };
    }
  }

  // ── Skenario B: Saldo Cukup untuk Pemulihan Sebagian ──
  // Saldo > currentTotalRemaining namun < totalBaselineRemaining
  const availableDelta = totalWalletBalance - currentTotalRemaining;
  const totalShortfall = Math.max(1, totalBaselineRemaining - currentTotalRemaining);

  const newBudget: BudgetMap = { ...currentBudget };
  for (const cat of allCategories) {
    const baseLimit = baselineSnapshot[cat] || 0;
    const currLimit = currentBudget[cat] || 0;
    if (baseLimit > currLimit) {
      const gap = baseLimit - currLimit;
      const add = Math.floor(gap * (availableDelta / totalShortfall));
      newBudget[cat] = Math.min(baseLimit, currLimit + add);
    }
  }

  if (autoAdjust) {
    await saveBudget(newBudget);
    const notice: BudgetRecoveryNotice = {
      mode: 'AUTO_PARTIAL',
      restoredAmount: availableDelta,
      message: 'Batas anggaran telah dinaikkan sebagian mendekati batas awal mengikuti tambahan saldo baru.',
    };
    await saveRecoveryNotice(notice);
    await saveRecoveryOffer(null);

    return {
      recovered: true,
      type: 'PARTIAL',
      auto: true,
      notice,
    };
  } else {
    const offer: BudgetRecoveryOffer = {
      type: 'PARTIAL',
      newTotalLimit: totalWalletBalance,
      targetBudget: newBudget,
      message: 'Pemasukan baru terdeteksi. Saldo Anda mencukupi untuk menaikkan sebagian batas anggaran bulanan.',
    };
    await saveRecoveryOffer(offer);

    return {
      recovered: false,
      type: 'PARTIAL',
      auto: false,
      offer,
    };
  }
};

/**
 * Terapkan tawaran pemulihan anggaran (saat pengguna menekan "Pulihkan Anggaran").
 */
export const applyBudgetRecovery = async (
  offer: BudgetRecoveryOffer
): Promise<void> => {
  await saveBudget(offer.targetBudget);
  if (offer.type === 'FULL') {
    await clearBaselineSnapshot();
    await setIsBudgetCapped(false);
    await saveRecoveryNotice({
      mode: 'AUTO_FULL',
      message: 'Batas anggaran bulanan awal berhasil dipulihkan.',
    });
  } else {
    await saveRecoveryNotice({
      mode: 'AUTO_PARTIAL',
      message: 'Batas anggaran bulanan berhasil dinaikkan sebagian.',
    });
  }
  await saveRecoveryOffer(null);
};

/**
 * Abaikan tawaran pemulihan.
 */
export const dismissBudgetRecoveryOffer = async (): Promise<void> => {
  await saveRecoveryOffer(null);
};

/**
 * Tutup notifikasi konfirmasi pemulihan.
 */
export const dismissBudgetRecoveryNotice = async (): Promise<void> => {
  await saveRecoveryNotice(null);
};
