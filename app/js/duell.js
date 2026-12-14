// Puzzle-Duell gegen Freunde (Freunde → Freund → Puzzle-Duell): Seite, Brett und Senden. Rechnung in js/duell-core.js,
// Puzzles (schwer, von Lichess, CC0) in lernen/duell.json. Keine Tipps: Ein falscher Zug, und es kommt das nächste.
import * as D from './duell-core.js';
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';
import { schachFeld } from './brett-logik.js';
import { neuerTrainer, gegnerZug, spielerZug, spielerDran, ziele } from './lernen-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TAKT_MS = 2500, PAUSE_RICHTIG = 600, PAUSE_FALSCH = 1000;

let h = null;   // von online.js: { api, ich, person, neu, melde }
const E = {
  liste: [], d: null, pool: null, t: null, marke: null, wahl: null, timer: null,
  richtig: 0, falsch: 0, offen: [], sendet: false, klickt: false, hinweis: '', versatz: 0, geladen: 0,
};

const route = () => (location.hash || '#heute').slice(1).split(':');
export const duellId = () => (route()[0] === 'duell' ? route()[1] || null : null);
export const duellListe = () => E.liste;
export function startDuell(haken) { h = haken; setInterval(takt, 500); }

/** Alle eigenen Duelle. Fehlt die Tabelle noch auf dem Server, bleibt die Liste leer. */
export async function holeDuelle() {
  try { E.liste = await h.api.anfrage('/rest/v1/duelle?select=*&order=geaendert.desc&limit=20'); }
  catch (e) { if (e.netz) return E.liste; E.liste = []; }
  return E.liste;
}

async function pool() {
  if (E.pool) return E.pool;
  const r = await fetch(new URL('../lernen/duell.json', import.meta.url));
  if (!r.ok) throw new Error('Die Puzzles fehlen.');
  const liste = await r.json();
  E.pool = new Map(liste.map(p => [p[0], p]));
  return E.pool;
}

/** Neues Duell anlegen und dorthin wechseln. */
export async function fordereDuell(gegner) {
  const puzzles = D.waehlePuzzles([...(await pool()).values()]);
  const d = await h.api.rpc('duell_fordern', { gegner, puzzles })
    .catch(e => { throw new Error(/function|schema cache|PGRST202/i.test(e.message) ? 'Das Puzzle-Duell ist auf dem Server noch nicht eingerichtet (Migration 20261214_duell.sql fehlt).' : e.message); });
  h.melde('duell', { partie: d.id });
  E.liste = [d, ...E.liste]; uebernimm(d);
  location.hash = '#duell:' + d.id;
}

export async function antworteDuell(id, annehmen) {
  const d = await h.api.rpc('duell_antworten', { duell: id, annehmen });
  if (annehmen) h.melde('duell-angenommen', { partie: d.id });
  merke(d); uebernimm(d);
  if (annehmen && duellId() !== d.id) location.hash = '#duell:' + d.id;
}
export async function zurueckDuell(id) { const d = await h.api.rpc('duell_zurueck', { duell: id }); merke(d); uebernimm(d); }

const merke = d => { const i = E.liste.findIndex(x => x.id === d.id); if (i >= 0) E.liste[i] = d; else E.liste.unshift(d); };

/** Neuer Stand vom Server für das offene Duell. Gibt zurück, ob sich etwas Sichtbares geändert hat. */
function uebernimm(d) {
  if (!d || !d.id) return false;
  const gleichesDuell = E.d && E.d.id === d.id;
  if (!D.neuer(E.d, d)) return false;
  if (!gleichesDuell) { if (duellId() && duellId() !== d.id) return false; raeume(); E.richtig = 0; E.falsch = 0; E.offen = []; E.hinweis = ''; }
  const vorher = gleichesDuell ? JSON.stringify({ ...E.d, geaendert: 0 }) : '';
  E.d = d; merke(d);
  const ich = D.sicht(d, h.ich().id).ich;
  // Was noch unterwegs ist, hat der Server noch nicht gezählt: der eigene Stand läuft nie rückwärts.
  if (ich.richtig + ich.falsch > E.richtig + E.falsch) { E.richtig = ich.richtig; E.falsch = ich.falsch; }
  if (d.status !== 'laeuft') { raeume(); E.offen = []; }
  return vorher !== JSON.stringify({ ...d, geaendert: 0 });
}

function raeume() { if (E.timer) { clearTimeout(E.timer); E.timer = null; } E.t = null; E.marke = null; E.wahl = null; schliessen(); }

async function lade() {
  const id = duellId();
  if (!id || !h.ich()) return;
  E.geladen = Date.now();
  try {
    const [d] = await h.api.anfrage('/rest/v1/duelle?select=*&id=eq.' + encodeURIComponent(id));
    if (duellId() !== id) return;
    if (!d) { E.hinweis = 'Dieses Duell gibt es nicht.'; h.neu(); return; }
    if (uebernimm(d)) h.neu();
  } catch (e) { if (E.hinweis !== e.message) { E.hinweis = e.message; h.neu(); } }
}

/** Erledigte Puzzles der Reihe nach melden; ohne Netz beim nächsten Takt nochmal. */
async function sende() {
  if (E.sendet || !E.offen.length) return;
  E.sendet = true;
  const x = E.offen[0];
  try {
    const d = await h.api.rpc('duell_puzzle', x);
    E.offen.shift();
    if (d && d.id) { E.versatz = Date.parse(d.geaendert) - Date.now(); if (uebernimm(d)) zeichne(); }
    E.hinweis = '';
  } catch (e) {
    if (!e.netz) E.offen.shift();
    E.hinweis = e.message;
  }
  E.sendet = false;
  if (E.offen.length && !E.hinweis) sende();
}
/** Neu zeichnen, ohne das laufende Puzzle zu stören (nur auf der Duell-Seite). */
const zeichne = () => { if (duellId() && E.d && duellId() === E.d.id) h.neu(); };

function takt() {
  if (!h || !h.ich() || !duellId() || document.visibilityState !== 'visible') return;
  const d = E.d && E.d.id === duellId() ? E.d : null;
  if (!d || (!zieht() && ['angefragt', 'laeuft'].includes(d.status) && Date.now() - E.geladen >= TAKT_MS)) lade();   // nicht mitten ins Ziehen zeichnen
  if (!d || d.status !== 'laeuft') return;
  sende();
  const s = D.sicht(d, h.ich().id);
  const uhr = document.querySelector('[data-du-uhr]');
  if (uhr && s.ich.start && s.ich.ms == null) uhr.textContent = D.dauerText(Date.now() + E.versatz - s.ich.start);
}

// ------------------------------------------------------------ Ein Puzzle nach dem anderen
function neuesPuzzle() {
  const d = E.d, nr = E.richtig + E.falsch;
  const p = E.pool && E.pool.get(d.puzzles[nr % d.puzzles.length]);
  if (!p) return false;
  const [, fen, zuege] = p;
  E.t = neuerTrainer({ fen, zuege: zuege.split(' '), mattGenuegt: true, spieler: fen.split(' ')[1] === 'w' ? 'b' : 'w' });
  E.marke = null; E.wahl = null;
  gegnerSpaeter(500);
  return true;
}
function gegnerSpaeter(ms = 450) {
  if (E.timer) clearTimeout(E.timer);
  const t = E.t;
  E.timer = setTimeout(() => {
    E.timer = null;
    if (E.t !== t) return;
    let m = null;
    try { m = gegnerZug(t); } catch (e) { erledigt(false); return; }
    E.marke = null; zeichne();
    if (m) gleiten(m.from, m.to);
  }, ms);
}
/** Puzzle fertig: zählen, melden, nach kurzer Pause das nächste. */
function erledigt(richtig) {
  const t = E.t;
  E.offen.push({ duell: E.d.id, richtig, nummer: E.richtig + E.falsch });
  if (richtig) E.richtig++; else E.falsch++;
  E.wahl = null;
  sende();
  if (E.timer) clearTimeout(E.timer);
  E.timer = setTimeout(() => { E.timer = null; if (E.t !== t) return; E.t = null; E.marke = null; zeichne(); }, richtig ? PAUSE_RICHTIG : PAUSE_FALSCH);
}
function zugMachen(von, nach, umw, gezogen) {
  const t = E.t;
  if (!t || E.marke && E.marke.art === 'nein' || !spielerDran(t)) return;
  const figur = fenKarte(t.chess.fen())[von];
  const r = spielerZug(t, von, nach, umw);
  E.wahl = null;
  if (r === 'richtig') { E.marke = { art: 'ok', von, nach }; if (t.fertig) erledigt(true); else gegnerSpaeter(); }
  else if (r === 'falsch') { E.marke = { art: 'nein', von, nach, figur }; erledigt(false); }
  zeichne();
  if (r !== 'illegal' && !gezogen) gleiten(von, nach);
}

// ------------------------------------------------------------ Ansicht
const kopf = '<div class="sp-kopf"><a class="chip" href="#freunde">‹ Freunde</a><h1>Puzzle-Duell</h1></div>';
const balken = (name, n, unter) => `<div class="du-stand"><div class="row"><b>${esc(name)}</b><span class="mute small">${esc(unter)}</span></div><div class="du-balken"><i style="width:${Math.min(n, D.ZIEL) * 100 / D.ZIEL}%"></i></div></div>`;
const staende = (s, gegner) => `<div class="card">${balken('Du', E.richtig, s.ich.ms != null ? D.dauerText(s.ich.ms) : `${E.richtig} von ${D.ZIEL}`)}${balken(gegner, s.er.richtig, s.er.start ? D.standText(s.er) : 'noch nicht gestartet')}</div>`;
const knopf = (a, text, art = '') => `<button type="button" class="bigbtn ${art}" data-du="${a}"${E.klickt ? ' disabled' : ''}>${text}</button>`;

export function viewDuell() {
  if (!h.ich()) return kopf + '<a class="bigbtn" href="#konto">Anmelden</a>';
  const d = E.d && E.d.id === duellId() ? E.d : null;
  if (!d) { setTimeout(lade, 0); return kopf + `<div class="card mute">${E.hinweis ? esc(E.hinweis) : 'Lade das Duell …'}</div>`; }
  const mein = h.ich().id, s = D.sicht(d, mein), gegner = h.person(s.er.id).anzeigename;
  const fehler = E.hinweis ? `<div class="err-msg">${esc(E.hinweis)}</div>` : '';
  if (d.status === 'angefragt') {
    return kopf + (d.von === mein ? `<div class="card">Warte, bis ${esc(gegner)} annimmt …</div>${knopf('zurueck', 'Zurückziehen', 'ghost')}`
      : `<div class="card">${esc(gegner)} fordert dich zum Puzzle-Duell heraus.</div><div class="sp-knoepfe">${knopf('annehmen', 'Annehmen')}${knopf('ablehnen', 'Ablehnen', 'ghost')}</div>`) + fehler;
  }
  if (d.status !== 'laeuft') {
    const titel = d.status === 'beendet' ? D.ausgang(d, mein) : d.status === 'abgelehnt' ? 'Abgelehnt' : 'Zurückgezogen';
    const grund = d.aufgegeben ? (d.aufgegeben === mein ? 'Du hast aufgegeben.' : `${gegner} hat aufgegeben.`) : '';
    const zeile = (name, x) => `<div class="row pf-zeile"><span class="mute">${esc(name)}</span><b>${esc(D.standText(x))}${x.falsch ? ` · ${x.falsch} falsch` : ''}</b></div>`;
    return kopf + `<div class="card sp-ende"><b>${esc(titel)}</b><span class="mute">${esc(grund)}</span></div>
      ${d.status === 'beendet' ? `<div class="card">${zeile('Du', s.ich)}${zeile(gegner, s.er)}</div>` : ''}
      <div class="sp-knoepfe">${knopf('revanche', 'Revanche', 'ghost')}<a class="bigbtn ghost" href="#freunde">Zu den Freunden</a></div>${fehler}`;
  }
  if (s.ich.ms != null) return kopf + staende(s, gegner) + `<div class="card sp-ende"><b>Fertig in ${D.dauerText(s.ich.ms)}</b><span class="mute">Warte auf ${esc(gegner)} …</span></div>` + fehler;
  if (!s.ich.start) {
    const ziel = s.er.ms != null ? `<p class="du-ziel">${esc(gegner)} hat ${D.dauerText(s.er.ms)} gebraucht. Schaffst du es schneller?</p>` : '';
    return kopf + `<div class="card"><b>So geht das Duell</b><ul class="du-regeln"><li>Löse ${D.ZIEL} schwere Puzzles.</li><li>Ein falscher Zug: Das Puzzle zählt nicht, es kommt ein neues.</li><li>Keine Tipps.</li><li>Ihr bekommt beide dieselben Puzzles. Die schnellere Zeit gewinnt.</li></ul>${ziel}</div>
      ${knopf('los', 'Los!')}${knopf('aufgeben', 'Aufgeben', 'ghost')}${fehler}`;
  }
  if (E.richtig >= D.ZIEL) return kopf + staende(s, gegner) + '<div class="card mute">Sende deine Zeit …</div>' + fehler;
  if (!E.pool) { pool().then(zeichne).catch(e => { E.hinweis = e.message; zeichne(); }); return kopf + '<div class="card mute">Lade die Puzzles …</div>' + fehler; }
  if (!E.t && !neuesPuzzle()) return kopf + '<div class="card warn">Dieses Puzzle kennt deine App noch nicht. Bitte lade die Seite neu.</div>';
  return kopf + staende(s, gegner) + puzzleAnsicht(s) + fehler + knopf('aufgeben', 'Aufgeben', 'ghost');
}

function puzzleAnsicht(s) {
  const t = E.t, markiert = {};
  const dazu = (sq, k) => { markiert[sq] = markiert[sq] ? markiert[sq] + ' ' + k : k; };
  const figuren = fenKarte(t.chess.fen());
  const nein = E.marke && E.marke.art === 'nein' ? E.marke : null;   // falscher Zug: kurz zeigen, gespielt wird er nicht
  if (nein) { delete figuren[nein.von]; figuren[nein.nach] = nein.figur; }
  else if (t.letzter) { dazu(t.letzter.von, 'letzt'); dazu(t.letzter.nach, 'letzt'); }
  const schach = !nein ? schachFeld(t.chess.fen()) : null;
  if (schach) dazu(schach, 'schach');
  if (E.marke) dazu(E.marke.nach, 'bd-' + E.marke.art);
  if (E.wahl && spielerDran(t)) ziele(t.chess, E.wahl).forEach(x => dazu(x, 'ziel'));
  if (zieht()) dazu(zieht(), 'zieht');
  const status = nein ? 'Falsch. Nächstes Puzzle …' : t.fertig ? 'Richtig!' : spielerDran(t) ? `${t.spieler === 'w' ? 'Weiss' : 'Schwarz'} am Zug` : 'Der Gegner zieht …';
  return `<div class="ln-blase"><span class="av">${figurSvg('n', 'b')}</span><span class="tx">${status}</span><span class="du-uhr" data-du-uhr>${D.dauerText(Date.now() + E.versatz - s.ich.start)}</span></div>`
    + brett({ figuren, wahl: E.wahl, umdrehen: t.spieler === 'b', klick: !t.fertig && !nein, markiert, attr: 'du', koord: true, zug: !t.fertig && !nein });
}

// ------------------------------------------------------------ Bedienung
async function tun(was) {
  if (E.klickt) return;
  E.klickt = true; E.hinweis = ''; h.neu();
  try { await was(); } catch (e) { E.hinweis = e.message; }
  E.klickt = false; h.neu();
}
function klick(a) {
  const d = E.d;
  if (!d) return;
  if (a === 'los') tun(async () => { await pool(); const neu = await h.api.rpc('duell_start', { duell: d.id }); E.versatz = Date.parse(neu.geaendert) - Date.now(); uebernimm(neu); });
  else if (a === 'annehmen' || a === 'ablehnen') tun(() => antworteDuell(d.id, a === 'annehmen'));
  else if (a === 'zurueck') tun(async () => { await zurueckDuell(d.id); location.hash = '#freunde'; });
  else if (a === 'revanche') tun(() => fordereDuell(D.sicht(d, h.ich().id).er.id));
  else if (a === 'aufgeben') { if (confirm('Duell wirklich aufgeben?')) tun(async () => { uebernimm(await h.api.rpc('duell_aufgeben', { duell: d.id })); }); }
}

if (typeof document !== 'undefined') {
  steuern(() => {
    const t = E.t;
    if (!t || t.fertig || !duellId() || (E.marke && E.marke.art === 'nein')) return null;
    const figuren = fenKarte(t.chess.fen()), dran = spielerDran(t);
    return {
      figuren, dran, farbe: t.spieler, wahl: E.wahl, neu: zeichne,
      waehle: sq => { E.wahl = sq; },
      ziele: von => (dran ? ziele(t.chess, von) : []),
      ziehen: zugMachen,   // keine Premoves: am Zug des Gegners passiert nichts
      vorLoeschen: () => {},
    };
  });
  document.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('[data-du]');
    if (!x) return;
    if (x.dataset.du === 'feld') { if (e.detail === 0) tippeFeld(x.dataset.sq); return; }   // Maus und Finger laufen über brett-zug.js
    klick(x.dataset.du);
  });
  window.addEventListener('hashchange', () => { if (!duellId()) { raeume(); E.d = null; } E.hinweis = ''; E.geladen = 0; });
}
