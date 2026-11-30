// Mattsuche für Matt-Aufgaben, damit jeder richtige Weg zählt und nicht nur die gespeicherte Lösung.
// Reine Logik mit chess.js, geprüft in tests/loesung.test.mjs.

/** Zug, mit dem die Seite am Zug in höchstens n eigenen Zügen sicher mattsetzt, sonst null. */
export function mattZug(chess, n) {
  const zuege = chess.moves();
  const sofort = zuege.find(z => z.endsWith('#'));
  if (sofort) return sofort;
  if (n <= 1) return null;
  zuege.sort((a, b) => b.includes('+') - a.includes('+'));   // Schachs zuerst: die gewinnen am häufigsten
  for (const z of zuege) {
    chess.move(z);
    const ok = verloren(chess, n - 1);
    chess.undo();
    if (ok) return z;
  }
  return null;
}

/** Wird die Seite am Zug in höchstens n Zügen des Gegners mattgesetzt, egal was sie zieht? */
export function verloren(chess, n) {
  if (chess.isCheckmate()) return true;
  if (n < 1) return false;
  const antworten = chess.moves();
  if (!antworten.length || chess.isInsufficientMaterial()) return false;   // Patt oder kein Mattmaterial
  for (const a of antworten) {
    chess.move(a);
    const ok = mattZug(chess, n) !== null;
    chess.undo();
    if (!ok) return false;
  }
  return true;
}

/** Beste Verteidigung: die Antwort, nach der das Matt (innerhalb von n Zügen) am längsten dauert. */
export function verteidigung(chess, n) {
  let beste = null, laenge = -1;
  for (const a of chess.moves()) {
    chess.move(a);
    let k = 1;
    while (k < n && mattZug(chess, k) === null) k++;
    chess.undo();
    if (k > laenge) { laenge = k; beste = a; }
  }
  return beste;
}
