import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BASE_ANIMAL, nuevaDb } from './setup/db.mjs';

const A = await import('@/db/animales');
const L = await import('@/db/leche');
const R = await import('@/db/reproduccion');
const S = await import('@/db/sanidad');
const W = await import('@/db/pesajes');
const M = await import('@/db/movimientos');
const F = await import('@/db/finanzas');
const B = await import('@/db/respaldo');
const D = await import('@/db/reportes');
const H = await import('@/lib/reportes-html');

test('esc evita que un nombre rompa el PDF', () => {
  assert.equal(H.esc(`<b>"Lola" & 'Pepa'</b>`), '&lt;b&gt;&quot;Lola&quot; &amp; &#39;Pepa&#39;&lt;/b&gt;');
  assert.equal(H.esc(null), '');
});

async function fincaDePrueba() {
  const db = await nuevaDb();
  await B.setConfig(db, B.CONFIG_NOMBRE_FINCA, 'La Esperanza');
  const madre = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '125', nombre: '<Mariposa>', sexo: 'H', categoria: 'vaca', raza: 'Gyr', potrero: 'La Loma' });
  const novillo = await A.crearAnimal(db, { ...BASE_ANIMAL, arete: '50', sexo: 'M', categoria: 'novillo' });
  await R.crearEventoRepro(db, { animal_id: madre, fecha: '2026-10-05', tipo: 'parto', resultado: 'vivo', toro: 'Lucero' }, { arete: '300', nombre: null, sexo: 'H', peso_kg: 31 });
  await L.guardarOrdeno(db, '2026-10-10', 'unico', { modo: 'vaca', litrosPorVaca: { [madre]: 9 } });
  await L.guardarOrdeno(db, '2026-10-11', 'unico', { modo: 'vaca', litrosPorVaca: { [madre]: 11 } });
  await S.crearEvento(db, { fecha: '2026-10-12', tipo: 'vacuna', producto: 'Aftosa', dosis: '2 ml', motivo: null, retiro_leche_dias: 0, retiro_carne_dias: 0, proxima_fecha: null, notas: null }, [madre, novillo]);
  await W.guardarPesajes(db, '2026-09-01', 'control', { [novillo]: 300 });
  await W.guardarPesajes(db, '2026-10-01', 'control', { [novillo]: 318 });
  await M.registrarTraslado(db, { fecha: '2026-10-20', animal_ids: [novillo], destino: 'El Bajo', notas: null });
  await F.fijarPrecioLeche(db, '2026-10-01', 1800);
  await F.crearTransaccion(db, { fecha: '2026-10-15', tipo: 'gasto', categoria: 'Sal mineralizada', monto: 90_000, descripcion: null });
  return { db, madre, novillo };
}

test('hoja de vida: datos completos y nombre escapado', async () => {
  const { db, madre } = await fincaDePrueba();
  const datos = await D.datosHojaDeVida(db, madre, null);
  assert.equal(datos.finca, 'La Esperanza');
  assert.equal(datos.animal.categoria, 'Vaca');
  assert.equal(datos.crias.length, 1);
  assert.equal(datos.crias[0].arete, '300');
  assert.equal(datos.sanidad[0].producto, 'Aftosa');
  assert.match(datos.repro.eventos[0].detalle, /Lucero · Cría 300/);
  const html = H.htmlHojaDeVida(datos);
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('&lt;Mariposa&gt;'));
  assert.ok(!html.includes('<Mariposa>'));
  assert.equal(await D.datosHojaDeVida(db, 'no-existe', null), null);
});

test('inventario: animales activos con reproducción y último peso', async () => {
  const { db } = await fincaDePrueba();
  const datos = await D.datosInventario(db);
  assert.equal(datos.total, 3); // vaca, novillo y la cría
  const nov = datos.animales.find((a) => a.arete === '50');
  assert.match(nov.peso, /^318 kg/);
  assert.equal(nov.potrero, 'El Bajo');
  assert.equal(datos.animales.find((a) => a.arete === '125').repro, 'Vacía');
  assert.ok(H.htmlInventario(datos).includes('Inventario del hato'));
});

test('registro sanitario: aretes agrupados y filtrado por período', async () => {
  const { db } = await fincaDePrueba();
  const datos = await D.datosSanitario(db, '2026-10-01', '2026-10-31');
  assert.equal(datos.eventos.length, 1);
  assert.equal(datos.eventos[0].cantidad, 2);
  assert.deepEqual(datos.eventos[0].animales.split(', ').sort(), ['125', '50']);
  assert.equal((await D.datosSanitario(db, '2026-11-01', '2026-11-30')).eventos.length, 0);
  assert.ok(H.htmlSanitario(datos).includes('Aftosa'));
});

test('informe mensual: leche, partos, sanidad, movimientos y finanzas', async () => {
  const { db } = await fincaDePrueba();
  const datos = await D.datosInforme(db, { anio: 2026, mes: 10 });
  assert.equal(datos.mes, 'Octubre 2026');
  assert.equal(datos.leche.dias, 2);
  assert.equal(datos.leche.porVaca[0].arete, '125');
  assert.equal(datos.repro.partos, 1);
  assert.equal(datos.repro.crias[0].arete, '300');
  assert.equal(datos.sanidad[0].cantidad, 2);
  assert.match(datos.movimientos[0].detalle, /El Bajo/);
  assert.ok(datos.finanzas);
  const html = H.htmlInforme(datos);
  assert.ok(html.includes('Sal mineralizada'));
  assert.ok(html.includes('La Esperanza'));
  // Un mes sin nada no falla y no muestra finanzas
  const vacio = await D.datosInforme(db, { anio: 2025, mes: 1 });
  assert.equal(vacio.finanzas, null);
  assert.ok(H.htmlInforme(vacio).includes('Sin aplicaciones en el mes'));
});
