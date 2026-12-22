import { addDays } from '@/lib/domain';

export type CategoriaInsumo = 'vacuna' | 'medicamento' | 'alimento' | 'sal' | 'fertilizante' | 'semen' | 'otro';

export const CATEGORIAS_INSUMO: {
  value: CategoriaInsumo;
  label: string;
  icon: 'shield-checkmark' | 'medkit' | 'nutrition' | 'cube' | 'leaf' | 'water' | 'ellipsis-horizontal-circle';
  /** Unidad propuesta al crear un insumo de esta categoría. */
  unidad: string;
  /** Categoría de gasto en Finanzas al registrar una compra. */
  categoriaGasto: string;
}[] = [
  { value: 'vacuna', label: 'Vacunas', icon: 'shield-checkmark', unidad: 'dosis', categoriaGasto: 'Medicamentos y vacunas' },
  { value: 'medicamento', label: 'Medicamentos', icon: 'medkit', unidad: 'ml', categoriaGasto: 'Medicamentos y vacunas' },
  { value: 'alimento', label: 'Alimento', icon: 'nutrition', unidad: 'bulto', categoriaGasto: 'Concentrado y alimento' },
  { value: 'sal', label: 'Sal', icon: 'cube', unidad: 'bulto', categoriaGasto: 'Sal mineralizada' },
  { value: 'fertilizante', label: 'Fertilizantes', icon: 'leaf', unidad: 'bulto', categoriaGasto: 'Fertilizantes y semillas' },
  { value: 'semen', label: 'Pajillas', icon: 'water', unidad: 'pajilla', categoriaGasto: 'Inseminación' },
  { value: 'otro', label: 'Otros', icon: 'ellipsis-horizontal-circle', unidad: 'unidad', categoriaGasto: 'Otros gastos' },
];

export function categoriaInsumo(c: string) {
  return CATEGORIAS_INSUMO.find((x) => x.value === c) ?? CATEGORIAS_INSUMO[CATEGORIAS_INSUMO.length - 1];
}

export const UNIDADES = ['dosis', 'ml', 'frasco', 'kg', 'bulto', 'litro', 'pajilla', 'unidad'];

/** Días antes del vencimiento en que se empieza a avisar. */
export const AVISO_VENCIMIENTO_DIAS = 30;

export type TipoMovInsumo = 'entrada' | 'salida' | 'ajuste';

export type MovInsumo = {
  id: string;
  fecha: string;
  tipo: TipoMovInsumo;
  cantidad: number;
  costo: number | null;
  vencimiento: string | null;
  created_at: string;
};

export type Lote = { id: string; fecha: string; vencimiento: string | null; inicial: number; restante: number };

export type ResumenStock = {
  stock: number;
  /** Lotes con existencias, del que vence primero al último (los sin vencimiento al final). */
  lotes: Lote[];
  /** Primer vencimiento con existencias. */
  proximoVencimiento: string | null;
  /** Costo por unidad de la última compra con valor. */
  costoUnitario: number | null;
};

const redondear = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Stock y lotes a partir de los movimientos.
 * Lo que sale se descuenta primero del lote que vence antes (así se gasta primero lo más viejo).
 * Un ajuste positivo cuenta como un lote sin vencimiento.
 */
export function resumirStock(movs: MovInsumo[]): ResumenStock {
  const orden = [...movs].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at));
  const lotes: Lote[] = [];
  let consumido = 0;
  let stock = 0;
  let costoUnitario: number | null = null;

  for (const m of orden) {
    if (m.tipo === 'entrada' || (m.tipo === 'ajuste' && m.cantidad > 0)) {
      lotes.push({ id: m.id, fecha: m.fecha, vencimiento: m.tipo === 'entrada' ? m.vencimiento : null, inicial: m.cantidad, restante: m.cantidad });
      stock += m.cantidad;
      if (m.tipo === 'entrada' && m.costo) costoUnitario = m.costo / m.cantidad;
    } else {
      const c = Math.abs(m.cantidad);
      consumido += c;
      stock -= c;
    }
  }

  lotes.sort(
    (a, b) =>
      (a.vencimiento ?? '9999').localeCompare(b.vencimiento ?? '9999') || a.fecha.localeCompare(b.fecha)
  );
  for (const l of lotes) {
    const usa = Math.min(l.restante, consumido);
    l.restante = redondear(l.restante - usa);
    consumido -= usa;
  }
  const vigentes = lotes.filter((l) => l.restante > 0);

  return {
    stock: redondear(stock),
    lotes: vigentes,
    proximoVencimiento: vigentes.find((l) => l.vencimiento)?.vencimiento ?? null,
    costoUnitario,
  };
}

export type NivelStock = 'agotado' | 'bajo' | 'ok';

export function nivelStock(stock: number, minimo: number | null): NivelStock {
  if (stock <= 0) return 'agotado';
  if (minimo !== null && stock <= minimo) return 'bajo';
  return 'ok';
}

/** El lote vence dentro del aviso (o ya venció). */
export function porVencer(vencimiento: string | null, hoy: string) {
  return vencimiento !== null && vencimiento <= addDays(hoy, AVISO_VENCIMIENTO_DIAS);
}

/** "12 dosis", "2,5 bultos", "1 pajilla". */
export function formatCantidad(n: number, unidad: string) {
  const txt = n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  if (Math.abs(n) === 1 || ['ml', 'kg'].includes(unidad)) return `${txt} ${unidad}`;
  // Plural sencillo en español
  const plural = /[aeiou]$/.test(unidad) ? `${unidad}s` : unidad === 'dosis' ? unidad : `${unidad}es`;
  return `${txt} ${plural}`;
}
