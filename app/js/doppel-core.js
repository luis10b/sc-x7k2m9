// Doppelgänger: ein Bot, der wie ein bestimmter Spieler spielt. Reine Logik, geprüft in tests/doppel.test.mjs.
// Drei Dinge werden aus echten Partien gelernt:
//   1. Buch: In Stellungen, die der Spieler kennt, zieht der Bot das, was der Spieler dort gezogen hat (so oft wie er).
//   2. Fehlerbild: Wie oft er gut, ungenau oder völlig daneben zieht (mit der Engine an seinen Partien gemessen).
//   3. Vorlieben: ob er lieber schlägt, Schach gibt, früh die Dame bringt, lang rochiert … als es Zufall wäre.
import { Chess } from '../vendor/chess.js';

/** Eine Stellung ohne Zugnummern: So wird sie im Buch wiedergefunden. */
export const stellung = fen => fen.split(' ').slice(0, 4).join(' ');
const uciVon = m => m.from + m.to + (m.promotion || '');
export const BUCH_BIS = 40;   // Halbzüge

/** Was an einem Zug zum Stil gehört. */
export function merkmale(m, farbe) {
  const vor = (Number(m.to[1]) - Number(m.from[1])) * (farbe === 'w' ? 1 : -1);
  const f = [m.piece];                                   // welche Figur (p n b r q k)
  if (m.captured) f.push('schlag');
  if (m.san.includes('+')) f.push('schach');
  if (m.san.startsWith('O-O-O')) f.push('lang');
  else if (m.san.startsWith('O-O')) f.push('kurz');
  if (vor > 0) f.push('vor');
  if (vor < 0) f.push('zurueck');
  return f;
}
const MERKMALE = ['p', 'n', 'b', 'r', 'q', 'k', 'schlag', 'schach', 'lang', 'kurz', 'vor', 'zurueck'];

/** Ein leeres Gedächtnis, das Partie für Partie gefüllt wird. */
export const neuesWissen = () => ({ buch: {}, gewaehlt: {}, erwartet: {}, partien: 0, zuege: 0 });

/** Nimmt eine Partie dazu. farbe = Farbe des Spielers. false, wenn das PGN nicht lesbar ist. */
export function merke(wissen, pgn, farbe) {
  let hist;
  try { const c = new Chess(); c.loadPgn(pgn); hist = c.history({ verbose: true }); } catch (e) { return false; }
  if (hist.length < 4 || !hist[0].before.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')) return false;
  hist.forEach((m, i) => {
    if (m.color !== farbe) return;
    if (i < BUCH_BIS) {
      const k = stellung(m.before), z = wissen.buch[k] || (wissen.buch[k] = {});
      z[uciVon(m)] = (z[uciVon(m)] || 0) + 1;
    }
    // Vorlieben: was er gewählt hat, verglichen mit dem, was zur Auswahl stand
    const alle = new Chess(m.before).moves({ verbose: true });
    for (const x of merkmale(m, farbe)) wissen.gewaehlt[x] = (wissen.gewaehlt[x] || 0) + 1;
    for (const a of alle) for (const x of merkmale(a, farbe)) wissen.erwartet[x] = (wissen.erwartet[x] || 0) + 1 / alle.length;
    wissen.zuege++;
  });
  wissen.partien++;
  return true;
}

/** Faktor je Merkmal: 1 = wie Zufall, 2 = doppelt so oft. Bei wenig Daten nahe 1. */
export function vorlieben(wissen) {
  const s = {};
  for (const x of MERKMALE) {
    const r = ((wissen.gewaehlt[x] || 0) + 8) / ((wissen.erwartet[x] || 0) + 8);
    s[x] = Math.round(Math.min(3, Math.max(1 / 3, r)) * 100) / 100;
  }
  return s;
}

/** Das Buch kleiner machen, damit es in den Speicher passt: Später einmal gesehene Stellungen fallen weg. */
export function stutzeBuch(buch, hoechstens = 2500) {
  const alle = Object.entries(buch).map(([k, z]) => {
    const n = Object.values(z).reduce((a, x) => a + x, 0);
    const zug = Number(k.split(' ')[0].length);   // nur als grober Gleichstand-Entscheid
    return { k, z, n, zug };
  });
  alle.sort((a, b) => b.n - a.n || b.zug - a.zug);
  return Object.fromEntries(alle.slice(0, hoechstens).map(e => [e.k, e.z]));
}

// ------------------------------------------------------------ Fehlerbild
/** Grenzen in Prozentpunkten Gewinnchance: bis 2 bester Zug, bis 5 gut, bis 10, bis 20 ungenau, bis 30 Fehler, darüber Patzer. */
export const GRENZEN = [2, 5, 10, 20, 30];
export const stufeVon = verlust => { const i = GRENZEN.findIndex(g => verlust <= g); return i < 0 ? GRENZEN.length : i; };

/** Typisches Fehlerbild nach Wertung (falls nicht gemessen werden kann, und als Stütze bei wenigen Messungen). */
export function fehlerbildNachWertung(elo) {
  const t = Math.min(1, Math.max(0, (elo - 300) / 1900));
  const mische = (a, b) => a.map((x, i) => x + (b[i] - x) * t);
  return mische([0.36, 0.11, 0.12, 0.17, 0.09, 0.15], [0.68, 0.14, 0.09, 0.06, 0.015, 0.015]);
}
/** Gemessene Verluste + Erwartung nach Wertung → Anteile je Stufe. */
export function fehlerbild(verluste, elo, stuetze = 30) {
  const n = GRENZEN.map(() => 0).concat(0);
  for (const v of verluste) n[stufeVon(v)]++;
  const erwartet = fehlerbildNachWertung(elo);
  return n.map((x, i) => Math.round((x + erwartet[i] * stuetze) / (verluste.length + stuetze) * 1000) / 1000);
}

/** Ohne Korrektur spielt der Bot schwächer als das Vorbild (an zwei Spielern nachgemessen, Dezember 2026): Die Engine
 *  wählt beim Ziehen flacher als beim Messen. Darum kommen schwächere Züge (ab 5 Punkten Verlust) seltener dran,
 *  bei starken Spielern noch etwas seltener. */
export const daempfung = elo => Math.min(0.7, Math.max(0.4, 0.65 - ((elo || 800) - 750) * 0.00021));
export const korrigiert = (stufen, elo) => stufen.map((p, i) => (i >= 2 ? p * daempfung(elo) : p));

// ------------------------------------------------------------ Zugwahl
const ziehe = (liste, gewicht, zufall) => {
  let r = zufall() * gewicht.reduce((a, x) => a + x, 0);
  for (let i = 0; i < liste.length; i++) { r -= gewicht[i]; if (r <= 0) return liste[i]; }
  return liste[liste.length - 1];
};

/** Zug aus dem Buch, oder null. Oft gesehene Stellungen immer, einmal gesehene meistens. */
export function buchZug(buch, fen, zufall = Math.random) {
  const z = buch[stellung(fen)];
  if (!z) return null;
  const zuege = Object.keys(z), n = zuege.reduce((a, k) => a + z[k], 0);
  if (n < 3 && zufall() > 0.45 + 0.2 * n) return null;
  return ziehe(zuege, zuege.map(k => z[k]), zufall);
}

/**
 * Wählt einen Zug ausserhalb des Buchs.
 * bewertet: [{zug (UCI), w (Gewinnchance 0–100 aus Sicht am Zug)}], fen, stil, stufen (Anteile), letzter = Feld des letzten
 * gegnerischen Zugs (dort schlägt man fast immer zurück).
 */
export function waehleZug(fen, bewertet, { stil, stufen, elo }, letzter = null, zufall = Math.random) {
  if (!bewertet.length) return null;
  const anteile = korrigiert(stufen, elo);
  const c = new Chess(fen), farbe = c.turn();
  const info = new Map(c.moves({ verbose: true }).map(m => [uciVon(m), m]));
  const top = Math.max(...bewertet.map(b => b.w));
  const koerbe = GRENZEN.map(() => []).concat([[]]);
  for (const b of bewertet) if (info.has(b.zug)) koerbe[stufeVon(top - b.w)].push(b);
  let i = ziehe(anteile.map((_, k) => k), anteile, zufall);
  // Gibt es in dieser Stufe keinen Zug, wird die nächstbessere genommen, sonst die nächstschlechtere
  for (let d = 0; !koerbe[i] || !koerbe[i].length; d++) {
    const k = d < koerbe.length ? i - 1 : i + 1;
    if (k < 0) { i = koerbe.findIndex(x => x.length); break; }
    i = k;
  }
  const korb = koerbe[i];
  if (!korb || !korb.length) return bewertet[0].zug;
  const gewicht = korb.map(b => {
    const m = info.get(b.zug), f = merkmale(m, farbe);
    let g = f.reduce((a, x) => a * (stil[x] || 1), 1) ** (1 / Math.sqrt(f.length || 1));
    if (m.captured && m.to === letzter) g *= 4;
    if (m.promotion && m.promotion !== 'q') g *= 0.02;
    return g * Math.exp((b.w - top) / 12);   // innerhalb der Stufe das Bessere etwas lieber
  });
  return ziehe(korb, gewicht, zufall).zug;
}

/** Wie oft der häufigste Buchzug in neuen Partien genau der gespielte war (erste 10 eigene Züge). */
export function trefferquote(buch, partien) {
  let ja = 0, von = 0;
  for (const { pgn, farbe } of partien) {
    let hist;
    try { const c = new Chess(); c.loadPgn(pgn); hist = c.history({ verbose: true }); } catch (e) { continue; }
    hist.filter(m => m.color === farbe).slice(0, 10).forEach(m => {
      const z = buch[stellung(m.before)];
      von++;
      if (z && Object.keys(z).sort((a, b) => z[b] - z[a])[0] === uciVon(m)) ja++;
    });
  }
  return von ? Math.round(100 * ja / von) : null;
}
