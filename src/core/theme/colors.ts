/**
 * Modern Dark Luxury Fintech Color Palette
 * Editorial, calm, and tactile warm obsidian (Wise/Mercury/Monarch inspired)
 */

export const colors = {
  // Base theme colors - Soft Obsidian
  background: '#141414',
  surface: '#222222',
  surfaceElevated: '#282828',
  border: 'rgba(255, 255, 255, 0.08)',
  borderLight: 'rgba(255, 255, 255, 0.14)',
  hairline: 'rgba(255, 255, 255, 0.08)',

  // Brand accent colors - Faded Gold & Warm Cream
  primary: '#BFA181', // Faded Gold
  primaryDark: '#A68A6A',
  primaryLight: '#E8D8C5',
  secondary: '#D4C5B0', // Warm Cream

  // Typography - High Contrast Editorial
  text: '#F4F4F4',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',

  // Semantic Status - Sage Emerald & Terracotta Coral
  income: '#52B788', // Sage Emerald (pemasukan / surplus / safe budget)
  expense: '#E07A5F', // Terracotta Coral (pengeluaran / defisit / over-budget)
  warning: '#E9C46A', // Muted Amber
  info: '#4EA8DE', // Subtle Blue

  // Overlays & Card
  cardBg: '#222222',
  modalOverlay: 'rgba(0, 0, 0, 0.75)',
} as const;

export type ColorTokens = typeof colors;
export default colors;
