export type ThemeMode = 'dark' | 'light';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceSoft: string;
  surfaceGlass: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primaryGlow: string;
  secondary: string;
  accent: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  chatMine: string;
  chatOther: string;
  tabBarBg: string;
  overlay: string;
  gradients: {
    brand: readonly [string, string, ...string[]];
    hero: readonly [string, string, ...string[]];
    aurora: readonly [string, string, ...string[]];
    emerald: readonly [string, string, ...string[]];
    sunset: readonly [string, string, ...string[]];
    rose: readonly [string, string, ...string[]];
    cyan: readonly [string, string, ...string[]];
    cardGlow: readonly [string, string, ...string[]];
  };
}

export const darkTheme: ThemePalette = {
  mode: 'dark',
  bg: '#060913',
  bgElevated: '#0B1120',
  surface: '#11192E',
  surfaceSoft: '#162038',
  surfaceGlass: 'rgba(17, 25, 46, 0.78)',
  border: 'rgba(148, 163, 184, 0.14)',
  borderStrong: 'rgba(129, 140, 248, 0.35)',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#8896AB',
  primary: '#6366F1',
  primaryDark: '#4F46E5',
  primaryGlow: 'rgba(99, 102, 241, 0.32)',
  secondary: '#8B5CF6',
  accent: '#06B6D4',
  success: '#10B981',
  successSoft: 'rgba(16, 185, 129, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: '#F43F5E',
  dangerSoft: 'rgba(244, 63, 94, 0.16)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.16)',
  chatMine: '#4F46E5',
  chatOther: '#162038',
  tabBarBg: 'rgba(11, 17, 32, 0.92)',
  overlay: 'rgba(3, 7, 18, 0.82)',
  gradients: {
    brand: ['#6366F1', '#8B5CF6'],
    hero: ['#0F172A', '#1E1B4B', '#0B1120'],
    aurora: ['#4F46E5', '#7C3AED', '#06B6D4'],
    emerald: ['#059669', '#10B981', '#34D399'],
    sunset: ['#EA580C', '#F59E0B'],
    rose: ['#E11D48', '#FB7185'],
    cyan: ['#0891B2', '#06B6D4'],
    cardGlow: ['rgba(99,102,241,0.18)', 'rgba(139,92,246,0.06)'],
  },
};

export const lightTheme: ThemePalette = {
  mode: 'light',
  bg: '#F3F5FB',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceSoft: '#EEF2FF',
  surfaceGlass: 'rgba(255, 255, 255, 0.88)',
  border: 'rgba(15, 23, 42, 0.09)',
  borderStrong: 'rgba(99, 102, 241, 0.35)',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  primary: '#4F46E5',
  primaryDark: '#4338CA',
  primaryGlow: 'rgba(79, 70, 229, 0.2)',
  secondary: '#7C3AED',
  accent: '#0891B2',
  success: '#059669',
  successSoft: 'rgba(16, 185, 129, 0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(245, 158, 11, 0.12)',
  danger: '#E11D48',
  dangerSoft: 'rgba(244, 63, 94, 0.12)',
  info: '#0284C7',
  infoSoft: 'rgba(14, 165, 233, 0.12)',
  chatMine: '#4F46E5',
  chatOther: '#FFFFFF',
  tabBarBg: 'rgba(255, 255, 255, 0.94)',
  overlay: 'rgba(15, 23, 42, 0.56)',
  gradients: {
    brand: ['#4F46E5', '#7C3AED'],
    hero: ['#4338CA', '#6366F1', '#7C3AED'],
    aurora: ['#4F46E5', '#7C3AED', '#06B6D4'],
    emerald: ['#059669', '#10B981'],
    sunset: ['#EA580C', '#F59E0B'],
    rose: ['#E11D48', '#FB7185'],
    cyan: ['#0891B2', '#06B6D4'],
    cardGlow: ['rgba(99,102,241,0.10)', 'rgba(139,92,246,0.03)'],
  },
};

export const AVATAR_GRADIENTS: ReadonlyArray<readonly [string, string]> = [
  ['#4F46E5', '#818CF8'],
  ['#7C3AED', '#C084FC'],
  ['#059669', '#34D399'],
  ['#EA580C', '#FB923C'],
  ['#0891B2', '#22D3EE'],
  ['#E11D48', '#FB7185'],
  ['#2563EB', '#60A5FA'],
];

export const getAvatarGradient = (seed: string | number): readonly [string, string] => {
  if (typeof seed === 'number') {
    return AVATAR_GRADIENTS[Math.abs(seed) % AVATAR_GRADIENTS.length];
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;
