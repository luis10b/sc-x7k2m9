// Reine Logik der Heute-Seite: Zeitformat, passende Partien, Tagesaufgaben, Haken, Woche und Statistik.
// Ohne Oberfläche und ohne Speicher, geprüft in tests/heute-plan.test.mjs.
import { isoVon, plusTage } from './heute-core.js';

export const ZEITFORMATE = { rapid: 'Schnellschach', blitz: 'Blitz', bullet: 'Bullet' };
/** Gewähltes Zeitformat; ohne Auswahl immer Schnellschach (z. B. 10 Min.). */
export const zeitformat = profile => (profile && ZEITFORMATE[profile.timeClass] ? profile.timeClass : 'rapid');

/** Begrüssung oben auf «Heute», mit dem Namen aus dem Profil, falls einer eingetragen ist. */

const klein = s => String(s || '').trim().toLowerCase();
/** Das Ziel-Rating gilt für das Zeitformat, in dem es eingetragen wurde; in den anderen zählt die nächste Hunderterstufe. */
export const zielFuer = profile => (profile && profile.goal && (profile.goalTc || zeitformat(profile)) === zeitformat(profile) ? profile.goal : null);
/** Profil mit neu gewähltem Zeitformat; merkt sich dabei, wozu ein vorhandenes Ziel gehört. */
export const mitZeitformat = (profile, z) => ({ ...profile, timeClass: z, goalTc: profile.goalTc || (profile.goal ? zeitformat(profile) : null) });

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

/** Auf «Heute» zählt nur dieser Zeitraum; alles zusammen steht im Profil. */
export const TAGE_STATISTIK = 7;

/** Verlauf des Durchschnitts-Ratings über alle Accounts. Jeder Account zählt ab Beginn mit seinem ersten bekannten Wert. */
export function ratingPunkte(ratings) {
  const mit = ratings.filter(r => r.hist && r.hist.length);
  const stand = mit.map(r => r.hist[0][1]);
  const ereignisse = mit.flatMap((r, i) => r.hist.map(([ts, v]) => ({ ts, v, i }))).sort((a, b) => a.ts - b.ts);
  return ereignisse.map(e => { stand[e.i] = e.v; return { ts: e.ts, v: Math.round(mittel(stand)) }; });
}
/** Werte seit «ab»; der letzte Wert davor ist der Startwert. Leer, wenn seit «ab» nicht gespielt wurde. */
export function ratingFenster(punkte, ab) {
  const neu = punkte.filter(p => p.ts >= ab);
  if (!neu.length) return [];
  const davor = punkte.filter(p => p.ts < ab).pop();
  return (davor ? [davor, ...neu] : neu).map(p => p.v);
}

/** Gleitendes Mittel über n Werte (älteste zuerst), Lücken werden übersprungen. */
export function gleitend(werte, n = 5) {
  const v = werte.filter(x => x != null);
  return v.map((_, i) => mittel(v.slice(Math.max(0, i - n + 1), i + 1)));
}

export const KENNZAHLEN = {
  acc: { name: 'Genauigkeit', text: v => Math.round(v) + ' %', stellen: 0, hochIstGut: true },
  sieg: { name: 'Siege', text: v => Math.round(v) + ' %', stellen: 0, hochIstGut: true },
  fehl: { name: 'Fehler', text: v => (Math.round(v * 10) / 10).toFixed(1), stellen: 1, hochIstGut: false },
};
/** Messwerte {ts, v} je Kennzahl. Genauigkeit und Fehler gibt es nur für analysierte Partien, Siege für alle geladenen. */
export const messwerte = {
  acc: games => games.filter(g => g.accuracy != null).map(g => ({ ts: g.ts || 0, v: g.accuracy })),
  fehl: games => games.filter(g => g.counts).map(g => ({ ts: g.ts || 0, v: g.counts.Blunder + g.counts.Mistake })),
  sieg: ratings => ratings.flatMap(r => (r.hist || []).filter(h => h[2]).map(h => ({ ts: h[0], v: h[2] === 'Sieg' ? 100 : 0 }))),
};
/** Mittel der letzten «tage» Tage vor «jetzt» (Sekunden), ohne «tage» über alles. delta vergleicht mit dem gleich langen
 *  Zeitraum davor und bleibt null, wenn dort weniger als 5 Werte liegen. */
export function kennzahl(art, punkte, jetzt = 0, tage = null) {
  const k = KENNZAHLEN[art];
  const alle = punkte.slice().sort((a, b) => a.ts - b.ts);
  const ab = tage ? jetzt - tage * 86400 : -Infinity;
  const hier = alle.filter(p => p.ts >= ab);
  const davor = tage ? alle.filter(p => p.ts >= ab - tage * 86400 && p.ts < ab) : [];
  const wert = mittel(hier.map(p => p.v)), vorher = davor.length >= 5 ? mittel(davor.map(p => p.v)) : null;
  const f = 10 ** k.stellen;
  const delta = wert != null && vorher != null ? Math.round((wert - vorher) * f) / f : null;
  return { name: k.name, text: wert == null ? '–' : k.text(wert), n: hier.length, delta,
    besser: delta == null || delta === 0 ? null : (delta > 0) === k.hochIstGut, linie: gleitend(hier.map(p => p.v), Math.max(5, Math.ceil(hier.length / 4))) };   // viele Werte = stärker geglättet
}

/** Gesamtbilanz laut Chess.com (alle je gespielten Partien im Zeitformat); Lichess zählt nur bei der Anzahl mit. */
export function bilanz(ratings) {
  const g = ratings.map(r => r.gesamt).filter(Boolean);
  const summe = k => g.reduce((s, x) => s + (x[k] || 0), 0);
  const mitErgebnis = summe('siege') + summe('niederlagen') + summe('remis');
  const best = g.map(x => x.best).filter(Boolean);
  return { partien: mitErgebnis + summe('partien'), siegQuote: mitErgebnis ? Math.round(100 * summe('siege') / mitErgebnis) : null, best: best.length ? Math.max(...best) : null };
}

/** Rating je Zeitformat für die Karte auf «Heute». games: [{timeClass, ts, myRating, result}] eines Accounts,
 *  aktuell: {rapid, blitz, bullet} heutige Werte. Ergebnis je Format in der Form der gespeicherten Ratings. */
export function wertungenAus(games, aktuell, label, source) {
  return Object.fromEntries(Object.keys(ZEITFORMATE).map(z => {
    const hist = games.filter(g => g.timeClass === z && g.myRating != null).map(g => [g.ts, g.myRating, g.result]).sort((a, b) => a[0] - b[0]);
    const value = aktuell[z] ?? (hist.length ? hist[hist.length - 1][1] : null);
    return [z, { label, source, cls: z, value, hist }];
  }));
}
