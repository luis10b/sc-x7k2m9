// Puzzle-Sturm: 3 Minuten, so viele Puzzles wie möglich, beim dritten Fehler ist Schluss. Reine Logik.
export const DAUER_MS = 180000;
export const MAX_FEHLER = 3;

/** Von leicht nach schwer, jedes Mal etwas anders. pool: [[id, fen, züge, wertung]] */
export function reihenfolge(pool, zufall = Math.random) {
  const einmal = [...new Map(pool.map(p => [p[0], p])).values()];
  return einmal.map(p => ({ p, k: p[3] + zufall() * 250 })).sort((a, b) => a.k - b.k).map(e => e.p);
}
/** Aus vielen Puzzles eine Auswahl, die langsam schwerer wird (jedes n-te). */
export function auswahl(sortiert, n = 90) {
  if (sortiert.length <= n) return sortiert;
  return Array.from({ length: n }, (_, i) => sortiert[Math.floor(i * sortiert.length / n)]);
}
/** Kalenderwoche nach ISO, z. B. «2026-W51». */
export function woche(datum = new Date()) {
  const d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const jahr = d.getUTCFullYear();
  return `${jahr}-W${String(Math.ceil(((d - Date.UTC(jahr, 0, 1)) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}
