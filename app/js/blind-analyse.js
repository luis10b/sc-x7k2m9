// Analyse nach einer Blindpartie (auch bei Aufgabe und Abbruch), wie die Partie-Analyse bei chess.com: Brett mit allen Figuren zum Durchblättern,
// Bewertungskurve, jeder Zug eingestuft, Genauigkeit beider Seiten, dein «Bild»: illegale Versuche, Kontrollfragen, Blicke.
// Das Protokoll aller Blindpartien steht im Profil («Blind-Partien»). Stockfish läuft im Browser (js/engine.js). Speicher «sc.blindpartien».
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { brett, fenKarte } from './blind-brett.js';
import { zuegeAusPgn, endwert, zeilen, zusammenfassung, kurve, protokollEintrag, profilStand, KLASSEN } from './blind-analyse-core.js';

const KEY = 'sc.blindpartien';
const TIEFE = 11, MAX = 30;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lese = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
let liste = lese();
const sichere = () => { try { localStorage.setItem(KEY, JSON.stringify(liste.slice(-MAX))); } catch (e) { /* bleibt in dieser Sitzung */ } };
const sanDe = san => String(san).replace(/^([KQRBN])/, (_, c) => ({ K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' })[c]).replace(/=([QRBN])/, (_, c) => '=' + ({ Q: 'D', R: 'T', B: 'L', N: 'S' })[c]);
const ERG = { sieg: 'Gewonnen', remis: 'Remis', niederlage: 'Verloren', aufgabe: 'Aufgegeben', abgebrochen: 'Abgebrochen' };

let neu = () => {};
let A = null;                                        // geöffnete Analyse
let engine = null, lauf = 0;                         // lauf zählt Neustarts, damit späte Ergebnisse verworfen werden
let el = null;

export function startAnalyse(rerender) { neu = rerender; }

// ------------------------------------------------------------ Protokoll
/** Von der Blindpartie beim Ende (auch Aufgabe, Abbruch) aufgerufen. Gibt die Id des Eintrags zurück. */
function beiEnde(e) {
  const rec = protokollEintrag(e, e.fehlerAlle);
  if (!liste.some(p => p.id === rec.id)) { liste.push(rec); liste = liste.slice(-MAX); sichere(); }
  neu();
  return rec.id;
}
const finde = id => liste.find(p => p.id === id) || null;

// ------------------------------------------------------------ Analyse
function stoppeEngine() { lauf++; if (engine) { try { engine.terminate(); } catch (e) { /* weg */ } engine = null; } }

async function analysiere(a) {
  const mein = ++lauf;
  a.laeuft = true; a.fort = 0; zeichne();
  const evals = [], bests = [];
  try {
    for (let i = 0; i < a.fens.length; i++) {
      if (mein !== lauf) return;
      const f = endwert(a.fens[i]);
      if (f) { evals.push(f.cp); bests.push(null); }
      else {
        if (!engine) engine = new Engine();
        const r = await engine.evaluate(a.fens[i], TIEFE);
        if (mein !== lauf) return;
        evals.push(r.cp); bests.push(r.best);
      }
      a.evals = evals.slice(); a.bests = bests.slice(); a.fort = i + 1;
      a.z = zeilen(a.zuege, a.evals, a.bests);
      zeichne();
    }
    a.laeuft = false;
    if (a.evals.length === a.fens.length) {
      const s = zusammenfassung(a.z), me = a.rec.farbe;
      a.rec.analyse = { v: 1, evals: a.evals, bests: a.bests, acc: s[me].acc };
      sichere(); neu();
    }
  } catch (e) { a.fehler = 'Die Analyse ist abgebrochen: ' + (e.message || e); a.laeuft = false; }
  finally { if (mein === lauf) { stoppeEngine(); } zeichne(); }
}

function oeffne(id) {
  const rec = finde(id);
  if (!rec) return;
  stoppeEngine();
  let p;
  try { p = zuegeAusPgn(rec.pgn); } catch (e) { p = null; }
  A = { rec, fehler: '', evals: [], bests: [], z: [], fort: 0, laeuft: false, ply: 0 };
  if (!p || !p.zuege.length) { A.fehler = 'Zu dieser Partie gibt es noch keine Züge zu analysieren.'; A.fens = [new Chess().fen()]; A.zuege = []; }
  else {
    A.fens = p.fens; A.zuege = p.zuege; A.ply = p.zuege.length;
    const an = rec.analyse;
    if (an && an.evals && an.evals.length === p.fens.length) { A.evals = an.evals; A.bests = an.bests || []; A.z = zeilen(A.zuege, A.evals, A.bests); }
  }
  baue(); el.hidden = false; document.body.classList.add('ba-offen'); zeichne(); el.scrollTop = 0;
  if (A.zuege.length && A.evals.length !== A.fens.length) analysiere(A);
}
function schliesse() { stoppeEngine(); if (el) el.hidden = true; document.body.classList.remove('ba-offen'); A = null; neu(); }

// ------------------------------------------------------------ Ansicht
function baue() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'ba'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Analyse');
  document.body.appendChild(el);
  el.addEventListener('click', klick);
}
const gekuerzt = (z, n) => (z && z.length > n ? z.slice(0, n) : z);

function kurveSvg() {
  if (!A.evals.length) return '';
  const W = 343, H = 84, n = A.fens.length;
  const k = kurve(A.evals);
  const x = i => (n <= 1 ? 0 : W * i / (n - 1)), y = p => H - H * p / 100;
  const pts = k.map((p, i) => (p == null ? null : [x(i), y(p)])).filter(Boolean);
  if (pts.length < 2) return '';
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  let punkte = '';
  A.z.forEach((r, i) => { if (r.klasse === 'patzer' || r.klasse === 'fehler') { const p = k[i + 1]; if (p != null) punkte += `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(p).toFixed(1)}" r="3.4" style="fill:${KLASSEN[r.klasse].farbe}"/>`; } });
  const m = k[A.ply] != null ? `<line x1="${x(A.ply).toFixed(1)}" x2="${x(A.ply).toFixed(1)}" y1="0" y2="${H}" style="stroke:var(--accent)" stroke-width="1.5"/>` : '';
  return `<svg class="ba-kurve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bewertungskurve, oben ist Weiss besser">
    <rect width="${W}" height="${H}" style="fill:var(--card)" rx="12"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" style="stroke:var(--bt-dunkel-c)" stroke-dasharray="3 5"/>
    <path d="${d}L${W} ${H}L0 ${H}Z" style="fill:var(--text);fill-opacity:.1"/><path d="${d}" fill="none" style="stroke:var(--text)" stroke-width="2" vector-effect="non-scaling-stroke"/>${m}${punkte}</svg>`;
}

function zugliste() {
  const z = A.zuege;
  if (!z.length) return '';
  const chip = (r, i) => {
    const kl = A.z[i] && A.z[i].klasse;
    return `<button type="button" class="ba-zug${A.ply === i + 1 ? ' on' : ''}" data-ba="gehe" data-n="${i + 1}">${kl ? `<i style="background:${KLASSEN[kl].farbe}"></i>` : ''}${esc(sanDe(r.san))}</button>`;
  };
  let h = '';
  for (let i = 0; i < z.length; i += 2) {
    h += `<div class="ba-zeile"><span class="mute">${i / 2 + 1}.</span>${chip(z[i], i)}${z[i + 1] ? chip(z[i + 1], i + 1) : '<span></span>'}</div>`;
  }
  return h;
}

function seitenKarte(titel, s) {
  const k = (zahl, name, farbe) => `<span><b style="color:${farbe}">${zahl}</b><small>${name}</small></span>`;
  return `<div class="ba-seite"><span class="mute small">${esc(titel)}</span><b class="ba-acc">${s.acc != null ? s.acc + ' %' : '–'}</b><small class="mute">Genauigkeit</small>
    <div class="ba-zahlen">${k(s.patzer, 'Patzer', KLASSEN.patzer.farbe)}${k(s.fehler, 'Fehler', KLASSEN.fehler.farbe)}${k(s.ungenau, 'Ungenau', KLASSEN.ungenau.farbe)}</div></div>`;
}

function zeichne() {
  if (!el || !A) return;
  const r = A.rec, me = r.farbe, p = A.ply;
  const letzt = p > 0 && A.zuege[p - 1] ? { [A.zuege[p - 1].von]: 'letzt', [A.zuege[p - 1].nach]: 'letzt' } : {};
  const datum = r.am ? String(r.am).slice(0, 10).split('-').reverse().slice(0, 2).join('.') + '.' : '';
  let h = `<div class="ba-kopf"><button type="button" class="chip" data-ba="zu">‹ Zurück</button><span class="mute small">${esc(datum)}</span></div>
    <h1 style="margin-top:6px">Analyse</h1>
    <p class="sub">${esc(ERG[r.ergebnis] || r.ergebnis)}${r.grund ? ' · ' + esc(r.grund) : ''} · Gegner ${esc(r.elo || '–')}${r.level ? ' · Level ' + esc(r.level) : ''} · Du: ${me === 'w' ? 'Weiss' : 'Schwarz'}</p>`;
  if (A.fehler) h += `<div class="card warn">${esc(A.fehler)}</div>`;
  if (A.laeuft) h += `<div class="card"><div class="row"><span>Analysiere Stellung ${A.fort} von ${A.fens.length} …</span><button type="button" class="chip" style="margin:0" data-ba="stopp">Stopp</button></div><div class="prog" style="margin-top:10px"><i style="width:${Math.round(100 * A.fort / A.fens.length)}%"></i></div></div>`;
  // Brett mit allen Figuren
  h += brett({ figuren: fenKarte(A.fens[p]), umdrehen: me === 'b', klick: false, markiert: letzt, koord: true, attr: 'ba' });
  const row = p > 0 ? A.z[p - 1] : null, mv = p > 0 ? A.zuege[p - 1] : null;
  let text = p === 0 ? 'Grundstellung' : `${mv.farbe === 'w' ? Math.ceil(p / 2) + '.' : Math.ceil(p / 2) + '…'} ${sanDe(mv.san)}`;
  let zusatz = '';
  if (row && row.klasse) {
    zusatz = `<span class="ba-klasse" style="color:${KLASSEN[row.klasse].farbe}">${KLASSEN[row.klasse].name}</span>`;
    if (row.best && row.best !== mv.uci && (row.klasse === 'ungenau' || row.klasse === 'fehler' || row.klasse === 'patzer')) {
      try { const b = new Chess(A.fens[p - 1]).move({ from: row.best.slice(0, 2), to: row.best.slice(2, 4), promotion: row.best[4] }); if (b) zusatz += `<span class="mute small"> · Besser war ${esc(sanDe(b.san))}</span>`; } catch (e) { /* ohne Vorschlag */ }
    }
  }
  h += `<div class="ba-leiste"><button type="button" data-ba="schritt" data-d="-99" aria-label="Anfang">«</button><button type="button" data-ba="schritt" data-d="-1" aria-label="Zurück">‹</button>
    <span class="ba-aktuell"><b>${esc(text)}</b>${zusatz ? `<small>${zusatz}</small>` : ''}</span>
    <button type="button" data-ba="schritt" data-d="1" aria-label="Vor">›</button><button type="button" data-ba="schritt" data-d="99" aria-label="Ende">»</button></div>`;
  h += kurveSvg();
  if (A.z.length && A.z.every(x => x.klasse)) {
    const s = zusammenfassung(A.z), gegner = me === 'w' ? 'b' : 'w';
    h += `<h2>Genauigkeit</h2><div class="ba-seiten">${seitenKarte('Du', s[me])}${seitenKarte(`Bot ${r.elo || ''}`, s[gegner])}</div>`;
  }
  // Dein Bild (blind)
  const fr = r.fragenR + r.fragenF;
  h += `<h2>Dein Bild</h2><div class="ba-kacheln"><span><b>${r.illegal}</b><small>illegale Versuche</small></span><span><b>${fr ? r.fragenR + '/' + fr : '–'}</b><small>Kontrollfragen</small></span><span><b>${r.blicke}</b><small>${r.blicke === 1 ? 'Blick' : 'Blicke'}</small></span><span><b>${r.strecke}</b><small>längste Strecke</small></span></div>`;
  if (r.fehler && r.fehler.length) {
    h += `<div class="ba-unscharf">${r.fehler.map(f => `<button type="button" class="ln-kachel" data-ba="gehe" data-n="${Number(f.ply) || 0}"><span class="m"><b>Zug ${esc(f.nr)}: Bild unscharf</b><span class="mute small">${esc(f.text)}</span></span><span class="mute">›</span></button>`).join('')}</div>`;
  } else if (r.ergebnis !== 'abgebrochen') h += `<p class="mute small" style="margin:8px 4px">Dein Bild blieb die ganze Partie scharf.</p>`;
  // Zugliste
  h += `<h2>Züge</h2><div class="card ba-liste">${zugliste() || '<span class="mute small">Keine Züge.</span>'}</div>`;
  el.innerHTML = h;
}

function klick(e) {
  const t = e.target.closest && e.target.closest('[data-ba]');
  if (!t || !A) return;
  const a = t.dataset.ba;
  if (a === 'zu') { schliesse(); return; }
  if (a === 'stopp') { const a0 = A; stoppeEngine(); a0.laeuft = false; zeichne(); return; }
  if (a === 'schritt') A.ply = Math.max(0, Math.min(A.zuege.length, A.ply + Number(t.dataset.d)));
  else if (a === 'gehe') A.ply = Math.max(0, Math.min(A.zuege.length, Number(t.dataset.n)));
  zeichne();
}

// ------------------------------------------------------------ Profil: Protokoll
/** «Blind-Partien» im Profil: Kennzahlen und die letzten Partien mit Genauigkeit. */
export function blindProfilHtml() {
  let h = `<h2>Blind-Partien</h2>`;
  if (!liste.length) return h + `<div class="card mute small">Hier steht dein Fortschritt aus den Blindpartien gegen die Bots. Nach jeder Partie kannst du sie analysieren.</div>`;
  const s = profilStand(liste);
  const sp = (zahl, name) => `<div class="stat"><b>${zahl}</b><span>${name}</span></div>`;
  h += `<div class="card"><div class="stats" style="margin-top:0">${sp(s.n, 'Partien')}${sp(`${s.siege}/${s.n}`, 'Siege')}${sp(s.acc != null ? s.acc + ' %' : '–', 'Genauigkeit')}</div>
    <div class="stats">${sp(s.illegal ?? '–', 'illegal je Partie')}${sp(s.strecke, 'beste Strecke')}${sp(s.analysiert, 'analysiert')}</div></div>`;
  h += liste.slice(-10).reverse().map(p => {
    const d = p.am ? String(p.am).slice(0, 10).split('-').reverse().slice(0, 2).join('.') + '.' : '';
    return `<button type="button" class="ln-kachel" data-ba-profil="${esc(p.id)}"><span class="m"><b>${esc(ERG[p.ergebnis] || p.ergebnis)} · Gegner ${esc(p.elo || '–')}</b><span class="mute small">${esc(d)} · ${p.eigeneZuege} Züge · ${p.illegal} illegal${p.analyse && p.analyse.acc != null ? '' : ' · nicht analysiert'}</span></span><span class="mute small">${p.analyse && p.analyse.acc != null ? p.analyse.acc + ' %' : ''}</span><span class="mute">›</span></button>`;
  }).join('');
  return h;
}

document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-ba-profil]');
  if (t) oeffne(t.dataset.baProfil);
});

window.BlindAnalyse = { beiEnde, zeige: oeffne };
export const blindPartien = () => liste.slice();
