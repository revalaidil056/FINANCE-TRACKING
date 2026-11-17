import { format, parseISO, isValid, isToday, isYesterday } from 'date-fns';
import { id as localeID } from 'date-fns/locale';

/**
 * Format angka ke mata uang Rupiah (IDR).
 *
 * @example formatRupiah(1500000) → "Rp1.500.000"
 */
export const formatRupiah = (amount: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

/**
 * Format nominal ke bentuk ringkas bahasa Indonesia.
 *
 * @example formatCompact(1500000) → "1,5 Jt"
 * @example formatCompact(250000)  → "250 Rb"
 * @example formatCompact(75000)   → "75 Rb"
 * @example formatCompact(500)     → "500"
 */
export const formatCompact = (amount: number): string => {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000;
    return `${sign}${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.0', '')} M`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1);
    return `${sign}${formatted.replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    const val = abs / 1_000;
    const formatted = val % 1 === 0 ? val.toFixed(0) : val.toFixed(1);
    return `${sign}${formatted.replace('.', ',')} Rb`;
  }
  return `${sign}${abs}`;
};

/**
 * Format string tanggal ISO ke format lokal Indonesia.
 *
 * @example formatDate('2026-11-04') → "04 November 2026"
 */
export const formatDate = (dateString: string): string => {
  const date = parseISO(dateString);
  if (!isValid(date)) return dateString;
  return format(date, 'dd MMMM yyyy', { locale: localeID });
};

/**
 * Format string tanggal ISO ke format singkat.
 *
 * @example formatDateShort('2026-11-04') → "04 Nov 2026"
 */
export const formatDateShort = (dateString: string): string => {
  const date = parseISO(dateString);
  if (!isValid(date)) return dateString;
  return format(date, 'dd MMM yyyy', { locale: localeID });
};

/**
 * Kelompokkan tanggal ke label section:
 * - "Hari Ini" jika tanggal hari ini
 * - "Kemarin" jika tanggal kemarin
 * - Tanggal lengkap bahasa Indonesia untuk lainnya
 *
 * @example getDateGroupLabel('2026-11-16') → "Hari Ini" (jika hari ini 2026-11-16)
 */
export const getDateGroupLabel = (dateString: string): string => {
  const date = parseISO(dateString);
  if (!isValid(date)) return dateString;

  if (isToday(date)) return 'Hari Ini';
  if (isYesterday(date)) return 'Kemarin';

  return format(date, 'EEEE, dd MMMM yyyy', { locale: localeID });
};
