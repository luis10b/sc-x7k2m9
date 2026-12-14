// Doppelgänger erstellen: Partien eines Spielers holen (Chess.com oder Lichess, nur Benutzername), auswerten und merken.
// Alles bleibt auf dem Gerät. Die Rechnung steht in js/doppel-core.js.
import * as D from './doppel-core.js';
import { winPercent } from './analyze.js';
import { Engine } from './engine.js';

const MAX_DOPPEL = 6, MAX_PARTIEN = 300, PROBEN = 140, KNOTEN = 40000;
const pause = () => new Promise(f => setTimeout(f, 0));

async function json(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r;
}

/** Die neuesten Partien eines Spielers: [{pgn, farbe, wertung, art}], neueste zuerst. */
export async function holePartien(quelle, user, melde = () => {}) {
  const u = user.trim(), klein = u.toLowerCase();
  const fehlt = () => new Error(`${quelle === 'li' ? 'Lichess' : 'Chess.com'}-Benutzer «${u}» nicht gefunden.`);
  const weg = e => (e.status === 404 ? fehlt() : new Error(`${quelle === 'li' ? 'Lichess' : 'Chess.com'} ist gerade nicht erreichbar. Versuch es später nochmal.`));
  const out = [];
  if (quelle === 'li') {
    let text;
    try {
      text = await (await json(`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${MAX_PARTIEN}&perfType=bullet,blitz,rapid,classical&pgnInJson=true`, { headers: { Accept: 'application/x-ndjson' } })).text();
    } catch (e) { throw weg(e); }
    for (const zeile of text.split('\n')) {
      if (!zeile.trim()) continue;
      const g = JSON.parse(zeile);
      if ((g.variant && g.variant !== 'standard') || !g.pgn) continue;
      const weiss = (g.players?.white?.user?.name || '').toLowerCase() === klein;
      const ich = weiss ? g.players.white : g.players.black;
      out.push({ pgn: g.pgn, farbe: weiss ? 'w' : 'b', wertung: ich.rating || null, art: g.speed });
    }
    return out;
  }
  let archive;
  try { archive = (await (await json(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json()).archives || []; }
  catch (e) { throw weg(e); }
  for (const url of archive.slice(-18).reverse()) {
    if (out.length >= MAX_PARTIEN) break;
    let monat;
    try { monat = await (await json(url)).json(); } catch (e) { continue; }
    for (const g of (monat.games || []).slice().reverse()) {
      if (g.rules !== 'chess' || !g.pgn || !['rapid', 'blitz', 'bullet'].includes(g.time_class)) continue;
      const weiss = String(g.white.username).toLowerCase() === klein;
      out.push({ pgn: g.pgn, farbe: weiss ? 'w' : 'b', wertung: (weiss ? g.white : g.black).rating || null, art: g.time_class });
      if (out.length >= MAX_PARTIEN) break;
    }
    melde(out.length);
  }
  return out;
}

/** Wertung: Schnitt der letzten Partien in der am meisten gespielten Art. */
export function wertungAus(partien) {
  const je = {};
  for (const p of partien) if (p.wertung) (je[p.art] || (je[p.art] = [])).push(p.wertung);
  const meiste = Object.values(je).sort((a, b) => b.length - a.length)[0];
  if (!meiste) return 800;
  const letzte = meiste.slice(0, 20);
  return Math.round(letzte.reduce((a, x) => a + x, 0) / letzte.length);
}

/** Misst an zufälligen Stellungen aus seinen Partien, wie viel seine Züge verlieren. */
async function messeFehler(partien, melde) {
  const { Chess } = await import('../vendor/chess.js');
  const stellen = [];
  for (const p of partien.slice(0, 60)) {
    try {
      const c = new Chess(); c.loadPgn(p.pgn);
      c.history({ verbose: true }).forEach((m, i) => { if (m.color === p.farbe && i >= 10 && i < 90) stellen.push(m); });
    } catch (e) { /* auslassen */ }
    await pause();
  }
  for (let i = stellen.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [stellen[i], stellen[j]] = [stellen[j], stellen[i]]; }
  const proben = stellen.slice(0, PROBEN), verluste = [];
  if (!proben.length) return verluste;
  const engine = new Engine();
  try {
    for (const [i, m] of proben.entries()) {
      const vz = m.color === 'w' ? 1 : -1;
      const vor = await engine.analyse(m.before, { knoten: KNOTEN });
      if (vor.best === m.from + m.to + (m.promotion || '')) verluste.push(0);
      else {
        const nach = new Chess(m.after);
        const cp = nach.isCheckmate() ? vz * 10000 : nach.isDraw() || nach.isStalemate() ? 0 : (await engine.analyse(m.after, { knoten: KNOTEN })).cp;
        verluste.push(Math.max(0, winPercent(vor.cp * vz) - winPercent(cp * vz)));
      }
      melde(i + 1, proben.length);
    }
  } finally { engine.terminate(); }
  return verluste;
}

/** Baut den Doppelgänger. melde(Text, Anteil 0–1) für die Fortschrittsanzeige. */
export async function erstelle(quelle, user, melde = () => {}) {
  melde('Partien werden geholt …', 0.03);
  const partien = await holePartien(quelle, user, n => melde(`${n} Partien geholt …`, 0.03 + 0.12 * Math.min(1, n / MAX_PARTIEN)));
  if (partien.length < 10) throw new Error('Zu wenige Partien: Es braucht mindestens 10.');
  // Zum Prüfen wird jede 8. Partie zuerst zurückgehalten: Trifft das Buch auch Partien, die es nie gesehen hat?
  const wissen = D.neuesWissen(), probe = partien.filter((_, i) => i % 8 === 7);
  const lerne = async (liste, von, bis) => {
    for (const [i, p] of liste.entries()) {
      D.merke(wissen, p.pgn, p.farbe);
      if (i % 5 === 0) { melde('Seine Eröffnungen und Vorlieben werden gelernt …', von + (bis - von) * (i / liste.length)); await pause(); }
    }
  };
  await lerne(partien.filter((_, i) => i % 8 !== 7), 0.15, 0.45);
  const treffer = D.trefferquote(wissen.buch, probe);
  await lerne(probe, 0.45, 0.5);
  const elo = wertungAus(partien);
  let verluste = [];
  try { verluste = await messeFehler(partien, (i, n) => melde('Seine Fehler werden gemessen …', 0.5 + 0.5 * (i / n))); }
  catch (e) { /* ohne Engine gilt das Fehlerbild nach Wertung */ }
  return {
    id: quelle + ':' + user.trim().toLowerCase(), name: user.trim(), quelle, elo,
    partien: wissen.partien, treffer, gemessen: verluste.length, stand: new Date().toISOString().slice(0, 10),
    stufen: D.fehlerbild(verluste, elo), stil: D.vorlieben(wissen), buch: D.stutzeBuch(wissen.buch),
  };
}

/** Speichern: die neuesten zuerst, höchstens sechs (der Speicher im Browser ist begrenzt). */
export const liste = ablage => ablage.get('doppel', []);
export const finde = (ablage, id) => liste(ablage).find(d => d.id === id) || null;
export function sichere(ablage, d) { ablage.set('doppel', [d, ...liste(ablage).filter(x => x.id !== d.id)].slice(0, MAX_DOPPEL)); }
export function loesche(ablage, id) { ablage.set('doppel', liste(ablage).filter(x => x.id !== id)); }

/** Seine liebsten ersten Züge, für die Vorschau: ['e4 (78 %)', …] */
export async function liebsteErste(d) {
  const { Chess } = await import('../vendor/chess.js');
  const z = d.buch[D.stellung(new Chess().fen())];
  if (!z) return [];
  const n = Object.values(z).reduce((a, x) => a + x, 0);
  return Object.entries(z).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([uci, k]) => {
    const m = new Chess().move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    return `${m.san} (${Math.round(100 * k / n)} %)`;
  });
}

/** Der Zug des Doppelgängers. engine: eigene Engine für Bots. */
export async function zugVon(d, engine, chess) {
  const fen = chess.fen(), legal = chess.moves({ verbose: true });
  const buch = D.buchZug(d.buch, fen);
  if (buch && legal.some(m => m.from + m.to + (m.promotion || '') === buch)) return buch;
  if (legal.length === 1) return legal[0].from + legal[0].to + (legal[0].promotion || '');
  const suche = await engine.kandidaten(fen, { tiefe: 8, anzahl: Math.min(legal.length, 60) });
  const letzter = chess.history({ verbose: true }).pop();
  return D.waehleZug(fen, suche.zuege.map(z => ({ zug: z.zug, w: winPercent(z.cp) })), d, letzter ? letzter.to : null) || suche.best;
}
