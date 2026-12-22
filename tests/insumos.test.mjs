import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const I = await import('@/db/insumos');
const S = await import('@/db/sanidad');
const R = await import('@/db/reproduccion');
const F = await import('@/db/finanzas');
const B = await import('@/db/respaldo');
const { today, addDays } = await import('@/lib/domain');
const { resumirStock, formatCantidad } = await import('@/lib/insumos');
const { construirAgenda } = await import('@/lib/recordatorios');

const hoy = today();
const d = (n) => addDays(hoy, n);
const vaca = (db, arete) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, sexo: 'H', categoria: 'vaca' });
const insumo = (db, nombre, extra = {}) =>
  I.crearInsumo(db, { nombre, categoria: 'vacuna', unidad: 'dosis', stock_minimo: null, notas: null, ...extra });
const mes = { anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) };

test('stock por lotes: se gasta primero lo que vence antes', () => {
  const m = (id, fecha, tipo, cantidad, extra = {}) => ({ id, fecha, tipo, cantidad, costo: null, vencimiento: null, created_at: fecha, ...extra });
  const r = resumirStock([
    m('a', d(-20), 'entrada', 10, { vencimiento: d(200), costo: 50000 }),
    m('b', d(-10), 'entrada', 10, { vencimiento: d(20), costo: 60000 }),
    m('c', d(-5), 'salida', 12),
    m('d', d(-1), 'ajuste', 3),
  ]);
  assert.equal(r.stock, 11);
  // El lote b (vence antes) se agotó; del lote a quedan 8; el ajuste es un lote sin vencimiento.
  assert.deepEqual(r.lotes.map((l) => [l.id, l.restante]), [['a', 8], ['d', 3]]);
  assert.equal(r.proximoVencimiento, d(200));
  assert.equal(r.costoUnitario, 6000);
  assert.equal(formatCantidad(2, 'bulto'), '2 bultos');
  assert.equal(formatCantidad(1, 'pajilla'), '1 pajilla');
  assert.equal(formatCantidad(3, 'dosis'), '3 dosis');
  assert.equal(formatCantidad(2, 'unidad'), '2 unidades');
});

test('insumos: compra con gasto en finanzas, salida, conteo y alertas', async () => {
  const db = await nuevaDb();
  const id = await insumo(db, 'Aftosa', { stock_minimo: 10 });
  await assert.rejects(insumo(db, 'aftosa'), I.InsumoDuplicadoError);

  const entrada = await I.registrarEntrada(db, { insumo_id: id, fecha: hoy, cantidad: 50, costo: 250000, vencimiento: d(15), notas: null });
  const [gasto] = await F.transaccionesMes(db, mes);
  assert.equal(gasto.monto, 250000);
  assert.equal(gasto.categoria, 'Medicamentos y vacunas');

  await I.registrarSalida(db, { insumo_id: id, fecha: hoy, cantidad: 35, notas: 'Frasco dañado' });
  let r = await I.resumenInsumo(db, id, hoy);
  assert.equal(r.stock, 15);
  assert.equal(r.nivel, 'ok');

  assert.equal(await I.ajustarStock(db, { insumo_id: id, fecha: hoy, conteo: 8, notas: null }), -7);
  r = await I.resumenInsumo(db, id, hoy);
  assert.equal(r.stock, 8);
  assert.equal(r.nivel, 'bajo');
  assert.equal(r.lotesPorVencer.length, 1);

  const alertas = I.alertasInsumos(await I.listarInsumos(db, hoy));
  assert.equal(alertas.bajos.length, 1);
  assert.equal(alertas.porVencer.length, 1);

  // Eliminar la compra quita el gasto
  await I.eliminarMovimientoInsumo(db, entrada);
  assert.equal((await F.transaccionesMes(db, mes)).length, 0);
  assert.equal((await I.resumenInsumo(db, id, hoy)).stock, -42);
});

test('sanidad e inseminación descuentan del inventario; al eliminar el registro vuelve', async () => {
  const db = await nuevaDb();
  const vac = await insumo(db, 'Aftosa');
  const paj = await insumo(db, 'GYR-204', { categoria: 'semen', unidad: 'pajilla' });
  await I.registrarEntrada(db, { insumo_id: vac, fecha: d(-1), cantidad: 20, costo: null, vencimiento: null, notas: null });
  await I.registrarEntrada(db, { insumo_id: paj, fecha: d(-1), cantidad: 5, costo: null, vencimiento: null, notas: null });
  const a = await vaca(db, '1');
  const b = await vaca(db, '2');

  const ev = await S.crearEvento(
    db,
    { fecha: hoy, tipo: 'vacuna', producto: 'Aftosa', dosis: null, motivo: null, retiro_leche_dias: 0, retiro_carne_dias: 0, proxima_fecha: null, notas: null },
    [a, b],
    undefined,
    { insumo_id: vac, cantidad: 2 }
  );
  const { id: servicio } = await R.crearEventoRepro(db, { animal_id: a, fecha: hoy, tipo: 'servicio', metodo: 'ia', toro: 'GYR-204' }, undefined, {
    insumo_id: paj,
    cantidad: 1,
  });
  assert.equal((await I.resumenInsumo(db, vac)).stock, 18);
  assert.equal((await I.resumenInsumo(db, paj)).stock, 4);

  const hist = await I.movimientosDeInsumo(db, paj);
  assert.equal(hist[0].detalle_origen, 'Inseminación a la 1');
  // Los consumos automáticos no se borran desde el inventario
  await I.eliminarMovimientoInsumo(db, hist[0].id);
  assert.equal((await I.resumenInsumo(db, paj)).stock, 4);

  await S.eliminarEvento(db, ev);
  await R.eliminarEventoRepro(db, servicio);
  assert.equal((await I.resumenInsumo(db, vac)).stock, 20);
  assert.equal((await I.resumenInsumo(db, paj)).stock, 5);
});

test('respaldo incluye insumos; la agenda avisa vencimientos', async () => {
  const db = await nuevaDb();
  const id = await insumo(db, 'Ivermectina', { categoria: 'medicamento', unidad: 'ml' });
  await I.registrarEntrada(db, { insumo_id: id, fecha: hoy, cantidad: 500, costo: null, vencimiento: d(20), notas: null });
  const otra = await nuevaDb();
  await B.restaurarDatos(otra, B.validarRespaldo(JSON.parse(JSON.stringify(await B.exportarDatos(db)))));
  assert.equal((await I.resumenInsumo(otra, id)).stock, 500);
  assert.equal((await B.contarDatos(otra)).insumos, 1);

  const agenda = construirAgenda({ hato: [], dosis: [], retiros: [], insumos: await I.listarInsumos(db) }, hoy, 30);
  assert.match(agenda.find((x) => x.fecha === d(13)).tareas[0], /En una semana se vence Ivermectina/);
  assert.match(agenda.find((x) => x.fecha === d(20)).tareas[0], /Hoy se vence Ivermectina/);
});
