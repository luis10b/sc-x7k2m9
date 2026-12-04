// Französische Fassung: node --test tests/sprache.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baueUebersetzer } from '../js/sprache-core.js';
import woerter from '../js/sprache-fr.js';
import { OEFFNUNGEN, STRATEGIEN, TAKTIK, ENDSPIEL, LIVE_THEMEN } from '../js/lernen-daten.js';
import { ARTEN, MATTBILDER, NICHT_MOEGLICH } from '../js/lernen-matt-daten.js';

const u = baueUebersetzer(woerter);
const lies = f => JSON.parse(readFileSync(new URL('../lernen/' + f, import.meta.url), 'utf8'));

test('Übersetzen: feste Texte, Platzhalter, zusammengesetzte Zeilen und Figurenbuchstaben', () => {
  assert.equal(u('Konto erstellen'), 'Créer un compte');
  assert.equal(u('  Konto erstellen '), '  Créer un compte ');
  assert.equal(u('3 von 8'), '3 sur 8');
  assert.equal(u('Justin fordert dich heraus'), 'Justin te défie');
  assert.equal(u('Blind · 10 Min.'), 'Aveugle · 10 min');
  assert.equal(u('Weiss am Zug. Matt in 4 ist möglich.'), 'Aux Blancs de jouer. Mat en 4 possible.');
  assert.equal(u('Sf3'), 'Cf3');
  assert.equal(u('Lxc4+'), 'Fxc4+');
  assert.equal(u('Springer f6. Schach'), 'Cavalier f6. Échec');
  assert.equal(u('luisbr10'), null);   // Unbekanntes bleibt, wie es ist
  assert.equal(u('L'), null);          // einzelne Buchstaben (z. B. Profilbild) nicht anfassen
});

test('Wörterbuch: Platzhalter passen, kein Eintrag doppelt, kein «ß»', () => {
  assert.equal(new Set(woerter.map(w => w[0])).size, woerter.length);
  for (const [de, fr] of woerter) {
    assert.ok(de && typeof fr === 'string' && fr, de);
    assert.ok((fr.match(/\{\d?\}/g) || []).length <= (de.match(/\{\}/g) || []).length, 'Platzhalter: ' + de);
    assert.ok(!de.includes('ß'), de);
  }
});

test('Alle Lerninhalte haben eine französische Fassung', () => {
  const texte = [];
  for (const o of OEFFNUNGEN) texte.push(o.idee, ...o.plan, ...Object.values(o.kommentare), ...(o.falle ? [o.falle.text] : []));
  for (const s of STRATEGIEN) texte.push(s.titel, s.kurz, ...s.text, s.merke);
  for (const t of TAKTIK) texte.push(t.titel, t.kurz, t.text, t.merke);
  for (const e of ENDSPIEL) texte.push(e.titel, e.kurz, ...e.text);
  for (const a of ARTEN) texte.push(a.name, a.kurz, ...a.schritte, a.merke);
  for (const b of MATTBILDER) texte.push(b.titel, b.kurz, b.text);
  texte.push(NICHT_MOEGLICH, ...Object.values(LIVE_THEMEN));
  for (const s of lies('endspiel.json').stellungen) texte.push(s.titel, s.ziel, ...(s.weg || []));
  texte.push(...Object.values(lies('puzzles.json')).map(g => g.name));
  const gleich = new Set(woerter.map(w => w[0]));
  const fehlt = texte.filter(t => t && u(t) == null && !gleich.has(t) && !/^(Opposition|Prophylaxe|Zugzwang|Dame|Blitz|Bullet|Zugzwang)$/.test(t));
  assert.deepEqual(fehlt, [], 'ohne Übersetzung: in js/sprache-fr.js ergänzen');
});

test('Französisch wird vor allem anderen eingeschaltet und ist wählbar', () => {
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(main, /spracheStart\(\);/);
  assert.match(main, /sprachwahl\('oben'\)/);
});
