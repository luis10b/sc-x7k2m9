// Reiter «Analyse» → «Fehler»: Überblick, häufigste Muster und jede Fehlerstellung als kleines Brett.
// Zahlen aus js/fehler-core.js (getestet); geübt wird unter «Deine Fehler» (js/modi.js).
import { uebersicht, aufgaben, faellig, PHASEN } from './fehler-core.js';
import { fenKarte, figurSvg } from './blind-brett.js';
import { feldFarbe, FILES } from './blind-core.js';
import { TAG_ADVICE } from './plan.js';
import { sanDe } from './review-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEITE = 8;
const E = { muster: null, menge: SEITE };

/** Kleines Brett ohne Bedienung, aus Sicht der eigenen Farbe. */
function mini(fen, farbe) {
  const karte = fenKarte(fen), um = farbe === 'b';
  let h = '<span class="fs-brett" aria-hidden="true">';
  for (const r of um ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1]) for (const f of um ? [...FILES].reverse() : [...FILES]) {
    const p = karte[f + r];
    h += `<i class="${feldFarbe(f + r) === 'dunkel' ? 'd' : 'l'}">${p ? figurSvg(p.t, p.c) : ''}</i>`;
  }
  return h + '</span>';
}

const datum = d => { const p = String(d || '').slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.` : ''; };

function karte({ g, e }) {
  const ply = (e.move_number - 1) * 2 + (g.color === 'Weiss' ? 1 : 2);
  const schlimm = e.class === 'Blunder';
  const inhalt = `${mini(e.fen_before, e.fen_before.split(' ')[1])}
    <span class="fs-text"><span class="fs-art ${schlimm ? 'patzer' : 'fehler'}">${schlimm ? 'Patzer' : 'Fehler'}</span>
      <b>Zug ${e.move_number}: <span data-nt>${esc(sanDe(e.san))}</span></b>
      ${e.best ? `<span>Besser: <b data-nt>${esc(sanDe(e.best))}</b></span>` : ''}
      <span class="mute small">${esc(e.tag || '')}</span>
      <span class="mute small">${esc(datum(g.date))} · ${esc(g.result)}</span></span>`;
  const merke = `data-review="${esc(g.id)}:${e.move_number}"`;
  return g.pgn ? `<button type="button" class="fs-karte" data-rv="${esc(g.id)}" data-ply="${ply}" ${merke}>${inhalt}</button>`
    : `<a class="fs-karte" href="${esc(g.url || '#partien')}" target="_blank" rel="noopener" ${merke}>${inhalt}</a>`;
}

/** games: die letzten Partien im gewählten Zeitformat; ablage für den Übungsstand; heute als JJJJ-MM-TT. */
export function fehlerHtml(games, ablage, heute, regeln) {
  const u = uebersicht(games);
  if (!u.liste.length) return '<div class="card tip"><b>Keine Fehler gefunden.</b><span class="mute small"> In deinen letzten Partien gibt es keine groben Fehler.</span></div>';
  const offen = faellig(aufgaben(games, ablage.get('spiele', [])), ablage.get('fehler.stand', {}), heute).length;
  const komma = n => n.toFixed(1).replace('.', ',');
  if (E.muster && !u.muster.some(([t]) => t === E.muster)) E.muster = null;
  const haupt = E.muster || u.muster[0][0], max = u.muster[0][1];

  let h = `<div class="card pt-zahlen fs-zahlen">
    <div><b>${komma(u.proPartie)}</b><span class="mute small">Fehler pro Partie</span></div>
    <div><b class="pt-n">${u.patzer}</b><span class="mute small">davon Patzer</span></div>
    <div><b>${u.sauber}</b><span class="mute small">Partien ohne Patzer</span></div></div>`;
  if (offen) h += `<a class="bigbtn fs-ueben" href="#uebefehler">Jetzt üben (${offen})</a>`;

  h += '<h2>Deine Muster</h2><div class="card fs-muster">' + u.muster.map(([tag, n]) =>
    `<button type="button" data-fs="muster" data-v="${esc(tag)}" class="${E.muster === tag ? 'on' : ''}" aria-pressed="${E.muster === tag}">
      <span>${esc(tag)}</span><b>${n}</b><i style="width:${Math.round(100 * n / max)}%"></i></button>`).join('')
    + `<p class="fs-rat">${esc(TAG_ADVICE[haupt] || '')}</p></div>`;

  const summe = PHASEN.reduce((s, p) => s + (u.phasen[p] || 0), 0) || 1;
  h += `<h2>Wann passiert es?</h2><div class="card"><div class="fs-phasen">${PHASEN.map((p, i) => (u.phasen[p] ? `<i class="p${i}" style="flex:${u.phasen[p]}"></i>` : '')).join('')}</div>
    <div class="fs-legende">${PHASEN.map((p, i) => `<span><i class="p${i}"></i><span>${p}</span> <b>${Math.round(100 * (u.phasen[p] || 0) / summe)} %</b></span>`).join('')}</div></div>`;

  const liste = u.liste.filter(x => !E.muster || (x.e.tag || 'Sonstiger Fehler') === E.muster);
  h += `<div class="h-titel"><h2>Zum Nachspielen</h2>${E.muster ? '<button type="button" class="fr-link" data-fs="alle">Alle zeigen</button>' : ''}</div>`;
  h += `<div class="fs-liste">${liste.slice(0, E.menge).map(karte).join('')}</div>`;
  if (liste.length > E.menge) h += '<button type="button" class="bigbtn ghost" data-fs="mehr">Mehr anzeigen</button>';
  if (regeln && regeln.length) h += `<div class="card fs-regeln"><details><summary>Vor jedem Zug</summary><ol>${regeln.map(r => `<li>${esc(r)}</li>`).join('')}</ol></details></div>`;
  return h;
}

/** Klick im Reiter. true, wenn neu gezeichnet werden soll. */
export function fehlerKlick(t) {
  const a = t.dataset.fs;
  if (a === 'muster') { E.muster = E.muster === t.dataset.v ? null : t.dataset.v; E.menge = SEITE; }
  else if (a === 'alle') { E.muster = null; E.menge = SEITE; }
  else if (a === 'mehr') E.menge += SEITE;
  else return false;
  return true;
}
