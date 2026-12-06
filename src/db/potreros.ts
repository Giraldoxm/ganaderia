import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Animal } from '@/db/animales';
import { actualizarTransaccion, crearTransaccion, eliminarTransaccion, obtenerTransaccion } from '@/db/finanzas';
import { FOTO_PRINCIPAL_SQL } from '@/db/fotos';
import { today, type Categoria } from '@/lib/domain';
import { calcularEstadoPotrero, tipoLabor, ugg, type EstadoPotrero, type TipoLabor } from '@/lib/potreros';

/**
 * Potreros.
 *
 * Los animales y los traslados guardan el NOMBRE del potrero (texto), no su id. Así los datos
 * de antes de este módulo siguen funcionando, y un potrero "existe" aunque aún no tenga ficha.
 * Los nombres se comparan sin distinguir mayúsculas. Renombrar un potrero actualiza animales y traslados.
 *
 * La rotación se deduce de los movimientos:
 *  - entrada: el traslado (o compra) más reciente de cada animal que está ahí; se toma el más antiguo.
 *  - salida: el último traslado desde ese potrero, o la venta/muerte de un animal que estaba ahí.
 */

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
const clave = (nombre: string) => nombre.trim().toLowerCase();

export type Potrero = {
  id: string;
  nombre: string;
  area_ha: number | null;
  forraje: string | null;
  dias_descanso: number | null;
  dias_ocupacion: number | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
};

export type PotreroInput = Pick<Potrero, 'nombre' | 'area_ha' | 'forraje' | 'dias_descanso' | 'dias_ocupacion' | 'notas'>;

export class PotreroDuplicadoError extends Error {
  constructor(nombre: string) {
    super(`Ya existe un potrero llamado ${nombre}`);
  }
}

export class PotreroConAnimalesError extends Error {
  animales: number;
  constructor(animales: number) {
    super(`El potrero tiene ${animales} ${animales === 1 ? 'animal' : 'animales'}. Trasládalos antes de eliminarlo.`);
    this.animales = animales;
  }
}

async function assertNombreLibre(db: SQLiteDatabase, nombre: string, exceptId?: string) {
  const row = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM potreros WHERE deleted_at IS NULL AND nombre = ? COLLATE NOCASE AND id IS NOT ?',
    nombre,
    exceptId ?? null
  );
  if (row) throw new PotreroDuplicadoError(nombre);
}

function normalizar(p: PotreroInput): PotreroInput {
  return { ...p, nombre: p.nombre.trim(), forraje: clean(p.forraje), notas: clean(p.notas) };
}

export async function crearPotrero(db: SQLiteDatabase, input: PotreroInput) {
  const p = normalizar(input);
  await assertNombreLibre(db, p.nombre);
  const id = randomUUID();
  const ts = now();
  await db.runAsync(
    `INSERT INTO potreros (id, nombre, area_ha, forraje, dias_descanso, dias_ocupacion, notas, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    p.nombre,
    p.area_ha,
    p.forraje,
    p.dias_descanso,
    p.dias_ocupacion,
    p.notas,
    ts,
    ts
  );
  return id;
}

/** Actualiza la ficha. Si cambia el nombre, lo cambia también en los animales y en los traslados. */
export async function actualizarPotrero(db: SQLiteDatabase, id: string, input: PotreroInput) {
  const p = normalizar(input);
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const anterior = await txn.getFirstAsync<{ nombre: string }>('SELECT nombre FROM potreros WHERE id = ?', id);
    if (!anterior) return;
    await assertNombreLibre(txn, p.nombre, id);
    await txn.runAsync(
      `UPDATE potreros SET nombre = ?, area_ha = ?, forraje = ?, dias_descanso = ?, dias_ocupacion = ?, notas = ?,
         updated_at = ? WHERE id = ?`,
      p.nombre,
      p.area_ha,
      p.forraje,
      p.dias_descanso,
      p.dias_ocupacion,
      p.notas,
      ts,
      id
    );
    if (anterior.nombre !== p.nombre) {
      await txn.runAsync(
        'UPDATE animales SET potrero = ?, updated_at = ? WHERE potrero = ? COLLATE NOCASE',
        p.nombre,
        ts,
        anterior.nombre
      );
      await txn.runAsync(
        'UPDATE movimientos SET potrero_origen = ?, updated_at = ? WHERE potrero_origen = ? COLLATE NOCASE',
        p.nombre,
        ts,
        anterior.nombre
      );
      await txn.runAsync(
        'UPDATE movimientos SET potrero_destino = ?, updated_at = ? WHERE potrero_destino = ? COLLATE NOCASE',
        p.nombre,
        ts,
        anterior.nombre
      );
    }
  });
}

/** Borrado lógico. No se permite si quedan animales activos en el potrero. Los gastos de sus labores se conservan. */
export async function eliminarPotrero(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const p = await txn.getFirstAsync<{ nombre: string }>('SELECT nombre FROM potreros WHERE id = ?', id);
    if (!p) return;
    const n = await contarAnimales(txn, p.nombre);
    if (n > 0) throw new PotreroConAnimalesError(n);
    await txn.runAsync('UPDATE potreros SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
    await txn.runAsync(
      'UPDATE potrero_labores SET deleted_at = ?, updated_at = ? WHERE potrero_id = ? AND deleted_at IS NULL',
      ts,
      ts,
      id
    );
  });
}

async function contarAnimales(db: SQLiteDatabase, nombre: string) {
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM animales
     WHERE deleted_at IS NULL AND estado = 'activo' AND potrero = ? COLLATE NOCASE`,
    nombre
  );
  return r?.n ?? 0;
}

export async function obtenerPotrero(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<Potrero>('SELECT * FROM potreros WHERE id = ? AND deleted_at IS NULL', id);
}

/** Nombre registrado que coincide (sin distinguir mayúsculas); si no hay, el mismo nombre sin espacios sobrantes. */
export async function nombreCanonico(db: SQLiteDatabase, nombre: string) {
  const n = nombre.trim();
  const r = await db.getFirstAsync<{ nombre: string }>(
    'SELECT nombre FROM potreros WHERE deleted_at IS NULL AND nombre = ? COLLATE NOCASE',
    n
  );
  return r?.nombre ?? n;
}

/* ---------- Resumen y rotación ---------- */

export type PotreroResumen = {
  /** null: el nombre se usa en animales o traslados pero aún no tiene ficha. */
  id: string | null;
  nombre: string;
  area_ha: number | null;
  forraje: string | null;
  dias_descanso: number | null;
  dias_ocupacion: number | null;
  animales: number;
  /** Unidades gran ganado (450 kg) según el último peso de cada animal. */
  ugg: number;
  entrada: string | null;
  salida: string | null;
  estado: EstadoPotrero;
};

const ORDEN_ESTADO: Record<EstadoPotrero['estado'], number> = { ocupado: 0, listo: 1, descanso: 2, libre: 3 };

export async function listarPotreros(db: SQLiteDatabase, hoy = today()): Promise<PotreroResumen[]> {
  const [registrados, ocupantes, salidas] = await Promise.all([
    db.getAllAsync<Potrero>('SELECT * FROM potreros WHERE deleted_at IS NULL'),
    db.getAllAsync<{ potrero: string; categoria: Categoria; peso_kg: number | null; entrada: string | null }>(
      `SELECT a.potrero, a.categoria,
         (SELECT p.peso_kg FROM pesajes p WHERE p.animal_id = a.id AND p.deleted_at IS NULL
          ORDER BY p.fecha DESC, p.created_at DESC LIMIT 1) AS peso_kg,
         COALESCE(
           (SELECT MAX(m.fecha) FROM movimientos m WHERE m.animal_id = a.id AND m.deleted_at IS NULL
              AND m.tipo = 'traslado' AND m.potrero_destino = a.potrero COLLATE NOCASE),
           (SELECT MAX(m.fecha) FROM movimientos m WHERE m.animal_id = a.id AND m.deleted_at IS NULL
              AND m.tipo = 'compra')
         ) AS entrada
       FROM animales a
       WHERE a.deleted_at IS NULL AND a.estado = 'activo' AND a.potrero IS NOT NULL AND TRIM(a.potrero) <> ''`
    ),
    db.getAllAsync<{ nombre: string; salida: string }>(
      `SELECT MIN(nombre) AS nombre, MAX(fecha) AS salida FROM (
         SELECT potrero_origen AS nombre, fecha FROM movimientos
         WHERE deleted_at IS NULL AND tipo = 'traslado' AND potrero_origen IS NOT NULL
           AND potrero_destino <> potrero_origen COLLATE NOCASE
         UNION ALL
         SELECT a.potrero, m.fecha FROM movimientos m JOIN animales a ON a.id = m.animal_id
         WHERE m.deleted_at IS NULL AND m.tipo IN ('venta', 'muerte') AND a.potrero IS NOT NULL
       ) GROUP BY LOWER(TRIM(nombre))`
    ),
  ]);

  type Acum = Omit<PotreroResumen, 'estado' | 'ugg'> & { pesos: { categoria: Categoria; peso_kg: number | null }[] };
  const mapa = new Map<string, Acum>();
  const obtener = (nombre: string) => {
    const k = clave(nombre);
    let p = mapa.get(k);
    if (!p) {
      p = {
        id: null,
        nombre: nombre.trim(),
        area_ha: null,
        forraje: null,
        dias_descanso: null,
        dias_ocupacion: null,
        animales: 0,
        entrada: null,
        salida: null,
        pesos: [],
      };
      mapa.set(k, p);
    }
    return p;
  };

  for (const r of registrados) {
    Object.assign(obtener(r.nombre), {
      id: r.id,
      nombre: r.nombre,
      area_ha: r.area_ha,
      forraje: r.forraje,
      dias_descanso: r.dias_descanso,
      dias_ocupacion: r.dias_ocupacion,
    });
  }
  for (const a of ocupantes) {
    const p = obtener(a.potrero);
    p.animales++;
    p.pesos.push(a);
    if (a.entrada && (!p.entrada || a.entrada < p.entrada)) p.entrada = a.entrada;
  }
  for (const s of salidas) obtener(s.nombre).salida = s.salida;

  return [...mapa.values()]
    .map(({ pesos, ...p }) => ({ ...p, ugg: ugg(pesos), estado: calcularEstadoPotrero(p, hoy) }))
    .sort(
      (a, b) =>
        ORDEN_ESTADO[a.estado.estado] - ORDEN_ESTADO[b.estado.estado] ||
        a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' })
    );
}

export async function resumenPotrero(db: SQLiteDatabase, nombre: string, hoy = today()) {
  return (await listarPotreros(db, hoy)).find((p) => clave(p.nombre) === clave(nombre)) ?? null;
}

export async function animalesEnPotrero(db: SQLiteDatabase, nombre: string) {
  return db.getAllAsync<Animal>(
    `SELECT a.*, ${FOTO_PRINCIPAL_SQL} AS foto FROM animales a
     WHERE a.deleted_at IS NULL AND a.estado = 'activo' AND a.potrero = ? COLLATE NOCASE
     ORDER BY CAST(a.arete AS INTEGER) = 0, CAST(a.arete AS INTEGER), a.arete`,
    nombre
  );
}

export type TrasladoPotrero = {
  lote_id: string;
  fecha: string;
  entran: number;
  salen: number;
  /** De dónde vinieron (si entran) o a dónde fueron (si salen). */
  otro: string | null;
};

/** Traslados que entraron o salieron del potrero, del más reciente al más antiguo. */
export async function historialPotrero(db: SQLiteDatabase, nombre: string, limite = 30) {
  return db.getAllAsync<TrasladoPotrero>(
    `SELECT lote_id, MAX(fecha) AS fecha,
       SUM(CASE WHEN potrero_destino = ? COLLATE NOCASE THEN 1 ELSE 0 END) AS entran,
       SUM(CASE WHEN potrero_origen = ? COLLATE NOCASE AND potrero_destino <> ? COLLATE NOCASE THEN 1 ELSE 0 END) AS salen,
       CASE WHEN MAX(potrero_destino) = ? COLLATE NOCASE THEN MAX(potrero_origen) ELSE MAX(potrero_destino) END AS otro
     FROM movimientos
     WHERE deleted_at IS NULL AND tipo = 'traslado'
       AND (potrero_destino = ? COLLATE NOCASE OR potrero_origen = ? COLLATE NOCASE)
     GROUP BY lote_id
     ORDER BY MAX(fecha) DESC, MAX(created_at) DESC
     LIMIT ?`,
    [nombre, nombre, nombre, nombre, nombre, nombre, limite]
  );
}

/* ---------- Labores ---------- */

export type Labor = {
  id: string;
  potrero_id: string;
  fecha: string;
  tipo: TipoLabor;
  descripcion: string | null;
  costo: number | null;
  finanza_id: string | null;
  created_at: string;
  updated_at: string;
};

export type LaborInput = Pick<Labor, 'potrero_id' | 'fecha' | 'tipo' | 'descripcion' | 'costo'>;

async function datosGasto(db: SQLiteDatabase, l: LaborInput) {
  const p = await db.getFirstAsync<{ nombre: string }>('SELECT nombre FROM potreros WHERE id = ?', l.potrero_id);
  const t = tipoLabor(l.tipo);
  const desc = clean(l.descripcion);
  return {
    fecha: l.fecha,
    tipo: 'gasto' as const,
    categoria: t.categoriaGasto,
    monto: l.costo!,
    descripcion: [t.label, p?.nombre, desc].filter(Boolean).join(' · '),
  };
}

/** Registra una labor. Si tiene costo, crea el gasto correspondiente en Finanzas. */
export async function crearLabor(db: SQLiteDatabase, l: LaborInput) {
  const id = randomUUID();
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const finanzaId = l.costo ? await crearTransaccion(txn, await datosGasto(txn, l)) : null;
    await txn.runAsync(
      `INSERT INTO potrero_labores (id, potrero_id, fecha, tipo, descripcion, costo, finanza_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      l.potrero_id,
      l.fecha,
      l.tipo,
      clean(l.descripcion),
      l.costo,
      finanzaId,
      ts,
      ts
    );
  });
  return id;
}

/** Actualiza la labor y mantiene su gasto en Finanzas al día (lo crea, cambia o elimina). */
export async function actualizarLabor(db: SQLiteDatabase, id: string, l: LaborInput) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const anterior = await txn.getFirstAsync<Labor>('SELECT * FROM potrero_labores WHERE id = ?', id);
    if (!anterior) return;
    let finanzaId = anterior.finanza_id;
    const gastoVigente = finanzaId ? await obtenerTransaccion(txn, finanzaId) : null;
    if (l.costo) {
      const gasto = await datosGasto(txn, l);
      if (gastoVigente) await actualizarTransaccion(txn, gastoVigente.id, gasto);
      else finanzaId = await crearTransaccion(txn, gasto);
    } else {
      if (gastoVigente) await eliminarTransaccion(txn, gastoVigente.id);
      finanzaId = null;
    }
    await txn.runAsync(
      `UPDATE potrero_labores SET fecha = ?, tipo = ?, descripcion = ?, costo = ?, finanza_id = ?, updated_at = ?
       WHERE id = ?`,
      l.fecha,
      l.tipo,
      clean(l.descripcion),
      l.costo,
      finanzaId,
      ts,
      id
    );
  });
}

/** Elimina la labor y su gasto en Finanzas. */
export async function eliminarLabor(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const l = await txn.getFirstAsync<Labor>('SELECT * FROM potrero_labores WHERE id = ?', id);
    if (!l) return;
    await txn.runAsync('UPDATE potrero_labores SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
    if (l.finanza_id) await eliminarTransaccion(txn, l.finanza_id);
  });
}

export async function obtenerLabor(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<Labor>('SELECT * FROM potrero_labores WHERE id = ? AND deleted_at IS NULL', id);
}

export async function laboresDePotrero(db: SQLiteDatabase, potreroId: string) {
  return db.getAllAsync<Labor>(
    `SELECT * FROM potrero_labores WHERE potrero_id = ? AND deleted_at IS NULL
     ORDER BY fecha DESC, created_at DESC`,
    potreroId
  );
}
