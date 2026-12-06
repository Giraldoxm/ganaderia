import { addDays, parseISODate, type Categoria } from '@/lib/domain';

/* ---------- Labores ---------- */

export type TipoLabor = 'fertilizacion' | 'fumigacion' | 'limpieza' | 'siembra' | 'cercas' | 'otro';

export const TIPOS_LABOR: {
  value: TipoLabor;
  label: string;
  icon: 'leaf' | 'water' | 'cut' | 'flower' | 'git-network' | 'ellipsis-horizontal-circle';
  /** Categoría de gasto en Finanzas cuando la labor tiene costo. */
  categoriaGasto: string;
}[] = [
  { value: 'fertilizacion', label: 'Fertilización', icon: 'leaf', categoriaGasto: 'Fertilizantes y semillas' },
  { value: 'fumigacion', label: 'Fumigación', icon: 'water', categoriaGasto: 'Mantenimiento' },
  { value: 'limpieza', label: 'Guadaña / limpieza', icon: 'cut', categoriaGasto: 'Mano de obra' },
  { value: 'siembra', label: 'Siembra / resiembra', icon: 'flower', categoriaGasto: 'Fertilizantes y semillas' },
  { value: 'cercas', label: 'Cercas', icon: 'git-network', categoriaGasto: 'Mantenimiento' },
  { value: 'otro', label: 'Otra labor', icon: 'ellipsis-horizontal-circle', categoriaGasto: 'Mantenimiento' },
];

export function tipoLabor(t: string) {
  return TIPOS_LABOR.find((x) => x.value === t) ?? TIPOS_LABOR[TIPOS_LABOR.length - 1];
}

export const FORRAJES_SUGERIDOS = ['Kikuyo', 'Brachiaria', 'Estrella', 'Guinea', 'Angleton', 'Pangola', 'Ryegrass', 'Natural'];

/* ---------- Rotación ---------- */

/** Valores sugeridos al crear un potrero (pastoreo rotacional en trópico). */
export const DESCANSO_SUGERIDO = 35;
export const OCUPACION_SUGERIDA = 5;

export type EstadoPotrero =
  /** Con animales. `dias` = días de ocupación (null si no se sabe cuándo entraron). */
  | { estado: 'ocupado'; dias: number | null; excedido: boolean; sacarEl: string | null }
  /** Sin animales y aún sin cumplir el descanso. */
  | { estado: 'descanso'; dias: number; faltan: number | null; listoEl: string | null }
  /** Sin animales y con el descanso cumplido. */
  | { estado: 'listo'; dias: number; listoEl: string }
  /** Sin animales y sin registro de cuándo salieron. */
  | { estado: 'libre' };

export const ESTADO_POTRERO_LABEL: Record<EstadoPotrero['estado'], string> = {
  ocupado: 'Ocupado',
  descanso: 'En descanso',
  listo: 'Listo',
  libre: 'Libre',
};

const diasEntre = (desde: string, hasta: string) =>
  Math.round((parseISODate(hasta).getTime() - parseISODate(desde).getTime()) / 86_400_000);

export function calcularEstadoPotrero(
  p: {
    animales: number;
    /** Desde cuándo está ocupado (ver `listarPotreros`). */
    entrada: string | null;
    /** Última vez que salieron animales. */
    salida: string | null;
    dias_descanso: number | null;
    dias_ocupacion: number | null;
  },
  hoy: string
): EstadoPotrero {
  if (p.animales > 0) {
    const dias = p.entrada ? Math.max(0, diasEntre(p.entrada, hoy)) : null;
    const meta = p.dias_ocupacion;
    return {
      estado: 'ocupado',
      dias,
      excedido: dias !== null && meta !== null && dias > meta,
      sacarEl: p.entrada && meta ? addDays(p.entrada, meta) : null,
    };
  }
  if (!p.salida) return { estado: 'libre' };
  const dias = Math.max(0, diasEntre(p.salida, hoy));
  const meta = p.dias_descanso;
  if (meta !== null && dias >= meta) return { estado: 'listo', dias, listoEl: addDays(p.salida, meta) };
  return {
    estado: 'descanso',
    dias,
    faltan: meta !== null ? meta - dias : null,
    listoEl: meta !== null ? addDays(p.salida, meta) : null,
  };
}

/* ---------- Carga animal ---------- */

/** Una UGG (unidad gran ganado) = 450 kg de peso vivo. */
export const KG_UGG = 450;

/** Peso supuesto cuando el animal no tiene pesajes. */
export const PESO_REFERENCIA: Record<Categoria, number> = {
  vaca: 450,
  toro: 600,
  novilla: 320,
  novillo: 350,
  ternera: 150,
  ternero: 150,
};

export function ugg(animales: { categoria: Categoria; peso_kg: number | null }[]) {
  return animales.reduce((s, a) => s + (a.peso_kg ?? PESO_REFERENCIA[a.categoria] ?? KG_UGG), 0) / KG_UGG;
}

export function formatHa(n: number) {
  return `${n.toLocaleString('es-CO', { maximumFractionDigits: 2 })} ha`;
}

export function formatUgg(n: number) {
  return n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
}

/** Texto corto del estado: "Ocupado · 3 días", "Descansando · faltan 12 días", "Listo hace 4 días". */
export function textoEstado(e: EstadoPotrero) {
  const d = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  switch (e.estado) {
    case 'ocupado':
      return e.dias === null ? 'Ocupado' : `Ocupado · ${d(e.dias)}`;
    case 'descanso':
      return e.faltan !== null ? `Descansando ${d(e.dias)} · faltan ${d(e.faltan)}` : `Descansando ${d(e.dias)}`;
    case 'listo':
      return `Listo · descansó ${d(e.dias)}`;
    case 'libre':
      return 'Libre';
  }
}
