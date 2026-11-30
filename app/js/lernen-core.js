// Lernen: reine Logik ohne Oberfläche (Linien, Trainer für Puzzles, Endspiele und Eröffnungen). Von tests/lernen.test.mjs geprüft.
import { Chess } from '../vendor/chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Englische SAN-Folge ab der Grundstellung in Halbzüge mit UCI, SAN und Stellung danach. Wirft bei einem unmöglichen Zug. */
export function linie(san, fen = START_FEN) {
  const c = new Chess(fen), out = [];
  String(san).trim().split(/\s+/).filter(Boolean).forEach((s, i) => {
    const m = c.move(s);
    if (!m) throw new Error(`Halbzug ${i} (${s}) ist nicht möglich`);
    out.push({ i, san: m.san, uci: m.from + m.to + (m.promotion || ''), von: m.from, nach: m.to, fen: c.fen(), farbe: m.color });
  });
  return out;
}

/** Stellung nach n Halbzügen einer Linie (n = 0: Grundstellung). */
export const stellungNach = (zuege, n) => (n <= 0 ? START_FEN : zuege[Math.min(n, zuege.length) - 1].fen);

/** Zugnummer wie in der Partie: «1.», «1…» für den Halbzug i. */
export const zugNr = i => (i % 2 === 0 ? `${i / 2 + 1}.` : `${(i - 1) / 2 + 1}…`);

/**
 * Trainer: der Spieler zieht die Züge der Lösung, der Gegner antwortet automatisch.
 * zuege = UCI-Liste, beginnend mit dem ersten Zug der Lösung (Spieler = der, der in fen am Zug ist, oder wie angegeben).
 */
export function neuerTrainer({ fen, zuege, spieler, mattGenuegt = false }) {
  const chess = new Chess(fen);
  return { chess, fen0: fen, zuege, i: 0, spieler: spieler || chess.turn(), mattGenuegt, fehler: 0, fertig: zuege.length === 0, letzter: null, tipp: null, nachricht: '' };
}
const spiele = (t, uci) => {
  const m = t.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (!m) throw new Error('Lösungszug nicht möglich: ' + uci);
  t.i++; t.letzter = { von: m.from, nach: m.to }; t.tipp = null;
  if (t.i >= t.zuege.length) t.fertig = true;
  return m;
};
/** Gegner zieht einen Halbzug, wenn er dran ist. Gibt den Zug zurück oder null. */
export function gegnerZug(t) {
  if (t.fertig || t.chess.turn() === t.spieler) return null;
  return spiele(t, t.zuege[t.i]);
}
/** Ist gerade der Spieler am Zug? */
export const spielerDran = t => !t.fertig && t.chess.turn() === t.spieler;

/** Spielerzug von → nach, bei einer Umwandlung mit gewählter Figur. Rückgabe 'illegal' | 'falsch' | 'richtig'.
 *  Falsche Züge werden nicht gespielt. */
export function spielerZug(t, von, nach, umw) {
  if (!spielerDran(t)) return 'illegal';
  const erwartet = t.zuege[t.i];
  const moegl = t.chess.moves({ verbose: true }).filter(m => m.from === von && m.to === nach && (!umw || !m.promotion || m.promotion === umw));
  if (!moegl.length) return 'illegal';
  const m = moegl.find(x => (x.from + x.to + (x.promotion || '')) === erwartet) || moegl.find(x => x.promotion === 'q') || moegl[0];
  const uci = m.from + m.to + (m.promotion || '');
  const mattAlternative = t.mattGenuegt && m.san.endsWith('#');
  if (uci !== erwartet && !mattAlternative) { t.fehler++; return 'falsch'; }
  t.chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  t.i = mattAlternative ? t.zuege.length : t.i + 1; t.letzter = { von: m.from, nach: m.to }; t.tipp = null;
  if (t.i >= t.zuege.length) t.fertig = true;
  return 'richtig';
}
/** Tipp: das Startfeld des erwarteten Zugs. */
export function tipp(t) { if (spielerDran(t)) t.tipp = t.zuege[t.i].slice(0, 2); return t.tipp; }
/** Lösung als SAN (für die Anzeige nach einem Fehler). */
export function loesungSan(t) {
  if (t.fertig) return '';
  const c = new Chess(t.chess.fen()), u = t.zuege[t.i];
  const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return m ? m.san : '';
}
/** Felder, die die gewählte Figur erreichen darf. */
export const ziele = (chess, von) => chess.moves({ verbose: true }).filter(m => m.from === von).map(m => m.to);
