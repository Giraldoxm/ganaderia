import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { FOTO_PRINCIPAL_SQL } from '@/db/fotos';
import type { Categoria, Estado, Origen, Sexo } from '@/lib/domain';

export type Animal = {
  id: string;
  arete: string;
  nombre: string | null;
  sexo: Sexo;
  categoria: Categoria;
  raza: string | null;
  fecha_nacimiento: string | null;
  madre_id: string | null;
  padre: string | null;
  potrero: string | null;
  origen: Origen;
  estado: Estado;
  notas: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** Archivo de la foto principal (solo en consultas que la incluyen). */
  foto?: string | null;
};

export type AnimalInput = Omit<Animal, 'id' | 'created_at' | 'updated_at' | 'deleted_at' | 'foto'>;

/** Animal con datos de la madre (para mostrar en la ficha). */
export type AnimalDetalle = Animal & { madre_arete: string | null; madre_nombre: string | null };

export class AreteDuplicadoError extends Error {
  constructor(arete: string) {
    super(`Ya existe un animal activo con el arete ${arete}`);
  }
}

const now = () => new Date().toISOString();
const clean = (s: string | null) => (s && s.trim() ? s.trim() : null);

function normalize(input: AnimalInput): AnimalInput {
  return {
    ...input,
    arete: input.arete.trim(),
    nombre: clean(input.nombre),
    raza: clean(input.raza),
    padre: clean(input.padre),
    potrero: clean(input.potrero),
    notas: clean(input.notas),
  };
}

async function assertAreteLibre(db: SQLiteDatabase, arete: string, exceptId?: string) {
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo' AND arete = ? AND id IS NOT ?`,
    arete,
    exceptId ?? null
  );
  if (row) throw new AreteDuplicadoError(arete);
}

export async function crearAnimal(db: SQLiteDatabase, input: AnimalInput): Promise<string> {
  const data = normalize(input);
  if (data.estado === 'activo') await assertAreteLibre(db, data.arete);
  const id = randomUUID();
  const ts = now();
  await db.runAsync(
    `INSERT INTO animales
      (id, arete, nombre, sexo, categoria, raza, fecha_nacimiento, madre_id, padre, potrero,
       origen, estado, notas, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    data.arete,
    data.nombre,
    data.sexo,
    data.categoria,
    data.raza,
    data.fecha_nacimiento,
    data.madre_id,
    data.padre,
    data.potrero,
    data.origen,
    data.estado,
    data.notas,
    ts,
    ts
  );
  return id;
}

export async function actualizarAnimal(db: SQLiteDatabase, id: string, input: AnimalInput) {
  const data = normalize(input);
  if (data.estado === 'activo') await assertAreteLibre(db, data.arete, id);
  await db.runAsync(
    `UPDATE animales SET
      arete = ?, nombre = ?, sexo = ?, categoria = ?, raza = ?, fecha_nacimiento = ?,
      madre_id = ?, padre = ?, potrero = ?, origen = ?, estado = ?, notas = ?, updated_at = ?
     WHERE id = ?`,
    data.arete,
    data.nombre,
    data.sexo,
    data.categoria,
    data.raza,
    data.fecha_nacimiento,
    data.madre_id,
    data.padre,
    data.potrero,
    data.origen,
    data.estado,
    data.notas,
    now(),
    id
  );
}

/** Borrado lógico (necesario para sincronizar en el futuro). */
export async function eliminarAnimal(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.runAsync('UPDATE animales SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

export async function obtenerAnimal(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<AnimalDetalle>(
    `SELECT a.*, m.arete AS madre_arete, m.nombre AS madre_nombre, ${FOTO_PRINCIPAL_SQL} AS foto
     FROM animales a
     LEFT JOIN animales m ON m.id = a.madre_id
     WHERE a.id = ? AND a.deleted_at IS NULL`,
    id
  );
}

export type FiltroAnimales = {
  busqueda?: string;
  categoria?: Categoria | null;
  sexo?: Sexo | null;
  estado?: Estado | 'todos';
};

export async function listarAnimales(db: SQLiteDatabase, filtro: FiltroAnimales = {}) {
  const where: string[] = ['deleted_at IS NULL'];
  const params: (string | null)[] = [];

  const estado = filtro.estado ?? 'activo';
  if (estado !== 'todos') {
    where.push('estado = ?');
    params.push(estado);
  }
  if (filtro.categoria) {
    where.push('categoria = ?');
    params.push(filtro.categoria);
  }
  if (filtro.sexo) {
    where.push('sexo = ?');
    params.push(filtro.sexo);
  }
  const q = filtro.busqueda?.trim();
  if (q) {
    where.push('(arete LIKE ? OR nombre LIKE ? OR potrero LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  // Orden: aretes numéricos de menor a mayor, luego alfanuméricos.
  return db.getAllAsync<Animal>(
    `SELECT a.*, ${FOTO_PRINCIPAL_SQL} AS foto FROM animales a WHERE ${where.join(' AND ')}
     ORDER BY CAST(arete AS INTEGER) = 0, CAST(arete AS INTEGER), arete`,
    params
  );
}

export async function listarHijos(db: SQLiteDatabase, madreId: string) {
  return db.getAllAsync<Animal>(
    `SELECT a.*, ${FOTO_PRINCIPAL_SQL} AS foto FROM animales a WHERE madre_id = ? AND deleted_at IS NULL
     ORDER BY fecha_nacimiento DESC`,
    madreId
  );
}

export type ResumenHato = {
  total: number;
  hembras: number;
  machos: number;
  porCategoria: Record<string, number>;
};

export async function resumenHato(db: SQLiteDatabase): Promise<ResumenHato> {
  const rows = await db.getAllAsync<{ categoria: string; sexo: Sexo; n: number }>(
    `SELECT categoria, sexo, COUNT(*) AS n FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo'
     GROUP BY categoria, sexo`
  );
  const res: ResumenHato = { total: 0, hembras: 0, machos: 0, porCategoria: {} };
  for (const r of rows) {
    res.total += r.n;
    if (r.sexo === 'H') res.hembras += r.n;
    else res.machos += r.n;
    res.porCategoria[r.categoria] = (res.porCategoria[r.categoria] ?? 0) + r.n;
  }
  return res;
}

export async function ultimosAnimales(db: SQLiteDatabase, limite = 5) {
  return db.getAllAsync<Animal>(
    `SELECT a.*, ${FOTO_PRINCIPAL_SQL} AS foto FROM animales a WHERE deleted_at IS NULL
     ORDER BY created_at DESC LIMIT ?`,
    limite
  );
}
