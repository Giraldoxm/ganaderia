import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { crearAnimal, type Animal, type AnimalInput } from '@/db/animales';
import { nombreCanonico } from '@/db/potreros';
import type { TipoMovimiento } from '@/lib/movimientos';

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export type Movimiento = {
  id: string;
  lote_id: string;
  animal_id: string;
  fecha: string;
  tipo: TipoMovimiento;
  precio: number | null;
  peso_kg: number | null;
  contraparte: string | null;
  causa: string | null;
  potrero_origen: string | null;
  potrero_destino: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
};

type Txn = SQLiteDatabase;

async function insertar(
  txn: Txn,
  m: Omit<Movimiento, 'id' | 'created_at' | 'updated_at'>,
  ts: string
) {
  await txn.runAsync(
    `INSERT INTO movimientos
      (id, lote_id, animal_id, fecha, tipo, precio, peso_kg, contraparte, causa,
       potrero_origen, potrero_destino, notas, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    m.lote_id,
    m.animal_id,
    m.fecha,
    m.tipo,
    m.precio,
    m.peso_kg,
    clean(m.contraparte),
    clean(m.causa),
    m.potrero_origen,
    m.potrero_destino,
    clean(m.notas),
    ts,
    ts
  );
}

/** Registra (o actualiza) un pesaje de ese día, para que el peso de venta/compra cuente en la ganancia diaria. */
async function pesajeDelDia(txn: Txn, animalId: string, fecha: string, peso: number, tipo: 'venta' | 'control', ts: string) {
  const prev = await txn.getFirstAsync<{ id: string }>(
    'SELECT id FROM pesajes WHERE animal_id = ? AND fecha = ? AND deleted_at IS NULL',
    animalId,
    fecha
  );
  if (prev) {
    await txn.runAsync('UPDATE pesajes SET peso_kg = ?, updated_at = ? WHERE id = ?', peso, ts, prev.id);
  } else {
    await txn.runAsync(
      `INSERT INTO pesajes (id, animal_id, fecha, peso_kg, tipo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      animalId,
      fecha,
      peso,
      tipo,
      ts,
      ts
    );
  }
}

export type VentaInput = {
  fecha: string;
  contraparte: string | null;
  notas: string | null;
  items: { animal_id: string; peso_kg: number | null; precio: number | null }[];
};

/** Venta de uno o varios animales: quedan como "vendido". */
export async function registrarVenta(db: SQLiteDatabase, v: VentaInput) {
  const lote = randomUUID();
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const it of v.items) {
      await insertar(
        txn,
        {
          lote_id: lote,
          animal_id: it.animal_id,
          fecha: v.fecha,
          tipo: 'venta',
          precio: it.precio,
          peso_kg: it.peso_kg,
          contraparte: v.contraparte,
          causa: null,
          potrero_origen: null,
          potrero_destino: null,
          notas: v.notas,
        },
        ts
      );
      await txn.runAsync("UPDATE animales SET estado = 'vendido', updated_at = ? WHERE id = ?", ts, it.animal_id);
      if (it.peso_kg) await pesajeDelDia(txn, it.animal_id, v.fecha, it.peso_kg, 'venta', ts);
    }
  });
  return lote;
}

export async function registrarMuerte(
  db: SQLiteDatabase,
  m: { animal_id: string; fecha: string; causa: string | null; notas: string | null }
) {
  const lote = randomUUID();
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    await insertar(
      txn,
      {
        lote_id: lote,
        animal_id: m.animal_id,
        fecha: m.fecha,
        tipo: 'muerte',
        precio: null,
        peso_kg: null,
        contraparte: null,
        causa: m.causa,
        potrero_origen: null,
        potrero_destino: null,
        notas: m.notas,
      },
      ts
    );
    await txn.runAsync("UPDATE animales SET estado = 'muerto', updated_at = ? WHERE id = ?", ts, m.animal_id);
  });
  return lote;
}

export async function registrarTraslado(
  db: SQLiteDatabase,
  t: { fecha: string; animal_ids: string[]; destino: string; notas: string | null }
) {
  const lote = randomUUID();
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    // Si el potrero tiene ficha, usar su nombre tal como está escrito allí.
    const destino = await nombreCanonico(txn, t.destino);
    for (const id of t.animal_ids) {
      const a = await txn.getFirstAsync<{ potrero: string | null }>('SELECT potrero FROM animales WHERE id = ?', id);
      await insertar(
        txn,
        {
          lote_id: lote,
          animal_id: id,
          fecha: t.fecha,
          tipo: 'traslado',
          precio: null,
          peso_kg: null,
          contraparte: null,
          causa: null,
          potrero_origen: a?.potrero ?? null,
          potrero_destino: destino,
          notas: t.notas,
        },
        ts
      );
      await txn.runAsync('UPDATE animales SET potrero = ?, updated_at = ? WHERE id = ?', destino, ts, id);
    }
  });
  return lote;
}

export type CompraInput = {
  /** Para agrupar varios animales de la misma compra. */
  lote_id?: string;
  fecha: string;
  contraparte: string | null;
  precio: number | null;
  peso_kg: number | null;
  notas: string | null;
  animal: AnimalInput;
};

/** Compra: crea el animal (origen "comprado") y registra precio y peso. Devuelve lote e id del animal. */
export async function registrarCompra(db: SQLiteDatabase, c: CompraInput) {
  const lote = c.lote_id ?? randomUUID();
  const ts = now();
  let animalId = '';
  await db.withExclusiveTransactionAsync(async (txn) => {
    animalId = await crearAnimal(txn, { ...c.animal, origen: 'comprado', estado: 'activo' });
    await insertar(
      txn,
      {
        lote_id: lote,
        animal_id: animalId,
        fecha: c.fecha,
        tipo: 'compra',
        precio: c.precio,
        peso_kg: c.peso_kg,
        contraparte: c.contraparte,
        causa: null,
        potrero_origen: null,
        potrero_destino: null,
        notas: c.notas,
      },
      ts
    );
    if (c.peso_kg) await pesajeDelDia(txn, animalId, c.fecha, c.peso_kg, 'control', ts);
  });
  return { lote, animalId };
}

/**
 * Elimina un movimiento completo (todo el lote) y deshace su efecto cuando es seguro:
 * - venta/muerte: el animal vuelve a "activo" si sigue en ese estado.
 * - traslado: vuelve al potrero de origen si sigue en el de destino.
 * - compra: el animal NO se borra (se elimina desde su ficha si hace falta).
 */
export async function eliminarLote(db: SQLiteDatabase, loteId: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const movs = await txn.getAllAsync<Movimiento>(
      'SELECT * FROM movimientos WHERE lote_id = ? AND deleted_at IS NULL',
      loteId
    );
    for (const m of movs) {
      await txn.runAsync('UPDATE movimientos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, m.id);
      if (m.tipo === 'venta' || m.tipo === 'muerte') {
        await txn.runAsync(
          "UPDATE animales SET estado = 'activo', updated_at = ? WHERE id = ? AND estado = ?",
          ts,
          m.animal_id,
          m.tipo === 'venta' ? 'vendido' : 'muerto'
        );
      } else if (m.tipo === 'traslado') {
        await txn.runAsync(
          'UPDATE animales SET potrero = ?, updated_at = ? WHERE id = ? AND potrero IS ?',
          m.potrero_origen,
          ts,
          m.animal_id,
          m.potrero_destino
        );
      }
    }
  });
}

export type LoteResumen = {
  lote_id: string;
  tipo: TipoMovimiento;
  fecha: string;
  animales: number;
  total: number | null;
  peso_total: number | null;
  contraparte: string | null;
  causa: string | null;
  potrero_destino: string | null;
  primer_arete: string;
};

export async function listarLotes(db: SQLiteDatabase, filtro: { tipo?: TipoMovimiento | null; limite?: number } = {}) {
  return db.getAllAsync<LoteResumen>(
    `SELECT m.lote_id, m.tipo, MAX(m.fecha) AS fecha, COUNT(*) AS animales,
            SUM(m.precio) AS total, SUM(m.peso_kg) AS peso_total,
            MAX(m.contraparte) AS contraparte, MAX(m.causa) AS causa, MAX(m.potrero_destino) AS potrero_destino,
            MIN(a.arete) AS primer_arete
     FROM movimientos m JOIN animales a ON a.id = m.animal_id
     WHERE m.deleted_at IS NULL ${filtro.tipo ? 'AND m.tipo = ?' : ''}
     GROUP BY m.lote_id
     ORDER BY MAX(m.fecha) DESC, MAX(m.created_at) DESC
     LIMIT ?`,
    filtro.tipo ? [filtro.tipo, filtro.limite ?? 100] : [filtro.limite ?? 100]
  );
}

export type MovimientoDetalle = Movimiento & Pick<Animal, 'arete' | 'nombre' | 'sexo' | 'categoria'>;

export async function obtenerLote(db: SQLiteDatabase, loteId: string) {
  return db.getAllAsync<MovimientoDetalle>(
    `SELECT m.*, a.arete, a.nombre, a.sexo, a.categoria
     FROM movimientos m JOIN animales a ON a.id = m.animal_id
     WHERE m.lote_id = ? AND m.deleted_at IS NULL
     ORDER BY CAST(a.arete AS INTEGER) = 0, CAST(a.arete AS INTEGER), a.arete`,
    loteId
  );
}

export async function movimientosDeAnimal(db: SQLiteDatabase, animalId: string) {
  return db.getAllAsync<Movimiento>(
    'SELECT * FROM movimientos WHERE animal_id = ? AND deleted_at IS NULL ORDER BY fecha DESC, created_at DESC',
    animalId
  );
}

export type ResumenAnio = {
  ventas: { animales: number; total: number };
  compras: { animales: number; total: number };
  muertes: number;
};

export async function resumenAnio(db: SQLiteDatabase, anio: number): Promise<ResumenAnio> {
  const rows = await db.getAllAsync<{ tipo: TipoMovimiento; n: number; total: number | null }>(
    `SELECT tipo, COUNT(*) AS n, SUM(precio) AS total FROM movimientos
     WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?
     GROUP BY tipo`,
    `${anio}-01-01`,
    `${anio}-12-31`
  );
  const get = (t: TipoMovimiento) => rows.find((r) => r.tipo === t);
  return {
    ventas: { animales: get('venta')?.n ?? 0, total: get('venta')?.total ?? 0 },
    compras: { animales: get('compra')?.n ?? 0, total: get('compra')?.total ?? 0 },
    muertes: get('muerte')?.n ?? 0,
  };
}

/** Potreros para sugerir: primero los que tienen ficha, luego los más usados en animales y traslados. */
export async function potrerosConocidos(db: SQLiteDatabase) {
  const [registrados, usados] = await Promise.all([
    db.getAllAsync<{ nombre: string }>('SELECT nombre FROM potreros WHERE deleted_at IS NULL ORDER BY nombre COLLATE NOCASE'),
    db.getAllAsync<{ potrero: string }>(
      `SELECT MIN(potrero) AS potrero FROM (
         SELECT TRIM(potrero) AS potrero FROM animales WHERE deleted_at IS NULL AND potrero IS NOT NULL AND TRIM(potrero) <> ''
         UNION ALL
         SELECT TRIM(potrero_destino) FROM movimientos WHERE deleted_at IS NULL AND potrero_destino IS NOT NULL
       ) GROUP BY LOWER(potrero) ORDER BY COUNT(*) DESC LIMIT 12`
    ),
  ]);
  const vistos = new Set<string>();
  const res: string[] = [];
  for (const n of [...registrados.map((r) => r.nombre), ...usados.map((r) => r.potrero)]) {
    if (vistos.has(n.toLowerCase())) continue;
    vistos.add(n.toLowerCase());
    res.push(n);
  }
  return res;
}

/** Compradores/vendedores usados antes. */
export async function contrapartesConocidas(db: SQLiteDatabase, tipo: 'venta' | 'compra') {
  const rows = await db.getAllAsync<{ contraparte: string }>(
    `SELECT contraparte FROM movimientos
     WHERE deleted_at IS NULL AND tipo = ? AND contraparte IS NOT NULL
     GROUP BY contraparte ORDER BY MAX(fecha) DESC LIMIT 6`,
    tipo
  );
  return rows.map((r) => r.contraparte);
}
