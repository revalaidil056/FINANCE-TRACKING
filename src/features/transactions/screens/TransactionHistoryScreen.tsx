import React, { useCallback, useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  SectionList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { colors } from '../../../core/theme/colors';
import { getDateGroupLabel } from '../../../core/utils/formatters';
import { fetchTransactions } from '../api/transactionApi';
import {
  subscribeTransactionEvents,
  executeUndoTransaction,
} from '../../../core/services/screenshotProcessor';
import TransactionCard from '../components/TransactionCard';
import type {
  Transaction,
  WalletType,
  FilterState,
  TransactionSection,
} from '../types';
import type { RootStackParamList } from '../../../navigation/AppNavigator';

type Nav = NativeStackNavigationProp<RootStackParamList>;

type FilterChip = {
  key: FilterState['type'];
  label: string;
};

const TYPE_FILTERS: FilterChip[] = [
  { key: 'all', label: 'Semua' },
  { key: 'income', label: 'Pemasukan' },
  { key: 'expense', label: 'Pengeluaran' },
  { key: 'transfer', label: 'Transfer' },
];

const WALLET_FILTERS: { key: WalletType | 'all'; label: string }[] = [
  { key: 'all', label: 'Semua Dompet' },
  { key: 'Cash', label: 'Cash' },
  { key: 'Bank', label: 'Bank' },
  { key: 'E-Wallet', label: 'E-Wallet' },
];

const SOURCE_FILTERS: {
  key: FilterState['source'];
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'all', label: 'Semua' },
  { key: 'ss', label: 'Scan SS', icon: 'image-outline' },
  { key: 'manual', label: 'Manual' },
];

const TransactionHistoryScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterState>({
    type: 'all',
    wallet: 'all',
    source: 'all',
    searchQuery: '',
  });

  const loadData = useCallback(async () => {
    try {
      const data = await fetchTransactions();
      setTransactions(data);
    } catch (error) {
      console.error('History fetch error:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadData().finally(() => {
        if (active) setLoading(false);
      });
      return () => { active = false; };
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  useEffect(() => {
    const unsub = subscribeTransactionEvents(() => {
      loadData();
    });
    return unsub;
  }, [loadData]);

  const handleUndo = (tx: Transaction) => {
    Alert.alert(
      'Batalkan Transaksi',
      `Apakah Anda yakin ingin membatalkan transaksi ${tx.category} senilai Rp ${tx.amount.toLocaleString('id-ID')}? Saldo dompet ${tx.wallet} akan dipulihkan.`,
      [
        { text: 'Tidak', style: 'cancel' },
        {
          text: 'Ya, Batalkan',
          style: 'destructive',
          onPress: async () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
            await executeUndoTransaction(tx.id);
            await loadData();
          },
        },
      ]
    );
  };

  // ── Filtered & grouped data ──
  const sections: TransactionSection[] = useMemo(() => {
    let filtered = [...transactions];

    // Filter by type
    if (filter.type !== 'all') {
      filtered = filtered.filter((t) => t.type === filter.type);
    }

    // Filter by wallet
    if (filter.wallet !== 'all') {
      filtered = filtered.filter(
        (t) => t.wallet === filter.wallet || t.targetWallet === filter.wallet
      );
    }

    // Filter by source (Scan SS vs Manual)
    if (filter.source === 'ss') {
      filtered = filtered.filter(
        (t) =>
          t.source &&
          (t.source.startsWith('SS') ||
            t.source === 'AUTO_SCREENSHOT' ||
            t.source.toLowerCase().includes('screenshot'))
      );
    } else if (filter.source === 'manual') {
      filtered = filtered.filter(
        (t) => !t.source || t.source === 'Manual' || t.source === 'manual'
      );
    }

    // Search by category or note
    if (filter.searchQuery.trim()) {
      const q = filter.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.category.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q)
      );
    }

    // Sort newest first
    filtered.sort((a, b) => (b.date > a.date ? 1 : a.date > b.date ? -1 : 0));

    // Group by date
    const groups: Record<string, Transaction[]> = {};
    for (const t of filtered) {
      const label = getDateGroupLabel(t.date);
      if (!groups[label]) groups[label] = [];
      groups[label].push(t);
    }

    return Object.entries(groups).map(([title, data]) => ({ title, data }));
  }, [transactions, filter]);

  const totalFiltered = sections.reduce((s, sec) => s + sec.data.length, 0);

  // ── Loading state ──
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Memuat transaksi…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* ── Search Bar ── */}
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Cari kategori, toko, atau catatan..."
          placeholderTextColor={colors.textMuted}
          value={filter.searchQuery}
          onChangeText={(t) => setFilter((f) => ({ ...f, searchQuery: t }))}
        />
        {filter.searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setFilter((f) => ({ ...f, searchQuery: '' }))}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* ── Type Filter Chips ── */}
      <View style={styles.chipRow}>
        {TYPE_FILTERS.map((f) => {
          const active = filter.type === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setFilter((s) => ({ ...s, type: f.key }));
              }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Wallet Filter Chips ── */}
      <View style={styles.chipRow}>
        {WALLET_FILTERS.map((f) => {
          const active = filter.wallet === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.chipSmall, active && styles.chipSmallActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setFilter((s) => ({ ...s, wallet: f.key }));
              }}
            >
              <Text
                style={[styles.chipSmallText, active && styles.chipSmallTextActive]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Source Filter Chips (Semua, Scan SS, Manual) ── */}
      <View style={styles.chipRow}>
        {SOURCE_FILTERS.map((s) => {
          const active = filter.source === s.key;
          return (
            <TouchableOpacity
              key={s.key}
              style={[styles.chipSource, active && styles.chipSourceActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setFilter((prev) => ({ ...prev, source: s.key }));
              }}
            >
              {s.icon && (
                <Ionicons
                  name={s.icon}
                  size={12}
                  color={active ? '#1C1C1C' : '#BFA181'}
                />
              )}
              <Text
                style={[
                  styles.chipSourceText,
                  active && styles.chipSourceTextActive,
                ]}
              >
                {s.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Results count ── */}
      <Text style={styles.countText}>{totalFiltered} transaksi ditemukan</Text>

      {/* ── SectionList ── */}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item }) => (
          <TransactionCard
            transaction={item}
            onPress={(tx) =>
              navigation.navigate('AddTransaction', {
                mode: 'edit',
                transaction: tx,
              })
            }
            onUndo={handleUndo}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="search-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyText}>
              {filter.type !== 'all' ||
              filter.wallet !== 'all' ||
              filter.source !== 'all' ||
              filter.searchQuery
                ? 'Tidak ada transaksi yang cocok dengan filter.'
                : 'Belum ada transaksi.'}
            </Text>
          </View>
        }
        contentContainerStyle={
          sections.length === 0 ? styles.emptyList : styles.list
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  list: { paddingBottom: 20 },
  emptyList: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },

  // Search
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },

  // Chips
  chipRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 6,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  chipTextActive: { color: '#1C1C1C', fontWeight: '700' },

  chipSmall: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'transparent',
  },
  chipSmallActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(191, 161, 129, 0.12)',
  },
  chipSmallText: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  chipSmallTextActive: { color: colors.primary, fontWeight: '700' },

  chipSource: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.3)',
    backgroundColor: 'rgba(191, 161, 129, 0.08)',
  },
  chipSourceActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipSourceText: { fontSize: 11, color: '#BFA181', fontWeight: '600' },
  chipSourceTextActive: { color: '#1C1C1C', fontWeight: '700' },

  // Count
  countText: {
    fontSize: 11,
    color: colors.textMuted,
    paddingHorizontal: 16,
    marginTop: 2,
    marginBottom: 4,
  },

  // Section header
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },

  // Empty
  emptyContainer: { alignItems: 'center', gap: 10, padding: 20 },
  emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  loadingText: { marginTop: 12, fontSize: 14, color: colors.textMuted },
});

export default TransactionHistoryScreen;
