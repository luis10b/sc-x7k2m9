// Puzzle-Duell: eine Zeile aus der Datenbank verstehen. Reine Logik, geprüft in tests/duell.test.mjs.
import { Chess } from '../vendor/chess.js';

export const ZIEL = 10;          // wer zuerst so viele richtige hat, gewinnt
export const MAX_FEHLER = 5;     // beim fünften Fehler ist verloren (auch in der Datenbank)
export const LISTE_LANG = 60;    // so viele Puzzles bekommt ein Duell (falsche brauchen Nachschub)
export const BEREIT_MS = 10000;  // so lange gilt «bereit», wie auf dem Server

/** Zufällige Puzzle-Nummern für ein neues Duell, ohne Wiederholung. */
export function waehlePuzzles(pool, n = LISTE_LANG, zufall = Math.random) {
  const ids = pool.map(p => p[0]);
  for (let i = 0; i < Math.min(n, ids.length); i++) {
    const j = i + Math.floor(zufall() * (ids.length - i));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n);
}

/** Das Duell aus Sicht eines Spielers: mein Stand, der des Gegners. */
export function sicht(d, ich) {
  const zeit = x => (x ? Date.parse(x) : null);
  const seite = s => ({ id: d[s], start: zeit(d[s + '_start']), bereit: zeit(d[s + '_bereit']), richtig: d[s + '_richtig'], falsch: d[s + '_falsch'], ms: d[s + '_ms'], verlauf: d[s + '_verlauf'] || [] });
  const binVon = d.von === ich;
  return { ich: seite(binVon ? 'von' : 'an'), er: seite(binVon ? 'an' : 'von') };
}

/** Sortiert alle Duelle aus Sicht des Nutzers. */
export function ordneDuelle(duelle, ich) {
  return {
    anMich: duelle.filter(d => d.status === 'angefragt' && d.an === ich),
    vonMir: duelle.filter(d => d.status === 'angefragt' && d.von === ich),
    dran: duelle.filter(d => d.status === 'laeuft'),
    fertig: duelle.filter(d => d.status === 'beendet'),
  };
}

export function dauerText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ausgang(d, ich) {
  if (d.status !== 'beendet') return '';
  if (!d.sieger) return 'Unentschieden';
  return d.sieger === ich ? 'Gewonnen' : 'Verloren';
}

/** Wer liegt vorne? art: 'vorne' | 'hinten' | 'gleich' (aus meiner Sicht), n: Vorsprung. */
export function fuehrung(meine, seine) {
  return { art: meine > seine ? 'vorne' : meine < seine ? 'hinten' : 'gleich', n: Math.abs(meine - seine) };
}

/**
 * Die falsch gelösten Puzzles eines Spielers: Stellung vor dem Fehlzug, der gespielte und der richtige Zug.
 * verlauf = je Puzzle «1» oder «Halbzug:Zug»; pool = Map Nummer → [id, Stellung, Züge, Wertung].
 */
export function fehlerListe(puzzles, verlauf, pool) {
  const zug = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const out = [];
  (verlauf || []).forEach((eintrag, nr) => {
    const p = eintrag !== '1' && pool.get(puzzles[nr % puzzles.length]);
    if (!p) return;
    const [, fen, liste] = p, zuege = liste.split(' ');
    const m = /^(\d+):(\S+)$/.exec(eintrag), halb = m ? Number(m[1]) : 1;
    try {
      const c = new Chess(fen);
      zuege.slice(0, halb).forEach(u => c.move(zug(u)));
      const stellung = c.fen();
      const zeige = u => { const x = new Chess(stellung).move(zug(u)); return { von: x.from, nach: x.to, san: x.san }; };
      out.push({ nr: nr + 1, fen: stellung, farbe: c.turn(), richtig: zeige(zuege[halb]), falsch: m ? zeige(m[2]) : null });
    } catch (e) { /* passt nicht zusammen: auslassen */ }
  });
  return out;
}

/** Ist der andere gerade da und bereit? jetzt = Zeit des Servers. */
export const bereitFrisch = (bereit, jetzt) => bereit != null && jetzt - bereit < BEREIT_MS;

/** Kommt ein älterer Stand vom Server an (Antworten überholen sich), wird er nicht genommen. */
export const neuer = (alt, neu) => !alt || alt.id !== neu.id || Date.parse(neu.geaendert) >= Date.parse(alt.geaendert);
