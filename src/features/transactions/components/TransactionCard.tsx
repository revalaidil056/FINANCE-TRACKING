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
  onUndo?: (transaction: Transaction) => void;
}

const TransactionCard: React.FC<TransactionCardProps> = ({
  transaction,
  onPress,
  onUndo,
}) => {
  const isIncome = transaction.type === 'income';
  const isTransfer = transaction.type === 'transfer';
  const isUndone = transaction.status === 'UNDONE';
  const isSSSource = Boolean(
    transaction.source &&
      (transaction.source.startsWith('SS') ||
        transaction.source === 'AUTO_SCREENSHOT' ||
        transaction.source.toLowerCase() === 'screenshot')
  );

  const catConfig = getCategoryConfig(
    transaction.category,
    isTransfer ? undefined : transaction.type
  );

  const amountColor = isUndone
    ? colors.textMuted
    : isIncome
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
      style={[styles.card, isUndone && styles.cardUndone]}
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
        <Text style={[styles.category, isUndone && styles.categoryUndone]} numberOfLines={1}>
          {transaction.category}
        </Text>

        {/* Note / Merchant detail */}
        <Text style={styles.meta} numberOfLines={1}>
          {walletLabel}
          {transaction.note ? ` · ${transaction.note}` : ''}
        </Text>

        <View style={styles.badgeRow}>
          {/* Badge Sumber di bawah catatan */}
          {isSSSource ? (
            <View style={styles.emailBadge}>
              <Ionicons name="image-outline" size={11} color="#BFA181" />
              <Text style={styles.emailBadgeText} numberOfLines={1}>
                {transaction.source === 'AUTO_SCREENSHOT' ? 'Auto SS' : transaction.source}
              </Text>
            </View>
          ) : (
            <View style={styles.manualBadge}>
              <Text style={styles.manualBadgeText}>Manual</Text>
            </View>
          )}

          {/* Badge Status jika UNDONE */}
          {isUndone && (
            <View style={styles.undoneBadge}>
              <Ionicons name="arrow-undo" size={10} color={colors.expense} />
              <Text style={styles.undoneBadgeText}>Dibatalkan</Text>
            </View>
          )}

          {/* 1-Tap Undo Button jika transaksi Auto-SS masih aktif */}
          {isSSSource && !isUndone && onUndo && (
            <TouchableOpacity
              style={styles.inlineUndoBtn}
              onPress={(e) => {
                e.stopPropagation();
                onUndo(transaction);
              }}
            >
              <Text style={styles.inlineUndoText}>Undo</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Amount */}
      <Text
        style={[
          styles.amount,
          { color: amountColor },
          isUndone && styles.amountUndone,
        ]}
      >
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
  cardUndone: {
    opacity: 0.6,
    backgroundColor: '#1E1E1E',
  },
  categoryUndone: {
    color: colors.textMuted,
  },
  amountUndone: {
    textDecorationLine: 'line-through',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  undoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(231, 76, 60, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(231, 76, 60, 0.4)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  undoneBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.expense,
  },
  inlineUndoBtn: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: 'rgba(191, 161, 129, 0.12)',
  },
  inlineUndoText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.primary,
  },
});

export default TransactionCard;
