// Führt den Abgleich mit dem eigenen Konto aus (Regeln in js/abgleich-core.js).
import { plane, zumHochladen, vomServer, vereine, pruefsumme, gehoertDazu, ABGELEITET, GRENZE } from './abgleich-core.js';

const MERKER = 'sc.abgleich';
const lies = (speicher) => { try { return JSON.parse(speicher.getItem(MERKER)) || {}; } catch (e) { return {}; } };
export const abgleichNutzer = speicher => lies(speicher).nutzer || null;

function lokaleDaten(speicher) {
  const o = {};
  for (let i = 0; i < speicher.length; i++) { const k = speicher.key(i); if (gehoertDazu(k)) o[k] = speicher.getItem(k); }
  return o;
}

/** Vor dem ersten Abgleich eines anderen Kontos auf diesem Gerät: die Daten des alten Kontos entfernen. */
export function leereGeraet(speicher) {
  Object.keys(lokaleDaten(speicher)).forEach(k => speicher.removeItem(k));
  speicher.removeItem(MERKER);
}

/** Gleicht ab. Gibt {neu: true} zurück, wenn sich auf diesem Gerät etwas Sichtbares geändert hat (dann neu laden). */
export async function gleicheAb(api, speicher) {
  const ich = api.nutzer();
  if (!ich) return { neu: false };
  const alt = lies(speicher);
  const merker = alt.nutzer === ich.id ? alt.eintraege || {} : {};
  const server = await api.anfrage('/rest/v1/spielstand?select=schluessel,geaendert');
  const lokal = lokaleDaten(speicher);
  const plan = plane(lokal, server, merker);
  const holen = [...plan.runter, ...plan.beide];
  const werte = new Map();
  for (let i = 0; i < holen.length; i += 20) {
    const teil = holen.slice(i, i + 20).map(k => `"${k}"`).join(',');
    (await api.anfrage(`/rest/v1/spielstand?select=schluessel,wert,geaendert&schluessel=in.(${encodeURIComponent(teil)})`)).forEach(z => werte.set(z.schluessel, z));
  }
  let neu = false;
  const hoch = [...plan.hoch];
  for (const k of holen) {
    const z = werte.get(k);
    if (!z) continue;
    const vorher = speicher.getItem(k);
    const nachher = plan.beide.includes(k) && vorher != null ? vomServer(k, vereine(k, vorher, z.wert), vorher) : vomServer(k, z.wert, vorher);
    if (nachher !== vorher) {
      speicher.setItem(k, nachher);
      if (!ABGELEITET.has(k)) neu = true;
    }
    if (zumHochladen(k, nachher) === z.wert) merker[k] = { p: pruefsumme(z.wert), s: z.geaendert };
    else hoch.push(k);
  }
  const zeilen = hoch.map(k => ({ nutzer: ich.id, schluessel: k, wert: zumHochladen(k, speicher.getItem(k)) })).filter(z => z.wert != null && z.wert.length < GRENZE);
  for (let i = 0; i < zeilen.length; i += 10) {
    const teil = zeilen.slice(i, i + 10);
    const antwort = await api.anfrage('/rest/v1/spielstand?on_conflict=nutzer,schluessel&select=schluessel,geaendert', { method: 'POST', body: teil, kopf: { Prefer: 'resolution=merge-duplicates,return=representation' } });
    antwort.forEach(a => { const z = teil.find(x => x.schluessel === a.schluessel); merker[a.schluessel] = { p: pruefsumme(z.wert), s: a.geaendert }; });
  }
  speicher.setItem(MERKER, JSON.stringify({ nutzer: ich.id, eintraege: merker }));
  return { neu };
}
