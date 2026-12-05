import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { moverMes, precioEn, rangoMes, type Mes, type TipoFinanza } from '@/lib/finanzas';

/**
 * Finanzas de la finca.
 *
 * Ingresos:
 *  - Leche: se CALCULA (litros vendibles × precio vigente ese día). La leche de vacas en retiro
 *    sanitario ese día no se cuenta, porque no se puede vender.
 *  - Venta de animales: viene de Movimientos (tipo venta).
 *  - Otros: registros manuales (tabla finanzas, tipo ingreso).
 * Gastos:
 *  - Registros manuales (tabla finanzas, tipo gasto).
 *  - Compra de animales: viene de Movimientos (tipo compra).
 */

const now = () => new Date().toISOString();
const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

export type Transaccion = {
  id: string;
  fecha: string;
  tipo: TipoFinanza;
  categoria: string;
  monto: number;
  descripcion: string | null;
  created_at: string;
};

export type TransaccionInput = Pick<Transaccion, 'fecha' | 'tipo' | 'categoria' | 'monto' | 'descripcion'>;

export async function crearTransaccion(db: SQLiteDatabase, t: TransaccionInput) {
  const id = randomUUID();
  const ts = now();
  await db.runAsync(
    `INSERT INTO finanzas (id, fecha, tipo, categoria, monto, descripcion, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    t.fecha,
    t.tipo,
    t.categoria,
    t.monto,
    clean(t.descripcion),
    ts,
    ts
  );
  return id;
}

export async function actualizarTransaccion(db: SQLiteDatabase, id: string, t: TransaccionInput) {
  await db.runAsync(
    `UPDATE finanzas SET fecha = ?, tipo = ?, categoria = ?, monto = ?, descripcion = ?, updated_at = ?
     WHERE id = ?`,
    t.fecha,
    t.tipo,
    t.categoria,
    t.monto,
    clean(t.descripcion),
    now(),
    id
  );
}

export async function eliminarTransaccion(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.runAsync('UPDATE finanzas SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

export async function obtenerTransaccion(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<Transaccion>('SELECT * FROM finanzas WHERE id = ? AND deleted_at IS NULL', id);
}

export async function transaccionesMes(db: SQLiteDatabase, m: Mes) {
  const { desde, hasta } = rangoMes(m);
  return db.getAllAsync<Transaccion>(
    `SELECT * FROM finanzas WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?
     ORDER BY fecha DESC, created_at DESC`,
    desde,
    hasta
  );
}

/** Categorías usadas antes (para sugerirlas primero). */
export async function categoriasUsadas(db: SQLiteDatabase, tipo: TipoFinanza) {
  const rows = await db.getAllAsync<{ categoria: string }>(
    `SELECT categoria FROM finanzas WHERE deleted_at IS NULL AND tipo = ?
     GROUP BY categoria ORDER BY COUNT(*) DESC LIMIT 12`,
    tipo
  );
  return rows.map((r) => r.categoria);
}

/* ---------- Precio de la leche ---------- */

export type PrecioLeche = { id: string; desde: string; precio: number };

export async function preciosLeche(db: SQLiteDatabase) {
  return db.getAllAsync<PrecioLeche>(
    'SELECT id, desde, precio FROM precios_leche WHERE deleted_at IS NULL ORDER BY desde DESC'
  );
}

/** Fija el precio desde una fecha. Si ya había uno con esa misma fecha, lo reemplaza. */
export async function fijarPrecioLeche(db: SQLiteDatabase, desde: string, precio: number) {
  const ts = now();
  const prev = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM precios_leche WHERE desde = ? AND deleted_at IS NULL',
    desde
  );
  if (prev) {
    await db.runAsync('UPDATE precios_leche SET precio = ?, updated_at = ? WHERE id = ?', precio, ts, prev.id);
  } else {
    await db.runAsync(
      'INSERT INTO precios_leche (id, desde, precio, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      randomUUID(),
      desde,
      precio,
      ts,
      ts
    );
  }
}

export async function eliminarPrecioLeche(db: SQLiteDatabase, id: string) {
  const ts = now();
  await db.runAsync('UPDATE precios_leche SET deleted_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

/* ---------- Resumen del mes ---------- */

export type ResumenMes = {
  mes: Mes;
  leche: {
    litros: number;
    /** Litros de vacas en retiro sanitario (no vendibles). */
    descartados: number;
    valor: number;
    /** Hay días con leche pero sin precio registrado. */
    sinPrecio: boolean;
  };
  ventasAnimales: { total: number; animales: number };
  comprasAnimales: { total: number; animales: number };
  otrosIngresos: number;
  gastosManuales: number;
  ingresos: number;
  egresos: number;
  balance: number;
  /** Gastos de operación (sin compra de animales) ÷ litros producidos. */
  costoPorLitro: number | null;
  gastosPorCategoria: { categoria: string; total: number }[];
  ingresosPorFuente: { fuente: string; total: number }[];
};

export async function resumenMes(db: SQLiteDatabase, m: Mes): Promise<ResumenMes> {
  const { desde, hasta } = rangoMes(m);

  // Leche por día, separando la de vacas en retiro de leche ese día.
  const dias = await db.getAllAsync<{ fecha: string; litros: number; descartados: number }>(
    `SELECT o.fecha, SUM(o.litros) AS litros,
       SUM(CASE WHEN o.animal_id IS NOT NULL AND EXISTS (
         SELECT 1 FROM sanidad_animales sa
         JOIN sanidad_eventos e ON e.id = sa.evento_id
         WHERE sa.animal_id = o.animal_id AND sa.deleted_at IS NULL AND e.deleted_at IS NULL
           AND e.retiro_leche_dias > 0
           AND o.fecha >= e.fecha AND o.fecha < date(e.fecha, '+' || e.retiro_leche_dias || ' days')
       ) THEN o.litros ELSE 0 END) AS descartados
     FROM ordenos o
     WHERE o.deleted_at IS NULL AND o.fecha BETWEEN ? AND ?
     GROUP BY o.fecha`,
    desde,
    hasta
  );
  const precios = await preciosLeche(db);
  let litros = 0;
  let descartados = 0;
  let valor = 0;
  let sinPrecio = false;
  for (const d of dias) {
    litros += d.litros;
    descartados += d.descartados;
    const p = precioEn(precios, d.fecha);
    if (p === null) sinPrecio = true;
    else valor += (d.litros - d.descartados) * p;
  }

  const mov = await db.getAllAsync<{ tipo: string; total: number | null; n: number }>(
    `SELECT tipo, SUM(precio) AS total, COUNT(*) AS n FROM movimientos
     WHERE deleted_at IS NULL AND tipo IN ('venta', 'compra') AND fecha BETWEEN ? AND ?
     GROUP BY tipo`,
    desde,
    hasta
  );
  const ventas = mov.find((x) => x.tipo === 'venta');
  const compras = mov.find((x) => x.tipo === 'compra');

  const manual = await db.getAllAsync<{ tipo: TipoFinanza; categoria: string; total: number }>(
    `SELECT tipo, categoria, SUM(monto) AS total FROM finanzas
     WHERE deleted_at IS NULL AND fecha BETWEEN ? AND ?
     GROUP BY tipo, categoria`,
    desde,
    hasta
  );
  const gastosCat = manual.filter((x) => x.tipo === 'gasto');
  const ingresosCat = manual.filter((x) => x.tipo === 'ingreso');
  const gastosManuales = gastosCat.reduce((s, x) => s + x.total, 0);
  const otrosIngresos = ingresosCat.reduce((s, x) => s + x.total, 0);

  const ventasTotal = ventas?.total ?? 0;
  const comprasTotal = compras?.total ?? 0;
  const ingresos = Math.round(valor) + ventasTotal + otrosIngresos;
  const egresos = gastosManuales + comprasTotal;

  const gastosPorCategoria = [
    ...gastosCat.map((x) => ({ categoria: x.categoria, total: x.total })),
    ...(comprasTotal ? [{ categoria: 'Compra de animales', total: comprasTotal }] : []),
  ].sort((a, b) => b.total - a.total);

  const ingresosPorFuente = [
    ...(valor ? [{ fuente: 'Leche', total: Math.round(valor) }] : []),
    ...(ventasTotal ? [{ fuente: 'Venta de animales', total: ventasTotal }] : []),
    ...ingresosCat.map((x) => ({ fuente: x.categoria, total: x.total })),
  ].sort((a, b) => b.total - a.total);

  return {
    mes: m,
    leche: { litros, descartados, valor: Math.round(valor), sinPrecio },
    ventasAnimales: { total: ventasTotal, animales: ventas?.n ?? 0 },
    comprasAnimales: { total: comprasTotal, animales: compras?.n ?? 0 },
    otrosIngresos,
    gastosManuales,
    ingresos,
    egresos,
    balance: ingresos - egresos,
    costoPorLitro: litros > 0 && gastosManuales > 0 ? Math.round(gastosManuales / litros) : null,
    gastosPorCategoria,
    ingresosPorFuente,
  };
}

/** Resúmenes de los últimos `n` meses terminando en `hasta` (del más viejo al más nuevo). */
export async function historialMeses(db: SQLiteDatabase, hasta: Mes, n = 6) {
  const out: ResumenMes[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(await resumenMes(db, moverMes(hasta, -i)));
  return out;
}
