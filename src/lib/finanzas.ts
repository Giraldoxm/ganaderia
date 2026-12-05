import { toISODate } from '@/lib/domain';

export type TipoFinanza = 'ingreso' | 'gasto';

export const CATEGORIAS_GASTO = [
  'Concentrado y alimento',
  'Sal mineralizada',
  'Medicamentos y vacunas',
  'Mano de obra',
  'Veterinario',
  'Inseminación',
  'Combustible y transporte',
  'Fertilizantes y semillas',
  'Mantenimiento',
  'Servicios públicos',
  'Arriendo',
  'Otros gastos',
];

/** La leche y la venta de animales se calculan solas; aquí van los demás ingresos. */
export const CATEGORIAS_INGRESO = [
  'Queso y derivados',
  'Arriendo de potreros',
  'Venta de pasto o abono',
  'Subsidios y apoyos',
  'Otros ingresos',
];

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export type Mes = { anio: number; mes: number }; // mes: 1–12

export function mesActual(): Mes {
  const d = new Date();
  return { anio: d.getFullYear(), mes: d.getMonth() + 1 };
}

export function moverMes(m: Mes, delta: number): Mes {
  const d = new Date(m.anio, m.mes - 1 + delta, 1);
  return { anio: d.getFullYear(), mes: d.getMonth() + 1 };
}

export function rangoMes(m: Mes): { desde: string; hasta: string } {
  return {
    desde: toISODate(new Date(m.anio, m.mes - 1, 1)),
    hasta: toISODate(new Date(m.anio, m.mes, 0)),
  };
}

export function nombreMes(m: Mes, conAnio = true) {
  const n = MESES[m.mes - 1];
  return conAnio ? `${n} ${m.anio}` : n;
}

export function mesCorto(m: Mes) {
  return MESES[m.mes - 1].slice(0, 3);
}

export function mismoMes(a: Mes, b: Mes) {
  return a.anio === b.anio && a.mes === b.mes;
}

/**
 * Precio vigente en `fecha` según el historial (ordenado o no).
 * Devuelve null si la fecha es anterior al primer precio registrado.
 */
export function precioEn(historial: { desde: string; precio: number }[], fecha: string): number | null {
  let vigente: { desde: string; precio: number } | null = null;
  for (const p of historial) {
    if (p.desde <= fecha && (!vigente || p.desde > vigente.desde)) vigente = p;
  }
  return vigente?.precio ?? null;
}
