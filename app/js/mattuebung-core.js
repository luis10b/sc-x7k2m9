// «König allein»: Startstellungen würfeln, Stand beurteilen und eine Verteidigung ohne Netz. Reine Logik mit chess.js,
// geprüft in tests/matt-lernen.test.mjs. Mit Netz verteidigt die Lichess-Endspieltafel (exakt), siehe js/mattuebung.js.
import { Chess } from '../vendor/chess.js';

const LINIEN = 'abcdefgh';
const feld = (x, y) => LINIEN[x] + (y + 1);
const xy = sq => [LINIEN.indexOf(sq[0]), Number(sq[1]) - 1];
const abstand = (a, b) => { const [p, q] = xy(a), [r, s] = xy(b); return Math.max(Math.abs(p - r), Math.abs(q - s)); };
/** 0 am Rand ... 3 in der Mitte, für beide Richtungen zusammengezählt. */
const mitte = sq => { const [x, y] = xy(sq); return Math.min(x, 7 - x) + Math.min(y, 7 - y); };
const hell = sq => { const [x, y] = xy(sq); return (x + y) % 2 === 1; };

function fenAus(steine) {
  const reihen = [];
  for (let y = 7; y >= 0; y--) {
    let r = '', leer = 0;
    for (let x = 0; x < 8; x++) {
      const s = steine[feld(x, y)];
      if (!s) { leer++; continue; }
      r += (leer || '') + s; leer = 0;
    }
    reihen.push(r + (leer || ''));
  }
  return reihen.join('/') + ' w - - 0 1';
}

/** Zufällige Stellung: Weiss am Zug, nichts hängt, kein Matt in 1, der gegnerische König steht nicht am Rand. */
export function startStellung(art, zufall = Math.random) {
  const wuerfle = () => feld(Math.floor(zufall() * 8), Math.floor(zufall() * 8));
  for (let versuch = 0; versuch < 2000; versuch++) {
    const steine = {}, koenig = feld(1 + Math.floor(zufall() * 6), 1 + Math.floor(zufall() * 6));
    steine[koenig] = 'k';
    const setze = zeichen => {
      for (let i = 0; i < 100; i++) { const f = wuerfle(); if (!steine[f]) { steine[f] = zeichen; return f; } }
      return null;
    };
    const eigener = setze('K');
    const figuren = art.figuren.map(t => ({ t, f: setze(t.toUpperCase()) }));
    if (!eigener || figuren.some(x => !x.f) || abstand(eigener, koenig) < 2) continue;
    const laeufer = figuren.filter(x => x.t === 'b');
    if (laeufer.length === 2 && hell(laeufer[0].f) === hell(laeufer[1].f)) continue;   // sonst gibt es kein Matt
    let c;
    try { c = new Chess(fenAus(steine)); } catch (e) { continue; }
    if (c.isAttacked(koenig, 'w')) continue;
    if (figuren.some(x => abstand(x.f, koenig) === 1 && !c.isAttacked(x.f, 'w'))) continue;
    if (c.moves().some(z => z.endsWith('#'))) continue;
    return c.fen();
  }
  throw new Error('Keine passende Stellung gefunden.');
}

const eigeneFiguren = c => c.board().flat().filter(p => p && p.color === 'w' && p.type !== 'k').length;

/** 'laeuft' | 'matt' | 'patt' | 'figur' (eine Figur ging verloren) | 'grenze' (zu viele Züge). zuege = bisher gespielte eigene Züge. */
export function zustand(chess, art, zuege) {
  if (chess.isCheckmate()) return 'matt';
  if (chess.isStalemate()) return 'patt';
  if (eigeneFiguren(chess) < art.figuren.length) return 'figur';
  if (zuege >= art.grenze) return 'grenze';
  return 'laeuft';
}

/** Zug des einsamen Königs ohne Netz: schlagen, was ungedeckt ist, sonst zur Mitte und dorthin, wo viel Platz bleibt. */
export function verteidigung(chess, zufall = Math.random) {
  let bester = null, wert = -Infinity;
  for (const m of chess.moves({ verbose: true })) {
    chess.move(m);
    const [x, y] = xy(m.to);
    let platz = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const a = x + dx, b = y + dy;
      if ((dx || dy) && a >= 0 && a < 8 && b >= 0 && b < 8 && !chess.isAttacked(feld(a, b), 'w')) platz++;
    }
    chess.undo();
    const w = (m.captured ? 1000 : 0) + mitte(m.to) * 10 + platz * 4 + zufall();
    if (w > wert) { wert = w; bester = m; }
  }
  return bester ? { from: bester.from, to: bester.to } : null;
}

/** Urteil der Endspieltafel (aus Sicht von Schwarz am Zug): Gewinnt Weiss noch, und in wie vielen eigenen Zügen? */
export function tafelUrteil(antwort) {
  const gewinnt = /(^|-)loss$/.test(antwort.ergebnis || '');
  return { gewinnt, bester: antwort.bester || null, matt: gewinnt && Number.isFinite(antwort.matt) ? Math.ceil(Math.abs(antwort.matt) / 2) : null };
}
