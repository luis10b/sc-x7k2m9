// «Deine Fehler»: eigene Fehlerstellungen als Puzzle, mit Wiederholung. Reine Logik, geprüft in tests/modi.test.mjs.
import { Chess } from '../vendor/chess.js';

export const ABSTAENDE = [1, 3, 7, 21, 60];   // Tage bis zur nächsten Wiederholung
const spaeter = (tag, n) => { const d = new Date(tag + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Aus geholten Partien (errors) und App-Partien (analyse.reihen): [{id, fen, farbe, best (SAN), gespielt, info, am}]. */
export function aufgaben(partien = [], appPartien = []) {
  const out = [];
  for (const g of partien) for (const e of g.errors || []) {
    if (e.class === 'Inaccuracy' || !e.best || !e.fen_before) continue;
    out.push({ id: `${g.id}:${e.move_number}`, fen: e.fen_before, farbe: e.fen_before.split(' ')[1], best: e.best, gespielt: e.san, info: e.tag || '', am: g.date || '' });
  }
  for (const r of appPartien) {
    const reihen = r.analyse && r.analyse.reihen;
    if (!reihen || !r.pgn || !r.gegner || r.gegner.art === 'zweit') continue;
    let hist;
    try { const c = new Chess(); c.loadPgn(r.pgn); hist = c.history({ verbose: true }); } catch (e) { continue; }
    for (const z of reihen) {
      if (z.farbe !== r.farbe || !['fehler', 'patzer', 'verpasst'].includes(z.klasse) || !z.best || !hist[z.i]) continue;
      try {
        const fen = hist[z.i].before;
        const m = new Chess(fen).move({ from: z.best.slice(0, 2), to: z.best.slice(2, 4), promotion: z.best[4] });
        out.push({ id: `${r.id}:${z.i}`, fen, farbe: r.farbe, best: m.san, gespielt: z.san, info: '', am: (r.am || '').slice(0, 10) });
      } catch (e) { /* passt nicht zusammen: auslassen */ }
    }
  }
  return out.sort((a, b) => b.am.localeCompare(a.am));
}

/** Was heute dran ist: fällige Wiederholungen zuerst, dann Neues. */
export function faellig(liste, stand, heute) {
  const wieder = liste.filter(a => stand[a.id] && stand[a.id].faellig <= heute);
  return [...wieder, ...liste.filter(a => !stand[a.id])];
}

/** Ergebnis merken: richtig rückt weiter nach hinten, falsch kommt morgen wieder. */
export function merke(stand, id, richtig, heute) {
  const st = richtig ? Math.min(ABSTAENDE.length, ((stand[id] && stand[id].st) || 0) + 1) : 0;
  return { ...stand, [id]: { st, faellig: spaeter(heute, ABSTAENDE[Math.max(0, st - 1)]) } };
}

const nackt = san => String(san).replace(/[+#!?]/g, '');
export const istLoesung = (aufgabe, san) => nackt(aufgabe.best) === nackt(san);

export const PHASEN = ['Eröffnung', 'Mittelspiel', 'Endspiel'];
/** Zahlen für die Fehler-Seite aus geholten Partien (neueste zuerst). Ungenauigkeiten zählen nicht. */
export function uebersicht(games) {
  const liste = [], muster = {}, phasen = {};
  for (const g of games) for (const e of g.errors || []) {
    if (e.class === 'Inaccuracy' || !e.fen_before) continue;
    liste.push({ g, e });
    const t = e.tag || 'Sonstiger Fehler';
    muster[t] = (muster[t] || 0) + 1;
    phasen[e.phase] = (phasen[e.phase] || 0) + 1;
  }
  return {
    liste, phasen, muster: Object.entries(muster).sort((a, b) => b[1] - a[1]),
    proPartie: games.length ? liste.length / games.length : 0,
    patzer: liste.filter(x => x.e.class === 'Blunder').length,
    sauber: games.filter(g => !(g.errors || []).some(e => e.class === 'Blunder')).length,
  };
}
