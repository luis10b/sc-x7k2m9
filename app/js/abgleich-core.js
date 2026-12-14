// Abgleich zwischen Geräten: Was wird hochgeladen, und was passiert, wenn beide Seiten etwas Neues haben?
// Reine Logik, geprüft in tests/online.test.mjs. Ausgeführt wird der Abgleich in js/abgleich.js.

/** Diese Einträge bleiben immer auf dem Gerät: Anmeldung, Zwischenspeicher, laufende Bot-Partie. */
export const NUR_HIER = new Set(['sc.sitzung', 'sc.abgleich', 'sc.spiel.laufend', 'sc.lastSync', 'sc.freunde.daten', 'sc.push', 'sc.kontoFrage', 'sc.doppel', 'sc.flamme.stand', 'sc.flamme.gesendet', 'sc.letzte', 'sc.formate']);
/** Wird auf jedem Gerät neu berechnet: dafür muss die App nach dem Abgleich nicht neu laden. */
export const ABGELEITET = new Set(['sc.tag.log', 'sc.tag.auswahl', 'sc.tag.partien']);
export const GRENZE = 1900000;   // Zeichen je Eintrag

export const gehoertDazu = k => /^(sc|jait)\.[A-Za-z0-9:._-]{1,60}$/.test(k) && !NUR_HIER.has(k);

const lies = t => { try { return { ok: true, v: JSON.parse(t) }; } catch (e) { return { ok: false }; } };

/** Was hochgeladen wird. Der Lichess-Token verlässt das Gerät nie. */
export function zumHochladen(k, text) {
  if (k !== 'sc.profile') return text;
  const p = lies(text);
  if (!p.ok || !p.v) return text;
  const { lichessToken, ...rest } = p.v;
  return JSON.stringify(rest);
}
/** Was lokal gespeichert wird, wenn es vom Server kommt: der eigene Lichess-Token bleibt erhalten. */
export function vomServer(k, serverText, lokalText) {
  if (k !== 'sc.profile' || lokalText == null) return serverText;
  const s = lies(serverText), l = lies(lokalText);
  return s.ok && s.v && l.ok && l.v && l.v.lichessToken ? JSON.stringify({ ...s.v, lichessToken: l.v.lichessToken }) : serverText;
}

export function pruefsumme(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36) + ':' + text.length;
}

const istObjekt = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hatIds = l => l.every(x => istObjekt(x) && x.id != null);
/** Zwei Stände zusammenführen, ohne Fortschritt zu verlieren. */
function misch(a, b) {   // a = dieses Gerät, b = Server
  if (b === undefined || b === null || b === '') return a === undefined ? b : a;
  if (a === undefined || a === null || a === '') return b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (hatIds(a) && hatIds(b)) {
      const alle = new Map(b.map(x => [x.id, x]));
      a.forEach(x => { const y = alle.get(x.id); alle.set(x.id, y ? misch(x, y) : x); });
      const zeit = x => x.ts || (x.am ? Date.parse(x.am) / 1000 : 0) || 0;
      const liste = [...alle.values()], absteigend = !(b.length > 1 && zeit(b[0]) < zeit(b[b.length - 1]));   // Reihenfolge wie beim Server
      return liste.sort((x, y) => (absteigend ? zeit(y) - zeit(x) : zeit(x) - zeit(y)));
    }
    if ([...a, ...b].every(x => typeof x !== 'object')) return [...new Set([...b, ...a])];
    return b;
  }
  if (istObjekt(a) && istObjekt(b)) {
    const o = {};
    new Set([...Object.keys(b), ...Object.keys(a)]).forEach(k => { o[k] = misch(a[k], b[k]); });
    return o;
  }
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  return b;
}
export function vereine(k, lokalText, serverText) {
  const l = lies(lokalText), s = lies(serverText);
  if (!l.ok || !s.ok) return serverText;
  if (k === 'sc.wertung') return (l.v?.n || 0) > (s.v?.n || 0) ? lokalText : serverText;
  if (k === 'sc.profile') {   // Einstellungen: der Server gewinnt, leere Felder werden ergänzt
    const o = { ...l.v };
    Object.entries(s.v || {}).forEach(([f, w]) => { if (!(w === '' || w == null || (Array.isArray(w) && !w.length))) o[f] = w; });
    return JSON.stringify(o);
  }
  const o = misch(l.v, s.v);
  if (k === 'sc.lernen') Object.entries(o.matt || {}).forEach(([art, e]) => {   // beim Matt zählt die kleinste Zugzahl
    const werte = [l.v?.matt?.[art]?.best, s.v?.matt?.[art]?.best].filter(Number.isFinite);
    if (werte.length) e.best = Math.min(...werte);
  });
  return JSON.stringify(o);
}

/** lokal: {schluessel: text}, server: [{schluessel, geaendert}], merker: {schluessel: {p, s}} vom letzten Abgleich.
 *  Ergebnis: was hoch, was runter und wo beide Seiten Neues haben. */
export function plane(lokal, server, merker = {}) {
  const dort = new Map(server.map(z => [z.schluessel, z.geaendert]));
  const plan = { hoch: [], runter: [], beide: [] };
  new Set([...Object.keys(lokal), ...dort.keys()]).forEach(k => {
    if (!gehoertDazu(k)) return;
    const l = lokal[k], s = dort.get(k), m = merker[k];
    if (l == null) { plan.runter.push(k); return; }
    if (s == null) { plan.hoch.push(k); return; }
    const hierNeu = !m || pruefsumme(zumHochladen(k, l)) !== m.p, dortNeu = !m || m.s !== s;
    if (hierNeu && dortNeu) plan.beide.push(k);
    else if (hierNeu) plan.hoch.push(k);
    else if (dortNeu) plan.runter.push(k);
  });
  return plan;
}
