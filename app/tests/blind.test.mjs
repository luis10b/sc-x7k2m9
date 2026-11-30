// Tests ohne Browser: node --test tests/blind.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, feldFarbe, sanDe, sagen, legalerZug, merkAufgabe, kontrollFrage, ergebnis, figurenKarte, mische, alleFelder } from '../js/blind-core.js';

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

test('Feldfarben: a1 dunkel, h1 hell, e4 hell, d4 dunkel', () => {
  assert.equal(feldFarbe('a1'), 'dunkel'); assert.equal(feldFarbe('h1'), 'hell');
  assert.equal(feldFarbe('e4'), 'hell'); assert.equal(feldFarbe('d4'), 'dunkel');
  assert.equal(alleFelder().length, 64);
});
test('Deutsche Notation und Ansage', () => {
  assert.equal(sanDe('Nf3'), 'Sf3'); assert.equal(sanDe('Qxd8+'), 'Dxd8+'); assert.equal(sanDe('e8=Q'), 'e8=D'); assert.equal(sanDe('O-O'), 'O-O');
  const ch = new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
  assert.equal(sagen(ch.move('Nf3')), 'Springer f3.');
  assert.equal(sagen(ch.move('Nc6')), 'Springer c6.');
  const k = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(sagen(k.move('O-O')), 'Kurze Rochade.'); assert.equal(sagen(k.move('O-O-O')), 'Lange Rochade.');
  const s = new Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
  assert.equal(sagen(s.move('Qh4')), 'Dame h4. Matt.');
});
test('Legaler Zug: Von-Nach, Umwandlung in Dame, Unmögliches ist null', () => {
  const ch = new Chess();
  assert.equal(legalerZug(ch, 'e2', 'e4').san, 'e4');
  assert.equal(legalerZug(ch, 'e2', 'e5'), null); assert.equal(legalerZug(ch, 'e7', 'e5'), null);
  const u = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(legalerZug(u, 'a7', 'a8').promotion, 'q');
});
test('Merk-Aufgabe: verschiedene Arten und Felder, Bauern nie auf Reihe 1 oder 8', () => {
  for (let i = 0; i < 300; i++) {
    const n = 3 + (i % 3), f = merkAufgabe(n, rnd);
    assert.equal(f.length, n); assert.equal(new Set(f.map(x => x.sq)).size, n); assert.equal(new Set(f.map(x => x.t)).size, n);
    f.filter(x => x.t === 'p').forEach(x => assert.ok(x.sq[1] !== '1' && x.sq[1] !== '8'));
  }
});
test('Kontrollfrage: Antwort passt zur Stellung', () => {
  const ch = new Chess(); ch.move('e4'); ch.move('e5'); ch.move('Nf3');
  const karte = figurenKarte(ch);
  for (let i = 0; i < 100; i++) { const q = kontrollFrage(ch, rnd); assert.equal(q.soll, karte[q.sq] ? karte[q.sq].t : 'leer'); }
});
test('Ergebnis aus Sicht des Spielers', () => {
  const matt = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  assert.equal(ergebnis(matt, 'w', false), 'Niederlage'); assert.equal(ergebnis(matt, 'b', false), 'Sieg');
  assert.equal(ergebnis(new Chess(), 'w', true), 'Niederlage');
  assert.equal(ergebnis(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'b', false), 'Remis');
  assert.equal(mische([1, 2, 3, 4], rnd).length, 4);
});
