// Partie-Analyse: Eröffnungsbuch, Material, Zugarten und Genauigkeit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { BUCH } from '../js/eroeffnungen.js';
import { materialVerlust } from '../js/material.js';
import { tagError, genauigkeit } from '../js/analyze.js';
import { bewerte, buchStand, mattIn , partieWertung, erwarteterVerlust } from '../js/review-core.js';

const partie = (...sans) => { const c = new Chess(); sans.forEach(s => c.move(s)); return c.history({ verbose: true }); };

test('Jede Zugfolge im Eröffnungsbuch ist regelgerecht und richtig geschrieben', () => {
  for (const [name, z] of BUCH) {
    const c = new Chess();
    for (const s of z.split(' ')) assert.equal(c.move(s).san, s, `${name}: ${z}`);
  }
  assert.deepEqual(buchStand(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'h6']), { tiefe: 5, name: 'Spanische Partie' });
});

test('Ein normaler Abtausch ist kein eingestelltes Material', () => {
  const fen = 'rnbqkb1r/ppp2ppp/5n2/3p4/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4';
  assert.ok(materialVerlust(fen).netto <= 0);
  // Der Springer schlägt den Läufer und wird zurückgeschlagen
  const c = new Chess('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3');
  c.move('Nd4');
  assert.notEqual(tagError('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', { from: 'c6', to: 'd4' }, 'a7a6', 'f3d4', -80), 'Figur eingestellt');
});

test('Eine ungedeckte Dame gilt als verloren', () => {
  const c = new Chess();
  ['e4', 'e5', 'Qg4'].forEach(s => c.move(s));
  const fen = c.fen();   // Schwarz am Zug, die Dame g4 wird von nichts Schwarzem angegriffen
  assert.ok(materialVerlust(fen).netto <= 0);
  c.move('d5'); c.move('Qxc8');   // Dame schlägt den Läufer c8 und steht dann ungedeckt
  const v = materialVerlust(c.fen(), 3);
  assert.equal(v.figur, 'q'); assert.ok(v.netto >= 5);
});

test('Zugarten: Buch, Patzer mit Erklärung, verpasste Chance, bester Zug', () => {
  const hist = partie('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#');
  const a = { evals: [20, 30, 25, 20, 30, 0, 9999, 10000], bests: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'g1f3', 'g7g6', 'h5f7', null], zweit: [], pvs: [[], [], [], [], [], [], ['h5f7'], []] };
  const r = bewerte(hist, a);
  assert.equal(r.reihen[0].klasse, 'buch');
  assert.equal(r.reihen[5].klasse, 'patzer');
  assert.deepEqual(r.reihen[5].text, ['Das erlaubt ein Matt in 1.', 'Besser war g6.']);
  assert.equal(r.reihen[6].klasse, 'bester');
  assert.deepEqual(r.reihen[6].text, ['Schachmatt.']);
  assert.ok(r.acc.w > r.acc.b);
  assert.equal(r.zahlen.b.patzer, 1);
  // Wer das Matt stehen lässt, hat es verpasst
  const ohne = bewerte(partie('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Nc3'), { ...a, evals: [20, 30, 25, 20, 30, 0, 9999, 50] });
  assert.equal(ohne.reihen[6].klasse, 'verpasst');
});

test('Genauigkeit: fehlerfrei ist 100, ein grober Fehler zieht stark nach unten', () => {
  const farben = ['w', 'b', 'w', 'b', 'w', 'b'];
  assert.deepEqual(genauigkeit([52, 52, 52, 52, 52, 52, 52], farben), { w: 100, b: 100 });
  const mit = genauigkeit([52, 52, 52, 10, 10, 10, 10], farben);
  assert.equal(mit.b, 100);
  assert.ok(mit.w < 60, String(mit.w));
  assert.equal(mattIn(9997), 3); assert.equal(mattIn(-9998), -2); assert.equal(mattIn(150), null);
});

test('Brillant nur, wenn die gezogene Figur wirklich geopfert wird', () => {
  // Läuferopfer auf h7: Der gezogene Läufer kann einfach geschlagen werden und das ist trotzdem der beste Zug
  const hist = partie('d4', 'd5', 'e3', 'e6', 'Bd3', 'Nf6', 'Nf3', 'Be7', 'O-O', 'O-O', 'Bxh7+');
  const evals = Array(hist.length + 1).fill(20);
  const bests = hist.map(m => m.from + m.to);
  const opfer = bewerte(hist, { evals, bests, zweit: [], pvs: [] }).reihen.at(-1);
  assert.equal(opfer.klasse, 'brillant');
  // Eine Figur, die schon vorher hing und stehen bleibt, ist kein Opfer
  const haengt = partie('e4', 'e5', 'Nf3', 'd6', 'Ng5', 'h6', 'd3');
  const r = bewerte(haengt, { evals: Array(8).fill(20), bests: haengt.map(m => m.from + m.to), zweit: [], pvs: [] }).reihen;
  assert.notEqual(r.at(-1).klasse, 'brillant');
});

test('Partie-Wertung: saubere Partie höher, wilde tiefer, nie weiter als 400 weg', () => {
  const ruhig = Array(41).fill(20), wild = Array.from({ length: 41 }, (_, i) => (i % 2 ? -300 : 300));
  const gut = partieWertung(ruhig, 'w', 1200, 'rapid'), schlecht = partieWertung(wild, 'w', 1200, 'rapid');
  assert.ok(gut > 1200 && gut <= 1600, String(gut)); assert.ok(schlecht < 1200 && schlecht >= 800, String(schlecht));
  assert.ok(erwarteterVerlust(400) > erwarteterVerlust(2000));
  assert.equal(partieWertung(ruhig, 'w', 1200, 'bullet'), null); assert.equal(partieWertung(ruhig, 'w', null, 'rapid'), null);
  assert.equal(partieWertung([20, 20, 20], 'w', 1200, 'rapid'), null);
});
