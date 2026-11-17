import { GAS_WEB_APP_URL, API_TIMEOUT } from '../../../core/constants/api';
import type { AiPlanRequest, AiPlanResponse, CategoryAllocation } from '../types';
import type { ApiResponse } from '../../transactions/types';

/**
 * Smart Fallback Calculator lokal berbasis aturan 50/30/20 yang beradaptasi
 * dengan riwayat rata-rata pengeluaran pengguna jika Gemini API tidak tersedia / offline.
 */
export const smartFallbackCalculator = (req: AiPlanRequest): AiPlanResponse => {
  const { salary, mode, spendingSummary } = req;

  // Base profile per mode (Total = 100%)
  const baseProfiles: Record<string, Record<string, number>> = {
    hemat: {
      'Tabungan & Investasi': 35,
      'Makanan & Minuman': 20,
      'Tagihan & Utilitas': 18,
      'Transportasi': 10,
      'Hiburan': 7,
      'Lainnya': 10,
    },
    seimbang: {
      'Tabungan & Investasi': 20,
      'Makanan & Minuman': 25,
      'Tagihan & Utilitas': 20,
      'Transportasi': 15,
      'Hiburan': 10,
      'Lainnya': 10,
    },
    fleksibel: {
      'Tabungan & Investasi': 12,
      'Makanan & Minuman': 28,
      'Tagihan & Utilitas': 20,
      'Transportasi': 15,
      'Hiburan': 15,
      'Lainnya': 10,
    },
  };

  const selectedBase = { ...(baseProfiles[mode] || baseProfiles.seimbang) };

  // Hitung penyesuaian dari pengeluaran aktual sebelumnya
  const totalPrevSpending = Object.values(spendingSummary).reduce((s, v) => s + v, 0);

  if (totalPrevSpending > 0) {
    // Jika pos makanan sebelumnya dominan (>35%), beri ruang lebih sedikit sambil hemat di hiburan
    const foodRatio = (spendingSummary['Makanan & Minuman'] || 0) / totalPrevSpending;
    if (foodRatio > 0.35 && selectedBase['Hiburan'] > 6) {
      selectedBase['Makanan & Minuman'] = Math.min(selectedBase['Makanan & Minuman'] + 3, 35);
      selectedBase['Hiburan'] -= 3;
    }
  }

  // Normalisasi agar persis 100%
  const currentTotal = Object.values(selectedBase).reduce((s, v) => s + v, 0);
  const normalizedPercentages: Record<string, number> = {};
  let accumulated = 0;
  const categories = Object.keys(selectedBase);

  categories.forEach((cat, index) => {
    if (index === categories.length - 1) {
      normalizedPercentages[cat] = 100 - accumulated;
    } else {
      const pct = Math.round((selectedBase[cat] / currentTotal) * 100);
      normalizedPercentages[cat] = pct;
      accumulated += pct;
    }
  });

  const reasons: Record<string, string> = {
    'Tabungan & Investasi':
      mode === 'hemat'
        ? 'Alokasi agresif untuk mempercepat kebebasan finansial dan dana darurat 6 bulan.'
        : 'Disiplin investasi rutin bulanan untuk mengamankan tujuan masa depan.',
    'Makanan & Minuman':
      'Batas konsumsi makan sehat harian dan bahan makanan dapur keluarga.',
    'Tagihan & Utilitas':
      'Kebutuhan pokok tak terelakkan: listrik, air, internet, dan iuran wajib.',
    'Transportasi':
      'Bahan bakar, transportasi umum, atau servis kendaraan rutin.',
    'Hiburan':
      mode === 'hemat'
        ? 'Hiburan minimalis terencana untuk menjaga efisiensi anggaran.'
        : 'Anggaran refreshing dan reward diri yang tetap dalam kendali finansial.',
    'Lainnya':
      'Penyangga (buffer) untuk keperluan tak terduga agar pos lain tidak terganggu.',
  };

  const allocations: CategoryAllocation[] = categories.map((cat) => {
    const pct = normalizedPercentages[cat] || 0;
    const amount = Math.round((pct / 100) * salary);
    return {
      category: cat,
      percentage: pct,
      amount,
      reason: reasons[cat] || `Alokasi proporsional ${pct}% untuk pos ${cat}.`,
    };
  });

  const insights: string[] = [
    `Rekomendasi ${mode.toUpperCase()}: Anda mengalokasikan ${normalizedPercentages['Tabungan & Investasi']}% (Rp ${Math.round((normalizedPercentages['Tabungan & Investasi'] / 100) * salary).toLocaleString('id-ID')}) untuk masa depan.`,
    'Terapkan aturan belanja 24 jam untuk barang non-esensial sebelum memutuskan checkout.',
    'Otomatiskan transfer ke rekening tabungan terpisah begitu gaji masuk agar tidak terpakai.',
  ];

  return {
    allocations,
    insights,
  };
};

/**
 * Meminta rencana anggaran AI dari Google Apps Script (Gemini 2.5 Flash).
 * Otomatis beralih ke Smart Fallback Calculator jika API gagal atau offline.
 */
export const requestAiBudgetPlan = async (
  req: AiPlanRequest
): Promise<AiPlanResponse> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT + 5000);

  try {
    const response = await fetch(GAS_WEB_APP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
      },
      body: JSON.stringify({
        action: 'ai_budget_plan',
        ...req,
      }),
      signal: controller.signal,
      redirect: 'follow',
    });

    const text = await response.text();
    let result: ApiResponse<AiPlanResponse>;

    try {
      result = JSON.parse(text);
    } catch {
      console.warn('[AI Plan] Respons bukan JSON, menggunakan fallback lokal.');
      return smartFallbackCalculator(req);
    }

    if (result.status === 'success' && result.data && Array.isArray(result.data.allocations)) {
      return result.data;
    }

    console.warn('[AI Plan] Gagal dari server, beralih ke fallback:', result.message);
    return smartFallbackCalculator(req);
  } catch (error) {
    console.warn('[AI Plan] Network/timeout error, menggunakan kalkulator lokal:', error);
    return smartFallbackCalculator(req);
  } finally {
    clearTimeout(timeoutId);
  }
};
