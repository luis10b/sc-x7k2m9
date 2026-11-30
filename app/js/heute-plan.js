// Reine Logik der Heute-Seite: Zeitformat, passende Partien, Tagesaufgaben, Haken, Woche und Statistik.
// Ohne Oberfläche und ohne Speicher, geprüft in tests/heute-plan.test.mjs.
import { isoVon, plusTage } from './heute-core.js';

export const ZEITFORMATE = { rapid: 'Schnellschach', blitz: 'Blitz', bullet: 'Bullet' };
/** Gewähltes Zeitformat; ohne Auswahl immer Schnellschach (z. B. 10 Min.). */
export const zeitformat = profile => (profile && ZEITFORMATE[profile.timeClass] ? profile.timeClass : 'rapid');

const klein = s => String(s || '').trim().toLowerCase();
/** Partien der eingetragenen Accounts im gewählten Zeitformat (Reihenfolge bleibt). */
export function passendeSpiele(games, profile) {
  const konten = new Set([...(profile.chesscom || []), profile.lichess].map(klein).filter(Boolean));
  const z = zeitformat(profile);
  return games.filter(g => konten.has(klein(g.account)) && g.time_class === z);
}

// ------------------------------------------------------------ Tagesaufgaben
const PARTIE = { rapid: { min: 20, tempo: '10+0 oder 15+10' }, blitz: { min: 10, tempo: '3+2 oder 5+0' }, bullet: { min: 5, tempo: '1+1 oder 2+1' } };
export const partienZiel = (minuten, z) => (minuten >= 120 ? 3 : minuten >= 90 ? 2 : 1) * (z === 'rapid' ? 1 : 2);

/**
 * Aufgaben des Tages, wichtigste zuerst. Die ersten beiden sind immer dabei, weitere nur, solange sie ins Zeitbudget passen.
 * auto = die App erkennt selbst, ob die Aufgabe erledigt ist (ist >= soll). Sonst hakt man selbst ab.
 * stand: {partien, fehler, puz, blind, oeff, end} = heute schon Erledigtes.
 */
export function tagesAufgaben({ minuten = 60, z = 'rapid', pause = false, lichessSpiel = false, fehlerZahl = 0, fokus = null, picks = {}, stand = {} }) {
  const alle = [];
  const ist = k => stand[k] || 0;
  if (!pause) {
    const n = partienZiel(minuten, z);
    alle.push({ key: 'partien', titel: `${n} ${n === 1 ? 'Partie' : 'Partien'} ${ZEITFORMATE[z]}`, info: `${lichessSpiel ? 'Lichess' : 'Chess.com'} · ${PARTIE[z].tempo}`,
      min: n * PARTIE[z].min, soll: n, ist: ist('partien'), auto: true, url: lichessSpiel ? 'https://lichess.org/' : 'https://www.chess.com/play/online' });
  }
  if (fehlerZahl > 0) {
    const n = Math.min(3, fehlerZahl);
    alle.push({ key: 'fehler', titel: `${n} eigene ${n === 1 ? 'Fehlerstellung' : 'Fehlerstellungen'}`, info: 'Fehler ansehen', min: 5, soll: n, ist: ist('fehler'), auto: true, url: '#fehler' });
  }
  if (fokus) alle.push({ key: 'fokus', titel: `Fokus: ${fokus.tag}`, info: 'Lichess-Puzzles · selbst abhaken', min: 10, soll: 1, ist: 0, auto: false, url: fokus.url });
  if (picks.puz) alle.push({ key: 'puz', titel: `3 Puzzles: ${picks.puz.name}`, info: 'Lernen', min: 5, soll: 3, ist: ist('puz'), auto: true, url: '#lernen', ln: `puz:${picks.puz.id}` });
  alle.push({ key: 'blind', titel: 'Blindschach-Training', info: 'Blind · 10 Karten', min: 5, soll: 10, ist: ist('blind'), auto: true, url: '#blind', bl: 'kurs-auf' });
  if (picks.oeff) alle.push({ key: 'oeff', titel: picks.oeff.name, info: 'Eröffnung üben', min: 5, soll: 1, ist: ist('oeff'), auto: true, url: '#lernen', ln: `oeff:${picks.oeff.id}:ueben` });
  if (picks.end) alle.push({ key: 'end', titel: picks.end.name, info: 'Endspiel lösen', min: 5, soll: 1, ist: ist('end'), auto: true, url: '#lernen', ln: `stell:${picks.end.id}` });

  let summe = 0;
  return alle.filter((a, i) => {
    if (i >= 2 && summe + a.min > minuten + 5) return false;
    summe += a.min; return true;
  });
}
export const istFertig = (aufgabe, manuell) => !!manuell || (aufgabe.auto && aufgabe.ist >= aufgabe.soll);

/** Pause, wenn die zwei neusten Partien von heute beide verloren gingen. */
export function pauseFaellig(games, heute) {
  const l = games.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 2);
  return l.length === 2 && l.every(g => g.result === 'Niederlage' && isoVon(new Date((g.ts || 0) * 1000)) === heute);
}

/** Montag bis Sonntag der Woche, in der «heute» liegt. */
export function wocheVon(heute) {
  const [y, m, d] = heute.split('-').map(Number);
  const montag = plusTage(heute, -((new Date(y, m - 1, d).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => plusTage(montag, i));
}

// ------------------------------------------------------------ Statistik
const mittel = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
export const mittelRating = ratings => { const m = mittel(ratings.map(r => r.value).filter(v => v != null)); return m == null ? null : Math.round(m); };

/** Verlauf des Durchschnitts-Ratings über alle Accounts. Jeder Account zählt ab Beginn mit seinem ersten bekannten Wert. */
export function ratingVerlauf(ratings) {
  const mit = ratings.filter(r => r.hist && r.hist.length);
  const stand = mit.map(r => r.hist[0][1]);
  const ereignisse = mit.flatMap((r, i) => r.hist.map(([ts, v]) => ({ ts, v, i }))).sort((a, b) => a.ts - b.ts);
  return ereignisse.map(e => { stand[e.i] = e.v; return Math.round(mittel(stand)); });
}

/** Gleitendes Mittel über n Werte (älteste zuerst), Lücken werden übersprungen. */
export function gleitend(werte, n = 5) {
  const v = werte.filter(x => x != null);
  return v.map((_, i) => mittel(v.slice(Math.max(0, i - n + 1), i + 1)));
}

export const KENNZAHLEN = {
  acc: { name: 'Genauigkeit', wert: g => g.accuracy, text: v => Math.round(v) + ' %', stellen: 0, hochIstGut: true },
  sieg: { name: 'Siege', wert: g => (g.result === 'Sieg' ? 100 : 0), text: v => Math.round(v) + ' %', stellen: 0, hochIstGut: true },
  fehl: { name: 'Fehler', wert: g => (g.counts ? g.counts.Blunder + g.counts.Mistake : null), text: v => (Math.round(v * 10) / 10).toFixed(1), stellen: 1, hochIstGut: false },
};
/** games: neueste zuerst. Wert der letzten 10, Änderung gegenüber den 10 davor (null ohne Vergleich) und Verlaufslinie. */
export function kennzahl(art, games) {
  const k = KENNZAHLEN[art];
  const m = l => mittel(l.map(k.wert).filter(v => v != null));
  const jetzt = m(games.slice(0, 10)), vorher = games.length >= 15 ? m(games.slice(10, 20)) : null;
  const f = 10 ** k.stellen;
  const delta = jetzt != null && vorher != null ? Math.round((jetzt - vorher) * f) / f : null;
  return { name: k.name, text: jetzt == null ? '–' : k.text(jetzt), delta, besser: delta == null || delta === 0 ? null : (delta > 0) === k.hochIstGut,
    linie: gleitend(games.slice(0, 20).map(k.wert).reverse()) };
}
