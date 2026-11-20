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
import { normalizeWallet } from '../../../core/utils/storage';
import {
  calculateAnalyticsSummary,
  filterActiveTransactionsByPeriod,
  type PeriodKey,
} from '../utils/analyticsSummary';
import { AnalysisSummaryCard } from '../components/AnalysisSummaryCard';
import type { Transaction, WalletType } from '../../transactions/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface PeriodFilterOption {
  key: PeriodKey;
  label: string;
}

const PERIOD_OPTIONS: PeriodFilterOption[] = [
  { key: 'week', label: 'Minggu Ini' },
  { key: 'month', label: 'Bulan Ini' },
  { key: 'quarter', label: '3 Bulan' },
  { key: 'all', label: 'Semua' },
];

const AnalyticsScreen: React.FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>('month');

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

  const handleSelectPeriod = (key: PeriodKey) => {
    Haptics.selectionAsync();
    setSelectedPeriod(key);
  };

  // ── 1. Kalkulasi Ringkasan Analisis Eksekutif ──
  const summary = useMemo(() => {
    return calculateAnalyticsSummary(transactions, selectedPeriod);
  }, [transactions, selectedPeriod]);

  // ── 2. Filter Transaksi Aktif untuk Grafik & Breakdown ──
  const { filtered: filteredTransactions } = useMemo(() => {
    return filterActiveTransactionsByPeriod(transactions, selectedPeriod);
  }, [transactions, selectedPeriod]);

  // ── 3. Breakdown Kategori & Donut Chart ──
  const { categoryBreakdown, donutData } = useMemo(() => {
    const expenseTxs = filteredTransactions.filter((t) => t.type === 'expense');
    const catMap: Record<string, { total: number; count: number }> = {};

    expenseTxs.forEach((t) => {
      const cat = t.category || 'Lain-lain';
      if (!catMap[cat]) catMap[cat] = { total: 0, count: 0 };
      catMap[cat].total += Number(t.amount || 0);
      catMap[cat].count += 1;
    });

    const total = Object.values(catMap).reduce((s, v) => s + v.total, 0);
    const entries = Object.entries(catMap).sort(
      (a, b) => b[1].total - a[1].total
    );

    const breakdown = entries.map(([cat, item]) => {
      const conf = getCategoryConfig(cat, 'expense');
      const pct = total > 0 ? (item.total / total) * 100 : 0;
      return {
        category: cat,
        amount: item.total,
        count: item.count,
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
      categoryBreakdown: breakdown,
      donutData:
        dData.length > 0 ? dData : [{ value: 1, color: colors.border }],
    };
  }, [filteredTransactions]);

  // ── 4. Distribusi Arus Kas Per Dompet ──
  const walletDistribution = useMemo(() => {
    const res: Record<
      WalletType,
      { income: number; expense: number; net: number }
    > = {
      Cash: { income: 0, expense: 0, net: 0 },
      Bank: { income: 0, expense: 0, net: 0 },
      'E-Wallet': { income: 0, expense: 0, net: 0 },
    };

    filteredTransactions.forEach((t) => {
      const w = normalizeWallet(t.wallet);
      const amt = Number(t.amount || 0);

      if (t.type === 'income') {
        res[w].income += amt;
        res[w].net += amt;
      } else if (t.type === 'expense') {
        res[w].expense += amt;
        res[w].net -= amt;
      } else if (t.type === 'transfer') {
        res[w].expense += amt;
        res[w].net -= amt;
        if (t.targetWallet) {
          const tw = normalizeWallet(t.targetWallet);
          res[tw].income += amt;
          res[tw].net += amt;
        }
      }
    });

    return res;
  }, [filteredTransactions]);

  // ── 5. Grafik Batang Tren Pemasukan vs Pengeluaran ──
  const cashflowBarData = useMemo(() => {
    const result = [];
    const now = new Date();

    if (selectedPeriod === 'week') {
      // 7 Hari terakhir
      const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const dStr = d.toISOString().slice(0, 10);
        const label = dayNames[d.getDay()];

        const inc = filteredTransactions
          .filter((t) => t.type === 'income' && t.date === dStr)
          .reduce((s, t) => s + Number(t.amount || 0), 0);
        const exp = filteredTransactions
          .filter((t) => t.type === 'expense' && t.date === dStr)
          .reduce((s, t) => s + Number(t.amount || 0), 0);

        result.push({
          value: inc,
          label,
          spacing: 2,
          labelWidth: 26,
          labelTextStyle: { color: colors.textMuted, fontSize: 9 },
          frontColor: colors.income,
        });
        result.push({
          value: exp,
          frontColor: colors.expense,
        });
      }
    } else {
      // Pembagian per bulan kalender
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
      const count = selectedPeriod === 'month' ? 4 : selectedPeriod === 'quarter' ? 3 : 6;

      for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = months[d.getMonth()];

        const inc = transactions
          .filter(
            (t) =>
              t.status !== 'UNDONE' &&
              t.type === 'income' &&
              t.date.startsWith(prefix)
          )
          .reduce((s, t) => s + Number(t.amount || 0), 0);
        const exp = transactions
          .filter(
            (t) =>
              t.status !== 'UNDONE' &&
              t.type === 'expense' &&
              t.date.startsWith(prefix)
          )
          .reduce((s, t) => s + Number(t.amount || 0), 0);

        result.push({
          value: inc,
          label,
          spacing: 2,
          labelWidth: 28,
          labelTextStyle: { color: colors.textMuted, fontSize: 9 },
          frontColor: colors.income,
        });
        result.push({
          value: exp,
          frontColor: colors.expense,
        });
      }
    }

    return result;
  }, [filteredTransactions, transactions, selectedPeriod]);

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
        {/* ── 1. Segmented Filter Periode ── */}
        <View style={styles.periodPillContainer}>
          {PERIOD_OPTIONS.map((opt) => {
            const isActive = selectedPeriod === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.periodPill,
                  isActive && styles.periodPillActive,
                ]}
                onPress={() => handleSelectPeriod(opt.key)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.periodPillText,
                    isActive && styles.periodPillTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── 2. Kartu Ringkasan Analisis (Executive Summary) ── */}
        <AnalysisSummaryCard summary={summary} />

        {/* ── 3. Visualisasi Tren Pemasukan vs Pengeluaran ── */}
        <View style={styles.chartCard}>
          <View style={styles.chartHeaderRow}>
            <View>
              <Text style={styles.chartTitle}>TREN ARUS KAS</Text>
              <Text style={styles.chartSubtitle}>
                Perbandingan Masuk vs Keluar
              </Text>
            </View>
            <View style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: colors.income }]} />
              <Text style={styles.legendText}>Masuk</Text>
              <View style={[styles.legendDot, { backgroundColor: colors.expense }]} />
              <Text style={styles.legendText}>Keluar</Text>
            </View>
          </View>

          <View style={styles.chartWrapper}>
            <BarChart
              data={cashflowBarData}
              barWidth={10}
              spacing={12}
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

        {/* ── 4. Breakdown Kategori Pengeluaran (Donut & Proportional Bars) ── */}
        <View style={styles.chartCard}>
          <View style={styles.chartHeaderRow}>
            <View>
              <Text style={styles.chartTitle}>POS PENGELUARAN</Text>
              <Text style={styles.chartSubtitle}>
                Total: {formatRupiah(summary.totalExpense)}
              </Text>
            </View>
          </View>

          {categoryBreakdown.length === 0 ? (
            <View style={styles.emptyCardBox}>
              <Ionicons
                name="pie-chart-outline"
                size={32}
                color={colors.textMuted}
              />
              <Text style={styles.emptyText}>
                Tidak ada pengeluaran pada periode ini.
              </Text>
            </View>
          ) : (
            <>
              {/* Donut Chart */}
              <View style={styles.donutContainer}>
                <PieChart
                  data={donutData}
                  donut
                  radius={SCREEN_WIDTH > 380 ? 80 : 70}
                  innerRadius={SCREEN_WIDTH > 380 ? 56 : 48}
                  innerCircleColor={colors.surface}
                  centerLabelComponent={() => (
                    <View style={styles.donutCenter}>
                      <Text style={styles.donutCenterLabel}>Keluar</Text>
                      <Text style={styles.donutCenterValue}>
                        {formatCompact(summary.totalExpense)}
                      </Text>
                    </View>
                  )}
                />
              </View>

              {/* Proportional Category Rows */}
              <View style={styles.categoryList}>
                {categoryBreakdown.map((item) => (
                  <View key={item.category} style={styles.catRow}>
                    <View style={styles.catHeader}>
                      <View style={styles.catNameGroup}>
                        <View
                          style={[
                            styles.catDot,
                            { backgroundColor: item.color },
                          ]}
                        />
                        <Text style={styles.catName} numberOfLines={1}>
                          {item.category}
                        </Text>
                        <Text style={styles.catCount}>
                          ({item.count} tx)
                        </Text>
                      </View>
                      <View style={styles.catAmountGroup}>
                        <Text style={styles.catAmount}>
                          {formatRupiah(item.amount)}
                        </Text>
                        <Text style={styles.catPercent}>
                          {item.percentage.toFixed(1)}%
                        </Text>
                      </View>
                    </View>

                    {/* Thin Proportional Bar */}
                    <View style={styles.catBarTrack}>
                      <View
                        style={[
                          styles.catBarFill,
                          {
                            width: `${item.percentage}%`,
                            backgroundColor: item.color,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        {/* ── 5. Distribusi Arus Dompet ── */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>DISTRIBUSI ARUS DOMPET</Text>
          <Text style={styles.chartSubtitle}>
            Aktivitas pemasukan dan pengeluaran per rekening
          </Text>

          <View style={styles.walletTable}>
            {(['Cash', 'Bank', 'E-Wallet'] as WalletType[]).map((w) => {
              const data = walletDistribution[w];
              return (
                <View key={w} style={styles.walletRow}>
                  <View style={styles.walletNameCol}>
                    <Text style={styles.walletTitle}>{w}</Text>
                    <Text
                      style={[
                        styles.walletNet,
                        {
                          color:
                            data.net >= 0 ? colors.income : colors.expense,
                        },
                      ]}
                    >
                      {data.net >= 0 ? '+' : ''}
                      {formatRupiah(data.net)}
                    </Text>
                  </View>

                  <View style={styles.walletDetailsCol}>
                    <Text style={styles.walletDetailText}>
                      Masuk:{' '}
                      <Text style={{ color: colors.income }}>
                        +{formatCompact(data.income)}
                      </Text>
                    </Text>
                    <Text style={styles.walletDetailText}>
                      Keluar:{' '}
                      <Text style={{ color: colors.expense }}>
                        -{formatCompact(data.expense)}
                      </Text>
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 36 },

  // Segmented Pill Filter
  periodPillContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  periodPill: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  periodPillActive: {
    backgroundColor: 'rgba(191, 161, 129, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.35)',
  },
  periodPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  periodPillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },

  // Chart Cards
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  chartTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  chartSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendText: {
    fontSize: 10,
    color: colors.textMuted,
  },
  chartWrapper: {
    marginLeft: -10,
    marginTop: 8,
  },

  // Donut & Categories
  donutContainer: {
    alignItems: 'center',
    marginVertical: 14,
  },
  donutCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenterLabel: {
    fontSize: 10,
    color: colors.textMuted,
  },
  donutCenterValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  categoryList: {
    gap: 12,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  catRow: {
    gap: 5,
  },
  catHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catNameGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  catCount: {
    fontSize: 10,
    color: colors.textMuted,
  },
  catAmountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  catPercent: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
    width: 36,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  catBarTrack: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: 2,
  },

  // Wallet Table
  walletTable: {
    marginTop: 12,
    gap: 10,
  },
  walletRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  walletNameCol: {
    gap: 2,
  },
  walletTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  walletNet: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  walletDetailsCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  walletDetailText: {
    fontSize: 10,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },

  // Empty state
  emptyCardBox: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyText: {
    fontSize: 12,
    color: colors.textMuted,
  },
});

export default AnalyticsScreen;
