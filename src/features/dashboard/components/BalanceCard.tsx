import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';
import type { WalletBalance } from '../../transactions/types';

interface BalanceCardProps {
  totalBalance: number;
  walletBalances: WalletBalance;
  monthlyBudget?: number;
  monthlyExpense?: number;
}

const WALLET_CONFIG: Record<
  keyof WalletBalance,
  { icon: keyof typeof Ionicons.glyphMap; label: string }
> = {
  Cash: { icon: 'cash-outline', label: 'Cash' },
  Bank: { icon: 'card-outline', label: 'Bank' },
  'E-Wallet': { icon: 'phone-portrait-outline', label: 'E-Wallet' },
};

const BalanceCard: React.FC<BalanceCardProps> = ({
  totalBalance,
  walletBalances,
  monthlyBudget = 0,
  monthlyExpense = 0,
}) => {
  const [hidden, setHidden] = useState(false);

  const toggleHide = () => {
    Haptics.selectionAsync();
    setHidden((prev) => !prev);
  };

  // Kalkulasi Safe-to-Spend Hari Ini
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const currentDay = now.getDate();
  const remainingDays = Math.max(1, daysInMonth - currentDay + 1);

  // Jika user menyetel anggaran, gunakan sisa anggaran. Jika tidak, gunakan total saldo positif.
  const pool =
    monthlyBudget > 0
      ? Math.max(0, monthlyBudget - monthlyExpense)
      : Math.max(0, totalBalance);
  const safeToSpendDaily = Math.floor(pool / remainingDays);

  const maskedValue = 'Rp ••••••••';
  const maskedCompact = '••••';

  return (
    <View style={styles.card}>
      {/* ── Top Header Row (Label & Privacy Eye) ── */}
      <View style={styles.headerRow}>
        <View style={styles.headerLabelGroup}>
          <Text style={styles.label}>TOTAL KEKAYAAN BERSIH</Text>
        </View>
        <TouchableOpacity
          onPress={toggleHide}
          style={styles.eyeButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
        >
          <Ionicons
            name={hidden ? 'eye-off-outline' : 'eye-outline'}
            size={18}
            color={colors.primary}
          />
        </TouchableOpacity>
      </View>

      {/* ── Hero Metric: Total Saldo ── */}
      <View style={styles.heroRow}>
        <Text style={styles.heroBalance}>
          {hidden ? maskedValue : formatRupiah(totalBalance)}
        </Text>
      </View>

      {/* ── Safe-to-Spend Pill ── */}
      <View style={styles.safeToSpendBox}>
        <View style={styles.safeIndicatorDot} />
        <View style={styles.safeTexts}>
          <Text style={styles.safeLabel}>Safe-to-Spend Hari Ini</Text>
          <Text style={styles.safeValue}>
            {hidden ? maskedCompact : `${formatRupiah(safeToSpendDaily)} / hari`}
          </Text>
        </View>
        <Text style={styles.daysBadge}>{remainingDays} hari lagi</Text>
      </View>

      {/* ── Hairline Divider ── */}
      <View style={styles.hairlineDivider} />

      {/* ── Compact 3-Column Wallet Grid ── */}
      <View style={styles.walletGrid}>
        {(Object.keys(WALLET_CONFIG) as Array<keyof WalletBalance>).map(
          (key, idx) => {
            const item = WALLET_CONFIG[key];
            const val = walletBalances[key] || 0;
            return (
              <View
                key={key}
                style={[
                  styles.walletColumn,
                  idx !== 0 && styles.walletColumnBorder,
                ]}
              >
                <View style={styles.walletHeader}>
                  <Ionicons name={item.icon} size={13} color={colors.primary} />
                  <Text style={styles.walletLabel}>{item.label}</Text>
                </View>
                <Text style={styles.walletAmount} numberOfLines={1}>
                  {hidden ? maskedCompact : formatCompact(val)}
                </Text>
              </View>
            );
          }
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  headerLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  eyeButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroRow: {
    marginVertical: 4,
  },
  heroBalance: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  safeToSpendBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(82, 183, 136, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(82, 183, 136, 0.2)',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: 8,
    marginBottom: 14,
  },
  safeIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.income,
    marginRight: 8,
  },
  safeTexts: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  safeLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  safeValue: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.income,
    fontVariant: ['tabular-nums'],
  },
  daysBadge: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  hairlineDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginBottom: 12,
  },
  walletGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletColumn: {
    flex: 1,
    paddingHorizontal: 8,
  },
  walletColumnBorder: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  walletHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 3,
  },
  walletLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  walletAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
});

export default BalanceCard;
