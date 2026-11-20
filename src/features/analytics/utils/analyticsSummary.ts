import { formatRupiah } from '../../../core/utils/formatters';
import type { Transaction } from '../../transactions/types';

export type PeriodKey = 'week' | 'month' | 'quarter' | 'all';

export interface TopCategorySummary {
  name: string;
  amount: number;
  percentage: number;
}

export interface AnalyticsSummaryResult {
  period: PeriodKey;
  periodDays: number;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  isSurplus: boolean;
  savingsRate: number; // 0 - 100
  dailyAverageExpense: number;
  topExpenseCategory: TopCategorySummary | null;
  narrativePoints: string[];
}

/**
 * Filter transaksi berdasarkan periode kalender & pastikan hanya transaksi aktif.
 */
export const filterActiveTransactionsByPeriod = (
  transactions: Transaction[],
  period: PeriodKey
): { filtered: Transaction[]; periodDays: number } => {
  const activeTxs = transactions.filter((t) => t.status !== 'UNDONE');
  const now = new Date();

  if (period === 'week') {
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return {
      filtered: activeTxs.filter((t) => t.date >= sevenDaysAgo),
      periodDays: 7,
    };
  }

  if (period === 'month') {
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const dayOfMonth = now.getDate();
    return {
      filtered: activeTxs.filter((t) => t.date.startsWith(monthPrefix)),
      periodDays: Math.max(1, dayOfMonth),
    };
  }

  if (period === 'quarter') {
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return {
      filtered: activeTxs.filter((t) => t.date >= ninetyDaysAgo),
      periodDays: 90,
    };
  }

  // 'all'
  let earliestDate = now;
  activeTxs.forEach((t) => {
    const d = new Date(t.date);
    if (!isNaN(d.getTime()) && d < earliestDate) earliestDate = d;
  });
  const totalDays = Math.max(
    1,
    Math.ceil((now.getTime() - earliestDate.getTime()) / (1000 * 3600 * 24))
  );

  return {
    filtered: activeTxs,
    periodDays: totalDays,
  };
};

/**
 * Fungsi kalkulasi deterministik ringkasan eksekutif analisis keuangan (offline-ready).
 */
export const calculateAnalyticsSummary = (
  transactions: Transaction[],
  period: PeriodKey
): AnalyticsSummaryResult => {
  const { filtered, periodDays } = filterActiveTransactionsByPeriod(
    transactions,
    period
  );

  let totalIncome = 0;
  let totalExpense = 0;
  const categoryMap: Record<string, number> = {};

  for (const tx of filtered) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      totalIncome += amt;
    } else if (tx.type === 'expense') {
      totalExpense += amt;
      const cat = tx.category || 'Lain-lain';
      categoryMap[cat] = (categoryMap[cat] || 0) + amt;
    }
  }

  const netCashflow = totalIncome - totalExpense;
  const isSurplus = netCashflow >= 0;

  // Rasio tabungan: persentase pemasukan yang tidak terpakai
  let savingsRate = 0;
  if (totalIncome > 0) {
    const rate = ((totalIncome - totalExpense) / totalIncome) * 100;
    savingsRate = Math.max(0, Math.min(100, rate));
  }

  // Rata-rata pengeluaran harian
  const dailyAverageExpense = Math.round(
    totalExpense / Math.max(1, periodDays)
  );

  // Kategori pengeluaran terbesar
  let topExpenseCategory: TopCategorySummary | null = null;
  const sortedCategories = Object.entries(categoryMap).sort(
    (a, b) => b[1] - a[1]
  );

  if (sortedCategories.length > 0 && totalExpense > 0) {
    const [topCatName, topCatAmt] = sortedCategories[0];
    const percentage = (topCatAmt / totalExpense) * 100;
    topExpenseCategory = {
      name: topCatName,
      amount: topCatAmt,
      percentage,
    };
  }

  // 3 Poin narasi lugas & mudah dipahami
  const narrativePoints: string[] = [];

  // Poin 1: Kondisi Arus Kas
  if (totalIncome === 0 && totalExpense === 0) {
    narrativePoints.push('Belum ada catatan transaksi aktif pada periode ini.');
  } else if (isSurplus) {
    narrativePoints.push(
      `Keuangan Anda surplus ${formatRupiah(netCashflow)} (${savingsRate.toFixed(0)}% dari pemasukan berhasil disimpan).`
    );
  } else {
    narrativePoints.push(
      `Arus kas mengalami defisit ${formatRupiah(Math.abs(netCashflow))}. Pengeluaran Anda melebihi pemasukan pada periode ini.`
    );
  }

  // Poin 2: Sorotan Pos Paling Boros
  if (topExpenseCategory) {
    narrativePoints.push(
      `Pengeluaran terbesar berasal dari kategori ${topExpenseCategory.name} sebesar ${formatRupiah(topExpenseCategory.amount)} (${topExpenseCategory.percentage.toFixed(0)}% dari total pengeluaran).`
    );
  } else if (totalExpense === 0) {
    narrativePoints.push('Tidak ada pos pengeluaran yang tercatat pada periode ini.');
  }

  // Poin 3: Ritme Belanja Harian
  if (totalExpense > 0) {
    narrativePoints.push(
      `Rata-rata pengeluaran Anda sebesar ${formatRupiah(dailyAverageExpense)} per hari pada periode ini.`
    );
  } else {
    narrativePoints.push('Rata-rata pengeluaran harian berada di angka Rp 0/hari.');
  }

  return {
    period,
    periodDays,
    totalIncome,
    totalExpense,
    netCashflow,
    isSurplus,
    savingsRate,
    dailyAverageExpense,
    topExpenseCategory,
    narrativePoints,
  };
};
