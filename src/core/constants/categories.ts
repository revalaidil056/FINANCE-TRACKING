import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

export type IoniconsName = keyof typeof Ionicons.glyphMap;

export interface CategoryConfig {
  id: string;
  name: string;
  icon: IoniconsName;
  color: string;
  badgeBg: string;
}

export const INCOME_CATEGORIES: CategoryConfig[] = [
  {
    id: 'gaji',
    name: 'Gaji',
    icon: 'cash-outline',
    color: '#2ECC71',
    badgeBg: 'rgba(46, 204, 113, 0.15)',
  },
  {
    id: 'bonus',
    name: 'Bonus',
    icon: 'trophy-outline',
    color: '#F1C40F',
    badgeBg: 'rgba(241, 196, 15, 0.15)',
  },
  {
    id: 'investasi_masuk',
    name: 'Investasi',
    icon: 'trending-up-outline',
    color: '#3498DB',
    badgeBg: 'rgba(52, 152, 219, 0.15)',
  },
  {
    id: 'hadiah',
    name: 'Hadiah',
    icon: 'gift-outline',
    color: '#9B59B6',
    badgeBg: 'rgba(155, 89, 182, 0.15)',
  },
  {
    id: 'lainnya_masuk',
    name: 'Lainnya',
    icon: 'ellipsis-horizontal-circle-outline',
    color: '#95A5A6',
    badgeBg: 'rgba(149, 165, 166, 0.15)',
  },
];

export const EXPENSE_CATEGORIES: CategoryConfig[] = [
  {
    id: 'makanan_minuman',
    name: 'Makanan & Minuman',
    icon: 'fast-food-outline',
    color: '#E67E22',
    badgeBg: 'rgba(230, 126, 34, 0.15)',
  },
  {
    id: 'tagihan_utilitas',
    name: 'Tagihan & Utilitas',
    icon: 'receipt-outline',
    color: '#E74C3C',
    badgeBg: 'rgba(231, 76, 60, 0.15)',
  },
  {
    id: 'transportasi',
    name: 'Transportasi',
    icon: 'car-outline',
    color: '#3498DB',
    badgeBg: 'rgba(52, 152, 219, 0.15)',
  },
  {
    id: 'belanja',
    name: 'Belanja',
    icon: 'cart-outline',
    color: '#E91E63',
    badgeBg: 'rgba(233, 30, 99, 0.15)',
  },
  {
    id: 'hiburan',
    name: 'Hiburan',
    icon: 'game-controller-outline',
    color: '#9B59B6',
    badgeBg: 'rgba(155, 89, 182, 0.15)',
  },
  {
    id: 'kesehatan',
    name: 'Kesehatan',
    icon: 'medkit-outline',
    color: '#1ABC9C',
    badgeBg: 'rgba(26, 188, 156, 0.15)',
  },
  {
    id: 'tabungan_investasi',
    name: 'Tabungan & Investasi',
    icon: 'wallet-outline',
    color: '#F39C12',
    badgeBg: 'rgba(243, 156, 18, 0.15)',
  },
  {
    id: 'lainnya_keluar',
    name: 'Lainnya',
    icon: 'ellipsis-horizontal-circle-outline',
    color: '#95A5A6',
    badgeBg: 'rgba(149, 165, 166, 0.15)',
  },
];

export const ALL_CATEGORIES = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];

export const getCategoryConfig = (
  name: string,
  type?: 'income' | 'expense' | 'transfer'
): CategoryConfig => {
  if (type === 'income') {
    const found = INCOME_CATEGORIES.find(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    if (found) return found;
  } else if (type === 'expense') {
    const found = EXPENSE_CATEGORIES.find(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    if (found) return found;
  }

  const match = ALL_CATEGORIES.find(
    (c) => c.name.toLowerCase() === name.toLowerCase()
  );

  return (
    match || {
      id: 'default',
      name: name || 'Lainnya',
      icon: 'receipt-outline',
      color: colors.primary,
      badgeBg: 'rgba(191, 161, 129, 0.15)',
    }
  );
};
