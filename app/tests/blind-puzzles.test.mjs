// Tests ohne Browser und ohne Netz: «Puzzle blind» und «Matt in 2» spielen echte Lichess-Puzzles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';

const PUZ = JSON.parse(readFileSync(new URL('../lernen/puzzles.json', import.meta.url), 'utf8'));
globalThis.window = globalThis;
globalThis.Chess = Chess;
globalThis.BlindPuzzles = PUZ;
await import('../blind/brett-uebungen.js');
const { GEN, pruefe, taktiken, puzzlePool, matt2Daten, seed } = window.BrettUebungen._intern;

const zug = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

test('Alle Aufgaben stammen aus der Lichess-Datei, ohne Doppelte', () => {
  const ids = new Set(Object.values(PUZ).flatMap(g => g.puzzles.map(p => p[0])));
  assert.equal(taktiken().length, ids.size);
  assert.ok(taktiken().every(p => ids.has(p.id)));
  assert.equal(matt2Daten().length, PUZ.matt2.puzzles.length);
  for (let s = 1; s <= 5; s++) assert.ok(puzzlePool(s).length >= 50, `Stufe ${s}`);
});

test('Jede Aufgabe lässt sich mit der Lichess-Lösung ganz durchspielen', () => {
  const rnd = seed(3);
  for (const ue of ['puzzle', 'matt2']) for (let n = 0; n < 150; n++) {
    const a = GEN[ue](1 + n % 5, rnd);
    const { fen, zuege } = a.daten, c = new Chess(fen);
    let f = a.fragen[0];
    for (let i = 0; i < zuege.length; i += 2) {
      assert.equal(f.daten.fen, c.fen());
      assert.equal(f.soll[0], zuege[i].slice(0, 4));
      c.move(zug(zuege[i]));
      f = a.naechste(true, zuege[i].slice(0, 4));
      if (i + 2 >= zuege.length) assert.equal(f, null);
      else c.move(zug(zuege[i + 1]));
    }
  }
});

test('Wie bei Lichess: nur der Lösungszug oder ein sofortiges Matt', () => {
  const rnd = seed(5);
  for (let n = 0; n < 60; n++) {
    const a = GEN.puzzle(1 + n % 5, rnd), f = a.fragen[0], c = new Chess(f.daten.fen);
    for (const m of c.moves({ verbose: true })) {
      const u = m.from + m.to;
      assert.equal(pruefe(f, u), u === a.daten.zuege[0].slice(0, 4) || m.san.endsWith('#'), `${a.key} ${m.san}`);
    }
    assert.equal(a.naechste(false, 'a1a1'), null, 'nach einem Fehler ist die Aufgabe vorbei');
  }
});
