export type TipoMovimiento = 'venta' | 'compra' | 'muerte' | 'traslado';

export const TIPOS_MOVIMIENTO: {
  value: TipoMovimiento;
  label: string;
  icon: 'cash' | 'cart' | 'skull' | 'swap-horizontal';
}[] = [
  { value: 'venta', label: 'Venta', icon: 'cash' },
  { value: 'compra', label: 'Compra', icon: 'cart' },
  { value: 'muerte', label: 'Muerte', icon: 'skull' },
  { value: 'traslado', label: 'Traslado', icon: 'swap-horizontal' },
];

export function tipoMovimiento(t: string) {
  return TIPOS_MOVIMIENTO.find((x) => x.value === t) ?? TIPOS_MOVIMIENTO[0];
}

export const CAUSAS_MUERTE = [
  'Enfermedad',
  'Parto',
  'Accidente',
  'Depredador',
  'Rayo',
  'Intoxicación',
  'Desconocida',
];

/** "$ 1.250.000" (pesos colombianos, sin decimales). */
export function formatPesos(n: number) {
  return `$ ${Math.round(n).toLocaleString('es-CO')}`;
}

/** Convierte lo escrito ("1.250.000", "1250000", "$ 1.250.000") en número. Vacío → null, inválido → NaN. */
export function parsePesos(s: string): number | null {
  const t = s.replace(/[$\s.]/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

export type ModoPrecio = 'kilo' | 'cabeza';

/**
 * Precio de cada animal en una venta o compra.
 * - 'kilo': valor por kg × peso del animal (si falta el peso → null)
 * - 'cabeza': el mismo valor para cada animal
 */
export function precioAnimal(modo: ModoPrecio, valor: number | null, pesoKg: number | null) {
  if (valor === null) return null;
  if (modo === 'cabeza') return valor;
  return pesoKg ? Math.round(valor * pesoKg) : null;
}
