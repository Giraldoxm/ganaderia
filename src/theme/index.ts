import { createContext, useContext } from 'react';
import type { ViewStyle } from 'react-native';

/**
 * Paleta B "Campo moderno", pensada para personas mayores y para leer bajo el sol.
 *
 * El color tiene UN significado en toda la app (siempre acompañado de ícono y palabras):
 *  - verde azulado (primary): la app — botones y elementos para tocar
 *  - verde (success): todo bien / listo
 *  - ámbar (accent): atención, hay algo por hacer
 *  - rojo (danger): urgente o error
 * Todo texto cumple contraste ≥ 4.5:1 sobre su fondo.
 */
const light = {
  primary: '#0F766E',
  primaryPressed: '#115E59',
  primaryDeep: '#0B4F4A', // final del degradado del encabezado
  primarySoft: '#CCFBF1',
  onPrimarySoft: '#115E59', // texto sobre primarySoft
  onPrimary: '#FFFFFF',
  accent: '#F59E0B',
  accentSoft: '#FEF3C7',
  onAccent: '#451A03', // texto sobre accent
  onAccentSoft: '#451A03', // texto sobre accentSoft
  background: '#D5F2E6', // verde menta: las tarjetas blancas resaltan
  surface: '#FFFFFF',
  surfaceAlt: '#E9F6F1',
  border: '#C3E3D7',
  text: '#0F172A',
  textMuted: '#4F5F6D',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  success: '#137336',
  successSoft: '#DCFCE7',
  female: '#DB2777',
  male: '#2563EB',
};

const dark: typeof light = {
  primary: '#2DD4BF',
  primaryPressed: '#14B8A6',
  primaryDeep: '#0F3D3A',
  primarySoft: '#134E4A',
  onPrimarySoft: '#5EEAD4',
  onPrimary: '#042F2E',
  accent: '#FBBF24',
  accentSoft: '#422006',
  onAccent: '#1C1002',
  onAccentSoft: '#FCD34D',
  background: '#0B1220',
  surface: '#121C30',
  surfaceAlt: '#1E293B',
  border: '#2A3850',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  success: '#4ADE80',
  successSoft: '#052E16',
  female: '#F472B6',
  male: '#60A5FA',
};

export type ThemeColors = typeof light;

/**
 * Módulos de la app. Antes cada uno tenía su color; para no obligar a memorizar colores, ahora
 * todos usan el color de la app y se distinguen por ícono y nombre. Se conserva el mapa para
 * no tocar cada pantalla.
 */
export type Modulo =
  | 'animales'
  | 'leche'
  | 'sanidad'
  | 'reproduccion'
  | 'pesajes'
  | 'movimientos'
  | 'finanzas'
  | 'potreros'
  | 'insumos';

const MODULOS: Modulo[] = ['animales', 'leche', 'sanidad', 'reproduccion', 'pesajes', 'movimientos', 'finanzas', 'potreros', 'insumos'];
const mapaModulos = (c: ThemeColors) =>
  Object.fromEntries(MODULOS.map((m) => [m, { color: c.primary, soft: c.primarySoft }])) as Record<
    Modulo,
    { color: string; soft: string }
  >;
const modulosLight = mapaModulos(light);
const modulosDark = mapaModulos(dark);

export const Fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

/* ---------- Tamaño de letra ---------- */

/** Escala de letra: 1 = normal, ESCALA_GRANDE = "Letra grande" (Más → Ajustes). */
export const ESCALA_GRANDE = 1.2;
export const EscalaContext = createContext(1);
export const useEscala = () => useContext(EscalaContext);

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Tamaño mínimo de toque: se usa con manos sucias o guantes. */
export const TouchMin = 52;

/**
 * La app usa siempre el diseño claro con fondo verde menta, sin importar el modo
 * claro/oscuro del celular, para que se vea igual en todos los equipos.
 */
const MODO_OSCURO: boolean = false;

export function useTheme() {
  const isDark = MODO_OSCURO;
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
