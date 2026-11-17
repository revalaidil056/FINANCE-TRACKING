import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../core/theme/colors';
import { formatRupiah } from '../../../core/utils/formatters';
import { getCategoryConfig } from '../../../core/constants/categories';

interface AllocationSliderItemProps {
  category: string;
  percentage: number;
  amount: number;
  reason: string;
  salary?: number;
  onPercentageChange: (category: string, newPercentage: number) => void;
}

const AllocationSliderItem: React.FC<AllocationSliderItemProps> = ({
  category,
  percentage,
  amount,
  reason,
  onPercentageChange,
}) => {
  const catConfig = getCategoryConfig(category, 'expense');
  const yearlyAmount = amount * 12;

  const handleValueChange = (val: number) => {
    const rounded = Math.round(val);
    if (rounded !== percentage) {
      Haptics.selectionAsync();
      onPercentageChange(category, rounded);
    }
  };

  return (
    <View style={styles.card}>
      {/* Category Header */}
      <View style={styles.header}>
        <View style={[styles.iconCircle, { backgroundColor: catConfig.badgeBg }]}>
          <Ionicons name={catConfig.icon} size={18} color={catConfig.color} />
        </View>

        <View style={styles.titleArea}>
          <Text style={styles.categoryName}>{category}</Text>
          <Text style={styles.reasonText} numberOfLines={2}>
            {reason}
          </Text>
        </View>

        <View style={styles.pctBadge}>
          <Text style={styles.pctText}>{percentage}%</Text>
        </View>
      </View>

      {/* Interactive Slider */}
      <View style={styles.sliderWrapper}>
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={60}
          step={1}
          value={percentage}
          minimumTrackTintColor={catConfig.color}
          maximumTrackTintColor={colors.border}
          thumbTintColor={colors.primary}
          onValueChange={handleValueChange}
        />
      </View>

      {/* Amounts (Monthly & Yearly) */}
      <View style={styles.amountFooter}>
        <View style={styles.amountCol}>
          <Text style={styles.amountLabel}>Alokasi / Bulan</Text>
          <Text style={styles.amountMonthly}>{formatRupiah(amount)}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.amountCol}>
          <Text style={styles.amountLabel}>Akumulasi / Tahun</Text>
          <Text style={styles.amountYearly}>{formatRupiah(yearlyAmount)}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  titleArea: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  reasonText: {
    fontSize: 11,
    color: colors.textMuted,
    lineHeight: 15,
    marginTop: 2,
  },
  pctBadge: {
    backgroundColor: 'rgba(191, 161, 129, 0.15)',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 6,
  },
  pctText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  sliderWrapper: {
    marginVertical: 4,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  amountFooter: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  amountCol: {
    flex: 1,
  },
  amountLabel: {
    fontSize: 10,
    color: colors.textMuted,
    marginBottom: 2,
  },
  amountMonthly: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  amountYearly: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    width: 1,
    backgroundColor: colors.border,
    marginHorizontal: 10,
  },
});

export default AllocationSliderItem;
