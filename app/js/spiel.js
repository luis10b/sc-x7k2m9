// Reiter «Spielen»: gegen Bots, Doppelgänger (js/doppel*.js) oder zu zweit an einem Gerät, mit Uhr, App-Wertung und Analyse danach.
// Alles wird nach jedem Zug auf dem Gerät gespeichert. Regeln und Bots in js/spiel-core.js, Analyse in js/spiel-analyse.js.
import * as K from './spiel-core.js';
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';
import { schachFeld, vorZiele, mitPremoves } from './brett-logik.js';
import { analysiere, analyseHtml, analyseKlick, aktuell, fortschritt, sanDe, setzeRuhe } from './spiel-analyse.js';
import { zuegeAusPgn } from './blind-analyse-core.js';
import { accAus } from './review-core.js';
import { nachOben } from './seite.js';
import * as Dp from './doppel.js';
import { doppelHtml, doppelKlick, doppelTippt } from './doppel-seite.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX_PARTIEN = 100;
const TAKT = 200;

let ablage = null, neuZeichnen = () => {};
const A = {
  schirm: 'menue',               // 'menue' | 'partie' | 'analyse' | 'doppel'
  wahl: { gegner: 'leo', farbe: 'w', zeit: '10+0' },
  partie: null,                  // laufende oder eben beendete Partie
  feld: null, vor: [], umdrehen: false, denkt: false, analyseId: null, ply: 0,
  fremd: null,                   // gerade geöffnete Partie von Chess.com oder Lichess
};
let botEngine = null, takt = null, letzterTakt = 0;
const uhrStoppen = () => { clearInterval(takt); takt = null; };

const name = () => (ablage.profile() || {}).name || 'Du';
const partien = () => ablage.get('spiele', []);
const wertung = () => ablage.get('wertung', null) || { r: K.startWertung(ablage.ratings()), n: 0, hist: [] };
const sichern = () => ablage.set('spiel.laufend', A.partie && !A.partie.ende ? { partie: A.partie, umdrehen: A.umdrehen } : null);
const sichtbar = () => location.hash === '#spielen' && document.visibilityState === 'visible';
const gegnerName = p => (p.gegner.art === 'bot' ? K.bot(p.gegner.id).name : p.gegner.art === 'freund' || p.gegner.art === 'doppel' ? p.gegner.name : 'Gegenüber');
const namen = p => (p.namen ? p.namen : p.gegner.art !== 'zweit' ? { [p.farbe]: name(), [p.farbe === 'w' ? 'b' : 'w']: gegnerName(p) } : { w: 'Weiss', b: 'Schwarz' });

export function startSpiel(rerender, store) {
  neuZeichnen = rerender; ablage = store;
  setzeRuhe(() => document.visibilityState !== 'visible' || spielLaeuft());
  A.wahl = { ...A.wahl, ...store.get('spiel.wahl', {}) };
  const l = store.get('spiel.laufend', null);
  if (l && l.partie && !l.partie.ende) { A.partie = l.partie; A.umdrehen = !!l.umdrehen; A.schirm = 'partie'; }
  // Wer die Analyse über die Leiste verlässt, sieht unter «Spielen» wieder das Menü
  addEventListener('hashchange', () => { if (location.hash !== '#spielen' && fremdOffen()) { A.fremd = null; A.schirm = 'menue'; } });
}
/** Die Partie, die gerade analysiert wird: eine eigene App-Partie oder eine geholte. */
const akte = () => (A.fremd && A.fremd.id === A.analyseId ? A.fremd : partien().find(r => r.id === A.analyseId));
let beiFremd = () => {};
export const fremdHaken = fn => { beiFremd = fn; };
const stufe = () => (ablage.profile() || {}).depth || 12;

/** Partie von Chess.com oder Lichess analysieren (aus «Verlauf» oder «Fehler»). g: gespeicherte Partie mit PGN. */
export function zeigeFremd(g, ply = 0) {
  const farbe = g.color === 'Weiss' ? 'w' : 'b';
  const c = new Chess(); c.loadPgn(g.pgn);
  const kopf = c.header();
  A.fremd = { id: g.id, pgn: g.pgn, farbe, gegner: { art: 'fremd' }, namen: { w: kopf.White || 'Weiss', b: kopf.Black || 'Schwarz' }, elo: { w: g.eloW || null, b: g.eloB || null }, format: g.format || g.time_class || null, analyse: ablage.get('review', {})[g.id] || null };
  Object.assign(A, { schirm: 'analyse', analyseId: g.id, ply });
  if (!aktuell(A.fremd.analyse)) starteAnalyse(A.fremd);
  if (location.hash === '#spielen') neuZeichnen(); else location.hash = '#spielen';
  nachOben();
}
/** Läuft gerade eine Partie oder Analyse? Dann zeigt die Seite keinen Kopf mit Umschalter. */
export const imSpiel = () => (A.schirm === 'partie' && !!A.partie) || (A.schirm === 'analyse' && !!akte());
/** Ist gerade die Analyse einer geholten Partie offen? Dann gehört die Seite zum Reiter «Analyse». */
export const fremdOffen = () => A.schirm === 'analyse' && !!A.fremd && A.fremd.id === A.analyseId;
export const laufendePartie = () => (A.partie && !A.partie.ende ? gegnerName(A.partie) : null);
export const appWertung = () => wertung();

// ------------------------------------------------------------ Online-Partien (js/online.js) liegen im selben Verlauf
export const hatPartie = id => partien().some(r => r.id === id);
export function speicherePartie(rec) {
  if (hatPartie(rec.id)) return;
  ablage.set('spiele', [rec, ...partien()].sort((a, b) => b.am.localeCompare(a.am)).slice(0, MAX_PARTIEN));
  starteAnalyse(rec);
}
export function zeigeAnalyse(id) {
  const r = partien().find(x => x.id === id);
  if (!r) return;
  Object.assign(A, { schirm: 'analyse', analyseId: id, ply: 0 });
  if (!aktuell(r.analyse)) starteAnalyse(r);
  if (location.hash === '#spielen') neuZeichnen(); else location.hash = '#spielen';
  nachOben();
}
/** Läuft gerade sichtbar eine Partie gegen Bot oder zu zweit? */
export const spielLaeuft = () => location.hash === '#spielen' && A.schirm === 'partie' && !!A.partie && !A.partie.ende;

// ------------------------------------------------------------ Ablauf
function starte(wen = A.partie && A.partie.gegner.art === 'doppel' && A.partie.ende ? 'doppel:' + A.partie.gegner.id : A.wahl.gegner) {
  const w = A.wahl, farbe = w.farbe === 'z' ? (Math.random() < 0.5 ? 'w' : 'b') : w.farbe;
  let gegner = wen === 'zweit' ? { art: 'zweit' } : { art: 'bot', id: wen };
  if (String(wen).startsWith('doppel:')) {
    const d = Dp.finde(ablage, wen.slice(7));
    if (!d) return;
    gegner = { art: 'doppel', id: d.id, name: d.name, elo: d.elo };
  }
  A.partie = K.neuePartie({ gegner, farbe: gegner.art === 'zweit' ? 'w' : farbe, zeit: w.zeit });
  Object.assign(A, { schirm: 'partie', feld: null, vor: [], umdrehen: gegner.art !== 'zweit' && farbe === 'b', denkt: false });
  sichern(); neuZeichnen(); nachOben(); uhrStarten(); botDran();
}

function uhrStarten() {
  uhrStoppen(); letzterTakt = Date.now();
  if (!A.partie || !A.partie.uhr) return;
  takt = setInterval(() => {
    const jetzt = Date.now(), ms = jetzt - letzterTakt, p = A.partie;
    letzterTakt = jetzt;
    if (!p || p.ende) { uhrStoppen(); return; }
    if (!sichtbar()) return;   // die Uhr läuft nur, solange die Partie zu sehen ist
    if (K.uhrTick(p, ms)) { beende(); return; }
    document.querySelectorAll('[data-uhr]').forEach(e => { e.textContent = K.uhrText(p.uhr[e.dataset.uhr]); });
    if (Math.floor(jetzt / 2000) !== Math.floor((jetzt - ms) / 2000)) sichern();
  }, TAKT);
}

/** Ist ein Mensch am Zug? */
const menschDran = p => !p.ende && (p.gegner.art === 'zweit' || K.brettAus(p).turn() === p.farbe);

async function botDran() {
  const p = A.partie;
  if (!p || p.ende || p.gegner.art === 'zweit' || A.denkt || menschDran(p) || !sichtbar()) return;
  const b = K.bot(p.gegner.id), stand = p.zuege.length, beginn = Date.now();
  A.denkt = true; neuZeichnen();
  const c = K.brettAus(p), alle = c.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
  let uci = alle[Math.floor(Math.random() * alle.length)];   // falls die Engine ausfällt, geht die Partie trotzdem weiter
  try {
    if (!botEngine) botEngine = new Engine();
    const d = p.gegner.art === 'doppel' ? Dp.finde(ablage, p.gegner.id) : null;
    if (d) uci = await Dp.zugVon(d, botEngine, c) || uci;
    else {   // auch wenn der Doppelgänger gelöscht wurde, geht die Partie weiter
      const x = b || K.bot('leo');
      const suche = await botEngine.kandidaten(c.fen(), x.uci ? { tiefe: x.tiefe, elo: x.elo } : { tiefe: x.tiefe, anzahl: 6 });
      uci = K.waehleBotZug(suche, x, alle);
    }
  } catch (e) { botEngine = null; }
  const knapp = p.uhr && p.uhr[p.farbe === 'w' ? 'b' : 'w'] < 30000;
  const warten = Math.max(0, (knapp ? 150 : 500 + Math.random() * 700) - (Date.now() - beginn));
  setTimeout(() => {
    A.denkt = false;
    if (A.partie !== p || p.ende || p.zuege.length !== stand) { neuZeichnen(); return; }
    const m = K.ziehe(p, uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    nachZug(m);
    if (m && !p.ende && A.vor.length) setTimeout(() => premove(p), 200);
  }, warten);
}

function nachZug(m, gezogen) {
  if (!m) return;
  A.feld = null;
  const zeige = () => { if (!gezogen) gleiten(m.from, m.to); };   // eine gezogene Figur ist schon dort
  if (A.partie.ende) { beende(); zeige(); return; }
  sichern(); neuZeichnen(); zeige(); botDran();
}
function eigenerZug(von, nach, umw, gezogen) {
  const p = A.partie;
  if (!p || !menschDran(p)) return false;
  const m = K.ziehe(p, von, nach, umw);
  nachZug(m, gezogen);
  return !!m;
}
function premove(p) {
  if (A.partie !== p || !A.vor.length || !menschDran(p)) return;
  const v = A.vor.shift();
  if (!eigenerZug(v.von, v.nach, v.umw)) { A.vor = []; neuZeichnen(); }
}

/** Partie ist zu Ende: Wertung anpassen, speichern und gleich analysieren. */
function beende() {
  const p = A.partie;
  uhrStoppen(); schliessen();
  A.vor = []; A.feld = null; A.denkt = false;
  const rec = {
    id: p.id, am: p.am, gegner: p.gegner, farbe: p.farbe, zeit: p.zeit, ende: p.ende, zuege: p.zuege.length,
    pgn: K.pgnVon(p, { weiss: namen(p).w, schwarz: namen(p).b }), wertungVor: null, wertungNach: null, analyse: null,
  };
  if (K.zaehlt(p) && K.eigeneZuege(p) > 0) {
    const w = wertung(), r = K.neueWertung(w.r, K.bot(p.gegner.id).elo, K.PUNKTE[K.ergebnisFuer(p)], w.n);
    Object.assign(rec, { wertungVor: w.r, wertungNach: r });
    ablage.set('wertung', { r, n: w.n + 1, hist: [...w.hist, [Date.now(), r]].slice(-200) });
  }
  if (p.zuege.length > 1) { ablage.set('spiele', [rec, ...partien()].slice(0, MAX_PARTIEN)); starteAnalyse(rec); }
  p.rec = rec;
  sichern(); neuZeichnen();
}
/** Eine geholte Partie im Voraus rechnen, damit sie beim Antippen sofort da ist. g: {id, pgn, farbe}. */
export function rechneVor(g, eilig = false) {
  if (!aktuell(ablage.get('review', {})[g.id])) starteAnalyse({ id: g.id, pgn: g.pgn, farbe: g.farbe, gegner: { art: 'fremd' } }, true, eilig);
}
function starteAnalyse(rec, hinten = false, eilig = false) {
  analysiere(rec, analyse => {
    if (rec.gegner.art === 'fremd') {   // die letzten 40 behalten, der Speicher im Browser ist begrenzt
      const rest = Object.entries(ablage.get('review', {})).filter(([id]) => id !== rec.id).slice(-39);
      ablage.set('review', Object.fromEntries([...rest, [rec.id, analyse]]));
      rec.analyse = analyse;
      beiFremd(rec.id, analyse.acc[rec.farbe]);
      return;
    }
    ablage.set('spiele', partien().map(r => (r.id === rec.id ? { ...r, analyse } : r)));
    if (A.partie && A.partie.id === rec.id && A.partie.rec) A.partie.rec.analyse = analyse;
  }, hinten ? null : () => { if (location.hash === '#spielen') neuZeichnen(); }, stufe(), { hinten, eilig });
}

// ------------------------------------------------------------ Ansichten
const ERGEBNIS = { sieg: 'Gewonnen', remis: 'Remis', niederlage: 'Verloren' };
const kurzDatum = iso => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
const ergebnisText = r => (r.gegner.art === 'zweit'
  ? (r.ende.resultat === '1/2-1/2' ? 'Remis' : `${r.ende.resultat === '1-0' ? 'Weiss' : 'Schwarz'} gewinnt`)
  : ERGEBNIS[K.ergebnisFuer(r)]);

function menue() {
  const w = wertung(), liste = partien(), mit = liste.filter(r => r.gegner.art === 'bot');
  const zahl = e => mit.filter(r => K.ergebnisFuer(r) === e).length;
  const seg = (name_, werte) => `<div class="umschalter">${werte.map(([v, n]) => `<button type="button" data-sp="wahl" data-k="${name_}" data-v="${v}" class="${A.wahl[name_] === v ? 'on' : ''}" aria-pressed="${A.wahl[name_] === v}">${n}</button>`).join('')}</div>`;
  const gegner = (id, figur, titel, unter) => `<button type="button" class="sp-gegner${A.wahl.gegner === id ? ' on' : ''}" data-sp="wahl" data-k="gegner" data-v="${id}" aria-pressed="${A.wahl.gegner === id}"><span class="sp-bild">${figur}</span><b>${esc(titel)}</b><small>${esc(unter)}</small></button>`;
  const modus = (ziel, figur, titel, unter) => `<${ziel ? `a href="${ziel}"` : 'button type="button" data-sp="doppel"'} class="sp-modus"><span class="sp-bild">${figurSvg(figur, 'w')}</span><b>${esc(titel)}</b><small>${esc(unter)}</small></${ziel ? 'a' : 'button'}>`;
  let h = '<h1>Spielen</h1><div class="spalten"><div>';
  if (A.partie && !A.partie.ende) h += `<button type="button" class="bigbtn" data-sp="weiter">Partie gegen ${esc(gegnerName(A.partie))} fortsetzen</button>`;
  h += `<div class="sp-modi">${modus('', 'n', 'Doppelgänger', 'Spielt wie dein Kollege')}${modus('#sturm', 'q', 'Puzzle-Sturm', '3 Minuten auf Zeit')}
    ${modus('#uebefehler', 'b', 'Deine Fehler', 'Aus eigenen Partien')}${modus('#raten', 'r', 'Wertung raten', 'Wie stark sind die?')}</div>`;
  h += `<h2>Gegen Bots und Freunde</h2><div class="sp-gegnerliste">${K.BOTS.map(b => gegner(b.id, figurSvg(b.figur, 'w'), b.name, `etwa ${b.elo}`)).join('')}
    ${gegner('zweit', figurSvg('k', 'w') + figurSvg('k', 'b'), 'Zu zweit', 'an einem Gerät')}
    <a class="sp-gegner" href="#freunde"><span class="sp-bild">${figurSvg('n', 'w') + figurSvg('n', 'b')}</span><b>Freund</b><small>online</small></a></div>`;
  if (A.wahl.gegner !== 'zweit') h += `<h2>Deine Farbe</h2>${seg('farbe', [['w', 'Weiss'], ['z', 'Zufall'], ['b', 'Schwarz']])}`;
  h += `<h2>Bedenkzeit</h2>${seg('zeit', K.ZEITEN.map(z => [z.id, z.name]))}
    <button type="button" class="bigbtn" data-sp="start">Partie starten</button></div><div>`;
  h += `<div class="h-titel"><h2>App-Wertung</h2><span>eigene Wertung gegen Bots</span></div>
    <section class="h-karte"><div class="h-rating"><div><b>${w.r}</b><span class="h-delta">${w.n ? `${w.n} gewertete ${w.n === 1 ? 'Partie' : 'Partien'}` : 'noch keine gewertete Partie'}</span></div></div>
    <div class="h-skala"><span>${zahl('sieg')} Siege</span><span>${zahl('remis')} Remis</span><span>${zahl('niederlage')} Niederlagen</span></div></section>`;
  if (liste.length) h += '<div class="h-titel"><h2>Zuletzt gespielt</h2></div>';
  h += liste.slice(0, 5).map(r => {
    const acc = r.analyse && accAus(r.analyse)[r.farbe];
    const diff = r.wertungNach != null ? r.wertungNach - r.wertungVor : null;
    return `<button type="button" class="ln-kachel" data-sp="analyse" data-id="${esc(r.id)}"><span class="m"><b>${esc(ergebnisText(r))} · ${esc(gegnerName(r))}</b><span class="mute small">${kurzDatum(r.am)} · ${Math.ceil(r.zuege / 2)} Züge${diff != null ? ` · Wertung ${diff >= 0 ? '+' : ''}${diff}` : ''}</span></span><span class="mute small">${r.gegner.art !== 'zweit' && acc != null ? acc + ' %' : ''}</span><span class="mute">›</span></button>`;
  }).join('');
  return h + '</div></div>';
}

/** Alles, was das Brett gerade zeigt (mit vorgemerkten Zügen). */
function lage(p) {
  const c = K.brettAus(p), figuren = mitPremoves(fenKarte(c.fen()), A.vor);
  return { c, figuren };
}
const ziele = (p, c, figuren, von) => (menschDran(p) ? c.moves({ square: von, verbose: true }).map(m => m.to) : vorZiele(figuren, von));

function partieAnsicht() {
  const p = A.partie, { c, figuren } = lage(p), markiert = {};
  const dazu = (sq, k) => { markiert[sq] = markiert[sq] ? markiert[sq] + ' ' + k : k; };
  const letzter = c.history({ verbose: true }).pop();
  if (letzter) { dazu(letzter.from, 'letzt'); dazu(letzter.to, 'letzt'); }
  const schach = !A.vor.length ? schachFeld(c.fen()) : null;
  if (schach) dazu(schach, 'schach');
  A.vor.forEach(v => { dazu(v.von, 'vor'); dazu(v.nach, 'vor'); });
  if (A.feld && !p.ende) ziele(p, c, figuren, A.feld).forEach(s => dazu(s, 'ziel'));
  if (zieht()) dazu(zieht(), 'zieht');
  const unten = A.umdrehen ? 'b' : 'w', oben = unten === 'w' ? 'b' : 'w', n = namen(p);
  const leiste = f => {
    const istBot = p.gegner.art !== 'zweit' && f !== p.farbe;
    const bild = istBot ? figurSvg(p.gegner.art === 'bot' ? K.bot(p.gegner.id).figur : 'n', f) : figurSvg('k', f);
    const dran = !p.ende && c.turn() === f;
    return `<div class="sp-spieler${dran ? ' dran' : ''}"><span class="sp-bild">${bild}</span><span class="m"><b>${esc(n[f])}</b><small>${istBot ? (A.denkt ? 'denkt …' : `etwa ${p.gegner.art === 'bot' ? K.bot(p.gegner.id).elo : p.gegner.elo}`) : f === 'w' ? 'Weiss' : 'Schwarz'}</small></span>${p.uhr ? `<span class="sp-uhr" data-uhr="${f}">${K.uhrText(p.uhr[f])}</span>` : ''}</div>`;
  };
  let h = leiste(oben);
  h += brett({ figuren, wahl: A.feld, umdrehen: A.umdrehen, klick: !p.ende, markiert, attr: 'sp', koord: true, zug: !p.ende });
  h += leiste(unten);
  h += `<div class="sp-seite"><div class="sp-zuege">${p.zuege.length ? p.zuege.map((s, i) => `${i % 2 ? '' : `<span class="mute">${i / 2 + 1}.</span>`}<span>${esc(sanDe(s))}</span>`).join('') : '<span class="mute">Weiss beginnt.</span>'}</div>`;
  if (p.ende) return h + endeKarte(p) + '</div>';
  h += `<div class="sp-knoepfe"><button type="button" class="bigbtn ghost" data-sp="drehen">Brett drehen</button>
    <button type="button" class="bigbtn ghost" data-sp="zurueck"${p.zuege.length > (p.farbe === 'w' || p.gegner.art === 'zweit' ? 0 : 1) ? '' : ' disabled'}>Zug zurück</button>
    <button type="button" class="bigbtn danger" data-sp="aufgeben">${p.zuege.length > 1 ? 'Aufgeben' : 'Abbrechen'}</button></div>`;
  if (p.zurueck && p.gegner.art === 'bot') h += '<p class="mute small sp-hinweis">Mit zurückgenommenem Zug zählt die Partie nicht für die Wertung.</p>';
  return h + '</div>';
}

function endeKarte(p) {
  const r = p.rec, diff = r && r.wertungNach != null ? r.wertungNach - r.wertungVor : null;
  const gespeichert = r && p.zuege.length > 1, s = gespeichert ? fortschritt(r.id) : null;
  const acc = gespeichert && r.analyse ? accAus(r.analyse) : null;
  return `<div class="card sp-ende"><b>${esc(ergebnisText({ ...p }))}</b><span class="mute">${esc(p.ende.grund)}</span>
    ${diff != null ? `<span class="sp-diff">App-Wertung ${r.wertungVor} → <b>${r.wertungNach}</b> (${diff >= 0 ? '+' : ''}${diff})</span>` : ''}
    ${acc ? `<span class="mute small">Genauigkeit: ${esc(namen(p).w)} ${acc.w ?? '–'} % · ${esc(namen(p).b)} ${acc.b ?? '–'} %</span>` : s ? `<div class="prog" style="margin:8px 0 0"><i style="width:${Math.round(100 * s.fort / s.von)}%"></i></div><span class="mute small">Die Partie wird analysiert …</span>` : ''}</div>
    ${gespeichert ? `<button type="button" class="bigbtn" data-sp="analyse" data-id="${esc(r.id)}">Analyse ansehen</button>` : ''}
    <div class="sp-knoepfe"><button type="button" class="bigbtn ghost" data-sp="nochmal">Nochmal</button><button type="button" class="bigbtn ghost" data-sp="menue">Neuer Gegner</button></div>`;
}

export function viewSpielen() {
  try {
    if (A.schirm === 'analyse') {
      const r = akte();
      if (r) return analyseHtml(r, A.ply, namen(r));
      A.schirm = 'menue';
    }
    if (A.schirm === 'doppel') return doppelHtml(ablage, A.wahl, K.ZEITEN, neuZeichnen);
    if (A.schirm === 'partie' && A.partie) {
      if (!A.partie.ende) setTimeout(() => { if (!takt) uhrStarten(); botDran(); }, 0);
      return partieAnsicht();
    }
    return menue();
  } catch (e) { return `<div class="card warn">Spiel-Fehler: ${esc(e.message)}</div>`; }
}

// ------------------------------------------------------------ Ereignisse
function schritt(d) {
  const r = akte();
  if (!r) return;
  A.ply = Math.max(0, Math.min(zuegeAusPgn(r.pgn).zuege.length, A.ply + d));
  neuZeichnen();
}

if (typeof document !== 'undefined') {
  steuern(() => {
    const p = A.partie;
    if (location.hash !== '#spielen' || A.schirm !== 'partie' || !p || p.ende) return null;
    const { c, figuren } = lage(p), dran = menschDran(p);
    return {
      figuren, dran, farbe: p.gegner.art === 'zweit' ? c.turn() : p.farbe, wahl: A.feld, neu: neuZeichnen,
      waehle: sq => { A.feld = sq; },
      ziele: von => ziele(p, c, figuren, von),
      ziehen: (von, nach, umw, gezogen) => {
        if (dran) eigenerZug(von, nach, umw, gezogen);
        else { A.vor.push({ von, nach, umw }); A.feld = null; neuZeichnen(); }
      },
      vorLoeschen: () => { A.vor = []; },
    };
  });

  document.addEventListener('click', e => {
    if (!ablage) return;
    const sa = e.target.closest && e.target.closest('[data-sa]');
    if (sa && A.schirm === 'analyse') {
      const a = sa.dataset.sa, r = akte();
      if (!r) return;
      if (a === 'zu') {
        if (A.fremd && A.fremd.id === A.analyseId) { A.fremd = null; A.schirm = 'menue'; location.hash = '#partien'; }
        else { A.schirm = A.partie && A.partie.id === A.analyseId ? 'partie' : 'menue'; neuZeichnen(); }
        nachOben();
      } else if (a === 'neu-analysieren') { starteAnalyse(r); neuZeichnen(); }
      else {
        const vorher = A.ply;
        A.ply = analyseKlick(r, sa, A.ply, e);
        neuZeichnen();
        if (a !== 'feld' && a !== 'schritt' && a !== 'versuchen' && A.ply !== vorher) nachOben();
      }
      return;
    }
    const dp = e.target.closest && e.target.closest('[data-dp]');
    if (dp && A.schirm === 'doppel') {
      doppelKlick(dp, ablage, neuZeichnen, id => {
        if (A.partie && !A.partie.ende && A.partie.zuege.length > 1 && !confirm('Die laufende Partie verwerfen?')) return;
        starte('doppel:' + id);
      });
      return;
    }
    const t = e.target.closest && e.target.closest('[data-sp]');
    if (!t) return;
    const a = t.dataset.sp, p = A.partie;
    if (a === 'feld') { if (e.detail === 0) tippeFeld(t.dataset.sq); return; }   // Maus und Finger laufen über brett-zug.js
    if (a === 'wahl') { A.wahl[t.dataset.k] = t.dataset.v; ablage.set('spiel.wahl', A.wahl); neuZeichnen(); }
    else if (a === 'start') {
      if (p && !p.ende && p.zuege.length > 1 && !confirm('Die laufende Partie verwerfen?')) return;
      starte();
    } else if (a === 'doppel') { A.schirm = 'doppel'; neuZeichnen(); nachOben(); }
    else if (a === 'weiter') { A.schirm = 'partie'; neuZeichnen(); nachOben(); uhrStarten(); botDran(); }
    else if (a === 'nochmal') starte();
    else if (a === 'menue') { A.partie = null; A.schirm = 'menue'; sichern(); neuZeichnen(); nachOben(); }
    else if (a === 'drehen') { A.umdrehen = !A.umdrehen; sichern(); neuZeichnen(); }
    else if (a === 'zurueck') { if (p && K.zuruecknehmen(p)) { A.vor = []; A.feld = null; A.denkt = false; sichern(); neuZeichnen(); botDran(); } }
    else if (a === 'aufgeben') {
      if (!p || p.ende) return;
      if (p.zuege.length <= 1) { A.partie = null; A.schirm = 'menue'; uhrStoppen(); sichern(); neuZeichnen(); return; }
      const farbe = p.gegner.art === 'zweit' ? K.brettAus(p).turn() : p.farbe;
      if (!confirm(p.gegner.art === 'zweit' ? `Gibt ${farbe === 'w' ? 'Weiss' : 'Schwarz'} auf?` : 'Wirklich aufgeben?')) return;
      K.aufgeben(p, farbe); beende();
    } else if (a === 'analyse') {
      const r = partien().find(x => x.id === t.dataset.id);
      if (!r) return;
      Object.assign(A, { schirm: 'analyse', analyseId: r.id, ply: 0 });
      if (!aktuell(r.analyse)) starteAnalyse(r);
      neuZeichnen(); nachOben();
    }
  });

  document.addEventListener('input', e => { if (e.target && e.target.id === 'f-doppel') doppelTippt(e.target.value); });

  // Laptop: Pfeiltasten blättern durch die Analyse
  document.addEventListener('keydown', e => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d || location.hash !== '#spielen' || A.schirm !== 'analyse' || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); schritt(d);
  });
  // Ein Tipp auf den Reiter «Spielen» führt aus der Analyse oder einer beendeten Partie zurück zur Auswahl.
  document.addEventListener('click', e => {
    if (!(e.target.closest && e.target.closest('a[href="#spielen"]'))) return;
    if (A.schirm === 'analyse' || A.schirm === 'doppel' || (A.partie && A.partie.ende)) { if (A.partie && A.partie.ende) A.partie = null; A.schirm = 'menue'; if (location.hash === '#spielen') neuZeichnen(); }
  });
  document.addEventListener('visibilitychange', () => { letzterTakt = Date.now(); if (sichtbar()) botDran(); });
}
