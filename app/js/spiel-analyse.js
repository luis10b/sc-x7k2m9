// Analyse einer App-Partie, direkt nach dem Ende: jeder Zug eingestuft, Genauigkeit beider Seiten, Bewertungskurve und
// bester Zug. Rechnung wie bei den Blindpartien (js/blind-analyse-core.js), Stockfish läuft im Browser.
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { brett, fenKarte } from './blind-brett.js';
import { winPercent } from './analyze.js';
import { zuegeAusPgn, endwert, zeilen, zusammenfassung, kurve, KLASSEN } from './blind-analyse-core.js';

const TIEFE = 12;
const FEHLER = ['ungenau', 'fehler', 'patzer'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sanDe = san => String(san).replace(/^([QRBN])/, (_, c) => ({ Q: 'D', R: 'T', B: 'L', N: 'S' })[c]).replace(/=([QRBN])/, (_, c) => '=' + ({ Q: 'D', R: 'T', B: 'L', N: 'S' })[c]);

let engine = null;
const stand = {};      // id → {fort, von, evals, bests} während der Rechnung
const schlange = [];   // eine Partie nach der anderen

export const fortschritt = id => stand[id] || null;

/** Rechnet eine Partie durch. rec: {id, pgn}. fertig(analyse) bekommt {evals, bests, acc: {w, b}}; melden() nach jedem Schritt. */
export function analysiere(rec, fertig, melden) {
  if (stand[rec.id]) return;
  const { fens } = zuegeAusPgn(rec.pgn);
  stand[rec.id] = { fort: 0, von: fens.length, evals: [], bests: [] };
  schlange.push({ rec, fens, fertig, melden });
  if (schlange.length === 1) arbeite();
}
async function arbeite() {
  while (schlange.length) {
    const { rec, fens, fertig, melden } = schlange[0], s = stand[rec.id];
    try {
      for (const fen of fens) {
        const ende = endwert(fen);
        if (ende) { s.evals.push(ende.cp); s.bests.push(null); }
        else {
          if (!engine) engine = new Engine();
          const r = await engine.evaluate(fen, TIEFE);
          s.evals.push(r.cp); s.bests.push(r.best);
        }
        s.fort++; melden();
      }
      const z = zusammenfassung(zeilen(zuegeAusPgn(rec.pgn).zuege, s.evals, s.bests));
      delete stand[rec.id];
      fertig({ evals: s.evals, bests: s.bests, acc: { w: z.w.acc, b: z.b.acc } });
    } catch (e) { delete stand[rec.id]; }
    schlange.shift(); melden();
  }
  if (engine) { engine.terminate(); engine = null; }
}

/** Nächster Zug mit Fehler nach Halbzug «ab» (1-basiert, 0 = Anfang); von vorn, wenn danach keiner mehr kommt. */
export function naechsterFehler(reihen, ab, farbe = null) {
  const treffer = reihen.map((r, i) => (FEHLER.includes(r.klasse) && (!farbe || r.farbe === farbe) ? i + 1 : 0)).filter(Boolean);
  return treffer.find(n => n > ab) || treffer[0] || ab;
}

function kurveSvg(werte, reihen, ply) {
  const W = 343, H = 84, n = werte.length;
  if (n < 2) return '';
  const k = kurve(werte), x = i => W * i / (n - 1), y = p => H - H * p / 100;
  const d = k.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  const punkte = reihen.map((r, i) => (r.klasse === 'patzer' || r.klasse === 'fehler' ? `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(k[i + 1]).toFixed(1)}" r="3.4" fill="${KLASSEN[r.klasse].farbe}"/>` : '')).join('');
  return `<svg class="ba-kurve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bewertungskurve, oben ist Weiss besser">
    <rect width="${W}" height="${H}" style="fill:var(--card)" rx="12"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" style="stroke:var(--bt-dunkel-c)" stroke-dasharray="3 5"/>
    <path d="${d}L${W} ${H}L0 ${H}Z" style="fill:var(--text);fill-opacity:.1"/><path d="${d}" fill="none" style="stroke:var(--text)" stroke-width="2" vector-effect="non-scaling-stroke"/>
    <line x1="${x(ply).toFixed(1)}" x2="${x(ply).toFixed(1)}" y1="0" y2="${H}" style="stroke:var(--accent)" stroke-width="1.5"/>${punkte}</svg>`;
}

/** Bewertung als Text: «+1.4», «−0.3», «Matt». */
export const wertText = cp => (Math.abs(cp) > 9000 ? 'Matt' : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1)}`);

/** Ansicht. rec: gespeicherte Partie, ply = angezeigter Halbzug, namen: {w, b}. Klicks: data-sa. */
export function analyseHtml(rec, ply, namen) {
  const { fens, zuege } = zuegeAusPgn(rec.pgn);
  const a = rec.analyse || fortschritt(rec.id) || { evals: [], bests: [] };
  const fertig = !!rec.analyse;
  const reihen = zeilen(zuege, a.evals, a.bests || []);
  const p = Math.max(0, Math.min(zuege.length, ply)), mv = p ? zuege[p - 1] : null, r = p ? reihen[p - 1] : null;
  const markiert = {};
  if (mv) { markiert[mv.von] = 'letzt'; markiert[mv.nach] = 'letzt' + (r && r.klasse ? ' kl-' + r.klasse : ''); }
  let text = mv ? `${Math.ceil(p / 2)}${mv.farbe === 'w' ? '.' : '…'} ${sanDe(mv.san)}` : 'Grundstellung', zusatz = '';
  if (r && r.klasse) {
    zusatz = `<span class="ba-klasse" style="color:${KLASSEN[r.klasse].farbe}">${KLASSEN[r.klasse].name}</span>`;
    if (r.best && r.best !== mv.uci && FEHLER.includes(r.klasse)) {
      try {
        const b = new Chess(fens[p - 1]).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
        zusatz += `<span class="mute"> · besser ${esc(sanDe(b.san))}</span>`;
        for (const sq of [b.from, b.to]) markiert[sq] = ((markiert[sq] || '') + ' tipp').trim();
      } catch (e) { /* ohne Vorschlag */ }
    }
  }
  const cp = a.evals[p];
  let h = `<div class="sp-kopf"><button type="button" class="chip" data-sa="zu">‹ Zurück</button><h1>Analyse</h1></div>`;
  h += `<div class="sp-wert" role="img" aria-label="Bewertung"><i style="width:${cp == null ? 50 : winPercent(Math.max(-1500, Math.min(1500, cp))).toFixed(1)}%"></i><b>${cp == null ? '…' : wertText(cp)}</b></div>`;
  h += brett({ figuren: fenKarte(fens[p]), umdrehen: rec.farbe === 'b', klick: false, markiert, koord: true, attr: 'sa' });
  h += `<div class="ba-leiste"><button type="button" data-sa="schritt" data-d="-999" aria-label="Anfang">«</button><button type="button" data-sa="schritt" data-d="-1" aria-label="Zurück">‹</button>
    <span class="ba-aktuell"><b>${esc(text)}</b>${zusatz ? `<small>${zusatz}</small>` : ''}</span>
    <button type="button" data-sa="schritt" data-d="1" aria-label="Vor">›</button><button type="button" data-sa="schritt" data-d="999" aria-label="Ende">»</button></div>`;
  if (!fertig) {
    const s = fortschritt(rec.id);
    h += s ? `<div class="card"><span>Analysiere Stellung ${s.fort} von ${s.von} …</span><div class="prog" style="margin-top:10px"><i style="width:${Math.round(100 * s.fort / s.von)}%"></i></div></div>`
      : '<button type="button" class="bigbtn" data-sa="neu-analysieren">Analyse starten</button>';
  }
  h += kurveSvg(a.evals.slice(0, fens.length), reihen.filter(x => x.klasse), Math.min(p, Math.max(0, a.evals.length - 1)));
  if (fertig) {
    const s = zusammenfassung(reihen);
    h += `<button type="button" class="bigbtn" data-sa="naechster">Nächster Fehler</button>`;
    h += `<div class="ba-seiten">${['w', 'b'].map(f => `<div class="ba-seite"><span class="mute small">${esc(namen[f])}</span><b class="ba-acc">${s[f].acc != null ? s[f].acc + ' %' : '–'}</b><small class="mute">Genauigkeit</small>
      <div class="sp-zahlen">${[['bester', 'Beste'], ['ungenau', 'Ungenau'], ['fehler', 'Fehler'], ['patzer', 'Patzer']].map(([k, n]) => `<span><i style="background:${KLASSEN[k].farbe}"></i>${n}<b>${s[f][k]}</b></span>`).join('')}</div></div>`).join('')}</div>`;
  }
  let liste = '';
  for (let i = 0; i < zuege.length; i += 2) {
    const chip = j => { const kl = reihen[j] && reihen[j].klasse; return zuege[j] ? `<button type="button" class="ba-zug${p === j + 1 ? ' on' : ''}" data-sa="gehe" data-n="${j + 1}">${kl ? `<i style="background:${KLASSEN[kl].farbe}"></i>` : ''}${esc(sanDe(zuege[j].san))}</button>` : '<span></span>'; };
    liste += `<div class="ba-zeile"><span class="mute">${i / 2 + 1}.</span>${chip(i)}${chip(i + 1)}</div>`;
  }
  h += `<h2>Züge</h2><div class="card ba-liste">${liste || '<span class="mute small">Keine Züge.</span>'}</div>`;
  return h;
}
