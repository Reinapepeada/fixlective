import assert from 'node:assert/strict';
import test from 'node:test';
import { searchCases } from '../src/lib/case-search.js';

const charging = {
  id: 'charge',
  deviceModel: { brand: 'Samsung', name: 'Galaxy A52' },
  variant: 'SM-A525F',
  symptom: 'No reconoce el cargador al conectarlo.',
  checks: [{ procedure: 'Prueba de conexión', result: 'Hallazgo aislado' }],
};

test('encuentra modelo, sinónimos, variantes y términos de la evidencia', () => {
  for (const query of ['cargador A52', 'A52 no carga', 'carga sin a52', 'sma525f conexion', 'A52 hallazgo']) {
    assert.deepEqual(searchCases([charging], query).map(({ id }) => id), ['charge']);
  }
  assert.deepEqual(searchCases([charging], 'A52s no carga'), []);
});

test('sube las fichas revisadas y prefiere una variante explícita', () => {
  const generic = { ...charging, id: 'generic', variant: '', checks: [] };
  const reviewed = { ...charging, id: 'reviewed', reviewed_at: '2026-12-01' };
  assert.deepEqual(searchCases([generic, charging, reviewed], 'A52 cargador').map(({ id }) => id),
    ['reviewed', 'charge', 'generic']);
  assert.deepEqual(searchCases([generic, reviewed], 'SM-A525F').map(({ id }) => id), ['reviewed']);
});
