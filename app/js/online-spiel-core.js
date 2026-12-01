// Online-Partien gegen Freunde: eine Zeile aus der Datenbank verstehen. Reine Logik, geprüft in tests/online.test.mjs.
import { Chess } from '../vendor/chess.js';
import { stellungsEnde, zeitAus } from './spiel-core.js';

export const uciAus = (von, nach, umw) => von + nach + (umw || '');
const zugAus = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

/** Spielt die gespeicherten Züge nach. Ein regelwidriger Zug (der Server prüft nur die Reihenfolge) wird gemeldet. */
export function stand(p, ich, jetzt = Date.now()) {
  const brett = new Chess();
  let ungueltig = false;
  for (const u of p.zuege) { try { brett.move(zugAus(u)); } catch (e) { ungueltig = true; break; } }
  const farbe = p.weiss === ich ? 'w' : 'b', dran = p.zuege.length % 2 ? 'b' : 'w';
  const uhr = p.uhr_w == null ? null : { w: p.uhr_w, b: p.uhr_b };
  if (uhr && p.status === 'laeuft' && p.zuege.length && p.zug_seit) uhr[dran] = Math.max(0, uhr[dran] - Math.max(0, jetzt - Date.parse(p.zug_seit)));
  return { brett, ungueltig, farbe, dran, binDran: p.status === 'laeuft' && !ungueltig && dran === farbe, uhr };
}

/** Der Zug als Anfrage an den Server, mit Ergebnis, falls er die Partie beendet. null = nicht erlaubt. */
export function zugAnfrage(p, ich, von, nach, umw) {
  const s = stand(p, ich);
  if (!s.binDran) return null;
  const m = s.brett.moves({ verbose: true }).find(x => x.from === von && x.to === nach && (!x.promotion || x.promotion === (umw || 'q')));
  if (!m) return null;
  s.brett.move(m.san);
  const ende = stellungsEnde(s.brett);
  return { partie: p.id, zug: uciAus(m.from, m.to, m.promotion), anzahl: p.zuege.length, ende: ende ? ende.resultat : null, ende_grund: ende ? ende.grund : null };
}

export function ergebnisText(p, ich) {
  if (p.status === 'abgebrochen') return 'Abgebrochen';
  if (!p.ergebnis) return '';
  if (p.ergebnis === '1/2-1/2') return 'Remis';
  return (p.ergebnis === '1-0') === (p.weiss === ich) ? 'Gewonnen' : 'Verloren';
}

export const zeitText = z => (z === '0' ? 'Ohne Uhr' : zeitAus(z) && zeitAus(z).plus ? z : `${z.split('+')[0]} Min.`);

/** Beendete Partie als Eintrag für «Deine App-Partien» (mit Analyse wie bei Bot-Partien). null, wenn es nichts zu zeigen gibt. */
export function alsAppPartie(p, ich, meinName, gegnerName) {
  if (p.status !== 'beendet' || p.zuege.length < 2) return null;
  const s = stand(p, ich);
  const namen = s.farbe === 'w' ? { White: meinName, Black: gegnerName } : { White: gegnerName, Black: meinName };
  Object.entries(namen).forEach(([k, v]) => s.brett.setHeader(k, v));
  s.brett.setHeader('Date', p.erstellt.slice(0, 10).replace(/-/g, '.'));
  s.brett.setHeader('Result', p.ergebnis);
  return {
    id: 'on:' + p.id, am: p.erstellt, gegner: { art: 'freund', name: gegnerName }, farbe: s.farbe, zeit: p.zeit,
    ende: { resultat: p.ergebnis, grund: p.grund || '' }, zuege: s.brett.history().length, pgn: s.brett.pgn(),
    wertungVor: null, wertungNach: null, analyse: null,
  };
}

/**
 * Was tun mit einem Stand vom Server? «alt» ist das, was gerade zu sehen ist (der eigene Zug schon eingetragen).
 * nehmen: false = veraltete Antwort. zeichnen: false = alles ist schon so zu sehen. gleiten: Zug, der neu dazukommt.
 */
export function neuerStand(alt, neu) {
  if (!alt || alt.id !== neu.id) return { nehmen: true, zeichnen: true, gleiten: null };
  const aelter = Date.parse(neu.geaendert) < Date.parse(alt.geaendert);
  if (aelter || (neu.geaendert === alt.geaendert && neu.zuege.length < alt.zuege.length)) return { nehmen: false, zeichnen: false, gleiten: null };
  const gleich = neu.zuege.join() === alt.zuege.join() && neu.status === alt.status && neu.remis_angebot === alt.remis_angebot;
  return { nehmen: true, zeichnen: !gleich, gleiten: neu.zuege.length > alt.zuege.length ? neu.zuege[neu.zuege.length - 1] : null };
}

/** Sortiert alle Partien aus Sicht des Nutzers. */
export function ordne(partien, ich) {
  return {
    anMich: partien.filter(p => p.status === 'angefragt' && p.von !== ich),
    vonMir: partien.filter(p => p.status === 'angefragt' && p.von === ich),
    laufend: partien.filter(p => p.status === 'laeuft'),
    fertig: partien.filter(p => p.status === 'beendet' || p.status === 'abgebrochen'),
  };
}
