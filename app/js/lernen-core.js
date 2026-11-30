// Lernen: reine Logik ohne Oberfläche (Linien, Trainer für Puzzles, Endspiele und Eröffnungen). Von tests/lernen.test.mjs geprüft.
import { Chess } from '../vendor/chess.js';
import { mattZug, verloren, verteidigung } from './matt.js';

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
 * Lichess-Puzzles (mattGenuegt) wie bei Lichess: nur der Lösungszug oder ein Zug, der sofort matt setzt.
 * Endspiel-Übungen mit Matt: Es zählt auch jeder andere Zug, nach dem das Matt in gleich vielen Zügen sicher bleibt.
 * Ab dann («frei») antwortet der Gegner mit seiner besten Verteidigung.
 */
export function neuerTrainer({ fen, zuege, spieler, mattGenuegt = false }) {
  const chess = new Chess(fen);
  return { chess, fen0: fen, zuege, i: 0, spieler: spieler || chess.turn(), mattGenuegt, mattZiel: endetMitMatt(fen, zuege), frei: false, rest: 0,
    antwort: null, fehler: 0, fertig: zuege.length === 0, letzter: null, tipp: null, nachricht: '' };
}
const alsZug = uci => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
function endetMitMatt(fen, zuege) {
  try { const c = new Chess(fen); zuege.forEach(u => c.move(alsZug(u))); return c.isCheckmate(); } catch (e) { return false; }
}
/** So viele eigene Züge bleiben bis zum Matt. */
const eigeneRest = t => (t.frei ? t.rest : Math.ceil((t.zuege.length - t.i) / 2));
const spiele = (t, zug) => {
  const m = t.chess.move(zug);
  if (!m) throw new Error('Lösungszug nicht möglich');
  t.i++; t.letzter = { von: m.from, nach: m.to }; t.tipp = null;
  if (t.chess.isCheckmate() || (!t.frei && t.i >= t.zuege.length)) t.fertig = true;
  return m;
};
/** Gegner zieht einen Halbzug, wenn er dran ist. Gibt den Zug zurück oder null. */
export function gegnerZug(t) {
  if (t.fertig || t.chess.turn() === t.spieler) return null;
  if (!t.frei) return spiele(t, alsZug(t.zuege[t.i]));
  const zug = t.antwort ? alsZug(t.antwort) : verteidigung(t.chess, t.rest);
  t.antwort = null;
  return spiele(t, zug);
}
/** Ist gerade der Spieler am Zug? */
export const spielerDran = t => !t.fertig && t.chess.turn() === t.spieler;

/** Spielerzug von → nach, bei einer Umwandlung mit gewählter Figur. Rückgabe 'illegal' | 'falsch' | 'richtig'.
 *  Falsche Züge werden nicht gespielt. */
export function spielerZug(t, von, nach, umw) {
  if (!spielerDran(t)) return 'illegal';
  const erwartet = t.frei ? null : t.zuege[t.i];
  const moegl = t.chess.moves({ verbose: true }).filter(m => m.from === von && m.to === nach && (!umw || !m.promotion || m.promotion === umw));
  if (!moegl.length) return 'illegal';
  const m = moegl.find(x => (x.from + x.to + (x.promotion || '')) === erwartet) || moegl.find(x => x.promotion === 'q') || moegl[0];
  const zug = { from: m.from, to: m.to, promotion: m.promotion };
  if (m.from + m.to + (m.promotion || '') === erwartet) { spiele(t, zug); return 'richtig'; }
  const rest = eigeneRest(t);
  if (m.san.endsWith('#') && (t.mattGenuegt || t.mattZiel)) { uebernehmen(t, zug); return 'richtig'; }
  if (t.mattZiel && !t.mattGenuegt && rest > 1) {   // nur Endspiel-Übungen, Lichess-Puzzles zählen wie bei Lichess
    t.chess.move(zug);
    const haelt = verloren(t.chess, rest - 1);
    t.chess.undo();
    if (haelt) { uebernehmen(t, zug); t.rest = rest - 1; return 'richtig'; }
  }
  t.fehler++;
  return 'falsch';
}
/** Spielt einen anderen richtigen Zug als den gespeicherten. «fertig» sagt, ob die Aufgabe damit gelöst ist. */
export function uebernehmen(t, zug, fertig = false) {
  const m = t.chess.move(zug);
  t.frei = true; t.i++; t.letzter = { von: m.from, nach: m.to }; t.tipp = null;
  t.fertig = fertig || t.chess.isCheckmate();
  return m;
}
/** Der beste Zug in der jetzigen Stellung als {from, to, san}: aus der Lösung oder (frei) aus der Mattsuche. */
function gesucht(t) {
  if (t.fertig) return null;
  const c = new Chess(t.chess.fen());
  if (!t.frei) return c.move(alsZug(t.zuege[t.i]));
  const san = t.mattZiel ? mattZug(c, t.rest) : null;
  return san ? c.move(san) : null;
}
/** Tipp: das Startfeld des gesuchten Zugs. */
export function tipp(t) { if (spielerDran(t)) { const m = gesucht(t); t.tipp = m ? m.from : null; } return t.tipp; }
/** Lösung als SAN (für die Anzeige nach einem Fehler). */
export function loesungSan(t) { const m = gesucht(t); return m ? m.san : ''; }

/** Aufgabe ohne Matt (z. B. Bauernendspiel): Ist das Ziel nach einem freien Zug erreicht?
 *  gewinn: Umwandlung, oder alle gegnerischen Figuren geschlagen. remis: kein Mattmaterial mehr oder Patt. */
export function zielErreicht(vorher, zug, ziel) {
  const c = new Chess(vorher), gegner = c.turn() === 'w' ? 'b' : 'w';
  const steine = x => x.board().flat().filter(p => p && p.color === gegner && p.type !== 'k').length;
  const hatte = steine(c);
  const m = c.move(zug);
  if (c.isCheckmate()) return true;
  if (ziel === 'remis') return c.isInsufficientMaterial() || c.isStalemate();
  return !!m.promotion || (hatte > 0 && steine(c) === 0);
}

/** Felder, die die gewählte Figur erreichen darf. */
export const ziele = (chess, von) => chess.moves({ verbose: true }).filter(m => m.from === von).map(m => m.to);
