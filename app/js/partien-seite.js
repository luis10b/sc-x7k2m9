// Reiter «Analyse»: die Liste der letzten Partien. Antippen öffnet die Partie-Analyse (js/spiel.js).
// Geholt wird alles (Bullet bis Fernschach); gerechnet wird erst beim Öffnen. Das Training zählt weiter nur sein Zeitformat.
import { Chess } from '../vendor/chess.js';
import { kurzPgn } from './analyze.js';
import { fetchChessCom, neustePartieId } from './sources.js';
import { FILTER, zusammen, kennzahlen, tagName, unbekannte } from './partien-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const JE_KONTO = 80, GESAMT = 150, SEITE = 30, FRISCH = 5 * 60 * 1000;
const VORAUS = 10;   // so viele der neusten Partien werden im Voraus gerechnet
const FORMAT = Object.fromEntries(FILTER);

let ab = null;   // { ablage, neu, profil, analysiert, rechne, frei }
const E = { filter: 'alle', konto: 'alle', menge: SEITE, laedt: false, fehler: null, versuch: 0, liste: [] };

export function startPartien(haken) { ab = haken; }
export const findePartie = id => E.liste.find(g => g.id === id) || (ab.ablage.get('letzte', null)?.games || []).find(g => g.id === id);

/** Alle paar Minuten (js/main.js): neue Partien holen und die neusten im Voraus rechnen, damit beim Antippen nichts wartet. */
export async function aktualisiere() {
  const p = ab.profil();
  if (!p || E.laedt) return;
  const cache = ab.ablage.get('letzte', null);
  if (!cache || cache.wer !== JSON.stringify([STAND, kontenVon(p)]) || Date.now() - cache.am > FRISCH) await hole();
  vorrechnen();
}
function vorrechnen() {
  const p = ab.profil(), cache = ab.ablage.get('letzte', null);
  if (!p || !cache || !ab.frei()) return;
  const dran = zusammen(cache.games, ab.analysiert(), {}, p).filter(g => g.pgn).slice(0, VORAUS);
  // Eben erst gespielte kommen vor das übrige Vorrechnen (von alt nach neu eingereiht, die neuste steht dann vorne)
  for (const g of dran.filter(g => frisch.has(g.id)).reverse()) ab.rechne(g, true);
  for (const g of dran) ab.rechne(g);
}

const gemeldet = new Set(), frisch = new Set();
/** Kurz nachsehen, ob eine Partie dazugekommen ist, und nur dann alles neu holen. true, wenn ja. */
export async function blickeNach() {
  const p = ab.profil(), cache = ab.ablage.get('letzte', null);
  if (!p || E.laedt || !cache || cache.wer !== JSON.stringify([STAND, kontenVon(p)])) return false;
  const neuste = [];
  for (const u of p.chesscom) {
    try { neuste.push(await neustePartieId(u)); } catch (e) { /* ohne Netz: beim nächsten Mal */ }
  }
  const neu = unbekannte(cache.games, neuste, gemeldet);
  if (!neu.length || E.laedt) return false;
  for (const id of neu) { gemeldet.add(id); frisch.add(id); }
  await hole();
  return true;
}

const STAND = 2;   // Form der gemerkten Liste; ältere wird neu geholt
const kontenVon = p => p.chesscom.map(u => ['chess.com', u]);

async function hole() {
  const p = ab.profil(), wer = JSON.stringify([STAND, kontenVon(p)]);
  E.laedt = true; E.versuch = Date.now(); E.fehler = null;
  const alle = [], fehler = [];
  for (const [quelle, u] of kontenVon(p)) {
    try {
      const r = await fetchChessCom(u, { limit: JE_KONTO, timeClass: '' });
      alle.push(...r.games);
    } catch (e) { fehler.push(e.message); }
  }
  const games = [];
  for (const g of alle.sort((a, b) => b.ts - a.ts).slice(0, GESAMT)) {
    try {
      const c = new Chess(); c.loadPgn(g.pgn);
      const hist = c.history({ verbose: true });
      if (!hist.length) continue;
      games.push({
        id: g.id, account: g.account, ts: g.ts, date: g.date, farbe: g.me, result: g.result, url: g.url, pgn: kurzPgn(c, hist),
        timeClass: g.timeClass, gegner: c.header()[g.me === 'w' ? 'Black' : 'White'] || '', gegnerElo: g.oppRating || null,
        opening: g.opening, zuege: Math.ceil(hist.length / 2),
        eloW: Number(c.header().WhiteElo) || null, eloB: Number(c.header().BlackElo) || null,
      });
    } catch (e) { /* unlesbare Partie auslassen */ }
  }
  E.laedt = false; E.fehler = fehler[0] || null;
  // Fehlt ein Account, bleibt der alte Stand stehen, statt Partien verschwinden zu lassen
  if (!fehler.length) ab.ablage.set('letzte', { am: Date.now(), wer, games });
  else if (games.length) ab.ablage.set('letzte', { am: 0, wer, games });
  vorrechnen();
  ab.neu();
}

function zeile(g) {
  const farbe = g.farbe === 'w' ? 'Weiss' : 'Schwarz';
  const punkte = g.result === 'Sieg' ? '1' : g.result === 'Niederlage' ? '0' : '½';
  const body = `<span class="pt-ergebnis" role="img" aria-label="${esc(g.result)}">${punkte}</span>
    <div class="m"><b>${esc(g.gegner || 'Gegner')}${g.gegnerElo ? ` <span class="pt-elo">${esc(g.gegnerElo)}</span>` : ''}</b>
      <span class="mute small">${esc(FORMAT[g.format] || g.format)} · ${farbe} · ${esc(g.zuege)} Züge</span>
      ${g.opening ? `<span class="mute small pt-eroeffnung">${esc(g.opening)}</span>` : ''}</div>
    <div class="r">${g.acc != null ? `<b>${Math.round(g.acc)} %</b>${g.wertung ? `≈ ${g.wertung}` : g.fehler != null ? `${g.fehler} Fehler` : 'Genauigkeit'}` : '<span class="pt-neu">Analysieren</span>'}</div>
    <span class="mute">›</span>`;
  return g.pgn ? `<button type="button" class="game ${esc(g.result)}" data-rv="${esc(g.id)}">${body}</button>`
    : `<a class="game ${esc(g.result)}" href="${esc(g.url)}" target="_blank" rel="noopener">${body}</a>`;
}

/** Inhalt des Reiters unter dem Umschalter. */
export function partienHtml() {
  const p = ab.profil(), cache = ab.ablage.get('letzte', null), wer = JSON.stringify([STAND, kontenVon(p)]);
  const passt = cache && cache.wer === wer;
  if (!E.laedt && (!passt || Date.now() - cache.am > FRISCH) && Date.now() - E.versuch > 30000) hole();
  E.liste = zusammen(passt ? cache.games : [], ab.analysiert(), ab.ablage.get('review', {}), p);
  const konten = [...new Set(E.liste.map(g => g.account))];
  if (!konten.includes(E.konto)) E.konto = 'alle';
  const vomKonto = E.liste.filter(g => E.konto === 'alle' || g.account === E.konto);
  const gewaehlt = vomKonto.filter(g => E.filter === 'alle' || g.format === E.filter);
  const chip = (art, wert, name, an) => `<button type="button" class="chip${an ? ' on' : ''}" data-pt="${art}" data-v="${esc(wert)}" aria-pressed="${an}">${esc(name)}</button>`;
  // Nur Formate anbieten, in denen es Partien gibt
  const formate = FILTER.filter(([k]) => k === 'alle' || k === E.filter || vomKonto.some(g => g.format === k));

  let h = `<div class="pt-filter">${formate.map(([k, n]) => chip('filter', k, n, E.filter === k)).join('')}</div>`;
  if (konten.length > 1) h += `<div class="pt-filter">${['alle', ...konten].map(k => chip('konto', k, k === 'alle' ? 'Alle Accounts' : k, E.konto === k)).join('')}</div>`;
  if (E.fehler) h += `<div class="err-msg">${esc(E.fehler)}</div>`;
  if (!gewaehlt.length) return h + `<div class="card mute">${E.laedt ? 'Lade Partien …' : 'Keine Partien gefunden.'}</div>`;

  const k = kennzahlen(gewaehlt);
  h += `<div class="card pt-zahlen">
    <div><b>${k.n}</b><span class="mute small">Partien</span></div>
    <div><b><i class="pt-s">${k.siege}</i> · <i class="pt-r">${k.remis}</i> · <i class="pt-n">${k.niederlagen}</i></b><span class="mute small">Siege · Remis · Niederlagen</span></div>
    <div><b>${k.acc != null ? k.acc + ' %' : '–'}</b><span class="mute small">${k.gerechnet ? `Genauigkeit aus ${k.gerechnet}` : 'Genauigkeit'}</span></div></div>`;
  let tag = null;
  for (const g of gewaehlt.slice(0, E.menge)) {
    const t = tagName(g.ts);
    if (t !== tag) { h += `${tag ? '</div>' : ''}<h2>${t}</h2><div class="pt-tag">`; tag = t; }
    h += zeile(g);
  }
  h += '</div>';
  if (gewaehlt.length > E.menge) h += '<button type="button" class="bigbtn ghost" data-pt="mehr">Mehr anzeigen</button>';
  return h + `<p class="fr-fuss"><button type="button" class="fr-link" data-pt="neu">${E.laedt ? 'Lade Partien …' : 'Neu laden'}</button></p>`;
}

/** Klick im Reiter. true, wenn neu gezeichnet werden soll. */
export function partienKlick(t) {
  const a = t.dataset.pt;
  if (a === 'filter') { E.filter = t.dataset.v; E.menge = SEITE; }
  else if (a === 'konto') { E.konto = t.dataset.v; E.menge = SEITE; }
  else if (a === 'mehr') E.menge += SEITE;
  else if (a === 'neu') { if (!E.laedt) hole(); }
  else return false;
  return true;
}
