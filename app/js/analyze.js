// Partie-Analyse: Fehler finden (Inaccuracy / Mistake / Blunder) und in Muster einordnen.
// Reine Logik, läuft im Browser und in Node (siehe tests/).
import { Chess } from '../vendor/chess.js';

export const MATE = 10000;
// Fehlerstufen = Verlust an Gewinnchance in Prozentpunkten (wie chesskit / Lichess)
export const THRESH = { inaccuracy: 10, mistake: 20, blunder: 30 };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export const winPercent = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
export const moveAccuracy = (before, after) => {
  const drop = Math.max(0, before - after);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669 + 1));
};
export const classify = drop =>
  drop >= THRESH.blunder ? 'Blunder' : drop >= THRESH.mistake ? 'Mistake' : drop >= THRESH.inaccuracy ? 'Inaccuracy' : null;

export function phaseOf(chess, moveNumber) {
  let pieces = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'p' && p.type !== 'k') pieces++;
  if (moveNumber <= 10) return 'Eröffnung';
  return pieces <= 6 ? 'Endspiel' : 'Mittelspiel';
}

export function uciToMove(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

/** Einordnung eines Fehlers in ein verständliches Muster. */
export function tagError(fenBefore, myMove, myBestUci, oppBestUci, evalAfterMover) {
  try {
    const before = new Chess(fenBefore);
    const mover = before.turn();
    const opp = mover === 'w' ? 'b' : 'w';
    if (evalAfterMover <= -(MATE - 100)) return 'Matt zugelassen';
    if (!oppBestUci) return 'Sonstiger Fehler';

    const board = new Chess(fenBefore);
    board.move(myMove);
    const om = board.move(uciToMove(oppBestUci)); // Zug des Gegners nach meinem Fehler
    const capturedValue = om.captured ? VALUE[om.captured] : 0;
    const givesCheck = om.san.includes('+') || om.san.includes('#');
    const attackerValue = VALUE[om.piece];
    let targets = 0;
    for (const row of board.board()) for (const p of row) {
      if (!p || p.color !== mover) continue;
      if (!board.attackers(p.square, opp).includes(om.to)) continue;
      const defended = board.attackers(p.square, mover).length > 0;
      if (VALUE[p.type] > attackerValue || !defended) targets++;
    }
    if (capturedValue >= 3) return 'Figur eingestellt';
    if (targets >= 2) return 'Gabel zugelassen';
    if (givesCheck) return 'Gegnerisches Schach übersehen';

    if (myBestUci) {
      const b = new Chess(fenBefore);
      const bm = b.move(uciToMove(myBestUci));
      const sameMove = bm.from === myMove.from && bm.to === myMove.to;
      if (bm.captured && VALUE[bm.captured] >= 3 && !sameMove) return 'Gewinnzug verpasst';
    }
  } catch (e) { /* unklare Stellung: unten Standardwert */ }
  return 'Sonstiger Fehler';
}

/** Gibt {cp (aus Weiss-Sicht), best (UCI)} zurück, ohne Engine bei Matt/Remis. */
async function evaluate(engine, fen, depth, cache) {
  if (cache.has(fen)) return cache.get(fen);
  const c = new Chess(fen);
  let res;
  if (c.isCheckmate()) res = { cp: c.turn() === 'w' ? -MATE : MATE, best: null };
  else if (c.isGameOver()) res = { cp: 0, best: null };
  else res = await engine.evaluate(fen, depth);
  cache.set(fen, res);
  return res;
}

/**
 * Analysiert eine normalisierte Partie (siehe sources.js).
 * onProgress(i, n) wird nach jeder bewerteten Stellung aufgerufen.
 */
export async function analyzeGame(game, engine, { depth = 12, onProgress, shouldStop } = {}) {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const hist = chess.history({ verbose: true });
  if (hist.length < 2) return null;
  const fens = [hist[0].before, ...hist.map(m => m.after)];
  const cache = new Map();
  const evals = [];
  for (let i = 0; i < fens.length; i++) {
    if (shouldStop && shouldStop()) return null;
    evals.push(await evaluate(engine, fens[i], depth, cache));
    if (onProgress) onProgress(i + 1, fens.length);
  }

  const mine = game.me; // 'w' | 'b'
  const sign = mine === 'w' ? 1 : -1;
  const counts = { Inaccuracy: 0, Mistake: 0, Blunder: 0 };
  const errors = [];
  const accs = [];
  hist.forEach((move, i) => {
    if (move.color !== mine) return;
    const wb = winPercent(evals[i].cp * sign);
    const wa = winPercent(evals[i + 1].cp * sign);
    accs.push(moveAccuracy(wb, wa));
    const kind = classify(wb - wa);
    if (!kind) return;
    counts[kind]++;
    const fenBefore = fens[i];
    const number = Number(fenBefore.split(' ')[5]) || Math.floor(i / 2) + 1;
    const bestUci = evals[i].best;
    let best = null;
    if (bestUci) { try { best = new Chess(fenBefore).move(uciToMove(bestUci)).san; } catch (e) { /* ignorieren */ } }
    const entry = {
      move_number: number, san: move.san, best, class: kind,
      win_drop: Math.round((wb - wa) * 10) / 10,
      phase: phaseOf(new Chess(fenBefore), number),
      fen_before: fenBefore, tag: null,
    };
    if (kind !== 'Inaccuracy') {
      entry.tag = tagError(fenBefore, { from: move.from, to: move.to, promotion: move.promotion }, bestUci, evals[i + 1].best, evals[i + 1].cp * sign);
    }
    errors.push(entry);
  });

  return {
    id: game.id, url: game.url, date: game.date, source: game.source, account: game.account,
    color: mine === 'w' ? 'Weiss' : 'Schwarz', result: game.result, time_class: game.timeClass,
    ts: game.ts || 0, my_rating: game.myRating ?? null, opp_rating: game.oppRating ?? null,
    opening: game.opening || 'unbekannt', moves: Math.ceil(hist.length / 2),
    accuracy: accs.length ? Math.round((accs.reduce((a, b) => a + b, 0) / accs.length) * 10) / 10 : null,
    counts, errors,
  };
}
