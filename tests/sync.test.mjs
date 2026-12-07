import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const Y = await import('@/db/sync');

/** Servidor falso: misma regla que el de Supabase (gana el updated_at más reciente). */
function servidorFalso() {
  const tablas = new Map();
  let reloj = Date.parse('2026-12-01T00:00:00Z');
  const tabla = (t) => tablas.get(t) ?? tablas.set(t, new Map()).get(t);
  const mayor = (a, b) => a.server_updated_at > b.ts || (a.server_updated_at === b.ts && a.id > b.id);
  return {
    tablas,
    subidas: 0,
    async subir(t, filas) {
      const m = tabla(t);
      for (const f of filas) {
        assert.ok(f.finca_id, 'cada fila sube con finca_id');
        const actual = m.get(f.id);
        if (actual && f.updated_at <= actual.updated_at) continue;
        reloj += 1000;
        m.set(f.id, { ...f, server_updated_at: new Date(reloj).toISOString() });
        this.subidas++;
      }
    },
    async bajar(t, desde, limite) {
      return [...tabla(t).values()]
        .filter((f) => !desde || (desde.id === null ? f.server_updated_at >= desde.ts : mayor(f, desde)))
        .sort((a, b) => (a.server_updated_at === b.server_updated_at ? (a.id < b.id ? -1 : 1) : a.server_updated_at < b.server_updated_at ? -1 : 1))
        .slice(0, limite)
        .map((f) => ({ ...f }));
    },
  };
}

const FINCA = { id: '11111111-1111-1111-1111-111111111111', nombre: 'La Esperanza' };
const vaca = (db, arete) => A.crearAnimal(db, { ...BASE_ANIMAL, arete, sexo: 'H', categoria: 'vaca' });

test('los cambios quedan en cola para subir', async () => {
  const db = await nuevaDb();
  assert.equal(await Y.pendientes(db), 0);
  const id = await vaca(db, '101');
  await db.runAsync('UPDATE animales SET nombre = ?, updated_at = ? WHERE id = ?', 'Lola', '2099-01-01T00:00:00.000Z', id);
  // Dos cambios a la misma fila cuentan como un registro pendiente.
  assert.equal(await Y.pendientes(db), 1);
  await vaca(db, '102');
  assert.equal(await Y.pendientes(db), 2);
});

test('vincular sube todo el historial y deja la cola vacía', async () => {
  const db = await nuevaDb();
  const nube = servidorFalso();
  await vaca(db, '101');
  await vaca(db, '102');
  await db.runAsync('DELETE FROM sync_cola');
  await Y.vincularFinca(db, FINCA);
  assert.equal(await Y.pendientes(db), 2);
  assert.deepEqual(await Y.fincaVinculada(db), FINCA);

  const r = await Y.sincronizar(db, nube, FINCA.id);
  assert.equal(r.subidas, 2);
  assert.equal(nube.tablas.get('animales').size, 2);
  assert.equal(await Y.pendientes(db), 0);
  assert.ok(await Y.ultimaSincronizacion(db));
});

test('dos celulares llegan a los mismos datos, sin rebotar cambios', async () => {
  const a = await nuevaDb();
  const b = await nuevaDb();
  const nube = servidorFalso();
  await Y.vincularFinca(a, FINCA);
  await Y.vincularFinca(b, FINCA);

  const id = await vaca(a, '101');
  await Y.sincronizar(a, nube, FINCA.id);
  const rb = await Y.sincronizar(b, nube, FINCA.id);
  assert.equal(rb.bajadas, 1);
  assert.equal((await A.obtenerAnimal(b, id)).arete, '101');
  // Lo que se bajó no vuelve a la cola de B.
  assert.equal(await Y.pendientes(b), 0);

  // B la edita; A la recibe.
  await b.runAsync('UPDATE animales SET nombre = ?, updated_at = ? WHERE id = ?', 'Lola', '2099-01-01T00:00:00.000Z', id);
  await Y.sincronizar(b, nube, FINCA.id);
  await Y.sincronizar(a, nube, FINCA.id);
  assert.equal((await A.obtenerAnimal(a, id)).nombre, 'Lola');
  assert.equal(await Y.pendientes(a), 0);

  // Volver a sincronizar no cambia nada (el margen de 2 minutos repite filas sin efecto).
  const subidasAntes = nube.subidas;
  const otra = await Y.sincronizar(a, nube, FINCA.id);
  assert.deepEqual(otra, { subidas: 0, bajadas: 0 });
  assert.equal(nube.subidas, subidasAntes);
});

test('un cambio viejo no pisa uno más nuevo', async () => {
  const a = await nuevaDb();
  const b = await nuevaDb();
  const nube = servidorFalso();
  await Y.vincularFinca(a, FINCA);
  await Y.vincularFinca(b, FINCA);
  const id = await vaca(a, '101');
  await Y.sincronizar(a, nube, FINCA.id);
  await Y.sincronizar(b, nube, FINCA.id);

  // Ambos editan sin internet; B lo hizo después.
  await a.runAsync('UPDATE animales SET nombre = ?, updated_at = ? WHERE id = ?', 'Vieja', '2098-01-01T00:00:00.000Z', id);
  await b.runAsync('UPDATE animales SET nombre = ?, updated_at = ? WHERE id = ?', 'Nueva', '2099-01-01T00:00:00.000Z', id);
  await Y.sincronizar(b, nube, FINCA.id);
  await Y.sincronizar(a, nube, FINCA.id);
  await Y.sincronizar(b, nube, FINCA.id);
  assert.equal((await A.obtenerAnimal(a, id)).nombre, 'Nueva');
  assert.equal((await A.obtenerAnimal(b, id)).nombre, 'Nueva');
  assert.equal(nube.tablas.get('animales').get(id).nombre, 'Nueva');
});

test('baja en páginas cuando hay muchos registros', async () => {
  const a = await nuevaDb();
  const b = await nuevaDb();
  const nube = servidorFalso();
  await Y.vincularFinca(a, FINCA);
  await Y.vincularFinca(b, FINCA);
  for (let i = 0; i < 1203; i++) await vaca(a, `A${i}`);
  assert.equal((await Y.sincronizar(a, nube, FINCA.id)).subidas, 1203);
  assert.equal((await Y.sincronizar(b, nube, FINCA.id)).bajadas, 1203);
  const n = await b.getFirstAsync('SELECT COUNT(*) AS n FROM animales');
  assert.equal(n.n, 1203);
});

test('si falla la subida, la cola se conserva para reintentar', async () => {
  const db = await nuevaDb();
  const nube = servidorFalso();
  await Y.vincularFinca(db, FINCA);
  await vaca(db, '101');
  await assert.rejects(
    Y.sincronizar(db, nube, FINCA.id, async () => {
      throw new Error('sin internet');
    })
  );
  assert.equal(await Y.pendientes(db), 1);
  await Y.sincronizar(db, nube, FINCA.id);
  assert.equal(await Y.pendientes(db), 0);
});

test('desvincular limpia la cola y los cursores', async () => {
  const db = await nuevaDb();
  await Y.vincularFinca(db, FINCA);
  await vaca(db, '101');
  await Y.desvincular(db);
  assert.equal(await Y.fincaVinculada(db), null);
  assert.equal(await Y.pendientes(db), 0);
});
