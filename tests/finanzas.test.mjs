import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const F = await import('@/db/finanzas');
const L = await import('@/db/leche');
const M = await import('@/db/movimientos');
const S = await import('@/db/sanidad');
const B = await import('@/db/respaldo');
const { precioEn, moverMes, rangoMes, nombreMes } = await import('@/lib/finanzas');

const OCT = { anio: 2026, mes: 10 };

test('utilidades de meses y precios', () => {
  assert.deepEqual(rangoMes({ anio: 2026, mes: 2 }), { desde: '2026-02-01', hasta: '2026-02-28' });
  assert.deepEqual(moverMes({ anio: 2026, mes: 1 }, -1), { anio: 2025, mes: 12 });
  assert.deepEqual(moverMes({ anio: 2026, mes: 12 }, 1), { anio: 2027, mes: 1 });
  assert.equal(nombreMes(OCT), 'octubre 2026');
  const h = [
    { desde: '2026-10-16', precio: 1800 },
    { desde: '2026-10-01', precio: 1500 },
  ];
  assert.equal(precioEn(h, '2026-09-30'), null);
  assert.equal(precioEn(h, '2026-10-01'), 1500);
  assert.equal(precioEn(h, '2026-10-15'), 1500);
  assert.equal(precioEn(h, '2026-10-16'), 1800);
});

test('resumen del mes: leche con cambio de precio, retiro, movimientos y gastos', async () => {
  const db = await nuevaDb();
  const va = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '1', sexo: 'H', categoria: 'vaca' });
  const vb = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '2', sexo: 'H', categoria: 'vaca' });

  await F.fijarPrecioLeche(db, '2026-10-01', 1500);
  await F.fijarPrecioLeche(db, '2026-10-16', 1800);

  // 10 oct: 10 L cada vaca; la vaca B está en retiro (tratamiento del 8 oct, 5 días) → sus 10 L no se venden
  await S.crearEvento(
    db,
    { fecha: '2026-10-08', tipo: 'tratamiento', producto: 'Oxitetraciclina', dosis: null, motivo: null, retiro_leche_dias: 5, retiro_carne_dias: 0, proxima_fecha: null, notas: null },
    [vb]
  );
  await L.guardarOrdeno(db, '2026-10-10', 'unico', { modo: 'vaca', litrosPorVaca: { [va]: 10, [vb]: 10 } });
  // 13 oct: el retiro ya terminó (8 + 5 = 13 es el primer día apto) → se vende todo
  await L.guardarOrdeno(db, '2026-10-13', 'unico', { modo: 'vaca', litrosPorVaca: { [vb]: 4 } });
  // 20 oct: total del hato, ya con el precio nuevo
  await L.guardarOrdeno(db, '2026-10-20', 'unico', { modo: 'total', total: 30 });
  // 30 sep: antes del primer precio
  await L.guardarOrdeno(db, '2026-09-30', 'unico', { modo: 'total', total: 8 });

  await M.registrarVenta(db, { fecha: '2026-10-25', contraparte: 'Frigorífico', notas: null, items: [{ animal_id: va, peso_kg: 450, precio: 3_000_000 }] });
  await M.registrarCompra(db, {
    fecha: '2026-10-05', contraparte: 'Vecino', precio: 2_000_000, peso_kg: null, notas: null,
    animal: { ...BASE_ANIMAL, arete: '9', sexo: 'M', categoria: 'novillo' },
  });

  await F.crearTransaccion(db, { fecha: '2026-10-03', tipo: 'gasto', categoria: 'Concentrado y alimento', monto: 200_000, descripcion: ' 10 bultos ' });
  const jornal = await F.crearTransaccion(db, { fecha: '2026-10-15', tipo: 'gasto', categoria: 'Mano de obra', monto: 300_000, descripcion: null });
  await F.crearTransaccion(db, { fecha: '2026-10-18', tipo: 'ingreso', categoria: 'Queso y derivados', monto: 50_000, descripcion: null });
  await F.crearTransaccion(db, { fecha: '2026-11-01', tipo: 'gasto', categoria: 'Mano de obra', monto: 999, descripcion: null }); // otro mes

  const r = await F.resumenMes(db, OCT);
  assert.equal(r.leche.litros, 54);
  assert.equal(r.leche.descartados, 10);
  assert.equal(r.leche.valor, 10 * 1500 + 4 * 1500 + 30 * 1800); // 75.000
  assert.equal(r.leche.sinPrecio, false);
  assert.deepEqual(r.ventasAnimales, { total: 3_000_000, animales: 1 });
  assert.deepEqual(r.comprasAnimales, { total: 2_000_000, animales: 1 });
  assert.equal(r.gastosManuales, 500_000);
  assert.equal(r.otrosIngresos, 50_000);
  assert.equal(r.ingresos, 75_000 + 3_000_000 + 50_000);
  assert.equal(r.egresos, 2_500_000);
  assert.equal(r.balance, 3_125_000 - 2_500_000);
  assert.equal(r.costoPorLitro, Math.round(500_000 / 54));
  assert.deepEqual(r.gastosPorCategoria.map((g) => g.categoria), ['Compra de animales', 'Mano de obra', 'Concentrado y alimento']);
  assert.deepEqual(r.ingresosPorFuente.map((g) => g.fuente), ['Venta de animales', 'Leche', 'Queso y derivados']);

  // Septiembre: hay leche sin precio → se avisa y no suma
  const sep = await F.resumenMes(db, { anio: 2026, mes: 9 });
  assert.equal(sep.leche.sinPrecio, true);
  assert.equal(sep.leche.valor, 0);
  assert.equal(sep.costoPorLitro, null);

  // Historial de 3 meses, del más viejo al más nuevo
  const h = await F.historialMeses(db, OCT, 3);
  assert.deepEqual(h.map((x) => x.mes.mes), [8, 9, 10]);
  assert.equal(h[2].balance, r.balance);

  // Lista del mes, editar y eliminar
  assert.equal((await F.transaccionesMes(db, OCT)).length, 3);
  assert.equal((await F.transaccionesMes(db, OCT)).find((t) => t.categoria === 'Concentrado y alimento').descripcion, '10 bultos');
  await F.actualizarTransaccion(db, jornal, { fecha: '2026-10-15', tipo: 'gasto', categoria: 'Mano de obra', monto: 400_000, descripcion: 'Pedro' });
  assert.equal((await F.resumenMes(db, OCT)).gastosManuales, 600_000);
  await F.eliminarTransaccion(db, jornal);
  assert.equal((await F.resumenMes(db, OCT)).gastosManuales, 200_000);
  assert.deepEqual(await F.categoriasUsadas(db, 'ingreso'), ['Queso y derivados']);

  // Un monto de 0 lo rechaza la base de datos
  await assert.rejects(F.crearTransaccion(db, { fecha: '2026-10-01', tipo: 'gasto', categoria: 'X', monto: 0, descripcion: null }));
});

test('precio de la leche: misma fecha reemplaza, eliminar vuelve al anterior', async () => {
  const db = await nuevaDb();
  await F.fijarPrecioLeche(db, '2026-10-01', 1500);
  await F.fijarPrecioLeche(db, '2026-10-01', 1550);
  let p = await F.preciosLeche(db);
  assert.equal(p.length, 1);
  assert.equal(p[0].precio, 1550);
  await F.fijarPrecioLeche(db, '2026-11-01', 1700);
  p = await F.preciosLeche(db);
  assert.deepEqual(p.map((x) => x.precio), [1700, 1550]); // el más reciente primero
  await F.eliminarPrecioLeche(db, p[0].id);
  assert.equal((await F.preciosLeche(db))[0].precio, 1550);
});

test('finanzas viajan en la copia de seguridad', async () => {
  const db = await nuevaDb();
  await F.fijarPrecioLeche(db, '2026-10-01', 1500);
  await F.crearTransaccion(db, { fecha: '2026-10-03', tipo: 'gasto', categoria: 'Sal mineralizada', monto: 80_000, descripcion: null });
  const resp = JSON.parse(JSON.stringify(await B.exportarDatos(db)));
  assert.equal(B.contarRespaldo(resp).finanzas, 1);
  const db2 = await nuevaDb();
  await B.restaurarDatos(db2, B.validarRespaldo(resp));
  assert.equal((await F.resumenMes(db2, OCT)).gastosManuales, 80_000);
  assert.equal((await F.preciosLeche(db2))[0].precio, 1500);
});
