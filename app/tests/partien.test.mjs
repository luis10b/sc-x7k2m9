import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zusammen, kennzahlen, tagName, formatVon } from '../js/partien-core.js';
import { uebersicht } from '../js/fehler-core.js';
import { unbekannte } from '../js/partien-core.js';
import { wertungenAus, zielFuer, mitZeitformat } from '../js/heute-plan.js';

const profil = { chesscom: ['Alex'], lichess: '' };
const neu = (id, ts, timeClass, result = 'Sieg') => ({ id, account: 'alex', ts, timeClass, result, farbe: 'w', pgn: '1. e4 *' });

test('Alle Zeitformate in einer Liste, neueste zuerst, Analyse wird dazugelegt', () => {
  const alt = { id: 'b', account: 'Alex', ts: 20, time_class: 'blitz', color: 'Weiss', result: 'Niederlage', accuracy: 71.4, counts: { Blunder: 1, Mistake: 2 }, pgn: '[Black "Kim"]\n\n1. e4 *', moves: 1 };
  const l = zusammen([neu('a', 10, 'bullet'), neu('b', 20, 'blitz', 'Niederlage'), neu('x', 30, 'daily')], [alt], {}, profil);
  assert.deepEqual(l.map(g => [g.id, g.format]), [['x', 'daily'], ['b', 'blitz'], ['a', 'bullet']]);
  assert.equal(l[1].acc, 71.4); assert.equal(l[1].fehler, 3); assert.equal(l[0].acc, null);
});

test('Ältere analysierte Partien bleiben, fremde Accounts nicht', () => {
  const g = { id: 'c', account: 'alex', ts: 5, time_class: 'rapid', color: 'Schwarz', result: 'Remis', pgn: '[White "Kim"]\n\n1. e4 *', moves: 1 };
  const l = zusammen([], [g, { ...g, id: 'd', account: 'jemand' }], {}, profil);
  assert.equal(l.length, 1); assert.equal(l[0].gegner, 'Kim');
});

test('Kennzahlen und Tagesnamen', () => {
  const k = kennzahlen([{ result: 'Sieg', acc: 80 }, { result: 'Niederlage', acc: 61 }, { result: 'Remis', acc: null }]);
  assert.deepEqual(k, { n: 3, siege: 1, niederlagen: 1, remis: 1, gerechnet: 2, acc: 71 });
  const jetzt = new Date(2026, 11, 14, 18), s = d => d.getTime() / 1000;
  assert.equal(tagName(s(new Date(2026, 11, 14, 1)), jetzt), 'Heute');
  assert.equal(tagName(s(new Date(2026, 11, 13, 23)), jetzt), 'Gestern');
  assert.equal(tagName(s(new Date(2026, 11, 2, 12)), jetzt), '02.12.');
  assert.equal(formatVon('classical'), 'rapid');
});

test('Fehler-Seite: Muster, Phasen und Patzer, ohne Ungenauigkeiten', () => {
  const e = (cls, tag, phase) => ({ class: cls, tag, phase, fen_before: 'x w - -', move_number: 3 });
  const u = uebersicht([{ errors: [e('Blunder', 'Figur eingestellt', 'Endspiel'), e('Mistake', 'Figur eingestellt', 'Endspiel'), e('Inaccuracy', 'Gabel zugelassen', 'Eröffnung')] }, { errors: [] }]);
  assert.deepEqual(u.muster, [['Figur eingestellt', 2]]);
  assert.equal(u.phasen.Endspiel, 2); assert.equal(u.proPartie, 1); assert.equal(u.patzer, 1); assert.equal(u.sauber, 1);
});

test('Rating je Zeitformat für die Startseite', () => {
  const g = (timeClass, ts, myRating) => ({ timeClass, ts, myRating, result: 'Sieg' });
  const w = wertungenAus([g('blitz', 20, 900), g('rapid', 5, 1200), g('blitz', 10, 880)], { rapid: 1210 }, 'alex', 'chess.com');
  assert.equal(w.rapid.value, 1210); assert.equal(w.blitz.value, 900); assert.equal(w.bullet.value, null);
  assert.deepEqual(w.blitz.hist.map(h => h[1]), [880, 900]);
});

test('Ziel-Rating gehört zum Zeitformat, in dem es gesetzt wurde', () => {
  const p = { timeClass: '', goal: 1200 };
  assert.equal(zielFuer(p), 1200);
  const blitz = mitZeitformat(p, 'blitz');
  assert.equal(zielFuer(blitz), null);
  assert.equal(zielFuer(mitZeitformat(blitz, 'rapid')), 1200);
});

test('Neue Partie erkennen: nur was weder in der Liste steht noch schon gemeldet ist', () => {
  assert.deepEqual(unbekannte([{ id: 'cc:1' }], ['cc:1', 'cc:2', null, 'cc:3'], new Set(['cc:3'])), ['cc:2']);
});
