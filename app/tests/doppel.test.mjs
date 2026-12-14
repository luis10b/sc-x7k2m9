import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/doppel-core.js';
import { Chess } from '../vendor/chess.js';

const START = new Chess().fen();
const PGN = '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#';

test('Buch: zieht, was der Spieler dort gezogen hat', () => {
  const w = D.neuesWissen();
  for (let i = 0; i < 5; i++) assert.ok(D.merke(w, PGN, 'w'));
  assert.equal(D.buchZug(w.buch, START, () => 0.5), 'e2e4');
  const c = new Chess(); c.move('e4'); c.move('e5');
  assert.equal(D.buchZug(w.buch, c.fen(), () => 0.5), 'd1h5');
  assert.equal(D.buchZug(w.buch, '8/8/8/4k3/8/4K3/8/8 w - - 0 1'), null);
  assert.equal(D.trefferquote(w.buch, [{ pgn: PGN, farbe: 'w' }]), 100);
});

test('Vorlieben: frühe Dame und Schlagen werden erkannt', () => {
  const w = D.neuesWissen();
  for (let i = 0; i < 60; i++) D.merke(w, PGN, 'w');
  const s = D.vorlieben(w);
  assert.ok(s.q > 1.5, 'Dame: ' + s.q);
  assert.ok(s.k < 1, 'König: ' + s.k);
});

test('Fehlerbild: viele Patzer gemessen → Patzerstufe wächst', () => {
  const ruhig = D.fehlerbild(Array(100).fill(0), 800), wild = D.fehlerbild(Array(100).fill(60), 800);
  assert.ok(ruhig[0] > 0.8 && wild[5] > 0.7);
  assert.ok(Math.abs(wild.reduce((a, x) => a + x, 0) - 1) < 0.01);
  assert.equal(D.stufeVon(0), 0); assert.equal(D.stufeVon(25), 4); assert.equal(D.stufeVon(80), 5);
});

test('Zugwahl folgt dem Fehlerbild und schlägt gern zurück', () => {
  const stil = {};
  const bewertet = [{ zug: 'e2e4', w: 55 }, { zug: 'd2d4', w: 54 }, { zug: 'f2f3', w: 30 }, { zug: 'g2g4', w: 10 }];
  assert.ok(['e2e4', 'd2d4'].includes(D.waehleZug(START, bewertet, { stil, stufen: [1, 0, 0, 0, 0, 0] })));
  assert.equal(D.waehleZug(START, bewertet, { stil, stufen: [0, 0, 0, 0, 0, 1] }), 'g2g4');
  assert.ok(D.waehleZug(START, bewertet, { stil, stufen: [0, 0, 1, 0, 0, 0] }));   // leere Stufe: nächstbessere
  const c = new Chess(); c.move('e4'); c.move('d5');
  const z = [{ zug: 'e4d5', w: 52 }, { zug: 'b1c3', w: 52 }];
  let schlag = 0;
  for (let i = 0; i < 200; i++) if (D.waehleZug(c.fen(), z, { stil, stufen: [1, 0, 0, 0, 0, 0] }, 'd5') === 'e4d5') schlag++;
  assert.ok(schlag > 130, String(schlag));
});

test('Buch stutzen behält die häufigen Stellungen', () => {
  const buch = { a: { e2e4: 9 }, b: { d2d4: 1 }, c: { c2c4: 4 } };
  assert.deepEqual(Object.keys(D.stutzeBuch(buch, 2)).sort(), ['a', 'c']);
});

test('Korrektur der Stärke: schwächere Züge seltener, bei starken Spielern noch mehr', () => {
  assert.ok(D.daempfung(700) > D.daempfung(1700));
  assert.ok(D.daempfung(100) <= 0.7 && D.daempfung(3000) >= 0.4);
  const s = D.korrigiert([0.4, 0.2, 0.1, 0.1, 0.1, 0.1], 800);
  assert.equal(s[0], 0.4); assert.equal(s[1], 0.2); assert.ok(s[2] < 0.1 && s[5] < 0.1);
});
