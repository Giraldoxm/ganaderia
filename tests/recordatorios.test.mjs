import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const R = await import('@/db/reproduccion');
const S = await import('@/db/sanidad');
const { construirAgenda, textoNotificacion } = await import('@/lib/recordatorios');
const { today, addDays } = await import('@/lib/domain');

const hoy = today();
const d = (n) => addDays(hoy, n);

test('agenda: partos, secado, palpar, celo, dosis y fin de retiro, agrupados por día', async () => {
  const db = await nuevaDb();
  const vaca = (arete, nombre = null) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, nombre, sexo: 'H', categoria: 'vaca' });
  const a = await vaca('125', 'Mariposa');
  const b = await vaca('33');
  const c = await vaca('87');

  // a: parió, servida hace 273 días y confirmada → parto en 10 días; secado ya pasó (no se agenda)
  await R.crearEventoRepro(db, { animal_id: a, fecha: d(-400), tipo: 'parto', resultado: 'muerto' });
  await R.crearEventoRepro(db, { animal_id: a, fecha: d(-273), tipo: 'servicio', metodo: 'ia', toro: 'X' });
  await R.crearEventoRepro(db, { animal_id: a, fecha: d(-200), tipo: 'palpacion', resultado: 'prenada' });
  // b: servida hace 10 días → celo el día 21 (en 11 días) y palpar el día 45 (en 35 días, fuera de 30)
  await R.crearEventoRepro(db, { animal_id: b, fecha: d(-10), tipo: 'servicio', metodo: 'monta', toro: 'Lucero' });
  // c: tratamiento con retiro de 4 días (termina en 2 días) y próxima dosis en 10 días; también 1 dosis para 2 animales
  await S.crearEvento(
    db,
    { fecha: d(-2), tipo: 'tratamiento', producto: 'Penicilina', dosis: null, motivo: null, retiro_leche_dias: 4, retiro_carne_dias: 0, proxima_fecha: d(10), notas: null },
    [c]
  );
  await S.crearEvento(
    db,
    { fecha: d(-150), tipo: 'vacuna', producto: 'Aftosa', dosis: null, motivo: null, retiro_leche_dias: 0, retiro_carne_dias: 0, proxima_fecha: d(-1), notas: null },
    [a, b]
  ); // vencida ayer: no se agenda en el pasado

  const agenda = construirAgenda(
    { hato: await R.estadoHato(db), dosis: await S.proximasDosis(db, 30), retiros: await S.retirosVigentes(db) },
    hoy,
    30
  );
  const dia = (n) => agenda.find((x) => x.fecha === d(n))?.tareas ?? [];

  assert.deepEqual(dia(2), ['La leche de la 87 ya se puede vender']);
  assert.deepEqual(dia(9), ['Mañana es el parto probable de la 125 (Mariposa)']);
  assert.deepEqual(dia(10).sort(), ['Parto probable hoy: la 125 (Mariposa)', 'Toca Penicilina: la 87'].sort());
  assert.deepEqual(dia(11), ['Vigilar si la 33 repite celo (21 días del servicio)']);
  assert.equal(dia(35).length, 0); // fuera del horizonte de 30 días
  assert.equal(dia(-1).length, 0); // nada en el pasado
  assert.ok(agenda.every((x, i) => i === 0 || agenda[i - 1].fecha < x.fecha)); // ordenada
});

test('texto: una tarea va como título; varias, en lista', () => {
  const una = textoNotificacion({ fecha: hoy, tareas: ['Parto probable hoy: la 125'] }, 'La Esperanza');
  assert.deepEqual(una, { titulo: 'Parto probable hoy: la 125', cuerpo: 'Recordatorio de La Esperanza' });
  const varias = textoNotificacion({ fecha: hoy, tareas: ['A', 'B'] }, null);
  assert.deepEqual(varias, { titulo: '2 tareas hoy', cuerpo: '• A\n• B' });
});
