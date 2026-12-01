// «König allein»: freies Üben gegen den einsamen König. Es zählt jeder Weg zum Matt. Der Gegner verteidigt mit der
// Lichess-Endspieltafel (perfekt), ohne Netz mit einer einfachen Verteidigung. Rechnung in js/mattuebung-core.js.
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { Chess } from '../vendor/chess.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';
import { schachFeld } from './brett-logik.js';
import { tafel } from './lichess-puzzle.js';
import { mattZug } from './matt.js';
import { ARTEN } from './lernen-matt-daten.js';
import { startStellung, zustand, verteidigung, tafelUrteil } from './mattuebung-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PAUSE = 450;   // so lange «überlegt» der Gegner mindestens
let neu = () => {}, gewonnen = () => {};
let U = null;        // laufende Übung

/** rerender zeichnet die Seite neu, fertig(artId, zuege) merkt sich ein geschafftes Matt. */
export function startMattUebung(rerender, fertig) { neu = rerender; gewonnen = fertig; }
export function mattStopp() { U = null; schliessen(); }

function beginne(art) {
  const chess = new Chess(startStellung(art));
  U = { art, chess, n: 0, status: 'laeuft', wahl: null, letzter: null, tipp: null, text: '', wartet: false, mattIn: null, netz: null };
}
const ohneUhr = fen => { const t = fen.split(' '); t[4] = '0'; return t.join(' '); };   // die 50-Züge-Regel zählt hier nicht
const alsZug = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const sichtbar = () => location.hash === '#lernen' && !!document.querySelector('#view [data-lm="feld"]');

function pruefe(u) {
  const s = zustand(u.chess, u.art, u.n);
  if (s === 'laeuft') return false;
  u.status = s; u.wartet = false;
  if (s === 'matt') gewonnen(u.art.id, u.n);
  return true;
}

async function ziehe(von, nach, umw, gezogen) {
  const u = U;
  if (!u || u.wartet || u.status !== 'laeuft' || u.chess.turn() !== 'w') return;
  let m;
  try { m = u.chess.move({ from: von, to: nach, promotion: umw || 'q' }); } catch (e) { return; }
  u.n++; u.letzter = m; u.wahl = null; u.tipp = null; u.text = '';
  if (!pruefe(u)) u.wartet = true;
  neu(); if (!gezogen) gleiten(m.from, m.to);
  if (u.wartet) await antworte(u);
}

async function antworte(u) {
  const fen = u.chess.fen(), beginn = Date.now();
  let urteil = null;
  try { urteil = tafelUrteil(await tafel(ohneUhr(fen))); } catch (e) { urteil = null; }
  await new Promise(r => setTimeout(r, Math.max(0, PAUSE - (Date.now() - beginn))));
  if (U !== u || u.chess.fen() !== fen) return;   // inzwischen zurückgenommen oder neu begonnen
  u.netz = !!urteil;
  const zug = urteil && urteil.bester ? alsZug(urteil.bester) : verteidigung(u.chess);
  const m = u.chess.move(zug);
  u.letzter = m; u.mattIn = urteil ? urteil.matt : null;
  if (urteil && !urteil.gewinnt) u.text = 'Damit ist der Gewinn weg. Nimm den Zug zurück.';
  u.wartet = false;
  pruefe(u);
  neu(); if (sichtbar()) gleiten(m.from, m.to);
}

function zurueck() {
  const u = U;
  if (!u || u.wartet || !u.n) return;
  if (u.chess.turn() === 'w') u.chess.undo();   // erst die Antwort, dann den eigenen Zug
  u.chess.undo();
  Object.assign(u, { n: u.n - 1, status: 'laeuft', wahl: null, letzter: null, tipp: null, text: '', mattIn: null });
  neu();
}

async function hilf() {
  const u = U;
  if (!u || u.wartet || u.status !== 'laeuft') return;
  const fen = u.chess.fen();
  u.text = 'Suche den besten Zug …'; neu();
  let von = null, text = '';
  try {
    const t = await tafel(ohneUhr(fen));
    if (/(^|-)win$/.test(t.ergebnis) && t.bester) von = t.bester.slice(0, 2);
    else text = 'Von hier aus geht es nicht mehr. Nimm den Zug zurück.';
  } catch (e) {
    const c = new Chess(fen), san = mattZug(c, 2);
    if (san) von = c.move(san).from; else text = 'Für diesen Tipp braucht es Internet.';
  }
  if (U !== u || u.chess.fen() !== fen) return;
  u.tipp = von; u.text = von ? 'Zieh die markierte Figur.' : text; neu();
}

const ENDE = {
  patt: ['Patt', 'Der König hat keinen Zug mehr und steht nicht im Schach. Das ist Remis.'],
  figur: ['Figur verloren', 'Der König hat eine ungedeckte Figur geschlagen.'],
  grenze: ['Zu viele Züge', 'Versuche es mit der Anleitung unten noch einmal.'],
};

/** Die Übung zu einer Art; best = bisher wenigste Züge. */
export function mattAnsicht(artId, best) {
  const art = ARTEN.find(a => a.id === artId);
  if (!art) return '<div class="card warn">Diese Übung gibt es nicht.</div>';
  if (!U || U.art !== art) beginne(art);
  const u = U, laeuft = u.status === 'laeuft', figuren = fenKarte(u.chess.fen()), markiert = {};
  const dazu = (sq, k) => { markiert[sq] = markiert[sq] ? markiert[sq] + ' ' + k : k; };
  if (u.letzter) { dazu(u.letzter.from, 'letzt'); dazu(u.letzter.to, 'letzt'); }
  const schach = schachFeld(u.chess.fen());
  if (schach) dazu(schach, 'schach');
  if (u.wahl && laeuft) u.chess.moves({ verbose: true }).filter(m => m.from === u.wahl).forEach(m => dazu(m.to, 'ziel'));
  if (u.tipp) dazu(u.tipp, 'tipp');
  if (zieht()) dazu(zieht(), 'zieht');
  const status = u.status === 'matt' ? 'Matt. Gut gemacht.' : !laeuft ? ENDE[u.status][0] : u.text || (u.wartet ? 'Der König zieht …' : u.mattIn ? `Weiss am Zug. Matt in ${u.mattIn} ist möglich.` : 'Weiss am Zug. Setze matt.');
  let h = `<p class="sub" style="margin-top:-6px">Zug ${u.n} von ${art.grenze}${best ? ` · deine Bestleistung: ${best}` : ''}</p>`;
  h += `<div class="ln-blase"><span class="av">${figurSvg('k', 'b')}</span><span class="tx">${esc(status)}</span></div>`;
  h += brett({ figuren, wahl: u.wahl, klick: laeuft, markiert, attr: 'lm', koord: true, zug: laeuft });
  if (u.status === 'matt') h += `<div class="card tip" style="flex-direction:column"><b>Geschafft in ${u.n} Zügen</b><span class="mute small">${esc(art.merke)}</span></div>`;
  else if (!laeuft) h += `<div class="card warn"><b>${esc(ENDE[u.status][0])}.</b> ${esc(ENDE[u.status][1])}</div>`;
  h += `<div class="ln-leiste">${laeuft ? `<button data-lm="tipp"${u.wartet ? ' disabled' : ''}>Tipp</button>` : ''}${u.status !== 'matt' ? `<button data-lm="zurueck"${u.wartet || !u.n ? ' disabled' : ''}>Zug zurück</button>` : ''}<button data-lm="neu">Neue Stellung</button></div>`;
  h += `<h2>So geht es</h2><div class="card"><ol class="ln-liste">${art.schritte.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div><div class="card tip"><b>Merke</b><span>${esc(art.merke)}</span></div>`;
  h += `<p class="ln-quelle">${u.netz === false ? 'Ohne Netz verteidigt der König einfacher.' : 'Der König verteidigt sich mit der Endspieltafel von Lichess.'}</p>`;
  return h;
}

if (typeof document !== 'undefined') {
  steuern(() => {
    const u = U;
    if (!u || u.wartet || u.status !== 'laeuft' || !sichtbar()) return null;
    const figuren = fenKarte(u.chess.fen());
    return {
      figuren, dran: true, farbe: 'w', wahl: u.wahl, neu,
      waehle: sq => { u.wahl = sq; if (sq) u.tipp = null; },
      ziele: von => u.chess.moves({ verbose: true }).filter(m => m.from === von).map(m => m.to),
      ziehen: ziehe,
      vorLoeschen: () => {},
    };
  });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-lm]');
    if (!t || !U) return;
    const a = t.dataset.lm;
    if (a === 'feld') { if (e.detail === 0) tippeFeld(t.dataset.sq); return; }   // Maus und Finger laufen über brett-zug.js
    if (a === 'tipp') hilf();
    else if (a === 'zurueck') zurueck();
    else if (a === 'neu') { beginne(U.art); neu(); }
  });
}
