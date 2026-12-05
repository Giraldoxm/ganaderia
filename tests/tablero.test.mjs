import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const L = await import('@/db/leche');
const R = await import('@/db/reproduccion');
const S = await import('@/db/sanidad');
const F = await import('@/db/finanzas');
const T = await import('@/db/tablero');
const { semaforo, variacion, motivosDescarte, mejoresVacas, METAS_DEFECTO } = await import('@/lib/tablero');
const { today, addDays } = await import('@/lib/domain');

const hoy = today();
const d = (n) => addDays(hoy, n);

test('semáforo y variación', () => {
  assert.equal(semaforo(8.2, 8, true), 'verde');
  assert.equal(semaforo(7.5, 8, true), 'amarillo'); // dentro del 10%
  assert.equal(semaforo(6, 8, true), 'rojo');
  assert.equal(semaforo(390, 400, false), 'verde');
  assert.equal(semaforo(430, 400, false), 'amarillo');
  assert.equal(semaforo(460, 400, false), 'rojo');
  assert.equal(semaforo(null, 8, true), 'sin_datos');
  assert.equal(semaforo(-50, 0, true, 0), 'rojo'); // margen negativo
  assert.equal(variacion(110, 100), 10);
  assert.equal(variacion(5, 0), null);
});

test('tablero con datos reales: descarte, mejores, indicadores y comparativo', async () => {
  const db = await nuevaDb();
  const vaca = (arete, extra = {}) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, sexo: 'H', categoria: 'vaca', ...extra });
  const buena = await vaca('1', { nombre: 'Estrella' });
  const baja = await vaca('2');
  const vacia = await vaca('3');
  const vieja = await vaca('4', { fecha_nacimiento: addDays(hoy, -365 * 13 - 5) });
  const tratada = await vaca('5');

  // Leche de los últimos 6 días: buena 10 L, baja 3 L, el resto 8 L
  for (let i = 0; i < 6; i++) {
    await L.guardarOrdeno(db, d(-i), 'unico', {
      modo: 'vaca',
      litrosPorVaca: { [buena]: 10, [baja]: 3, [vacia]: 8, [vieja]: 8, [tratada]: 8 },
    });
  }
  // vacía: parió hace 200 días y 3 servicios sin preñez
  await R.crearEventoRepro(db, { animal_id: vacia, fecha: d(-200), tipo: 'parto', resultado: 'muerto' });
  for (const n of [150, 110, 70]) await R.crearEventoRepro(db, { animal_id: vacia, fecha: d(-n), tipo: 'servicio', metodo: 'monta' });
  await R.crearEventoRepro(db, { animal_id: vacia, fecha: d(-20), tipo: 'palpacion', resultado: 'vacia' });
  // tratada: 3 tratamientos este año
  for (const n of [300, 200, 30]) {
    await S.crearEvento(db, { fecha: d(-n), tipo: 'tratamiento', producto: 'X', dosis: null, motivo: null, retiro_leche_dias: 0, retiro_carne_dias: 0, proxima_fecha: null, notas: null }, [tratada]);
  }

  const { vacas, promedioHato } = await T.datosVacas(db);
  assert.equal(promedioHato, (10 + 3 + 8 + 8 + 8) / 5);
  const motivos = (id) => motivosDescarte(vacas.find((v) => v.id === id), promedioHato);
  assert.equal(motivos(buena).length, 0);
  assert.match(motivos(baja)[0], /^Produce 3\.0 L\/día/);
  assert.deepEqual(motivos(vacia), ['200 días vacía después del parto', '3 servicios sin quedar preñada']);
  assert.deepEqual(motivos(vieja), ['13 años de edad']);
  assert.deepEqual(motivos(tratada), ['3 tratamientos en el último año']);

  const mejores = mejoresVacas(vacas, promedioHato);
  assert.equal(mejores[0].arete, '1'); // la de más leche y sin problemas
  assert.ok(!mejores.some((v) => [baja, vacia, vieja, tratada].includes(v.id)));

  // Indicadores: 37 L/día entre 5 vacas en ordeño = 7,4 L
  await F.fijarPrecioLeche(db, d(-40), 1800);
  await F.crearTransaccion(db, { fecha: hoy, tipo: 'gasto', categoria: 'Mano de obra', monto: 100, descripcion: null });
  const ind = await T.indicadores(db);
  assert.equal(ind.vacasEnOrdeno, 5);
  assert.equal(ind.litrosVaca, 7.4);
  assert.ok(ind.margenLitro !== null && ind.margenLitro > 0);

  const comp = await T.comparativo(db);
  assert.equal(comp.actual.lecheDiaria, 37);
  assert.equal(comp.anterior.lecheDiaria, 0);
  assert.equal(comp.actual.gastos, 100);

  // Metas: por defecto, y guardadas
  assert.deepEqual(await T.leerMetas(db), METAS_DEFECTO);
  await T.guardarMetas(db, { ...METAS_DEFECTO, litrosVaca: 6 });
  assert.equal((await T.leerMetas(db)).litrosVaca, 6);
});
