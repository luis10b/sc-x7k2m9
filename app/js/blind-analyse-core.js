// Analyse einer Blindpartie (wie die Partie-Analyse bei chess.com): Bewertung jedes Zugs, Genauigkeit beider Seiten, Kurve,
// Protokoll für das Profil. Reine Rechnung ohne Oberfläche, von tests/blind-analyse.test.mjs geprüft.
import { Chess } from '../vendor/chess.js';
import { winPercent, moveAccuracy, classify } from './analyze.js';

export const KLASSEN = {
  bester: { name: 'Bester Zug', farbe: 'var(--k-bester)' },
  gut: { name: 'Gut', farbe: 'var(--k-gut)' },
  ungenau: { name: 'Ungenau', farbe: 'var(--k-ungenau)' },
  fehler: { name: 'Fehler', farbe: 'var(--k-fehler)' },
  patzer: { name: 'Patzer', farbe: 'var(--k-patzer)' },
};
const MATT = 10000;

/** Die Züge einer Partie aus dem PGN: Liste mit SAN, UCI, Farbe und den Stellungen davor und danach. Wirft bei ungültigem PGN. */
export function zuegeAusPgn(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  const hist = c.history({ verbose: true });
  const fens = hist.length ? [hist[0].before, ...hist.map(m => m.after)] : [c.fen()];
  return { fens, zuege: hist.map((m, i) => ({ i, san: m.san, uci: m.from + m.to + (m.promotion || ''), farbe: m.color, von: m.from, nach: m.to })) };
}

/** Bewertung einer Stellung für die Analyse: Matt und Remis ohne Engine, sonst der Wert der Engine (Weiss-Sicht in Hundertstel-Bauern). */
export function endwert(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -MATT : MATT, best: null, fertig: true };
  if (c.isGameOver()) return { cp: 0, best: null, fertig: true };
  return null;
}

/** Eine Zeile je Zug: Gewinnchance vorher und nachher aus Sicht des Ziehenden, Verlust, Genauigkeit und Klasse. evals[i] = Wert vor Zug i, bests[i] = bester Zug dort (UCI). */
export function zeilen(zuege, evals, bests) {
  return zuege.map((m, i) => {
    if (evals[i] == null || evals[i + 1] == null) return { ...m, klasse: null, drop: null, acc: null, best: bests[i] || null };
    const s = m.farbe === 'w' ? 1 : -1;
    const wb = winPercent(evals[i] * s), wa = winPercent(evals[i + 1] * s);
    const drop = wb - wa, k = classify(drop);
    const klasse = k === 'Blunder' ? 'patzer' : k === 'Mistake' ? 'fehler' : k === 'Inaccuracy' ? 'ungenau' : (bests[i] && bests[i] === m.uci ? 'bester' : 'gut');
    return { ...m, drop: Math.round(drop * 10) / 10, acc: moveAccuracy(wb, wa), klasse, best: bests[i] || null };
  });
}

/** Zusammenfassung je Seite: mittlere Genauigkeit und Zahl der Fehlerarten. */
export function zusammenfassung(z) {
  const seite = f => {
    const l = z.filter(r => r.farbe === f && r.acc != null);
    const zahl = k => l.filter(r => r.klasse === k).length;
    return { n: l.length, acc: l.length ? Math.round(l.reduce((a, r) => a + r.acc, 0) / l.length * 10) / 10 : null, patzer: zahl('patzer'), fehler: zahl('fehler'), ungenau: zahl('ungenau'), bester: zahl('bester') };
  };
  return { w: seite('w'), b: seite('b') };
}

/** Kurve: Gewinnchance von Weiss in Prozent je Stellung (Stellung 0 = vor dem ersten Zug). */
export const kurve = evals => evals.map(cp => (cp == null ? null : Math.round(winPercent(Math.max(-1500, Math.min(1500, cp))) * 10) / 10));

/** Ein Protokolleintrag fürs Profil aus dem Ende-Eintrag der Blindpartie. */
export function protokollEintrag(e, fehlerAlle) {
  const fehler = (fehlerAlle || e.fehler || []).slice(0, 20).map(f => ({ ply: f.ply, nr: f.nr, art: f.art, text: f.text, feld: f.feld || null, fen: f.fen }));
  return {
    id: String(e.am || '') + '|' + String(e.ende || ''), am: e.am || null, ende: e.ende || null, ergebnis: e.ergebnis, grund: e.grund || '', elo: e.elo || null, farbe: e.farbe,
    level: e.level == null ? null : e.level, zuege: e.zuege || 0, eigeneZuege: e.eigeneZuege || 0, illegal: e.illegal || 0, fragenR: e.fragenR || 0, fragenF: e.fragenF || 0,
    strecke: e.besteStrecke || 0, blicke: e.blicke || 0, zurueck: e.zurueck || 0, blind: !!e.blind, pgn: e.pgn || '', fehler, analyse: null,
  };
}

/** Kennzahlen aller Blindpartien fürs Profil. */
export function profilStand(liste) {
  const l = liste || [];
  const mit = l.filter(p => p.analyse && p.analyse.acc != null);
  const mw = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null);
  return {
    n: l.length, siege: l.filter(p => p.ergebnis === 'sieg').length, remis: l.filter(p => p.ergebnis === 'remis').length,
    analysiert: mit.length, acc: mw(mit.map(p => p.analyse.acc)),
    illegal: l.length ? Math.round(l.reduce((s, p) => s + (p.illegal || 0), 0) / l.length * 10) / 10 : null,
    strecke: l.reduce((m, p) => Math.max(m, p.strecke || 0), 0),
  };
}
