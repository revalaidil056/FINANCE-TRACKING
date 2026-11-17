import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../../core/theme/colors';
import { formatRupiah } from '../../../core/utils/formatters';
import { getCategoryConfig } from '../../../core/constants/categories';
import type { Transaction } from '../types';

interface TransactionCardProps {
  transaction: Transaction;
  onPress?: (transaction: Transaction) => void;
}

const TransactionCard: React.FC<TransactionCardProps> = ({
  transaction,
  onPress,
}) => {
  const isIncome = transaction.type === 'income';
  const isTransfer = transaction.type === 'transfer';
  const isEmailSource = Boolean(
    transaction.source && transaction.source.startsWith('Email')
  );

  const catConfig = getCategoryConfig(
    transaction.category,
    isTransfer ? undefined : transaction.type
  );

  const amountColor = isIncome
    ? colors.income
    : isTransfer
      ? colors.info
      : colors.expense;

  const prefix = isIncome ? '+' : isTransfer ? '' : '-';

  const walletLabel =
    isTransfer && transaction.targetWallet
      ? `${transaction.wallet} → ${transaction.targetWallet}`
      : transaction.wallet;

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={onPress ? 0.7 : 1}
      onPress={() => onPress?.(transaction)}
      disabled={!onPress}
    >
      {/* Category icon */}
      <View style={[styles.iconCircle, { backgroundColor: catConfig.badgeBg }]}>
        <Ionicons name={catConfig.icon} size={20} color={catConfig.color} />
      </View>

      {/* Info */}
      <View style={styles.info}>
        <Text style={styles.category} numberOfLines={1}>
          {transaction.category}
        </Text>

        {/* Note / Merchant detail */}
        <Text style={styles.meta} numberOfLines={1}>
          {walletLabel}
          {transaction.note ? ` · ${transaction.note}` : ''}
        </Text>

        {/* Badge Sumber di bawah catatan */}
        {isEmailSource ? (
          <View style={styles.emailBadge}>
            <Ionicons name="mail-outline" size={11} color="#BFA181" />
            <Text style={styles.emailBadgeText} numberOfLines={1}>
              {transaction.source}
            </Text>
          </View>
        ) : (
          <View style={styles.manualBadge}>
            <Text style={styles.manualBadgeText}>Manual</Text>
          </View>
        )}
      </View>

      {/* Amount */}
      <Text style={[styles.amount, { color: amountColor }]}>
        {prefix}{formatRupiah(transaction.amount)}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 16,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  info: {
    flex: 1,
    gap: 3,
  },
  category: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    fontSize: 11,
    color: colors.textMuted,
  },
  emailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(191, 161, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginTop: 2,
  },
  emailBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#BFA181',
  },
  manualBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(212, 197, 176, 0.08)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  manualBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#D4C5B0',
  },
  amount: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginLeft: 8,
  },
});

export default TransactionCard;
