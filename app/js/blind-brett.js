// Brett für den Blind-Reiter: leer (zum Antippen) oder mit Figuren (zum kurzen Zeigen). Stil wie die Karten der App.
import { FILES, feldFarbe } from './blind-core.js';

/* Eigener Figurensatz (flache Silhouetten, aus dem JAIT-Cockpit): jede Figur wird zweimal gezeichnet, erst die Kontur, dann die Füllung. */
const BASE = '<rect x="9.5" y="33" width="26" height="5.6" rx="2.8"/>';
const FORM = {
  p: '<circle cx="22.5" cy="14" r="5.6"/><path d="M17.6 19.4h9.8c.6 4.4 2.6 8 4.4 12.6H13.2c1.8-4.6 3.8-8.2 4.4-12.6z"/><rect x="11" y="32" width="23" height="6.4" rx="3.2"/>',
  r: '<path d="M10.5 38.4v-5.6l2.5-2.8V17.6l-2.5-2.8V8.2h5v3.3h3.7V8.2h4.2v3.3h3.7V8.2h5v6.6L32 17.6V30l2.5 2.8v5.6z"/>',
  n: '<path d="M13.4 33c0-5 1.2-8.4 4.2-11.4 2.4-2.4 3.6-4 3.2-6.4l-5.2 2.6c-1.2.6-2.3.1-2.7-1l-.4-1.2c1-3.4 3.6-6 6.6-8.2l-.6-3.6 3.3 1.8c4.8-.4 9.7 2 12 6.4 2 3.9 2.3 9.6 2.3 16.4V33z"/><rect x="11" y="32.6" width="23" height="5.8" rx="2.9"/><circle class="dot" cx="22.4" cy="14.6" r="1.25"/>',
  b: '<circle cx="22.5" cy="7.4" r="2.5"/><path d="M22.5 9.6c-4 3.2-6.6 7-6.6 11 0 2.4 1.2 4.4 2.8 5.6-1.8.8-3.2 2.4-4.4 5.2l-.6 2.2h17.6l-.6-2.2c-1.2-2.8-2.6-4.4-4.4-5.2 1.6-1.2 2.8-3.2 2.8-5.6 0-4-2.6-7.8-6.6-11z"/>' + BASE + '<path class="d" d="M25.4 13.6 20.2 19.4"/>',
  q: '<path d="M10.5 36.5 8.5 15l7 7.5V11.5l4 10.5 3-12 3 12 4-10.5v11l7-7.5-2 21.5z"/><circle cx="8.5" cy="13.2" r="2"/><circle cx="15.5" cy="10" r="2"/><circle cx="22.5" cy="8.4" r="2.1"/><circle cx="29.5" cy="10" r="2"/><circle cx="36.5" cy="13.2" r="2"/>' + BASE,
  k: '<path d="M21 3h3v3.5h3.8v3H24V13h-3V9.5h-3.8v-3H21z"/><path d="M22.5 13.5c-6 0-10.5 3.8-10.5 9 0 3.2 1.6 5.6 3.2 7.5-1.6.8-3 2.2-4 4.5L10 36h25l-1.2-1.5c-1-2.3-2.4-3.7-4-4.5 1.6-1.9 3.2-4.3 3.2-7.5 0-5.2-4.5-9-10.5-9z"/>' + BASE,
};
/** Eine Figur als SVG-Text. t = 'k' | 'q' | 'r' | 'b' | 'n' | 'p', c = 'w' | 'b'. */
export function figurSvg(t, c, extra) {
  const f = FORM[t];
  return f ? `<svg class="ch-pc ${c === 'b' ? 'b' : 'w'}${extra ? ' ' + extra : ''}" viewBox="0 0 45 45" aria-hidden="true" focusable="false"><g class="o">${f}</g><g class="f">${f}</g></svg>` : '';
}

/** Figuren aus dem Stellungsteil einer FEN als Karte {feld: {t, c}}. */
export function fenKarte(fen) {
  const k = {};
  String(fen || '').split(' ')[0].split('/').forEach((reihe, i) => {
    let f = 0;
    for (const ch of reihe) {
      if (/\d/.test(ch)) f += Number(ch);
      else { k[FILES[f] + (8 - i)] = { t: ch.toLowerCase(), c: ch === ch.toLowerCase() ? 'b' : 'w' }; f++; }
    }
  });
  return k;
}

/** Brett als Karte. figuren: {feld:{t,c}}; wahl: gewähltes Feld; markiert: {feld: Klasse}; koord: Linien und Reihen am Rand. */
export function brett({ figuren = null, wahl = null, umdrehen = false, klick = true, markiert = {}, koord = false, attr = 'bl' } = {}) {
  const reihen = umdrehen ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const linien = umdrehen ? [...FILES].reverse() : [...FILES];
  let h = `<div class="card"><div class="bl-brett${klick ? '' : ' stumm'}" role="group" aria-label="Brett">`;
  for (const r of reihen) for (const f of linien) {
    const sq = f + r, p = figuren && figuren[sq];
    const dunkel = feldFarbe(sq) === 'dunkel';
    const rand = koord ? `${f === linien[0] ? `<s class="r">${r}</s>` : ''}${r === reihen[reihen.length - 1] ? `<s class="f">${f}</s>` : ''}` : '';
    h += `<button type="button" class="bl-f ${dunkel ? 'd' : 'l'}${wahl === sq ? ' sel' : ''}${markiert[sq] ? ' ' + markiert[sq] : ''}" data-${attr}="feld" data-sq="${sq}" aria-label="Feld"${klick ? '' : ' disabled'}>${rand}${p ? figurSvg(p.t, p.c) : ''}</button>`;
  }
  return h + '</div></div>';
}
