import { Platform } from 'react-native';

/** WaterMarket — sampled from the logo (royal blue, water cyan, leaf green). */
const shadowInk = '#06215F';

const shadowCard = Platform.select({
  android: {
    shadowColor: shadowInk,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1.5,
  },
  default: {
    shadowColor: shadowInk,
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
});

const shadowRaised = Platform.select({
  android: {
    shadowColor: shadowInk,
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  default: {
    shadowColor: shadowInk,
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
});

export const theme = {
  colors: {
    bg: '#F3F7FB',
    bgSoft: '#FAFCFE',
    bgTint: '#E3F2FC',
    card: '#FFFFFF',
    surfaceMuted: '#F5F8FC',
    inputBg: '#F7FAFD',
    text: '#0B1A33',
    muted: '#5B6B84',
    subtle: '#8A99B0',
    border: '#DFEAF4',
    borderStrong: '#C5E6F6',
    primary: '#0074F0',
    primaryDark: '#0B3A96',
    primarySoft: 'rgba(0,116,240,0.10)',
    navyDeep: '#06215F',
    accent: '#00B7F5',
    accentBright: '#00A8F0',
    accentSoft: 'rgba(0,183,245,0.14)',
    danger: '#E5484D',
    dangerSoft: 'rgba(229,72,77,0.10)',
    warning: '#F59E0B',
    warningInk: '#B45309',
    warningSoft: 'rgba(245,158,11,0.14)',
    success: '#2FB84A',
    successInk: '#1F8A37',
    successSoft: 'rgba(47,184,74,0.12)',
    successBright: '#3CC24A',
    tabBar: '#FFFFFF',
    tabInactiveLabel: 'rgba(11, 26, 51, 0.62)',
    onPrimary: '#FFFFFF',
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 16,
    xl: 20,
    pill: 999,
  },
  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 20,
    xl: 28,
  },
  shadow: {
    card: shadowCard,
    raised: shadowRaised,
    ink: shadowInk,
  },
  font: {
    regular: 'Nunito_400Regular',
    semibold: 'Nunito_600SemiBold',
    /** Softer than 700 — use for emphasis without heavy blocks. */
    bold: 'Nunito_600SemiBold',
    /** Headers and pills: 700 instead of 800 for a smoother look app-wide. */
    extrabold: 'Nunito_700Bold',
  },
  gradient: {
    primary: ['#00B7F5', '#0074F0'] as const,
    hero: ['#0E5BE0', '#0B3A96', '#06215F'] as const,
  },
} as const;
