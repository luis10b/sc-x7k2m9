// Tests ohne Browser: node --test tests/brett.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { schachFeld, vorZiele, brauchtUmwandlung, mitPremoves } from '../js/brett-logik.js';
import { neuerTrainer, spielerZug } from '../js/lernen-core.js';
import { fenKarte } from '../js/blind-brett.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('Schach: das Feld des Königs, der im Schach steht', () => {
  assert.equal(schachFeld(START), null);
  assert.equal(schachFeld('rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2'), 'e8');
  assert.equal(schachFeld('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1'), 'e1');
  assert.equal(schachFeld('quatsch'), null);
});
test('Premove: Felder nach Gangart, egal was dazwischen steht', () => {
  const k = fenKarte(START);
  assert.deepEqual(vorZiele(k, 'e2').sort(), ['d3', 'e3', 'e4', 'f3']);
  assert.deepEqual(vorZiele(k, 'g1').sort(), ['e2', 'f3', 'h3']);
  assert.ok(vorZiele(k, 'a1').includes('a8'), 'Turm auch durch eigene Figuren hindurch');
  assert.ok(vorZiele(k, 'e1').includes('g1') && vorZiele(k, 'e1').includes('c1'), 'Rochade');
  assert.deepEqual(vorZiele(k, 'e7').sort(), ['d6', 'e5', 'e6', 'f6'], 'Schwarz zieht nach unten');
  assert.deepEqual(vorZiele(k, 'e4'), []);
});
test('Premove-Anzeige: Figuren wandern mit, Rochade nimmt den Turm mit, Bauer wird zur Dame', () => {
  const k = mitPremoves(fenKarte(START), [{ von: 'e2', nach: 'e4' }, { von: 'e4', nach: 'e5' }]);
  assert.equal(k.e5.t, 'p'); assert.equal(k.e2, undefined);
  const r = mitPremoves(fenKarte('4k3/8/8/8/8/8/8/4K2R w K - 0 1'), [{ von: 'e1', nach: 'g1' }]);
  assert.equal(r.g1.t, 'k'); assert.equal(r.f1.t, 'r'); assert.equal(r.h1, undefined);
  const u = fenKarte('8/P7/8/8/8/8/8/k6K w - - 0 1');
  assert.equal(brauchtUmwandlung(u, 'a7', 'a8'), true);
  assert.equal(brauchtUmwandlung(u, 'h1', 'h2'), false);
  assert.equal(mitPremoves(u, [{ von: 'a7', nach: 'a8' }]).a8.t, 'q');
});
test('Umwandlung: die gewählte Figur zählt', () => {
  const neu = () => neuerTrainer({ fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1', zuege: ['a7a8n'] });
  const a = neu(); assert.equal(spielerZug(a, 'a7', 'a8', 'q'), 'falsch'); assert.equal(a.fehler, 1);
  const b = neu(); assert.equal(spielerZug(b, 'a7', 'a8', 'n'), 'richtig'); assert.equal(b.chess.get('a8').type, 'n');
  const c = neu(); assert.equal(spielerZug(c, 'a7', 'a8'), 'richtig', 'ohne Wahl wie bisher');
});
