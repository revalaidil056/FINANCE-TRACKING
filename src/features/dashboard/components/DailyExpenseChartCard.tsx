import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '../../../core/theme/colors';
import { formatRupiah, formatCompact } from '../../../core/utils/formatters';
import type { Transaction } from '../../transactions/types';

interface DailyExpenseChartCardProps {
  transactions: Transaction[];
  safeToSpendDaily?: number;
}

interface DayData {
  dateStr: string;
  dayName: string;
  fullDateLabel: string;
  amount: number;
  isToday: boolean;
}

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'
];

export const DailyExpenseChartCard: React.FC<DailyExpenseChartCardProps> = ({
  transactions,
  safeToSpendDaily = 0,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(6); // Default: hari ini (indeks 6 dari 7 hari)

  // ── 1. Kalkulasi Data 7 Hari Terakhir (termasuk hari ini) ──
  const { days, dailyAverage, total7Days, maxDailyAmount } = useMemo(() => {
    const activeExpenseTxs = transactions.filter(
      (t) => t.status !== 'UNDONE' && t.type === 'expense'
    );

    // Kumpulkan pengeluaran per tanggal YYYY-MM-DD
    const amountMap: Record<string, number> = {};
    for (const t of activeExpenseTxs) {
      const date = t.date ? t.date.slice(0, 10) : '';
      if (date) {
        amountMap[date] = (amountMap[date] || 0) + Number(t.amount || 0);
      }
    }

    const now = new Date();
    const dayList: DayData[] = [];
    let sum = 0;
    let maxAmt = 0;

    // Loop 7 hari: dari hari ke-6 lalu hingga hari ini (i = 6 downto 0)
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const year = d.getFullYear();
      const monthStr = String(d.getMonth() + 1).padStart(2, '0');
      const dateNumStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dateNumStr}`;

      const amt = amountMap[dateStr] || 0;
      sum += amt;
      if (amt > maxAmt) maxAmt = amt;

      const isToday = i === 0;
      const dayName = DAY_NAMES[d.getDay()];
      const monthShort = MONTH_NAMES[d.getMonth()];
      const fullDateLabel = isToday
        ? `Hari ini, ${d.getDate()} ${monthShort}`
        : `${dayName}, ${d.getDate()} ${monthShort} ${year}`;

      dayList.push({
        dateStr,
        dayName,
        fullDateLabel,
        amount: amt,
        isToday,
      });
    }

    const avg = Math.round(sum / 7);

    return {
      days: dayList,
      dailyAverage: avg,
      total7Days: sum,
      maxDailyAmount: maxAmt,
    };
  }, [transactions]);

  // Data hari yang sedang dipilih
  const activeDay = days[selectedIdx] || days[days.length - 1];

  const handleBarPress = (index: number) => {
    Haptics.selectionAsync();
    setSelectedIdx(index);
  };

  // ── 2. Konstruksi Batang Grafik ──
  const screenWidth = Dimensions.get('window').width;
  // Dashboard content padding: 16 * 2 = 32, Card padding: 16 * 2 = 32
  const availableWidth = screenWidth - 64;
  const barWidth = 20;
  // Hitung spasi dinamis agar grafik proporsional di layar
  const spacing = Math.max(12, Math.floor((availableWidth - 7 * barWidth - 36) / 7));

  const barData = useMemo(() => {
    return days.map((day, idx) => {
      const isSelected = idx === selectedIdx;
      const isOverSafe = safeToSpendDaily > 0 && day.amount > safeToSpendDaily;

      let frontColor: string;
      if (isSelected) {
        frontColor = colors.primary; // Faded Gold aktif
      } else if (isOverSafe) {
        frontColor = colors.expense; // Terracotta Coral jika melebihi batas harian
      } else {
        frontColor = 'rgba(191, 161, 129, 0.35)'; // Default warm obsidian gold bar
      }

      return {
        value: day.amount,
        label: day.isToday ? 'Hari ini' : day.dayName,
        frontColor,
        barBorderTopLeftRadius: 6,
        barBorderTopRightRadius: 6,
        labelTextStyle: {
          color: isSelected ? colors.primary : colors.textMuted,
          fontSize: 10,
          fontWeight: isSelected ? ('700' as const) : ('500' as const),
        },
        onPress: () => handleBarPress(idx),
      };
    });
  }, [days, selectedIdx, safeToSpendDaily]);

  const isCurrentOverSafe =
    safeToSpendDaily > 0 && activeDay.amount > safeToSpendDaily;

  return (
    <View style={styles.card}>
      {/* ── Header Kartu: Judul & Rata-rata ── */}
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Text style={styles.cardTitle}>PENGELUARAN HARIAN (7 HARI)</Text>
          <Text style={styles.selectedDateText}>{activeDay.fullDateLabel}</Text>
        </View>

        <View style={styles.avgContainer}>
          <Text style={styles.avgLabel}>Rata-rata 7 Hari</Text>
          <Text style={styles.avgValue}>
            {formatCompact(dailyAverage)}
            <Text style={styles.avgUnit}>/hari</Text>
          </Text>
        </View>
      </View>

      {/* ── Angka Sorotan Utama (Tabular Nums) ── */}
      <View style={styles.heroRow}>
        <Text style={styles.heroAmount}>
          {formatRupiah(activeDay.amount)}
        </Text>

        {isCurrentOverSafe && (
          <View style={styles.overSafeBadge}>
            <Ionicons name="alert-circle" size={11} color={colors.expense} />
            <Text style={styles.overSafeText}>Melebihi Safe-to-Spend</Text>
          </View>
        )}
      </View>

      {/* ── Visualisasi BarChart ── */}
      <View style={styles.chartWrapper}>
        <BarChart
          data={barData}
          barWidth={barWidth}
          spacing={spacing}
          roundedTop
          roundedBottom={false}
          noOfSections={3}
          height={130}
          yAxisThickness={0}
          xAxisThickness={1}
          xAxisColor={colors.border}
          yAxisTextStyle={styles.yAxisText}
          formatYLabel={(val: string) => formatCompact(Number(val))}
          rulesType="solid"
          rulesColor="rgba(255, 255, 255, 0.04)"
          showReferenceLine1={dailyAverage > 0}
          referenceLine1Position={dailyAverage}
          referenceLine1Config={{
            thickness: 1,
            color: 'rgba(191, 161, 129, 0.45)',
            type: 'dashed',
            dashWidth: 4,
            dashGap: 4,
          }}
          isAnimated
        />
      </View>

      {/* ── Legenda Minimalis di Bagian Bawah ── */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.primary }]}
          />
          <Text style={styles.legendLabel}>Terpilih</Text>
        </View>

        {safeToSpendDaily > 0 && (
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: colors.expense }]}
            />
            <Text style={styles.legendLabel}>&gt; Safe Limit</Text>
          </View>
        )}

        {dailyAverage > 0 && (
          <View style={styles.legendItem}>
            <View style={styles.legendDash} />
            <Text style={styles.legendLabel}>Garis Rata-rata</Text>
          </View>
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  titleGroup: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.8,
  },
  selectedDateText: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  avgContainer: {
    alignItems: 'flex-end',
  },
  avgLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '500',
  },
  avgValue: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  avgUnit: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '400',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    marginTop: 4,
  },
  heroAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  overSafeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(224, 122, 95, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(224, 122, 95, 0.3)',
  },
  overSafeText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.expense,
  },
  chartWrapper: {
    marginTop: 6,
    marginLeft: -10,
  },
  yAxisText: {
    color: colors.textMuted,
    fontSize: 9,
    fontVariant: ['tabular-nums'],
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 14,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendDash: {
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(191, 161, 129, 0.6)',
  },
  legendLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '500',
  },
});

export default DailyExpenseChartCard;
