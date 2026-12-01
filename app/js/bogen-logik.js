// Bogen-Navigation (Handy): reine Rechnung ohne DOM. Vorlage: das Menü im JAIT-Cockpit (js/bogen.js). Von tests/bogen.test.mjs geprüft.
export const STILL_MS = 70, LANGSAM = 0.35, HALTEN_MS = 1500, RING_AB = 450, HUB = 31;

/** Radius des Bogens aus der Breite des Bildschirms. */
export const radius = vw => Math.round(Math.max(140, Math.min(176, (vw - 24) / 2)));
/** Innere Bahn, auf der die Ziele liegen. */
export const radiusInnen = R => Math.round(R * 0.74);

/** Mittelpunkt von Ziel k von n auf dem Halbkreis (Ursprung oben links der Scheibe), th = Winkel im Bogenmass. */
export function zielPos(k, n, R, RI) {
  const th = Math.PI - (k + 0.5) * Math.PI / n;
  return { x: R + RI * Math.cos(th), y: R - RI * Math.sin(th), th };
}

/** Wohin der Finger zeigt: -2 = unten (abbrechen), -1 = Nabe, 0..n-1 = Ziel. (cx, cy) ist die Mitte der Nabe. */
export function wahl(x, y, cx, cy, n) {
  const dx = x - cx, dy = cy - y;
  if (dy < -22) return Math.abs(dx) >= 64 ? (dx < 0 ? 0 : n - 1) : -2;
  if (Math.hypot(dx, dy) < HUB + 6) return -1;
  const th = Math.atan2(Math.max(dy, 0), dx);
  return Math.max(0, Math.min(n - 1, Math.floor((Math.PI - th) / (Math.PI / n))));
}

/** Drehung des Keils auf Ziel s (Grad, 0 = nach oben). */
export const keilWinkel = (s, n) => 90 - (180 - (s + 0.5) * 180 / n);
/** Drehung des Zeigers zum Finger (Grad). */
export function zeigerWinkel(x, y, cx, cy) {
  const dx = x - cx, dy = cy - y;
  const th = dy < 0 ? (dx < 0 ? Math.PI : 0) : Math.atan2(dy, dx);
  return 90 - th * 180 / Math.PI;
}

/** Tempo der letzten ~50 ms bis zum Loslassen in Pixel je Millisekunde. spur = [[x, y, ms], ...], letzter Eintrag = Loslass-Punkt. */
export function tempo(spur) {
  if (spur.length < 2) return 0;
  const b = spur[spur.length - 1];
  let a = spur[0];
  for (let i = spur.length - 2; i >= 0; i--) { a = spur[i]; if (b[2] - spur[i][2] >= 50) break; }
  const dt = Math.max(1, b[2] - a[2]);
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / dt;
}

/**
 * Was beim Loslassen passiert. Eingabe: sel (Ziel unter dem Finger), weit (Finger hat sich bewegt), herkunft ('griff' | 'bogen'),
 * d0 (Abstand beim Aufsetzen von der Mitte), R, spur, still (Zeit, seit der der Finger ruht), t (jetzt), hoch/quer (Weg seit dem Aufsetzen), besucht, erledigt.
 * Ergebnis: {aktion: 'waehle' | 'zu' | 'offen' | 'nichts', k}.
 */
export function loslassen(z) {
  if (z.erledigt) return { aktion: 'nichts' };
  if (!z.weit) {                                           // ein Tipp
    if (z.herkunft === 'griff') return { aktion: 'offen' };
    if (z.d0 > z.R + 4) return { aktion: 'zu' };
    if (z.sel >= 0) return { aktion: 'waehle', k: z.sel };
    return { aktion: 'zu' };
  }
  const v = tempo(z.spur), ruhig = z.t - z.still;
  if (z.sel === -2 || (z.hoch < -30 && z.quer < -z.hoch && v > 0.3)) return { aktion: 'zu' };          // Runterwischen schliesst
  if (z.sel >= 0 && (v < LANGSAM || ruhig >= STILL_MS)) return { aktion: 'waehle', k: z.sel };         // zur Ruhe gekommen: gewählt
  if (z.sel >= 0 || !z.besucht) return { aktion: 'offen' };                                            // in voller Fahrt oder nur hochgeschoben
  return { aktion: 'zu' };                                                                             // draussen gewesen, zurück in die Nabe
}
