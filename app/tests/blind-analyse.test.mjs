// Tests ohne Browser: node --test tests/blind-analyse.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { zuegeAusPgn, endwert, zeilen, zusammenfassung, kurve, protokollEintrag, profilStand } from '../js/blind-analyse-core.js';

test('PGN: Züge mit SAN, UCI und Farbe, Stellungen davor und danach, auch ab einer Startstellung', () => {
  const a = zuegeAusPgn('1. e4 e5 2. Nf3 *');
  assert.equal(a.zuege.length, 3); assert.equal(a.fens.length, 4);
  assert.deepEqual(a.zuege.map(z => [z.san, z.uci, z.farbe]), [['e4', 'e2e4', 'w'], ['e5', 'e7e5', 'b'], ['Nf3', 'g1f3', 'w']]);
  const b = zuegeAusPgn('[SetUp "1"]\n[FEN "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1"]\n\n1. Qg7# 1-0');
  assert.equal(b.zuege[0].san, 'Qg7#'); assert.ok(new Chess(b.fens[1]).isCheckmate());
});
test('Endwerte: Matt und Remis ohne Engine', () => {
  assert.deepEqual(endwert('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), { cp: -10000, best: null, fertig: true });
  assert.equal(endwert('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').cp, 0);
  assert.equal(endwert('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), null);
});
test('Zeilen: Klassen nach Verlust der Gewinnchance, Bester Zug bei gleichem UCI, beide Seiten aus eigener Sicht', () => {
  const zuege = [{ i: 0, san: 'e4', uci: 'e2e4', farbe: 'w' }, { i: 1, san: 'e5', uci: 'e7e5', farbe: 'b' }, { i: 2, san: 'Qh5', uci: 'd1h5', farbe: 'w' }, { i: 3, san: 'Nc6', uci: 'b8c6', farbe: 'b' }, { i: 4, san: 'Qxf7#', uci: 'h5f7', farbe: 'w' }];
  const evals = [20, 25, 25, -450, -450, 10000];   // Zug 2 (Weiss) verliert viel: 25 -> -450
  const bests = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'h5f7'];
  const z = zeilen(zuege, evals, bests);
  assert.equal(z[0].klasse, 'bester'); assert.equal(z[1].klasse, 'bester');
  assert.equal(z[2].klasse, 'patzer'); assert.ok(z[2].drop > 30);
  assert.equal(z[3].klasse, 'bester');
  assert.equal(z[4].klasse, 'bester');
  const s = zusammenfassung(z);
  assert.equal(s.w.patzer, 1); assert.equal(s.w.n, 3); assert.ok(s.b.acc > s.w.acc);
  assert.deepEqual(zeilen(zuege, [0], [])[0].klasse, null);   // ohne Bewertungen keine Klasse
});
test('Kurve: Prozent aus Weiss-Sicht, Matt wird begrenzt', () => {
  const k = kurve([0, 300, -300, 10000, null]);
  assert.equal(k[0], 50); assert.ok(k[1] > 70 && k[2] < 30 && k[3] > 95); assert.equal(k[4], null);
});
test('Protokoll und Profil-Kennzahlen', () => {
  const e = { am: '2026-11-30T10:00:00Z', ende: '2026-11-30T10:20:00Z', ergebnis: 'sieg', grund: 'Schachmatt', elo: 800, farbe: 'w', zuege: 20, eigeneZuege: 10, illegal: 2, fragenR: 3, fragenF: 1, besteStrecke: 6, blicke: 1, pgn: '1. e4 *', fehler: [] };
  const p = protokollEintrag(e, [{ ply: 4, nr: 3, art: 'frage', text: 'Wo steht …', fen: 'x' }]);
  assert.equal(p.ergebnis, 'sieg'); assert.equal(p.fehler.length, 1); assert.equal(p.analyse, null);
  const q = { ...protokollEintrag({ ...e, ergebnis: 'niederlage', illegal: 4, besteStrecke: 9 }), analyse: { acc: 70 } };
  const st = profilStand([{ ...p, analyse: { acc: 80 } }, q]);
  assert.deepEqual(st, { n: 2, siege: 1, remis: 0, analysiert: 2, acc: 75, illegal: 3, strecke: 9 });
  assert.equal(profilStand([]).acc, null);
});
