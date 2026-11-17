import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../../core/theme/colors';
import { formatRupiah } from '../../../core/utils/formatters';
import type { WalletBalance } from '../../transactions/types';

interface BalanceCardProps {
  totalBalance: number;
  walletBalances: WalletBalance;
}

const WALLET_META: Record<
  keyof WalletBalance,
  { icon: keyof typeof Ionicons.glyphMap; label: string }
> = {
  Cash: { icon: 'cash-outline', label: 'Cash' },
  Bank: { icon: 'business-outline', label: 'Bank' },
  'E-Wallet': { icon: 'phone-portrait-outline', label: 'E-Wallet' },
};

const BalanceCard: React.FC<BalanceCardProps> = ({
  totalBalance,
  walletBalances,
}) => {
  const [hidden, setHidden] = useState(false);

  const masked = '••••••••';

  return (
    <LinearGradient
      colors={['#3A3124', '#2A2318', '#1F1B14']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      {/* Header Row */}
      <View style={styles.headerRow}>
        <Text style={styles.label}>Total Saldo</Text>
        <TouchableOpacity
          onPress={() => setHidden((v) => !v)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons
            name={hidden ? 'eye-off-outline' : 'eye-outline'}
            size={20}
            color={colors.secondary}
          />
        </TouchableOpacity>
      </View>

      {/* Total Balance */}
      <Text style={styles.balance}>
        {hidden ? masked : formatRupiah(totalBalance)}
      </Text>

      {/* Divider */}
      <View style={styles.divider} />

      {/* Per-Wallet Breakdown */}
      <View style={styles.walletRow}>
        {(Object.keys(WALLET_META) as Array<keyof WalletBalance>).map((key) => (
          <View key={key} style={styles.walletItem}>
            <View style={styles.walletIconCircle}>
              <Ionicons name={WALLET_META[key].icon} size={16} color={colors.primary} />
            </View>
            <Text style={styles.walletLabel}>{WALLET_META[key].label}</Text>
            <Text style={styles.walletAmount}>
              {hidden ? '••••' : formatRupiah(walletBalances[key] || 0)}
            </Text>
          </View>
        ))}
      </View>

      {/* Gold accent line */}
      <LinearGradient
        colors={['transparent', colors.primary, 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.goldLine}
      />
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.2)',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    fontSize: 13,
    color: colors.secondary,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  balance: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    marginBottom: 16,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(191, 161, 129, 0.15)',
    marginBottom: 14,
  },
  walletRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  walletItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  walletIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(191, 161, 129, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  walletLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
  },
  walletAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  goldLine: {
    height: 1,
    marginTop: 16,
    borderRadius: 1,
  },
});

export default BalanceCard;
