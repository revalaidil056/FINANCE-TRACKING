import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart } from 'react-native-gifted-charts';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';

interface YearlySavingsCardProps {
  monthlySaving: number;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const YearlySavingsCard: React.FC<YearlySavingsCardProps> = ({ monthlySaving }) => {
  const regularTotal = monthlySaving * 12;
  const annualReturnRate = 0.04; // 4% per tahun

  // Pertumbuhan saldo dari bulan 1 s.d. bulan 12 dengan return 4% per tahun (compounded monthly)
  const projectionData = useMemo(() => {
    let runningBalance = 0;
    const monthlyRate = annualReturnRate / 12;
    const items = [];

    for (let m = 1; m <= 12; m++) {
      runningBalance = (runningBalance + monthlySaving) * (1 + monthlyRate);
      items.push({
        month: m,
        value: Math.round(runningBalance),
        label: `B${m}`,
        frontColor: m % 2 === 0 ? colors.income : colors.primary,
      });
    }

    return items;
  }, [monthlySaving]);

  const totalWithReturns = projectionData[11]?.value || regularTotal;
  const returnGain = Math.max(0, totalWithReturns - regularTotal);

  return (
    <LinearGradient
      colors={['#2D271F', '#221E18', '#1C1C1C']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      {/* Header Badge */}
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Ionicons name="trending-up" size={18} color={colors.income} />
        </View>
        <View style={styles.headerTitles}>
          <Text style={styles.cardSuperTitle}>AKUMULASI INVESTASI & TABUNGAN</Text>
          <Text style={styles.cardMainTitle}>Target 1 Tahun (12 Bulan)</Text>
        </View>
      </View>

      {/* Main Target Amount */}
      <View style={styles.amountContainer}>
        <Text style={styles.mainAmount}>{formatRupiah(totalWithReturns)}</Text>
        <Text style={styles.subNote}>
          Termasuk estimasi imbal hasil 4%/thn (+{formatRupiah(returnGain)})
        </Text>
      </View>

      {/* Comparison Grid */}
      <View style={styles.compareRow}>
        <View style={styles.compareItem}>
          <Text style={styles.compareLabel}>Tabungan Rutin / Bln</Text>
          <Text style={styles.compareValue}>{formatRupiah(monthlySaving)}</Text>
        </View>
        <View style={styles.dividerVertical} />
        <View style={styles.compareItem}>
          <Text style={styles.compareLabel}>Total Setoran Pokok</Text>
          <Text style={styles.compareValue}>{formatRupiah(regularTotal)}</Text>
        </View>
      </View>

      {/* Projection Bar Chart */}
      <View style={styles.chartWrapper}>
        <Text style={styles.chartTitle}>Pertumbuhan Saldo Bulan ke-1 s.d Bulan ke-12</Text>
        <View style={styles.chartInner}>
          <BarChart
            data={projectionData}
            barWidth={SCREEN_WIDTH > 380 ? 14 : 10}
            spacing={SCREEN_WIDTH > 380 ? 10 : 8}
            roundedTop
            roundedBottom
            noOfSections={3}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={colors.border}
            yAxisTextStyle={{ color: colors.textMuted, fontSize: 9 }}
            xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 9 }}
            height={90}
            hideRules
            isAnimated
            formatYLabel={(val: string) => formatCompact(Number(val))}
          />
        </View>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.25)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(46, 204, 113, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  cardSuperTitle: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: '700',
    color: colors.primary,
  },
  cardMainTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  amountContainer: {
    marginBottom: 14,
  },
  mainAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  subNote: {
    fontSize: 11,
    color: colors.income,
    marginTop: 2,
    fontWeight: '500',
  },
  compareRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  compareItem: {
    flex: 1,
    alignItems: 'center',
  },
  compareLabel: {
    fontSize: 10,
    color: colors.textMuted,
    marginBottom: 2,
  },
  compareValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dividerVertical: {
    width: 1,
    backgroundColor: colors.border,
    marginHorizontal: 8,
  },
  chartWrapper: {
    paddingTop: 6,
  },
  chartTitle: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: 8,
    fontWeight: '600',
  },
  chartInner: {
    marginLeft: -10,
  },
});

export default YearlySavingsCard;
