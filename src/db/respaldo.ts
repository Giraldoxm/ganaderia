import type { SQLiteDatabase } from 'expo-sqlite';

import { SCHEMA_VERSION } from '@/db/migrations';
import { transaccion } from '@/db/transaccion';

/**
 * Copia de seguridad.
 *
 * El respaldo es un JSON con TODAS las filas (incluidas las borradas lógicamente), así que
 * restaurar es una COMBINACIÓN: por cada registro (por id) gana el que tenga `updated_at` más
 * reciente. Restaurar nunca borra datos que solo existen en el celular. Esto sirve para:
 *  - pasar los datos a un celular nuevo,
 *  - recuperar datos tras perder o dañar el celular,
 *  - juntar lo registrado en dos celulares.
 */

/** Tablas incluidas, en orden de dependencia. */
export const TABLAS = [
  'animales',
  'ordenos',
  'sanidad_eventos',
  'sanidad_animales',
  'reproduccion_eventos',
  'pesajes',
  'movimientos',
  'fotos',
  'finanzas',
  'precios_leche',
  'potreros',
  'potrero_labores',
  'insumos',
  'insumo_movimientos',
] as const;
export type Tabla = (typeof TABLAS)[number];

export type Fila = Record<string, unknown> & { id: string; updated_at: string };

export type Respaldo = {
  app: 'ganaderia';
  formato: 1;
  version_esquema: number;
  exportado: string;
  tablas: Partial<Record<Tabla, Fila[]>>;
  /** Imágenes de las fotos en base64, por nombre de archivo (opcional). */
  archivos?: Record<string, string>;
};

export class RespaldoInvalidoError extends Error {}

export async function exportarDatos(db: SQLiteDatabase): Promise<Respaldo> {
  const tablas: Respaldo['tablas'] = {};
  for (const t of TABLAS) tablas[t] = await db.getAllAsync<Fila>(`SELECT * FROM ${t}`);
  return {
    app: 'ganaderia',
    formato: 1,
    version_esquema: SCHEMA_VERSION,
    exportado: new Date().toISOString(),
    tablas,
  };
}

/** Comprueba que el contenido sea un respaldo válido de esta app. */
export function validarRespaldo(data: unknown): Respaldo {
  const r = data as Partial<Respaldo> | null;
  if (!r || typeof r !== 'object' || r.app !== 'ganaderia' || !r.tablas || typeof r.tablas !== 'object') {
    throw new RespaldoInvalidoError('El archivo no es una copia de seguridad de esta app.');
  }
  if (typeof r.version_esquema !== 'number' || r.version_esquema > SCHEMA_VERSION) {
    throw new RespaldoInvalidoError(
      'Esta copia se hizo con una versión más nueva de la app. Actualiza la app antes de restaurarla.'
    );
  }
  if (r.archivos !== undefined && (typeof r.archivos !== 'object' || r.archivos === null || Object.values(r.archivos).some((v) => typeof v !== 'string'))) {
    throw new RespaldoInvalidoError('El archivo está dañado o incompleto.');
  }
  for (const t of TABLAS) {
    const filas = r.tablas[t];
    if (filas === undefined) continue;
    if (!Array.isArray(filas) || filas.some((f) => !f || typeof f.id !== 'string' || typeof f.updated_at !== 'string')) {
      throw new RespaldoInvalidoError('El archivo está dañado o incompleto.');
    }
  }
  return r as Respaldo;
}

/** Cantidad de registros activos (no borrados) por tabla, para mostrar antes de restaurar. */
export function contarRespaldo(r: Respaldo) {
  const activos = (t: Tabla) => (r.tablas[t] ?? []).filter((f) => !f.deleted_at).length;
  return {
    animales: activos('animales'),
    ordenos: activos('ordenos'),
    sanidad: activos('sanidad_eventos'),
    reproduccion: activos('reproduccion_eventos'),
    pesajes: activos('pesajes'),
    movimientos: activos('movimientos'),
    fotos: activos('fotos'),
    finanzas: activos('finanzas'),
    potreros: activos('potreros'),
    insumos: activos('insumos'),
  };
}

export async function contarDatos(db: SQLiteDatabase) {
  const n = async (t: Tabla) =>
    (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t} WHERE deleted_at IS NULL`))?.n ?? 0;
  return {
    animales: await n('animales'),
    ordenos: await n('ordenos'),
    sanidad: await n('sanidad_eventos'),
    reproduccion: await n('reproduccion_eventos'),
    pesajes: await n('pesajes'),
    movimientos: await n('movimientos'),
    fotos: await n('fotos'),
    finanzas: await n('finanzas'),
    potreros: await n('potreros'),
    insumos: await n('insumos'),
  };
}

export type ResultadoRestauracion = { nuevos: number; actualizados: number; sinCambios: number };

/**
 * Restaura un respaldo de forma atómica.
 * - 'combinar': une con los datos actuales; por cada registro gana el más reciente. No borra nada.
 * - 'reemplazar': deja los datos EXACTAMENTE como en el respaldo (para "volver a un punto anterior").
 */
export async function restaurarDatos(
  db: SQLiteDatabase,
  respaldo: Respaldo,
  modo: 'combinar' | 'reemplazar' = 'combinar'
): Promise<ResultadoRestauracion> {
  const res: ResultadoRestauracion = { nuevos: 0, actualizados: 0, sinCambios: 0 };

  await transaccion(db, async (txn) => {
    // Las filas pueden referirse entre sí (madre ↔ cría): verificar llaves foráneas al final.
    await txn.execAsync('PRAGMA defer_foreign_keys = ON');

    if (modo === 'reemplazar') {
      for (const t of [...TABLAS].reverse()) await txn.runAsync(`DELETE FROM ${t}`);
    }

    for (const t of TABLAS) await combinarFilas(txn, t, respaldo.tablas[t] ?? [], res);
  });

  return res;
}

/**
 * Combina filas en una tabla (dentro de una transacción): inserta las nuevas y, de las que ya
 * existen, reemplaza solo las que tienen `updated_at` más reciente. Ignora columnas que esta
 * versión de la base no tiene (p. ej. `finca_id` de la nube).
 */
export async function combinarFilas(txn: SQLiteDatabase, t: Tabla, filas: Fila[], res?: ResultadoRestauracion) {
  if (filas.length === 0) return;
  const columnas = (await txn.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);

  for (const fila of filas) {
    const cols = columnas.filter((c) => c in fila);
    const valores = cols.map((c) => fila[c] as string | number | null);
    const actual = await txn.getFirstAsync<{ updated_at: string }>(`SELECT updated_at FROM ${t} WHERE id = ?`, fila.id);
    if (!actual) {
      await txn.runAsync(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, valores);
      if (res) res.nuevos++;
    } else if (fila.updated_at > actual.updated_at) {
      const set = cols.filter((c) => c !== 'id');
      await txn.runAsync(`UPDATE ${t} SET ${set.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [
        ...set.map((c) => fila[c] as string | number | null),
        fila.id,
      ]);
      if (res) res.actualizados++;
    } else if (res) {
      res.sinCambios++;
    }
  }
}

/* ---------- Configuración local ---------- */

export async function getConfig(db: SQLiteDatabase, clave: string) {
  return (await db.getFirstAsync<{ valor: string | null }>('SELECT valor FROM config WHERE clave = ?', clave))?.valor ?? null;
}

export async function setConfig(db: SQLiteDatabase, clave: string, valor: string) {
  await db.runAsync(
    'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    clave,
    valor
  );
}

export const CONFIG_ULTIMO_RESPALDO = 'ultimo_respaldo';
/** Días sin respaldo externo a partir de los cuales se muestra el aviso. */
export const DIAS_AVISO_RESPALDO = 7;

/** Nombre de la finca (se muestra en Inicio). */
export const CONFIG_NOMBRE_FINCA = 'nombre_finca';
