import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '../../../core/theme/colors';
import { formatRupiah } from '../../../core/utils/formatters';
import type { AnalyticsSummaryResult } from '../utils/analyticsSummary';

interface AnalysisSummaryCardProps {
  summary: AnalyticsSummaryResult;
}

export const AnalysisSummaryCard: React.FC<AnalysisSummaryCardProps> = ({
  summary,
}) => {
  const {
    netCashflow,
    isSurplus,
    totalIncome,
    totalExpense,
    savingsRate,
    narrativePoints,
  } = summary;

  const progressColor =
    savingsRate >= 20 ? colors.income : savingsRate > 0 ? colors.warning : colors.textMuted;

  return (
    <View style={styles.card}>
      {/* ── 1. Bagian Atas (Hero Metric Arus Kas Bersih) ── */}
      <View style={styles.topSection}>
        <View style={styles.heroHeader}>
          <Text style={styles.label}>RINGKASAN ARUS KAS</Text>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: isSurplus
                  ? 'rgba(82, 183, 136, 0.12)'
                  : 'rgba(224, 122, 95, 0.12)',
                borderColor: isSurplus
                  ? 'rgba(82, 183, 136, 0.3)'
                  : 'rgba(224, 122, 95, 0.3)',
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isSurplus ? colors.income : colors.expense,
                },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: isSurplus ? colors.income : colors.expense },
              ]}
            >
              {isSurplus ? 'Surplus' : 'Defisit'}
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.heroAmount,
            { color: isSurplus ? colors.text : colors.expense },
          ]}
        >
          {netCashflow > 0 ? '+' : netCashflow < 0 ? '-' : ''}
          {formatRupiah(Math.abs(netCashflow))}
        </Text>
      </View>

      {/* ── 2. Bagian Tengah (Perbandingan 2 Kolom + Bar Rasio) ── */}
      <View style={styles.comparisonContainer}>
        <View style={styles.columnsRow}>
          {/* Kolom Pemasukan */}
          <View style={styles.columnItem}>
            <Text style={styles.columnLabel}>Total Pemasukan</Text>
            <Text style={[styles.columnAmount, { color: colors.income }]}>
              +{formatRupiah(totalIncome)}
            </Text>
          </View>

          {/* Garis Tipis Vertikal 1px */}
          <View style={styles.verticalDivider} />

          {/* Kolom Pengeluaran */}
          <View style={[styles.columnItem, styles.columnRight]}>
            <Text style={styles.columnLabel}>Total Pengeluaran</Text>
            <Text style={[styles.columnAmount, { color: colors.expense }]}>
              -{formatRupiah(totalExpense)}
            </Text>
          </View>
        </View>

        {/* Progress Bar Rasio Tabungan */}
        <View style={styles.savingsBox}>
          <View style={styles.savingsHeader}>
            <Text style={styles.savingsLabel}>Rasio Tabungan (Savings Rate)</Text>
            <Text style={styles.savingsPercent}>
              {savingsRate.toFixed(1)}%
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${savingsRate}%`,
                  backgroundColor: progressColor,
                },
              ]}
            />
          </View>
        </View>
      </View>

      {/* ── 3. Bagian Bawah (Kesimpulan Editorial Mudah Dipahami) ── */}
      <View style={styles.editorialNoteBox}>
        <View style={styles.noteTitleRow}>
          <Text style={styles.noteHeader}>KESIMPULAN EKSEKUTIF</Text>
        </View>

        <View style={styles.pointsList}>
          {narrativePoints.map((point, index) => (
            <View key={index} style={styles.pointRow}>
              <View style={styles.pointBullet} />
              <Text style={styles.pointText}>{point}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#242424',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },

  // Bagian Atas
  topSection: {
    marginBottom: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
    marginTop: 4,
  },

  // Bagian Tengah
  comparisonContainer: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 16,
  },
  columnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  columnItem: {
    flex: 1,
  },
  columnRight: {
    alignItems: 'flex-end',
  },
  verticalDivider: {
    width: 1,
    height: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 12,
  },
  columnLabel: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
    marginBottom: 3,
  },
  columnAmount: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  // Savings Bar
  savingsBox: {
    marginTop: 2,
  },
  savingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  savingsLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  savingsPercent: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },

  // Bagian Bawah (Editorial Notes)
  editorialNoteBox: {
    backgroundColor: '#1C1C1C',
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  noteTitleRow: {
    marginBottom: 8,
  },
  noteHeader: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.8,
  },
  pointsList: {
    gap: 8,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pointBullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
    marginTop: 6,
  },
  pointText: {
    flex: 1,
    fontSize: 12,
    color: colors.text,
    lineHeight: 18,
    fontWeight: '400',
  },
});

export default AnalysisSummaryCard;
