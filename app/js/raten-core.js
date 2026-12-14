// «Wertung raten»: eine echte Partie ansehen und schätzen, wie stark die beiden sind. Reine Logik.
import { Chess } from '../vendor/chess.js';

export const VON = 600, BIS = 2600, SCHRITT = 50;
/** 100 Punkte für genau getroffen, je 5 Wertungspunkte daneben einer weniger. */
export const punkte = (tipp, echt) => Math.max(0, Math.round(100 - Math.abs(tipp - echt) / 5));
export const urteil = p => (p >= 90 ? 'Fast genau!' : p >= 70 ? 'Sehr nah' : p >= 40 ? 'Nicht schlecht' : 'Weit daneben');

/** Nur Turniere mit Zeit zum Nachdenken: Schnellschach, sonst Blitz ab 5 Minuten. Im Bullet patzt jeder, das verrät nichts. */
export function turniere(liste) {
  const gut = (liste || []).filter(x => x.variant?.key === 'standard' && !x.position && x.nbPlayers > 20);
  const lang = gut.filter(x => x.perf?.key === 'rapid' || x.perf?.key === 'classical');
  return lang.length ? lang : gut.filter(x => x.perf?.key === 'blitz' && x.clock?.limit >= 300);
}

/** Eine Partie von Lichess prüfen und kürzen, sonst null. */
export function pruefe(g) {
  if (!g || (g.variant && g.variant !== 'standard') || g.initialFen || !g.moves) return null;
  const w = g.players?.white?.rating, b = g.players?.black?.rating;
  if (!w || !b || Math.abs(w - b) > 200) return null;
  if (/bullet/i.test(g.speed || '') || g.players.white.provisional || g.players.black.provisional) return null;   // zu schnell oder Wertung noch unsicher
  const sans = g.moves.split(' ');
  if (sans.length < 30) return null;
  const c = new Chess();
  try { sans.slice(0, 120).forEach(s => c.move(s)); } catch (e) { return null; }
  return { zuege: c.history({ verbose: true }).map(m => ({ san: m.san, von: m.from, nach: m.to, fen: m.after })), elo: Math.round((w + b) / 2), art: g.speed || '' };
}
