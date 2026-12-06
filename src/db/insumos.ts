import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { crearTransaccion, eliminarTransaccion } from '@/db/finanzas';
import { today } from '@/lib/domain';
import {
  categoriaInsumo,
  nivelStock,
  porVencer,
  resumirStock,
  type CategoriaInsumo,
  type Lote,
  type MovInsumo,
  type NivelStock,
  type ResumenStock,
  type TipoMovInsumo,
} from '@/lib/insumos';

/**
 * Insumos: inventario de vacunas, medicamentos, alimento, sal, fertilizantes y pajillas.
 *
 * El stock nunca se guarda: es la suma de los movimientos (entradas − salidas ± ajustes).
 * - Entrada: compra. Si tiene valor, crea el gasto en Finanzas.
 * - Salida: uso manual, o automático al registrar sanidad o una inseminación (origen + origen_id).
 * - Ajuste: conteo físico; guarda la diferencia con el stock calculado.
 */

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export type Insumo = {
  id: string;
  nombre: string;
  categoria: CategoriaInsumo;
  unidad: string;
  stock_minimo: number | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
};

export type InsumoInput = Pick<Insumo, 'nombre' | 'categoria' | 'unidad' | 'stock_minimo' | 'notas'>;

export type OrigenMov = 'manual' | 'sanidad' | 'reproduccion';

export type MovimientoInsumo = MovInsumo & {
  insumo_id: string;
  origen: OrigenMov;
  origen_id: string | null;
  finanza_id: string | null;
  notas: string | null;
};

export class InsumoDuplicadoError extends Error {
  constructor(nombre: string) {
    super(`Ya existe un insumo llamado ${nombre}`);
  }
}

async function assertNombreLibre(db: SQLiteDatabase, nombre: string, exceptId?: string) {
  const r = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM insumos WHERE deleted_at IS NULL AND nombre = ? COLLATE NOCASE AND id IS NOT ?',
    nombre,
    exceptId ?? null
  );
  if (r) throw new InsumoDuplicadoError(nombre);
}

function normalizar(i: InsumoInput): InsumoInput {
  return { ...i, nombre: i.nombre.trim(), unidad: i.unidad.trim() || 'unidad', notas: clean(i.notas) };
}

export async function crearInsumo(db: SQLiteDatabase, input: InsumoInput) {
  const i = normalizar(input);
  await assertNombreLibre(db, i.nombre);
  const id = randomUUID();
  const ts = now();
  await db.runAsync(
    `INSERT INTO insumos (id, nombre, categoria, unidad, stock_minimo, notas, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    i.nombre,
    i.categoria,
    i.unidad,
    i.stock_minimo,
    i.notas,
    ts,
    ts
  );
  return id;
}

export async function actualizarInsumo(db: SQLiteDatabase, id: string, input: InsumoInput) {
  const i = normalizar(input);
  await assertNombreLibre(db, i.nombre, id);
  await db.runAsync(
    `UPDATE insumos SET nombre = ?, categoria = ?, unidad = ?, stock_minimo = ?, notas = ?, updated_at = ? WHERE id = ?`,
    i.nombre,
    i.categoria,
    i.unidad,
    i.stock_minimo,
    i.notas,
    now(),
    id
  );
}

/** Borrado lógico del insumo. Sus movimientos y los gastos en Finanzas se conservan. */
export async function eliminarInsumo(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.runAsync('UPDATE insumos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

export async function obtenerInsumo(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<Insumo>('SELECT * FROM insumos WHERE id = ? AND deleted_at IS NULL', id);
}

/* ---------- Movimientos ---------- */

async function insertarMov(
  txn: SQLiteDatabase,
  m: {
    insumo_id: string;
    fecha: string;
    tipo: TipoMovInsumo;
    cantidad: number;
    costo?: number | null;
    vencimiento?: string | null;
    origen?: OrigenMov;
    origen_id?: string | null;
    finanza_id?: string | null;
    notas?: string | null;
  }
) {
  const id = randomUUID();
  const ts = now();
  await txn.runAsync(
    `INSERT INTO insumo_movimientos
      (id, insumo_id, fecha, tipo, cantidad, costo, vencimiento, origen, origen_id, finanza_id, notas, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    m.insumo_id,
    m.fecha,
    m.tipo,
    m.cantidad,
    m.costo ?? null,
    m.vencimiento ?? null,
    m.origen ?? 'manual',
    m.origen_id ?? null,
    m.finanza_id ?? null,
    clean(m.notas),
    ts,
    ts
  );
  return id;
}

export type EntradaInput = {
  insumo_id: string;
  fecha: string;
  cantidad: number;
  /** Valor total pagado. */
  costo: number | null;
  vencimiento: string | null;
  notas: string | null;
};

/** Compra o entrada de un insumo. Si tiene valor, crea el gasto en Finanzas. */
export async function registrarEntrada(db: SQLiteDatabase, e: EntradaInput) {
  let id = '';
  await db.withExclusiveTransactionAsync(async (txn) => {
    const ins = await txn.getFirstAsync<Insumo>('SELECT * FROM insumos WHERE id = ?', e.insumo_id);
    let finanzaId: string | null = null;
    if (e.costo && ins) {
      finanzaId = await crearTransaccion(txn, {
        fecha: e.fecha,
        tipo: 'gasto',
        categoria: categoriaInsumo(ins.categoria).categoriaGasto,
        monto: e.costo,
        descripcion: `Compra de ${ins.nombre} · ${e.cantidad.toLocaleString('es-CO')} ${ins.unidad}`,
      });
    }
    id = await insertarMov(txn, { ...e, tipo: 'entrada', finanza_id: finanzaId });
  });
  return id;
}

/** Uso manual (alimento, sal, un frasco que se dañó…). */
export async function registrarSalida(
  db: SQLiteDatabase,
  s: { insumo_id: string; fecha: string; cantidad: number; notas: string | null }
) {
  return insertarMov(db, { ...s, tipo: 'salida' });
}

/** Conteo físico: deja el stock en `conteo` registrando la diferencia. Devuelve la diferencia (0 si no cambió). */
export async function ajustarStock(
  db: SQLiteDatabase,
  a: { insumo_id: string; fecha: string; conteo: number; notas: string | null }
) {
  let diferencia = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const { stock } = resumirStock(await movsDe(txn, a.insumo_id));
    diferencia = Math.round((a.conteo - stock) * 1000) / 1000;
    if (diferencia !== 0) await insertarMov(txn, { insumo_id: a.insumo_id, fecha: a.fecha, tipo: 'ajuste', cantidad: diferencia, notas: a.notas });
  });
  return diferencia;
}

export type ConsumoInput = { insumo_id: string; cantidad: number };

/**
 * Descuenta un insumo usado en otro registro (sanidad, inseminación). Se llama DENTRO de la transacción
 * de ese registro, para que se guarden juntos.
 */
export async function consumirInsumo(
  txn: SQLiteDatabase,
  c: ConsumoInput & { fecha: string; origen: Exclude<OrigenMov, 'manual'>; origen_id: string; notas?: string | null }
) {
  if (!(c.cantidad > 0)) return null;
  return insertarMov(txn, { ...c, tipo: 'salida' });
}

/** Anula los consumos de un registro que se eliminó (el insumo vuelve al inventario). */
export async function anularConsumos(txn: SQLiteDatabase, origen: Exclude<OrigenMov, 'manual'>, origenId: string) {
  const ts = now();
  await txn.runAsync(
    `UPDATE insumo_movimientos SET deleted_at = ?, updated_at = ?
     WHERE origen = ? AND origen_id = ? AND deleted_at IS NULL`,
    ts,
    ts,
    origen,
    origenId
  );
}

/** Elimina un movimiento manual (y el gasto de la compra, si lo tenía). Los automáticos se quitan desde su registro. */
export async function eliminarMovimientoInsumo(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.withExclusiveTransactionAsync(async (txn) => {
    const m = await txn.getFirstAsync<MovimientoInsumo>('SELECT * FROM insumo_movimientos WHERE id = ?', id);
    if (!m || m.origen !== 'manual') return;
    await txn.runAsync('UPDATE insumo_movimientos SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
    if (m.finanza_id) await eliminarTransaccion(txn, m.finanza_id);
  });
}

async function movsDe(db: SQLiteDatabase, insumoId: string) {
  return db.getAllAsync<MovimientoInsumo>(
    'SELECT * FROM insumo_movimientos WHERE insumo_id = ? AND deleted_at IS NULL',
    insumoId
  );
}

export type MovimientoDetalle = MovimientoInsumo & {
  /** Texto del registro que lo originó: "Vacuna Aftosa · 12 animales", "IA a la 104". */
  detalle_origen: string | null;
};

/** Historial del insumo, del más reciente al más antiguo. */
export async function movimientosDeInsumo(db: SQLiteDatabase, insumoId: string, limite = 60) {
  return db.getAllAsync<MovimientoDetalle>(
    `SELECT m.*,
       CASE m.origen
         WHEN 'sanidad' THEN (
           SELECT e.producto || ' · ' || (SELECT COUNT(*) FROM sanidad_animales sa WHERE sa.evento_id = e.id AND sa.deleted_at IS NULL) || ' animal(es)'
           FROM sanidad_eventos e WHERE e.id = m.origen_id)
         WHEN 'reproduccion' THEN (
           SELECT 'Inseminación a la ' || a.arete FROM reproduccion_eventos r JOIN animales a ON a.id = r.animal_id
           WHERE r.id = m.origen_id)
       END AS detalle_origen
     FROM insumo_movimientos m
     WHERE m.insumo_id = ? AND m.deleted_at IS NULL
     ORDER BY m.fecha DESC, m.created_at DESC
     LIMIT ?`,
    insumoId,
    limite
  );
}

/* ---------- Resumen ---------- */

export type InsumoResumen = Insumo &
  ResumenStock & {
    nivel: NivelStock;
    /** Lotes con existencias que vencen dentro del aviso o ya vencieron. */
    lotesPorVencer: Lote[];
  };

function resumir(i: Insumo, movs: MovInsumo[], hoy: string): InsumoResumen {
  const r = resumirStock(movs);
  return {
    ...i,
    ...r,
    nivel: nivelStock(r.stock, i.stock_minimo),
    lotesPorVencer: r.lotes.filter((l) => porVencer(l.vencimiento, hoy)),
  };
}

export async function listarInsumos(db: SQLiteDatabase, hoy = today()): Promise<InsumoResumen[]> {
  const [insumos, movs] = await Promise.all([
    db.getAllAsync<Insumo>('SELECT * FROM insumos WHERE deleted_at IS NULL ORDER BY nombre COLLATE NOCASE'),
    db.getAllAsync<MovimientoInsumo>(
      `SELECT m.* FROM insumo_movimientos m JOIN insumos i ON i.id = m.insumo_id
       WHERE m.deleted_at IS NULL AND i.deleted_at IS NULL`
    ),
  ]);
  const porInsumo = new Map<string, MovInsumo[]>();
  for (const m of movs) porInsumo.set(m.insumo_id, [...(porInsumo.get(m.insumo_id) ?? []), m]);
  return insumos.map((i) => resumir(i, porInsumo.get(i.id) ?? [], hoy));
}

export async function resumenInsumo(db: SQLiteDatabase, id: string, hoy = today()) {
  const i = await obtenerInsumo(db, id);
  if (!i) return null;
  return resumir(i, await movsDe(db, id), hoy);
}

/** Insumos de ciertas categorías (para elegir qué descontar en Sanidad o Reproducción). */
export async function insumosPara(db: SQLiteDatabase, categorias: CategoriaInsumo[]) {
  return (await listarInsumos(db)).filter((i) => categorias.includes(i.categoria));
}

/** Insumos que hay que comprar (solo los que tienen stock mínimo) o con lotes por vencer. */
export function alertasInsumos(lista: InsumoResumen[]) {
  return {
    bajos: lista.filter((i) => i.stock_minimo !== null && i.nivel !== 'ok'),
    porVencer: lista.filter((i) => i.lotesPorVencer.length > 0),
  };
}
