// Reine Logik für die Brett-Bedienung (Premoves, Umwandlung, Schach). Ohne Oberfläche, geprüft in tests/brett.test.mjs.
// Figurenkarte wie in blind-brett.js: {feld: {t: 'k'|'q'|'r'|'b'|'n'|'p', c: 'w'|'b'}}
import { Chess } from '../vendor/chess.js';

const L = 'abcdefgh';
const feld = (x, y) => (x >= 0 && x < 8 && y >= 0 && y < 8 ? L[x] + (y + 1) : null);

/** Feld des Königs, der in dieser Stellung im Schach steht, sonst null. */
export function schachFeld(fen) {
  let c;
  try { c = new Chess(fen); } catch (e) { return null; }
  if (!c.inCheck()) return null;
  const am = c.turn();
  for (const reihe of c.board()) for (const p of reihe) if (p && p.type === 'k' && p.color === am) return p.square;
  return null;
}

/** Felder für einen Premove: alles, was die Figur ihrer Gangart nach erreichen könnte. Was dazwischen steht, zählt nicht,
 *  denn bis zum eigenen Zug kann sich das Brett noch ändern. */
export function vorZiele(figuren, von) {
  const p = figuren[von];
  if (!p) return [];
  const x = L.indexOf(von[0]), y = Number(von[1]) - 1, aus = [];
  const dazu = (dx, dy) => { const f = feld(x + dx, y + dy); if (f) aus.push(f); };
  const strahlen = richtungen => richtungen.forEach(([dx, dy]) => { for (let i = 1; i < 8; i++) dazu(dx * i, dy * i); });
  const gerade = [[1, 0], [-1, 0], [0, 1], [0, -1]], schraeg = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (p.t === 'n') [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(([a, b]) => dazu(a, b));
  else if (p.t === 'b') strahlen(schraeg);
  else if (p.t === 'r') strahlen(gerade);
  else if (p.t === 'q') strahlen([...gerade, ...schraeg]);
  else if (p.t === 'k') {
    [...gerade, ...schraeg].forEach(([a, b]) => dazu(a, b));
    if (x === 4 && y === (p.c === 'w' ? 0 : 7)) { dazu(2, 0); dazu(-2, 0); }   // Rochade
  } else {
    const vor = p.c === 'w' ? 1 : -1;
    dazu(0, vor); dazu(1, vor); dazu(-1, vor);
    if (y === (p.c === 'w' ? 1 : 6)) dazu(0, 2 * vor);
  }
  return aus;
}

export const brauchtUmwandlung = (figuren, von, nach) => !!figuren[von] && figuren[von].t === 'p' && (nach[1] === '8' || nach[1] === '1');

/** Das Brett, wie es nach den vorgemerkten Zügen aussähe (nur Anzeige). liste: [{von, nach, umw}] */
export function mitPremoves(figuren, liste) {
  const k = { ...figuren };
  for (const { von, nach, umw } of liste) {
    const p = k[von];
    if (!p) continue;
    delete k[von];
    k[nach] = p.t === 'p' && (nach[1] === '8' || nach[1] === '1') ? { t: umw || 'q', c: p.c } : p;
    if (p.t === 'k' && Math.abs(L.indexOf(nach[0]) - L.indexOf(von[0])) === 2) {   // Rochade: der Turm kommt mit
      const lang = nach[0] === 'c', turm = (lang ? 'a' : 'h') + von[1];
      if (k[turm] && k[turm].t === 'r') { k[(lang ? 'd' : 'f') + von[1]] = k[turm]; delete k[turm]; }
    }
  }
  return k;
}
