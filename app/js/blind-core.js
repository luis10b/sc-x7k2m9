// Blindschach: reine Logik ohne Oberfläche (Felder, deutsche Ansage, Aufgaben). Von tests/blind.test.mjs geprüft.
// Herkunft: Idee und Regeln aus Justins JAIT-Cockpit (Blindschach-Leiter, Blindpartie), hier schlank neu geschrieben.
import { Chess } from '../vendor/chess.js';

export const FILES = 'abcdefgh';
export const FIG_NAME = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
const FIG_KURZ = { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' };

/** a1 ist dunkel: Summe aus Linie (0–7) und Reihe (1–8) ungerade = dunkel. */
export const feldFarbe = sq => ((sq.charCodeAt(0) - 97) + Number(sq[1])) % 2 === 1 ? 'dunkel' : 'hell';

export const alleFelder = () => { const l = []; for (let r = 8; r >= 1; r--) for (const f of FILES) l.push(f + r); return l; };
export const wahl = (liste, rnd = Math.random) => liste[Math.floor(rnd() * liste.length)];

/** Gemischte Kopie (Fisher-Yates). */
export function mische(liste, rnd = Math.random) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Zug in deutscher Kurznotation: Sf3, Lxe5+, Dd8#, 0-0. */
export function sanDe(san) {
  return String(san || '').replace(/^([KQRBN])/, (_, c) => FIG_KURZ[c]).replace(/=([QRBN])/, (_, c) => '=' + FIG_KURZ[c]);
}

/** Zug zum Vorlesen: «Springer f3. Schach.» Der Zug kommt als chess.js-Objekt mit san, piece, to, flags, captured. */
export function sagen(m) {
  if (!m) return '';
  let s;
  if (m.san.startsWith('O-O-O')) s = 'Lange Rochade';
  else if (m.san.startsWith('O-O')) s = 'Kurze Rochade';
  else {
    const schlag = m.captured ? ' schlägt ' : ' ';
    const wer = FIG_NAME[m.piece];
    s = wer + schlag + m.to + (m.promotion ? ' und wird ' + FIG_NAME[m.promotion] : '');
  }
  if (m.san.endsWith('#')) return s + '. Matt.';
  if (m.san.endsWith('+')) return s + '. Schach.';
  return s + '.';
}

/** Legalen Zug von → nach suchen. Umwandlung immer in die Dame. Gibt das Zug-Objekt oder null. */
export function legalerZug(chess, von, nach) {
  const treffer = chess.moves({ verbose: true }).filter(m => m.from === von && m.to === nach);
  if (!treffer.length) return null;
  return treffer.find(m => m.promotion === 'q') || treffer[0];
}

/** Stellung als Karte {feld: {t, c}} aus einer chess.js-Instanz. */
export function figurenKarte(chess) {
  const k = {};
  chess.board().forEach(reihe => reihe.forEach(p => { if (p) k[p.square] = { t: p.type, c: p.color }; }));
  return k;
}

/** Merk-Aufgabe: n verschiedene Figurenarten auf n verschiedenen Feldern (Bauern nie auf Reihe 1 und 8). */
export function merkAufgabe(n, rnd = Math.random) {
  const arten = mische(['n', 'b', 'r', 'q', 'k', 'p'], rnd).slice(0, n);
  const felder = mische(alleFelder(), rnd);
  const figuren = [];
  for (const t of arten) {
    const i = felder.findIndex(f => t !== 'p' || (f[1] !== '1' && f[1] !== '8'));
    const sq = felder.splice(i, 1)[0];
    figuren.push({ sq, t, c: rnd() < 0.5 ? 'w' : 'b' });
  }
  return figuren;
}

/** Kontrollfrage in der Partie: «Was steht auf f6?» (etwa jedes dritte Mal ein leeres Feld). Antwort: Figurenart oder 'leer'. */
export function kontrollFrage(chess, rnd = Math.random) {
  const karte = figurenKarte(chess);
  const belegt = Object.keys(karte), leer = alleFelder().filter(f => !karte[f]);
  const leerFrage = rnd() < 0.3 || !belegt.length;
  const sq = wahl(leerFrage ? leer : belegt, rnd);
  return { sq, soll: karte[sq] ? karte[sq].t : 'leer' };
}

/** Ergebnis einer beendeten Partie aus Sicht des Spielers (Farbe 'w'/'b'). */
export function ergebnis(chess, spieler, aufgegeben) {
  if (aufgegeben) return 'Niederlage';
  if (chess.isCheckmate()) return chess.turn() === spieler ? 'Niederlage' : 'Sieg';
  if (chess.isDraw() || chess.isStalemate()) return 'Remis';
  return 'offen';
}

export { Chess };
