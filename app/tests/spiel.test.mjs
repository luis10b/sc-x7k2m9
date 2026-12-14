// Tests ohne Browser: node --test tests/spiel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, ZEITEN, zeitAus, neuePartie, brettAus, ziehe, uhrTick, uhrText, aufgeben, zuruecknehmen, ergebnisFuer, eigeneZuege, zaehlt, pgnVon, waehleBotZug, startWertung, neueWertung } from '../js/spiel-core.js';
import { zuegeAusPgn, zeilen } from '../js/blind-analyse-core.js';
import { naechsterFehler, wertText, sanDe } from '../js/spiel-analyse.js';
import { Chess } from '../vendor/chess.js';

const gegenLeo = (extra = {}) => neuePartie({ gegner: { art: 'bot', id: 'leo' }, farbe: 'w', zeit: '0', jetzt: 1000, ...extra });
const spiele = (p, ...zuege) => zuege.forEach(z => assert.ok(ziehe(p, z.slice(0, 2), z.slice(2, 4), z[4]), z));

test('Eine Partie bis zum Matt; danach geht nichts mehr', () => {
  const p = gegenLeo();
  spiele(p, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual(p.ende, { resultat: '0-1', grund: 'Schachmatt' });
  assert.equal(ergebnisFuer(p), 'niederlage'); assert.equal(ergebnisFuer(p, 'b'), 'sieg');
  assert.equal(ziehe(p, 'a2', 'a3'), null);
  assert.equal(zaehlt(p), true);
});
test('Illegale Züge werden abgelehnt, Umwandlung nimmt die gewählte Figur', () => {
  const p = gegenLeo();
  assert.equal(ziehe(p, 'e2', 'e5'), null);
  spiele(p, 'a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6');
  assert.equal(ziehe(p, 'b7', 'a8', 'n').san, 'bxa8=N');
});
test('Dreimal dieselbe Stellung ist Remis, auch nach dem Speichern', () => {
  const p = gegenLeo();
  spiele(p, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1');
  const geladen = JSON.parse(JSON.stringify(p));
  assert.ok(ziehe(geladen, 'f6', 'g8'));
  assert.equal(geladen.ende.grund, 'Dreimal dieselbe Stellung');
  assert.equal(ergebnisFuer(geladen), 'remis');
});
test('Uhr: läuft ab dem ersten Zug, mit Zuschlag; abgelaufen verliert', () => {
  const p = gegenLeo({ zeit: '3+2' });
  assert.deepEqual(p.uhr, { w: 180000, b: 180000 });
  assert.equal(uhrTick(p, 5000), false); assert.equal(p.uhr.w, 180000);   // vor dem ersten Zug steht die Uhr
  spiele(p, 'e2e4');
  assert.equal(p.uhr.w, 180000);                                          // erster Zug ohne Zuschlag
  uhrTick(p, 10000); assert.equal(p.uhr.b, 170000);
  spiele(p, 'e7e5'); assert.equal(p.uhr.b, 172000);
  assert.equal(uhrTick(p, 200000), true);
  assert.deepEqual(p.ende, { resultat: '0-1', grund: 'Zeit abgelaufen' });
  assert.equal(zeitAus('0'), null);
  assert.ok(ZEITEN.every(z => z.id === '0' || zeitAus(z.id)));
  assert.deepEqual([uhrText(180000), uhrText(65000), uhrText(9400)], ['3:00', '1:05', '0:09.4']);
});
test('Aufgeben und Zurücknehmen; mit zurückgenommenem Zug zählt die Partie nicht', () => {
  const p = gegenLeo();
  assert.equal(zuruecknehmen(p), false);
  spiele(p, 'e2e4', 'e7e5', 'g1f3', 'b8c6');
  assert.equal(zuruecknehmen(p), true);
  assert.deepEqual(p.zuege, ['e4', 'e5']);
  aufgeben(p, 'w');
  assert.equal(p.ende.resultat, '0-1'); assert.equal(zaehlt(p), false); assert.equal(zuruecknehmen(p), false);
  const s = gegenLeo({ farbe: 'b' });
  spiele(s, 'e2e4');
  assert.equal(zuruecknehmen(s), false);                                   // als Schwarz noch nichts Eigenes gezogen
  spiele(s, 'e7e5', 'g1f3');
  assert.equal(zuruecknehmen(s), true); assert.deepEqual(s.zuege, ['e4']);
  assert.deepEqual([eigeneZuege(p), eigeneZuege(s)], [1, 0]);
});
test('PGN lässt sich für die Analyse lesen, Namen und Ergebnis stehen drin', () => {
  const p = gegenLeo();
  spiele(p, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  const pgn = pgnVon(p, { weiss: 'Luis', schwarz: 'Läufer Leo' });
  assert.match(pgn, /\[White "Luis"\]/); assert.match(pgn, /\[Result "0-1"\]/);
  const a = zuegeAusPgn(pgn);
  assert.equal(a.zuege.length, 4);
  const r = zeilen(a.zuege, [0, -50, -50, -10000, -10000], [null, null, 'e2e4', 'd8h4']);
  assert.equal(r[2].klasse, 'patzer'); assert.equal(r[3].klasse, 'bester');
  assert.equal(naechsterFehler(r, 0), 1);   // schon 1. f3 ist ungenau assert.equal(naechsterFehler(r, 3), 3); assert.equal(naechsterFehler(r, 0, 'b'), 0);
  assert.deepEqual([wertText(140), wertText(-35), wertText(0), wertText(9999)], ['+1.4', '−0.3', '0.0', 'Matt']);
  assert.equal(sanDe('Qxh4#'), 'Dxh4#');
});
test('Bots: legale Züge, schwache streuen, starke nehmen den besten', () => {
  const c = new Chess(), alle = c.moves({ verbose: true }).map(m => m.from + m.to);
  const suche = { best: 'e2e4', zuege: [{ zug: 'e2e4', cp: 40 }, { zug: 'd2d4', cp: 30 }, { zug: 'g2g4', cp: -400 }] };
  assert.equal(waehleBotZug(suche, BOTS.find(b => b.uci), alle), 'e2e4');
  let n = 0;
  const zufall = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  const zaehle = id => { const o = {}; for (let i = 0; i < 2000; i++) { const z = waehleBotZug(suche, BOTS.find(b => b.id === id), alle, zufall); assert.ok(alle.includes(z)); o[z] = (o[z] || 0) + 1; } return o; };
  const schwach = zaehle('bruno'), mittel = zaehle('tara');
  assert.ok(Object.keys(schwach).length > 10, 'Bruno spielt auch beliebige Züge');
  assert.ok(mittel.e2e4 > schwach.e2e4, 'Tara trifft öfter den besten Zug');
  assert.ok((mittel.g2g4 || 0) < 40, 'Tara patzt selten');
  assert.deepEqual(BOTS.map(b => b.elo), [...BOTS.map(b => b.elo)].sort((a, b) => a - b));
});
test('App-Wertung: Start beim Schnitt, Sieg hebt, Niederlage senkt, später ruhiger', () => {
  assert.equal(startWertung([{ value: 1148 }, { value: 1079 }, { value: null }]), 1114);
  assert.equal(startWertung([]), 800);
  assert.equal(neueWertung(800, 800, 1, 0), 820);
  assert.equal(neueWertung(800, 800, 0, 0), 780);
  assert.equal(neueWertung(800, 800, 1, 30), 810);
  assert.ok(neueWertung(800, 1500, 1, 0) > neueWertung(800, 500, 1, 0));
  assert.equal(neueWertung(100, 2000, 0, 0), 100);
});
test('Eine neue Partie lässt sich speichern und wieder aufbauen', () => {
  const p = gegenLeo({ zeit: '10+0' });
  spiele(p, 'd2d4', 'd7d5');
  assert.equal(brettAus(JSON.parse(JSON.stringify(p))).fen(), brettAus(p).fen());
});
