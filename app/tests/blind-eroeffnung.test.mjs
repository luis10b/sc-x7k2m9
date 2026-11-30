// Tests ohne Browser: node --test tests/blind-eroeffnung.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { SPIELE, ansage, zugAusText, kontrollFrage, durchspielen, figuren } from '../js/blind-eroeffnung-core.js';
import { OEFFNUNGEN } from '../js/lernen-daten.js';

const rnd = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

test('Meisterpartien: alle Züge legal, die Matt-Partien enden mit Matt, Kommentare gehören zu echten Halbzügen', () => {
  for (const g of SPIELE) {
    const z = durchspielen(g.zuege);
    assert.ok(z.length >= 4, g.id);
    for (const k of Object.keys(g.kommentare)) assert.ok(Number(k) < z.length, `${g.id}: Kommentar ${k}`);
    assert.ok(new Chess(z[z.length - 1].fen).isCheckmate(), g.id + ' endet nicht mit Matt');
  }
  assert.equal(durchspielen(SPIELE.find(g => g.id === 'oper').zuege).length, 33);
});

test('Alle Eröffnungen der Lernen-Daten lassen sich blind durchspielen', () => {
  for (const o of OEFFNUNGEN) assert.ok(durchspielen(o.zuege).length >= 10, o.id);
});

test('Ansage auf Deutsch', () => {
  const c = new Chess();
  assert.equal(ansage(c.move('e4')), 'Bauer e4.'); assert.equal(ansage(c.move('e5')), 'Bauer e5.');
  assert.equal(ansage(c.move('Nf3')), 'Springer f3.');
  const k = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(ansage(k.move('O-O')), 'Kurze Rochade.'); assert.equal(ansage(k.move('O-O-O')), 'Lange Rochade.');
  const p = new Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
  assert.equal(ansage(p.move('Qh4#')), 'Dame h4. Matt.');
  const u = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(ansage(u.move('a8=Q')), 'Bauer a8 und wird Dame.');
});

test('Zugeingabe als deutscher Text: Figuren, Schlagen mit oder ohne x, Rochade, Umwandlung, Mehrdeutiges', () => {
  const c = new Chess();
  assert.equal(zugAusText(c, 'e4').san, 'e4'); assert.equal(zugAusText(c, 'Sf3').san, 'Nf3'); assert.equal(zugAusText(c, ' Sc3 ').san, 'Nc3');
  assert.equal(zugAusText(c, 'e5'), null); assert.equal(zugAusText(c, 'Sf5'), null); assert.equal(zugAusText(c, ''), null);
  const s = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
  assert.equal(zugAusText(s, 'exd5').san, 'exd5'); assert.equal(zugAusText(s, 'ed5').san, 'exd5');
  const r = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(zugAusText(r, '0-0').san, 'O-O'); assert.equal(zugAusText(r, 'O-O-O').san, 'O-O-O');
  const u = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(zugAusText(u, 'a8=D').san, 'a8=Q');
  const z = new Chess('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');   // zwei Türme können nach d1: Sbd2-artige Mehrdeutigkeit
  assert.equal(zugAusText(z, 'Td1'), null); assert.equal(zugAusText(z, 'Tad1').san, 'Rad1');
});

test('Kontrollfragen passen zur Stellung', () => {
  const c = new Chess(); ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'].forEach(m => c.move(m));
  const k = figuren(c);
  for (let i = 0; i < 80; i++) {
    const f = kontrollFrage(c, i % 2 ? 'wo' : 'was', rnd);
    if (f.art === 'was') assert.equal(f.soll, k[f.feld] ? k[f.feld].t : 'leer');
    else { assert.ok(k[f.soll]); assert.ok(f.text.startsWith('Wo steht der')); }
  }
});
