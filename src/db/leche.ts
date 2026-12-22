import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { VACA_SECA_SQL } from '@/db/reproduccion';
import { addDays, today, type Turno } from '@/lib/domain';
import { transaccion } from '@/db/transaccion';

/**
 * Producción de leche.
 *
 * Cada fila es un ordeño (fecha + turno) de una vaca, o del hato completo si `animal_id` es NULL.
 * El total del día es la suma de todas las filas de esa fecha, así que para un mismo turno
 * se usa un solo modo: por vaca O total del hato (la pantalla de registro lo garantiza).
 */

const now = () => new Date().toISOString();

export type VacaOrdeno = {
  id: string;
  arete: string;
  nombre: string | null;
  litros: number | null; // lo ya registrado para esa fecha/turno
};

/** Vacas activas en ordeño (no secas), con lo ya registrado para esa fecha y turno (para editar). */
export async function vacasParaOrdeno(db: SQLiteDatabase, fecha: string, turno: Turno) {
  return db.getAllAsync<VacaOrdeno>(
    `SELECT a.id, a.arete, a.nombre, o.litros
     FROM animales a
     LEFT JOIN ordenos o
       ON o.animal_id = a.id AND o.fecha = ? AND o.turno = ? AND o.deleted_at IS NULL
     WHERE a.deleted_at IS NULL
       AND (
         (a.estado = 'activo' AND a.categoria = 'vaca' AND NOT ${VACA_SECA_SQL})
         OR o.id IS NOT NULL
       )
     ORDER BY CAST(a.arete AS INTEGER) = 0, CAST(a.arete AS INTEGER), a.arete`,
    fecha,
    turno
  );
}

/** Total del hato registrado (sin detalle por vaca) para esa fecha y turno. */
export async function totalHatoRegistrado(db: SQLiteDatabase, fecha: string, turno: Turno) {
  const row = await db.getFirstAsync<{ litros: number }>(
    `SELECT litros FROM ordenos
     WHERE animal_id IS NULL AND fecha = ? AND turno = ? AND deleted_at IS NULL`,
    fecha,
    turno
  );
  return row?.litros ?? null;
}

/** ¿El turno ya tiene registros por vaca? Sirve para abrir la pantalla en el modo correcto. */
export async function modoRegistrado(
  db: SQLiteDatabase,
  fecha: string,
  turno: Turno
): Promise<'vaca' | 'total' | null> {
  const row = await db.getFirstAsync<{ por_vaca: number; total: number }>(
    `SELECT
       SUM(CASE WHEN animal_id IS NOT NULL THEN 1 ELSE 0 END) AS por_vaca,
       SUM(CASE WHEN animal_id IS NULL THEN 1 ELSE 0 END) AS total
     FROM ordenos WHERE fecha = ? AND turno = ? AND deleted_at IS NULL`,
    fecha,
    turno
  );
  if (row?.por_vaca) return 'vaca';
  if (row?.total) return 'total';
  return null;
}

/**
 * Guarda un ordeño completo de forma atómica.
 * - modo 'vaca': `litrosPorVaca` (vacío/null = sin registro para esa vaca)
 * - modo 'total': `total`
 * Borra (lógicamente) los registros del otro modo para no contar doble.
 */
export async function guardarOrdeno(
  db: SQLiteDatabase,
  fecha: string,
  turno: Turno,
  data: { modo: 'vaca'; litrosPorVaca: Record<string, number | null> } | { modo: 'total'; total: number | null }
) {
  const ts = now();
  await transaccion(db, async (txn) => {
    const existentes = await txn.getAllAsync<{ id: string; animal_id: string | null; litros: number }>(
      `SELECT id, animal_id, litros FROM ordenos
       WHERE fecha = ? AND turno = ? AND deleted_at IS NULL`,
      fecha,
      turno
    );
    const porAnimal = new Map(existentes.map((e) => [e.animal_id ?? '__hato__', e]));

    const upsert = async (animalId: string | null, litros: number | null) => {
      const prev = porAnimal.get(animalId ?? '__hato__');
      if (litros === null) {
        if (prev) {
          await txn.runAsync('UPDATE ordenos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, prev.id);
        }
      } else if (prev) {
        if (prev.litros !== litros) {
          await txn.runAsync('UPDATE ordenos SET litros = ?, updated_at = ? WHERE id = ?', litros, ts, prev.id);
        }
      } else {
        await txn.runAsync(
          `INSERT INTO ordenos (id, fecha, turno, animal_id, litros, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          randomUUID(),
          fecha,
          turno,
          animalId,
          litros,
          ts,
          ts
        );
      }
    };

    if (data.modo === 'vaca') {
      await upsert(null, null); // quitar el total del hato si existía
      const ids = new Set([
        ...Object.keys(data.litrosPorVaca),
        ...existentes.filter((e) => e.animal_id).map((e) => e.animal_id!),
      ]);
      for (const id of ids) await upsert(id, data.litrosPorVaca[id] ?? null);
    } else {
      for (const e of existentes) {
        if (e.animal_id) await upsert(e.animal_id, null);
      }
      await upsert(null, data.total);
    }
  });
}

export type LecheDia = { fecha: string; litros: number; vacas: number };

/** Total por día en los últimos `dias` días (incluye hoy). Rellena con 0 los días sin registro. */
export async function lechePorDia(db: SQLiteDatabase, dias: number, animalId?: string): Promise<LecheDia[]> {
  const hasta = today();
  const desde = addDays(hasta, -(dias - 1));
  const rows = await db.getAllAsync<LecheDia>(
    `SELECT fecha, SUM(litros) AS litros, COUNT(DISTINCT animal_id) AS vacas
     FROM ordenos
     WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?
       ${animalId ? 'AND animal_id = ?' : ''}
     GROUP BY fecha`,
    animalId ? [desde, hasta, animalId] : [desde, hasta]
  );
  const map = new Map(rows.map((r) => [r.fecha, r]));
  const out: LecheDia[] = [];
  for (let i = 0; i < dias; i++) {
    const f = addDays(desde, i);
    out.push(map.get(f) ?? { fecha: f, litros: 0, vacas: 0 });
  }
  return out;
}

export async function litrosDelDia(db: SQLiteDatabase, fecha = today()) {
  const row = await db.getFirstAsync<{ litros: number | null }>(
    'SELECT SUM(litros) AS litros FROM ordenos WHERE deleted_at IS NULL AND fecha = ?',
    fecha
  );
  return row?.litros ?? 0;
}

export type ProduccionVaca = {
  id: string;
  arete: string;
  nombre: string | null;
  promedio: number;
  dias: number;
};

/** Promedio diario por vaca en los últimos `dias` días (solo días con registro). */
export async function rankingVacas(db: SQLiteDatabase, dias = 7) {
  const desde = addDays(today(), -(dias - 1));
  return db.getAllAsync<ProduccionVaca>(
    `SELECT a.id, a.arete, a.nombre,
            SUM(o.litros) * 1.0 / COUNT(DISTINCT o.fecha) AS promedio,
            COUNT(DISTINCT o.fecha) AS dias
     FROM ordenos o
     JOIN animales a ON a.id = o.animal_id
     WHERE o.deleted_at IS NULL AND o.fecha >= ?
     GROUP BY a.id
     ORDER BY promedio DESC`,
    desde
  );
}

export type OrdenoDia = { fecha: string; turno: Turno; litros: number; vacas: number; por_vaca: number };

/** Últimos ordeños registrados, agrupados por fecha y turno. */
export async function ultimosOrdenos(db: SQLiteDatabase, limite = 10) {
  return db.getAllAsync<OrdenoDia>(
    `SELECT fecha, turno, SUM(litros) AS litros,
            COUNT(animal_id) AS vacas,
            MAX(animal_id IS NOT NULL) AS por_vaca
     FROM ordenos WHERE deleted_at IS NULL
     GROUP BY fecha, turno
     ORDER BY fecha DESC, turno
     LIMIT ?`,
    limite
  );
}
