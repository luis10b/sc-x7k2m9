// Brett für den Blind-Reiter: leer (zum Antippen) oder mit Figuren (zum kurzen Zeigen). Stil wie die Karten der App.
import { FILES, feldFarbe } from './blind-core.js';

const GLYPHE = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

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
    h += `<button type="button" class="bl-f ${dunkel ? 'd' : 'l'}${wahl === sq ? ' sel' : ''}${markiert[sq] ? ' ' + markiert[sq] : ''}" data-${attr}="feld" data-sq="${sq}" aria-label="Feld"${klick ? '' : ' disabled'}>${rand}${p ? `<i class="${p.c}">${GLYPHE[p.t]}</i>` : ''}</button>`;
  }
  return h + '</div></div>';
}
