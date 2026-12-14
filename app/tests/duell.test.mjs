import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import * as D from '../js/duell-core.js';
import { neuerTrainer, gegnerZug, spielerZug } from '../js/lernen-core.js';

const pool = JSON.parse(readFileSync(new URL('../lernen/duell.json', import.meta.url)));

test('Duell-Puzzles: genug, mittelschwer, keine doppelt', () => {
  assert.ok(pool.length >= 300);
  assert.equal(new Set(pool.map(p => p[0])).size, pool.length);
  assert.ok(pool.every(p => p[3] >= 1300 && p[3] <= 1800 && /^[A-Za-z0-9]{5}$/.test(p[0])));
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

const d = (extra = {}) => ({ id: 'x', von: 'a', an: 'b', status: 'laeuft', von_start: null, an_start: null, von_bereit: null, an_bereit: null, von_richtig: 0, an_richtig: 0, von_falsch: 0, an_falsch: 0, von_ms: null, an_ms: null, von_verlauf: [], an_verlauf: [], sieger: null, geaendert: '2026-12-14T10:00:00Z', ...extra });

test('Sicht und Sortierung', () => {
  const lauf = d({ von_richtig: 7, an_richtig: 3, an_falsch: 2, an_verlauf: ['1', '0', '1', '1', '0'] });
  assert.equal(D.sicht(lauf, 'b').ich.richtig, 3);
  assert.equal(D.sicht(lauf, 'b').er.richtig, 7);
  assert.equal(D.sicht(lauf, 'b').ich.verlauf.length, 5);
  assert.equal(D.ordneDuelle([lauf], 'a').dran.length, 1);
  assert.equal(D.ordneDuelle([d({ status: 'angefragt' })], 'b').anMich.length, 1);
});

test('Führung, Bereitschaft, Ausgang und veraltete Antworten', () => {
  assert.deepEqual(D.fuehrung(7, 4), { art: 'vorne', n: 3 });
  assert.deepEqual(D.fuehrung(2, 4), { art: 'hinten', n: 2 });
  assert.equal(D.fuehrung(4, 4).art, 'gleich');
  assert.equal(D.bereitFrisch(1000, 5000), true);
  assert.equal(D.bereitFrisch(1000, 20000), false);
  assert.equal(D.bereitFrisch(null, 20000), false);
  assert.equal(D.ausgang(d({ status: 'beendet', sieger: 'a' }), 'a'), 'Gewonnen');
  assert.equal(D.ausgang(d({ status: 'beendet', sieger: 'a' }), 'b'), 'Verloren');
  assert.equal(D.neuer(d({ geaendert: '2026-12-14T10:00:05Z' }), d()), false);
  assert.equal(D.neuer(d(), d({ geaendert: '2026-12-14T10:00:05Z' })), true);
});

test('Fehlerliste: Stellung, Fehlzug und richtiger Zug', () => {
  const karte = new Map(pool.map(p => [p[0], p]));
  const [id, fen, zuege] = pool[0], z = zuege.split(' ');
  const c = new Chess(fen);
  c.move({ from: z[0].slice(0, 2), to: z[0].slice(2, 4), promotion: z[0][4] });
  const falsch = c.moves({ verbose: true }).find(m => m.from + m.to !== z[1].slice(0, 4) && !m.promotion);
  const liste = D.fehlerListe([id, pool[1][0]], [`1:${falsch.from}${falsch.to}`, '1', '0'], karte);
  assert.equal(liste.length, 2);
  assert.equal(liste[0].nr, 1);
  assert.equal(liste[0].fen, c.fen());
  assert.equal(liste[0].falsch.san, falsch.san);
  assert.equal(liste[0].richtig.von + liste[0].richtig.nach, z[1].slice(0, 4));
  assert.equal(liste[1].nr, 3);
  assert.equal(liste[1].falsch, null);
});

test('Ziel und Fehlergrenze stimmen mit der Datenbank überein', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261215_duell_rennen.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`when r >= ${D.ZIEL} or f >= ${D.MAX_FEHLER} then 'beendet'`));
});

test('die Seite des Duells lässt sich laden (Schreibfehler fallen auf)', async () => {
  await import('../js/duell.js');
});
