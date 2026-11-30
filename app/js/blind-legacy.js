// Brücke zu den Blindschach-Modulen aus Justins JAIT-Cockpit (Leiter mit 29 Levels, Blindpartie, 64-Schritte-Kurs).
// Die Module sind klassische Skripte (window-Globals). Hier bekommen sie chess.js und einen Engine-Ersatz auf Basis von Luis' engine.js.
import { Chess } from '../vendor/chess.js';
import { Engine } from './engine.js';
import { figurSvg } from './blind-brett.js';

const SKRIPTE = ['blind/learnchessdata.js', 'blind/brett-kurs.js', 'blind/brett-uebungen.js', 'blind/brett-blindpartie.js'];
let bereit = null;

const skript = src => new Promise((ok, nein) => {
  const s = document.createElement('script');
  s.src = new URL('../' + src, import.meta.url).href;
  s.onload = () => ok(); s.onerror = () => nein(new Error('Konnte ' + src + ' nicht laden'));
  document.head.appendChild(s);
});

/** Gegner für die Blindpartie. Ab 1320 mit UCI_Elo, darunter: Skill 0, flache Suche und gelegentlich ein beliebiger legaler Zug. */
function engineErsatz() {
  return {
    create() {
      const e = new Engine();
      return {
        async chooseMove(fen, elo) {
          await e.ready;
          const schwach = elo < 1320;
          e._send('setoption name UCI_LimitStrength value ' + (schwach ? 'false' : 'true'));
          if (schwach) e._send('setoption name Skill Level value 0'); else e._send('setoption name UCI_Elo value ' + Math.round(elo));
          const zufall = schwach && Math.random() < (1320 - elo) / 900;
          if (zufall) {
            const l = new Chess(fen).moves({ verbose: true });
            if (l.length) { const m = l[Math.floor(Math.random() * l.length)]; return { uci: m.from + m.to + (m.promotion || '') }; }
          }
          const r = await e.evaluate(fen, schwach ? 1 : 8);
          return { uci: r.best };
        },
        quit() { e.terminate(); },
      };
    },
  };
}

/** Die gespeicherten Lichess-Puzzles für «Puzzle blind» und «Matt in 2» (dieselben wie im Reiter «Lernen»). */
const puzzles = () => fetch(new URL('../lernen/puzzles.json', import.meta.url)).then(r => {
  if (!r.ok) throw new Error('Konnte die Puzzles nicht laden');
  return r.json();
});

/** Lädt die Cockpit-Module einmal; gibt {BrettUebungen, BrettBlindpartie, BrettKurs} zurück. */
export function ladeBlindModule() {
  if (bereit) return bereit;
  window.Chess = Chess;
  window.LearnChessEngine = engineErsatz();
  window.LearnChessBoard = { glyph: (t, c, extra) => figurSvg(t, c, extra) };   // gleicher Figurensatz wie im Brett der App
  if (!document.querySelector('link[data-blind-css]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.setAttribute('data-blind-css', '1');
    l.href = new URL('../blind/cockpit.css', import.meta.url).href;
    document.head.appendChild(l);
    const h = document.createElement('link'); h.rel = 'stylesheet'; h.setAttribute('data-blind-css', '2');
    h.href = new URL('../blind/haut.css', import.meta.url).href;
    document.head.appendChild(h);
  }
  bereit = SKRIPTE.reduce((p, s) => p.then(() => skript(s)), puzzles().then(d => { window.BlindPuzzles = d; }))
    .then(() => ({ BrettUebungen: window.BrettUebungen, BrettBlindpartie: window.BrettBlindpartie, BrettKurs: window.BrettKurs }))
    .catch(e => { bereit = null; throw e; });
  return bereit;
}
