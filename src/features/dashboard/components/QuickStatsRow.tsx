import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../../core/theme/colors';
import { formatCompact } from '../../../core/utils/formatters';

interface QuickStatsRowProps {
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyBudget: number;
  onPressIncome?: () => void;
  onPressExpense?: () => void;
  onPressTransfer?: () => void;
  onPressAiPlanner?: () => void;
  onPressAutoScan?: () => void;
  autoScanActive?: boolean;
}

const QuickStatsRow: React.FC<QuickStatsRowProps> = ({
  monthlyIncome,
  monthlyExpense,
  monthlyBudget,
  onPressIncome,
  onPressExpense,
  onPressTransfer,
  onPressAiPlanner,
  onPressAutoScan,
  autoScanActive = true,
}) => {
  const budgetUsed = monthlyBudget > 0 ? monthlyExpense / monthlyBudget : 0;
  const budgetPercent = Math.min(budgetUsed * 100, 100);
  const budgetColor =
    budgetPercent >= 90
      ? colors.expense
      : budgetPercent >= 70
        ? colors.warning
        : colors.income;

  return (
    <View>
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View
            style={[
              styles.statIconCircle,
              { backgroundColor: 'rgba(46, 204, 113, 0.12)' },
            ]}
          >
            <Ionicons name="arrow-up-circle" size={20} color={colors.income} />
          </View>
          <View>
            <Text style={styles.statLabel}>Pemasukan</Text>
            <Text style={[styles.statAmount, { color: colors.income }]}>
              {formatCompact(monthlyIncome)}
            </Text>
          </View>
        </View>

        <View style={styles.statCard}>
          <View
            style={[
              styles.statIconCircle,
              { backgroundColor: 'rgba(231, 76, 60, 0.12)' },
            ]}
          >
            <Ionicons
              name="arrow-down-circle"
              size={20}
              color={colors.expense}
            />
          </View>
          <View>
            <Text style={styles.statLabel}>Pengeluaran</Text>
            <Text style={[styles.statAmount, { color: colors.expense }]}>
              {formatCompact(monthlyExpense)}
            </Text>
          </View>
        </View>
      </View>

      {monthlyBudget > 0 && (
        <View style={styles.budgetCard}>
          <View style={styles.budgetHeader}>
            <Text style={styles.budgetLabel}>Anggaran Bulan Ini</Text>
            <Text style={[styles.budgetPercent, { color: budgetColor }]}>
              {budgetPercent.toFixed(0)}%
            </Text>
          </View>
          <View style={styles.progressBg}>
            <View
              style={[
                styles.progressFill,
                { width: `${budgetPercent}%`, backgroundColor: budgetColor },
              ]}
            />
          </View>
          <Text style={styles.budgetSub}>
            {formatCompact(monthlyExpense)} / {formatCompact(monthlyBudget)}
          </Text>
        </View>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.actionBtn} onPress={onPressIncome}>
          <View
            style={[
              styles.actionCircle,
              { backgroundColor: 'rgba(46, 204, 113, 0.15)' },
            ]}
          >
            <Ionicons name="add" size={18} color={colors.income} />
          </View>
          <Text style={styles.actionLabel}>Masuk</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={onPressExpense}>
          <View
            style={[
              styles.actionCircle,
              { backgroundColor: 'rgba(231, 76, 60, 0.15)' },
            ]}
          >
            <Ionicons name="remove" size={18} color={colors.expense} />
          </View>
          <Text style={styles.actionLabel}>Keluar</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={onPressTransfer}>
          <View
            style={[
              styles.actionCircle,
              { backgroundColor: 'rgba(52, 152, 219, 0.15)' },
            ]}
          >
            <Ionicons
              name="swap-horizontal"
              size={18}
              color={colors.info}
            />
          </View>
          <Text style={styles.actionLabel}>Transfer</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={onPressAiPlanner}>
          <View
            style={[
              styles.actionCircle,
              { backgroundColor: 'rgba(191, 161, 129, 0.15)' },
            ]}
          >
            <Ionicons name="sparkles" size={18} color={colors.primary} />
          </View>
          <Text style={styles.actionLabel}>AI Plan</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onPressAutoScan}
        >
          <View
            style={[
              styles.actionCircle,
              {
                backgroundColor: autoScanActive
                  ? 'rgba(46, 204, 113, 0.15)'
                  : 'rgba(191, 161, 129, 0.18)',
                borderWidth: 1,
                borderColor: autoScanActive ? colors.income : colors.primary,
              },
            ]}
          >
            <Ionicons
              name={autoScanActive ? 'shield-checkmark' : 'shield-outline'}
              size={18}
              color={autoScanActive ? colors.income : colors.primary}
            />
          </View>
          <Text
            style={[
              styles.actionLabel,
              { color: autoScanActive ? colors.income : colors.primary, fontWeight: '700' },
            ]}
          >
            {autoScanActive ? 'Auto SS 🟢' : 'Auto SS ⚪'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
    marginBottom: 1,
  },
  statAmount: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  budgetCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  budgetLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  budgetPercent: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  budgetSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  actionCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default QuickStatsRow;