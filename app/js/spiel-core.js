// Spielen in der App: Regeln einer Partie, Uhr, Bots und App-Wertung. Reine Logik ohne Oberfläche und Speicher,
// geprüft in tests/spiel.test.mjs. Eine Partie ist ein einfaches Objekt, damit man sie jederzeit speichern kann.
import { Chess } from '../vendor/chess.js';
import { winPercent } from './analyze.js';

/** zufall = Anteil völlig beliebiger Züge, streuung = wie oft auch schwächere Züge gewählt werden (Gewinnchance in Punkten),
 *  tiefe = Suchtiefe. Ab 1320 spielt Stockfish selbst auf diese Stärke (uci). Die Stärken sind ungefähre Werte. */
export const BOTS = [
  { id: 'bruno', name: 'Bauer Bruno', figur: 'p', elo: 250, zufall: 0.4, streuung: 26, tiefe: 3 },
  { id: 'sara', name: 'Springer Sara', figur: 'n', elo: 500, zufall: 0.22, streuung: 17, tiefe: 4 },
  { id: 'leo', name: 'Läufer Leo', figur: 'b', elo: 800, zufall: 0.09, streuung: 11, tiefe: 5 },
  { id: 'tara', name: 'Turm Tara', figur: 'r', elo: 1100, zufall: 0.03, streuung: 6, tiefe: 6 },
  { id: 'dana', name: 'Dame Dana', figur: 'q', elo: 1500, uci: true, tiefe: 10 },
  { id: 'kai', name: 'König Kai', figur: 'k', elo: 2000, uci: true, tiefe: 12 },
];
export const bot = id => BOTS.find(b => b.id === id) || null;

export const ZEITEN = [
  { id: '0', name: 'Ohne' }, { id: '3+2', name: '3+2' }, { id: '5+0', name: '5 Min.' }, { id: '10+0', name: '10 Min.' }, { id: '15+10', name: '15+10' },
];
/** «10+5» → {start, plus} in Millisekunden; ohne Uhr null. */
export function zeitAus(id) {
  const m = /^(\d+)\+(\d+)$/.exec(id || '');
  return m ? { start: Number(m[1]) * 60000, plus: Number(m[2]) * 1000 } : null;
}

/** gegner: {art: 'bot', id} oder {art: 'zweit'} (zu zweit an einem Gerät). farbe = eigene Farbe. */
export function neuePartie({ gegner, farbe = 'w', zeit = '0', jetzt = Date.now() }) {
  const z = zeitAus(zeit);
  return { id: 'app:' + jetzt, am: new Date(jetzt).toISOString(), gegner, farbe, zeit, zuege: [], uhr: z ? { w: z.start, b: z.start } : null, ende: null, zurueck: false };
}

/** Das Brett der Partie (mit Zugfolge, damit auch die dreifache Wiederholung erkannt wird). */
export function brettAus(p) {
  const c = new Chess();
  p.zuege.forEach(san => c.move(san));
  return c;
}

/** Ergebnis laut Stellung, sonst null. */
export function stellungsEnde(c) {
  if (c.isCheckmate()) return { resultat: c.turn() === 'w' ? '0-1' : '1-0', grund: 'Schachmatt' };
  const remis = grund => ({ resultat: '1/2-1/2', grund });
  if (c.isStalemate()) return remis('Patt');
  if (c.isInsufficientMaterial()) return remis('Zu wenig Material');
  if (c.isThreefoldRepetition()) return remis('Dreimal dieselbe Stellung');
  if (c.isDrawByFiftyMoves()) return remis('50-Züge-Regel');
  return null;
}

/** Spielt einen Zug. Gibt den Zug zurück oder null, wenn er nicht geht. Zeitzuschlag und Spielende inklusive. */
export function ziehe(p, von, nach, umw) {
  if (p.ende) return null;
  const c = brettAus(p);
  const m = c.moves({ verbose: true }).find(x => x.from === von && x.to === nach && (!x.promotion || x.promotion === (umw || 'q')));
  if (!m) return null;
  const zug = c.move(m.san);
  const z = zeitAus(p.zeit);
  if (p.uhr && z && p.zuege.length) p.uhr[zug.color] += z.plus;
  p.zuege.push(zug.san);
  p.ende = stellungsEnde(c);
  return zug;
}

const amZug = p => (p.zuege.length % 2 ? 'b' : 'w');
const andere = f => (f === 'w' ? 'b' : 'w');
/** Hat diese Farbe noch etwas, womit man mattsetzen kann? */
const kannGewinnen = (c, farbe) => {
  const f = c.board().flat().filter(s => s && s.color === farbe && s.type !== 'k');
  return f.length > 1 || f.some(s => 'prq'.includes(s.type));
};

/** Zeit läuft ab dem ersten Zug für die Seite am Zug. Gibt true zurück, wenn dadurch die Partie endet. */
export function uhrTick(p, ms) {
  if (!p.uhr || p.ende || !p.zuege.length) return false;
  const f = amZug(p);
  p.uhr[f] = Math.max(0, p.uhr[f] - ms);
  if (p.uhr[f] > 0) return false;
  p.ende = kannGewinnen(brettAus(p), andere(f))
    ? { resultat: f === 'w' ? '0-1' : '1-0', grund: 'Zeit abgelaufen' }
    : { resultat: '1/2-1/2', grund: 'Zeit abgelaufen, aber kein Mattmaterial' };
  return true;
}
/** 4:05, unter 10 Sekunden mit Zehntel. */
export function uhrText(ms) {
  if (ms < 10000) return `0:0${(Math.floor(ms / 100) / 10).toFixed(1)}`;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function aufgeben(p, farbe) { if (!p.ende) p.ende = { resultat: farbe === 'w' ? '0-1' : '1-0', grund: 'Aufgegeben' }; }

/** Nimmt Züge zurück, bis wieder man selbst dran ist (gegen Bots zwei Halbzüge). Die Partie zählt dann nicht mehr. */
export function zuruecknehmen(p) {
  if (p.ende) return false;
  const eigene = p.gegner.art !== 'zweit' ? p.farbe : andere(amZug(p));
  let n = p.zuege.length;
  do { n--; } while (n >= 0 && (n % 2 ? 'b' : 'w') !== eigene);
  if (n < 0) return false;
  p.zuege.length = n; p.zurueck = true;
  return true;
}

/** 'sieg' | 'remis' | 'niederlage' aus Sicht der Farbe. */
export function ergebnisFuer(p, farbe = p.farbe) {
  if (!p.ende) return null;
  if (p.ende.resultat === '1/2-1/2') return 'remis';
  return (p.ende.resultat === '1-0') === (farbe === 'w') ? 'sieg' : 'niederlage';
}
export const eigeneZuege = p => Math.floor((p.zuege.length + (p.farbe === 'w' ? 1 : 0)) / 2);
/** Für die App-Wertung zählen Bot-Partien ohne zurückgenommene Züge. */
export const zaehlt = p => p.gegner.art === 'bot' && !p.zurueck && !!p.ende;

export function pgnVon(p, { weiss = 'Weiss', schwarz = 'Schwarz' } = {}) {
  const c = brettAus(p);
  c.setHeader('White', weiss); c.setHeader('Black', schwarz); c.setHeader('Date', p.am.slice(0, 10).replace(/-/g, '.'));
  c.setHeader('Result', p.ende ? p.ende.resultat : '*');
  return c.pgn();
}

// ------------------------------------------------------------ Bots
/** Wählt den Zug eines Bots. suche: {best, zuege: [{zug, cp}]} aus Sicht der Seite am Zug; alle = alle legalen Züge (UCI). */
export function waehleBotZug(suche, b, alle, zufall = Math.random) {
  if (b.uci) return suche.best || alle[0];
  if (zufall() < b.zufall) return alle[Math.floor(zufall() * alle.length)];
  const liste = (suche.zuege || []).map(z => ({ zug: z.zug, w: winPercent(z.cp) }));
  if (!liste.length) return suche.best || alle[0];
  const top = Math.max(...liste.map(z => z.w));
  const gewicht = liste.map(z => Math.exp((z.w - top) / b.streuung));
  let r = zufall() * gewicht.reduce((a, x) => a + x, 0);
  for (let i = 0; i < liste.length; i++) { r -= gewicht[i]; if (r <= 0) return liste[i].zug; }
  return liste[liste.length - 1].zug;
}

// ------------------------------------------------------------ App-Wertung (Elo)
export const START_WERTUNG = 800;
/** Beginnt beim Schnitt der bekannten Wertungen, sonst bei 800. */
export function startWertung(ratings = []) {
  const w = ratings.map(r => r.value).filter(v => v != null);
  return w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length) : START_WERTUNG;
}
/** punkte: 1 Sieg, 0.5 Remis, 0 Niederlage. Die ersten 20 Partien bewegen die Wertung stärker. */
export function neueWertung(alt, gegner, punkte, bisher) {
  const erwartet = 1 / (1 + 10 ** ((gegner - alt) / 400));
  return Math.max(100, Math.round(alt + (bisher < 20 ? 40 : 20) * (punkte - erwartet)));
}
export const PUNKTE = { sieg: 1, remis: 0.5, niederlage: 0 };
