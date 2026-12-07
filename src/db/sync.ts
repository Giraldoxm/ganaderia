import type { SQLiteDatabase } from 'expo-sqlite';

import { combinarFilas, getConfig, setConfig, TABLAS, type Fila, type Tabla } from '@/db/respaldo';

/**
 * Sincronización con la nube (independiente de Supabase: habla con un `Remoto`).
 *
 * - Subir: la tabla `sync_cola` (llenada por triggers, ver migración 11) dice qué filas cambiaron.
 *   Se suben con el id de la finca y luego se vacía la cola hasta donde se leyó.
 * - Bajar: por cada tabla se piden las filas que el servidor recibió después del último cursor
 *   (`server_updated_at`, `id`). Se aplican con la misma regla de la copia de seguridad: gana el
 *   `updated_at` más reciente. Mientras se aplican, los triggers no las anotan para subir.
 * El servidor también aplica "gana lo más reciente", así que repetir una subida o bajada no daña nada.
 */

export type FilaNube = Fila & { server_updated_at: string };

/** Posición en el orden del servidor. `id` null = "desde esta hora, inclusive". */
export type Posicion = { ts: string; id: string | null };

export interface Remoto {
  /** Sube (o actualiza) filas de una tabla; cada fila ya trae `finca_id`. */
  subir(tabla: Tabla, filas: Record<string, unknown>[]): Promise<void>;
  /** Filas de la finca recibidas después de `desde`, en orden (server_updated_at, id). */
  bajar(tabla: Tabla, desde: Posicion | null, limite: number): Promise<FilaNube[]>;
}

const CONFIG_FINCA = 'sync_finca_id';
const CONFIG_FINCA_NOMBRE = 'sync_finca_nombre';
const CONFIG_ULTIMA = 'sync_ultima';
const cursorClave = (t: Tabla) => `sync_cursor_${t}`;

/** Margen al bajar: vuelve a pedir lo de los últimos minutos, por si el servidor guardó algo tarde. */
const MARGEN_MS = 2 * 60_000;
const LOTE_SUBIR = 200;
const LOTE_BAJAR = 500;

export type FincaVinculada = { id: string; nombre: string; rol?: string };

export async function fincaVinculada(db: SQLiteDatabase): Promise<FincaVinculada | null> {
  const id = await getConfig(db, CONFIG_FINCA);
  return id ? { id, nombre: (await getConfig(db, CONFIG_FINCA_NOMBRE)) ?? 'Mi finca' } : null;
}

export async function ultimaSincronizacion(db: SQLiteDatabase) {
  return getConfig(db, CONFIG_ULTIMA);
}

/**
 * Vincula este celular a una finca de la nube. Todo lo que ya hay en el celular queda en la cola
 * para subirse (así la primera sincronización sube el historial completo).
 */
export async function vincularFinca(db: SQLiteDatabase, finca: FincaVinculada) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('DELETE FROM sync_cola');
    for (const t of TABLAS) {
      await txn.runAsync(`INSERT INTO sync_cola (tabla, fila_id) SELECT ?, id FROM ${t}`, t);
      await txn.runAsync('DELETE FROM config WHERE clave = ?', cursorClave(t));
    }
    await setConfig(txn, CONFIG_FINCA, finca.id);
    await setConfig(txn, CONFIG_FINCA_NOMBRE, finca.nombre);
    await setConfig(txn, 'sync_rol', finca.rol ?? 'dueno');
    await txn.runAsync('DELETE FROM config WHERE clave = ?', CONFIG_ULTIMA);
  });
}

/** Deja de sincronizar este celular. Los datos del celular se conservan. */
export async function desvincular(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('DELETE FROM sync_cola');
    await txn.runAsync("DELETE FROM config WHERE clave LIKE 'sync_%'");
  });
}

/** Cantidad de registros esperando subir. */
export async function pendientes(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(DISTINCT tabla || fila_id) AS n FROM sync_cola');
  return r?.n ?? 0;
}

/**
 * Sube lo pendiente. `antesDeSubir` permite subir antes los archivos de las fotos: si falla, la
 * cola no se vacía y se reintenta la próxima vez.
 */
export async function subirPendientes(
  db: SQLiteDatabase,
  remoto: Remoto,
  fincaId: string,
  antesDeSubir?: (tabla: Tabla, filas: Fila[]) => Promise<void>
) {
  const max = (await db.getFirstAsync<{ m: number | null }>('SELECT MAX(seq) AS m FROM sync_cola'))?.m;
  if (max === null || max === undefined) return 0;
  let subidas = 0;

  for (const t of TABLAS) {
    const ids = (
      await db.getAllAsync<{ fila_id: string }>(
        'SELECT DISTINCT fila_id FROM sync_cola WHERE tabla = ? AND seq <= ?',
        t,
        max
      )
    ).map((r) => r.fila_id);
    for (let i = 0; i < ids.length; i += LOTE_SUBIR) {
      const lote = ids.slice(i, i + LOTE_SUBIR);
      const filas = await db.getAllAsync<Fila>(
        `SELECT * FROM ${t} WHERE id IN (${lote.map(() => '?').join(', ')})`,
        lote
      );
      if (filas.length === 0) continue;
      if (antesDeSubir) await antesDeSubir(t, filas);
      await remoto.subir(
        t,
        filas.map((f) => ({ ...f, finca_id: fincaId }))
      );
      subidas += filas.length;
    }
  }

  await db.runAsync('DELETE FROM sync_cola WHERE seq <= ?', max);
  return subidas;
}

/** "2026-12-06T23:10:00.123456+00:00" menos `ms`, en ISO (Hermes no siempre lee microsegundos). */
function restarMs(ts: string, ms: number) {
  const limpio = ts.replace(/(\.\d{3})\d+/, '$1').replace(/\+00:00$/, 'Z');
  const t = Date.parse(limpio);
  return Number.isNaN(t) ? ts : new Date(t - ms).toISOString();
}

/** Baja y aplica los cambios de la nube. Todo se aplica en una sola transacción. */
export async function bajarCambios(db: SQLiteDatabase, remoto: Remoto) {
  const recibidas = new Map<Tabla, FilaNube[]>();
  const nuevosCursores = new Map<Tabla, Posicion>();

  for (const t of TABLAS) {
    const guardado = await getConfig(db, cursorClave(t));
    const cursor: Posicion | null = guardado ? JSON.parse(guardado) : null;
    let desde: Posicion | null = cursor ? { ts: restarMs(cursor.ts, MARGEN_MS), id: null } : null;
    const filas: FilaNube[] = [];
    for (;;) {
      const pagina = await remoto.bajar(t, desde, LOTE_BAJAR);
      filas.push(...pagina);
      if (pagina.length < LOTE_BAJAR) break;
      const ultima = pagina[pagina.length - 1];
      desde = { ts: ultima.server_updated_at, id: ultima.id };
    }
    if (filas.length) {
      recibidas.set(t, filas);
      const ultima = filas[filas.length - 1];
      nuevosCursores.set(t, { ts: ultima.server_updated_at, id: ultima.id });
    }
  }

  if (recibidas.size === 0) return 0;
  let bajadas = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync('PRAGMA defer_foreign_keys = ON');
    await txn.runAsync('UPDATE sync_bandera SET aplicando = 1');
    const res = { nuevos: 0, actualizados: 0, sinCambios: 0 };
    for (const t of TABLAS) await combinarFilas(txn, t, recibidas.get(t) ?? [], res);
    await txn.runAsync('UPDATE sync_bandera SET aplicando = 0');
    for (const [t, c] of nuevosCursores) await setConfig(txn, cursorClave(t), JSON.stringify(c));
    bajadas = res.nuevos + res.actualizados;
  });
  return bajadas;
}

/** Sube lo pendiente y baja lo nuevo. */
export async function sincronizar(
  db: SQLiteDatabase,
  remoto: Remoto,
  fincaId: string,
  antesDeSubir?: (tabla: Tabla, filas: Fila[]) => Promise<void>
) {
  const subidas = await subirPendientes(db, remoto, fincaId, antesDeSubir);
  const bajadas = await bajarCambios(db, remoto);
  await setConfig(db, CONFIG_ULTIMA, new Date().toISOString());
  return { subidas, bajadas };
}
