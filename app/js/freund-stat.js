// Statistik-Karte auf der Seite eines Freunden: Rating-Verlauf, Siege, Genauigkeit. Die Daten holt der Browser direkt
// von Chess.com (öffentlich, nur der Name des Freundes); gespeichert wird nichts.
import { fetchWertungen } from './sources.js';
import { ZEITFORMATE, TAGE_STATISTIK } from './heute-plan.js';
import { freundStatistik } from './freund-stat-core.js';
import { linie, kachel, aenderung } from './heute-teile.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FS = { z: 'rapid', tage: TAGE_STATISTIK };
const daten = new Map();   // Chess.com-Name (klein) → {laedt} | {am, games, aktuell} | {am, fehler}
const FRISCH_MS = 10 * 60000;

function laden(cc, neu) {
  const k = cc.toLowerCase(), e = daten.get(k);
  if (e && (e.laedt || Date.now() - e.am < FRISCH_MS)) return e;
  const neuer = { laedt: true, am: Date.now() };
  daten.set(k, neuer);
  fetchWertungen(cc).then(d => daten.set(k, { am: Date.now(), ...d }))
    .catch(() => daten.set(k, { am: Date.now() - FRISCH_MS + 60000, fehler: true }))   // nach einer Minute nochmal versuchen
    .finally(neu);
  return neuer;
}

/** «fs-z» = Zeitformat, «fs-t» = Tage. */
export function waehleFreundStat(art, wert) {
  if (art === 'fs-z' && ZEITFORMATE[wert]) FS.z = wert;
  if (art === 'fs-t') FS.tage = Number(wert) === 1 ? 1 : TAGE_STATISTIK;
}

/** name: Anzeigename des Freundes, cc: sein Chess.com-Name (oder leer), neu: zeichnet die Seite neu, wenn die Daten da sind. */
export function statistikHtml(name, cc, neu) {
  const titel = rechts => `<div class="h-titel"><h2>Statistik</h2><span>${esc(rechts)}</span></div>`;
  if (!cc) return titel('') + `<div class="card mute small">${esc(name)} hat keinen Chess.com-Namen im Profil.</div>`;
  const e = laden(cc, neu), z = FS.z, tage = FS.tage;
  if (e.laedt) return titel('') + '<div class="card mute">Lade die Statistik …</div>';
  if (e.fehler) return titel('') + '<div class="card mute small">Die Statistik ist gerade nicht erreichbar.</div>';
  const s = freundStatistik(e.games, e.aktuell, z, tage, Math.floor(Date.now() / 1000));
  const knopf = (art, wert, text, an) => `<button type="button" data-on="${art}" data-id="${wert}" class="${an ? 'on' : ''}" aria-pressed="${an}">${text}</button>`;
  const ruhig = s.wert != null && !s.verlauf.length;
  const partien = n => `${n} ${n === 1 ? 'Partie' : 'Partien'}`;
  return titel(`${ZEITFORMATE[z]} · ${tage === 1 ? '1 Tag' : `${tage} Tage`}`)
    + `<section class="h-karte"><div class="umschalter h-um">${[['rapid', 'Schnell'], ['blitz', 'Blitz'], ['bullet', 'Bullet']].map(([k, n]) => knopf('fs-z', k, n, z === k)).join('')}</div>
      <div class="h-rating"><div><b>${s.wert ?? '–'}</b>${ruhig ? '<span class="h-delta">keine Partie</span>' : aenderung(s.delta, s.delta > 0)}</div>${linie(s.verlauf, 44, 'gross')}</div>
      ${s.wert == null ? `<p class="h-leer">Noch keine Wertung in ${esc(ZEITFORMATE[z])}.</p>` : ''}
      <div class="umschalter h-um h-zeit">${knopf('fs-t', 1, '1 Tag', tage === 1)}${knopf('fs-t', TAGE_STATISTIK, '7 Tage', tage !== 1)}</div></section>
    <div class="h-kacheln" style="margin-top:8px">
      ${kachel('Genauigkeit', s.acc.text, { delta: s.acc.delta, besser: s.acc.besser, verlauf: s.acc.linie, unter: `${s.acc.n} analysiert` })}
      ${kachel('Siege', s.sieg.text, { delta: s.sieg.delta, besser: s.sieg.besser, verlauf: s.sieg.linie, unter: partien(s.sieg.n) })}
      ${kachel('Partien', String(s.sieg.n), { unter: ZEITFORMATE[z] })}</div>
    <p class="mute small">Die Genauigkeit zeigt Chess.com nur für Partien, die dort geprüft wurden.</p>`;
}
