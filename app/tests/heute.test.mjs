// Tests ohne Browser: node --test tests/heute.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGE, BLOCK, isoVon, serie, tageListe, reihen, plusTage, blockTage, runden, rundeSumme, normiert, SKALA } from '../js/heute-core.js';

test('Tage: 28 aufeinanderfolgende Tage, der letzte ist heute', () => {
  const t = tageListe();
  assert.equal(t.length, TAGE); assert.equal(t[TAGE - 1], isoVon(new Date()));
  assert.equal(new Set(t).size, TAGE);
});
test('Serie zählt aufeinanderfolgende Tage; ein leerer heutiger Tag reisst sie nicht', () => {
  const h = new Date(), g = new Date(), v = new Date(), x = new Date();
  g.setDate(h.getDate() - 1); v.setDate(h.getDate() - 2); x.setDate(h.getDate() - 4);
  assert.equal(serie([isoVon(h), isoVon(g), isoVon(v), isoVon(x)]), 3);
  assert.equal(serie([isoVon(g), isoVon(v)]), 2);
  assert.equal(serie([isoVon(x)]), 0);
});
test('Reihen: Genauigkeit und Fehler als Tagesmittel mit Lücken, Lernen als laufende Summe', () => {
  const tage = tageListe(5);
  const spiele = [
    { date: tage[1], accuracy: 70, counts: { Blunder: 2, Mistake: 2 } }, { date: tage[1], accuracy: 80, counts: { Blunder: 0, Mistake: 2 } },
    { date: tage[3], accuracy: 90, counts: { Blunder: 0, Mistake: 1 } },
  ];
  const r = reihen(tage, spiele, { [tage[0]]: 2, [tage[2]]: 3, [tage[4]]: 1 });
  assert.deepEqual(r.acc, [null, 75, null, 90, null]);
  assert.deepEqual(r.fehl, [null, 3, null, 1, null]);
  assert.deepEqual(r.lern, [2, 2, 5, 5, 6]);
  assert.deepEqual(reihen(tage, [], {}).lern, [0, 0, 0, 0, 0]);
});

test('Runden: 5 Tage, fertig sobald der 6. Tag beginnt; mehrere verpasste Runden werden nachgeholt', () => {
  assert.equal(BLOCK, 5);
  assert.deepEqual(blockTage('2026-11-28'), ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.deepEqual(runden('2026-11-28', '2026-12-02'), { fertig: [], aktuell: '2026-11-28' });
  assert.deepEqual(runden('2026-11-28', '2026-12-03'), { fertig: ['2026-11-28'], aktuell: '2026-12-03' });
  const r = runden('2026-11-01', '2026-11-16');
  assert.deepEqual(r.fertig, ['2026-11-01', '2026-11-06', '2026-11-11']); assert.equal(r.aktuell, '2026-11-16');
  assert.equal(plusTage('2026-12-30', 3), '2027-01-02');
});
test('Rundensumme: Mittel aus Genauigkeit und Fehlern, Lernpunkte der Runde, Zahl der Partien', () => {
  const t = blockTage('2026-11-10');
  const spiele = [{ date: '2026-11-10', accuracy: 70, counts: { Blunder: 1, Mistake: 1 } }, { date: '2026-11-12', accuracy: 80, counts: { Blunder: 0, Mistake: 0 } }, { date: '2026-11-20', accuracy: 99, counts: { Blunder: 0, Mistake: 0 } }];
  const sum = rundeSumme(t, spiele, { '2026-11-10': 4, '2026-11-13': 6, '2026-12-25': 99 });
  assert.deepEqual(sum, { acc: 75, fehl: 1, lern: 10, partien: 2 });
  assert.deepEqual(rundeSumme(t, [], {}), { acc: null, fehl: null, lern: 0, partien: 0 });
});

test('Gemeinsame Skala: gleiche Anteile am Ziel liegen auf gleicher Höhe, ausserhalb wird begrenzt', () => {
  assert.equal(normiert('acc', 75), 0.5); assert.equal(normiert('lern', 50), 0.5); assert.equal(normiert('fehl', 3), 0.5);
  assert.equal(normiert('acc', 30), 0); assert.equal(normiert('lern', 400), 1); assert.equal(normiert('fehl', -1), 0);
  assert.ok(Object.values(SKALA).every(([lo, hi]) => hi > lo));
});
