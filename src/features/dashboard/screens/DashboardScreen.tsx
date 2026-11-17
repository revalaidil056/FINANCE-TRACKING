import React, { useCallback, useState, useMemo } from 'react';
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
import {
  fetchTransactions,
  syncTransactionsFromEmail,
} from '../../transactions/api/transactionApi';
import { getCategoryConfig } from '../../../core/constants/categories';
import type { Transaction, WalletBalance } from '../../transactions/types';
import type { RootStackParamList } from '../../../navigation/AppNavigator';

import BalanceCard from '../components/BalanceCard';
import QuickStatsRow from '../components/QuickStatsRow';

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
      <SkeletonBlock width="100%" height={180} style={{ borderRadius: 20, marginBottom: 16 }} />
      <View style={{ flexDirection: 'row', gap: 12, marginBottom: 14 }}>
        <SkeletonBlock width="48%" height={70} style={{ borderRadius: 14 }} />
        <SkeletonBlock width="48%" height={70} style={{ borderRadius: 14 }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <SkeletonBlock key={i} width={44} height={44} style={{ borderRadius: 22 }} />
        ))}
      </View>
      {[1, 2, 3].map((i) => (
        <SkeletonBlock key={i} width="100%" height={64} style={{ borderRadius: 12, marginBottom: 10 }} />
      ))}
    </ScrollView>
  </View>
);

const DashboardScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingEmail, setSyncingEmail] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [data, savedBudget] = await Promise.all([
        fetchTransactions(),
        loadBudget(),
      ]);
      setTransactions(data);
      const totalB = Object.values(savedBudget).reduce((s, v) => s + v, 0);
      setMonthlyBudget(totalB);
    } catch (error) {
      console.error('Dashboard fetch error:', error);
    }
  }, []);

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

  // ── Sync Email Handler ──
  const handleSyncEmail = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSyncingEmail(true);

    try {
      const res = await syncTransactionsFromEmail();
      await fetchData();

      if (res.status === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (res.importedCount > 0) {
          Alert.alert(
            'Sync Email Berhasil 📬',
            `${res.importedCount} transaksi baru dari email berhasil ditarik dan dicatat.`
          );
        } else {
          Alert.alert(
            'Sync Email Selesai 📬',
            'Tidak ada transaksi baru dari email notifikasi yang belum dicatat.'
          );
        }
      } else {
        Alert.alert(
          'Info Sinkronisasi',
          res.message || 'Belum ada email notifikasi transaksi baru.'
        );
      }
    } catch {
      Alert.alert('Error', 'Terjadi kesalahan saat memeriksa email notifikasi.');
    } finally {
      setSyncingEmail(false);
    }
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

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const monthlyIncome = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'income' && t.date.startsWith(currentMonth))
        .reduce((s, t) => s + t.amount, 0),
    [transactions, currentMonth]
  );

  const monthlyExpense = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonth))
        .reduce((s, t) => s + t.amount, 0),
    [transactions, currentMonth]
  );

  const recentTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      b.date > a.date ? 1 : a.date > b.date ? -1 : 0
    );
    return sorted.slice(0, 5);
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
        {/* ── Hero Balance Card ── */}
        <BalanceCard
          totalBalance={totalBalance}
          walletBalances={walletBalances}
        />

        {/* ── Quick Stats & Actions ── */}
        <QuickStatsRow
          monthlyIncome={monthlyIncome}
          monthlyExpense={monthlyExpense}
          monthlyBudget={monthlyBudget}
          syncingEmail={syncingEmail}
          onPressIncome={() =>
            navigation.navigate('AddTransaction', { mode: 'add', defaultType: 'income' } as any)
          }
          onPressExpense={() =>
            navigation.navigate('AddTransaction', { mode: 'add', defaultType: 'expense' } as any)
          }
          onPressTransfer={() =>
            navigation.navigate('AddTransaction', { mode: 'add', defaultType: 'transfer' } as any)
          }
          onPressAiPlanner={() => navigation.navigate('AiPlanner')}
          onPressSyncEmail={handleSyncEmail}
        />

        {/* ── Recent Transactions Section ── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Transaksi Terakhir</Text>
          <TouchableOpacity
            onPress={() => {
              const parent = navigation.getParent();
              if (parent) {
                (parent as any).navigate('History');
              }
            }}
          >
            <Text style={styles.seeAll}>Lihat Semua</Text>
          </TouchableOpacity>
        </View>

        {recentTransactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="receipt-outline"
              size={40}
              color={colors.textMuted}
            />
            <Text style={styles.emptyText}>Belum ada transaksi</Text>
          </View>
        ) : (
          recentTransactions.map((tx) => {
            const catConfig = getCategoryConfig(tx.category, tx.type === 'transfer' ? undefined : tx.type);
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const isEmail = Boolean(tx.source && tx.source.startsWith('Email'));
            const amountColor = isIncome
              ? colors.income
              : isTransfer
                ? colors.info
                : colors.expense;
            const prefix = isIncome ? '+' : isTransfer ? '' : '-';

            return (
              <TouchableOpacity
                key={tx.id}
                style={styles.txCard}
                activeOpacity={0.7}
                onPress={() =>
                  navigation.navigate('AddTransaction', {
                    mode: 'edit',
                    transaction: tx,
                  })
                }
              >
                <View style={[styles.txIcon, { backgroundColor: catConfig.badgeBg }]}>
                  <Ionicons name={catConfig.icon} size={18} color={catConfig.color} />
                </View>

                <View style={styles.txInfo}>
                  <Text style={styles.txCategory} numberOfLines={1}>
                    {tx.category}
                  </Text>

                  <Text style={styles.txMeta} numberOfLines={1}>
                    {tx.wallet}
                    {isTransfer && tx.targetWallet ? ` → ${tx.targetWallet}` : ''}
                    {tx.note ? ` · ${tx.note}` : ''}
                    {' · '}
                    {formatDateShort(tx.date)}
                  </Text>

                  {/* Badge Sumber di bawah catatan */}
                  {isEmail ? (
                    <View style={styles.emailPill}>
                      <Ionicons name="mail-outline" size={10} color="#BFA181" />
                      <Text style={styles.emailPillText} numberOfLines={1}>
                        {tx.source}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.manualPill}>
                      <Text style={styles.manualPillText}>Manual</Text>
                    </View>
                  )}
                </View>

                <Text style={[styles.txAmount, { color: amountColor }]}>
                  {prefix}{formatRupiah(tx.amount)}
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
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  seeAll: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '600',
  },

  // Transaction mini card
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  txIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  txInfo: {
    flex: 1,
    gap: 3,
  },
  txCategory: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(191, 161, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  emailPillText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#BFA181',
  },
  manualPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(212, 197, 176, 0.08)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  manualPillText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#D4C5B0',
  },
  txMeta: {
    fontSize: 11,
    color: colors.textMuted,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginLeft: 8,
  },

  // Empty state
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textMuted,
  },
});

export default DashboardScreen;
