/**
 * Modern Dark Luxury Fintech Color Palette
 */

export const colors = {
  // Base theme colors
  background: '#1C1C1C',
  surface: '#262626',
  surfaceElevated: '#303030',
  border: '#333333',
  borderLight: '#444444',

  // Brand accent colors
  primary: '#BFA181', // Warm Gold
  primaryDark: '#A68A6A',
  primaryLight: '#E8D8C5',
  secondary: '#D4C5B0', // Warm Sand

  // Typography
  text: '#F4F4F4',
  textSecondary: '#A0A0A0',
  textMuted: '#6E6E6E',

  // Status & Transaction indicators
  income: '#2ECC71',
  expense: '#E74C3C',
  warning: '#F39C12',
  info: '#3498DB',

  // Overlays
  cardBg: '#262626',
  modalOverlay: 'rgba(0, 0, 0, 0.75)',
} as const;

export type ColorTokens = typeof colors;
export default colors;
