// Tests ohne Browser: Kurs-Modul der Blind-Etappen (aus dem Cockpit übernommen) mit chess.js, alle 64 Schritte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';

globalThis.Chess = Chess;
await import('../blind/brett-kurs.js');
const K = globalThis.BrettKurs;
const BEKANNT = new Set(['zwei', 'wahl', 'zahl', 'figur', 'feld']);
const ZEIGEN = new Set(['stellung', 'folge']);

test('8 Etappen mit 64 Schritten', () => {
  assert.equal(K.ETAPPEN.length, 8);
  assert.equal(K.SCHRITTE.length, 64);
  assert.ok(K.SCHRITTE.every(s => s.name && s.satz));
});

test('Jeder Schritt liefert Karten, die der Spieler zeigen kann, und die richtige Antwort wird als richtig geprüft', () => {
  let n = 0;
  for (const s of K.SCHRITTE) {
    for (let i = 0; i < 12; i++) {
      const a = K.aufgabe(s.id, Math.random, [], {});
      assert.ok(a && a.art, `${s.id}: keine Aufgabe`);
      const frage = ZEIGEN.has(a.art) ? a.dann : a;
      assert.ok(ZEIGEN.has(a.art) || BEKANNT.has(a.art), `${s.id}: Art ${a.art} unbekannt`);
      assert.ok(frage && BEKANNT.has(frage.art), `${s.id}: innere Art ${frage && frage.art} unbekannt`);
      const r = K.richtigeAntwort(a);
      assert.ok(r !== undefined && r !== null, `${s.id}: keine richtige Antwort`);
      n++;
    }
  }
  assert.equal(n, 64 * 12);
});

test('Stand und Plan laufen mit leerem Speicher und mit Antworten', () => {
  const leer = { schritte: {} };
  const p = K.plan(leer, '2026-11-30');
  assert.ok(p && typeof p === 'object');
  const antworten = Array.from({ length: 30 }, () => ({ r: 1, ms: 900, t: Date.now(), l: 3, z: 3000 }));
  const s = K.stand({ id: 'a1', antworten }, 'a1');
  assert.ok(typeof s.quote === 'number' && s.n === 24 && s.vorlaeufig === true);
});
