// Eröffnungen und Partien blind lernen: reine Logik (Ansage, Zugeingabe als Text, Kontrollfragen, Meisterpartien).
// Von tests/blind-eroeffnung.test.mjs geprüft. Zugfolgen in englischer SAN, Halbzug 0 = erster Zug von Weiss.
import { Chess } from '../vendor/chess.js';

export const FIG_DE = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
const FARBE_DE = { w: 'weisse', b: 'schwarze' };

/** Meisterpartien und Fallen zum blinden Nachverfolgen. fuer = die Seite, die du beim Nachspielen übernimmst. */
export const SPIELE = [
  { id: 'oper', name: 'Opernpartie', kurz: 'Morphy 1858: Opfer, Opfer, Matt', fuer: 'w',
    zuege: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    kommentare: { 2: 'Der Springer greift e5 an.', 6: 'Weiss tauscht im Zentrum und öffnet die d-Linie.', 12: 'Die Dame greift f7 und b7 gleichzeitig an.', 18: 'Ein Springeropfer, das die Linien öffnet.', 22: 'Die lange Rochade stellt den Turm auf die offene d-Linie.', 24: 'Das erste Turmopfer: Der Springer d7 war gefesselt.', 30: 'Das Damenopfer: Der Springer muss nehmen.', 32: 'Matt durch Turm d8, gedeckt vom Läufer b5 und Turm d1 auf der Linie.' } },
  { id: 'schaefer', name: 'Schäfermatt', kurz: 'Matt in vier Zügen', fuer: 'w',
    zuege: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
    kommentare: { 2: 'Der Läufer zielt auf f7, den schwächsten Punkt.', 4: 'Die Dame droht Dxf7 matt.', 6: 'Das Matt: Die Dame steht auf f7, gedeckt vom Läufer c4. Merke dir die Abwehr: ...g6 oder ...Dd8.' } },
  { id: 'narr', name: 'Narrenmatt', kurz: 'Das schnellste Matt der Schachgeschichte', fuer: 'b',
    zuege: 'f3 e5 g4 Qh4#',
    kommentare: { 0: 'Weiss öffnet die Diagonale zum König selbst.', 2: 'Noch ein Bauernzug schwächt den König weiter.', 3: 'Matt auf h4. Das ist die einzige Partie, die nur vier Halbzüge braucht.' } },
  { id: 'legal', name: 'Légals Matt', kurz: 'Eine Dame opfern, mit zwei Springern und Läufer mattsetzen', fuer: 'w',
    zuege: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
    kommentare: { 8: 'Das Opfer: Der Springer schlägt e5, die Dame d1 hängt.', 10: 'Der Läufer gibt Schach.', 12: 'Matt durch den Springer. Der König kann nirgends hin.' } },
];

/** Zug zum Ansagen: «Springer f3.», «Bauer schlägt e5.», «Kurze Rochade. Schach.», «… Matt.» */
export function ansage(m) {
  if (!m) return '';
  let s;
  if (m.san.startsWith('O-O-O')) s = 'Lange Rochade';
  else if (m.san.startsWith('O-O')) s = 'Kurze Rochade';
  else s = FIG_DE[m.piece] + (m.captured ? ' schlägt ' : ' ') + m.to + (m.promotion ? ' und wird ' + FIG_DE[m.promotion] : '');
  if (m.san.endsWith('#')) return s + '. Matt.';
  if (m.san.endsWith('+')) return s + '. Schach.';
  return s + '.';
}

const DE2EN = { K: 'K', D: 'Q', T: 'R', L: 'B', S: 'N' };
const ohneZeichen = s => s.replace(/[+#x]/g, '');
/** Text wie «Sf3», «exd5», «Lxe5», «0-0», «e8=D» in einen legalen Zug der Stellung übersetzen. Null bei unlesbar oder mehrdeutig. */
export function zugAusText(chess, text) {
  let t = String(text || '').trim();
  if (!t) return null;
  t = t.replace(/0/g, 'O').replace(/^([KDTLS])/, (_, c) => DE2EN[c]).replace(/=([DTLS])/, (_, c) => '=' + DE2EN[c]);
  const ziel = ohneZeichen(t);
  const treffer = chess.moves({ verbose: true }).filter(m => ohneZeichen(m.san) === ziel);
  return treffer.length === 1 ? treffer[0] : null;
}

/** Figurenkarte {feld: {t, c}} der Stellung. */
export function figuren(chess) {
  const k = {};
  chess.board().forEach(r => r.forEach(p => { if (p) k[p.square] = { t: p.type, c: p.color }; }));
  return k;
}
const mische = (l, rnd) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Kontrollfrage zur Stellung, abwechselnd «Was steht auf X?» und «Wo steht …?». Antwort: Figurenart ('leer' möglich) oder Feld. */
export function kontrollFrage(chess, art, rnd = Math.random) {
  const k = figuren(chess);
  if (art === 'wo') {
    const zaehl = {};
    Object.entries(k).forEach(([sq, p]) => { const key = p.c + p.t; (zaehl[key] = zaehl[key] || []).push(sq); });
    const einzeln = Object.keys(zaehl).filter(key => zaehl[key].length === 1 && key[1] !== 'p');
    if (einzeln.length) {
      const key = mische(einzeln, rnd)[0], sq = zaehl[key][0];
      return { art: 'wo', text: `Wo steht der ${key[0] === 'w' ? 'weisse' : 'schwarze'} ${FIG_DE[key[1]]}?`, soll: sq };
    }
  }
  const belegt = Object.keys(k), leer = [];
  for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) if (!k[f + r]) leer.push(f + r);
  const leerFrage = rnd() < 0.25;
  const sq = mische(leerFrage ? leer : belegt, rnd)[0];
  return { art: 'was', text: `Was steht auf ${sq}?`, feld: sq, soll: k[sq] ? k[sq].t : 'leer' };
}

/** Stand der Eröffnung als Liste von Halbzügen mit Ansage. Wirft, wenn ein Zug nicht möglich ist. */
export function durchspielen(san) {
  const c = new Chess(), out = [];
  String(san).trim().split(/\s+/).forEach((s, i) => {
    const m = c.move(s);
    if (!m) throw new Error(`Halbzug ${i} (${s}) ist nicht möglich`);
    out.push({ i, san: m.san, uci: m.from + m.to + (m.promotion || ''), von: m.from, nach: m.to, farbe: m.color, ansage: ansage(m), fen: c.fen() });
  });
  return out;
}
