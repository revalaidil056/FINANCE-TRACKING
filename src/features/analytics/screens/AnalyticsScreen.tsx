import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { PieChart, BarChart } from 'react-native-gifted-charts';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';
import { fetchTransactions } from '../../transactions/api/transactionApi';
import { getCategoryConfig } from '../../../core/constants/categories';
import type { Transaction } from '../../transactions/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const AnalyticsScreen: React.FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Period Selector (Default bulan & tahun saat ini)
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth()); // 0-based

  const loadData = useCallback(async () => {
    try {
      const data = await fetchTransactions();
      setTransactions(data);
    } catch (err) {
      console.error('[Analytics] fetch error:', err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadData().finally(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // Navigasi bulan sebelumnya & berikutnya
  const handlePrevMonth = () => {
    Haptics.selectionAsync();
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    Haptics.selectionAsync();
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  // Filter transaksi periode terpilih
  const currentPeriodPrefix = useMemo(() => {
    const mStr = String(selectedMonth + 1).padStart(2, '0');
    return `${selectedYear}-${mStr}`;
  }, [selectedYear, selectedMonth]);

  const periodTransactions = useMemo(() => {
    return transactions.filter((t) => t.date.startsWith(currentPeriodPrefix));
  }, [transactions, currentPeriodPrefix]);

  const periodIncome = useMemo(() => {
    return periodTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
  }, [periodTransactions]);

  const periodExpense = useMemo(() => {
    return periodTransactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
  }, [periodTransactions]);

  // Donut Chart: Pengeluaran per Kategori
  const { donutData, categoryBreakdown, topCategory } = useMemo(() => {
    const expenseTxs = periodTransactions.filter((t) => t.type === 'expense');
    const catMap: Record<string, number> = {};

    expenseTxs.forEach((t) => {
      catMap[t.category] = (catMap[t.category] || 0) + t.amount;
    });

    const total = Object.values(catMap).reduce((s, v) => s + v, 0);
    const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    const breakdown = entries.map(([cat, amt]) => {
      const conf = getCategoryConfig(cat, 'expense');
      const pct = total > 0 ? (amt / total) * 100 : 0;
      return {
        category: cat,
        amount: amt,
        percentage: pct,
        color: conf.color,
        icon: conf.icon,
      };
    });

    const dData = breakdown.map((item) => ({
      value: item.amount,
      color: item.color,
      text: `${item.percentage.toFixed(0)}%`,
    }));

    return {
      donutData: dData.length > 0 ? dData : [{ value: 1, color: colors.border }],
      categoryBreakdown: breakdown,
      topCategory: breakdown[0] || null,
    };
  }, [periodTransactions]);

  // Bar Chart Arus Kas 6 Bulan Terakhir
  const cashflowBarData = useMemo(() => {
    const result = [];
    const targetDate = new Date(selectedYear, selectedMonth, 1);

    for (let i = 5; i >= 0; i--) {
      const d = new Date(targetDate.getFullYear(), targetDate.getMonth() - i, 1);
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const mLabel = MONTH_NAMES[d.getMonth()].substring(0, 3);

      const mIncome = transactions
        .filter((t) => t.type === 'income' && t.date.startsWith(prefix))
        .reduce((s, t) => s + t.amount, 0);

      const mExpense = transactions
        .filter((t) => t.type === 'expense' && t.date.startsWith(prefix))
        .reduce((s, t) => s + t.amount, 0);

      // Batang Pemasukan (Hijau)
      result.push({
        value: mIncome,
        label: mLabel,
        spacing: 2,
        labelWidth: 32,
        labelTextStyle: { color: colors.textMuted, fontSize: 9 },
        frontColor: colors.income,
      });

      // Batang Pengeluaran (Merah)
      result.push({
        value: mExpense,
        frontColor: colors.expense,
      });
    }

    return result;
  }, [transactions, selectedYear, selectedMonth]);

  // Savings Rate & Insight
  const savingsRate = useMemo(() => {
    if (periodIncome <= 0) return 0;
    const rate = ((periodIncome - periodExpense) / periodIncome) * 100;
    return Math.max(0, rate);
  }, [periodIncome, periodExpense]);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* ── Period Selector ── */}
        <View style={styles.periodCard}>
          <TouchableOpacity
            style={styles.periodArrow}
            onPress={handlePrevMonth}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={20} color={colors.primary} />
          </TouchableOpacity>

          <View style={styles.periodCenter}>
            <Text style={styles.periodMonth}>
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </Text>
            <Text style={styles.periodSub}>Laporan Keuangan Bulanan</Text>
          </View>

          <TouchableOpacity
            style={styles.periodArrow}
            onPress={handleNextMonth}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* ── Kartu Insight Otomatis (Savings Rate & Pos Terbesar) ── */}
        <View style={styles.insightGrid}>
          <View style={styles.insightCard}>
            <View style={styles.insightIconBadge}>
              <Ionicons name="wallet-outline" size={16} color={colors.income} />
            </View>
            <Text style={styles.insightLabel}>Savings Rate</Text>
            <Text
              style={[
                styles.insightValue,
                { color: savingsRate >= 20 ? colors.income : colors.warning },
              ]}
            >
              {savingsRate.toFixed(1)}%
            </Text>
            <Text style={styles.insightDesc}>
              {savingsRate >= 20 ? 'Kondisi Sehat (≥20%)' : 'Perlu Penghematan'}
            </Text>
          </View>

          <View style={styles.insightCard}>
            <View
              style={[
                styles.insightIconBadge,
                { backgroundColor: 'rgba(231, 76, 60, 0.15)' },
              ]}
            >
              <Ionicons name="flame-outline" size={16} color={colors.expense} />
            </View>
            <Text style={styles.insightLabel}>Pos Terbesar</Text>
            <Text style={styles.insightValue} numberOfLines={1}>
              {topCategory ? topCategory.category : '-'}
            </Text>
            <Text style={styles.insightDesc}>
              {topCategory ? formatCompact(topCategory.amount) : 'Rp 0'}
            </Text>
          </View>
        </View>

        {/* ── Donut Chart: Pengeluaran per Kategori ── */}
        <View style={styles.chartCard}>
          <Text style={styles.cardTitle}>Distribusi Pengeluaran</Text>
          <Text style={styles.cardSubTitle}>
            Total: {formatRupiah(periodExpense)}
          </Text>

          <View style={styles.donutCenterWrap}>
            <PieChart
              data={donutData}
              donut
              radius={SCREEN_WIDTH > 380 ? 90 : 75}
              innerRadius={SCREEN_WIDTH > 380 ? 60 : 50}
              innerCircleColor={colors.surface}
              centerLabelComponent={() => (
                <View style={styles.centerLabelBox}>
                  <Text style={styles.centerLabelText}>Pengeluaran</Text>
                  <Text style={styles.centerLabelVal}>
                    {formatCompact(periodExpense)}
                  </Text>
                </View>
              )}
            />
          </View>

          {/* Legend / Breakdown List */}
          <View style={styles.legendContainer}>
            {categoryBreakdown.length === 0 ? (
              <Text style={styles.emptyLegend}>Belum ada pengeluaran di bulan ini.</Text>
            ) : (
              categoryBreakdown.map((item) => (
                <View key={item.category} style={styles.legendRow}>
                  <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                  <Text style={styles.legendCatName} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={styles.legendPct}>{item.percentage.toFixed(1)}%</Text>
                  <Text style={styles.legendAmt}>{formatRupiah(item.amount)}</Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* ── Bar Chart Arus Kas 6 Bulan Terakhir ── */}
        <View style={styles.chartCard}>
          <View style={styles.chartHeaderRow}>
            <View>
              <Text style={styles.cardTitle}>Arus Kas 6 Bulan</Text>
              <Text style={styles.cardSubTitle}>Perbandingan Pemasukan vs Pengeluaran</Text>
            </View>
            <View style={styles.legendMiniRow}>
              <View style={[styles.miniDot, { backgroundColor: colors.income }]} />
              <Text style={styles.miniLegendText}>Masuk</Text>
              <View style={[styles.miniDot, { backgroundColor: colors.expense }]} />
              <Text style={styles.miniLegendText}>Keluar</Text>
            </View>
          </View>

          <View style={styles.barChartWrap}>
            <BarChart
              data={cashflowBarData}
              barWidth={10}
              spacing={14}
              roundedTop
              roundedBottom
              noOfSections={4}
              yAxisThickness={0}
              xAxisThickness={1}
              xAxisColor={colors.border}
              yAxisTextStyle={{ color: colors.textMuted, fontSize: 9 }}
              height={140}
              hideRules
              isAnimated
              formatYLabel={(val: string) => formatCompact(Number(val))}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 36 },

  // Period card
  periodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  periodArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(191, 161, 129, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  periodCenter: {
    alignItems: 'center',
  },
  periodMonth: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  periodSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },

  // Insight Grid
  insightGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  insightCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  insightIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(46, 204, 113, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  insightLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
  },
  insightValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    marginVertical: 2,
  },
  insightDesc: {
    fontSize: 10,
    color: colors.textSecondary,
  },

  // Chart Cards
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  cardSubTitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  donutCenterWrap: {
    alignItems: 'center',
    marginVertical: 16,
  },
  centerLabelBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabelText: {
    fontSize: 10,
    color: colors.textMuted,
  },
  centerLabelVal: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },

  // Legend
  legendContainer: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 8,
  },
  emptyLegend: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendCatName: {
    flex: 1,
    fontSize: 12,
    color: colors.text,
    fontWeight: '500',
  },
  legendPct: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    width: 44,
    textAlign: 'right',
  },
  legendAmt: {
    fontSize: 12,
    color: colors.text,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    width: 90,
    textAlign: 'right',
  },

  // Bar Chart
  legendMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  miniLegendText: {
    fontSize: 10,
    color: colors.textMuted,
    marginRight: 6,
  },
  barChartWrap: {
    marginLeft: -10,
    marginTop: 10,
  },
});

export default AnalyticsScreen;
