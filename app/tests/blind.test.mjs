// Tests ohne Browser: node --test tests/blind.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { feldFarbe, FILES } from '../js/blind-core.js';
import { fenKarte } from '../js/blind-brett.js';

test('Feldfarben: a1 dunkel, h1 hell, e4 hell, d4 dunkel', () => {
  assert.equal(feldFarbe('a1'), 'dunkel'); assert.equal(feldFarbe('h1'), 'hell');
  assert.equal(feldFarbe('e4'), 'hell'); assert.equal(feldFarbe('d4'), 'dunkel');
  assert.equal(FILES.length, 8);
});
test('FEN in eine Figurenkarte: Grundstellung hat 32 Figuren, e1 ist der weisse König, e8 der schwarze', () => {
  const k = fenKarte('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(Object.keys(k).length, 32);
  assert.deepEqual(k.e1, { t: 'k', c: 'w' }); assert.deepEqual(k.e8, { t: 'k', c: 'b' });
  assert.deepEqual(fenKarte('8/8/8/8/8/8/8/K6k'), { a1: { t: 'k', c: 'w' }, h1: { t: 'k', c: 'b' } });
});
