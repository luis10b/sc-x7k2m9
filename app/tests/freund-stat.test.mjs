import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freundStatistik } from '../js/freund-stat-core.js';

const TAG = 86400, jetzt = 100 * TAG;
const spiel = (tageHer, rating, result, timeClass = 'blitz', ccAcc = null) => ({ timeClass, ts: jetzt - tageHer * TAG + 100, myRating: rating, result, ccAcc });

test('Rating, Änderung und Siege eines Freundes in einem Zeitformat und Zeitraum', () => {
  const games = [spiel(10, 1000, 'Sieg'), spiel(5, 1010, 'Sieg'), spiel(2, 1030, 'Sieg'), spiel(1, 1020, 'Niederlage'), spiel(0.5, 1040, 'Sieg'), spiel(3, 1500, 'Sieg', 'rapid')];
  const s7 = freundStatistik(games, { blitz: 1045 }, 'blitz', 7, jetzt);
  assert.equal(s7.wert, 1045);
  assert.equal(s7.delta, 1045 - 1000);          // Start = letzter Wert vor den 7 Tagen (Partie vor 10 Tagen)
  assert.equal(s7.sieg.n, 4); assert.equal(s7.sieg.text, '75 %');
  const s1 = freundStatistik(games, { blitz: 1045 }, 'blitz', 1, jetzt);
  assert.equal(s1.sieg.n, 2); assert.equal(s1.sieg.text, '50 %');
  assert.equal(freundStatistik(games, {}, 'rapid', 7, jetzt).wert, 1500);   // ohne aktuellen Wert zählt die letzte Partie
});

test('Genauigkeit nur aus Partien, die Chess.com geprüft hat', () => {
  const games = [spiel(1, 1000, 'Sieg', 'blitz', 80), spiel(2, 1000, 'Sieg', 'blitz', 60), spiel(2, 1000, 'Niederlage', 'blitz', null)];
  const s = freundStatistik(games, { blitz: 1000 }, 'blitz', 7, jetzt);
  assert.equal(s.acc.text, '70 %'); assert.equal(s.acc.n, 2);
  assert.equal(freundStatistik([spiel(1, 1000, 'Sieg')], {}, 'blitz', 7, jetzt).acc.text, '–');
});

test('Ohne Partien im Zeitformat: kein Wert, keine Zahlen', () => {
  const s = freundStatistik([], {}, 'bullet', 7, jetzt);
  assert.equal(s.wert, null); assert.equal(s.delta, null); assert.deepEqual(s.verlauf, []); assert.equal(s.sieg.text, '–');
});
