// Partie-Analyse wie eine «Game Review»: Zugarten, Genauigkeit, Eröffnungsbuch und eine Erklärung je Zug.
// Reine Rechnung ohne Oberfläche, geprüft in tests/review.test.mjs. Die Ansicht steht in js/spiel-analyse.js.
import { Chess } from '../vendor/chess.js';
import { chance, genauigkeit, THRESH, MATE, uciToMove } from './analyze.js';
import { materialVerlust, WERT } from './material.js';
import { BUCH } from './eroeffnungen.js';

export { genauigkeit };

export const KLASSEN = {
  brillant: { name: 'Brillant', zeichen: '!!', farbe: 'var(--k-brillant)' },
  grossartig: { name: 'Grossartig', zeichen: '!', farbe: 'var(--k-gross)' },
  buch: { name: 'Buchzug', zeichen: '📖', farbe: 'var(--k-buch)' },
  bester: { name: 'Bester Zug', zeichen: '★', farbe: 'var(--k-bester)' },
  ausgezeichnet: { name: 'Ausgezeichnet', zeichen: '★', farbe: 'var(--k-bester)' },
  gut: { name: 'Gut', zeichen: '✓', farbe: 'var(--k-gut)' },
  ungenau: { name: 'Ungenau', zeichen: '?!', farbe: 'var(--k-ungenau)' },
  verpasst: { name: 'Verpasste Chance', zeichen: '✗', farbe: 'var(--k-verpasst)' },
  fehler: { name: 'Fehler', zeichen: '?', farbe: 'var(--k-fehler)' },
  patzer: { name: 'Patzer', zeichen: '??', farbe: 'var(--k-patzer)' },
};
export const SCHLECHT = ['ungenau', 'verpasst', 'fehler', 'patzer'];
const FIGUR = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const DE = { Q: 'D', R: 'T', B: 'L', N: 'S' };
export const sanDe = san => String(san).replace(/^([QRBN])/, (_, c) => DE[c]).replace(/=([QRBN])/, (_, c) => '=' + DE[c]);

/** Verlust an Gewinnchance in Prozentpunkten ab dem ein Zug ungenau, ein Fehler oder ein Patzer ist (wie Lichess). */
export const AB = { ungenau: THRESH.inaccuracy, fehler: THRESH.mistake, patzer: THRESH.blunder };

export { chance };
/** Genauigkeit einer gespeicherten Analyse einer ganzen Partie (Weiss beginnt), immer nach heutiger Rechnung. */
export function accAus(a) {
  if (!a || !a.evals || a.evals.length < 2 || a.evals.some(v => v == null)) return (a && a.acc) || { w: null, b: null };
  return genauigkeit(a.evals.map(chance), a.evals.slice(1).map((_, i) => (i % 2 ? 'b' : 'w')));
}
/* Partie-Wertung («wie stark war diese Partie gespielt?»). Geeicht an 340 öffentlichen Chess.com-Partien (Blitz und
 * Schnellschach, 680 Seiten): Im Schnitt verliert ein Zug 15.0 − 1.448·ln(Wertung) Prozentpunkte Gewinnchance. Eine
 * einzelne Partie sagt wenig über die Stärke, darum ist die eigene Wertung der Ausgangspunkt und die Partie
 * verschiebt sie um höchstens 400. */
export const erwarteterVerlust = elo => 15.0 - 1.448 * Math.log(Math.max(200, Math.min(3000, elo)));
export const WERTUNG_FUER = ['blitz', 'rapid'];   // für andere Zeitformate wurde nicht geeicht
/** evals: Werte je Stellung aus Weiss-Sicht (Weiss beginnt), farbe 'w'/'b', elo: Wertung des Spielers in dieser Partie.
 *  Gibt die Wertung auf 50 gerundet, oder null (unbekannt, unvollständig oder unter 10 eigene Züge). */
export function partieWertung(evals, farbe, elo, format) {
  if (!elo || !WERTUNG_FUER.includes(format) || !evals || evals.some(v => v == null)) return null;
  let n = 0, verlust = 0;
  for (let i = farbe === 'w' ? 0 : 1; i + 1 < evals.length; i += 2, n++) {
    const s = farbe === 'w' ? 1 : -1, sicht = cp => (s > 0 ? chance(cp) : 100 - chance(cp));
    verlust += Math.max(0, sicht(evals[i]) - sicht(evals[i + 1]));
  }
  if (n < 10) return null;
  const erwartet = erwarteterVerlust(elo);
  const abstand = Math.max(-400, Math.min(400, 450 * (erwartet - verlust / n) / erwartet)) * n / (n + 12);
  return Math.max(100, Math.round((elo + abstand) / 50) * 50);
}

/** Matt in wie vielen Zügen? (positiv: Weiss setzt matt), sonst null. */
export const mattIn = cp => (cp != null && Math.abs(cp) > MATE - 100 ? Math.sign(cp) * Math.max(0, MATE - Math.abs(cp)) : null);

/** Name der Eröffnung und wie viele Züge noch im Buch waren. */
export function buchStand(sans) {
  const reihen = BUCH.map(([name, z]) => ({ name, z: z.split(' ') }));
  let tiefe = 0, name = null;
  for (let n = 1; n <= sans.length; n++) {
    const passt = reihen.filter(r => r.z.length >= n && r.z.slice(0, n).every((s, i) => s === sans[i]));
    if (!passt.length) break;
    tiefe = n;
    // Name: die Zeile, die genau hier endet, sonst die kürzeste, die noch weitergeht
    name = (passt.find(r => r.z.length === n) || passt.sort((a, b) => a.z.length - b.z.length)[0]).name;
  }
  return { tiefe, name };
}

const zieheUci = (fen, uci) => { try { return new Chess(fen).move(uciToMove(uci)); } catch (e) { return null; } };

/** Eine Zugfolge der Engine als lesbare Züge (höchstens n). */
export function folge(fen, pv, n = 5) {
  const c = new Chess(fen), aus = [];
  for (const u of (pv || []).slice(0, n)) { try { aus.push(sanDe(c.move(uciToMove(u)).san)); } catch (e) { break; } }
  return aus;
}

/**
 * Alle Züge einer Partie bewerten.
 * hist: chess.js-Verlauf (verbose). a: {evals, bests, zweit?, pvs?} je Stellung, evals aus Weiss-Sicht.
 * Gibt {reihen, acc:{w,b}, zahlen:{w,b}, eroeffnung} zurück. Noch nicht berechnete Züge haben klasse null.
 */
export function bewerte(hist, a) {
  const { evals = [], bests = [], zweit = [], pvs = [] } = a || {};
  const buch = buchStand(hist.map(m => m.san));
  const reihen = [];
  for (let i = 0; i < hist.length; i++) {
    const m = hist[i], uci = m.from + m.to + (m.promotion || '');
    const reihe = { i, san: m.san, uci, farbe: m.color, von: m.from, nach: m.to, best: bests[i] || null, klasse: null, drop: null, text: [] };
    reihen.push(reihe);
    if (evals[i] == null || evals[i + 1] == null) continue;
    const s = m.color === 'w' ? 1 : -1;
    const sicht = cp => (s > 0 ? chance(cp) : 100 - chance(cp));
    const vor = sicht(evals[i]), nach = sicht(evals[i + 1]), drop = vor - nach;
    reihe.drop = Math.round(drop * 10) / 10;
    const matt = new Chess(m.after).isCheckmate();
    const istBester = matt || uci === bests[i];
    const zuege = new Chess(m.before).moves().length;
    const opfer = materialVerlust(m.after, m.captured ? WERT[m.captured] : 0);
    const stufe = istBester ? null : drop >= AB.patzer ? 'patzer' : drop >= AB.fehler ? 'fehler' : drop >= AB.ungenau ? 'ungenau' : null;
    const vorige = i ? reihen[i - 1] : null;
    let klasse;
    if (i < buch.tiefe && drop < AB.fehler) klasse = 'buch';
    else if (stufe === 'patzer' || stufe === 'fehler') {
      const chanceVerpasst = vorige && vorige.drop >= AB.fehler && nach >= 45;
      const mattVerpasst = mattIn(evals[i]) * s > 0 && !(mattIn(evals[i + 1]) * s > 0) && nach >= 45;
      klasse = chanceVerpasst || mattVerpasst ? 'verpasst' : stufe;
    } else if (stufe === 'ungenau') klasse = 'ungenau';
    else if ((istBester || drop < 2) && nach >= 50 && vor <= 90 && (zweit[i] == null || sicht(zweit[i]) <= 85) && zuege > 1 && !matt && echtesOpfer(m, opfer)) klasse = 'brillant';
    else if (istBester) {
      const nurEiner = zweit[i] != null && vor - sicht(zweit[i]) >= 15;
      const rueckschlag = i > 0 && hist[i - 1].captured && hist[i - 1].to === m.to;
      klasse = nurEiner && !rueckschlag && zuege > 1 ? 'grossartig' : 'bester';
    } else klasse = drop < 2 ? 'ausgezeichnet' : 'gut';
    reihe.klasse = klasse;
    reihe.text = erklaere({ m, reihe, klasse, evals, i, s, pvs, buch, opfer });
  }
  const fertig = evals.filter(v => v != null).length >= hist.length + 1;
  const farben = hist.map(m => m.color);
  const acc = fertig ? genauigkeit(evals.slice(0, hist.length + 1).map(chance), farben) : { w: null, b: null };
  const zahlen = {};
  for (const f of ['w', 'b']) zahlen[f] = Object.fromEntries(Object.keys(KLASSEN).map(k => [k, reihen.filter(r => r.farbe === f && r.klasse === k).length]));
  return { reihen, acc, zahlen, eroeffnung: buch.name };
}

/** Kurze Erklärung eines Zugs als Liste ganzer Sätze (jeder wird einzeln übersetzt). */
function erklaere({ m, reihe, klasse, evals, i, s, pvs, buch, opfer }) {
  if (klasse === 'buch') return [`Bekannte Eröffnung: ${buch.name}.`];
  if (klasse === 'brillant') return ['Ein starkes Opfer: Material hergegeben, und die Stellung ist trotzdem gut.'];
  if (klasse === 'grossartig') return ['Der einzige gute Zug in dieser Stellung.'];
  const matt = new Chess(m.after).isCheckmate();
  if (matt) return ['Schachmatt.'];
  const nachher = mattIn(evals[i + 1]), vorher = mattIn(evals[i]);
  if (!SCHLECHT.includes(klasse)) {
    if (nachher != null && nachher * s > 0) return [`Damit ist das Matt in ${Math.abs(nachher)} unausweichlich.`];
    if (m.captured && WERT[m.captured] >= 3 && opfer.netto <= -2) return ['Gewinnt Material.'];
    return [klasse === 'bester' ? 'Stärker geht es nicht.' : 'Ein ordentlicher Zug.'];
  }
  const saetze = [];
  const antwort = pvs[i + 1] && pvs[i + 1][0] ? zieheUci(m.after, pvs[i + 1][0]) : null;
  const bester = reihe.best ? zieheUci(m.before, reihe.best) : null;
  if (nachher != null && nachher * s < 0 && !(vorher != null && vorher * s < 0)) saetze.push(`Das erlaubt ein Matt in ${Math.abs(nachher)}.`);
  else if (vorher != null && vorher * s > 0 && !(nachher != null && nachher * s > 0)) saetze.push(`Damit geht ein Matt in ${Math.abs(vorher)} verloren.`);
  else if (opfer.netto >= 2) saetze.push(`Danach geht Material verloren: ${FIGUR[opfer.figur]} auf ${opfer.feld}.`);
  else if (antwort && gabel(m.after, pvs[i + 1][0])) saetze.push(`Das erlaubt eine Gabel mit ${sanDe(antwort.san)}.`);
  else if (bester && bester.captured && materialVerlust(bester.after, WERT[bester.captured]).netto <= -2) saetze.push(`Hier war Material zu gewinnen: ${sanDe(bester.san)}.`);
  else saetze.push(reihe.drop >= AB.patzer * 2 ? 'Die Stellung kippt komplett.' : 'Die Stellung wird deutlich schlechter.');
  if (bester && reihe.best !== reihe.uci) saetze.push(`Besser war ${sanDe(bester.san)}.`);
  return saetze;
}

/** Brillant nur, wenn die gezogene Figur selbst geopfert wird: mindestens Leichtfigur, unter dem Strich 2 Punkte weg.
 *  Eine Figur, die schon vorher hing und einfach stehen bleibt, ist kein Opfer. */
function echtesOpfer(m, opfer) {
  return opfer.netto >= 2 && opfer.wert >= 3 && opfer.feld === m.to && !m.promotion && m.piece !== 'k' && m.piece !== 'p'
    && !new Chess(m.before).inCheck() && !haengtSchon(m.before, m.from) && !holtZurueck(m, opfer.netto);
}
/** Gewinnt man nach dem Schlagen sofort ebenso viel anderswo zurück, ist es eine Taktik und kein Opfer. */
function holtZurueck(m, netto) {
  const c = new Chess(m.after);
  const nehmen = c.moves({ verbose: true }).filter(x => x.to === m.to && x.captured).sort((a, b) => WERT[a.piece] - WERT[b.piece])[0];
  if (!nehmen) return true;
  c.move(nehmen);
  return materialVerlust(c.fen(), WERT[nehmen.captured] - (m.captured ? WERT[m.captured] : 0)).netto >= 0;
}
/** Konnte der Gegner die Figur auf diesem Feld schon vor dem Zug mit Gewinn schlagen? */
function haengtSchon(fen, feld) {
  const t = fen.split(' ');
  t[1] = t[1] === 'w' ? 'b' : 'w'; t[3] = '-';
  try {
    const v = materialVerlust(t.join(' '));
    return v.feld === feld && v.netto >= 2;
  } catch (e) { return false; }
}

/** Greift der Zug danach zwei wertvolle oder ungedeckte Figuren an? */
function gabel(fen, uci) {
  const c = new Chess(fen), zug = c.move(uciToMove(uci)), gegner = zug.color === 'w' ? 'b' : 'w';
  let ziele = 0;
  for (const reihe of c.board()) for (const p of reihe) {
    if (!p || p.color !== gegner || p.type === 'p' || !c.attackers(p.square, zug.color).includes(zug.to)) continue;
    if (WERT[p.type] > WERT[zug.piece] || !c.attackers(p.square, gegner).length) ziele++;
  }
  return ziele >= 2;
}
