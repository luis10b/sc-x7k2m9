// Puzzle-Duell: eine Zeile aus der Datenbank verstehen. Reine Logik, geprüft in tests/duell.test.mjs.
export const ZIEL = 10;          // so viele richtige braucht man
export const LISTE_LANG = 60;    // so viele Puzzles bekommt ein Duell (falsche brauchen Nachschub)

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
  const seite = s => ({ id: d[s], start: d[s + '_start'] ? Date.parse(d[s + '_start']) : null, richtig: d[s + '_richtig'], falsch: d[s + '_falsch'], ms: d[s + '_ms'] });
  const binVon = d.von === ich;
  return { ich: seite(binVon ? 'von' : 'an'), er: seite(binVon ? 'an' : 'von') };
}

/** Sortiert alle Duelle aus Sicht des Nutzers. */
export function ordneDuelle(duelle, ich) {
  const laufend = duelle.filter(d => d.status === 'laeuft');
  return {
    anMich: duelle.filter(d => d.status === 'angefragt' && d.an === ich),
    vonMir: duelle.filter(d => d.status === 'angefragt' && d.von === ich),
    dran: laufend.filter(d => sicht(d, ich).ich.ms == null),
    wartet: laufend.filter(d => sicht(d, ich).ich.ms != null),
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

/** Stand eines Spielers in einem Satz: Zeit, wenn er fertig ist, sonst die Anzahl richtiger. */
export const standText = s => (s.ms != null ? dauerText(s.ms) : `${s.richtig} von ${ZIEL}`);

/** Kommt ein älterer Stand vom Server an (Antworten überholen sich), wird er nicht genommen. */
export const neuer = (alt, neu) => !alt || alt.id !== neu.id || Date.parse(neu.geaendert) >= Date.parse(alt.geaendert);
