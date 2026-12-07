import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { anularConsumos, consumirInsumo, type ConsumoInput } from '@/db/insumos';
import { addDays, today, type TipoSanidad } from '@/lib/domain';
import { transaccion } from '@/db/transaccion';

/**
 * Sanidad: un evento (vacuna, purga, tratamiento…) se aplica a uno o varios animales.
 * El retiro de leche/carne termina en `fecha + días`: desde ese día el producto ya es apto.
 */

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export type EventoSanidad = {
  id: string;
  fecha: string;
  tipo: TipoSanidad;
  producto: string;
  dosis: string | null;
  motivo: string | null;
  retiro_leche_dias: number;
  retiro_carne_dias: number;
  proxima_fecha: string | null;
  proxima_atendida: number;
  notas: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type EventoInput = Pick<
  EventoSanidad,
  'fecha' | 'tipo' | 'producto' | 'dosis' | 'motivo' | 'retiro_leche_dias' | 'retiro_carne_dias' | 'proxima_fecha' | 'notas'
>;

export type EventoResumen = EventoSanidad & { animales: number; primer_arete: string | null };

export async function crearEvento(
  db: SQLiteDatabase,
  input: EventoInput,
  animalIds: string[],
  /** Si este evento es la "próxima dosis" de otro, se marca aquel como atendido. */
  atiendeEventoId?: string,
  /** Producto del inventario que se gastó (se descuenta en la misma transacción). */
  consumo?: ConsumoInput | null
) {
  const id = randomUUID();
  const ts = now();
  await transaccion(db, async (txn) => {
    await txn.runAsync(
      `INSERT INTO sanidad_eventos
        (id, fecha, tipo, producto, dosis, motivo, retiro_leche_dias, retiro_carne_dias,
         proxima_fecha, notas, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.fecha,
      input.tipo,
      input.producto.trim(),
      clean(input.dosis),
      clean(input.motivo),
      input.retiro_leche_dias,
      input.retiro_carne_dias,
      input.proxima_fecha,
      clean(input.notas),
      ts,
      ts
    );
    for (const animalId of animalIds) {
      await txn.runAsync(
        `INSERT INTO sanidad_animales (id, evento_id, animal_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        randomUUID(),
        id,
        animalId,
        ts,
        ts
      );
    }
    if (atiendeEventoId) {
      await txn.runAsync(
        'UPDATE sanidad_eventos SET proxima_atendida = 1, updated_at = ? WHERE id = ?',
        ts,
        atiendeEventoId
      );
    }
    if (consumo) await consumirInsumo(txn, { ...consumo, fecha: input.fecha, origen: 'sanidad', origen_id: id });
  });
  return id;
}

export async function eliminarEvento(db: SQLiteDatabase, id: string) {
  const ts = now();
  await transaccion(db, async (txn) => {
    await txn.runAsync('UPDATE sanidad_eventos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
    await txn.runAsync(
      'UPDATE sanidad_animales SET deleted_at = ?, updated_at = ? WHERE evento_id = ? AND deleted_at IS NULL',
      ts,
      ts,
      id
    );
    await anularConsumos(txn, 'sanidad', id);
  });
}

/** Quita el recordatorio de próxima dosis sin registrar un evento nuevo. */
export async function descartarProxima(db: SQLiteDatabase, id: string) {
  await db.runAsync('UPDATE sanidad_eventos SET proxima_atendida = 1, updated_at = ? WHERE id = ?', now(), id);
}

const RESUMEN_SQL = `
  SELECT e.*,
    (SELECT COUNT(*) FROM sanidad_animales sa WHERE sa.evento_id = e.id AND sa.deleted_at IS NULL) AS animales,
    (SELECT a.arete FROM sanidad_animales sa JOIN animales a ON a.id = sa.animal_id
      WHERE sa.evento_id = e.id AND sa.deleted_at IS NULL LIMIT 1) AS primer_arete
  FROM sanidad_eventos e
  WHERE e.deleted_at IS NULL`;

export async function listarEventos(db: SQLiteDatabase, limite = 50) {
  return db.getAllAsync<EventoResumen>(
    `${RESUMEN_SQL} ORDER BY e.fecha DESC, e.created_at DESC LIMIT ?`,
    limite
  );
}

export async function obtenerEvento(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<EventoSanidad>(
    'SELECT * FROM sanidad_eventos WHERE id = ? AND deleted_at IS NULL',
    id
  );
}

export async function animalesDelEvento(db: SQLiteDatabase, eventoId: string) {
  return db.getAllAsync<{ id: string; arete: string; nombre: string | null; sexo: 'H' | 'M'; categoria: string }>(
    `SELECT a.id, a.arete, a.nombre, a.sexo, a.categoria
     FROM sanidad_animales sa JOIN animales a ON a.id = sa.animal_id
     WHERE sa.evento_id = ? AND sa.deleted_at IS NULL
     ORDER BY CAST(a.arete AS INTEGER) = 0, CAST(a.arete AS INTEGER), a.arete`,
    eventoId
  );
}

export async function historialAnimal(db: SQLiteDatabase, animalId: string) {
  return db.getAllAsync<EventoSanidad>(
    `SELECT e.* FROM sanidad_eventos e
     JOIN sanidad_animales sa ON sa.evento_id = e.id AND sa.deleted_at IS NULL
     WHERE sa.animal_id = ? AND e.deleted_at IS NULL
     ORDER BY e.fecha DESC, e.created_at DESC`,
    animalId
  );
}

export type Retiro = {
  animal_id: string;
  arete: string;
  nombre: string | null;
  evento_id: string;
  producto: string;
  tipo: 'leche' | 'carne';
  hasta: string; // primer día apto
};

/**
 * Retiros vigentes hoy (o en `fecha`). Si un animal tiene varios, se devuelve el que termina más tarde.
 */
export async function retirosVigentes(db: SQLiteDatabase, fecha = today()): Promise<Retiro[]> {
  const rows = await db.getAllAsync<Retiro>(
    `WITH r AS (
       SELECT sa.animal_id, e.id AS evento_id, e.producto, 'leche' AS tipo,
              date(e.fecha, '+' || e.retiro_leche_dias || ' days') AS hasta
       FROM sanidad_eventos e
       JOIN sanidad_animales sa ON sa.evento_id = e.id AND sa.deleted_at IS NULL
       WHERE e.deleted_at IS NULL AND e.retiro_leche_dias > 0
       UNION ALL
       SELECT sa.animal_id, e.id, e.producto, 'carne',
              date(e.fecha, '+' || e.retiro_carne_dias || ' days')
       FROM sanidad_eventos e
       JOIN sanidad_animales sa ON sa.evento_id = e.id AND sa.deleted_at IS NULL
       WHERE e.deleted_at IS NULL AND e.retiro_carne_dias > 0
     )
     SELECT r.animal_id, a.arete, a.nombre, r.evento_id, r.producto, r.tipo, MAX(r.hasta) AS hasta
     FROM r JOIN animales a ON a.id = r.animal_id
     WHERE a.deleted_at IS NULL AND a.estado = 'activo' AND r.hasta > ?
     GROUP BY r.animal_id, r.tipo
     ORDER BY r.tipo DESC, hasta`,
    fecha
  );
  return rows;
}

/** Mapa animal_id → fecha en que su leche vuelve a ser apta (solo los que están en retiro). */
export async function retirosLecheMap(db: SQLiteDatabase, fecha = today()) {
  const rows = await retirosVigentes(db, fecha);
  return new Map(rows.filter((r) => r.tipo === 'leche').map((r) => [r.animal_id, r.hasta]));
}

/** Próximas dosis pendientes: vencidas o dentro de los próximos `dias` días. */
export async function proximasDosis(db: SQLiteDatabase, dias = 15) {
  return db.getAllAsync<EventoResumen>(
    `${RESUMEN_SQL}
       AND e.proxima_fecha IS NOT NULL AND e.proxima_atendida = 0 AND e.proxima_fecha <= ?
     ORDER BY e.proxima_fecha`,
    addDays(today(), dias)
  );
}

/** Productos usados antes (para sugerirlos primero). */
export async function productosUsados(db: SQLiteDatabase, tipo: TipoSanidad) {
  const rows = await db.getAllAsync<{ producto: string }>(
    `SELECT producto FROM sanidad_eventos
     WHERE deleted_at IS NULL AND tipo = ?
     GROUP BY producto ORDER BY MAX(fecha) DESC LIMIT 8`,
    tipo
  );
  return rows.map((r) => r.producto);
}

/** Datos del último evento con el mismo producto, para autocompletar retiros y dosis. */
export async function ultimoConProducto(db: SQLiteDatabase, producto: string) {
  return db.getFirstAsync<EventoSanidad>(
    `SELECT * FROM sanidad_eventos
     WHERE deleted_at IS NULL AND lower(producto) = lower(?)
     ORDER BY fecha DESC LIMIT 1`,
    producto.trim()
  );
}
