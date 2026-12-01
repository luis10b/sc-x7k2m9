// Reiter «Freunde»: per Benutzername hinzufügen, Ratings und Fortschritt vergleichen, beim Anbieter herausfordern.
// Die Liste bleibt auf diesem Gerät. Daten und Rechnung in js/freunde-daten.js.
import * as D from './freunde-daten.js';
import { ZEITFORMATE, zeitformat } from './heute-plan.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FRISCH = 10 * 60;   // so viele Sekunden gelten geladene Zahlen als aktuell

let neuZeichnen = () => {};
let ablage = null;
const A = { format: null, offen: null, formular: false, name: '', quelle: 'chess.com', meldung: '', sucht: false, laedt: false, konten: [] };

const jetzt = () => Math.floor(Date.now() / 1000);
const freunde = () => ablage.get('freunde', []);
const daten = () => ablage.get('freunde.daten', {});
const merken = (k, v) => ablage.set('freunde.daten', { ...daten(), [k]: v });

export function startFreunde(rerender, store) {
  ablage = store;
  neuZeichnen = () => {
    const tippt = document.activeElement && document.activeElement.id === 'fr-name';
    rerender();
    const feld = tippt && document.getElementById('fr-name');
    if (feld) { feld.focus(); feld.setSelectionRange(feld.value.length, feld.value.length); }
  };
}

/** Lädt alle veralteten Einträge nacheinander (die Anbieter mögen keine vielen Anfragen gleichzeitig). */
async function aktualisieren(alles = false) {
  if (A.laedt) return;
  const alt = [...A.konten, ...freunde()].filter(p => { const d = daten()[D.schluessel(p.quelle, p.name)]; return alles || !d || jetzt() - d.stand > FRISCH; });
  if (!alt.length) return;
  A.laedt = true; neuZeichnen();
  for (const p of alt) {
    const k = D.schluessel(p.quelle, p.name);
    try { merken(k, { ...(await D.ladePerson(p.quelle, p.name)), stand: jetzt() }); }
    catch (e) { merken(k, { ...(daten()[k] || {}), fehler: e.message, stand: jetzt() }); }   // alte Zahlen bleiben stehen
    neuZeichnen();
  }
  A.laedt = false; neuZeichnen();
}

async function hinzufuegen() {
  const name = A.name.trim(), quelle = A.quelle;
  if (A.sucht) return;
  const k = D.schluessel(quelle, name);
  if (!D.nameGueltig(name)) A.meldung = 'Bitte gib einen Benutzernamen ein (Buchstaben, Zahlen, - und _).';
  else if (freunde().some(p => D.schluessel(p.quelle, p.name) === k)) A.meldung = `«${name}» ist schon in deiner Liste.`;
  else if (A.konten.some(p => D.schluessel(p.quelle, p.name) === k)) A.meldung = 'Das bist du selbst.';
  else {
    A.sucht = true; A.meldung = ''; neuZeichnen();
    try {
      const p = await D.ladePerson(quelle, name);
      ablage.set('freunde', [...freunde(), { quelle, name: p.name }]);
      merken(k, { ...p, stand: jetzt() });
      A.name = ''; A.formular = false;
    } catch (e) { A.meldung = e.message; }
    A.sucht = false;
  }
  neuZeichnen();
}

// ------------------------------------------------------------ Anzeige
const delta = d => `<span class="h-delta${d > 0 ? ' gut' : ''}">${d ? `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}` : '&nbsp;'}</span>`;
const partien = w => (w.partien ? `${w.partien} ${w.partien === 1 ? 'Partie' : 'Partien'}, ${w.siege} ${w.siege === 1 ? 'Sieg' : 'Siege'}` : 'keine Partie');

function formular() {
  return `<div class="card"><b>Freund hinzufügen</b>
    <div class="seg">${Object.entries(D.QUELLEN).map(([k, n]) => `<button type="button" data-fr="quelle" data-v="${k}" class="${A.quelle === k ? 'on' : ''}" aria-pressed="${A.quelle === k}">${n}</button>`).join('')}</div>
    <input id="fr-name" type="text" value="${esc(A.name)}" placeholder="Benutzername auf ${D.QUELLEN[A.quelle]}" aria-label="Benutzername" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="done">
    ${A.meldung ? `<div class="err-msg">${esc(A.meldung)}</div>` : ''}
    <button type="button" class="bigbtn" data-fr="neu"${A.sucht ? ' disabled' : ''}>${A.sucht ? 'Suche …' : 'Hinzufügen'}</button></div>`;
}

function person(p, platz) {
  const k = D.schluessel(p.quelle, p.name), w = p.werte && p.werte[A.format], offen = !p.ich && A.offen === k;
  const unter = !p.werte ? (p.fehler || 'lädt …') : `${partien(w)}${p.online ? ` · ${D.zuletzt(p.online, jetzt())}` : ''}`;
  let h = `<div class="fr-person${p.ich ? ' ich' : ''}"><button type="button" class="fr-zeile"${p.ich ? '' : ` data-fr="auf" data-k="${esc(k)}" aria-expanded="${offen}"`}>
    <span class="fr-platz">${w && w.rating != null ? platz : '–'}</span><span class="fr-bild" aria-hidden="true">${esc(p.name[0].toUpperCase())}</span>
    <span class="fr-name"><b>${esc(p.name)}</b><small>${esc(unter)}</small></span>
    <span class="fr-wert"><b>${w && w.rating != null ? w.rating : '–'}</b>${w ? delta(w.delta) : ''}</span></button>`;
  if (offen) {
    h += `<div class="fr-mehr">${p.werte ? `<div class="stats">${D.FORMATE.map(f => `<div class="stat"><b>${p.werte[f].rating ?? '–'}</b><span>${ZEITFORMATE[f]}</span></div>`).join('')}</div>` : ''}
      ${p.fehler ? `<p>${esc(p.fehler)}</p>` : ''}
      <div class="fr-knoepfe"><a class="bigbtn" href="${esc(D.herausfordernUrl(p.quelle, p.name))}" target="_blank" rel="noopener">Herausfordern</a>
      <a class="bigbtn ghost" href="${esc(D.profilUrl(p.quelle, p.name))}" target="_blank" rel="noopener">Profil</a>
      <button type="button" class="bigbtn danger fr-weg" data-fr="weg" data-k="${esc(k)}" aria-label="${esc(p.name)} entfernen">×</button></div></div>`;
  }
  return h + '</div>';
}

export function viewFreunde(profile) {
  A.format = A.format || zeitformat(profile);
  A.konten = D.eigeneKonten(profile);
  const liste = freunde(), d = daten();
  setTimeout(() => { if (freunde().length) aktualisieren(); }, 0);
  let h = `<div class="h-titel"><h2>Chess.com und Lichess</h2><span>letzte ${D.TAGE} Tage</span></div>`;
  if (!liste.length) {
    return h + (A.formular ? formular() : '<button type="button" class="bigbtn ghost" data-fr="formular">Account zum Vergleichen hinzufügen</button>') + '<p class="fr-fuss">Ohne Anmeldung: Gezeigt wird, was Chess.com und Lichess öffentlich zeigen.</p>';
  }
  h += `<div class="spalten"><div><div class="umschalter">${D.FORMATE.map(f => `<button type="button" data-fr="format" data-v="${f}" class="${A.format === f ? 'on' : ''}" aria-pressed="${A.format === f}">${ZEITFORMATE[f]}</button>`).join('')}</div>`;
  for (const [quelle, titel] of Object.entries(D.QUELLEN)) {   // getrennt, weil die Ratings nicht vergleichbar sind
    const dort = liste.filter(p => p.quelle === quelle);
    if (!dort.length) continue;
    const personen = dort.map(p => ({ ...p, ...(d[D.schluessel(p.quelle, p.name)] || {}), quelle }));
    const meine = A.konten.filter(p => p.quelle === quelle);
    const ich = D.zusammen(meine.map(p => d[D.schluessel(quelle, p.name)]));
    if (meine.length) personen.push({ ...(ich || {}), quelle, name: profile.name || 'Du', ich: true });
    h += `<div class="h-titel"><h2>${titel}</h2><span>${esc(ZEITFORMATE[A.format])}</span></div>
      <section class="fr-liste">${D.rangliste(personen, A.format).map((p, i) => person(p, i + 1)).join('')}</section>`;
  }
  h += '</div><div>';
  h += A.formular ? `<div style="margin-top:18px">${formular()}</div>` : '<button type="button" class="bigbtn" data-fr="formular" style="margin-top:18px">+ Freund hinzufügen</button>';
  h += `<p class="fr-fuss">${A.laedt ? 'Lädt …' : '<button type="button" class="fr-link" data-fr="laden">Aktualisieren</button>'}</p>`;
  h += '</div></div>';
  return h;
}

// ------------------------------------------------------------ Ereignisse
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-fr]');
    if (!t || !ablage) return;
    const a = t.dataset.fr;
    if (a === 'neu') { hinzufuegen(); return; }
    if (a === 'laden') { aktualisieren(true); return; }
    if (a === 'quelle') { A.quelle = t.dataset.v; A.meldung = ''; }
    else if (a === 'format') A.format = t.dataset.v;
    else if (a === 'formular') A.formular = true;
    else if (a === 'auf') A.offen = A.offen === t.dataset.k ? null : t.dataset.k;
    else if (a === 'weg') {
      const p = freunde().find(x => D.schluessel(x.quelle, x.name) === t.dataset.k);
      if (!p || !confirm(`«${p.name}» aus deiner Liste entfernen?`)) return;
      ablage.set('freunde', freunde().filter(x => D.schluessel(x.quelle, x.name) !== t.dataset.k));
      A.offen = null;
    }
    neuZeichnen();
  });
  document.addEventListener('input', e => { if (e.target && e.target.id === 'fr-name') A.name = e.target.value; });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'fr-name') { e.preventDefault(); hinzufuegen(); } });
}
