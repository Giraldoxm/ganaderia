import type { EstadoRepro } from '@/lib/reproduccion';

/* ---------- Metas ---------- */

export type Metas = {
  /** Litros por vaca en ordeño al día. */
  litrosVaca: number;
  /** Intervalo entre partos (días). */
  iep: number;
  /** Días abiertos (parto → nueva preñez). */
  diasAbiertos: number;
  /** Ganancia diaria de peso (g/día). */
  gdp: number;
};

export const METAS_DEFECTO: Metas = { litrosVaca: 8, iep: 400, diasAbiertos: 120, gdp: 600 };

export type Semaforo = 'verde' | 'amarillo' | 'rojo' | 'sin_datos';

/**
 * Verde si cumple la meta; amarillo si está a menos de `tolerancia` (10%) de cumplirla; rojo si no.
 * `mayorEsMejor`: true para litros o ganancia; false para intervalo entre partos o días abiertos.
 */
export function semaforo(valor: number | null, meta: number, mayorEsMejor: boolean, tolerancia = 0.1): Semaforo {
  if (valor === null || !Number.isFinite(valor)) return 'sin_datos';
  if (mayorEsMejor) {
    if (valor >= meta) return 'verde';
    return valor >= meta * (1 - tolerancia) ? 'amarillo' : 'rojo';
  }
  if (valor <= meta) return 'verde';
  return valor <= meta * (1 + tolerancia) ? 'amarillo' : 'rojo';
}

/* ---------- Descarte y mejores vacas ---------- */

export const REGLAS_DESCARTE = {
  /** Produce menos de esta fracción del promedio del hato. */
  produccionBaja: 0.5,
  /** Días mínimos con registro de leche para juzgar la producción. */
  diasMinimosLeche: 5,
  /** Vacía (sin servicio confirmado) por más de estos días después del parto. */
  diasVaciaPosparto: 150,
  serviciosSinPrenez: 3,
  abortos: 2,
  tratamientosAnio: 3,
  edadAnios: 12,
};

export type DatosVaca = {
  id: string;
  arete: string;
  nombre: string | null;
  /** Litros promedio por día ordeñado (últimos 30 días). */
  promedioLitros: number | null;
  diasConLeche: number;
  estado: EstadoRepro;
  /** Servicios desde el último parto sin quedar preñada. */
  serviciosSinPrenez: number;
  abortos: number;
  /** Tratamientos sanitarios en los últimos 12 meses. */
  tratamientosAnio: number;
  edadAnios: number | null;
};

/** Motivos por los que una vaca podría salir del hato. Vacío = no es candidata. */
export function motivosDescarte(v: DatosVaca, promedioHato: number | null): string[] {
  const r = REGLAS_DESCARTE;
  const out: string[] = [];
  if (
    promedioHato &&
    v.promedioLitros !== null &&
    v.diasConLeche >= r.diasMinimosLeche &&
    v.estado.enOrdeno !== false &&
    v.promedioLitros < promedioHato * r.produccionBaja
  ) {
    out.push(`Produce ${v.promedioLitros.toFixed(1)} L/día, menos de la mitad del promedio del hato (${promedioHato.toFixed(1)} L)`);
  }
  if (v.estado.estado === 'vacia' && v.estado.diasPosparto !== null && v.estado.diasPosparto > r.diasVaciaPosparto) {
    out.push(`${v.estado.diasPosparto} días vacía después del parto`);
  }
  if (v.serviciosSinPrenez >= r.serviciosSinPrenez) {
    out.push(`${v.serviciosSinPrenez} servicios sin quedar preñada`);
  }
  if (v.abortos >= r.abortos) out.push(`${v.abortos} abortos`);
  if (v.tratamientosAnio >= r.tratamientosAnio) out.push(`${v.tratamientosAnio} tratamientos en el último año`);
  if (v.edadAnios !== null && v.edadAnios >= r.edadAnios) out.push(`${v.edadAnios} años de edad`);
  return out;
}

/** Las de mayor producción que no tienen motivos de descarte. */
export function mejoresVacas(vacas: DatosVaca[], promedioHato: number | null, n = 5) {
  return vacas
    .filter((v) => v.promedioLitros !== null && v.diasConLeche >= REGLAS_DESCARTE.diasMinimosLeche)
    .filter((v) => motivosDescarte(v, promedioHato).length === 0)
    .sort((a, b) => (b.promedioLitros ?? 0) - (a.promedioLitros ?? 0))
    .slice(0, n);
}

/** Variación porcentual (null si no hay base). */
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return null;
  return Math.round(((actual - anterior) / anterior) * 100);
}
