// Analyse einer Partie (aus der App oder von Chess.com / Lichess): Übersicht mit Genauigkeit, dann Zug für Zug mit
// Erklärung, bestem Zug als Pfeil und «selbst versuchen». Rechnung in js/review-core.js, Stockfish läuft im Browser.
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { reihe, anzahlMotoren } from './analyse-reihe.js';
import { brett, fenKarte } from './blind-brett.js';
import { uciToMove } from './analyze.js';
import { zuegeAusPgn, endwert } from './blind-analyse-core.js';
import { bewerte, chance, folge, mattIn, sanDe, partieWertung, KLASSEN, SCHLECHT } from './review-core.js';

export { sanDe };
/** Rechenaufwand je Stellung, passend zur Einstellung «Schnell / Normal / Genau»: erster Durchgang für alle Stellungen,
 *  zweiter nur für die wichtigen (Gewinnchance springt um «schwelle» Punkte oder mehr). */
const STUFEN = { 10: { knoten: 15000, genau: 80000, schwelle: 4 }, 12: { knoten: 20000, genau: 150000, schwelle: 3 }, 14: { knoten: 30000, genau: 250000, schwelle: 2 } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Ist diese gespeicherte Analyse vollständig und nach heutiger Art gerechnet? Ältere werden neu gerechnet. */
export const aktuell = a => !!a && a.v === 3;

let ruht = () => false;
/** Wann das Vorrechnen warten soll (laufende Partie, App nicht sichtbar …). */
export const setzeRuhe = fn => { ruht = fn; };
const schlange = reihe({ neuerMotor: () => new Engine(), motoren: anzahlMotoren(globalThis.navigator?.hardwareConcurrency), pausiert: () => ruht() });
export const fortschritt = id => schlange.stand(id);
export const weiterrechnen = () => schlange.weiter();

/** Endstellungen brauchen keine Engine. */
const fest = fen => { const ende = endwert(fen); return ende ? { cp: ende.cp, best: null, zweit: null, pv: [] } : null; };

/** Rechnet eine Partie durch. rec: {id, pgn}. fertig(analyse) bekommt {v, evals, bests, zweit, pvs, acc: {w, b}}; melden() nach jedem Schritt.
 *  hinten: nur vorrechnen, wenn gerade niemand auf etwas anderes wartet. */
export function analysiere(rec, fertig, melden, stufe = 12, { hinten = false, eilig = false } = {}) {
  const { fens } = zuegeAusPgn(rec.pgn);
  schlange.dazu({
    id: rec.id, fens, fest, melden, hinten, eilig, knoten: (STUFEN[stufe] || STUFEN[12]).knoten,
    genau: { knoten: (STUFEN[stufe] || STUFEN[12]).genau, schwelle: (STUFEN[stufe] || STUFEN[12]).schwelle },
    fertig: s => {
      const a = { v: 3, evals: s.evals, bests: s.bests, zweit: s.zweit, pvs: s.pvs };
      a.acc = bewerte(verlauf(rec.pgn), a).acc;
      fertig(a);
    },
  });
}

const verlauf = pgn => { const c = new Chess(); c.loadPgn(pgn); return c.history({ verbose: true }); };
let gemerkt = { key: null };
/** Bewertung einer Partie, einmal gerechnet und gemerkt (nach jedem Schritt neu, solange noch gerechnet wird). */
function auswertung(rec) {
  const a = (aktuell(rec.analyse) ? rec.analyse : fortschritt(rec.id)) || rec.analyse || {};
  const key = `${rec.id}|${a.v || a.fort || 0}|${(rec.pgn || '').length}`;
  if (gemerkt.key !== key) {
    const hist = verlauf(rec.pgn);
    gemerkt = { key, a, hist, fens: hist.length ? [hist[0].before, ...hist.map(m => m.after)] : [new Chess().fen()], ...bewerte(hist, a) };
  }
  return gemerkt;
}

/** Nächster Zug mit Fehler nach Halbzug «ab» (1-basiert, 0 = Anfang); von vorn, wenn danach keiner mehr kommt. */
export function naechsterFehler(reihen, ab, farbe = null) {
  const treffer = reihen.map((r, i) => (SCHLECHT.includes(r.klasse) && (!farbe || r.farbe === farbe) ? i + 1 : 0)).filter(Boolean);
  return treffer.find(n => n > ab) || treffer[0] || ab;
}

/** Bewertung als Text: «+1.4», «−0.3», «Matt». */
export const wertText = cp => (Math.abs(cp) > 9000 ? 'Matt' : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1)}`);

// ------------------------------------------------------------ «Selbst versuchen»
let versuch = null;   // {id, ply, von, nach, ok}

/** Klicks in der Analyse (data-sa). Gibt den neuen Halbzug zurück. rec.gegner.art 'zweit' = keine eigene Farbe. */
export function analyseKlick(rec, t, ply, ereignis) {
  const w = auswertung(rec), n = w.hist.length, a = t.dataset.sa;
  const zu = p => { versuch = null; return Math.max(0, Math.min(n, p)); };
  if (a === 'schritt') return zu(ply + Number(t.dataset.d));
  if (a === 'gehe') return zu(Number(t.dataset.n));
  if (a === 'naechster') return zu(naechsterFehler(w.reihen, ply, rec.gegner && rec.gegner.art === 'zweit' ? null : rec.farbe));
  if (a === 'kurve' && ereignis) { const k = t.getBoundingClientRect(); return zu(Math.round((ereignis.clientX - k.left) / k.width * n)); }
  if (a === 'versuchen') versuch = versuch && versuch.ply === ply ? null : { id: rec.id, ply, von: null, nach: null, ok: null };
  if (a === 'feld' && versuch && versuch.ply === ply) {
    const c = new Chess(w.fens[ply - 1]), sq = t.dataset.sq, p = c.get(sq);
    if (p && p.color === c.turn()) Object.assign(versuch, { von: sq, nach: null, ok: null });
    else if (versuch.von) {
      const zug = c.moves({ square: versuch.von, verbose: true }).find(m => m.to === sq && (!m.promotion || m.promotion === 'q'));
      if (zug) {
        const uci = zug.from + zug.to + (zug.promotion || '');
        c.move(zug);
        Object.assign(versuch, { nach: sq, ok: uci === w.reihen[ply - 1].best || c.isCheckmate(), san: zug.san });
      }
    }
  }
  return ply;
}

// ------------------------------------------------------------ Ansicht
function kurveSvg(w, ply) {
  const W = 343, H = 90, n = w.hist.length + 1;
  if (n < 2) return '';
  const x = i => W * i / (n - 1), y = i => H - H * chance(w.a.evals[i]) / 100;
  let d = '', erster = null, letzter = null;
  for (let i = 0; i < n; i++) if (w.a.evals[i] != null) { d += `${d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(i).toFixed(1)}`; if (erster == null) erster = i; letzter = i; }
  const punkte = w.reihen.map((r, i) => (['brillant', 'grossartig', 'verpasst', 'fehler', 'patzer'].includes(r.klasse) ? `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(i + 1).toFixed(1)}" r="3.6" style="fill:${KLASSEN[r.klasse].farbe}"/>` : '')).join('');
  return `<svg class="ba-kurve rv-kurve" data-sa="kurve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bewertungskurve, oben ist Weiss besser">
    <rect width="${W}" height="${H}" rx="12" style="fill:var(--bt-dunkel-c)"/>
    ${d ? `<path d="${d}L${x(letzter).toFixed(1)} ${H}L${x(erster).toFixed(1)} ${H}Z" style="fill:#f1ead8"/>` : ''}
    <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" style="stroke:var(--mute);stroke-opacity:.6" stroke-dasharray="3 5"/>
    <line x1="${x(ply).toFixed(1)}" x2="${x(ply).toFixed(1)}" y1="0" y2="${H}" style="stroke:var(--accent)" stroke-width="2"/>${punkte}</svg>`;
}

/** Pfeil vom Start- zum Zielfeld, in Brett-Koordinaten (8 × 8). */
function pfeil(uci, umdrehen) {
  const mitte = sq => { const f = sq.charCodeAt(0) - 97, r = Number(sq[1]); return umdrehen ? [7.5 - f, r - 0.5] : [f + 0.5, 8.5 - r]; };
  const [x1, y1] = mitte(uci.slice(0, 2)), [x2, y2] = mitte(uci.slice(2, 4));
  const l = Math.hypot(x2 - x1, y2 - y1) || 1, ex = (x2 - x1) / l, ey = (y2 - y1) / l, bx = x2 - ex * 0.42, by = y2 - ey * 0.42;
  return `<svg class="rv-pfeil" viewBox="0 0 8 8" aria-hidden="true"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}"/>
    <polygon points="${x2},${y2} ${bx - ey * 0.28},${by + ex * 0.28} ${bx + ey * 0.28},${by - ex * 0.28}"/></svg>`;
}

const symbol = k => `<span class="rv-symbol" style="background:${KLASSEN[k].farbe}" aria-hidden="true">${KLASSEN[k].zeichen}</span>`;
const kopf = unter => `<div class="sp-kopf"><button type="button" class="chip" data-sa="zu">‹ Zurück</button><h1>Analyse</h1></div>${unter ? `<p class="rv-eroeffnung">${esc(unter)}</p>` : ''}`;

function uebersicht(rec, w, namen) {
  const wertung = f => partieWertung(w.a.evals, f, rec.elo && rec.elo[f], rec.format);
  const zeile = f => (wertung(f) ? `<b class="ba-wert">≈ ${wertung(f)}</b><small class="mute">Partie-Wertung</small>` : '');
  const seite = f => `<div class="ba-seite${rec.farbe === f && rec.gegner && rec.gegner.art !== 'zweit' ? ' ich' : ''}"><span class="rv-name"><i class="rv-farbe ${f}"></i>${esc(namen[f])}</span><b class="ba-acc">${w.acc[f] != null ? w.acc[f] : '–'}</b><small class="mute">Genauigkeit</small>${zeile(f)}</div>`;
  const zeilenK = ['brillant', 'grossartig', 'buch', 'bester', 'ausgezeichnet', 'gut', 'ungenau', 'verpasst', 'fehler', 'patzer'].map(k =>
    `<div class="rv-zahlzeile"><b style="color:${KLASSEN[k].farbe}">${w.zahlen.w[k]}</b><span>${symbol(k)}${KLASSEN[k].name}</span><b style="color:${KLASSEN[k].farbe}">${w.zahlen.b[k]}</b></div>`).join('');
  return `<div class="ba-seiten">${seite('w')}${seite('b')}</div>
    <button type="button" class="bigbtn" data-sa="schritt" data-d="1">Partie durchgehen</button>
    <div class="card rv-zahlen">${zeilenK}</div>${wertung('w') || wertung('b') ? '<p class="mute small rv-hinweis">Die Partie-Wertung ist eine Schätzung aus deiner Wertung und der Qualität deiner Züge. Aus einer einzelnen Partie lässt sie sich nicht genau bestimmen.</p>' : ''}`;
}

/** Ansicht. rec: {id, pgn, farbe, gegner, analyse}, ply = angezeigter Halbzug, namen: {w, b}. */
export function analyseHtml(rec, ply, namen) {
  const w = auswertung(rec), n = w.hist.length;
  const p = Math.max(0, Math.min(n, ply)), fertig = aktuell(rec.analyse), s = fortschritt(rec.id);
  if (versuch && (versuch.id !== rec.id || versuch.ply !== p)) versuch = null;
  const umdrehen = rec.farbe === 'b';
  let h = kopf(w.eroeffnung);
  if (!fertig) {
    h += s ? `<div class="card"><span>Analysiere Stellung ${s.fort} von ${s.von} …</span><div class="prog" style="margin-top:10px"><i style="width:${Math.round(100 * s.fort / s.von)}%"></i></div></div>`
      : '<button type="button" class="bigbtn" data-sa="neu-analysieren">Analyse starten</button>';
  }
  if (p === 0 && fertig) return h + kurveSvg(w, 0) + uebersicht(rec, w, namen);

  const mv = p ? w.hist[p - 1] : null, r = p ? w.reihen[p - 1] : null, cp = w.a.evals ? w.a.evals[p] : null;
  const probiert = versuch && versuch.ply === p;
  const markiert = {};
  if (mv && !probiert) { markiert[mv.from] = 'letzt'; markiert[mv.to] = 'letzt' + (r.klasse ? ' kl-' + r.klasse : ''); }
  if (probiert && versuch.von) markiert[versuch.von] = 'sel';
  if (probiert && versuch.nach) markiert[versuch.nach] = versuch.ok ? 'bd-ok' : 'bd-nein';

  // Sprechblase: was war das für ein Zug?
  if (probiert) {
    h += `<div class="rv-coach"><b>${versuch.ok ? 'Richtig!' : versuch.nach ? 'Noch nicht. Probier es nochmal.' : 'Finde den besten Zug.'}</b>${versuch.ok ? `<span>${esc(sanDe(versuch.san))}</span>` : ''}</div>`;
  } else if (r && r.klasse) {
    h += `<div class="rv-coach">${symbol(r.klasse)}<div><b><span>${esc(sanDe(mv.san))}</span> <span style="color:${KLASSEN[r.klasse].farbe}">${KLASSEN[r.klasse].name}</span></b>${r.text.map(t => `<span>${esc(t)}</span>`).join(' ')}</div></div>`;
  } else {
    h += `<div class="rv-coach"><div><b>${mv ? esc(sanDe(mv.san)) : 'Grundstellung'}</b></div></div>`;
  }

  const weiss = cp == null ? 50 : chance(cp);
  const fen = probiert ? (versuch.nach ? nachZug(w.fens[p - 1], versuch) : w.fens[p - 1]) : w.fens[p];
  const zeigePfeil = !probiert && r && r.best && r.best !== r.uci && SCHLECHT.includes(r.klasse);
  h += `<div class="rv-brettreihe"><div class="rv-wert${umdrehen ? ' um' : ''}" role="img" aria-label="Bewertung"><i style="height:${weiss.toFixed(1)}%"></i></div>
    <div class="rv-brett">${brett({ figuren: fenKarte(fen), umdrehen, klick: probiert, markiert, koord: true, attr: 'sa', roh: true })}${zeigePfeil ? pfeil(r.best, umdrehen) : ''}</div></div>`;
  h += `<div class="ba-leiste rv-leiste"><button type="button" data-sa="schritt" data-d="-999" aria-label="Anfang">«</button><button type="button" data-sa="schritt" data-d="-1" aria-label="Zurück">‹</button>
    <span class="rv-stand">${cp == null ? '…' : esc(mattIn(cp) != null ? `Matt in ${Math.abs(mattIn(cp))}` : wertText(cp))}</span>
    <button type="button" data-sa="schritt" data-d="1" aria-label="Vor">›</button><button type="button" data-sa="schritt" data-d="999" aria-label="Ende">»</button></div>`;

  if (fertig) {
    const fehler = r && r.best && SCHLECHT.includes(r.klasse);
    h += `<div class="sp-knoepfe">${fehler ? `<button type="button" class="bigbtn ghost" data-sa="versuchen">${probiert ? 'Zug zeigen' : 'Selbst versuchen'}</button>` : ''}<button type="button" class="bigbtn" data-sa="naechster">Nächster Fehler</button></div>`;
    if (fehler && !probiert) {
      const zuege = folge(w.fens[p - 1], w.a.pvs && w.a.pvs[p - 1]);
      if (zuege.length) h += `<div class="card rv-folge"><span class="mute small">Beste Fortsetzung</span><b data-nt>${esc(zuege.join('  '))}</b></div>`;
    }
  }
  h += kurveSvg(w, p);
  let liste = '';
  for (let i = 0; i < n; i += 2) {
    const chip = j => { const kl = w.reihen[j] && w.reihen[j].klasse; return w.hist[j] ? `<button type="button" class="ba-zug${p === j + 1 ? ' on' : ''}" data-sa="gehe" data-n="${j + 1}">${kl ? `<i style="background:${KLASSEN[kl].farbe}"></i>` : ''}${esc(sanDe(w.hist[j].san))}</button>` : '<span></span>'; };
    liste += `<div class="ba-zeile"><span class="mute">${i / 2 + 1}.</span>${chip(i)}${chip(i + 1)}</div>`;
  }
  h += `<div class="h-titel"><h2>Züge</h2>${fertig ? '<button type="button" class="fr-link" data-sa="gehe" data-n="0">Übersicht</button>' : ''}</div><div class="card ba-liste">${liste || '<span class="mute small">Keine Züge.</span>'}</div>`;
  return h;
}

function nachZug(fen, v) {
  const c = new Chess(fen);
  try { c.move(uciToMove(v.von + v.nach + 'q')); return c.fen(); } catch (e) { return fen; }
}
