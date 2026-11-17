import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';
import { loadBudget, saveBudget, loadTransactionsCache } from '../../../core/utils/storage';
import { EXPENSE_CATEGORIES, getCategoryConfig } from '../../../core/constants/categories';
import type { BudgetMap, Transaction } from '../../transactions/types';

const BudgetScreen: React.FC = () => {
  const navigation = useNavigation();
  const [budgetMap, setBudgetMap] = useState<BudgetMap>({});
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Modal State for editing category budget
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [inputBudgetVal, setInputBudgetVal] = useState<string>('');

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const loadAll = useCallback(async () => {
    try {
      const [savedBudget, txs] = await Promise.all([
        loadBudget(),
        loadTransactionsCache(),
      ]);
      setBudgetMap(savedBudget);
      setTransactions(txs);
    } catch (err) {
      console.error('[BudgetScreen] load error:', err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  // Hitung pengeluaran aktual bulan berjalan per kategori
  const actualSpendingPerCat = useMemo(() => {
    const map: Record<string, number> = {};
    transactions
      .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonthPrefix))
      .forEach((t) => {
        map[t.category] = (map[t.category] || 0) + t.amount;
      });
    return map;
  }, [transactions, currentMonthPrefix]);

  // Total Anggaran, Total Terpakai, dan Sisa
  const { totalBudget, totalSpent, remainingBudget } = useMemo(() => {
    let bTotal = 0;
    let sTotal = 0;

    EXPENSE_CATEGORIES.forEach((cat) => {
      const b = budgetMap[cat.name] || 0;
      const s = actualSpendingPerCat[cat.name] || 0;
      bTotal += b;
      sTotal += s;
    });

    return {
      totalBudget: bTotal,
      totalSpent: sTotal,
      remainingBudget: Math.max(0, bTotal - sTotal),
    };
  }, [budgetMap, actualSpendingPerCat]);

  const overallPercent = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;

  // Buka Modal Edit Anggaran
  const openEditModal = (categoryName: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCategory(categoryName);
    const curr = budgetMap[categoryName] || 0;
    setInputBudgetVal(curr > 0 ? String(curr) : '');
    setModalVisible(true);
  };

  // Simpan Anggaran Kategori
  const handleSaveCategoryBudget = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const parsed = parseInt(inputBudgetVal.replace(/\D/g, ''), 10);
    const newAmount = isNaN(parsed) || parsed < 0 ? 0 : parsed;

    const updated = {
      ...budgetMap,
      [selectedCategory]: newAmount,
    };

    setBudgetMap(updated);
    await saveBudget(updated);
    setModalVisible(false);
  };

  // Helper warna progress bar
  const getProgressColor = (percent: number) => {
    if (percent < 75) return colors.income; // #2ECC71
    if (percent <= 90) return colors.warning; // #F39C12
    return colors.expense; // #E74C3C
  };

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
        {/* ── Summary Card ── */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>ANGGARAN BULAN INI</Text>
          <Text style={styles.summaryAmount}>{formatRupiah(totalBudget)}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Total Terpakai</Text>
              <Text style={[styles.statValue, { color: colors.expense }]}>
                {formatRupiah(totalSpent)}
              </Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Sisa Anggaran</Text>
              <Text style={[styles.statValue, { color: colors.income }]}>
                {formatRupiah(remainingBudget)}
              </Text>
            </View>
          </View>

          {/* Overall Progress Bar */}
          <View style={styles.overallProgressBg}>
            <View
              style={[
                styles.overallProgressFill,
                {
                  width: `${overallPercent}%`,
                  backgroundColor: getProgressColor(overallPercent),
                },
              ]}
            />
          </View>
          <Text style={styles.overallProgressText}>
            {overallPercent.toFixed(0)}% dari batas keseluruhan terpakai
          </Text>
        </View>

        {/* ── Quick AI Planner Shortcut ── */}
        <TouchableOpacity
          style={styles.aiShortcutBanner}
          onPress={() => (navigation as any).navigate('AiPlanner')}
          activeOpacity={0.85}
        >
          <View style={styles.aiShortcutLeft}>
            <Ionicons name="sparkles" size={20} color={colors.primary} />
            <View>
              <Text style={styles.aiShortcutTitle}>Rencanakan dengan AI Planner</Text>
              <Text style={styles.aiShortcutDesc}>
                Otomatiskan batas anggaran proporsional dari gaji bulanan
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </TouchableOpacity>

        {/* ── Category Budget List ── */}
        <Text style={styles.listHeading}>Batas Anggaran per Kategori</Text>

        {EXPENSE_CATEGORIES.map((cat) => {
          const catConfig = getCategoryConfig(cat.name, 'expense');
          const budgetLimit = budgetMap[cat.name] || 0;
          const actualSpent = actualSpendingPerCat[cat.name] || 0;
          const pct =
            budgetLimit > 0 ? Math.min((actualSpent / budgetLimit) * 100, 100) : 0;
          const barColor = getProgressColor(pct);

          return (
            <TouchableOpacity
              key={cat.id}
              style={styles.categoryCard}
              onPress={() => openEditModal(cat.name)}
              activeOpacity={0.75}
            >
              <View style={styles.catHeader}>
                <View style={[styles.catIconCircle, { backgroundColor: catConfig.badgeBg }]}>
                  <Ionicons name={catConfig.icon} size={18} color={catConfig.color} />
                </View>

                <View style={styles.catInfo}>
                  <Text style={styles.catName}>{cat.name}</Text>
                  <Text style={styles.catSpending}>
                    Terpakai: {formatRupiah(actualSpent)}
                  </Text>
                </View>

                <View style={styles.catLimitCol}>
                  <Text style={styles.catLimitLabel}>Batas:</Text>
                  <Text style={styles.catLimitVal}>
                    {budgetLimit > 0 ? formatCompact(budgetLimit) : 'Belum Diatur'}
                  </Text>
                </View>

                <Ionicons name="create-outline" size={16} color={colors.textMuted} />
              </View>

              {/* Progress bar */}
              <View style={styles.progressBarBg}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${budgetLimit > 0 ? pct : 0}%`,
                      backgroundColor: barColor,
                    },
                  ]}
                />
              </View>

              {budgetLimit > 0 && (
                <View style={styles.pctRow}>
                  <Text style={[styles.pctText, { color: barColor }]}>
                    {pct.toFixed(0)}% terpakai
                  </Text>
                  <Text style={styles.remainingText}>
                    Sisa: {formatRupiah(Math.max(0, budgetLimit - actualSpent))}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ── Modal Input Anggaran Kategori ── */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Atur Batas Anggaran</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalCategoryName}>{selectedCategory}</Text>
            <Text style={styles.modalSub}>
              Masukkan batas pengeluaran bulanan maksimum untuk kategori ini:
            </Text>

            <View style={styles.modalInputRow}>
              <Text style={styles.modalCurrency}>Rp</Text>
              <TextInput
                style={styles.modalInput}
                keyboardType="numeric"
                autoFocus
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                value={inputBudgetVal}
                onChangeText={setInputBudgetVal}
              />
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={handleSaveCategoryBudget}
              >
                <Text style={styles.modalSaveText}>Simpan Batas</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 36 },

  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.25)',
    marginBottom: 14,
  },
  summaryTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 1,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    marginVertical: 4,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 8,
    marginBottom: 14,
  },
  statCol: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.border,
    marginHorizontal: 12,
  },
  overallProgressBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
    marginBottom: 6,
  },
  overallProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  overallProgressText: {
    fontSize: 10,
    color: colors.textMuted,
  },

  // AI Shortcut
  aiShortcutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(191, 161, 129, 0.08)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.25)',
    marginBottom: 16,
  },
  aiShortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  aiShortcutTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  aiShortcutDesc: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 1,
  },

  listHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
    letterSpacing: 0.3,
  },

  categoryCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catInfo: {
    flex: 1,
  },
  catName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  catSpending: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  catLimitCol: {
    alignItems: 'flex-end',
    marginRight: 4,
  },
  catLimitLabel: {
    fontSize: 9,
    color: colors.textMuted,
  },
  catLimitVal: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  pctRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  pctText: {
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  remainingText: {
    fontSize: 10,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.modalOverlay,
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalCategoryName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
    marginBottom: 4,
  },
  modalSub: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 14,
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  modalCurrency: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary,
    marginRight: 8,
  },
  modalInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    paddingVertical: 12,
    fontVariant: ['tabular-nums'],
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCancelText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  modalSaveBtn: {
    flex: 2,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalSaveText: {
    color: '#1C1C1C',
    fontWeight: '800',
  },
});

export default BudgetScreen;
