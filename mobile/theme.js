import { createContext, useContext } from 'react';

export const colors = {
  blue950: '#172554',
  blue800: '#1e40af',
  blue700: '#2563eb',
  blue600: '#3b82f6',
  blueCard: '#2563eb',
  blue100: '#dbeafe',
  blue50: '#eff6ff',
  emerald700: '#10b981',
  emerald100: '#d1fae5',
  green950: '#172554',
  green800: '#1e40af',
  green700: '#2563eb',
  green100: '#dbeafe',
  green50: '#eff6ff',
  ink: '#172033',
  muted: '#526179',
  placeholder: '#526179',
  inputBorder: '#8290a5',
  line: '#e7ecf3',
  canvas: '#f7f9fc',
  white: '#ffffff',
  red: '#e66b67',
  redSoft: '#fff0ef',
  amber: '#edaa45'
};

export const darkColors = {
  ...colors,
  blue950: '#e2e8f0',
  blue800: '#93c5fd',
  blue700: '#60a5fa',
  blue600: '#3b82f6',
  blueCard: '#1e3a8a',
  blue100: '#1e3a8a',
  blue50: '#172554',
  emerald700: '#34d399',
  emerald100: '#064e3b',
  green950: '#f1f5f9',
  green800: '#34d399',
  green700: '#10b981',
  green100: '#064e3b',
  green50: '#13242a',
  ink: '#f1f5f9',
  muted: '#cbd5e1',
  placeholder: '#b8c4d4',
  inputBorder: '#475569',
  line: '#334155',
  canvas: '#0b1120',
  white: '#131c2e',
  red: '#fb7185',
  redSoft: '#4c0519',
  amber: '#fbbf24'
};

export const ThemeContext = createContext({
  colors,
  isDark: false,
  themePreference: 'system',
  onThemePreferenceChange: async () => ({ exito: true })
});

export const useTheme = () => useContext(ThemeContext);
