// Reine Rechnung für die Heute-Seite (ohne Oberfläche): Tage, Serie und die Reihen der Kurven. Von tests/heute.test.mjs geprüft.
export const TAGE = 28;
export const BLOCK = 5;                      // Der Verlauf auf Heute zeigt eine Runde von 5 Tagen und beginnt dann neu.
export const isoVon = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** Serie: aufeinanderfolgende Tage mit etwas Geübtem bis heute (ist heute noch leer, zählt gestern). */
export function serie(tage) {
  const set = new Set(tage);
  const d = new Date();
  if (!set.has(isoVon(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(isoVon(d)) && n < 400) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Die letzten n Tage als ISO-Liste, älteste zuerst. */
export function tageListe(n = TAGE) {
  const out = [], d = new Date();
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) { out.push(isoVon(d)); d.setDate(d.getDate() + 1); }
  return out;
}
const mittel = l => l.reduce((a, b) => a + b, 0) / l.length;

/** Drei Reihen über dieselben Tage. Lücken (Tage ohne Partie) bleiben null; Lernen ist die laufende Summe der Lernpunkte. */
export function reihen(tage, games, lernProTag) {
  const nachTag = {};
  games.forEach(g => { const t = String(g.date || '').slice(0, 10); if (t) (nachTag[t] = nachTag[t] || []).push(g); });
  const acc = tage.map(t => { const l = (nachTag[t] || []).map(g => g.accuracy).filter(a => a != null); return l.length ? mittel(l) : null; });
  const fehl = tage.map(t => { const l = (nachTag[t] || []).map(g => (g.counts ? g.counts.Blunder + g.counts.Mistake : null)).filter(a => a != null); return l.length ? mittel(l) : null; });
  let summe = 0;
  const lern = tage.map(t => { summe += lernProTag[t] || 0; return summe; });
  return { acc, fehl, lern };
}


export const plusTage = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoVon(new Date(y, m - 1, d + n)); };
/** Die 5 Tage einer Runde ab start. */
export const blockTage = start => Array.from({ length: BLOCK }, (_, i) => plusTage(start, i));
/** Fertige Runden seit start (als Startdaten) und der Start der laufenden Runde. Eine Runde ist fertig, sobald der 6. Tag begonnen hat. */
export function runden(start, heute) {
  const fertig = []; let s = start;
  while (plusTage(s, BLOCK) <= heute && fertig.length < 400) { fertig.push(s); s = plusTage(s, BLOCK); }
  return { fertig, aktuell: s };
}
/** Zusammenfassung einer Runde für das Langzeit-Protokoll im Profil. */
export function rundeSumme(tage, games, lernProTag) {
  const r = reihen(tage, games, lernProTag);
  const mw = a => { const v = a.filter(z => z != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const rund = (v, k) => (v == null ? null : Math.round(v * k) / k);
  const set = new Set(tage);
  return { acc: rund(mw(r.acc), 10), fehl: rund(mw(r.fehl), 10), lern: Math.round(r.lern[r.lern.length - 1]), partien: games.filter(g => set.has(String(g.date || '').slice(0, 10))).length };
}

/** Gemeinsame Skala der Kurven: alle drei laufen von 0 bis 1 auf derselben Höhe, damit sie gleich wachsen.
 *  Genauigkeit 50 bis 100 %, Lernen 0 bis 100 Punkte je Runde (Ziel), Fehler 0 bis 6 je Partie. */
export const SKALA = { acc: [50, 100], lern: [0, 100], fehl: [0, 6] };
export const normiert = (art, v) => { const [lo, hi] = SKALA[art]; return Math.max(0, Math.min(1, (v - lo) / (hi - lo))); };

/** Kennzahlen einer Runde aus den Partien der 5 Tage. elo = Veränderung der Wertung in der häufigsten Zeitklasse der Runde
 *  (Vergleich mit der letzten Partie vor der Runde, sonst mit der ersten der Runde). Ohne Partien sind alle Partie-Werte null. */
export function kennzahlen(tage, games, lernSumme) {
  const set = new Set(tage);
  const ts = x => x.ts || 0;
  const g = games.filter(x => set.has(String(x.date || '').slice(0, 10))).sort((a, b) => ts(a) - ts(b));
  const lern = Math.round(lernSumme || 0);
  if (!g.length) return { partien: 0, elo: null, acc: null, sieg: null, fehl: null, lern };
  const accs = g.map(x => x.accuracy).filter(a => a != null);
  const fehler = g.map(x => (x.counts ? x.counts.Blunder + x.counts.Mistake : null)).filter(a => a != null);
  const mw = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const rund = (v, k) => (v == null ? null : Math.round(v * k) / k);
  const zaehl = {}; g.forEach(x => { zaehl[x.time_class] = (zaehl[x.time_class] || 0) + 1; });
  const kl = Object.keys(zaehl).sort((a, b) => zaehl[b] - zaehl[a])[0];   // häufigste Zeitklasse der Runde
  const gk = g.filter(x => x.time_class === kl && x.my_rating != null);
  let elo = null;
  if (gk.length) {
    const vor = games.filter(x => x.time_class === kl && x.my_rating != null && ts(x) < ts(gk[0])).sort((a, b) => ts(b) - ts(a))[0];
    elo = gk[gk.length - 1].my_rating - (vor ? vor.my_rating : gk[0].my_rating);
  }
  return { partien: g.length, elo, acc: rund(mw(accs), 10), sieg: Math.round(100 * g.filter(x => x.result === 'Sieg').length / g.length), fehl: rund(mw(fehler), 10), lern };
}

/** Lineale für die Kennzahlen: von = schlecht (rot), bis = gut (grün); Ticks als Beschriftung der Achse. */
export const LINEALE = {
  elo: { von: -50, bis: 50, ticks: [-50, 0, 50], fmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v)) },
  acc: { von: 50, bis: 100, ticks: [50, 75, 100], fmt: v => Math.round(v) + ' %' },
  sieg: { von: 0, bis: 100, ticks: [0, 50, 100], fmt: v => Math.round(v) + ' %' },
  fehl: { von: 6, bis: 0, ticks: [6, 3, 0], fmt: v => String(v) },
  lern: { von: 0, bis: 100, ticks: [0, 50, 100], fmt: v => Math.round(v) + ' Pkt.' },
};
/** Lage eines Werts auf dem Lineal in Prozent (0 = links, 100 = rechts), gekappt. */
export const lage = (art, v) => { const { von, bis } = LINEALE[art]; return Math.max(0, Math.min(100, 100 * (v - von) / (bis - von))); };
/** Farbzone zur Lage: rot, gelb, grün. */
export const zone = pct => (pct < 34 ? 'r' : pct < 67 ? 'g' : 'v');
