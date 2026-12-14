// Tests ohne Browser: node --test tests/web.test.mjs
// Handy-App (app/) und Laptop-Fassung (web/) teilen sich den Code. Hier wird geprüft, dass ihre Seiten zusammenpassen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { startRest, START_MS } from '../js/seite.js';

const lies = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = lies('app/index.html'), web = lies('web/index.html');
const teil = (html, muster) => { const m = html.match(muster); assert.ok(m, String(muster)); return m[0]; };

test('Leiste, Startbildschirm und Seitenaufbau sind in beiden gleich', () => {
  const reiter = html => teil(html, /<nav id="nav">[\s\S]*?<\/nav>/).match(/<a [\s\S]*?<\/a>/g);
  assert.deepEqual(reiter(web), reiter(app));
  assert.deepEqual(reiter(app).map(a => a.replace(/<svg[\s\S]*<\/svg>/, '').replace(/<[^>]+>/g, '')), ['Home', 'Spielen', 'Analyse', 'Lernen', 'Freunde', 'Profil']);
  for (const muster of [/<div id="start"[\s\S]*?<div id="seite">[\s\S]*?<\/div>\n<nav/, /<style>[\s\S]*?<\/style>/]) assert.equal(teil(web, muster), teil(app, muster));
});
test('Jede Datei, auf die die Laptop-Fassung zeigt, gibt es', () => {
  const ziele = [...web.matchAll(/(?:href|src)="([^"#]+)"/g)].map(m => m[1]);
  ziele.push(...JSON.parse(lies('web/manifest.webmanifest')).icons.map(i => i.src));
  assert.ok(ziele.includes('../app/js/main.js'));
  for (const z of ziele) assert.ok(existsSync(new URL('../../web/' + z, import.meta.url)), z);
});
test('Als installierte App geht es ohne Titelleiste, mit einem Streifen zum Verschieben', () => {
  assert.equal(JSON.parse(lies('web/manifest.webmanifest')).display_override[0], 'window-controls-overlay');
  const css = lies('web/web.css');
  assert.match(css, /@media \(display-mode:window-controls-overlay\)/);
  assert.match(css, /app-region:drag/);
});
test('Der Startbildschirm bleibt mindestens 3 Sekunden', () => {
  assert.equal(START_MS, 3000);
  assert.deepEqual([startRest(100, 100), startRest(600, 100), startRest(3100, 100), startRest(9000, 100)], [3000, 2500, 0, 0]);
});
