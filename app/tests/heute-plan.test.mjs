// Tests ohne Browser: node --test tests/heute-plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { isoVon } from '../js/heute-core.js';
import { zeitformat, passendeSpiele, partienZiel, tagesAufgaben, istFertig, pauseFaellig, wocheVon, mittelRating, ratingVerlauf, gleitend, kennzahl } from '../js/heute-plan.js';

test('Zeitformat: ohne Auswahl immer Schnellschach', () => {
  assert.equal(zeitformat({ timeClass: '' }), 'rapid');
  assert.equal(zeitformat({}), 'rapid');
  assert.equal(zeitformat({ timeClass: 'quatsch' }), 'rapid');
  assert.equal(zeitformat({ timeClass: 'blitz' }), 'blitz');
});
test('Passende Partien: nur eingetragene Accounts (Gross/Klein egal) im gewählten Zeitformat', () => {
  const g = [{ id: 1, account: 'Luis', time_class: 'rapid' }, { id: 2, account: 'luis', time_class: 'blitz' }, { id: 3, account: 'zwei', time_class: 'rapid' }, { id: 4, account: 'alt', time_class: 'rapid' }];
  assert.deepEqual(passendeSpiele(g, { chesscom: ['luis', 'ZWEI'], lichess: '', timeClass: '' }).map(x => x.id), [1, 3]);
  assert.deepEqual(passendeSpiele(g, { chesscom: ['luis'], lichess: '', timeClass: 'blitz' }).map(x => x.id), [2]);
});

const voll = { fehlerZahl: 5, fokus: { tag: 'Gabel zugelassen', url: 'https://lichess.org/training/fork' },
  picks: { puz: { id: 'gabel', name: 'Gabel' }, oeff: { id: 'ital', name: 'Italienisch' }, end: { id: 'e1', name: 'Dame' } } };
test('Aufgaben: richten sich nach dem Zeitbudget, die wichtigsten zuerst', () => {
  const a30 = tagesAufgaben({ ...voll, minuten: 30 }), a60 = tagesAufgaben({ ...voll, minuten: 60 }), a120 = tagesAufgaben({ ...voll, minuten: 120 });
  assert.deepEqual(a60.map(a => a.key), ['partien', 'fehler', 'fokus', 'puz', 'blind', 'oeff', 'end']);
  assert.ok(a30.length < a60.length);
  for (const [liste, min] of [[a30, 30], [a60, 60], [a120, 120]]) assert.ok(liste.reduce((s, a) => s + a.min, 0) <= min + 5, 'passt ins Budget ' + min);
  assert.equal(partienZiel(60, 'rapid'), 1); assert.equal(partienZiel(120, 'blitz'), 6);
});
test('Aufgaben: jede hat ein Ziel; externe Seiten sind Chess.com oder Lichess, interne führen in die App', () => {
  for (const a of tagesAufgaben({ ...voll, minuten: 120 })) {
    assert.match(a.url, /^(https:\/\/www\.chess\.com\/|https:\/\/lichess\.org\/|#(fehler|lernen|blind)$)/, a.key);
    if (a.url === '#lernen') assert.ok(a.ln, a.key + ' braucht ein Ziel im Reiter Lernen');
  }
  assert.equal(tagesAufgaben({ lichessSpiel: true })[0].url, 'https://lichess.org/');
});
test('Haken: automatische Aufgaben haken sich ab, andere nur von Hand', () => {
  const [partien] = tagesAufgaben({ ...voll, minuten: 90, stand: { partien: 1 } });
  assert.equal(partien.soll, 2); assert.equal(istFertig(partien, false), false);
  assert.equal(istFertig({ ...partien, ist: 2 }, false), true);
  assert.equal(istFertig(partien, true), true);
  const fokus = tagesAufgaben(voll).find(a => a.key === 'fokus');
  assert.equal(istFertig({ ...fokus, ist: 9 }, false), false);
});
test('Pause: nur wenn die zwei neusten Partien von heute verloren gingen', () => {
  const jetzt = Math.floor(Date.now() / 1000), heute = isoVon(new Date(jetzt * 1000));
  const g = (ts, result) => ({ ts, result });
  assert.equal(pauseFaellig([g(jetzt, 'Niederlage'), g(jetzt - 1, 'Niederlage')], heute), true);
  assert.equal(pauseFaellig([g(jetzt, 'Niederlage'), g(jetzt - 1, 'Sieg')], heute), false);
  assert.equal(pauseFaellig([g(jetzt - 200000, 'Niederlage'), g(jetzt - 200001, 'Niederlage')], heute), false);
  assert.ok(!tagesAufgaben({ ...voll, pause: true }).some(a => a.key === 'partien'));
});
test('Woche: Montag bis Sonntag, auch über den Monatswechsel', () => {
  const w = wocheVon('2026-12-02');
  assert.equal(w[0], '2026-11-30'); assert.equal(w[6], '2026-12-06');
  assert.equal(wocheVon('2026-11-29')[0], '2026-11-23');   // Sonntag gehört zur Woche davor
});
test('Rating: Durchschnitt über die Accounts, fehlende Werte zählen nicht', () => {
  assert.equal(mittelRating([{ value: 1148 }, { value: 900 }, { value: null }]), 1024);
  assert.equal(mittelRating([{ value: null }]), null);
  const v = ratingVerlauf([{ hist: [[1, 1000], [3, 1100]] }, { hist: [[2, 800], [4, 840]] }, { hist: [] }]);
  assert.deepEqual(v, [900, 900, 950, 970]);
});
test('Kennzahlen: letzte 10 gegen die 10 davor; bei Fehlern ist weniger besser', () => {
  const g = (acc, b, result) => ({ accuracy: acc, result, counts: { Blunder: b, Mistake: 0 } });
  const games = [...Array(10).fill(g(90, 1, 'Sieg')), ...Array(10).fill(g(80, 2, 'Niederlage'))];
  assert.deepEqual([kennzahl('acc', games).text, kennzahl('acc', games).delta, kennzahl('acc', games).besser], ['90 %', 10, true]);
  assert.deepEqual([kennzahl('fehl', games).text, kennzahl('fehl', games).delta, kennzahl('fehl', games).besser], ['1.0', -1, true]);
  assert.equal(kennzahl('sieg', games.slice(0, 10)).delta, null);
  assert.equal(kennzahl('acc', []).text, '–');
  assert.deepEqual(gleitend([2, null, 4, 6], 2), [2, 3, 5]);
});
