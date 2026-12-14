import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import * as D from '../js/duell-core.js';
import { neuerTrainer, gegnerZug, spielerZug } from '../js/lernen-core.js';

const pool = JSON.parse(readFileSync(new URL('../lernen/duell.json', import.meta.url)));

test('Duell-Puzzles: genug, schwer, keine doppelt', () => {
  assert.ok(pool.length >= 300);
  assert.equal(new Set(pool.map(p => p[0])).size, pool.length);
  assert.ok(pool.every(p => p[3] >= 1800 && /^[A-Za-z0-9]{5}$/.test(p[0])));
});

test('jedes Duell-Puzzle ist mit dem Trainer lösbar', () => {
  for (const [id, fen, zuege] of pool) {
    const t = neuerTrainer({ fen, zuege: zuege.split(' '), mattGenuegt: true, spieler: new Chess(fen).turn() === 'w' ? 'b' : 'w' });
    while (!t.fertig) {
      if (gegnerZug(t)) continue;
      const u = t.zuege[t.i];
      assert.equal(spielerZug(t, u.slice(0, 2), u.slice(2, 4), u[4]), 'richtig', id);
    }
  }
});

test('Auswahl: 60 verschiedene Puzzles aus dem Vorrat', () => {
  const ids = D.waehlePuzzles(pool);
  assert.equal(ids.length, D.LISTE_LANG);
  assert.equal(new Set(ids).size, D.LISTE_LANG);
  assert.notDeepEqual(ids, D.waehlePuzzles(pool));
});

const d = (extra = {}) => ({ id: 'x', von: 'a', an: 'b', status: 'laeuft', von_start: null, an_start: null, von_richtig: 0, an_richtig: 0, von_falsch: 0, an_falsch: 0, von_ms: null, an_ms: null, sieger: null, geaendert: '2026-12-14T10:00:00Z', ...extra });

test('Sicht und Sortierung', () => {
  const lauf = d({ von_richtig: 10, von_ms: 125000, an_richtig: 3, an_falsch: 2 });
  assert.equal(D.sicht(lauf, 'b').ich.richtig, 3);
  assert.equal(D.sicht(lauf, 'b').er.ms, 125000);
  assert.equal(D.ordneDuelle([lauf], 'a').wartet.length, 1);
  assert.equal(D.ordneDuelle([lauf], 'b').dran.length, 1);
  assert.equal(D.ordneDuelle([d({ status: 'angefragt' })], 'b').anMich.length, 1);
  assert.equal(D.standText(D.sicht(lauf, 'b').er), '2:05');
  assert.equal(D.standText(D.sicht(lauf, 'b').ich), '3 von 10');
});

test('Ausgang und veraltete Antworten', () => {
  assert.equal(D.ausgang(d({ status: 'beendet', sieger: 'a' }), 'a'), 'Gewonnen');
  assert.equal(D.ausgang(d({ status: 'beendet', sieger: 'a' }), 'b'), 'Verloren');
  assert.equal(D.ausgang(d({ status: 'beendet' }), 'b'), 'Unentschieden');
  assert.equal(D.neuer(d({ geaendert: '2026-12-14T10:00:05Z' }), d()), false);
  assert.equal(D.neuer(d(), d({ geaendert: '2026-12-14T10:00:05Z' })), true);
});
