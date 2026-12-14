// Wie viel Material kann die Seite am Zug durch Schlagen gewinnen? Rechnet den ganzen Abtausch auf einem Feld durch,
// damit ein normaler Tausch nicht als «Figur eingestellt» gilt.
import { Chess } from '../vendor/chess.js';

export const WERT = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** Bester Gewinn durch Schlagen auf diesem Feld (nie negativ: man muss nicht schlagen). */
function tausch(c, feld) {
  const schlaege = c.moves({ verbose: true }).filter(m => m.to === feld && m.captured);
  if (!schlaege.length) return 0;
  const m = schlaege.sort((a, b) => WERT[a.piece] - WERT[b.piece])[0];   // mit der billigsten Figur zuerst
  c.move(m);
  const gewinn = Math.max(0, WERT[m.captured] - tausch(c, feld));
  c.undo();
  return gewinn;
}

/**
 * fen: Stellung nach einem Zug (die Gegenseite ist am Zug). geschlagen: Wert dessen, was dieser Zug selbst geschlagen hat.
 * Gibt {netto, wert, feld, figur}: netto = was unter dem Strich verloren geht (negativ = Gewinn für den Ziehenden),
 * wert/feld/figur = die Figur, die am meisten einbringt.
 */
export function materialVerlust(fen, geschlagen = 0) {
  const c = new Chess(fen);
  let best = { gewinn: 0, wert: 0, feld: null, figur: null };
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured) continue;
    c.move(m);
    const gewinn = WERT[m.captured] - tausch(c, m.to);
    c.undo();
    if (gewinn > best.gewinn) best = { gewinn, wert: WERT[m.captured], feld: m.to, figur: m.captured };
  }
  return { netto: best.gewinn - geschlagen, wert: best.wert, feld: best.feld, figur: best.figur };
}
