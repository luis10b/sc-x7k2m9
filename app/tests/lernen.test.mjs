// Tests ohne Browser: node --test tests/lernen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { GRUPPEN, OEFFNUNGEN, STRATEGIEN, ENDSPIEL } from '../js/lernen-daten.js';
import { linie, neuerTrainer, gegnerZug, spielerZug, spielerDran, tipp, loesungSan, START_FEN } from '../js/lernen-core.js';

const lies = f => JSON.parse(readFileSync(new URL('../lernen/' + f, import.meta.url), 'utf8'));
const PUZ = lies('puzzles.json'), END = lies('endspiel.json');

test('Eröffnungen: eindeutige Ids, gültige Gruppen, jede Linie spielbar', () => {
  assert.equal(new Set(OEFFNUNGEN.map(o => o.id)).size, OEFFNUNGEN.length);
  const gruppen = new Set(GRUPPEN.map(g => g.id));
  for (const o of OEFFNUNGEN) {
    assert.ok(gruppen.has(o.gruppe), o.id + ': Gruppe');
    assert.ok(o.fuer === 'w' || o.fuer === 'b', o.id + ': fuer');
    const z = linie(o.zuege);
    assert.ok(z.length >= 10, o.id + ': zu kurz');
    assert.ok(o.plan.length >= 3 && o.idee && o.name, o.id + ': Inhalt');
    for (const k of Object.keys(o.kommentare)) assert.ok(Number(k) < z.length, `${o.id}: Kommentar ${k} ausserhalb`);
    // Kommentare gehören zu Zügen, die der Lernende selbst spielt oder zu seinem Gegner; mindestens 4 Stück
    assert.ok(Object.keys(o.kommentare).length >= 3, o.id + ': zu wenig Kommentare');
  }
});

test('Gruppen: Weiss-Eröffnungen sind für Weiss, die Verteidigungen für Schwarz', () => {
  for (const o of OEFFNUNGEN) assert.equal(o.fuer, o.gruppe === 'weiss' ? 'w' : 'b', o.id);
  // Verteidigung gegen 1.e4 beginnt mit e4, gegen 1.d4 mit d4
  for (const o of OEFFNUNGEN.filter(o => o.gruppe === 'e4')) assert.ok(o.zuege.startsWith('e4 '), o.id);
  for (const o of OEFFNUNGEN.filter(o => o.gruppe === 'd4')) assert.ok(o.zuege.startsWith('d4 '), o.id);
});

test('Fallen: Légals Matt endet mit Schachmatt', () => {
  const o = OEFFNUNGEN.find(x => x.falle);
  const z = linie(o.falle.zuege);
  assert.ok(new Chess(z[z.length - 1].fen).isCheckmate());
});

test('Keine Eszett und keine Ausrufezeichen in den Texten', () => {
  const alle = JSON.stringify([OEFFNUNGEN, STRATEGIEN, ENDSPIEL]);
  assert.ok(!alle.includes('ß') && !alle.includes('!'));
});

test('Strategien und Endspiel verweisen nur auf vorhandene Puzzles und Stellungen', () => {
  const ids = new Set(END.stellungen.map(s => s.id));
  for (const s of STRATEGIEN) { assert.ok(s.text.length && s.merke, s.id); s.puzzles.forEach(g => assert.ok(PUZ[g], s.id + ' -> ' + g)); }
  for (const e of ENDSPIEL) { assert.ok(e.text.length, e.id); e.ueben.forEach(i => assert.ok(ids.has(i), e.id + ' -> ' + i)); e.puzzles.forEach(g => assert.ok(PUZ[g], e.id + ' -> ' + g)); }
});

test('Puzzles: jede Aufgabe beginnt mit einem legalen Zug und lässt sich bis zum Ende spielen', () => {
  let n = 0;
  for (const [g, d] of Object.entries(PUZ)) {
    assert.ok(d.puzzles.length >= 10, g + ': zu wenig');
    for (const [id, fen, zuege] of d.puzzles) {
      const t = neuerTrainer({ fen, zuege: zuege.split(' '), mattGenuegt: true, spieler: new Chess(fen).turn() === 'w' ? 'b' : 'w' });   // Lichess: der erste Zug ist der des Gegners
      for (let k = 0; k < 20 && !t.fertig; k++) { gegnerZug(t); if (t.fertig) break; assert.ok(spielerDran(t), id); const u = t.zuege[t.i]; assert.equal(spielerZug(t, u.slice(0, 2), u.slice(2, 4)), 'richtig', `${g}/${id}`); }
      assert.ok(t.fertig && t.fehler === 0, `${g}/${id}`);
      n++;
    }
  }
  assert.ok(n >= 400);
});

test('Endspiel-Stellungen: Lösungszüge sind legal, die Matt-Aufgaben enden mit Matt', () => {
  for (const s of END.stellungen) {
    const t = neuerTrainer({ fen: s.fen, zuege: s.zuege });
    for (let k = 0; k < 40 && !t.fertig; k++) { gegnerZug(t); if (t.fertig) break; const u = t.zuege[t.i]; assert.equal(spielerZug(t, u.slice(0, 2), u.slice(2, 4)), 'richtig', s.id); }
    assert.ok(t.fertig, s.id);
    if (/Matt/.test(s.ziel)) assert.ok(t.chess.isCheckmate(), s.id + ' endet nicht mit Matt');
  }
});

test('Trainer: falscher Zug zählt, wird nicht gespielt; Tipp und Lösung stimmen; Matt-Alternative zählt', () => {
  const t = neuerTrainer({ fen: START_FEN, zuege: ['e2e4', 'e7e5', 'g1f3'], spieler: 'w' });
  assert.equal(spielerZug(t, 'a2', 'a3'), 'falsch'); assert.equal(t.fehler, 1); assert.equal(t.chess.fen(), START_FEN);
  assert.equal(spielerZug(t, 'e2', 'e5'), 'illegal');
  assert.equal(tipp(t), 'e2'); assert.equal(loesungSan(t), 'e4');
  assert.equal(spielerZug(t, 'e2', 'e4'), 'richtig');
  assert.ok(gegnerZug(t)); assert.equal(t.chess.turn(), 'w');
  const m = neuerTrainer({ fen: '6k1/5ppp/8/8/8/8/5PPP/RR4K1 w - - 0 1', zuege: ['a1a8'], mattGenuegt: true });
  assert.equal(spielerZug(m, 'b1', 'b8'), 'richtig'); assert.ok(m.fertig);
});
