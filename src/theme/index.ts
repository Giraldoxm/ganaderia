import { useColorScheme, type ViewStyle } from 'react-native';

/**
 * Paleta B "Campo moderno".
 * Verde azulado como color principal, ámbar para alertas.
 * Alto contraste pensado para leer bajo el sol.
 */
const light = {
  primary: '#0F766E',
  primaryPressed: '#115E59',
  primaryDeep: '#0B4F4A', // final del degradado del encabezado
  primarySoft: '#CCFBF1',
  onPrimary: '#FFFFFF',
  accent: '#F59E0B',
  accentSoft: '#FEF3C7',
  onAccent: '#451A03',
  background: '#F2F6F5', // gris con un leve tono verde: las tarjetas blancas resaltan
  surface: '#FFFFFF',
  surfaceAlt: '#EEF3F2',
  border: '#E3EAE8',
  text: '#0F172A',
  textMuted: '#5B6B7A',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  success: '#16A34A',
  female: '#DB2777',
  male: '#2563EB',
};

const dark: typeof light = {
  primary: '#2DD4BF',
  primaryPressed: '#14B8A6',
  primaryDeep: '#0F3D3A',
  primarySoft: '#134E4A',
  onPrimary: '#042F2E',
  accent: '#FBBF24',
  accentSoft: '#422006',
  onAccent: '#1C1002',
  background: '#0B1220',
  surface: '#121C30',
  surfaceAlt: '#1E293B',
  border: '#2A3850',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  success: '#4ADE80',
  female: '#F472B6',
  male: '#60A5FA',
};

export type ThemeColors = typeof light;

/**
 * Color de identidad de cada módulo. `color` es apto para texto blanco encima (contraste ≥ 4.5:1)
 * y para íconos sobre `soft`.
 */
export type Modulo = 'animales' | 'leche' | 'sanidad' | 'reproduccion' | 'pesajes' | 'movimientos' | 'finanzas' | 'potreros' | 'insumos';

const modulosLight: Record<Modulo, { color: string; soft: string }> = {
  animales: { color: '#0F766E', soft: '#CCFBF1' },
  leche: { color: '#0369A1', soft: '#E0F2FE' },
  sanidad: { color: '#BE123C', soft: '#FFE4E6' },
  reproduccion: { color: '#A21CAF', soft: '#FAE8FF' },
  pesajes: { color: '#C2410C', soft: '#FFEDD5' },
  movimientos: { color: '#6D28D9', soft: '#EDE9FE' },
  finanzas: { color: '#15803D', soft: '#DCFCE7' },
  potreros: { color: '#4D7C0F', soft: '#ECFCCB' },
  insumos: { color: '#0E7490', soft: '#CFFAFE' },
};

const modulosDark: typeof modulosLight = {
  animales: { color: '#2DD4BF', soft: '#123F3B' },
  leche: { color: '#38BDF8', soft: '#0C2D48' },
  sanidad: { color: '#FB7185', soft: '#4C0519' },
  reproduccion: { color: '#E879F9', soft: '#3B0764' },
  pesajes: { color: '#FB923C', soft: '#431407' },
  movimientos: { color: '#A78BFA', soft: '#2E1065' },
  finanzas: { color: '#4ADE80', soft: '#052E16' },
  potreros: { color: '#A3E635', soft: '#1A2E05' },
  insumos: { color: '#22D3EE', soft: '#083344' },
};

export const Fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Tamaño mínimo de toque: se usa con manos sucias o guantes. */
export const TouchMin = 52;

export function useTheme() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  /** Sombra suave para tarjetas (en modo oscuro se usa el borde en su lugar). */
  const shadow: ViewStyle = isDark
    ? {}
    : {
        shadowColor: '#0F2A27',
        shadowOpacity: 0.07,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
      };
  return { colors: isDark ? dark : light, modulos: isDark ? modulosDark : modulosLight, isDark, shadow };
}
