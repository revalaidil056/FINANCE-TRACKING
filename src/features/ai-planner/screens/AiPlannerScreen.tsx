import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { colors } from '../../../core/theme/colors';
import { formatRupiah } from '../../../core/utils/formatters';
import { saveBudget, loadTransactionsCache } from '../../../core/utils/storage';
import { requestAiBudgetPlan } from '../api/aiPlannerApi';
import type { AllocationMode, CategoryAllocation } from '../types';
import type { BudgetMap } from '../../transactions/types';

import YearlySavingsCard from '../components/YearlySavingsCard';
import AllocationSliderItem from '../components/AllocationSliderItem';

interface RouteParams {
  salary?: number;
}

const MODES: { key: AllocationMode; label: string; desc: string }[] = [
  { key: 'hemat', label: 'Mode Hemat', desc: 'Fokus tabungan & investasi cepat' },
  { key: 'seimbang', label: 'Mode Seimbang', desc: 'Keseimbangan hidup & masa depan' },
  { key: 'fleksibel', label: 'Mode Fleksibel', desc: 'Prioritas kenyamanan saat ini' },
];

const AiPlannerScreen: React.FC = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const params = (route.params || {}) as RouteParams;

  const [salaryInput, setSalaryInput] = useState<string>(
    params.salary ? String(params.salary) : ''
  );
  const [mode, setMode] = useState<AllocationMode>('seimbang');
  const [allocations, setAllocations] = useState<CategoryAllocation[]>([]);
  const [insights, setInsights] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [applying, setApplying] = useState<boolean>(false);

  // Cari gaji terakhir jika belum terisi dari params
  useEffect(() => {
    if (!salaryInput) {
      loadTransactionsCache().then((txs) => {
        const lastSalary = txs.find(
          (t) => t.type === 'income' && t.category.toLowerCase().includes('gaji')
        );
        if (lastSalary && lastSalary.amount > 0) {
          setSalaryInput(String(lastSalary.amount));
        }
      });
    }
  }, []);

  const parsedSalary = useMemo(() => {
    const num = parseInt(salaryInput.replace(/\D/g, ''), 10);
    return isNaN(num) || num <= 0 ? 0 : num;
  }, [salaryInput]);

  // Request Rencana AI
  const fetchPlan = useCallback(
    async (targetSalary: number, targetMode: AllocationMode) => {
      if (targetSalary <= 0) return;
      setLoading(true);

      // Kumpulkan pengeluaran bulan lalu
      const txs = await loadTransactionsCache();
      const spendingSummary: Record<string, number> = {};
      txs
        .filter((t) => t.type === 'expense')
        .forEach((t) => {
          spendingSummary[t.category] = (spendingSummary[t.category] || 0) + t.amount;
        });

      try {
        const res = await requestAiBudgetPlan({
          salary: targetSalary,
          mode: targetMode,
          spendingSummary,
        });

        setAllocations(res.allocations);
        setInsights(res.insights);
      } catch (err) {
        console.error('[AI Planner Screen] error:', err);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Trigger perencana saat gaji atau mode berubah pertama kali
  useEffect(() => {
    if (parsedSalary > 0) {
      fetchPlan(parsedSalary, mode);
    }
  }, [mode, parsedSalary, fetchPlan]);

  // Handle penggeseran slider dengan auto-balancing agar total tetap 100%
  const handlePercentageChange = (category: string, newPercentage: number) => {
    if (allocations.length === 0) return;

    const clampedNew = Math.max(0, Math.min(newPercentage, 70));
    const targetIdx = allocations.findIndex((a) => a.category === category);
    if (targetIdx === -1) return;

    const oldPct = allocations[targetIdx].percentage;
    const diff = clampedNew - oldPct;
    if (diff === 0) return;

    // Distribusikan selisih diff ke kategori lain secara proporsional
    const otherAllocations = allocations.filter((_, i) => i !== targetIdx);
    const sumOthers = otherAllocations.reduce((s, a) => s + a.percentage, 0);

    let remainingDiff = diff;
    const updated = allocations.map((item, idx) => {
      if (idx === targetIdx) {
        return {
          ...item,
          percentage: clampedNew,
          amount: Math.round((clampedNew / 100) * parsedSalary),
        };
      }

      if (sumOthers <= 0) return item;

      // Kurangi/tambah proporsional
      const share = item.percentage / sumOthers;
      const deduction = Math.round(diff * share);
      const newOtherPct = Math.max(0, item.percentage - deduction);
      remainingDiff -= item.percentage - newOtherPct;

      return {
        ...item,
        percentage: newOtherPct,
        amount: Math.round((newOtherPct / 100) * parsedSalary),
      };
    });

    // Pastikan total persis 100%
    const totalNow = updated.reduce((s, a) => s + a.percentage, 0);
    if (totalNow !== 100) {
      const fixIdx = updated.findIndex((a) => a.category !== category && a.percentage > 0);
      if (fixIdx !== -1) {
        updated[fixIdx].percentage += 100 - totalNow;
        updated[fixIdx].amount = Math.round(
          (updated[fixIdx].percentage / 100) * parsedSalary
        );
      }
    }

    setAllocations(updated);
  };

  // Nilai tabungan bulanan untuk YearlySavingsCard
  const savingsMonthly = useMemo(() => {
    const found = allocations.find((a) => a.category === 'Tabungan & Investasi');
    return found ? found.amount : Math.round(parsedSalary * 0.2);
  }, [allocations, parsedSalary]);

  // Terapkan ke Anggaran Bulanan
  const handleApplyToBudget = async () => {
    if (allocations.length === 0) return;
    setApplying(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    try {
      const budgetMap: BudgetMap = {};
      allocations.forEach((item) => {
        budgetMap[item.category] = item.amount;
      });

      await saveBudget(budgetMap);

      Alert.alert(
        'Berhasil Diterapkan!',
        'Alokasi anggaran bulanan berhasil disimpan ke halaman Anggaran.',
        [
          {
            text: 'Buka Halaman Anggaran',
            onPress: () => {
              (navigation as any).navigate('MainTabs', { screen: 'Budget' });
            },
          },
          { text: 'Selesai', style: 'cancel' },
        ]
      );
    } catch {
      Alert.alert('Gagal', 'Terjadi kesalahan saat menyimpan anggaran.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Input Gaji */}
        <View style={styles.salaryCard}>
          <Text style={styles.salaryLabel}>Gaji Pokok / Pemasukan Bulanan (Rp)</Text>
          <View style={styles.salaryInputRow}>
            <Text style={styles.currencyPrefix}>Rp</Text>
            <TextInput
              style={styles.salaryInput}
              keyboardType="numeric"
              placeholder="Contoh: 10000000"
              placeholderTextColor={colors.textMuted}
              value={salaryInput}
              onChangeText={setSalaryInput}
            />
          </View>
        </View>

        {/* Mode Selector */}
        <Text style={styles.sectionHeading}>Gaya Alokasi Keuangan</Text>
        <View style={styles.modeRow}>
          {MODES.map((m) => {
            const isSelected = mode === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                style={[styles.modeCard, isSelected && styles.modeCardActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setMode(m.key);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.modeLabel, isSelected && styles.modeLabelActive]}>
                  {m.label}
                </Text>
                <Text style={styles.modeDesc}>{m.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Loading Indicator */}
        {loading && (
          <View style={styles.loadingArea}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>AI merancang alokasi cerdas...</Text>
          </View>
        )}

        {!loading && parsedSalary > 0 && allocations.length > 0 && (
          <>
            {/* 1 Year Savings Growth Hero Card */}
            <YearlySavingsCard monthlySaving={savingsMonthly} />

            {/* AI Insights Card */}
            {insights.length > 0 && (
              <View style={styles.insightsCard}>
                <View style={styles.insightsHeader}>
                  <Ionicons name="sparkles" size={16} color={colors.primary} />
                  <Text style={styles.insightsTitle}>AI FINANCIAL INSIGHTS</Text>
                </View>
                {insights.map((ins, i) => (
                  <View key={i} style={styles.insightItem}>
                    <Text style={styles.insightBullet}>•</Text>
                    <Text style={styles.insightText}>{ins}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Sliders Kategori */}
            <View style={styles.sliderHeaderRow}>
              <Text style={styles.sectionHeading}>Proporsi Kategori (Total 100%)</Text>
              <Text style={styles.sliderHelpText}>Geser untuk sesuaikan</Text>
            </View>

            {allocations.map((item) => (
              <AllocationSliderItem
                key={item.category}
                category={item.category}
                percentage={item.percentage}
                amount={item.amount}
                reason={item.reason}
                salary={parsedSalary}
                onPercentageChange={handlePercentageChange}
              />
            ))}

            {/* Tombol Terapkan */}
            <TouchableOpacity
              style={[styles.applyBtn, applying && styles.btnDisabled]}
              onPress={handleApplyToBudget}
              disabled={applying}
              activeOpacity={0.85}
            >
              {applying ? (
                <ActivityIndicator color="#1C1C1C" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={20} color="#1C1C1C" />
                  <Text style={styles.applyBtnText}>Terapkan ke Anggaran Bulanan</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { padding: 18, paddingBottom: 40 },

  salaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 18,
  },
  salaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  salaryInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
    marginRight: 8,
  },
  salaryInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },

  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
    letterSpacing: 0.3,
  },

  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  modeCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
  },
  modeCardActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(191, 161, 129, 0.1)',
  },
  modeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 4,
  },
  modeLabelActive: {
    color: colors.primary,
  },
  modeDesc: {
    fontSize: 10,
    color: colors.textMuted,
    lineHeight: 13,
  },

  loadingArea: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: colors.textMuted,
  },

  insightsCard: {
    backgroundColor: 'rgba(191, 161, 129, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(191, 161, 129, 0.3)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  insightsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  insightsTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  insightItem: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  insightBullet: {
    color: colors.primary,
    fontSize: 12,
    lineHeight: 16,
  },
  insightText: {
    flex: 1,
    fontSize: 12,
    color: colors.text,
    lineHeight: 16,
  },

  sliderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sliderHelpText: {
    fontSize: 11,
    color: colors.textMuted,
  },

  applyBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  applyBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1C1C1C',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});

export default AiPlannerScreen;
