// Tests ohne Browser und ohne Netz: node --test tests/online.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerClient, nameGueltig, SITZUNG } from '../js/online-api.js';
import { gehoertDazu, zumHochladen, vomServer, vereine, plane, pruefsumme } from '../js/abgleich-core.js';
import { gleicheAb, leereGeraet } from '../js/abgleich.js';
import { stand, zugAnfrage, ergebnisText, alsAppPartie, ordne, zeitText, neuerStand } from '../js/online-spiel-core.js';
import { schluesselBytes } from '../js/push.js';
import { zuegeAusPgn } from '../js/blind-analyse-core.js';

function speicher(inhalt = {}) {
  const m = new Map(Object.entries(inhalt));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; }, m };
}
const antwort = (daten, status = 200) => ({ ok: status < 300, status, text: async () => (daten === undefined ? '' : JSON.stringify(daten)) });
const sitzung = (zugang, bis) => ({ access_token: zugang, refresh_token: 'r-' + zugang, expires_at: bis, user: { id: 'u1', email: 'a@b.c' } });

test('Anmeldung: Sitzung merken, vor Ablauf erneuern, abmelden', async () => {
  const sp = speicher(), rufe = [];
  let zeit = 1000000;
  const api = neuerClient({ url: 'https://x', key: 'k', speicher: sp, jetzt: () => zeit, hole: async (u, o) => {
    rufe.push([u, o]);
    if (u.includes('grant_type=password')) return antwort(sitzung('eins', 1000 + 3600));
    if (u.includes('grant_type=refresh_token')) return antwort(sitzung('zwei', 99999));
    return antwort([]);
  } });
  assert.equal(api.nutzer(), null); assert.equal(await api.token(), null);
  await api.anmelden(' a@b.c ', 'geheim123');
  assert.equal(JSON.parse(rufe[0][1].body).email, 'a@b.c'); assert.equal(rufe[0][1].headers.apikey, 'k');
  await api.anfrage('/rest/v1/partien');
  assert.equal(rufe.at(-1)[1].headers.Authorization, 'Bearer eins');
  zeit = (1000 + 3590) * 1000;                       // kurz vor Ablauf
  assert.equal(await api.token(), 'zwei');
  assert.ok(!sp.getItem(SITZUNG).includes('geheim123'), 'das Passwort wird nie gespeichert');
  await api.abmelden();
  assert.equal(sp.getItem(SITZUNG), null);
});
test('Fehlermeldungen sind verständlich; ungültige Sitzung meldet ab', async () => {
  const sp = speicher({ [SITZUNG]: JSON.stringify({ zugang: 'alt', erneuern: 'x', bis: 0, nutzer: { id: 'u1' } }) });
  const api = neuerClient({ speicher: sp, hole: async u => {
    if (u.includes('refresh_token')) return antwort({ error_code: 'refresh_token_not_found' }, 400);
    if (u.includes('grant_type=password')) return antwort({ error_code: 'invalid_credentials', msg: 'Invalid' }, 400);
    return antwort({ message: 'Du bist nicht am Zug.' }, 400);
  } });
  assert.equal(await api.token(), null); assert.equal(api.nutzer(), null);
  await assert.rejects(api.anmelden('a@b.c', 'falsch123'), /E-Mail oder Passwort stimmt nicht/);
  await assert.rejects(api.rpc('ziehe', {}), /Du bist nicht am Zug/);
  const ohneNetz = neuerClient({ speicher: speicher(), hole: async () => { throw new TypeError('offline'); } });
  await assert.rejects(ohneNetz.anmelden('a@b.c', 'x'), /Keine Verbindung/);
});
test('Registrieren prüft Name und Passwort, bevor etwas gesendet wird', async () => {
  const rufe = [];
  const api = neuerClient({ speicher: speicher(), hole: async u => { rufe.push(u); return antwort(u.includes('name_frei') ? false : {}); } });
  await assert.rejects(api.registrieren({ email: 'a@b.c', passwort: 'lang genug', benutzername: 'a b' }), /Benutzername/);
  await assert.rejects(api.registrieren({ email: 'a@b.c', passwort: 'kurz', benutzername: 'anna' }), /mindestens 8/);
  assert.equal(rufe.length, 0);
  await assert.rejects(api.registrieren({ email: 'a@b.c', passwort: 'lang genug', benutzername: 'anna' }), /vergeben/);
  assert.equal(rufe.length, 1);
  assert.ok(nameGueltig('Luis_10') && !nameGueltig('ab') && !nameGueltig('ä-name'));
});

test('Abgleich: Anmeldung und Lichess-Token bleiben auf dem Gerät', () => {
  assert.ok(gehoertDazu('sc.profile') && gehoertDazu('jait.uebungen.v1') && gehoertDazu('sc.done:2026-12-01:puz'));
  for (const k of ['sc.sitzung', 'sc.abgleich', 'sc.spiel.laufend', 'andere', 'sc.x y']) assert.ok(!gehoertDazu(k), k);
  const profil = JSON.stringify({ name: 'Luis', lichessToken: 'lip_geheim' });
  assert.ok(!zumHochladen('sc.profile', profil).includes('lip_geheim'));
  assert.equal(JSON.parse(vomServer('sc.profile', '{"name":"Neu"}', profil)).lichessToken, 'lip_geheim');
});
test('Abgleich: was hoch, runter oder zusammengeführt wird', () => {
  const merker = { 'sc.a': { p: pruefsumme('1'), s: 'T1' }, 'sc.b': { p: pruefsumme('1'), s: 'T1' }, 'sc.c': { p: pruefsumme('1'), s: 'T1' }, 'sc.d': { p: pruefsumme('1'), s: 'T1' } };
  const plan = plane({ 'sc.a': '1', 'sc.b': '2', 'sc.c': '1', 'sc.d': '2', 'sc.nur-hier': '1' },
    [{ schluessel: 'sc.a', geaendert: 'T1' }, { schluessel: 'sc.b', geaendert: 'T1' }, { schluessel: 'sc.c', geaendert: 'T2' }, { schluessel: 'sc.d', geaendert: 'T2' }, { schluessel: 'sc.nur-dort', geaendert: 'T1' }], merker);
  assert.deepEqual([plan.hoch.sort(), plan.runter.sort(), plan.beide], [['sc.b', 'sc.nur-hier'], ['sc.c', 'sc.nur-dort'], ['sc.d']]);
});
test('Zusammenführen verliert keinen Fortschritt', () => {
  const hier = JSON.stringify([{ id: 'b', am: '2026-12-02', analyse: { x: 1 } }, { id: 'a', am: '2026-12-01' }]);
  const dort = JSON.stringify([{ id: 'c', am: '2026-12-03' }, { id: 'b', am: '2026-12-02', analyse: null }]);
  const liste = JSON.parse(vereine('sc.spiele', hier, dort));
  assert.deepEqual(liste.map(x => x.id), ['c', 'b', 'a']); assert.deepEqual(liste[1].analyse, { x: 1 });
  assert.deepEqual(JSON.parse(vereine('jait.x', '{"l":{"farbe":{"n":5,"geschafft":true},"nur":1},"ids":["a"]}', '{"l":{"farbe":{"n":3,"geschafft":false}},"ids":["b"]}')),
    { l: { farbe: { n: 5, geschafft: true }, nur: 1 }, ids: ['b', 'a'] });
  assert.equal(JSON.parse(vereine('sc.wertung', '{"r":900,"n":2}', '{"r":850,"n":7}')).r, 850);
  assert.deepEqual(JSON.parse(vereine('sc.profile', '{"name":"Alt","minutes":30,"lichess":"ich"}', '{"name":"Neu","lichess":""}')), { name: 'Neu', minutes: 30, lichess: 'ich' });
});
test('Abgleich zweier Geräte über denselben Server', async () => {
  const server = new Map();
  let uhr = 0;
  const api = { nutzer: () => ({ id: 'u1' }), anfrage: async (pfad, o = {}) => {
    if (o.method === 'POST') return o.body.map(z => { const s = 'T' + (++uhr); server.set(z.schluessel, { wert: z.wert, geaendert: s }); return { schluessel: z.schluessel, geaendert: s }; });
    const namen = /in\.\((.*)\)/.exec(pfad);
    const keys = namen ? decodeURIComponent(namen[1]).split(',').map(x => x.slice(1, -1)) : [...server.keys()];
    return keys.filter(k => server.has(k)).map(k => ({ schluessel: k, ...server.get(k) }));
  } };
  const handy = speicher({ 'sc.profile': '{"name":"Luis","lichessToken":"lip_x"}', 'sc.spiele': '[{"id":"a","am":"2026-12-01"}]', 'sc.sitzung': '{}' });
  const laptop = speicher({ 'sc.sitzung': '{}' });
  assert.equal((await gleicheAb(api, handy)).neu, false);
  assert.ok(!server.has('sc.sitzung') && !server.get('sc.profile').wert.includes('lip_x'));
  assert.equal((await gleicheAb(api, laptop)).neu, true);
  assert.equal(laptop.getItem('sc.spiele'), handy.getItem('sc.spiele'));
  assert.equal((await gleicheAb(api, laptop)).neu, false, 'ohne Änderung passiert nichts');
  const vorher = uhr;
  await gleicheAb(api, handy); await gleicheAb(api, laptop);
  assert.equal(uhr, vorher, 'nichts wird unnötig neu hochgeladen');
  laptop.setItem('sc.spiele', '[{"id":"b","am":"2026-12-02"},{"id":"a","am":"2026-12-01"}]');
  await gleicheAb(api, laptop);
  assert.equal((await gleicheAb(api, handy)).neu, true);
  assert.deepEqual(JSON.parse(handy.getItem('sc.spiele')).map(x => x.id), ['b', 'a']);
  assert.equal(JSON.parse(handy.getItem('sc.profile')).lichessToken, 'lip_x');
  leereGeraet(handy);
  assert.equal(handy.getItem('sc.spiele'), null); assert.ok(handy.getItem('sc.sitzung'), 'die Anmeldung bleibt');
});

const reihe = (extra = {}) => ({ id: 'p1', weiss: 'ich', schwarz: 'du', von: 'ich', zeit: '3+2', status: 'laeuft', zuege: [], uhr_w: 180000, uhr_b: 180000, zug_seit: null, ergebnis: null, grund: null, erstellt: '2026-12-01T10:00:00Z', ...extra });

test('Online-Partie: Reihenfolge, Uhr und erlaubte Züge', () => {
  assert.equal(stand(reihe(), 'ich').binDran, true); assert.equal(stand(reihe(), 'du').binDran, false);
  assert.equal(zugAnfrage(reihe(), 'du', 'e7', 'e5'), null);
  assert.equal(zugAnfrage(reihe(), 'ich', 'e2', 'e5'), null);
  assert.deepEqual(zugAnfrage(reihe(), 'ich', 'e2', 'e4'), { partie: 'p1', zug: 'e2e4', anzahl: 0, ende: null, ende_grund: null });
  const jetzt = Date.parse('2026-12-01T10:00:10Z');
  const s = stand(reihe({ zuege: ['e2e4'], zug_seit: '2026-12-01T10:00:00Z' }), 'du', jetzt);
  assert.deepEqual([s.dran, s.uhr.b, s.uhr.w, s.farbe, s.binDran], ['b', 170000, 180000, 'b', true]);
  assert.equal(stand(reihe({ zuege: ['e2e5'] }), 'ich').ungueltig, true);
  assert.equal(stand(reihe({ zuege: ['e2e5'] }), 'du').binDran, false);
});
test('Online-Partie: Matt wird mitgemeldet, Ergebnis und Eintrag für die Analyse', () => {
  const vorMatt = reihe({ weiss: 'du', schwarz: 'ich', zuege: ['f2f3', 'e7e5', 'g2g4'] });
  const a = zugAnfrage(vorMatt, 'ich', 'd8', 'h4');
  assert.deepEqual([a.ende, a.ende_grund, a.anzahl], ['0-1', 'Schachmatt', 3]);
  const fertig = { ...vorMatt, status: 'beendet', zuege: [...vorMatt.zuege, a.zug], ergebnis: '0-1', grund: 'Schachmatt' };
  assert.equal(ergebnisText(fertig, 'ich'), 'Gewonnen'); assert.equal(ergebnisText(fertig, 'du'), 'Verloren');
  const rec = alsAppPartie(fertig, 'ich', 'Luis', 'Justin');
  assert.deepEqual([rec.id, rec.farbe, rec.zuege, rec.gegner.name], ['on:p1', 'b', 4, 'Justin']);
  assert.match(rec.pgn, /\[Black "Luis"\]/); assert.equal(zuegeAusPgn(rec.pgn).zuege.length, 4);
  assert.equal(alsAppPartie(reihe(), 'ich', 'a', 'b'), null);
  const o = ordne([reihe(), reihe({ status: 'angefragt' }), reihe({ status: 'angefragt', von: 'du' }), fertig], 'ich');
  assert.deepEqual([o.laufend.length, o.vonMir.length, o.anMich.length, o.fertig.length], [1, 1, 1, 1]);
  assert.deepEqual(['0', '3+2', '10+0'].map(zeitText), ['Ohne Uhr', '3+2', '10 Min.']);
});
test('Benachrichtigungen: Schlüssel umwandeln, Dateien für beide Fassungen vorhanden', () => {
  assert.deepEqual([...schluesselBytes('AQID_-8')], [1, 2, 3, 255, 239]);
  assert.match(readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8'), /importScripts\('\.\.\/app\/sw\.js'\)/);
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), /addEventListener\('push'/);
});
test('Kein geheimer Schlüssel im öffentlichen Code', () => {
  for (const f of ['../js/online-api.js', '../js/online.js', '../../supabase/functions/benachrichtige/index.ts', '../../supabase/migrations/20261201_grundlage.sql']) {
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /sb_secret_[A-Za-z0-9]|eyJ[A-Za-z0-9_-]{20,}\./, f);
  }
});

test('Stand vom Server: eigener Zug nur einmal, alte Antworten zählen nicht', () => {
  const vor = { id: 'p', status: 'laeuft', zuege: ['e2e4'], remis_angebot: null, geaendert: '2026-12-01T10:00:00.000001+00:00' };
  const sofort = { ...vor, zuege: ['e2e4', 'e7e5'] };   // eigener Zug, schon gezeigt
  const bestaetigt = { ...sofort, geaendert: '2026-12-01T10:00:02+00:00' };
  assert.deepEqual(neuerStand(sofort, bestaetigt), { nehmen: true, zeichnen: false, gleiten: null });
  assert.equal(neuerStand(sofort, vor).nehmen, false, 'Antwort von vor dem Zug');
  assert.equal(neuerStand(bestaetigt, vor).nehmen, false, 'ältere Antwort');
  const antwort = { ...bestaetigt, zuege: ['e2e4', 'e7e5', 'g1f3'], geaendert: '2026-12-01T10:00:05+00:00' };
  assert.deepEqual(neuerStand(bestaetigt, antwort), { nehmen: true, zeichnen: true, gleiten: 'g1f3' });
  const zeit = { ...vor, status: 'beendet', geaendert: '2026-12-01T10:00:03+00:00' };   // Zeit war schon abgelaufen
  assert.deepEqual(neuerStand(sofort, zeit), { nehmen: true, zeichnen: true, gleiten: null });
  assert.equal(neuerStand(null, vor).zeichnen, true);
});

test('Blind gegen Freunde: die Helfer aus der Blindpartie verstehen deutsche Eingaben', async () => {
  const { runInNewContext } = await import('node:vm');
  const { Chess } = await import('../vendor/chess.js');
  const window = { Chess };
  runInNewContext(readFileSync(new URL('../blind/brett-blindpartie.js', import.meta.url), 'utf8'), { window, document: {}, localStorage: {}, setTimeout, clearTimeout });
  const H = window.BrettBlindpartie._intern, c = new Chess();
  let puffer = '';
  for (const k of ['S', 'f', '3']) puffer = H.anhaengen(puffer, k);
  const e = H.eingabeEnter(c.moves({ verbose: true }), H.normPuffer(puffer));
  assert.equal(e.art, 'zug');
  assert.equal(e.zug.from + e.zug.to, 'g1f3');
  assert.equal(H.eingabeEnter(c.moves({ verbose: true }), 'e5').art, 'illegal');
  const m = c.move('Nf3');
  assert.equal(H.ansage(m), 'Springer f3');
  assert.equal(H.anzeige(m.san), 'Sf3');
  assert.equal(H.zeichen('?'), null);
  assert.deepEqual([...H.gruppieren(new Chess().moves({ verbose: true }))].map(g => g.name), ['Bauer', 'Springer']);
});
