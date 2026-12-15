import { diasHasta } from '@/lib/domain';

export type TipoPesaje = 'nacimiento' | 'destete' | 'control' | 'venta';

export const TIPOS_PESAJE: { value: TipoPesaje; label: string }[] = [
  { value: 'control', label: 'Control' },
  { value: 'nacimiento', label: 'Nacimiento' },
  { value: 'destete', label: 'Destete' },
  { value: 'venta', label: 'Venta' },
];

export function tipoPesajeLabel(t: string) {
  return TIPOS_PESAJE.find((x) => x.value === t)?.label ?? t;
}

export type Pesaje = {
  id: string;
  animal_id: string;
  fecha: string;
  peso_kg: number;
  tipo: TipoPesaje;
  notas: string | null;
  created_at: string;
};

const diasEntre = (a: string, b: string) => diasHasta(b) - diasHasta(a);

/**
 * Ganancia diaria de peso (GDP) en gramos/día entre dos pesajes.
 * null si son del mismo día o la fecha del segundo no es posterior.
 */
export function gdp(anterior: Pick<Pesaje, 'fecha' | 'peso_kg'>, actual: Pick<Pesaje, 'fecha' | 'peso_kg'>) {
  const dias = diasEntre(anterior.fecha, actual.fecha);
  if (dias <= 0) return null;
  return Math.round(((actual.peso_kg - anterior.peso_kg) * 1000) / dias);
}

export type ResumenPeso = {
  ultimo: Pesaje | null;
  anterior: Pesaje | null;
  /** GDP entre los dos últimos pesajes. */
  gdpUltimo: number | null;
  /** GDP desde el primer pesaje registrado. */
  gdpTotal: number | null;
  pesajes: number;
};

/** Resume el historial de pesajes de un animal (en cualquier orden). */
export function resumirPesajes(lista: Pesaje[]): ResumenPeso {
  const ord = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at));
  const ultimo = ord.at(-1) ?? null;
  const anterior = ord.length >= 2 ? ord[ord.length - 2] : null;
  const primero = ord[0] ?? null;
  return {
    ultimo,
    anterior,
    gdpUltimo: anterior && ultimo ? gdp(anterior, ultimo) : null,
    gdpTotal: primero && ultimo && primero !== ultimo ? gdp(primero, ultimo) : null,
    pesajes: ord.length,
  };
}

export function formatKg(n: number) {
  return `${(Math.round(n * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 })} kg`;
}

export function formatGdp(g: number) {
  return `${g > 0 ? '+' : ''}${g.toLocaleString('es-CO')} g/día`;
}
