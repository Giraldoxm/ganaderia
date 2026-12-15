import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const L = await import('@/db/leche');
const S = await import('@/db/sanidad');
const R = await import('@/db/reproduccion');
const W = await import('@/db/pesajes');
const M = await import('@/db/movimientos');
const Fo = await import('@/db/fotos');
const B = await import('@/db/respaldo');
const { SCHEMA_VERSION } = await import('@/db/migrations');
const { today, addDays } = await import('@/lib/domain');
const { gdp } = await import('@/lib/pesajes');

const hoy = today();
const d = (n) => addDays(hoy, n);
const vaca = (db, arete, extra = {}) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, sexo: 'H', categoria: 'vaca', ...extra });

test('migraciones: idempotentes y versión al día', async () => {
  const db = await nuevaDb();
  const { migrate } = await import('@/db/migrations');
  await migrate(db);
  assert.equal((await db.getFirstAsync('PRAGMA user_version')).user_version, SCHEMA_VERSION);
});

test('animales: arete único entre activos, orden numérico, borrado lógico', async () => {
  const db = await nuevaDb();
  await vaca(db, '10');
  const v2 = await vaca(db, '2');
  await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '30', sexo: 'M', categoria: 'ternero', madre_id: v2 });
  await assert.rejects(vaca(db, '10'), A.AreteDuplicadoError);
  assert.deepEqual((await A.listarAnimales(db)).map((a) => a.arete), ['2', '10', '30']);
  assert.equal((await A.listarHijos(db, v2)).length, 1);
  await A.eliminarAnimal(db, v2);
  assert.equal((await A.resumenHato(db)).total, 2);
});

test('leche: por vaca, total del hato sin contar doble, y vacas secas fuera del ordeño', async () => {
  const db = await nuevaDb();
  const a = await vaca(db, '1');
  const b = await vaca(db, '2');
  await L.guardarOrdeno(db, hoy, 'unico', { modo: 'vaca', litrosPorVaca: { [a]: 8.5, [b]: 6 } });
  assert.equal(await L.litrosDelDia(db), 14.5);
  await L.guardarOrdeno(db, hoy, 'unico', { modo: 'total', total: 40 });
  assert.equal(await L.litrosDelDia(db), 40);
  assert.equal(await L.modoRegistrado(db, hoy, 'unico'), 'total');
  await L.guardarOrdeno(db, hoy, 'unico', { modo: 'vaca', litrosPorVaca: { [a]: 10, [b]: null } });
  assert.equal(await L.litrosDelDia(db), 10);
  await R.crearEventoRepro(db, { animal_id: b, fecha: d(-1), tipo: 'secado' });
  assert.ok(!(await L.vacasParaOrdeno(db, d(1), 'unico')).some((v) => v.id === b));
});

test('sanidad: retiros vigentes y próxima dosis atendida', async () => {
  const db = await nuevaDb();
  const a = await vaca(db, '1');
  const e1 = await S.crearEvento(
    db,
    { fecha: d(-2), tipo: 'tratamiento', producto: 'Oxitetraciclina', dosis: '20 ml', motivo: null, retiro_leche_dias: 5, retiro_carne_dias: 28, proxima_fecha: d(3), notas: null },
    [a]
  );
  const ret = await S.retirosVigentes(db);
  assert.deepEqual(ret.map((r) => [r.tipo, r.hasta]).sort(), [['carne', d(26)], ['leche', d(3)]]);
  assert.equal((await S.proximasDosis(db, 15)).length, 1);
  await S.crearEvento(
    db,
    { fecha: hoy, tipo: 'tratamiento', producto: 'Oxitetraciclina', dosis: null, motivo: null, retiro_leche_dias: 0, retiro_carne_dias: 0, proxima_fecha: null, notas: null },
    [a],
    e1
  );
  assert.equal((await S.proximasDosis(db, 15)).length, 0);
  await S.eliminarEvento(db, e1);
  assert.equal((await S.retirosVigentes(db)).length, 0);
});

test('reproducción: parto probable, alertas, cría automática y novilla a vaca', async () => {
  const db = await nuevaDb();
  const b = await vaca(db, '2', { potrero: 'La Loma', raza: 'Gyr' });
  const n = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '4', sexo: 'H', categoria: 'novilla' });
  await R.crearEventoRepro(db, { animal_id: b, fecha: d(-400), tipo: 'parto', resultado: 'muerto' });
  await R.crearEventoRepro(db, { animal_id: b, fecha: d(-260), tipo: 'servicio', metodo: 'monta', toro: 'Lucero' });
  await R.crearEventoRepro(db, { animal_id: b, fecha: d(-200), tipo: 'palpacion', resultado: 'prenada' });
  await R.crearEventoRepro(db, { animal_id: n, fecha: d(-50), tipo: 'servicio', metodo: 'ia', toro: 'GYR-1' });
  const hato = await R.estadoHato(db);
  const alertas = (id) => hato.find((h) => h.id === id).alertas.map((x) => x.tipo).sort();
  assert.equal(hato.find((h) => h.id === b).estado.fpp, d(23));
  assert.deepEqual(alertas(b), ['parto', 'secar']);
  assert.deepEqual(alertas(n), ['palpar']);

  const { criaId } = await R.crearEventoRepro(db, { animal_id: b, fecha: hoy, tipo: 'parto', resultado: 'vivo', toro: 'Lucero' }, { arete: 'C1', nombre: null, sexo: 'H', peso_kg: 30 });
  const cria = await A.obtenerAnimal(db, criaId);
  assert.deepEqual([cria.categoria, cria.madre_id, cria.padre, cria.potrero, cria.raza], ['ternera', b, 'Lucero', 'La Loma', 'Gyr']);
  assert.equal((await W.pesajesDeAnimal(db, criaId))[0].tipo, 'nacimiento');

  await R.crearEventoRepro(db, { animal_id: n, fecha: hoy, tipo: 'parto', resultado: 'muerto' });
  assert.equal((await A.obtenerAnimal(db, n)).categoria, 'vaca');
  // Arete duplicado de cría: no se guarda nada
  await assert.rejects(R.crearEventoRepro(db, { animal_id: n, fecha: hoy, tipo: 'parto', resultado: 'vivo' }, { arete: 'C1', nombre: null, sexo: 'H' }), A.AreteDuplicadoError);
});

test('pesajes: ganancia diaria y edición del mismo día', async () => {
  assert.equal(gdp({ fecha: '2026-01-01', peso_kg: 100 }, { fecha: '2026-01-31', peso_kg: 118 }), 600);
  const db = await nuevaDb();
  const t = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '10', sexo: 'M', categoria: 'ternero' });
  await W.guardarPesajes(db, d(-30), 'control', { [t]: 100 });
  await W.guardarPesajes(db, hoy, 'control', { [t]: 118 });
  await W.guardarPesajes(db, hoy, 'control', { [t]: 121 });
  const r = (await W.animalesConPeso(db)).find((a) => a.id === t).resumen;
  assert.equal(r.pesajes, 2);
  assert.equal(r.gdpUltimo, 700);
});

test('movimientos: venta, traslado y eliminar deshace el efecto', async () => {
  const db = await nuevaDb();
  const a = await vaca(db, '1', { potrero: 'El Bajo' });
  const lv = await M.registrarVenta(db, { fecha: hoy, contraparte: 'X', notas: null, items: [{ animal_id: a, peso_kg: 400, precio: 3_800_000 }] });
  assert.equal((await A.obtenerAnimal(db, a)).estado, 'vendido');
  await M.eliminarLote(db, lv);
  assert.equal((await A.obtenerAnimal(db, a)).estado, 'activo');
  const lt = await M.registrarTraslado(db, { fecha: hoy, animal_ids: [a], destino: 'La Ceiba', notas: null });
  assert.equal((await A.obtenerAnimal(db, a)).potrero, 'La Ceiba');
  await M.eliminarLote(db, lt);
  assert.equal((await A.obtenerAnimal(db, a)).potrero, 'El Bajo');
});

test('fotos: principal, cambio y eliminación', async () => {
  const db = await nuevaDb();
  const a = await vaca(db, '1');
  await Fo.agregarFotos(db, a, ['a.jpg', 'b.jpg']);
  assert.equal((await A.obtenerAnimal(db, a)).foto, 'a.jpg');
  const fs = await Fo.fotosDeAnimal(db, a);
  await Fo.marcarPrincipal(db, fs[1].id);
  assert.equal((await A.listarAnimales(db))[0].foto, 'b.jpg');
  await Fo.eliminarFoto(db, fs[1].id);
  assert.equal((await A.obtenerAnimal(db, a)).foto, 'a.jpg');
});

test('copia de seguridad: combinar no duplica, gana lo más reciente; reemplazar vuelve atrás', async () => {
  const db1 = await nuevaDb();
  const a = await vaca(db1, '1');
  const resp = JSON.parse(JSON.stringify(await B.exportarDatos(db1)));

  const db2 = await nuevaDb();
  assert.equal((await B.restaurarDatos(db2, B.validarRespaldo(resp))).nuevos, 1);
  assert.deepEqual(await B.restaurarDatos(db2, resp), { nuevos: 0, actualizados: 0, sinCambios: 1 });

  await new Promise((r) => setTimeout(r, 5));
  await A.actualizarAnimal(db2, a, { ...BASE_ANIMAL, arete: '1', sexo: 'H', categoria: 'vaca', nombre: 'Nueva' });
  await B.restaurarDatos(db2, resp); // copia vieja: no pisa lo nuevo
  assert.equal((await A.obtenerAnimal(db2, a)).nombre, 'Nueva');
  await B.restaurarDatos(db2, resp, 'reemplazar');
  assert.equal((await A.obtenerAnimal(db2, a)).nombre, null);

  assert.throws(() => B.validarRespaldo({ app: 'otra', tablas: {} }), B.RespaldoInvalidoError);
  assert.throws(() => B.validarRespaldo({ ...resp, version_esquema: 999 }), /más nueva/);
});
