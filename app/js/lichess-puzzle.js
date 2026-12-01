// Puzzles live von Lichess (gratis, ohne Anmeldung) und die Lichess-Endspieltafel. Gespielt wird in unserer App.
// Ohne Netz nimmt der Reiter «Lernen» die gespeicherten Lichess-Puzzles aus lernen/puzzles.json.
import { Chess } from '../vendor/chess.js';

/** Themengruppe der App → Thema bei Lichess. */
export const WINKEL = {
  matt1: 'mateIn1', matt2: 'mateIn2', matt3: 'mateIn3', gabel: 'fork', fesselung: 'pin', spiess: 'skewer', abzug: 'discoveredAttack',
  ablenkung: 'deflection', opfer: 'sacrifice', koenig: 'exposedKing', grundreihe: 'backRankMate', haengend: 'hangingPiece',
  mittelspiel: 'middlegame', endspiel: 'endgame', freibauer: 'advancedPawn', zugzwang: 'zugzwang', eroeffnung: 'opening',
  // nur live (ohne gespeicherte Aufgaben)
  ersticktes: 'smotheredMate', arabisch: 'arabianMate', anastasia: 'anastasiaMate', boden: 'bodenMate', laeuferpaar: 'doubleBishopMate',
  taubenschwanz: 'dovetailMate', haken: 'hookMate', doppelschach: 'doubleCheck', eingesperrt: 'trappedPiece', roentgen: 'xRayAttack',
  zwischenzug: 'intermezzo', sperren: 'interference', raeumung: 'clearance', verteidiger: 'capturingDefender', stillerzug: 'quietMove', anziehung: 'attraction',
};
/** Schwierigkeit passend zum Rating (Lichess rechnet von etwa 1500 aus). */
export const stufe = r => (r == null ? 'easier' : r < 900 ? 'easiest' : r < 1300 ? 'easier' : r < 1700 ? 'normal' : 'harder');

/** Antwort von Lichess → unser Format [id, Stellung vor dem Gegnerzug, «Gegnerzug Lösung …», Wertung]. Wirft bei Unstimmigem. */
export function ausLichess(j) {
  const sans = String(j.game.pgn).trim().split(/\s+/);
  const c = new Chess();
  sans.slice(0, -1).forEach(s => c.move(s));
  const fen = c.fen();
  const m = c.move(sans[sans.length - 1]);
  const zuege = [m.from + m.to + (m.promotion || ''), ...j.puzzle.solution];
  if (j.puzzle.fen && c.fen().split(' ')[0] !== j.puzzle.fen.split(' ')[0]) throw new Error('Stellung passt nicht zum Puzzle');
  j.puzzle.solution.forEach(u => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));   // wirft bei unmöglichem Zug
  return [j.puzzle.id, fen, zuege.join(' '), j.puzzle.rating];
}

/** Ein neues Puzzle zu einer Themengruppe. */
export async function holePuzzle(gruppe, schwierigkeit) {
  const q = new URLSearchParams({ angle: WINKEL[gruppe] || 'mix', difficulty: schwierigkeit });
  const r = await fetch(`https://lichess.org/api/puzzle/next?${q}`, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('Lichess antwortet mit ' + r.status);
  return ausLichess(await r.json());
}

/** Endspieltafel (bis 7 Steine, exakt): Ergebnis aus Sicht der Seite am Zug und ihr bester Zug. */
export async function tafel(fen) {
  const r = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`, { signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('Endspieltafel antwortet mit ' + r.status);
  const j = await r.json();
  return { ergebnis: j.category, bester: j.moves && j.moves[0] ? j.moves[0].uci : null, matt: j.dtm };   // dtm: Halbzüge bis Matt (bis 5 Steine)
}
