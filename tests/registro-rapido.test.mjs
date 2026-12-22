import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nuevaDb } from './setup/db.mjs';

const { datosFaltantes } = await import('@/lib/domain');
const { recordar, recordado } = await import('@/lib/recordar');

const base = { raza: null, fecha_nacimiento: null, origen: 'nacido', madre_id: null, padre: null, foto: null };

test('datos faltantes: en orden, y madre/padre solo si nació en la finca', () => {
  assert.deepEqual(datosFaltantes(base), ['foto', 'raza', 'fecha de nacimiento', 'madre', 'padre']);
  assert.deepEqual(datosFaltantes({ ...base, origen: 'comprado' }), ['foto', 'raza', 'fecha de nacimiento']);
  assert.deepEqual(
    datosFaltantes({ ...base, raza: 'Gyr', fecha_nacimiento: '2024-01-01', madre_id: 'x', padre: 'Lucero', foto: 'a.jpg' }),
    []
  );
  // Espacios no cuentan como dato.
  assert.ok(datosFaltantes({ ...base, raza: '  ' }).includes('raza'));
});

test('recordar: guarda, reemplaza y olvida lo último usado', async () => {
  const db = await nuevaDb();
  assert.equal(await recordado(db, 'animal_potrero'), null);
  await recordar(db, 'animal_potrero', 'La Loma');
  assert.equal(await recordado(db, 'animal_potrero'), 'La Loma');
  await recordar(db, 'animal_potrero', 'El Bajo');
  assert.equal(await recordado(db, 'animal_potrero'), 'El Bajo');
  await recordar(db, 'animal_potrero', '');
  assert.equal(await recordado(db, 'animal_potrero'), null);
});
