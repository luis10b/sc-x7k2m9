// Tests ohne Browser: node --test tests/bogen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { radius, radiusInnen, zielPos, wahl, keilWinkel, zeigerWinkel, tempo, loslassen, HUB } from '../js/bogen-logik.js';

test('Radius wächst mit der Breite und bleibt zwischen 140 und 176', () => {
  assert.equal(radius(250), 140); assert.equal(radius(320), 148); assert.equal(radius(390), 176); assert.equal(radius(600), 176);
  assert.equal(radiusInnen(176), 130);
});
test('Ziele liegen von links nach rechts auf dem Halbkreis, symmetrisch zur Mitte', () => {
  const R = 176, RI = radiusInnen(R), n = 6;
  const p = Array.from({ length: n }, (_, k) => zielPos(k, n, R, RI));
  for (let k = 1; k < n; k++) assert.ok(p[k].x > p[k - 1].x);
  for (let k = 0; k < n; k++) { assert.ok(p[k].y < R); assert.ok(Math.abs((p[k].x - R) + (p[n - 1 - k].x - R)) < 1e-9); }
});
test('Wahl: Nabe, Ziele nach Winkel, unten abbrechen, weit seitlich unten wählt die äusseren Ziele', () => {
  const cx = 200, cy = 700, n = 6;
  assert.equal(wahl(cx, cy, cx, cy, n), -1); assert.equal(wahl(cx + HUB, cy, cx, cy, n), -1);
  assert.equal(wahl(cx - 150, cy - 20, cx, cy, n), 0); assert.equal(wahl(cx + 150, cy - 20, cx, cy, n), 5);
  assert.equal(wahl(cx - 5, cy - 150, cx, cy, n), 2); assert.equal(wahl(cx + 5, cy - 150, cx, cy, n), 3);
  assert.equal(wahl(cx, cy + 60, cx, cy, n), -2);
  assert.equal(wahl(cx - 100, cy + 60, cx, cy, n), 0); assert.equal(wahl(cx + 100, cy + 60, cx, cy, n), 5);
  const sektoren = new Set(); for (let g = 5; g < 180; g += 5) { const a = g * Math.PI / 180; sektoren.add(wahl(cx + 150 * Math.cos(a), cy - 150 * Math.sin(a), cx, cy, n)); }
  assert.deepEqual([...sektoren].sort(), [0, 1, 2, 3, 4, 5]);
});
test('Keil und Zeiger drehen zum Ziel und zum Finger', () => {
  assert.equal(keilWinkel(0, 6), -75); assert.equal(keilWinkel(5, 6), 75); assert.ok(Math.abs(keilWinkel(2, 6) + keilWinkel(3, 6)) < 1e-9);
  assert.equal(zeigerWinkel(100, 50, 100, 100), 0); assert.equal(zeigerWinkel(150, 100, 100, 100), 90); assert.equal(zeigerWinkel(50, 100, 100, 100), -90);
});
test('Tempo: schnell bei grossem Weg in kurzer Zeit, langsam bei Ruhe', () => {
  assert.equal(tempo([[0, 0, 0]]), 0);
  assert.ok(tempo([[0, 0, 0], [0, -40, 50]]) > 0.7);
  assert.ok(tempo([[0, 0, 0], [1, 0, 50], [1, 1, 100]]) < 0.1);
});
const basis = { sel: -9, weit: false, herkunft: 'griff', d0: 10, R: 176, spur: [[0, 0, 0], [0, 0, 100]], still: 0, t: 200, hoch: 0, quer: 0, besucht: false, erledigt: false };
test('Loslassen ohne Bewegung: Tipp auf den Strich öffnet, Tipp auf ein Ziel wählt, daneben schliesst', () => {
  assert.deepEqual(loslassen({ ...basis }), { aktion: 'offen' });
  assert.deepEqual(loslassen({ ...basis, herkunft: 'bogen', sel: 3 }), { aktion: 'waehle', k: 3 });
  assert.deepEqual(loslassen({ ...basis, herkunft: 'bogen', sel: -1 }), { aktion: 'zu' });
  assert.deepEqual(loslassen({ ...basis, herkunft: 'bogen', sel: 2, d0: 300 }), { aktion: 'zu' });
  assert.deepEqual(loslassen({ ...basis, erledigt: true, herkunft: 'bogen', sel: 1 }), { aktion: 'nichts' });
});
test('Loslassen nach dem Gleiten: Ruhe wählt, volle Fahrt oder nur Hochwischen öffnet, Runterwischen und Zurück in die Nabe schliessen', () => {
  const g = { ...basis, weit: true, herkunft: 'griff', sel: 4, besucht: true };
  assert.deepEqual(loslassen({ ...g, spur: [[0, 0, 0], [1, 0, 100]], still: 0, t: 200 }), { aktion: 'waehle', k: 4 });
  assert.deepEqual(loslassen({ ...g, spur: [[0, 0, 0], [0, -60, 40]], still: 190, t: 200 }), { aktion: 'offen' });
  assert.deepEqual(loslassen({ ...g, sel: -1 }), { aktion: 'zu' });
  assert.deepEqual(loslassen({ ...g, sel: -1, besucht: false }), { aktion: 'offen' });
  assert.deepEqual(loslassen({ ...g, sel: -2 }), { aktion: 'zu' });
  assert.deepEqual(loslassen({ ...g, sel: 1, hoch: -60, quer: 10, spur: [[0, 0, 0], [0, 80, 40]], still: 190 }), { aktion: 'zu' });
});
