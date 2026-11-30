// Tests ohne Browser und ohne Netz: node --test tests/loesung.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { mattZug, verloren } from '../js/matt.js';
import { neuerTrainer, gegnerZug, spielerZug, tipp, loesungSan, zielErreicht } from '../js/lernen-core.js';
import { ausLichess, stufe, WINKEL } from '../js/lichess-puzzle.js';

const PUZ = JSON.parse(readFileSync(new URL('../lernen/puzzles.json', import.meta.url), 'utf8'));
const END = JSON.parse(readFileSync(new URL('../lernen/endspiel.json', import.meta.url), 'utf8'));
const stellung = id => { const s = END.stellungen.find(x => x.id === id); return neuerTrainer({ fen: s.fen, zuege: s.zuege }); };

test('Anderer Weg zum Matt zählt: Dd4 statt Df4, danach Matt', () => {
  const t = stellung('dame-matt-3a');
  assert.equal(spielerZug(t, 'd6', 'd4'), 'richtig');
  assert.equal(t.fehler, 0); assert.equal(t.fertig, false);
  assert.ok(gegnerZug(t), 'der Gegner verteidigt sich selbst');
  assert.equal(tipp(t), 'd4'); assert.match(loesungSan(t), /#$/);
  assert.equal(spielerZug(t, 'd4', 'a4'), 'richtig');
  assert.ok(t.fertig && t.chess.isCheckmate());
});
test('Sofortiges Matt zählt auch in einer längeren Aufgabe', () => {
  const t = stellung('dame-matt-3a');
  assert.equal(spielerZug(t, 'd6', 'a3'), 'richtig');
  assert.ok(t.fertig && t.chess.isCheckmate());
});
test('Ein Zug ohne sicheres Matt bleibt falsch und wird nicht gespielt', () => {
  const t = stellung('dame-matt-3a'), vorher = t.chess.fen();
  assert.equal(spielerZug(t, 'd6', 'b4'), 'falsch');   // die Dame wird geschlagen
  assert.equal(t.fehler, 1); assert.equal(t.chess.fen(), vorher);
});
test('Lichess-Puzzle zählt wie bei Lichess: Lösungszug oder sofortiges Matt, sonst nichts', () => {
  const s = END.stellungen.find(x => x.id === 'dame-matt-3a');
  const neu = () => neuerTrainer({ fen: s.fen, zuege: s.zuege, mattGenuegt: true });
  assert.equal(spielerZug(neu(), 'd6', 'd4'), 'falsch');    // führt auch zum Matt, steht aber nicht in der Lösung
  assert.equal(spielerZug(neu(), 'd6', 'a3'), 'richtig');   // sofort matt
});
test('Patt ist kein Matt', () => {
  const t = neuerTrainer({ fen: '7k/8/5K2/8/8/8/6Q1/8 w - - 0 1', zuege: ['g2g7'] });
  assert.equal(spielerZug(t, 'g2', 'g6'), 'falsch');   // Dg6 setzt patt
  assert.equal(t.fehler, 1); assert.equal(t.chess.turn(), 'w');
});
test('Mattsuche bestätigt jede gespeicherte Lichess-Lösung der Matt-Themen', () => {
  const start = Date.now();
  for (const g of ['matt1', 'matt2', 'matt3']) for (const [id, fen, zuege] of PUZ[g].puzzles) {
    const l = zuege.split(' '), c = new Chess(fen);
    for (let i = 0; i < l.length; i++) {
      c.move({ from: l[i].slice(0, 2), to: l[i].slice(2, 4), promotion: l[i][4] });
      if (i % 2 === 1) assert.ok(verloren(c, (l.length - 1 - i) / 2), `${g} ${id} Halbzug ${i}`);
    }
  }
  assert.ok(Date.now() - start < 60000);
});
test('Matt in 1 nicht gefunden, wo keines ist', () => {
  assert.equal(mattZug(new Chess(), 2), null);
});
test('Endspiel ohne Matt: Ziel Umwandlung, Schlagen oder Remis', () => {
  assert.equal(zielErreicht('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', { from: 'e7', to: 'e8', promotion: 'q' }, 'gewinn'), true);
  assert.equal(zielErreicht('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', { from: 'e1', to: 'e2' }, 'gewinn'), false);
  assert.equal(zielErreicht('8/6kP/8/8/8/8/8/K7 b - - 0 1', { from: 'g7', to: 'h7' }, 'remis'), true);
});

const ANTWORT = { game: { pgn: 'd4 d5 c4 e6 Nc3 c6 Nf3 dxc4 a4 Bd7 e3 b5 axb5 cxb5 Ne5 Nf6 Qf3 Bd6 Qxa8 Bxe5 dxe5 Nd5 Nxd5 exd5 Qxd5 O-O Rxa7 Qe7 Qxb5 Rd8 Rb7 Qe8 Qxc4 Rc8 Qd3 Rxc1+ Kd2 Rc8 Be2 Rd8 Kc1 Bc6 Rxb8 Rxb8 Rd1 Qxe5 Qd4 Qc7 Kb1 Qb7 Bf3 Bxf3' },
  puzzle: { id: 'JypAq', rating: 648, solution: ['d4d8', 'b8d8', 'd1d8'], fen: '1r4k1/1q3ppp/8/8/3Q4/4Pb2/1P3PPP/1K1R4 w - - 0 1', lastMove: 'c6f3' } };
test('Antwort von Lichess wird zu einer spielbaren Aufgabe', () => {
  const [id, fen, zuege, wertung] = ausLichess(ANTWORT);
  assert.deepEqual([id, zuege, wertung], ['JypAq', 'c6f3 d4d8 b8d8 d1d8', 648]);
  assert.equal(fen.split(' ')[0], PUZ.matt2.puzzles.find(p => p[0] === 'JypAq')[1].split(' ')[0], 'wie das gespeicherte Puzzle');
  const t = neuerTrainer({ fen, zuege: zuege.split(' '), spieler: 'w', mattGenuegt: true });
  gegnerZug(t); assert.equal(spielerZug(t, 'd4', 'd8'), 'richtig'); gegnerZug(t); assert.equal(spielerZug(t, 'd1', 'd8'), 'richtig'); assert.ok(t.fertig);
});
test('Unstimmige Antworten werden abgelehnt; Schwierigkeit passt zum Rating; jedes Thema hat einen Winkel', () => {
  assert.throws(() => ausLichess({ ...ANTWORT, puzzle: { ...ANTWORT.puzzle, solution: ['a1a8'] } }));
  assert.throws(() => ausLichess({ ...ANTWORT, puzzle: { ...ANTWORT.puzzle, fen: '8/8/8/8/8/8/8/K6k w - - 0 1' } }));
  assert.deepEqual([stufe(null), stufe(600), stufe(1100), stufe(1500), stufe(2000)], ['easier', 'easiest', 'easier', 'normal', 'harder']);
  assert.deepEqual(Object.keys(PUZ).filter(g => !WINKEL[g]), []);
});
