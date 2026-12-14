// Puzzle-Duell gegen Freunde (Freunde → Freund → Puzzle-Duell): Seite, Brett und Senden. Rechnung in js/duell-core.js,
// Puzzles (mittelschwer, von Lichess, CC0) in lernen/duell.json. Ein Rennen: Beide starten gleichzeitig, wer zuerst 10 richtige
// hat, gewinnt, wer 5 Fehler hat, verliert. Keine Tipps: Ein falscher Zug, und es kommt das nächste. Nachher sieht man die Fehler von beiden.
import * as D from './duell-core.js';
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';
import { schachFeld } from './brett-logik.js';
import { neuerTrainer, gegnerZug, spielerZug, spielerDran, ziele } from './lernen-core.js';
import { sanDe } from './spiel-analyse.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOBBY_MS = 1000, RENNEN_MS = 1500, BEREIT_SENDEN_MS = 3000, PAUSE_RICHTIG = 600, PAUSE_FALSCH = 1000, MELDUNG_MS = 3000;

let h = null;   // von online.js: { api, ich, person, neu, melde }
const E = {
  liste: [], d: null, pool: null, t: null, marke: null, wahl: null, timer: null,
  verlauf: [], offen: [], sendet: false, klickt: false, hinweis: '', versatz: 0, geladen: 0,
  bereit: 0, countdown: null, meldung: '', meldungBis: 0, fehlerVon: 'ich', fehlerAuf: null,
};
const anzahl = () => ({ richtig: E.verlauf.filter(x => x === '1').length, falsch: E.verlauf.filter(x => x !== '1').length });
const serverJetzt = () => Date.now() + E.versatz;
const merkeZeit = d => { E.versatz = Date.parse(d.geaendert) - Date.now(); };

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
  if (!gleichesDuell) {
    if (duellId() && duellId() !== d.id) return false;
    raeume(); E.verlauf = []; E.offen = []; E.hinweis = ''; E.bereit = 0; E.meldung = ''; E.fehlerVon = 'ich'; E.fehlerAuf = null;
  }
  const mein = h.ich().id, alt = gleichesDuell ? D.sicht(E.d, mein) : null, neu = D.sicht(d, mein);
  // Nur was man sieht, zählt als Änderung: die Bereit-Meldungen kommen alle paar Sekunden.
  const bild = x => JSON.stringify([x.status, x.sieger, x.von_start, x.von_verlauf, x.an_verlauf, D.bereitFrisch(D.sicht(x, mein).er.bereit, serverJetzt())]);
  const vorher = gleichesDuell ? E.bild : '';
  E.d = d; merke(d);
  // Was noch unterwegs ist, hat der Server noch nicht gezählt: der eigene Stand läuft nie rückwärts.
  if (neu.ich.verlauf.length > E.verlauf.length) E.verlauf = [...neu.ich.verlauf];
  if (alt && neu.er.verlauf.length > alt.er.verlauf.length) {
    E.meldung = neu.er.verlauf[neu.er.verlauf.length - 1] === '1' ? 'punkt' : 'fehler'; E.meldungBis = Date.now() + MELDUNG_MS;
  }
  if (d.status !== 'laeuft') { raeume(); E.offen = []; }
  E.bild = bild(d);
  return vorher !== E.bild;
}

function raeume() { if (E.timer) { clearTimeout(E.timer); E.timer = null; } if (E.countdown) { clearTimeout(E.countdown); E.countdown = null; } E.t = null; E.marke = null; E.wahl = null; schliessen(); }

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
    if (d && d.id) { merkeZeit(d); if (uebernimm(d)) zeichne(); }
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
  const wartet = d && d.status === 'laeuft' && !d.von_start;   // Startplatz: öfter nachschauen
  const alle = wartet ? LOBBY_MS : RENNEN_MS;
  if (!d || (!zieht() && ['angefragt', 'laeuft'].includes(d.status) && Date.now() - E.geladen >= alle - 100)) lade();
  if (!d || d.status !== 'laeuft') return;
  sende();
  if (wartet && E.bereit && Date.now() - E.bereit >= BEREIT_SENDEN_MS) meldeBereit();
  const s = D.sicht(d, h.ich().id);
  const uhr = document.querySelector('[data-du-uhr]');
  if (uhr && s.ich.start) uhr.textContent = D.dauerText(serverJetzt() - s.ich.start);
  if (E.meldung && Date.now() > E.meldungBis && !zieht()) { E.meldung = ''; zeichne(); }
}

async function meldeBereit() {
  E.bereit = Date.now();
  try { const d = await h.api.rpc('duell_bereit', { duell: E.d.id });
    if (D.sicht(d, h.ich().id).ich.bereit === Date.parse(d.geaendert)) merkeZeit(d);   // nur frisch geschrieben taugt als Uhrzeit
    if (uebernimm(d)) zeichne();
  }
  catch (e) { E.hinweis = e.message; zeichne(); }
}

// ------------------------------------------------------------ Ein Puzzle nach dem anderen
function neuesPuzzle() {
  const d = E.d, nr = E.verlauf.length;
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
/** Puzzle fertig: zählen, melden, nach kurzer Pause das nächste. «fehlzug» = «Halbzug:Zug», wenn es falsch war. */
function erledigt(richtig, fehlzug = null) {
  const t = E.t;
  E.offen.push({ duell: E.d.id, richtig, nummer: E.verlauf.length, zug: fehlzug });
  E.verlauf.push(richtig ? '1' : fehlzug || '0');
  E.wahl = null;
  sende();
  if (E.timer) clearTimeout(E.timer);
  E.timer = setTimeout(() => { E.timer = null; if (E.t !== t) return; E.t = null; E.marke = null; zeichne(); }, richtig ? PAUSE_RICHTIG : PAUSE_FALSCH);
}
function zugMachen(von, nach, umw, gezogen) {
  const t = E.t;
  if (!t || E.marke && E.marke.art === 'nein' || !spielerDran(t)) return;
  const figur = fenKarte(t.chess.fen())[von], halb = t.i;
  const r = spielerZug(t, von, nach, umw);
  E.wahl = null;
  if (r === 'richtig') { E.marke = { art: 'ok', von, nach }; if (t.fertig) erledigt(true); else gegnerSpaeter(); }
  else if (r === 'falsch') { E.marke = { art: 'nein', von, nach, figur }; erledigt(false, `${halb}:${von}${nach}${umw || (figur && figur.t === 'p' && /[18]$/.test(nach) ? 'q' : '')}`); }
  zeichne();
  if (r !== 'illegal' && !gezogen) gleiten(von, nach);
}

// ------------------------------------------------------------ Ansicht
const kopf = '<div class="sp-kopf"><a class="chip" href="#freunde">‹ Freunde</a><h1>Puzzle-Duell</h1></div>';
const knopf = (a, text, art = '') => `<button type="button" class="bigbtn ${art}" data-du="${a}"${E.klickt ? ' disabled' : ''}>${text}</button>`;
const herzen = falsch => `<span class="du-herzen" aria-label="${Math.max(0, D.MAX_FEHLER - falsch)} Leben">${Array.from({ length: D.MAX_FEHLER }, (_, i) => `<i class="${i < D.MAX_FEHLER - falsch ? '' : 'weg'}">♥</i>`).join('')}</span>`;
const marken = v => v.map(x => `<i class="${x === '1' ? 'ok' : 'nein'}">${x === '1' ? '✓' : '✗'}</i>`).join('');
const POKAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 14v3M8 20h8M10 17h4v3h-4z"/></svg>';

/** Anzeigetafel: beide Stände mit Balken und jedem Puzzle als Haken oder Kreuz. */
function tafel(s, gegner) {
  const meine = anzahl().richtig, f = D.fuehrung(meine, s.er.richtig);
  const reihe = (name, n, verlauf, ich) => `<div class="du-reihe${ich ? ' ich' : ''}"><div class="row"><b>${esc(name)} ${herzen(verlauf.filter(x => x !== '1').length)}</b><b class="du-zahl">${n}<small>/${D.ZIEL}</small></b></div>
    <div class="du-balken"><i style="width:${Math.min(n, D.ZIEL) * 100 / D.ZIEL}%"></i></div><div class="du-marken">${marken(verlauf)}</div></div>`;
  let stand = f.art === 'gleich' ? 'Gleichstand' : f.art === 'vorne' ? `Du führst mit ${f.n}` : `${esc(gegner)} führt mit ${f.n}`, art = f.art;
  if (E.meldung === 'fehler') { stand = `${esc(gegner)} hat daneben gegriffen!`; art = 'vorne'; }
  else if (E.meldung === 'punkt') { stand = `${esc(gegner)} hat einen Punkt geholt`; art = 'hinten'; }
  if (D.MAX_FEHLER - s.er.falsch === 1) { stand = `${esc(gegner)} hat nur noch ein Leben!`; art = 'vorne'; }
  if (D.MAX_FEHLER - anzahl().falsch === 1) { stand = 'Noch ein Fehler und du hast verloren!'; art = 'hinten'; }
  if (D.ZIEL - s.er.richtig <= 2) { stand = `${esc(gegner)} braucht nur noch ${D.ZIEL - s.er.richtig}!`; art = 'hinten'; }
  return `<div class="card du-tafel">${reihe('Du', meine, E.verlauf, true)}${reihe(gegner, s.er.richtig, s.er.verlauf, false)}<p class="du-lage ${art}">${stand}</p></div>`;
}

/** Nach dem Duell: die falsch gelösten Puzzles von beiden, mit Brett zum Aufklappen. */
function fehlerTeil(d, s, gegner) {
  if (!E.pool) { pool().then(zeichne).catch(() => {}); return '<div class="card mute">Lade die Puzzles …</div>'; }
  const meine = D.fehlerListe(d.puzzles, E.verlauf.length > s.ich.verlauf.length ? E.verlauf : s.ich.verlauf, E.pool);
  const seine = D.fehlerListe(d.puzzles, s.er.verlauf, E.pool);
  const liste = E.fehlerVon === 'ich' ? meine : seine;
  const reiter = [['ich', `Deine Fehler (${meine.length})`], ['er', `${esc(gegner)} (${seine.length})`]]
    .map(([k, t]) => `<button type="button" data-du="fehler-${k}" class="${E.fehlerVon === k ? 'on' : ''}">${t}</button>`).join('');
  const zeilen = liste.map(x => {
    const auf = E.fehlerAuf === x.nr;
    let z = `<div class="card du-fehler"><button type="button" data-du="zeig" data-nr="${x.nr}" aria-expanded="${auf}"><span class="mute">Puzzle ${x.nr}</span><span class="du-zuege">${x.falsch ? `<i class="nein">✗ ${esc(sanDe(x.falsch.san))}</i>` : ''}<i class="ok">✓ ${esc(sanDe(x.richtig.san))}</i></span><span class="mute">${auf ? '−' : '+'}</span></button>`;
    if (auf) {
      const markiert = { [x.richtig.von]: 'tipp', [x.richtig.nach]: 'bd-ok' };
      if (x.falsch) markiert[x.falsch.nach] = x.falsch.nach === x.richtig.nach ? 'bd-ok' : 'bd-nein';
      z += brett({ figuren: fenKarte(x.fen), umdrehen: x.farbe === 'b', klick: false, markiert, koord: true, roh: true });
    }
    return z + '</div>';
  }).join('');
  return `<div class="umschalter">${reiter}</div>${zeilen || '<div class="card mute">Kein einziger Fehler.</div>'}`;
}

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
  if (d.status === 'abgelehnt' || d.status === 'zurueckgezogen') {
    return kopf + `<div class="card sp-ende"><b>${d.status === 'abgelehnt' ? 'Abgelehnt' : 'Zurückgezogen'}</b></div><a class="bigbtn ghost" href="#freunde">Zu den Freunden</a>${fehler}`;
  }
  if (d.status === 'beendet') {
    const gewonnen = d.sieger === mein, zeit = gewonnen ? s.ich.ms : s.er.ms;
    const meineFehler = Math.max(s.ich.falsch, anzahl().falsch);
    const grund = d.aufgegeben ? (d.aufgegeben === mein ? 'Du hast aufgegeben.' : `${esc(gegner)} hat aufgegeben.`)
      : meineFehler >= D.MAX_FEHLER ? `Du hast ${D.MAX_FEHLER} Fehler gemacht.` : s.er.falsch >= D.MAX_FEHLER ? `${esc(gegner)} hat ${D.MAX_FEHLER} Fehler gemacht.`
      : zeit != null ? `${gewonnen ? 'Du warst' : `${esc(gegner)} war`} zuerst bei ${D.ZIEL}, nach ${D.dauerText(zeit)}.` : '';
    const zahl = (name, n) => `<span><b>${n}</b><small>${esc(name)}</small></span>`;
    return kopf + `<div class="card du-sieg ${!d.sieger ? '' : gewonnen ? 'gewonnen' : 'verloren'}">${gewonnen ? POKAL : ''}<h2>${gewonnen ? 'Gewonnen!' : d.sieger ? 'Verloren' : 'Unentschieden'}</h2>
      <div class="du-ergebnis">${zahl('Du', Math.max(s.ich.richtig, anzahl().richtig))}<em>:</em>${zahl(gegner, s.er.richtig)}</div><p>${grund}</p></div>
      <div class="sp-knoepfe">${knopf('revanche', 'Revanche')}<a class="bigbtn ghost" href="#freunde">Zu den Freunden</a></div>${fehlerTeil(d, s, gegner)}${fehler}`;
  }
  if (!s.ich.start) {
    const da = D.bereitFrisch(s.er.bereit, serverJetzt());
    const zeile = (name, ja, text) => `<div class="row pf-zeile"><span>${esc(name)}</span><b class="${ja ? 'du-ja' : 'mute'}">${text}</b></div>`;
    return kopf + `<div class="card"><b>So geht das Duell</b><ul class="du-regeln"><li>Ihr startet gleichzeitig.</li><li>Wer zuerst ${D.ZIEL} Puzzles gelöst hat, gewinnt.</li><li>Ein falscher Zug: Das Puzzle zählt nicht, es kommt ein neues.</li><li>Beim ${D.MAX_FEHLER}. Fehler hast du verloren.</li><li>Keine Tipps.</li></ul></div>
      <div class="card">${zeile('Du', E.bereit, E.bereit ? '✓ bereit' : 'noch nicht bereit')}${zeile(gegner, da, da ? '✓ bereit' : 'noch nicht da')}</div>
      ${E.bereit ? `<div class="card mute">Sobald ${esc(gegner)} auch bereit ist, geht es los. Bleib auf dieser Seite.</div>` : knopf('bereit', 'Ich bin bereit')}${knopf('aufgeben', 'Aufgeben', 'ghost')}${fehler}`;
  }
  if (!E.pool) { pool().then(zeichne).catch(e => { E.hinweis = e.message; zeichne(); }); return kopf + '<div class="card mute">Lade die Puzzles …</div>' + fehler; }
  const rest = s.ich.start - serverJetzt();
  if (rest > 0) {   // Countdown, für beide gleich
    if (E.countdown) clearTimeout(E.countdown);
    E.countdown = setTimeout(() => { E.countdown = null; zeichne(); }, rest % 1000 || 1000);
    return kopf + `<div class="card du-countdown"><span>Gegen ${esc(gegner)}</span><b>${Math.ceil(rest / 1000)}</b></div>`;
  }
  if (anzahl().richtig >= D.ZIEL || anzahl().falsch >= D.MAX_FEHLER) return kopf + tafel(s, gegner) + '<div class="card mute">Sende dein Ergebnis …</div>' + fehler;
  if (!E.t && !neuesPuzzle()) return kopf + '<div class="card warn">Dieses Puzzle kennt deine App noch nicht. Bitte lade die Seite neu.</div>';
  return kopf + tafel(s, gegner) + puzzleAnsicht(s) + fehler + knopf('aufgeben', 'Aufgeben', 'ghost');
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
  return `<div class="ln-blase"><span class="av">${figurSvg('n', 'b')}</span><span class="tx">${status}</span><span class="du-uhr" data-du-uhr>${D.dauerText(serverJetzt() - s.ich.start)}</span></div>`
    + brett({ figuren, wahl: E.wahl, umdrehen: t.spieler === 'b', klick: !t.fertig && !nein, markiert, attr: 'du', koord: true, zug: !t.fertig && !nein });
}

// ------------------------------------------------------------ Bedienung
async function tun(was) {
  if (E.klickt) return;
  E.klickt = true; E.hinweis = ''; h.neu();
  try { await was(); } catch (e) { E.hinweis = e.message; }
  E.klickt = false; h.neu();
}
function klick(a, nr) {
  const d = E.d;
  if (!d) return;
  if (a === 'bereit') tun(async () => { await pool(); await meldeBereit(); });
  else if (a === 'fehler-ich' || a === 'fehler-er') { E.fehlerVon = a.slice(7); E.fehlerAuf = null; h.neu(); }
  else if (a === 'zeig') { E.fehlerAuf = E.fehlerAuf === Number(nr) ? null : Number(nr); h.neu(); }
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
    klick(x.dataset.du, x.dataset.nr);
  });
  window.addEventListener('hashchange', () => { if (!duellId()) { raeume(); E.d = null; E.bereit = 0; } E.hinweis = ''; E.geladen = 0; });
}
