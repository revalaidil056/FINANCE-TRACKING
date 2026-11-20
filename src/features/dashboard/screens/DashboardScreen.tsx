import React, { useCallback, useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatDateShort } from '../../../core/utils/formatters';
import { computeWalletBalances, loadBudget } from '../../../core/utils/storage';
import { fetchTransactions } from '../../transactions/api/transactionApi';
import { getCategoryConfig } from '../../../core/constants/categories';
import { subscribeTransactionEvents } from '../../../core/services/screenshotProcessor';
import {
  isAutoScanServiceRunning,
  startAutoScanService,
  stopAutoScanService,
  requestIgnoreBatteryOptimizations,
} from '../../../core/services/screenshotMonitor';
import {
  calculateBudgetRebalance,
  resetReallocations,
  setAutoRebalanceEnabled,
  applyBudgetRecovery,
  dismissBudgetRecoveryOffer,
  dismissBudgetRecoveryNotice,
  type RebalanceResult,
} from '../../../core/utils/budgetRebalancer';
import type { BudgetRecoveryOffer } from '../../../core/utils/storage';
import type { Transaction, WalletBalance } from '../../transactions/types';
import type { RootStackParamList } from '../../../navigation/AppNavigator';

import BalanceCard from '../components/BalanceCard';
import BudgetHealthCard from '../components/BudgetHealthCard';
import QuickStatsRow from '../components/QuickStatsRow';
import DailyExpenseChartCard from '../components/DailyExpenseChartCard';

type Nav = NativeStackNavigationProp<RootStackParamList>;

// ── Shimmer / Skeleton Placeholder ──
const SkeletonBlock: React.FC<{
  width: number | string;
  height: number;
  style?: object;
}> = ({ width, height, style }) => (
  <View
    style={[
      {
        width: width as any,
        height,
        borderRadius: 8,
        backgroundColor: colors.surfaceElevated,
      },
      style,
    ]}
  />
);

const SkeletonDashboard: React.FC = () => (
  <View style={styles.container}>
    <ScrollView contentContainerStyle={styles.content}>
      <SkeletonBlock
        width="100%"
        height={180}
        style={{ borderRadius: 16, marginBottom: 16 }}
      />
      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
        <SkeletonBlock width="48%" height={70} style={{ borderRadius: 12 }} />
        <SkeletonBlock width="48%" height={70} style={{ borderRadius: 12 }} />
      </View>
      <SkeletonBlock
        width="100%"
        height={120}
        style={{ borderRadius: 16, marginBottom: 16 }}
      />
      <SkeletonBlock
        width="100%"
        height={190}
        style={{ borderRadius: 16, marginBottom: 16 }}
      />
      {[1, 2, 3].map((i) => (
        <SkeletonBlock
          key={i}
          width="100%"
          height={64}
          style={{ borderRadius: 12, marginBottom: 10 }}
        />
      ))}
    </ScrollView>
  </View>
);

const DashboardScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [rebalanceData, setRebalanceData] = useState<RebalanceResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoScanActive, setAutoScanActive] = useState(false);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const fetchData = useCallback(async () => {
    try {
      const [data, savedBudget] = await Promise.all([
        fetchTransactions(),
        loadBudget(),
      ]);
      setTransactions(data);
      const totalB = Object.values(savedBudget).reduce((s, v) => s + v, 0);
      setMonthlyBudget(totalB);

      // Hitung status auto-realokasi anggaran
      const rebalanceRes = await calculateBudgetRebalance(data, currentMonth);
      setRebalanceData(rebalanceRes);
    } catch (error) {
      console.error('Dashboard fetch error:', error);
    }
  }, [currentMonth]);

  // Check auto-scan status on mount + subscribe to screenshot events
  useEffect(() => {
    isAutoScanServiceRunning().then(setAutoScanActive);
    const unsub = subscribeTransactionEvents(() => {
      fetchData();
    });
    return unsub;
  }, [fetchData]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      fetchData().finally(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [fetchData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const handleToggleAutoScan = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (autoScanActive) {
      await stopAutoScanService();
      setAutoScanActive(false);
    } else {
      const started = await startAutoScanService();
      if (started) {
        setAutoScanActive(true);
        await requestIgnoreBatteryOptimizations();
      } else {
        Alert.alert(
          'Gagal',
          'Tidak dapat mengaktifkan Auto-Scan. Pastikan izin galeri diberikan.'
        );
      }
    }
  };

  const handleToggleAutoRebalance = async (val: boolean) => {
    await setAutoRebalanceEnabled(val);
    await fetchData();
  };

  const handleResetRebalance = async () => {
    await resetReallocations(currentMonth);
    await fetchData();
  };

  const handleApplyRecovery = async (offer: BudgetRecoveryOffer) => {
    await applyBudgetRecovery(offer);
    await fetchData();
  };

  const handleDismissRecoveryOffer = async () => {
    await dismissBudgetRecoveryOffer();
    await fetchData();
  };

  const handleDismissRecoveryNotice = async () => {
    await dismissBudgetRecoveryNotice();
    await fetchData();
  };

  // ── Computed values ──
  const walletBalances: WalletBalance = useMemo(
    () => computeWalletBalances(transactions),
    [transactions]
  );
  const totalBalance =
    (walletBalances.Cash || 0) +
    (walletBalances.Bank || 0) +
    (walletBalances['E-Wallet'] || 0);

  const monthlyIncome = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status !== 'UNDONE' &&
            t.type === 'income' &&
            t.date.startsWith(currentMonth)
        )
        .reduce((s, t) => s + Number(t.amount || 0), 0),
    [transactions, currentMonth]
  );

  const monthlyExpense = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status !== 'UNDONE' &&
            t.type === 'expense' &&
            t.date.startsWith(currentMonth)
        )
        .reduce((s, t) => s + Number(t.amount || 0), 0),
    [transactions, currentMonth]
  );

  // Safe-to-Spend Hari Ini untuk indikator & batas harian grafik
  const safeToSpendDaily = useMemo(() => {
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const currentDay = now.getDate();
    const remainingDays = Math.max(1, daysInMonth - currentDay + 1);
    const pool =
      monthlyBudget > 0
        ? Math.max(0, monthlyBudget - monthlyExpense)
        : Math.max(0, totalBalance);
    return Math.floor(pool / remainingDays);
  }, [monthlyBudget, monthlyExpense, totalBalance, now]);

  const recentTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      b.date > a.date ? 1 : a.date > b.date ? -1 : 0
    );
    return sorted.slice(0, 4); // 3-4 transaksi terbaru ringkas
  }, [transactions]);

  // ── Skeleton Loading ──
  if (loading) {
    return <SkeletonDashboard />;
  }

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
        {/* ── 1. Hero Balance & Compact Wallets Card ── */}
        <BalanceCard
          totalBalance={totalBalance}
          walletBalances={walletBalances}
          monthlyBudget={monthlyBudget}
          monthlyExpense={monthlyExpense}
        />

        {/* ── 2. Smart Budget Health & Auto-Reallocation Card ── */}
        <BudgetHealthCard
          rebalanceData={rebalanceData}
          onToggleAutoRebalance={handleToggleAutoRebalance}
          onResetRebalance={handleResetRebalance}
          onApplyRecovery={handleApplyRecovery}
          onDismissRecoveryOffer={handleDismissRecoveryOffer}
          onDismissRecoveryNotice={handleDismissRecoveryNotice}
          onPressManageBudget={() => {
            const parent = navigation.getParent();
            if (parent) {
              (parent as any).navigate('Budget');
            }
          }}
        />

        {/* ── 3. Quick Actions Row ── */}
        <QuickStatsRow
          monthlyIncome={monthlyIncome}
          monthlyExpense={monthlyExpense}
          monthlyBudget={monthlyBudget}
          onPressIncome={() =>
            navigation.navigate('AddTransaction', {
              mode: 'add',
              defaultType: 'income',
            } as any)
          }
          onPressExpense={() =>
            navigation.navigate('AddTransaction', {
              mode: 'add',
              defaultType: 'expense',
            } as any)
          }
          onPressTransfer={() =>
            navigation.navigate('AddTransaction', {
              mode: 'add',
              defaultType: 'transfer',
            } as any)
          }
          onPressAiPlanner={() => navigation.navigate('AiPlanner')}
          onPressAutoScan={handleToggleAutoScan}
          autoScanActive={autoScanActive}
        />

        {/* ── 4. Grafik Pengeluaran Harian (7 Hari Terakhir) ── */}
        <DailyExpenseChartCard
          transactions={transactions}
          safeToSpendDaily={safeToSpendDaily}
        />

        {/* ── 5. Transaksi Terakhir Ringkas ── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>TRANSAKSI TERBARU</Text>
          <TouchableOpacity
            onPress={() => {
              const parent = navigation.getParent();
              if (parent) {
                (parent as any).navigate('History');
              }
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.seeAll}>Lihat Semua</Text>
          </TouchableOpacity>
        </View>

        {recentTransactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="receipt-outline"
              size={36}
              color={colors.textMuted}
            />
            <Text style={styles.emptyText}>Belum ada riwayat transaksi</Text>
          </View>
        ) : (
          recentTransactions.map((tx) => {
            const isUndone = tx.status === 'UNDONE';
            const catConfig = getCategoryConfig(
              tx.category,
              tx.type === 'transfer' ? undefined : tx.type
            );
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const isScreenshot = Boolean(
              tx.source &&
                (tx.source.startsWith('SS') ||
                  tx.source === 'AUTO_SCREENSHOT' ||
                  tx.source.toLowerCase().includes('screenshot'))
            );
            const amountColor = isUndone
              ? colors.textMuted
              : isIncome
              ? colors.income
              : isTransfer
              ? colors.info
              : colors.expense;
            const prefix = isIncome ? '+' : isTransfer ? '' : '-';

            return (
              <TouchableOpacity
                key={tx.id}
                style={[styles.txCard, isUndone && styles.txCardUndone]}
                activeOpacity={0.7}
                onPress={() =>
                  navigation.navigate('AddTransaction', {
                    mode: 'edit',
                    transaction: tx,
                  })
                }
              >
                <View
                  style={[
                    styles.txIcon,
                    {
                      backgroundColor: isUndone
                        ? 'rgba(255, 255, 255, 0.05)'
                        : catConfig.badgeBg,
                    },
                  ]}
                >
                  <Ionicons
                    name={catConfig.icon}
                    size={16}
                    color={isUndone ? colors.textMuted : catConfig.color}
                  />
                </View>

                <View style={styles.txInfo}>
                  <View style={styles.txTitleRow}>
                    <Text
                      style={[
                        styles.txCategory,
                        isUndone && styles.txCategoryUndone,
                      ]}
                      numberOfLines={1}
                    >
                      {tx.category}
                    </Text>
                    {isUndone && (
                      <View style={styles.undoneBadge}>
                        <Text style={styles.undoneBadgeText}>Dibatalkan</Text>
                      </View>
                    )}
                  </View>

                  <Text
                    style={[styles.txMeta, isUndone && styles.txMetaUndone]}
                    numberOfLines={1}
                  >
                    {tx.wallet}
                    {isTransfer && tx.targetWallet
                      ? ` → ${tx.targetWallet}`
                      : ''}
                    {tx.note ? ` · ${tx.note}` : ''}
                    {' · '}
                    {formatDateShort(tx.date)}
                  </Text>

                  {/* Penanda Visual Halus Auto-Scan Screenshot */}
                  {isScreenshot && !isUndone && (
                    <View style={styles.sourcePill}>
                      <Ionicons
                        name="image-outline"
                        size={10}
                        color={colors.primary}
                      />
                      <Text style={styles.sourcePillText} numberOfLines={1}>
                        Auto-Scan SS
                      </Text>
                    </View>
                  )}
                </View>

                <Text
                  style={[
                    styles.txAmount,
                    { color: amountColor },
                    isUndone && styles.txAmountUndone,
                  ]}
                >
                  {prefix}
                  {formatRupiah(tx.amount)}
                </Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },

  // Section header
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  seeAll: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
  },

  // Transaction mini card
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  txCardUndone: {
    opacity: 0.55,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  txIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  txInfo: {
    flex: 1,
    gap: 2,
  },
  txTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txCategory: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  txCategoryUndone: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  undoneBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  undoneBadgeText: {
    fontSize: 9,
    color: colors.textMuted,
    fontWeight: '600',
  },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(191, 161, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.25)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  sourcePillText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.primary,
  },
  txMeta: {
    fontSize: 11,
    color: colors.textMuted,
  },
  txMetaUndone: {
    textDecorationLine: 'line-through',
  },
  txAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginLeft: 8,
  },
  txAmountUndone: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },

  // Empty state
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
  },
});

export default DashboardScreen;
