// Reiter «Analyse»: alle letzten Partien, egal welches Zeitformat. Reine Logik, von tests/partien.test.mjs geprüft.
import { accAus, partieWertung } from './review-core.js';

export const FILTER = [['alle', 'Alle'], ['bullet', 'Bullet'], ['blitz', 'Blitz'], ['rapid', 'Schnell'], ['daily', 'Fern']];
const GLEICH = { ultraBullet: 'bullet', classical: 'rapid', correspondence: 'daily' };
export const formatVon = z => GLEICH[z] || z || 'rapid';

const klein = s => String(s || '').trim().toLowerCase();
const kopf = (pgn, k) => { const m = new RegExp(`\\[${k} "([^"]*)"\\]`).exec(pgn || ''); return m ? m[1] : ''; };

/** Frisch geholte und schon analysierte Partien zu einer Liste, neueste zuerst.
 *  letzte: aus Chess.com geholt, analysiert: fürs Training gerechnet, review: angesehene Partie-Analysen. */
export function zusammen(letzte, analysiert, review, profil) {
  const konten = new Set((profil.chesscom || []).map(klein).filter(Boolean));
  const nach = new Map();
  for (const g of letzte) nach.set(g.id, { ...g, format: formatVon(g.timeClass), acc: null, fehler: null });
  for (const g of analysiert) {
    const farbe = g.color === 'Weiss' ? 'w' : 'b';
    const alt = nach.get(g.id) || {
      id: g.id, account: g.account, ts: g.ts || 0, date: g.date, farbe, result: g.result, url: g.url, pgn: g.pgn || null,
      format: formatVon(g.time_class), gegner: kopf(g.pgn, farbe === 'w' ? 'Black' : 'White'), gegnerElo: null,
      opening: g.opening, zuege: g.moves,
    };
    const fehler = g.counts ? g.counts.Blunder + g.counts.Mistake : null;
    nach.set(g.id, { ...alt, pgn: alt.pgn || g.pgn || null, acc: g.accuracy ?? null, fehler });
  }
  for (const g of nach.values()) {
    const a = review[g.id];
    const acc = a ? accAus(a) : null;
    if (acc && acc[g.farbe] != null) g.acc = acc[g.farbe];   // die gründliche Analyse ist genauer
    g.wertung = a ? partieWertung(a.evals, g.farbe, g.farbe === 'w' ? g.eloW : g.eloB, g.format) : null;
  }
  return [...nach.values()].filter(g => konten.has(klein(g.account))).sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

export function kennzahlen(liste) {
  const zahl = r => liste.filter(g => g.result === r).length;
  const accs = liste.map(g => g.acc).filter(a => a != null);
  return {
    n: liste.length, siege: zahl('Sieg'), niederlagen: zahl('Niederlage'), remis: zahl('Remis'),
    gerechnet: accs.length,
    acc: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null,
  };
}

/** Überschrift für einen Tag: «Heute», «Gestern», sonst Tag und Monat. ts in Sekunden. */
export function tagName(ts, jetzt = new Date()) {
  const d = new Date(ts * 1000);
  const tag = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const abstand = Math.round((tag(jetzt) - tag(d)) / 86400000);
  if (abstand === 0) return 'Heute';
  if (abstand === 1) return 'Gestern';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
}

/** Von den zuletzt beendeten Partien je Account die, die noch nicht in der Liste stehen und noch nicht gemeldet wurden
 *  (manche, etwa ohne Züge, kommen nie in die Liste). */
export function unbekannte(liste, neuste, gemeldet) {
  const da = new Set(liste.map(g => g.id));
  return neuste.filter(id => id && !da.has(id) && !gemeldet.has(id));
}
