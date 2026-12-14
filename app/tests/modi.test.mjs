import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fehler-core.js';
import * as S from '../js/sturm-core.js';
import * as R from '../js/raten-core.js';

const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
const spiel = { id: 'cc:1', date: '2026-12-01', errors: [
  { class: 'Blunder', best: 'Qh4#', san: 'Nc6', move_number: 2, fen_before: FEN },
  { class: 'Inaccuracy', best: 'd5', san: 'h6', move_number: 3, fen_before: FEN },
] };

test('Fehler-Puzzles: nur richtige Fehler, Wiederholung nach Abstand', () => {
  const a = F.aufgaben([spiel]);
  assert.equal(a.length, 1);
  assert.equal(a[0].farbe, 'b');
  assert.ok(F.istLoesung(a[0], 'Qh4'));
  assert.equal(F.faellig(a, {}, '2026-12-14').length, 1);
  const s = F.merke({}, a[0].id, true, '2026-12-14');
  assert.equal(F.faellig(a, s, '2026-12-14').length, 0);
  assert.equal(F.faellig(a, s, '2026-12-15').length, 1);
  const s2 = F.merke(s, a[0].id, true, '2026-12-15');
  assert.equal(s2[a[0].id].faellig, '2026-12-18');
});

test('Sturm: leicht vor schwer, keine doppelten, Kalenderwoche', () => {
  const pool = [['b', '', '', 1500], ['a', '', '', 700], ['a', '', '', 700], ['c', '', '', 2000]];
  assert.deepEqual(S.reihenfolge(pool, () => 0).map(p => p[0]), ['a', 'b', 'c']);
  assert.equal(S.auswahl(Array.from({ length: 500 }, (_, i) => i), 50).length, 50);
  assert.equal(S.woche(new Date(2026, 11, 14)), '2026-W51');
  assert.equal(S.woche(new Date(2027, 0, 1)), '2026-W53');
});

test('Wertung raten: Punkte und Prüfung der Partie', () => {
  assert.equal(R.punkte(1500, 1500), 100);
  assert.equal(R.punkte(1000, 1600), 0);
  const zuege = 'Nf3 Nf6 Ng1 Ng8 '.repeat(8).trim();
  const g = { variant: 'standard', moves: zuege, players: { white: { rating: 1400 }, black: { rating: 1500 } } };
  assert.equal(R.pruefe(g).elo, 1450);
  assert.equal(R.pruefe({ ...g, players: { white: { rating: 900 }, black: { rating: 1500 } } }), null);
  assert.equal(R.pruefe({ ...g, moves: 'e4 e5' }), null);
  assert.equal(R.pruefe({ ...g, speed: 'ultraBullet' }), null);
  const t = (key, limit) => ({ variant: { key: 'standard' }, nbPlayers: 50, perf: { key }, clock: { limit } });
  assert.deepEqual(R.turniere([t('bullet', 60), t('rapid', 600), t('blitz', 300)]), [t('rapid', 600)]);
  assert.deepEqual(R.turniere([t('bullet', 60), t('blitz', 180), t('blitz', 300)]), [t('blitz', 300)]);
});
