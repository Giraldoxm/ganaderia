import assert from 'node:assert/strict';
import { test } from 'node:test';

import './setup/db.mjs';

const { avisosDeHoy } = await import('@/lib/para-hoy');

const base = { repro: [], dosis: [], retirosLeche: 0, potrerosSacar: [], insumosBajos: [], insumosVencidos: [], insumosPorVencer: [] };

test('para hoy: vacío cuando no hay nada pendiente', () => {
  assert.deepEqual(avisosDeHoy(base), []);
});

test('para hoy: frases claras y lo urgente primero', () => {
  const a = avisosDeHoy({
    ...base,
    repro: [{ tipo: 'parto' }, { tipo: 'parto' }, { tipo: 'palpar' }],
    dosis: [{ vencida: false }],
    retirosLeche: 1,
    potrerosSacar: ['La Loma', 'El Bajo', 'Cañada'],
    insumosBajos: ['Aftosa'],
  });
  assert.deepEqual(
    a.map((x) => x.texto),
    [
      '1 vaca en retiro: no vender su leche',
      '2 vacas para parir este mes',
      '1 vacuna o tratamiento para esta semana',
      'Palpar 1 vaca para confirmar preñez',
      'Sacar el ganado de La Loma, El Bajo y 1 más',
      'Comprar Aftosa',
    ]
  );
  assert.equal(a[0].nivel, 'urgente');
});

test('para hoy: atrasos suben a urgente', () => {
  const a = avisosDeHoy({ ...base, repro: [{ tipo: 'parto', atrasado: true }], dosis: [{ vencida: true }], insumosVencidos: ['Ivermectina'] });
  assert.ok(a.every((x) => x.nivel === 'urgente'));
  assert.equal(a[0].texto, '1 parto atrasado: revisar la vaca');
  assert.equal(a[1].texto, '1 vacuna o tratamiento atrasado');
  assert.equal(a[2].texto, 'Vencido: Ivermectina');
});
