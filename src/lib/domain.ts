export type Sexo = 'H' | 'M';
export type Origen = 'nacido' | 'comprado';
export type Estado = 'activo' | 'vendido' | 'muerto';

export type Categoria = 'vaca' | 'novilla' | 'ternera' | 'ternero' | 'novillo' | 'toro';

export const CATEGORIAS: { value: Categoria; label: string; plural: string; sexo: Sexo }[] = [
  { value: 'vaca', label: 'Vaca', plural: 'Vacas', sexo: 'H' },
  { value: 'novilla', label: 'Novilla', plural: 'Novillas', sexo: 'H' },
  { value: 'ternera', label: 'Ternera', plural: 'Terneras', sexo: 'H' },
  { value: 'ternero', label: 'Ternero', plural: 'Terneros', sexo: 'M' },
  { value: 'novillo', label: 'Novillo', plural: 'Novillos', sexo: 'M' },
  { value: 'toro', label: 'Toro', plural: 'Toros', sexo: 'M' },
];

export function categoriaLabel(c: string) {
  return CATEGORIAS.find((x) => x.value === c)?.label ?? c;
}

export const RAZAS_SUGERIDAS = [
  'Gyr',
  'Girolando',
  'Holstein',
  'Pardo Suizo',
  'Normando',
  'Simmental',
  'Brahman',
  'Jersey',
  'Mestizo',
];

export const ESTADOS: { value: Estado; label: string }[] = [
  { value: 'activo', label: 'Activo' },
  { value: 'vendido', label: 'Vendido' },
  { value: 'muerto', label: 'Muerto' },
];

/** Fecha de hoy en formato YYYY-MM-DD (hora local). */
export function today(): string {
  return toISODate(new Date());
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatDate(s?: string | null): string {
  if (!s) return '—';
  const d = parseISODate(s);
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** Edad legible: "15 días", "8 meses", "3 años 2 meses". */
export function formatAge(fechaNacimiento?: string | null): string | null {
  if (!fechaNacimiento) return null;
  const birth = parseISODate(fechaNacimiento);
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (now.getDate() < birth.getDate()) months--;
  if (months < 0) return null;
  if (months < 1) {
    const days = Math.floor((now.getTime() - birth.getTime()) / 86_400_000);
    return `${days} ${days === 1 ? 'día' : 'días'}`;
  }
  if (months < 24) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${years} años ${rest} ${rest === 1 ? 'mes' : 'meses'}` : `${years} años`;
}

export function addDays(fecha: string, dias: number): string {
  const d = parseISODate(fecha);
  d.setDate(d.getDate() + dias);
  return toISODate(d);
}

/** Días desde hoy hasta `fecha` (negativo si ya pasó). */
export function diasHasta(fecha: string): number {
  const hoy = parseISODate(today());
  return Math.round((parseISODate(fecha).getTime() - hoy.getTime()) / 86_400_000);
}

/** "hoy", "mañana", "en 5 días", "hace 3 días". */
export function formatRelativo(fecha: string): string {
  const n = diasHasta(fecha);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n > 0 ? `en ${n} días` : `hace ${-n} días`;
}

export function formatShortDate(s: string): string {
  const d = parseISODate(s);
  return `${d.getDate()} ${MESES[d.getMonth()]}`;
}

/* ---------- Leche ---------- */

export type Turno = 'manana' | 'tarde' | 'unico';

export const TURNOS: { value: Turno; label: string }[] = [
  { value: 'unico', label: 'Único' },
  { value: 'manana', label: 'Mañana' },
  { value: 'tarde', label: 'Tarde' },
];

export function formatLitros(n: number): string {
  const r = Math.round(n * 10) / 10;
  return `${r.toLocaleString('es-CO', { maximumFractionDigits: 1 })} L`;
}

/** Convierte lo que escribe el usuario ("12,5") en número. Vacío → null. */
export function parseNumero(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

/* ---------- Sanidad ---------- */

export type TipoSanidad = 'vacuna' | 'purga' | 'vitamina' | 'tratamiento' | 'otro';

export const TIPOS_SANIDAD: {
  value: TipoSanidad;
  label: string;
  icon: 'shield-checkmark' | 'bug' | 'flask' | 'medkit' | 'ellipsis-horizontal-circle';
  sugeridos: string[];
}[] = [
  {
    value: 'vacuna',
    label: 'Vacuna',
    icon: 'shield-checkmark',
    sugeridos: ['Aftosa', 'Brucelosis', 'Carbón bacteriano', 'Rabia', 'Triple (clostridiales)', 'IBR-DVB'],
  },
  {
    value: 'purga',
    label: 'Purga',
    icon: 'bug',
    sugeridos: ['Ivermectina', 'Albendazol', 'Levamisol', 'Doramectina', 'Baño garrapaticida'],
  },
  {
    value: 'vitamina',
    label: 'Vitamina',
    icon: 'flask',
    sugeridos: ['ADE', 'Complejo B', 'Selenio + Vit E', 'Hierro', 'Calcio'],
  },
  {
    value: 'tratamiento',
    label: 'Tratamiento',
    icon: 'medkit',
    sugeridos: ['Oxitetraciclina', 'Penicilina', 'Antiinflamatorio', 'Mastitis (intramamario)'],
  },
  { value: 'otro', label: 'Otro', icon: 'ellipsis-horizontal-circle', sugeridos: [] },
];

export function tipoSanidad(t: string) {
  return TIPOS_SANIDAD.find((x) => x.value === t) ?? TIPOS_SANIDAD[TIPOS_SANIDAD.length - 1];
}

/**
 * Datos que le faltan a un animal y que vale la pena completar (en orden de importancia).
 * Madre y padre solo cuentan si nació en la finca (de uno comprado casi nunca se saben).
 */
export function datosFaltantes(a: {
  raza: string | null;
  fecha_nacimiento: string | null;
  origen: string;
  madre_id: string | null;
  padre: string | null;
  foto?: string | null;
}): string[] {
  const faltan: string[] = [];
  if (!a.foto) faltan.push('foto');
  if (!a.raza?.trim()) faltan.push('raza');
  if (!a.fecha_nacimiento) faltan.push('fecha de nacimiento');
  if (a.origen === 'nacido') {
    if (!a.madre_id) faltan.push('madre');
    if (!a.padre?.trim()) faltan.push('padre');
  }
  return faltan;
}
