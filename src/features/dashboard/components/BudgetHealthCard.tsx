import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';
import type {
  RebalanceResult,
} from '../../../core/utils/budgetRebalancer';
import type {
  BudgetRecoveryOffer,
  BudgetRecoveryNotice,
} from '../../../core/utils/storage';

interface BudgetHealthCardProps {
  rebalanceData: RebalanceResult | null;
  onToggleAutoRebalance: (val: boolean) => void;
  onResetRebalance?: () => void;
  onPressManageBudget?: () => void;
  onApplyRecovery?: (offer: BudgetRecoveryOffer) => void;
  onDismissRecoveryOffer?: () => void;
  onDismissRecoveryNotice?: () => void;
}

const BudgetHealthCard: React.FC<BudgetHealthCardProps> = ({
  rebalanceData,
  onToggleAutoRebalance,
  onResetRebalance,
  onPressManageBudget,
  onApplyRecovery,
  onDismissRecoveryOffer,
  onDismissRecoveryNotice,
}) => {
  if (!rebalanceData || rebalanceData.totalEffectiveBudget <= 0) {
    return (
      <View style={styles.card}>
        <View style={styles.emptyHeader}>
          <View style={styles.titleGroup}>
            <Text style={styles.cardTitle}>Anggaran Bulan Ini</Text>
            <Text style={styles.emptySubtitle}>
              Belum ada batas anggaran yang diatur.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.setBudgetBtn}
            onPress={onPressManageBudget}
            activeOpacity={0.7}
          >
            <Text style={styles.setBudgetBtnText}>Atur Anggaran</Text>
            <Ionicons name="arrow-forward" size={12} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const {
    totalEffectiveBudget,
    totalSpent,
    autoRebalanceEnabled,
    reallocations,
    uncoveredDeficit,
    hasOverrun,
    recoveryOffer,
    recoveryNotice,
  } = rebalanceData;

  const percentUsed =
    totalEffectiveBudget > 0
      ? Math.min((totalSpent / totalEffectiveBudget) * 100, 100)
      : 0;

  const isOverTotal = totalSpent > totalEffectiveBudget;
  const progressColor = isOverTotal
    ? colors.expense
    : percentUsed >= 85
    ? colors.warning
    : colors.income;

  const handleToggle = (value: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onToggleAutoRebalance(value);
  };

  const handleReset = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (onResetRebalance) {
      onResetRebalance();
    }
  };

  return (
    <View style={styles.card}>
      {/* ── Header Row: Title & Toggle ── */}
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Text style={styles.cardTitle}>KESEHATAN ANGGARAN</Text>
          <Text style={styles.percentText}>
            {percentUsed.toFixed(0)}% terpakai
          </Text>
        </View>

        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Auto-Realokasi</Text>
          <Switch
            value={autoRebalanceEnabled}
            onValueChange={handleToggle}
            trackColor={{
              false: 'rgba(255, 255, 255, 0.1)',
              true: 'rgba(191, 161, 129, 0.4)',
            }}
            thumbColor={autoRebalanceEnabled ? colors.primary : '#888888'}
            style={styles.switchControl}
          />
        </View>
      </View>

      {/* ── Single Clean Progress Bar ── */}
      <View style={styles.progressBarTrack}>
        <View
          style={[
            styles.progressBarFill,
            { width: `${percentUsed}%`, backgroundColor: progressColor },
          ]}
        />
      </View>

      {/* ── Subtitle Amounts ── */}
      <View style={styles.amountsRow}>
        <Text style={styles.spentAmount}>
          {formatRupiah(totalSpent)}
          <Text style={styles.budgetLimit}>
            {' '}
            / {formatRupiah(totalEffectiveBudget)}
          </Text>
        </Text>
        <Text
          style={[
            styles.remainingLabel,
            { color: isOverTotal ? colors.expense : colors.income },
          ]}
        >
          {isOverTotal
            ? `Defisit ${formatRupiah(totalSpent - totalEffectiveBudget)}`
            : `Sisa ${formatRupiah(totalEffectiveBudget - totalSpent)}`}
        </Text>
      </View>

      {/* ── Konfirmasi Pemulihan Otomatis (recoveryNotice aktif) ── */}
      {recoveryNotice && (
        <View style={styles.recoveryNoticeBar}>
          <Ionicons
            name="checkmark-circle-outline"
            size={14}
            color={colors.income}
          />
          <Text style={styles.recoveryNoticeText} numberOfLines={2}>
            {recoveryNotice.message}
          </Text>
          {onDismissRecoveryNotice && (
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                onDismissRecoveryNotice();
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.closeNoticeBtn}
            >
              <Ionicons name="close" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── Banner Tawaran Pemulihan Interaktif (recoveryOffer aktif) ── */}
      {recoveryOffer && (
        <View style={styles.recoveryOfferBanner}>
          <View style={styles.recoveryOfferHeader}>
            <View style={styles.recoveryOfferTitleGroup}>
              <Ionicons
                name="sparkles"
                size={13}
                color={colors.income}
              />
              <Text style={styles.recoveryOfferTitle}>
                {recoveryOffer.type === 'FULL'
                  ? 'PEMULIHAN PENUH BATAS ANGGARAN'
                  : 'PENINGKATAN SEBAGIAN ANGGARAN'}
              </Text>
            </View>
          </View>

          <Text style={styles.recoveryOfferDesc}>{recoveryOffer.message}</Text>

          <View style={styles.recoveryOfferActions}>
            <TouchableOpacity
              style={styles.recoverBtn}
              onPress={() => {
                Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success
                );
                onApplyRecovery?.(recoveryOffer);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.recoverBtnText}>Pulihkan Anggaran</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dismissBtn}
              onPress={() => {
                Haptics.selectionAsync();
                onDismissRecoveryOffer?.();
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.dismissBtnText}>Abaikan</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Reallocation Log / Deficit Notice ── */}
      {hasOverrun && autoRebalanceEnabled && reallocations.length > 0 && (
        <View style={styles.noticeBox}>
          <Ionicons
            name="shuffle-outline"
            size={14}
            color={colors.primary}
            style={{ marginTop: 2 }}
          />
          <View style={styles.noticeContent}>
            <Text style={styles.noticeTitle}>Auto-Realokasi Cerdas Aktif</Text>
            {reallocations.slice(0, 2).map((r, i) => (
              <Text key={i} style={styles.noticeDesc}>
                • {r.toCategory} over-budget — ditutup dari sisa{' '}
                {r.fromCategory} ({formatCompact(r.amount)})
              </Text>
            ))}
            {reallocations.length > 2 && (
              <Text style={styles.noticeMore}>
                +{reallocations.length - 2} realokasi lainnya
              </Text>
            )}
          </View>
        </View>
      )}

      {uncoveredDeficit > 0 && (
        <View style={styles.deficitBox}>
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={colors.expense}
            style={{ marginTop: 2 }}
          />
          <View style={styles.noticeContent}>
            <Text style={styles.deficitTitle}>Defisit Tidak Tertutup</Text>
            <Text style={styles.deficitDesc}>
              Kelebihan {formatRupiah(uncoveredDeficit)} tidak dapat ditutup
              karena seluruh anggaran kosong telah habis.
            </Text>
          </View>
        </View>
      )}

      {/* ── Action Buttons ── */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.detailsBtn}
          onPress={onPressManageBudget}
          activeOpacity={0.7}
        >
          <Text style={styles.detailsBtnText}>Rincian Pos Anggaran</Text>
          <Ionicons name="chevron-forward" size={13} color={colors.primary} />
        </TouchableOpacity>

        {reallocations.length > 0 && autoRebalanceEnabled && (
          <TouchableOpacity
            style={styles.resetBtn}
            onPress={handleReset}
            activeOpacity={0.7}
          >
            <Ionicons name="refresh-outline" size={12} color={colors.textMuted} />
            <Text style={styles.resetBtnText}>Reset Realokasi</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  setBudgetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(191, 161, 129, 0.1)',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.25)',
  },
  setBudgetBtnText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '600',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  titleGroup: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  percentText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggleLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
  },
  switchControl: {
    transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }],
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  spentAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  budgetLimit: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  remainingLabel: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  // ── Recovery Notice Bar ──
  recoveryNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(82, 183, 136, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(82, 183, 136, 0.25)',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  recoveryNoticeText: {
    flex: 1,
    fontSize: 11,
    color: colors.income,
    fontWeight: '500',
    lineHeight: 16,
  },
  closeNoticeBtn: {
    padding: 2,
    marginLeft: 4,
  },
  // ── Recovery Offer Banner ──
  recoveryOfferBanner: {
    backgroundColor: 'rgba(82, 183, 136, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(82, 183, 136, 0.28)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  recoveryOfferHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  recoveryOfferTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recoveryOfferTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.income,
    letterSpacing: 0.8,
  },
  recoveryOfferDesc: {
    fontSize: 12,
    color: colors.text,
    lineHeight: 18,
    marginBottom: 10,
  },
  recoveryOfferActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recoverBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  recoverBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1C1C1C',
  },
  dismissBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  dismissBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  noticeBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(191, 161, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.2)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  noticeContent: {
    flex: 1,
    gap: 3,
  },
  noticeTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  noticeDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  noticeMore: {
    fontSize: 10,
    color: colors.primaryLight,
    fontStyle: 'italic',
  },
  deficitBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(224, 122, 95, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(224, 122, 95, 0.25)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  deficitTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.expense,
  },
  deficitDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  detailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailsBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  resetBtnText: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
  },
});

export default BudgetHealthCard;
