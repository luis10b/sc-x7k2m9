// «Matt setzen» und die Gliederung des Reiters «Lernen»: node --test tests/matt-lernen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../vendor/chess.js';
import { ARTEN, NICHT_MOEGLICH, MATTBILDER, mattAufgaben } from '../js/lernen-matt-daten.js';
import { STRATEGIEN, STRATEGIE_GRUPPEN, TAKTIK, TAKTIK_GRUPPEN, LIVE_THEMEN, ENDSPIEL, ENDSPIEL_GRUPPEN } from '../js/lernen-daten.js';
import { startStellung, zustand, verteidigung, tafelUrteil } from '../js/mattuebung-core.js';
import { neuerTrainer, gegnerZug, spielerZug } from '../js/lernen-core.js';
import { mattZug } from '../js/matt.js';
import { WINKEL } from '../js/lichess-puzzle.js';
import { vereine } from '../js/abgleich-core.js';

const PUZ = JSON.parse(readFileSync(new URL('../lernen/puzzles.json', import.meta.url), 'utf8'));
/** Zufall mit festem Startwert, damit der Test immer gleich läuft. */
const zufall = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('Mattbilder: jedes Matt ist erzwungen, nicht kürzer möglich, und die Lösung endet mit Matt', () => {
  const alle = mattAufgaben();
  assert.equal(new Set(alle.map(a => a.id)).size, alle.length);
  assert.ok(MATTBILDER.length >= 12);
  for (const a of alle) {
    const c = new Chess(a.fen), gegner = c.turn() === 'w' ? 'b' : 'w';
    const koenig = c.board().flat().find(p => p && p.type === 'k' && p.color === gegner).square;
    assert.ok(!c.isAttacked(koenig, c.turn()), a.id + ': Gegner steht schon im Schach');
    assert.ok(mattZug(new Chess(a.fen), a.n) !== null, a.id + ': nicht erzwungen');
    if (a.n > 1) assert.equal(mattZug(new Chess(a.fen), a.n - 1), null, a.id + ': geht kürzer');
    const t = neuerTrainer({ fen: a.fen, zuege: a.zuege });
    for (let k = 0; k < 10 && !t.fertig; k++) {
      gegnerZug(t);
      if (t.fertig) break;
      const u = t.zuege[t.i];
      assert.equal(spielerZug(t, u.slice(0, 2), u.slice(2, 4)), 'richtig', a.id);
    }
    assert.ok(t.fertig && t.chess.isCheckmate(), a.id + ': kein Matt am Ende');
  }
});

test('König allein: gewürfelte Stellungen sind fair', () => {
  const rnd = zufall(7);
  for (const art of ARTEN) {
    assert.ok(art.name && art.schritte.length >= 3 && art.merke && art.grenze >= 16, art.id);
    for (let i = 0; i < 60; i++) {
      const c = new Chess(startStellung(art, rnd)), steine = c.board().flat().filter(Boolean);
      assert.equal(c.turn(), 'w');
      assert.equal(steine.filter(p => p.color === 'b').map(p => p.type).join(), 'k');
      assert.equal(steine.filter(p => p.color === 'w' && p.type !== 'k').map(p => p.type).sort().join(), [...art.figuren].sort().join(), art.id);
      assert.ok(!c.moves().some(z => z.endsWith('#')), 'kein Matt in 1');
      const sk = steine.find(p => p.type === 'k' && p.color === 'b').square;
      assert.ok(!c.isAttacked(sk, 'w') && !'ah'.includes(sk[0]) && !'18'.includes(sk[1]));
      if (art.id === 'zweilaeufer') {
        const farben = steine.filter(p => p.type === 'b').map(p => (p.square.charCodeAt(0) + Number(p.square[1])) % 2);
        assert.notEqual(farben[0], farben[1], 'Läufer auf verschiedenen Farben');
      }
    }
  }
});

test('König allein: Matt, Patt, verlorene Figur und Zuggrenze werden erkannt', () => {
  const dame = ARTEN.find(a => a.id === 'dame');
  assert.equal(zustand(new Chess('7k/6Q1/5K2/8/8/8/8/8 b - - 0 1'), dame, 5), 'matt');
  assert.equal(zustand(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), dame, 5), 'patt');
  assert.equal(zustand(new Chess('8/8/4k3/8/8/8/8/4K3 w - - 0 1'), dame, 5), 'figur');
  assert.equal(zustand(new Chess('8/8/4k3/8/8/8/3Q4/4K3 b - - 0 1'), dame, dame.grenze), 'grenze');
  assert.equal(zustand(new Chess('8/8/4k3/8/8/8/3Q4/4K3 b - - 0 1'), dame, 3), 'laeuft');
});

test('König allein: ohne Netz schlägt der König eine ungedeckte Figur, sonst zieht er regelgerecht', () => {
  assert.deepEqual(verteidigung(new Chess('8/8/8/3kQ3/8/8/8/K7 b - - 0 1'), zufall(1)), { from: 'd5', to: 'e5' });
  const c = new Chess('8/8/8/3k4/8/8/6Q1/K7 b - - 0 1'), z = verteidigung(c, zufall(2));
  assert.ok(c.move(z));
});

test('Urteil der Endspieltafel', () => {
  assert.deepEqual(tafelUrteil({ ergebnis: 'loss', bester: 'e5e6', matt: -16 }), { gewinnt: true, bester: 'e5e6', matt: 8 });
  assert.deepEqual(tafelUrteil({ ergebnis: 'draw', bester: 'a1a2', matt: 0 }), { gewinnt: false, bester: 'a1a2', matt: null });
  assert.equal(tafelUrteil({ ergebnis: 'blessed-loss', bester: null }).gewinnt, true);
});

test('Gliederung: jedes Thema steht genau einmal in einer Gruppe und hat Aufgaben', () => {
  const einmal = (gruppen, alle) => assert.deepEqual(gruppen.flatMap(g => g.ids).sort(), alle.map(x => x.id).sort());
  einmal(STRATEGIE_GRUPPEN, STRATEGIEN);
  einmal(TAKTIK_GRUPPEN, TAKTIK);
  for (const g of Object.keys(LIVE_THEMEN)) assert.ok(WINKEL[g] && !PUZ[g], g);
  for (const t of TAKTIK) assert.ok(PUZ[t.id] || LIVE_THEMEN[t.id], t.id);
  for (const b of MATTBILDER) if (b.thema) assert.ok(PUZ[b.thema] || LIVE_THEMEN[b.thema], b.id);
  const gruppen = new Set([...ENDSPIEL_GRUPPEN.map(g => g.id), 'matt']);
  for (const e of ENDSPIEL) assert.ok(gruppen.has(e.gruppe), e.id);
  assert.equal(new Set(ENDSPIEL.map(e => e.id)).size, ENDSPIEL.length);
  const texte = JSON.stringify([ARTEN, NICHT_MOEGLICH, MATTBILDER, TAKTIK, LIVE_THEMEN, ENDSPIEL]);
  assert.ok(!texte.includes('ß') && !texte.includes('!'));
});

test('Abgleich: beim Matt gegen den König bleibt die beste (kleinste) Zugzahl', () => {
  const hier = JSON.stringify({ matt: { dame: { mal: 2, best: 9 } } }), dort = JSON.stringify({ matt: { dame: { mal: 5, best: 14 }, turm: { mal: 1, best: 20 } } });
  assert.deepEqual(JSON.parse(vereine('sc.lernen', hier, dort)).matt, { dame: { mal: 5, best: 9 }, turm: { mal: 1, best: 20 } });
});
