import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const M = await import('@/db/movimientos');
const P = await import('@/db/potreros');
const F = await import('@/db/finanzas');
const W = await import('@/db/pesajes');
const B = await import('@/db/respaldo');
const { today, addDays } = await import('@/lib/domain');
const { calcularEstadoPotrero, ugg } = await import('@/lib/potreros');
const { construirAgenda } = await import('@/lib/recordatorios');

const hoy = today();
const d = (n) => addDays(hoy, n);
const vaca = (db, arete, extra = {}) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, sexo: 'H', categoria: 'vaca', ...extra });
const ficha = (nombre, extra = {}) => ({
  nombre, area_ha: null, forraje: null, dias_descanso: 30, dias_ocupacion: 5, notas: null, ...extra,
});

test('estado del potrero: ocupado, excedido, descanso, listo y libre', () => {
  const base = { dias_descanso: 30, dias_ocupacion: 5 };
  assert.deepEqual(calcularEstadoPotrero({ ...base, animales: 3, entrada: d(-2), salida: null }, hoy), {
    estado: 'ocupado', dias: 2, excedido: false, sacarEl: d(3),
  });
  assert.equal(calcularEstadoPotrero({ ...base, animales: 3, entrada: d(-6), salida: null }, hoy).excedido, true);
  assert.deepEqual(calcularEstadoPotrero({ ...base, animales: 0, entrada: null, salida: d(-10) }, hoy), {
    estado: 'descanso', dias: 10, faltan: 20, listoEl: d(20),
  });
  assert.equal(calcularEstadoPotrero({ ...base, animales: 0, entrada: null, salida: d(-30) }, hoy).estado, 'listo');
  assert.equal(calcularEstadoPotrero({ ...base, animales: 0, entrada: null, salida: null }, hoy).estado, 'libre');
  assert.equal(ugg([{ categoria: 'vaca', peso_kg: null }, { categoria: 'ternero', peso_kg: 225 }]), 1.5);
});

test('potreros: nombre único sin distinguir mayúsculas y renombrar actualiza animales y traslados', async () => {
  const db = await nuevaDb();
  const id = await P.crearPotrero(db, ficha('La Loma'));
  await assert.rejects(P.crearPotrero(db, ficha('la loma ')), P.PotreroDuplicadoError);

  const a = await vaca(db, '1', { potrero: 'Bajo' });
  await M.registrarTraslado(db, { fecha: d(-3), animal_ids: [a], destino: 'LA LOMA', notas: null });
  // El traslado usa el nombre de la ficha
  assert.equal((await A.obtenerAnimal(db, a)).potrero, 'La Loma');

  await P.actualizarPotrero(db, id, ficha('Loma Alta'));
  assert.equal((await A.obtenerAnimal(db, a)).potrero, 'Loma Alta');
  const [h] = await P.historialPotrero(db, 'Loma Alta');
  assert.equal(h.entran, 1);
  assert.equal(h.otro, 'Bajo');
  assert.deepEqual(await M.potrerosConocidos(db), ['Loma Alta']);
});

test('rotación: entrada por traslado, salida por traslado o venta, y potreros sin ficha', async () => {
  const db = await nuevaDb();
  await P.crearPotrero(db, ficha('A', { area_ha: 2 }));
  await P.crearPotrero(db, ficha('B'));
  const v1 = await vaca(db, '1');
  const v2 = await vaca(db, '2');
  await W.guardarPesajes(db, hoy, 'control', { [v1]: 540 });

  await M.registrarTraslado(db, { fecha: d(-40), animal_ids: [v1, v2], destino: 'B', notas: null });
  await M.registrarTraslado(db, { fecha: d(-7), animal_ids: [v1, v2], destino: 'A', notas: null });

  let lista = await P.listarPotreros(db, hoy);
  const a = lista.find((p) => p.nombre === 'A');
  const b = lista.find((p) => p.nombre === 'B');
  assert.equal(a.animales, 2);
  assert.equal(a.entrada, d(-7));
  assert.equal(a.estado.estado, 'ocupado');
  assert.equal(a.estado.excedido, true); // 7 días > 5 de ocupación
  assert.equal(a.ugg, (540 + 450) / 450);
  assert.equal(b.estado.estado, 'descanso');
  assert.equal(b.estado.dias, 7);

  // Vender todo deja el potrero en descanso desde la venta
  await M.registrarVenta(db, { fecha: d(-1), contraparte: null, notas: null, items: [v1, v2].map((id) => ({ animal_id: id, peso_kg: null, precio: null })) });
  lista = await P.listarPotreros(db, hoy);
  assert.deepEqual(lista.find((p) => p.nombre === 'A').estado, { estado: 'descanso', dias: 1, faltan: 29, listoEl: d(29) });

  // Un potrero escrito solo en la ficha del animal aparece sin ficha
  await vaca(db, '3', { potrero: 'El Guadual' });
  const g = (await P.listarPotreros(db, hoy)).find((p) => p.nombre === 'El Guadual');
  assert.equal(g.id, null);
  assert.equal(g.animales, 1);
  assert.equal(g.estado.dias, null);
});

test('eliminar potrero: no se puede con animales; las labores con costo van a finanzas', async () => {
  const db = await nuevaDb();
  const id = await P.crearPotrero(db, ficha('Cañada'));
  const a = await vaca(db, '1', { potrero: 'cañada' });
  await assert.rejects(P.eliminarPotrero(db, id), P.PotreroConAnimalesError);

  const labor = await P.crearLabor(db, { potrero_id: id, fecha: hoy, tipo: 'fertilizacion', descripcion: 'Urea 2 bultos', costo: 300000 });
  let gastos = (await F.transaccionesMes(db, { anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) })).filter(
    (t) => t.tipo === 'gasto'
  );
  assert.equal(gastos.length, 1);
  assert.equal(gastos[0].monto, 300000);
  assert.equal(gastos[0].categoria, 'Fertilizantes y semillas');
  assert.match(gastos[0].descripcion, /Cañada/);

  await P.actualizarLabor(db, labor, { potrero_id: id, fecha: hoy, tipo: 'fertilizacion', descripcion: null, costo: 350000 });
  const l = await P.obtenerLabor(db, labor);
  assert.equal((await F.obtenerTransaccion(db, l.finanza_id)).monto, 350000);

  await P.actualizarLabor(db, labor, { potrero_id: id, fecha: hoy, tipo: 'fertilizacion', descripcion: null, costo: null });
  assert.equal(await F.obtenerTransaccion(db, l.finanza_id), null);
  assert.equal((await P.obtenerLabor(db, labor)).finanza_id, null);

  await M.registrarTraslado(db, { fecha: hoy, animal_ids: [a], destino: 'Otro', notas: null });
  await P.eliminarPotrero(db, id);
  assert.equal(await P.obtenerPotrero(db, id), null);
  assert.equal((await P.laboresDePotrero(db, id)).length, 0);
});

test('respaldo incluye potreros y labores; la agenda avisa sacar ganado y potrero listo', async () => {
  const db = await nuevaDb();
  const id = await P.crearPotrero(db, ficha('Uno'));
  await P.crearLabor(db, { potrero_id: id, fecha: hoy, tipo: 'cercas', descripcion: null, costo: null });
  const r = await B.exportarDatos(db);
  assert.equal(r.tablas.potreros.length, 1);
  assert.equal(r.tablas.potrero_labores.length, 1);
  const otra = await nuevaDb();
  await B.restaurarDatos(otra, B.validarRespaldo(JSON.parse(JSON.stringify(r))));
  assert.equal((await B.contarDatos(otra)).potreros, 1);

  const agenda = construirAgenda(
    {
      hato: [], dosis: [], retiros: [],
      potreros: [
        { nombre: 'Uno', animales: 4, estado: { estado: 'ocupado', dias: 2, excedido: false, sacarEl: d(3) } },
        { nombre: 'Dos', animales: 0, estado: { estado: 'descanso', dias: 10, faltan: 20, listoEl: d(20) } },
      ],
    },
    hoy,
    30
  );
  assert.match(agenda.find((x) => x.fecha === d(3)).tareas[0], /Sacar el ganado de Uno/);
  assert.match(agenda.find((x) => x.fecha === d(20)).tareas[0], /Dos ya descansó/);
});
