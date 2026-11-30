// Eröffnungen und Partien blind lernen (nach dem Vorbild von Blindfold-Trainern wie blindchess.org):
// «Hören»: Zug für Zug angesagt, ohne Brett, mit Kontrollfragen. «Nachspielen»: du spielst deine Seite aus dem Kopf, der Gegner wird angesagt.
// Das Brett ist eine Karte: leer, Antippen dreht die Stellung nach oben (zählt als Blick), nochmal Antippen dreht zurück.
// Inhalte: OEFFNUNGEN (js/lernen-daten.js) und SPIELE (js/blind-eroeffnung-core.js). Speicher «sc.blindoeff».
import { Chess } from '../vendor/chess.js';
import { nachOben } from './seite.js';
import { brett } from './blind-brett.js';
import { GRUPPEN, OEFFNUNGEN } from './lernen-daten.js';
import { SPIELE, FIG_DE, durchspielen, zugAusText, kontrollFrage, figuren } from './blind-eroeffnung-core.js';

const KEY = 'sc.blindoeff';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lese = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
let sp = lese();
sp.fertig = sp.fertig || {}; if (sp.ton == null) sp.ton = true;
const sichere = () => { try { localStorage.setItem(KEY, JSON.stringify(sp)); } catch (e) { /* bleibt in dieser Sitzung */ } };

let neu = () => {};
let E = null;                                       // laufendes Training
let timer = null;
const FRAGE_ALLE = 6;                               // Kontrollfrage nach je 6 angesagten Halbzügen

export function startEroeff(rerender) { neu = rerender; }

// ------------------------------------------------------------ Inhalte
const ALLE = [
  ...OEFFNUNGEN.map(o => ({ id: o.id, art: 'oeff', gruppe: o.gruppe, name: o.name, eco: o.eco, idee: o.idee, plan: o.plan, zuege: o.zuege, fuer: o.fuer, kommentare: o.kommentare })),
  ...SPIELE.map(g => ({ id: g.id, art: 'spiel', gruppe: 'spiele', name: g.name, eco: '', idee: g.kurz, plan: [], zuege: g.zuege, fuer: g.fuer, kommentare: g.kommentare })),
];
const finde = id => ALLE.find(x => x.id === id);
const sanDe = san => String(san).replace(/^([KQRBN])/, (_, c) => ({ K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' })[c]).replace(/=([QRBN])/, (_, c) => '=' + ({ Q: 'D', R: 'T', B: 'L', N: 'S' })[c]);
const zugNr = i => (i % 2 === 0 ? `${i / 2 + 1}.` : `${(i - 1) / 2 + 1}…`);

export function eroeffStand() {
  const n = ALLE.filter(x => sp.fertig[x.id]).length;
  return { n, gesamt: ALLE.length };
}

// ------------------------------------------------------------ Ton
function sprich(text) {
  if (!sp.ton || !text || typeof speechSynthesis === 'undefined') return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); } catch (e) { /* ohne Ton */ }
}
const stoppe = () => { if (timer) { clearTimeout(timer); timer = null; } };

// ------------------------------------------------------------ Training
function starte(id, modus) {
  stoppe();
  const x = finde(id);
  E = { id, x, modus, zeilen: durchspielen(x.zuege), i: 0, chess: new Chess(), fehler: 0, fehlerZug: 0, blicke: 0, peek: false, puffer: '', hinweis: '', frage: null, fragen: { n: 0, ok: 0 }, ende: false, kommentar: '', zeigeLoesung: false };
  if (modus === 'nach' && x.fuer === 'b') gegnerSpaeter();
  else if (modus === 'hoeren') { E.phase = 'bereit'; }
}
/** Einen Halbzug der Zeile spielen und ansagen. */
function spiele(angesagt) {
  const z = E.zeilen[E.i];
  E.chess.move(z.san);
  E.letzter = z; E.i++; E.puffer = ''; E.hinweis = ''; E.peek = false;
  E.kommentar = E.x.kommentare[z.i] || '';
  if (angesagt) sprich(z.ansage);
  if (E.i >= E.zeilen.length) return abschluss();
  if (E.modus === 'hoeren' && E.i % FRAGE_ALLE === 0) stelleFrage();
}
function gegnerSpaeter(ms = 650) {
  stoppe();
  const t = E;
  timer = setTimeout(() => { timer = null; if (E !== t || t.ende) return; if (nachDran(t)) return; spiele(true); neu(); }, ms);
}
const nachDran = t => t.modus === 'nach' && !t.ende && t.zeilen[t.i] && t.zeilen[t.i].farbe === t.x.fuer;
function stelleFrage() {
  E.frage = kontrollFrage(E.chess, E.fragen.n % 2 === 0 ? 'was' : 'wo');
  E.frage.fertig = false;
}
function beantworte(w) {
  const f = E && E.frage; if (!f || f.fertig) return;
  f.fertig = true; f.ok = w === f.soll; f.gegeben = w;
  E.fragen.n++; if (f.ok) E.fragen.ok++; else E.fehler++;
}
function abschluss() {
  E.ende = true; stoppe();
  const e = sp.fertig[E.id] = sp.fertig[E.id] || { hoeren: 0, nach: null };
  if (E.modus === 'hoeren') e.hoeren++;
  else { const n = e.nach || { n: 0, best: null }; n.n++; n.best = n.best == null ? E.fehler : Math.min(n.best, E.fehler); e.nach = n; }
  sichere();
}
function weiter() {
  if (!E || E.ende || E.frage && !E.frage.fertig) return;
  if (E.frage) { E.frage = null; }
  if (E.modus === 'hoeren') { spiele(true); }
}
function ziehen() {
  if (!E || !nachDran(E) || E.frage) return;
  const erwartet = E.zeilen[E.i];
  const m = zugAusText(E.chess, E.puffer);
  if (!m) { E.fehler++; E.fehlerZug++; E.hinweis = E.puffer ? 'Das ist kein legaler Zug.' : 'Gib erst einen Zug ein.'; E.puffer = ''; return; }
  if (m.from + m.to + (m.promotion || '') !== erwartet.uci) {
    E.fehler++; E.fehlerZug++;
    E.hinweis = E.fehlerZug >= 2 ? `Nicht der Zug der Linie. Gesucht ist ${sanDe(erwartet.san)}.` : 'Legal, aber nicht der Zug der Linie. Versuche es noch einmal.';
    E.puffer = ''; return;
  }
  E.fehlerZug = 0;
  spiele(false);
  if (!E.ende) gegnerSpaeter();
}
function blickDrehen() {
  if (!E || E.frage && !E.frage.fertig || E.ende) return;
  E.peek = !E.peek; if (E.peek) E.blicke++;
}

// ------------------------------------------------------------ Ansicht
const chip = (aktion, text, extra = '') => `<a class="chip" href="#blind" data-be="${aktion}" ${extra}>${esc(text)}</a>`;
const kachel = (id, titel, unter, rechts) => `<button type="button" class="ln-kachel" data-be="los" data-id="${esc(id)}"><span class="m"><b>${esc(titel)}</b><span class="mute small">${esc(unter || '')}</span></span><span class="mute small">${esc(rechts || '')}</span><span class="mute">›</span></button>`;

function listeHtml() {
  let h = `<h1>Eröffnungen blind</h1><p class="sub">${chip('menue', '‹ Menü')} Lerne Linien und Partien ohne Brett: erst hören, dann nachspielen.</p>`;
  const stand = x => { const f = sp.fertig[x.id]; return f ? `${f.hoeren ? 'gehört' : ''}${f.hoeren && f.nach ? ' · ' : ''}${f.nach ? 'gespielt' : ''}` : ''; };
  GRUPPEN.forEach(g => {
    h += `<h2>${esc(g.titel)}</h2>` + ALLE.filter(x => x.gruppe === g.id).map(x => kachel(x.id, x.name, x.eco + ' · ' + x.idee.split('. ')[0].slice(0, 56), stand(x))).join('');
  });
  h += `<h2>Meisterpartien und Fallen</h2>` + ALLE.filter(x => x.gruppe === 'spiele').map(x => kachel(x.id, x.name, x.idee, stand(x))).join('');
  return h;
}

function karteHtml() {
  const um = E.x.fuer === 'b';
  const letzt = E.letzter ? { [E.letzter.von]: 'letzt', [E.letzter.nach]: 'letzt' } : {};
  const front = brett({ roh: true, klick: false, umdrehen: um, attr: 'be' });
  const back = brett({ roh: true, klick: false, umdrehen: um, figuren: figuren(E.chess), markiert: letzt, attr: 'be' });
  const hinw = E.frage && !E.frage.fertig ? '' : E.peek ? 'Tippen: Stellung wieder verbergen' : 'Tippen: Stellung ansehen (zählt als Blick)';
  return `<div class="be-karte${E.peek ? ' auf' : ''}" data-be="karte" role="button" tabindex="0" aria-label="Brett antippen: Stellung zeigen oder verbergen"><div class="be-karte-in"><div class="v">${front}</div><div class="h">${back}</div></div><small>${hinw}</small></div>`;
}

function fragenHtml() {
  const f = E.frage;
  let h = `<div class="card bl-frage"><span class="mute">Kontrollfrage</span><div class="bl-gross" style="font-size:30px">${esc(f.text)}</div></div>`;
  if (f.fertig) {
    const lsg = f.art === 'was' ? (f.soll === 'leer' ? 'leer' : FIG_DE[f.soll]) : f.soll;
    h += `<div class="card ${f.ok ? 'tip' : 'warn'}"><b>${f.ok ? 'Richtig' : 'Falsch'}</b>${f.ok ? '' : `<div style="margin-top:4px">Gesucht: ${esc(lsg)}</div>`}</div><button class="bigbtn" data-be="weiter">Weiter</button>`;
  } else if (f.art === 'was') {
    h += `<div class="seg" style="flex-wrap:wrap">${['p', 'n', 'b', 'r', 'q', 'k', 'leer'].map(a => `<button data-be="antwort" data-w="${a}">${a === 'leer' ? 'Leer' : FIG_DE[a]}</button>`).join('')}</div>`;
  } else {
    h += brett({ klick: true, umdrehen: E.x.fuer === 'b', attr: 'be' });
  }
  return h;
}

function tastenHtml() {
  const t = (liste, a, kl = '') => `<div class="be-reihe">${liste.map(v => `<button type="button" class="${kl}" data-be="${a}" data-v="${v}">${v}</button>`).join('')}</div>`;
  return `<div class="be-puffer" aria-live="polite">${E.puffer ? esc(E.puffer) : '<span class="mute">Zug tippen</span>'}</div>
    <div class="be-tasten">${t(['K', 'D', 'T', 'L', 'S', 'x'], 'taste')}${t([...'abcdefgh'], 'taste')}${t([1, 2, 3, 4, 5, 6, 7, 8], 'taste')}
      <div class="be-reihe"><button type="button" data-be="taste" data-v="O-O">O-O</button><button type="button" data-be="taste" data-v="O-O-O">O-O-O</button><button type="button" data-be="weg" aria-label="Löschen">⌫</button><button type="button" class="ok" data-be="ziehen">Ziehen</button></div></div>`;
}

function trainerHtml() {
  const x = E.x;
  const modus = E.modus;
  let h = `<h1>${esc(x.name)}</h1><p class="sub">${chip('liste', '‹ Liste')} ${esc(x.eco ? x.eco + ' · ' : '')}${modus === 'nach' ? 'Du spielst ' + (x.fuer === 'w' ? 'Weiss' : 'Schwarz') : 'Zuhören'}</p>`;
  h += `<div class="seg"><button class="${modus === 'hoeren' ? 'on' : ''}" data-be="modus" data-m="hoeren">Hören</button><button class="${modus === 'nach' ? 'on' : ''}" data-be="modus" data-m="nach">Nachspielen</button></div>`;
  if (E.ende) return h + endeHtml();
  const l = E.letzter;
  const wer = l ? `${zugNr(l.i)} ${l.farbe === 'w' ? 'Weiss' : 'Schwarz'}` : (modus === 'hoeren' ? 'Bereit' : (nachDran(E) ? 'Du beginnst' : 'Der Gegner beginnt'));
  const gross = l ? l.ansage : (modus === 'hoeren' ? 'Tippe auf «Weiter»' : (nachDran(E) ? 'Dein Zug' : '…'));
  h += `<div class="card bl-frage"><span class="mute small">${esc(wer)}</span><div class="bl-gross" style="font-size:${gross.length > 18 ? 28 : 36}px">${esc(gross)}</div>${E.kommentar ? `<div class="mute small" style="margin-top:6px">${esc(E.kommentar)}</div>` : ''}</div>`;
  h += `<div class="card"><div class="be-liste">${E.zeilen.slice(0, E.i).map((z, i) => `${i % 2 === 0 ? `<span class="mute">${i / 2 + 1}.</span> ` : ''}<span class="be-zug${i === E.i - 1 ? ' on' : ''}">${esc(sanDe(z.san))}</span>`).join(' ') || '<span class="mute small">Noch kein Zug.</span>'}</div></div>`;
  if (E.frage) return h + fragenHtml();
  h += karteHtml();
  if (modus === 'hoeren') h += `<button class="bigbtn" data-be="weiter">Weiter</button>`;
  else if (nachDran(E)) h += `${E.hinweis ? `<p class="mute small" style="text-align:center">${esc(E.hinweis)}</p>` : ''}${tastenHtml()}`;
  else h += `<p class="mute small" style="text-align:center">Der Gegner zieht …</p>`;
  h += `<div class="be-fuss"><button type="button" class="chip" data-be="ton">${sp.ton ? 'Ansage an' : 'Ansage aus'}</button><span class="mute small">${E.blicke} ${E.blicke === 1 ? 'Blick' : 'Blicke'} · ${E.fehler} Fehler</span></div>`;
  return h;
}

function endeHtml() {
  const x = E.x;
  let h = `<div class="card tip" style="flex-direction:column"><b>${E.modus === 'hoeren' ? 'Zu Ende gehört' : 'Geschafft'}</b><span class="mute small">${E.fehler} Fehler · ${E.blicke} ${E.blicke === 1 ? 'Blick' : 'Blicke'}${E.fragen.n ? ` · Kontrollfragen ${E.fragen.ok} von ${E.fragen.n}` : ''}</span></div>`;
  if (x.plan && x.plan.length) h += `<h2>Plan</h2><div class="card"><ul class="ln-liste">${x.plan.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
  h += E.modus === 'hoeren' ? `<button class="bigbtn" data-be="modus" data-m="nach">Jetzt nachspielen</button>` : '';
  return h + `<button class="bigbtn ${E.modus === 'hoeren' ? 'ghost' : ''}" data-be="modus" data-m="${E.modus}">Nochmal</button><button class="bigbtn ghost" data-be="liste">Zur Liste</button>`;
}

export function eroeffHtml() {
  try { return E ? trainerHtml() : listeHtml(); }
  catch (e) { return `<div class="card warn">Fehler: ${esc(e.message)}</div>`; }
}
export const eroeffOffen = () => !!E;
export function eroeffZurueck() { stoppe(); E = null; }

/** Klicks mit data-be. Gibt true zurück, wenn der Klick dem Training gehörte (dann neu zeichnen). */
export function eroeffKlick(t) {
  const a = t.dataset.be;
  if (!a) return false;
  if (a === 'los') starte(t.dataset.id, 'hoeren');
  else if (a === 'liste') { stoppe(); E = null; nachOben(); }
  else if (a === 'modus') { if (E) starte(E.id, t.dataset.m); }
  else if (!E) return false;
  else if (a === 'weiter') weiter();
  else if (a === 'karte') blickDrehen();
  else if (a === 'ton') { sp.ton = !sp.ton; sichere(); if (!sp.ton && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }
  else if (a === 'taste') { if (E.puffer.length < 7) E.puffer += t.dataset.v; }
  else if (a === 'weg') E.puffer = E.puffer.replace(/(O-O-O|O-O|.)$/, '');
  else if (a === 'ziehen') ziehen();
  else if (a === 'antwort') beantworte(t.dataset.w);
  else if (a === 'feld') { if (E.frage && E.frage.art === 'wo') beantworte(t.dataset.sq); else return true; }
  else return false;
  return true;
}
