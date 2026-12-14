// Drei Seiten unter «Spielen»: «Deine Fehler» (#uebefehler), «Puzzle-Sturm» (#sturm) und «Wertung raten» (#raten).
// Die Rechnung steht in fehler-core.js, sturm-core.js und raten-core.js.
import * as F from './fehler-core.js';
import * as S from './sturm-core.js';
import * as R from './raten-core.js';
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { winPercent } from './analyze.js';
import { brett, fenKarte } from './blind-brett.js';
import { steuern, tippeFeld, gleiten, schliessen } from './brett-zug.js';
import { neuerTrainer, gegnerZug, spielerZug, spielerDran, ziele } from './lernen-core.js';
import { sanDe } from './spiel-analyse.js';
import { isoVon } from './heute-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const seite = () => (location.hash || '').slice(1);
const kopf = (titel, unter) => `<p class="sp-zurueck"><a class="fr-zurueck" href="#spielen">‹ Spielen</a></p><h1>${titel}</h1><p class="sub">${unter}</p>`;
const zugObj = uci => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const heute = () => isoVon(new Date());

let h = null;   // {neu, ablage, partien(), rangliste(woche, punkte)}
export function startModi(haken) { h = haken; }
/** Heute etwas gemacht: hält die Flamme am Leben. */
function geuebt() {
  const tage = h.ablage.get('modi.tage', []);
  if (!tage.includes(heute())) h.ablage.set('modi.tage', [...tage, heute()].slice(-400));
}

// ============================================================ Deine Fehler
const FP = { liste: [], a: null, chess: null, wahl: null, stand: 'dran', erster: true, text: '', markiert: {}, engine: null };

function fpAufgaben() { return F.aufgaben(h.partien(), h.ablage.get('spiele', [])); }
function fpNehmen() {
  FP.liste = fpAufgaben();
  const offen = F.faellig(FP.liste, h.ablage.get('fehler.stand', {}), heute()).filter(a => !FP.a || a.id !== FP.a.id);
  FP.a = offen[0] || null;
  FP.chess = FP.a ? new Chess(FP.a.fen) : null;
  Object.assign(FP, { wahl: null, stand: 'dran', erster: true, text: '', markiert: {} });
}
function fpMerke(richtig) {
  if (!FP.erster) return;
  FP.erster = false;
  geuebt();
  h.ablage.set('fehler.stand', F.merke(h.ablage.get('fehler.stand', {}), FP.a.id, richtig, heute()));
  const alt = h.ablage.get('tag.fehler', {}), ids = alt.datum === heute() ? alt.ids : [];   // zählt für die Tagesaufgabe
  if (!ids.includes(FP.a.id)) h.ablage.set('tag.fehler', { datum: heute(), ids: [...ids, FP.a.id] });
}
async function fpZug(von, nach, umw) {
  if (FP.stand !== 'dran') return;
  const a = FP.a, fen = FP.chess.fen();
  let m;
  try { m = FP.chess.move({ from: von, to: nach, promotion: umw || 'q' }); } catch (e) { return; }
  FP.wahl = null; FP.markiert = { [von]: 'letzt', [nach]: 'letzt' };
  let gut = F.istLoesung(a, m.san) || FP.chess.isCheckmate() ? 'bester' : null;
  if (!gut) {   // vielleicht ist der Zug fast so gut: kurz nachrechnen
    FP.stand = 'rechnet'; h.neu();
    try {
      const e = FP.engine || (FP.engine = new Engine()), vz = a.farbe === 'w' ? 1 : -1;
      const vor = await e.evaluate(fen, 12), nachher = await e.evaluate(FP.chess.fen(), 12);
      if (winPercent(vor.cp * vz) - winPercent(nachher.cp * vz) <= 5) gut = 'auch';
    } catch (x) { /* ohne Engine zählt nur die Lösung */ }
    if (FP.a !== a) return;
  }
  fpMerke(!!gut);
  if (gut) { FP.stand = 'richtig'; FP.text = gut === 'bester' ? 'Richtig! Das war der beste Zug.' : `Auch gut! Am stärksten ist ${sanDe(a.best)}.`; }
  else { FP.chess = new Chess(fen); FP.stand = 'dran'; FP.markiert = {}; FP.text = `${sanDe(m.san)} ist es nicht. Versuch es nochmal.`; }
  h.neu();
}
function fpLoesung() {
  fpMerke(false);
  const m = FP.chess.move(FP.a.best);
  Object.assign(FP, { stand: 'gezeigt', wahl: null, markiert: { [m.from]: 'letzt', [m.to]: 'letzt' }, text: `Der beste Zug war ${sanDe(m.san)}.` });
  h.neu();
  gleiten(m.from, m.to);
}
export function viewUebefehler() {
  if (!FP.a || !fpAufgaben().some(a => a.id === FP.a.id)) fpNehmen();
  let html = kopf('Deine Fehler', 'Stellungen, in denen du falsch gezogen hast. Diesmal richtig.');
  if (!FP.liste.length) return html + `<div class="card"><p>Noch keine Fehler gesammelt.</p><p class="mute small">Spiel eine Partie in der App oder verbinde Chess.com unter «Profil». Nach der Analyse findest du deine Fehler hier.</p><a class="go" href="#profil:konto">Zum Profil</a></div>`;
  const stand = h.ablage.get('fehler.stand', {}), offen = F.faellig(FP.liste, stand, heute()).length;
  html += `<div class="md-zahlen"><span><b>${offen}</b> offen heute</span><span><b>${Object.values(stand).filter(s => s.st >= 3).length}</b> sitzen</span></div>`;
  if (!FP.a) return html + '<div class="card tip"><b>Für heute geschafft!</b><span class="mute small"> Morgen kommen die nächsten dran.</span></div>';
  const a = FP.a;
  html += `<div class="card md-frage"><b>${a.farbe === 'w' ? 'Weiss' : 'Schwarz'} am Zug</b><span class="mute small">Du hast hier ${esc(sanDe(a.gespielt))} gespielt${a.info ? ` (${esc(a.info)})` : ''}. Finde den besseren Zug.</span></div>`;
  html += brett({ figuren: fenKarte(FP.chess.fen()), wahl: FP.wahl, umdrehen: a.farbe === 'b', klick: FP.stand === 'dran', markiert: FP.markiert, attr: 'fp', koord: true, zug: FP.stand === 'dran' });
  if (FP.stand === 'rechnet') html += '<p class="mute small md-mitte">Ich rechne kurz nach …</p>';
  else if (FP.text) html += `<div class="card md-antwort ${FP.stand === 'richtig' ? 'gut' : 'schlecht'}">${esc(FP.text)}</div>`;
  html += FP.stand === 'richtig' || FP.stand === 'gezeigt' ? '<button type="button" class="bigbtn" data-md="fp-weiter">Nächste Stellung</button>' : '<button type="button" class="bigbtn ghost" data-md="fp-loesung">Lösung zeigen</button>';
  return html;
}

// ============================================================ Puzzle-Sturm
const ST = { pool: null, ladet: false, lauf: null, ende: null, liste: null, listeFuer: '', uhr: null };

async function stPool() {
  if (ST.pool || ST.ladet) return;
  ST.ladet = true;
  try {
    const lies = f => fetch(new URL('../lernen/' + f, import.meta.url)).then(r => r.json());
    const [themen, duell] = await Promise.all([lies('puzzles.json'), lies('duell.json')]);
    ST.pool = [...Object.values(themen).flatMap(t => t.puzzles), ...duell];
  } catch (e) { ST.pool = []; }
  ST.ladet = false; h.neu();
}
function stRangliste(punkte = null) {
  const w = S.woche();
  ST.listeFuer = w;
  h.rangliste(w, punkte).then(l => { ST.liste = l; if (seite() === 'sturm') h.neu(); }).catch(() => { ST.liste = null; });
}
function stAufgabe() {
  const L = ST.lauf, p = L.puzzles[L.nr];
  if (!p) return stEnde();
  const c = new Chess(p[1]);
  L.t = neuerTrainer({ fen: p[1], zuege: p[2].split(' '), spieler: c.turn() === 'w' ? 'b' : 'w' });
  L.wahl = null; L.marke = null;
  h.neu();
  setTimeout(() => { if (ST.lauf === L && L.t.chess.turn() !== L.t.spieler) { const m = gegnerZug(L.t); h.neu(); if (m) gleiten(m.from, m.to); } }, 250);
}
function stStart() {
  ST.ende = null;
  ST.lauf = { puzzles: S.auswahl(S.reihenfolge(ST.pool)), nr: 0, punkte: 0, fehler: 0, bis: Date.now() + S.DAUER_MS, t: null, wahl: null, marke: null };
  clearInterval(ST.uhr);
  ST.uhr = setInterval(() => {
    if (!ST.lauf) return clearInterval(ST.uhr);
    const rest = ST.lauf.bis - Date.now();
    if (rest <= 0) return stEnde();
    const e = document.getElementById('st-uhr');
    if (e) e.textContent = stZeit(rest);
  }, 200);
  stAufgabe();
}
const stZeit = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function stEnde() {
  const L = ST.lauf;
  if (!L) return;
  clearInterval(ST.uhr); schliessen();
  ST.lauf = null;
  const rek = h.ablage.get('sturm', { best: 0, n: 0 });
  ST.ende = { punkte: L.punkte, neu: L.punkte > rek.best };
  h.ablage.set('sturm', { best: Math.max(rek.best, L.punkte), n: rek.n + 1 });
  if (L.punkte) geuebt();
  stRangliste(L.punkte);
  h.neu();
}
function stWeiter(L, ms) { setTimeout(() => { if (ST.lauf !== L) return; L.nr++; if (L.fehler >= S.MAX_FEHLER) stEnde(); else stAufgabe(); }, ms); }
function stZug(von, nach, umw, gezogen) {
  const L = ST.lauf;
  if (!L || L.marke) return;
  const art = spielerZug(L.t, von, nach, umw);
  if (art === 'illegal') return;
  L.wahl = null;
  if (art === 'falsch') { L.fehler++; L.marke = { von, nach, art: 'schlecht' }; h.neu(); return stWeiter(L, 800); }
  if (L.t.fertig) { L.punkte++; L.marke = { von, nach, art: 'gut' }; h.neu(); if (!gezogen) gleiten(von, nach); return stWeiter(L, 450); }
  h.neu(); if (!gezogen) gleiten(von, nach);
  setTimeout(() => { if (ST.lauf === L) { const m = gegnerZug(L.t); h.neu(); if (m) gleiten(m.from, m.to); } }, 300);
}
function stListeHtml() {
  if (!ST.liste) return '<div class="card mute small">Mit einem Konto siehst du hier, wer unter deinen Freunden diese Woche vorne liegt. <a href="#konto">Anmelden</a></div>';
  if (!ST.liste.length) return '<div class="card mute small">Diese Woche hat noch niemand gespielt.</div>';
  return `<div class="card md-rang">${ST.liste.map((z, i) => `<div class="md-zeile${z.ich ? ' ich' : ''}"><span>${i + 1}</span><b>${esc(z.name)}</b><em>${z.punkte}</em></div>`).join('')}</div>`;
}
export function viewSturm() {
  const L = ST.lauf;
  if (L) {
    if (!L.t) return '';
    const markiert = {}, t = L.t;
    if (L.marke) { markiert[L.marke.von] = L.marke.art; markiert[L.marke.nach] = L.marke.art; }
    else if (t.letzter) { markiert[t.letzter.von] = 'letzt'; markiert[t.letzter.nach] = 'letzt'; }
    return `<div class="st-leiste"><b id="st-uhr">${stZeit(Math.max(0, L.bis - Date.now()))}</b><span class="st-punkte">${L.punkte}</span><span class="st-fehler">${Array.from({ length: S.MAX_FEHLER }, (_, i) => `<i class="${i < L.fehler ? 'voll' : ''}">✕</i>`).join('')}</span></div>
      <p class="md-mitte"><b>${t.spieler === 'w' ? 'Weiss' : 'Schwarz'} am Zug</b></p>
      ${brett({ figuren: fenKarte(t.chess.fen()), wahl: L.wahl, umdrehen: t.spieler === 'b', klick: !L.marke, markiert, attr: 'st', koord: true, zug: !L.marke })}
      <button type="button" class="bigbtn ghost" data-md="st-stopp">Abbrechen</button>`;
  }
  if (!ST.pool) stPool();
  if (ST.listeFuer !== S.woche()) stRangliste();
  const rek = h.ablage.get('sturm', { best: 0, n: 0 });
  let html = kopf('Puzzle-Sturm', `3 Minuten, so viele Puzzles wie möglich. Beim ${S.MAX_FEHLER}. Fehler ist Schluss.`);
  if (ST.ende) html += `<div class="card md-ergebnis"><b>${ST.ende.punkte}</b><span>${ST.ende.neu ? 'Neuer Rekord!' : 'Puzzles gelöst'}</span></div>`;
  html += `<div class="md-zahlen"><span><b>${rek.best}</b> dein Rekord</span><span><b>${rek.n}</b> Runden</span></div>
    <button type="button" class="bigbtn" data-md="st-start"${ST.pool && ST.pool.length ? '' : ' disabled'}>${ST.pool ? (ST.ende ? 'Nochmal' : 'Los!') : 'Lädt …'}</button>
    <h2>Diese Woche unter Freunden</h2>${stListeHtml()}`;
  return html;
}

// ============================================================ Wertung raten
const RA = { vorrat: [], partie: null, ply: 0, tipp: 1400, ergebnis: null, ladet: false, fehler: '' };

/** Die ersten n Zeilen einer Antwort, die Zeile für Zeile kommt; dann wird abgebrochen (ein Turnier hat tausende Partien). */
async function ersteZeilen(url, n) {
  const halt = new AbortController();
  const antwort = await fetch(url, { headers: { Accept: 'application/x-ndjson' }, signal: halt.signal });
  if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
  const leser = antwort.body.getReader(), text = new TextDecoder();
  let rest = '';
  const out = [];
  while (out.length < n) {
    const { done, value } = await leser.read();
    if (done) break;
    const teile = (rest + text.decode(value, { stream: true })).split('\n');
    rest = teile.pop();
    out.push(...teile.filter(Boolean));
  }
  halt.abort();
  return out.slice(0, n);
}
async function raHolen() {
  if (RA.ladet) return;
  RA.ladet = true; RA.fehler = ''; h.neu();
  try {
    if (!RA.vorrat.length) {
      const t = await (await fetch('https://lichess.org/api/tournament')).json();
      const turniere = (t.finished || []).filter(x => x.variant?.key === 'standard' && x.nbPlayers > 20);
      for (let versuch = 0; versuch < 3 && !RA.vorrat.length && turniere.length; versuch++) {
        const [x] = turniere.splice(Math.floor(Math.random() * turniere.length), 1);
        const zeilen = await ersteZeilen(`https://lichess.org/api/tournament/${x.id}/games?moves=true&pgnInJson=false&clocks=false&evals=false`, 60);
        RA.vorrat = zeilen.map(z => R.pruefe(JSON.parse(z))).filter(Boolean).sort(() => Math.random() - 0.5);
      }
    }
    RA.partie = RA.vorrat.pop() || null;
    if (!RA.partie) throw new Error('leer');
    RA.ply = 0; RA.ergebnis = null;
  } catch (e) { RA.fehler = 'Lichess ist gerade nicht erreichbar. Versuch es später nochmal.'; }
  RA.ladet = false; h.neu();
}
function raSchaetzen() {
  const p = R.punkte(RA.tipp, RA.partie.elo), s = h.ablage.get('raten', { n: 0, summe: 0 });
  h.ablage.set('raten', { n: s.n + 1, summe: s.summe + p });
  geuebt();
  RA.ergebnis = p; h.neu();
}
export function viewRaten() {
  const s = h.ablage.get('raten', { n: 0, summe: 0 });
  let html = kopf('Wertung raten', 'Schau dir eine echte Partie an: Wie stark sind die beiden?');
  if (s.n) html += `<div class="md-zahlen"><span><b>${Math.round(s.summe / s.n)}</b> Punkte im Schnitt</span><span><b>${s.n}</b> geschätzt</span></div>`;
  if (RA.fehler) html += `<div class="card warn">${esc(RA.fehler)}</div>`;
  const p = RA.partie;
  if (!p || RA.ladet) return html + `<button type="button" class="bigbtn" data-md="ra-neu"${RA.ladet ? ' disabled' : ''}>${RA.ladet ? 'Partie wird geholt …' : 'Partie holen'}</button>`;
  const z = p.zuege[RA.ply - 1];
  html += brett({ figuren: fenKarte(z ? z.fen : new Chess().fen()), klick: false, markiert: z ? { [z.von]: 'letzt', [z.nach]: 'letzt' } : {}, attr: 'ra', koord: true });
  html += `<div class="ra-zug">${z ? `${Math.ceil(RA.ply / 2)}${RA.ply % 2 ? '.' : ' …'} ${esc(sanDe(z.san))}` : 'Anfang'} <span class="mute">· ${RA.ply}/${p.zuege.length}</span></div>
    <div class="ra-knoepfe"><button type="button" data-md="ra-schritt" data-d="-999" aria-label="Anfang">«</button><button type="button" data-md="ra-schritt" data-d="-1" aria-label="Zurück">‹</button><button type="button" data-md="ra-schritt" data-d="1" aria-label="Weiter">›</button><button type="button" data-md="ra-schritt" data-d="999" aria-label="Ende">»</button></div>`;
  if (RA.ergebnis == null) html += `<div class="card ra-tipp"><b id="ra-wert">${RA.tipp}</b><input id="f-raten" type="range" min="${R.VON}" max="${R.BIS}" step="${R.SCHRITT}" value="${RA.tipp}" aria-label="Deine Schätzung"><span class="mute small">Lichess-Wertung</span></div>
      <button type="button" class="bigbtn" data-md="ra-schaetzen">Schätzen</button>`;
  else html += `<div class="card md-ergebnis"><b>${p.elo}</b><span>Du hast ${RA.tipp} geschätzt: ${R.urteil(RA.ergebnis)} (${RA.ergebnis} Punkte)</span></div>
      <button type="button" class="bigbtn" data-md="ra-neu">Nächste Partie</button>`;
  return html;
}

// ============================================================ Bedienung
if (typeof document !== 'undefined') {
  steuern(() => {
    if (seite() === 'uebefehler' && FP.a && FP.stand === 'dran') {
      const figuren = fenKarte(FP.chess.fen());
      return { figuren, dran: true, farbe: FP.a.farbe, wahl: FP.wahl, neu: h.neu, waehle: q => { FP.wahl = q; }, ziele: von => ziele(FP.chess, von), ziehen: fpZug, vorLoeschen: () => {} };
    }
    const L = ST.lauf;
    if (seite() === 'sturm' && L && L.t && !L.marke) {
      const figuren = fenKarte(L.t.chess.fen()), dran = spielerDran(L.t);
      return { figuren, dran, farbe: L.t.spieler, wahl: L.wahl, neu: h.neu, waehle: q => { L.wahl = q; }, ziele: von => (dran ? ziele(L.t.chess, von) : []), ziehen: stZug, vorLoeschen: () => {} };
    }
    return null;
  });
  document.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('[data-fp],[data-st],[data-md]');
    if (!x) return;
    if (x.dataset.fp === 'feld' || x.dataset.st === 'feld') { if (e.detail === 0) tippeFeld(x.dataset.sq); return; }
    const a = x.dataset.md;
    if (a === 'fp-weiter') { fpNehmen(); h.neu(); }
    else if (a === 'fp-loesung') fpLoesung();
    else if (a === 'st-start') { if (ST.pool && ST.pool.length) stStart(); }
    else if (a === 'st-stopp') { clearInterval(ST.uhr); ST.lauf = null; h.neu(); }
    else if (a === 'ra-neu') raHolen();
    else if (a === 'ra-schritt') { RA.ply = Math.max(0, Math.min(RA.partie.zuege.length, RA.ply + Number(x.dataset.d))); h.neu(); }
    else if (a === 'ra-schaetzen') raSchaetzen();
  });
  document.addEventListener('input', e => {
    if (!e.target || e.target.id !== 'f-raten') return;
    RA.tipp = Number(e.target.value);
    const w = document.getElementById('ra-wert');
    if (w) w.textContent = RA.tipp;
  });
}
