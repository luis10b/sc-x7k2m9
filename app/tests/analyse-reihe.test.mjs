import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reihe, anzahlMotoren, wichtige } from '../js/analyse-reihe.js';

/** Engine zum Anfassen: merkt sich, was sie rechnen soll, und antwortet erst auf «weiter». */
function probe(motoren, pausiert) {
  const offen = [], gesehen = [];
  const q = reihe({ motoren, pausiert, neuerMotor: () => ({ terminate() {}, analyse: fen => new Promise(r => { gesehen.push(fen); offen.push(() => r({ cp: 1, best: null, zweit: null, pv: [] })); }) }) });
  const weiter = async () => { while (offen.length) { offen.shift()(); await new Promise(r => setImmediate(r)); } };
  return { q, gesehen, weiter };
}
const auftrag = (id, n, extra = {}) => ({ id, fens: Array.from({ length: n }, (_, i) => id + i), knoten: 1, fertig() {}, ...extra });

test('Alle Stellungen werden gerechnet, mehrere gleichzeitig', async () => {
  const { q, gesehen, weiter } = probe(3);
  let ergebnis = null;
  q.dazu(auftrag('a', 5, { fertig: s => { ergebnis = s; } }));
  assert.deepEqual(gesehen, ['a4', 'a3', 'a2']);
  await weiter();
  assert.equal(ergebnis.fort, 5); assert.equal(ergebnis.evals.length, 5); assert.equal(q.stand('a'), null);
});

test('Angeschautes überholt das Vorrechnen, Vorrechnen lässt eine Engine frei', async () => {
  const { q, gesehen, weiter } = probe(2);
  q.dazu(auftrag('h', 4, { hinten: true }));
  assert.deepEqual(gesehen, ['h3']);
  q.dazu(auftrag('v', 2));
  assert.deepEqual(gesehen, ['h3', 'v1']);
  await weiter();
  assert.deepEqual(gesehen.slice(0, 3), ['h3', 'v1', 'v0']);
  assert.equal(gesehen.length, 6);
});

test('Wird eine vorgerechnete Partie angetippt, gilt der neue Empfänger', async () => {
  const { q, weiter } = probe(2);
  const wer = [];
  q.dazu(auftrag('a', 3, { hinten: true, fertig: () => wer.push('hinten') }));
  q.dazu(auftrag('a', 3, { fertig: () => wer.push('vorne') }));
  await weiter();
  assert.deepEqual(wer, ['vorne']);
});

test('Pause hält nur das Vorrechnen an; Zahl der Engines', async () => {
  let pause = true;
  const { q, gesehen, weiter } = probe(3, () => pause);
  q.dazu(auftrag('h', 2, { hinten: true }));
  assert.equal(gesehen.length, 0);
  pause = false; q.weiter(); await weiter();
  assert.equal(gesehen.length, 2);
  assert.deepEqual([anzahlMotoren(2), anzahlMotoren(4), anzahlMotoren(16), anzahlMotoren(undefined)], [1, 2, 4, 2]);
});

test('Eben gespielte Partie überholt das übrige Vorrechnen', async () => {
  const { q, gesehen, weiter } = probe(1);
  q.dazu(auftrag('a', 2, { hinten: true }));
  q.dazu(auftrag('b', 1, { hinten: true }));
  q.dazu(auftrag('neu', 1, { hinten: true, eilig: true }));
  await weiter();
  assert.deepEqual(gesehen, ['a1', 'neu0', 'a0', 'b0']);
});

test('Zweiter Durchgang: nur wichtige Stellungen werden genauer gerechnet', async () => {
  const gesehen = [];
  // Wert springt zwischen Stellung 2 und 3 (Gewinnchance), sonst ruhig
  const q = reihe({ motoren: 1, neuerMotor: () => ({ terminate() {}, analyse: (fen, { knoten }) => { gesehen.push(fen + ':' + knoten); return Promise.resolve({ cp: Number(fen.slice(1)) >= 3 ? 400 : 0, best: null, zweit: null, pv: [] }); } }) });
  let ende = null;
  q.dazu({ id: 'a', fens: ['a0', 'a1', 'a2', 'a3', 'a4', 'a5'], knoten: 10, genau: { knoten: 99, schwelle: 3 }, fertig: s => { ende = s; } });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(gesehen, ['a5:10', 'a4:10', 'a3:10', 'a2:10', 'a1:10', 'a0:10', 'a3:99', 'a2:99']);
  assert.equal(ende.fort, 8); assert.equal(ende.von, 8);
});

test('wichtige(): Stellungen vor und nach einem grossen Sprung, von hinten nach vorn', () => {
  assert.deepEqual(wichtige([0, 10, 20, 300, 310, 300], 3), [3, 2]);
  assert.deepEqual(wichtige([0, 0, 0], 3), []);
  assert.deepEqual(wichtige([0, null, 400], 3), []);
});
