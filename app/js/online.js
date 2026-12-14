// Konto, Freunde in der App, Herausforderungen und Online-Partien. Daten bei Supabase (js/online-api.js), Rechnung in
// js/online-spiel-core.js, Abgleich zwischen Geräten in js/abgleich.js, Benachrichtigungen in js/push.js.
import { neuerClient } from './online-api.js';
import * as G from './online-spiel-core.js';
import { gleicheAb, abgleichNutzer, leereGeraet } from './abgleich.js';
import { kannPush, nurVomHomeBildschirm, pushAn, pushEinschalten, pushAusschalten } from './push.js';
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';
import { schachFeld, vorZiele, mitPremoves } from './brett-logik.js';
import { uhrText, ZEITEN } from './spiel-core.js';
import { sanDe } from './spiel-analyse.js';
import { speicherePartie, zeigeAnalyse, hatPartie, spielLaeuft } from './spiel.js';
import { sprachwahl } from './sprache.js';
import { SW_DATEI } from './push.js';
import { startOnlineBlind, blindTeile, blindEingabe, blindZuruecksetzen } from './online-blind.js';
import { nachOben } from './seite.js';
import { startDuell, holeDuelle, duellListe, duellId, fordereDuell, antworteDuell, zurueckDuell, viewDuell } from './duell.js';
import { ordneDuelle, sicht, ausgang, standText, ZIEL } from './duell-core.js';

export const api = neuerClient({ speicher: localStorage });
export { viewDuell };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PARTIE_MS = 1500, LISTE_MS = 12000, ABGLEICH_MS = 30000;

let neuZeichnen = () => {}, ablage = null;
const A = {
  modus: 'anmelden', form: { email: '', passwort: '', benutzername: '' }, meldung: '', sendet: false,
  geladen: false, ich: null, freundschaften: [], spieler: new Map(), partien: [],
  offen: null, zeit: '10+0', farbe: 'z', suche: '', hinweis: '', weg: new Set(), duell: false,
  partie: null, feld: null, vor: [], umdrehen: false, blind: false, sicht: 0, bvon: null, zieht: false, geprueft: 0,
  wechselt: false,   // gerade am An- oder Abmelden: so lange läuft kein Abgleich nebenher
};
const SICHT_MS = 5000;   // so lange bleibt die Stellung nach einem Blick offen
const letzte = { liste: 0, partie: 0, abgleich: 0 };

const ich = () => api.nutzer();
const route = () => (location.hash || '#heute').slice(1).split(':');
const partieId = () => (route()[0] === 'online' ? route()[1] || null : null);
const person = id => A.spieler.get(id) || { anzeigename: 'Freund', benutzername: '' };
const gegnerVon = p => person(p.weiss === ich().id ? p.schwarz : p.weiss);
const melde = (art, werte) => api.funktion('benachrichtige', { art, ...werte }).catch(() => {});   // ohne Benachrichtigung geht alles weiter

export function startOnline(rerender, store) {
  ablage = store;
  neuZeichnen = () => {
    const feld = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.onF;
    rerender();
    const neu = feld && document.querySelector(`[data-on-f="${feld}"]`);
    if (neu) { neu.focus(); if (neu.type !== 'email') neu.setSelectionRange(neu.value.length, neu.value.length); }
  };
  if (pushAn()) navigator.serviceWorker.register(SW_DATEI()).catch(() => {});
  startOnlineBlind(() => { if (route()[0] === 'online') neuZeichnen(); }, (von, nach, umw) => { A.bvon = null; A.hinweis = ''; sendeZug(von, nach, umw, true); });
  startDuell({ api, ich, person, melde, neu: () => { if (route()[0] === 'duell') neuZeichnen(); } });
  setInterval(takt, 500);
  if (ich()) { abgleichen(); ladeListe(); }
}

// ------------------------------------------------------------ Abgleich
let gleicht = false;
export async function abgleichen() {
  if (!ich() || gleicht || A.wechselt || spielLaeuft() || (partieId() && A.partie && A.partie.status === 'laeuft') || duellId()) return;
  gleicht = true; letzte.abgleich = Date.now();
  try {
    const { neu } = await gleicheAb(api, localStorage);
    // Neues vom anderen Gerät: neu laden, damit alle Seiten damit rechnen (höchstens einmal pro Minute)
    if (neu && Date.now() - Number(sessionStorage.getItem('sc.neugeladen') || 0) > 60000) { sessionStorage.setItem('sc.neugeladen', String(Date.now())); location.reload(); }
  } catch (e) { /* ohne Netz beim nächsten Mal */ }
  gleicht = false;
}

// ------------------------------------------------------------ Laden
let laedt = false;
async function ladeListe() {
  if (!ich() || laedt || A.wechselt) return;
  laedt = true; letzte.liste = Date.now();
  try {
    const [freundschaften, spieler, partien] = await Promise.all([
      api.anfrage('/rest/v1/freundschaften?select=von,an,angenommen'),
      api.anfrage('/rest/v1/spieler?select=id,benutzername,anzeigename'),
      api.anfrage('/rest/v1/partien?select=*&order=geaendert.desc&limit=40'),
    ]);
    const vorher = JSON.stringify([A.geladen, A.freundschaften, [...A.spieler], A.partien, A.ich, duellListe()]);
    await holeDuelle();
    A.freundschaften = freundschaften; A.spieler = new Map(spieler.map(s => [s.id, s])); A.partien = partien;
    A.ich = A.spieler.get(ich().id) || null; A.geladen = true; A.hinweis = '';
    await meinProfil();
    partien.forEach(sichern);
    if (JSON.stringify([A.geladen, A.freundschaften, [...A.spieler], A.partien, A.ich, duellListe()]) !== vorher && ['freunde', 'konto', 'profil'].includes(route()[0])) neuZeichnen();
    einladung();
  } catch (e) {
    if (e.status === 401) { neuZeichnen(); }
    else if (A.hinweis !== e.message) { A.hinweis = e.message; if (route()[0] === 'freunde') neuZeichnen(); }
  }
  laedt = false;
}

/** Anzeigename und Schach-Accounts aus dem Profil der App ins Konto schreiben, wenn sie sich geändert haben. */
async function meinProfil() {
  if (!A.ich) return;
  const p = ablage.profile();
  if (!p) return;
  const name = String(p.name || '').trim().slice(0, 20);
  if (name && name !== A.ich.anzeigename) {
    await api.anfrage('/rest/v1/spieler?id=eq.' + A.ich.id, { method: 'PATCH', body: { anzeigename: name, chesscom: (p.chesscom[0] || '').slice(0, 30), lichess: (p.lichess || '').slice(0, 30) } });
    A.ich.anzeigename = name;
  }
}

/** Beendete Partien zu «Deine App-Partien» legen (mit Analyse). */
function sichern(p) {
  if (p.status !== 'beendet' || hatPartie('on:' + p.id)) return;
  if (Date.now() - Date.parse(p.geaendert) > 14 * 86400000) return;
  const rec = G.alsAppPartie(p, ich().id, (ablage.profile() || {}).name || (A.ich && A.ich.anzeigename) || 'Du', gegnerVon(p).anzeigename);
  if (rec) speicherePartie(rec);
}

let laedtPartie = false;
async function ladePartie() {
  const id = partieId();
  if (!ich() || !id || laedtPartie || A.zieht) return;
  laedtPartie = true; letzte.partie = Date.now();
  try {
    if (!A.geladen) await ladeListe();
    const [neu] = await api.anfrage('/rest/v1/partien?select=*&id=eq.' + encodeURIComponent(id));
    if (neu && partieId() === id && !A.zieht) uebernimm(neu);
    else if (!neu) { A.hinweis = 'Diese Partie gibt es nicht.'; neuZeichnen(); }
  } catch (e) { if (A.hinweis !== e.message) { A.hinweis = e.message; neuZeichnen(); } }
  laedtPartie = false;
}

/** Neuer Stand der offenen Partie: anzeigen, gegnerischen Zug gleiten lassen, Premove ausführen. */
function uebernimm(neu) {
  const alt = A.partie && A.partie.id === neu.id ? A.partie : null;
  if (alt && alt.geaendert === neu.geaendert && !A.hinweis) return;
  const was = G.neuerStand(alt, neu), hinweis = A.hinweis;
  if (!was.nehmen) return;
  A.partie = neu; A.hinweis = '';
  if (!alt) { A.feld = null; A.vor = []; A.umdrehen = neu.schwarz === ich().id; }
  const i = A.partien.findIndex(x => x.id === neu.id);
  if (i >= 0) A.partien[i] = neu;
  if (neu.status !== 'laeuft') { A.vor = []; schliessen(); sichern(neu); }
  if (was.zeichnen || hinweis) neuZeichnen();   // der eigene, schon gezeigte Zug wird nicht ein zweites Mal gezeichnet
  const u = was.gleiten;
  if (u) {
    if (!neu.blind) gleiten(u.slice(0, 2), u.slice(2, 4));
    if (A.vor.length && G.stand(neu, ich().id).binDran) { const v = A.vor.shift(); setTimeout(() => { sendeZug(v.von, v.nach, v.umw); }, 200); }
  }
}

async function sendeZug(von, nach, umw, gezogen) {
  const p = A.partie;
  if (!p || A.zieht) return;
  const anfrage = G.zugAnfrage(p, ich().id, von, nach, umw);
  if (!anfrage) { A.vor = []; A.feld = null; neuZeichnen(); return; }
  const s = G.stand(p, ich().id);
  // sofort zeigen, der Server bestätigt gleich darauf
  A.zieht = true; A.feld = null;
  A.partie = { ...p, zuege: [...p.zuege, anfrage.zug], zug_seit: new Date().toISOString(), remis_angebot: null,
    ...(s.uhr ? { ['uhr_' + s.farbe]: s.uhr[s.farbe] } : {}) };
  neuZeichnen(); if (!gezogen && !p.blind) gleiten(von, nach);   // eine gezogene Figur ist schon dort
  try {
    const neu = await api.rpc('ziehe', anfrage);
    A.zieht = false;
    if (A.partie && A.partie.id === neu.id) uebernimm(neu);
    if (neu.zeit === '0') melde('zug', { partie: neu.id });
  } catch (e) {
    A.zieht = false; A.partie = p; A.hinweis = e.message; neuZeichnen(); ladePartie();
  }
}

// ------------------------------------------------------------ Takt
function takt() {
  if (!ich() || document.visibilityState !== 'visible') return;
  const jetzt = Date.now(), id = partieId();
  if (id) {
    const p = A.partie && A.partie.id === id ? A.partie : null;
    if (!p || (['laeuft', 'angefragt'].includes(p.status) && jetzt - letzte.partie >= PARTIE_MS)) ladePartie();
    if (p && p.status === 'laeuft') {
      const s = G.stand(p, ich().id, jetzt);
      if (s.uhr) {
        document.querySelectorAll('[data-on-uhr]').forEach(e => { e.textContent = uhrText(s.uhr[e.dataset.onUhr]); });
        if (s.uhr[s.dran] <= 0 && jetzt - A.geprueft > 3000 && !A.zieht) { A.geprueft = jetzt; api.rpc('zeit_pruefen', { partie: p.id }).then(uebernimm).catch(() => {}); }
      }
    }
  }
  if (jetzt - letzte.liste >= LISTE_MS) ladeListe();
  if (jetzt - letzte.abgleich >= ABGLEICH_MS) abgleichen();
}

// ------------------------------------------------------------ Hinweis oben: Herausforderung eingetroffen
function einladung() {
  let el = document.getElementById('einladung');
  const o = ich() ? G.ordne(A.partien, ich().id) : null;
  const seite = route()[0];
  if (seite !== 'duell' && !(o && o.anMich.some(p => !A.weg.has(p.id))) && duellEinladung(el)) return;
  const offen = o && !['freunde', 'online', 'duell'].includes(seite) ? o.anMich.find(p => !A.weg.has(p.id)) : null;
  const los = o && !offen && !['online', 'duell'].includes(seite) ? o.laufend.find(p => p.von === ich().id && !p.zuege.length && !A.weg.has(p.id)) : null;
  const p = offen || los;
  if (!p) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'einladung'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const name = esc(gegnerVon(p).anzeigename);
  el.innerHTML = `<span><b>${offen ? `${name} fordert dich heraus` : `${name} hat angenommen`}</b><small>${esc(G.zeitText(p.zeit))}</small></span>
    <a class="go" href="${offen ? '#freunde' : `#online:${esc(p.id)}`}">${offen ? 'Ansehen' : 'Spielen'}</a><button type="button" data-on="schliessen" data-id="${esc(p.id)}" aria-label="Ausblenden">×</button>`;
}

/** Dasselbe für das Puzzle-Duell. true = der Hinweis steht. */
function duellEinladung(el) {
  if (!ich() || route()[0] === 'freunde') return false;
  const mein = ich().id, o = ordneDuelle(duellListe(), mein);
  const offen = o.anMich.find(d => !A.weg.has(d.id));
  const d = offen || o.dran.find(x => x.von === mein && !sicht(x, mein).ich.start && !A.weg.has(x.id));
  if (!d) return false;
  if (!el) { el = document.createElement('div'); el.id = 'einladung'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const name = esc(person(sicht(d, mein).er.id).anzeigename);
  el.innerHTML = `<span><b>${offen ? `${name} fordert dich heraus` : `${name} hat angenommen`}</b><small>Puzzle-Duell</small></span>
    <a class="go" href="#duell:${esc(d.id)}">${offen ? 'Ansehen' : 'Spielen'}</a><button type="button" data-on="schliessen" data-id="${esc(d.id)}" aria-label="Ausblenden">×</button>`;
  return true;
}

// ------------------------------------------------------------ Ansicht: Konto
const feld = (name, text, typ, extra = '') => `<label for="on-${name}">${text}</label><input id="on-${name}" data-on-f="${name}" type="${typ}" value="${esc(A.form[name])}" autocapitalize="none" spellcheck="false" ${extra}>`;

function pushKarte() {
  if (nurVomHomeBildschirm()) return '<div class="card"><b>Benachrichtigungen</b><p class="mute small" style="margin:6px 0 0">Auf dem iPhone: Teilen → «Zum Home-Bildschirm», die App von dort öffnen und hier einschalten.</p></div>';
  if (!kannPush()) return '';
  return pushAn()
    ? '<div class="card"><div class="row"><span><b>Benachrichtigungen an</b><br><span class="mute small">auf diesem Gerät</span></span><button type="button" class="chip on-chip" data-on="push-aus">Ausschalten</button></div></div>'
    : `<div class="card tip" style="flex-direction:column"><b>Benachrichtigungen</b><span class="mute small">Damit du merkst, wenn dich jemand herausfordert.</span><button type="button" class="bigbtn" data-on="push-an"${A.sendet ? ' disabled' : ''}>Benachrichtigungen erlauben</button></div>`;
}

/** main.js liefert beim Registrieren die Felder für Name und Schach-Accounts dazu. */
let haken = { felder: () => '', pruefe: () => '', name: () => '', speichere: () => {} };
export const kontoHaken = h => { haken = h; };
export const kontoModus = m => { A.modus = m; A.meldung = ''; };
export const benutzername = () => (A.ich ? A.ich.benutzername : '');
/** Lädt den eigenen Benutzernamen, falls er noch fehlt (für das Profil). */
export const ladeKonto = () => { if (ich() && !A.geladen) setTimeout(ladeListe, 0); };

/** Teile für Profil → Konto: oben, wer angemeldet ist; unten das Abmelden. */
export const kontoDetails = {
  oben() {
    const n = ich();
    if (!n) return `<div class="card tip" style="flex-direction:column"><b>Du hast noch kein Konto auf diesem Gerät</b><span class="mute small">Damit bleiben Handy und Laptop gleich, und du kannst Freunde herausfordern.</span><a class="bigbtn" href="#konto" data-on="modus" data-v="neu">Konto erstellen</a><a class="bigbtn ghost" href="#konto" data-on="modus" data-v="anmelden">Anmelden</a></div>`;
    const zeileMit = (was, wert) => `<div class="row pf-zeile"><span class="mute">${was}</span><b>${esc(wert)}</b></div>`;
    return `<div class="card">${A.ich ? zeileMit('Benutzername', A.ich.benutzername) : ''}${zeileMit('E-Mail', n.email)}</div>
      ${A.geladen && !A.ich ? `<div class="card">${feld('benutzername', 'Wähle einen Benutzernamen', 'text', 'maxlength="20"')}<button type="button" class="bigbtn" data-on="name">Speichern</button></div>` : ''}
      ${A.meldung ? `<div class="err-msg">${esc(A.meldung)}</div>` : ''}${pushKarte()}`;
  },
  unten: () => (ich() ? `<button type="button" class="bigbtn ghost" data-act="abmelden"${A.sendet ? ' disabled' : ''}>Abmelden</button>` : ''),
};

export function viewKonto() {
  if (ich()) { ladeKonto(); return `<div class="sp-kopf"><a class="chip" href="#profil">‹ Profil</a><h1>Konto</h1></div>${kontoDetails.oben()}${kontoDetails.unten()}`; }
  const neu = A.modus === 'neu';
  return `${sprachwahl('oben')}<h1>${neu ? 'Konto erstellen' : 'Anmelden'}</h1><p class="sub">${neu ? 'Alles, was du hier eingibst, gehört zu deinem Konto.' : 'Deine Daten kommen aus deinem Konto.'}</p>
    <div class="umschalter">${[['anmelden', 'Anmelden'], ['neu', 'Konto erstellen']].map(([k, t]) => `<button type="button" data-on="modus" data-v="${k}" class="${A.modus === k ? 'on' : ''}" aria-pressed="${A.modus === k}">${t}</button>`).join('')}</div>
    <form data-on-form novalidate>
      <div class="card">${neu ? feld('benutzername', 'Benutzername<small>So finden dich Freunde. 3 bis 20 Zeichen.</small>', 'text', 'maxlength="20" autocomplete="username"') : ''}
      ${feld('email', 'E-Mail', 'email', 'autocomplete="email" inputmode="email"')}
      ${feld('passwort', neu ? 'Passwort<small>Mindestens 8 Zeichen. Speichere es gut: «Passwort vergessen» gibt es noch nicht.</small>' : 'Passwort', 'password', `autocomplete="${neu ? 'new-password' : 'current-password'}"`)}</div>
      ${neu ? haken.felder() : ''}
      ${A.meldung ? `<div class="err-msg">${esc(A.meldung)}</div>` : ''}
      <button type="submit" class="bigbtn"${A.sendet ? ' disabled' : ''}>${A.sendet ? 'Einen Moment …' : neu ? 'Konto erstellen' : 'Anmelden'}</button>
    </form>
    <p class="fr-fuss"><a class="fr-link" href="#heute" data-start="gast">Ohne Konto weiter</a></p>`;
}

/** Abmelden wie in anderen Apps: erst alles im Konto sichern, dann die Daten von diesem Gerät entfernen. */
export async function abmelden() {
  if (!ich() || !confirm('Abmelden? Deine Daten bleiben in deinem Konto und werden von diesem Gerät entfernt.')) return;
  A.sendet = true; A.wechselt = true; neuZeichnen();
  try { await gleicheAb(api, localStorage); }
  catch (e) {
    if (!confirm('Deine letzten Änderungen konnten nicht gesichert werden. Trotzdem abmelden? Sie gehen dann verloren.')) { A.sendet = false; A.wechselt = false; neuZeichnen(); return; }
  }
  await pushAusschalten(api).catch(() => {});
  await api.abmelden();
  leereGeraet(localStorage); ablage.clear();
  location.hash = '';
  location.reload();
}

// ------------------------------------------------------------ Ansicht: Freunde in der App
const art = () => (A.duell ? 'duell' : A.blind ? 'blind' : 'normal');
const bild = name => `<span class="fr-bild" aria-hidden="true">${esc(String(name || '?')[0].toUpperCase())}</span>`;
const zeile = (name, unter, knoepfe) => `<div class="on-zeile">${bild(name)}<span class="fr-name"><b>${esc(name)}</b><small>${esc(unter)}</small></span><span class="on-knoepfe">${knoepfe}</span></div>`;
const knopf = (a, id, text, art = '') => `<button type="button" class="go ${art}" data-on="${a}" data-id="${esc(id)}"${A.sendet ? ' disabled' : ''}>${text}</button>`;

export function viewOnline() {
  if (!ich()) {
    return `<div class="card tip" style="flex-direction:column"><b>Online gegen deine Freunde</b><span class="mute small">Mit einem Konto forderst du sie heraus und wirst benachrichtigt.</span><a class="bigbtn" href="#konto">Anmelden oder Konto erstellen</a></div>`;
  }
  setTimeout(() => { if (Date.now() - letzte.liste > 2000) ladeListe(); }, 0);
  let h = A.hinweis ? `<div class="err-msg">${esc(A.hinweis)}</div>` : '';
  if (!A.geladen) return h + '<div class="card mute">Lade deine Freunde …</div>';
  if (!A.ich) return h + '<a class="bigbtn" href="#konto">Benutzernamen wählen</a>';
  const mein = ich().id, o = G.ordne(A.partien, mein);
  const andere = f => (f.von === mein ? f.an : f.von);
  const fertig = A.freundschaften.filter(f => f.angenommen), anMich = A.freundschaften.filter(f => !f.angenommen && f.an === mein), vonMir = A.freundschaften.filter(f => !f.angenommen && f.von === mein);
  const du = ordneDuelle(duellListe(), mein), dGegner = d => person(sicht(d, mein).er.id).anzeigename;
  const hin = (d, text, art = '') => `<a class="go ${art}" href="#duell:${esc(d.id)}">${text}</a>`;
  const eintraege = [
    ...du.anMich.map(d => zeile(dGegner(d), 'fordert dich heraus · Puzzle-Duell', knopf('duell-ja', d.id, 'Annehmen') + knopf('duell-nein', d.id, '×', 'ghost'))),
    ...du.dran.map(d => { const er = sicht(d, mein).er; return zeile(dGegner(d), er.ms != null ? `Puzzle-Duell · Zeit zum Schlagen: ${standText(er)}` : 'Puzzle-Duell · du bist dran', hin(d, 'Spielen')); }),
    ...du.wartet.map(d => zeile(dGegner(d), `Puzzle-Duell · du: ${standText(sicht(d, mein).ich)}`, hin(d, 'Ansehen', 'ghost'))),
    ...du.vonMir.map(d => zeile(dGegner(d), 'Herausforderung gesendet · Puzzle-Duell', knopf('duell-zurueck', d.id, 'Zurückziehen', 'ghost'))),
    ...o.anMich.map(p => zeile(gegnerVon(p).anzeigename, `fordert dich heraus · ${p.blind ? 'Blind · ' : ''}${G.zeitText(p.zeit)} · du: ${p.weiss === mein ? 'Weiss' : 'Schwarz'}`, knopf('annehmen', p.id, 'Annehmen') + knopf('ablehnen', p.id, '×', 'ghost'))),
    ...o.laufend.map(p => zeile(gegnerVon(p).anzeigename, `${G.stand(p, mein).binDran ? 'Du bist am Zug' : `${gegnerVon(p).anzeigename} ist am Zug`} · ${p.blind ? 'Blind · ' : ''}${G.zeitText(p.zeit)}`, `<a class="go" href="#online:${esc(p.id)}">Spielen</a>`)),
    ...o.vonMir.map(p => zeile(gegnerVon(p).anzeigename, `Herausforderung gesendet · ${p.blind ? 'Blind · ' : ''}${G.zeitText(p.zeit)}`, knopf('zurueck', p.id, 'Zurückziehen', 'ghost'))),
    ...anMich.map(f => zeile(person(f.von).anzeigename, `@${person(f.von).benutzername} möchte mit dir befreundet sein`, knopf('freund-ja', f.von, 'Annehmen') + knopf('freund-weg', f.von, '×', 'ghost'))),
  ];
  if (eintraege.length) h += `<div class="h-titel"><h2>Offen</h2></div><section class="fr-liste">${eintraege.join('')}</section>`;
  const vorbei = du.fertig.filter(d => Date.now() - Date.parse(d.geaendert) < 3 * 86400000).slice(0, 3);
  if (vorbei.length) h += `<div class="h-titel"><h2>Puzzle-Duelle</h2></div><section class="fr-liste">${vorbei.map(d => zeile(dGegner(d), `${ausgang(d, mein)} · du: ${standText(sicht(d, mein).ich)}`, hin(d, 'Ansehen', 'ghost'))).join('')}</section>`;
  h += `<div class="h-titel"><h2>Deine Freunde</h2><span>du bist @${esc(A.ich.benutzername)}</span></div>`;
  h += fertig.length ? `<section class="fr-liste">${fertig.map(f => {
    const id = andere(f), s = person(id), auf = A.offen === id;
    let z = `<div class="fr-person"><button type="button" class="fr-zeile" data-on="auf" data-id="${esc(id)}" aria-expanded="${auf}">${bild(s.anzeigename)}<span class="fr-name"><b>${esc(s.anzeigename)}</b><small>@${esc(s.benutzername)}</small></span><span class="go">Herausfordern</span></button>`;
    if (auf) {
      z += `<div class="fr-mehr"><div class="umschalter">${[['normal', 'Normal'], ['blind', 'Blind'], ['duell', 'Puzzle-Duell']].map(([k, t]) => `<button type="button" data-on="art" data-id="${k}" class="${art() === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        ${A.duell ? `<p class="mute small fr-blind">Wer zuerst ${ZIEL} schwere Puzzles löst. Falsche zählen nicht, Tipps gibt es keine.</p>` : `<div class="umschalter">${ZEITEN.map(t => `<button type="button" data-on="zeit" data-id="${t.id}" class="${A.zeit === t.id ? 'on' : ''}">${t.name}</button>`).join('')}</div>
        <div class="umschalter">${[['w', 'Weiss'], ['z', 'Zufall'], ['b', 'Schwarz']].map(([k, t]) => `<button type="button" data-on="farbe" data-id="${k}" class="${A.farbe === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        ${A.blind ? '<p class="mute small fr-blind">Leeres Brett, nur die Feldnamen. Ein Blick auf die Stellung kostet 30 Sekunden.</p>' : ''}`}
        <div class="fr-knoepfe"><button type="button" class="bigbtn" data-on="${A.duell ? 'duell-fordern' : 'fordern'}" data-id="${esc(id)}"${A.sendet ? ' disabled' : ''}>Herausforderung senden</button><button type="button" class="bigbtn danger fr-weg" data-on="freund-entfernen" data-id="${esc(id)}" aria-label="${esc(s.anzeigename)} entfernen">×</button></div></div>`;
    }
    return z + '</div>';
  }).join('')}</section>` : '<div class="card mute small">Noch keine Freunde. Frag sie nach ihrem Benutzernamen und füge sie unten hinzu.</div>';
  if (vonMir.length) h += `<section class="fr-liste" style="margin-top:8px">${vonMir.map(f => zeile(person(f.an).anzeigename, `@${person(f.an).benutzername} · Anfrage gesendet`, knopf('freund-weg', f.an, 'Zurückziehen', 'ghost'))).join('')}</section>`;
  h += `<form class="on-suche" data-on-form novalidate><input data-on-f="suche" type="text" value="${esc(A.suche)}" placeholder="Name deines Freundes" aria-label="Benutzername eines Freundes" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="20"><button type="submit" class="go"${A.sendet ? ' disabled' : ''}>Hinzufügen</button></form>`;
  if (A.meldung) h += `<div class="err-msg">${esc(A.meldung)}</div>`;
  return h + pushKarte();
}

// ------------------------------------------------------------ Ansicht: Online-Partie
export function viewOnlinePartie() {
  const kopf = '<div class="sp-kopf"><a class="chip" href="#freunde">‹ Freunde</a><h1>Partie</h1></div>';
  if (!ich()) return kopf + '<a class="bigbtn" href="#konto">Anmelden</a>';
  const p = A.partie && A.partie.id === partieId() ? A.partie : null;
  if (!p) { setTimeout(ladePartie, 0); return kopf + `<div class="card mute">${A.hinweis ? esc(A.hinweis) : 'Lade die Partie …'}</div>`; }
  const mein = ich().id, s = G.stand(p, mein), gegner = gegnerVon(p).anzeigename;
  const blind = !!p.blind && p.status === 'laeuft', sieht = blind && A.sicht > Date.now(), leer = blind && !sieht;   // leer: nur das Gitter mit den Feldnamen
  const figuren = leer ? {} : mitPremoves(fenKarte(s.brett.fen()), blind ? [] : A.vor), markiert = {};
  const dazu = (sq, k) => { markiert[sq] = markiert[sq] ? markiert[sq] + ' ' + k : k; };
  const zug = s.brett.history({ verbose: true }).pop();
  if (zug && !leer) { dazu(zug.from, 'letzt'); dazu(zug.to, 'letzt'); }
  const schach = !A.vor.length && !leer ? schachFeld(s.brett.fen()) : null;
  if (schach) dazu(schach, 'schach');
  if (!blind) A.vor.forEach(v => { dazu(v.von, 'vor'); dazu(v.nach, 'vor'); });
  if (A.feld && p.status === 'laeuft' && !blind) ziele(s, figuren, A.feld).forEach(x => dazu(x, 'ziel'));
  if (zieht() && !blind) dazu(zieht(), 'zieht');
  if (blind && A.bvon) dazu(A.bvon, 'sel');
  const unten = A.umdrehen ? 'b' : 'w', oben = unten === 'w' ? 'b' : 'w';
  const leiste = f => `<div class="sp-spieler${p.status === 'laeuft' && s.dran === f ? ' dran' : ''}"><span class="sp-bild">${figurSvg('k', f)}</span><span class="m"><b>${esc(f === s.farbe ? (A.ich ? A.ich.anzeigename : 'Du') : gegner)}</b><small>${f === 'w' ? 'Weiss' : 'Schwarz'}</small></span>${s.uhr ? `<span class="sp-uhr" data-on-uhr="${f}">${uhrText(s.uhr[f])}</span>` : ''}</div>`;
  // Blind: grosse Ansage wie beim Computer; bei «Liste» und «Tasten» steht die Eingabe dort, wo sonst das Brett ist
  const bt = blind ? blindTeile({ id: p.id, s, namen: { w: s.farbe === 'w' ? 'Du' : gegner, b: s.farbe === 'b' ? 'Du' : gegner }, dran: s.binDran && !A.zieht }) : null;
  const zeigeBrett = !blind || sieht || blindEingabe() === 'brett';
  let h = leiste(oben) + (bt ? bt.ansage : '');
  h += !zeigeBrett ? bt.feld : brett({ figuren, wahl: blind ? null : A.feld, umdrehen: A.umdrehen, klick: p.status === 'laeuft', markiert, attr: 'on', koord: !sieht, mitte: leer, zug: p.status === 'laeuft' && !blind });
  h += leiste(unten);
  const san = s.brett.history();
  h += `<div class="sp-seite"><div class="sp-zuege">${san.length ? san.map((z, i) => `${i % 2 ? '' : `<span class="mute">${i / 2 + 1}.</span>`}<span>${esc(sanDe(z))}</span>`).join('') : '<span class="mute">Weiss beginnt.</span>'}</div>`;
  if (A.hinweis) h += `<div class="err-msg">${esc(A.hinweis)}</div>`;
  if (s.ungueltig) h += '<div class="err-msg">In dieser Partie steht ein regelwidriger Zug. Sie kann nicht weitergespielt werden.</div>';
  if (p.status === 'angefragt') {
    h += p.von === mein ? `<div class="card">Warte, bis ${esc(gegner)} annimmt …</div>${knopf('zurueck', p.id, 'Zurückziehen', 'ghost')}`
      : `<div class="card">${esc(gegner)} fordert dich heraus.</div><div class="sp-knoepfe"><button type="button" class="bigbtn" data-on="annehmen" data-id="${esc(p.id)}">Annehmen</button><button type="button" class="bigbtn ghost" data-on="ablehnen" data-id="${esc(p.id)}">Ablehnen</button></div>`;
  } else if (p.status === 'laeuft') {
    const angebot = p.remis_angebot;
    h += `<p class="on-status">${s.binDran ? 'Du bist am Zug' : `${esc(gegner)} ist am Zug`}${angebot && angebot !== mein ? ` · ${esc(gegner)} bietet Remis an` : ''}</p>
      ${blind ? `${bt.wahl}<button type="button" class="bigbtn bl-blick" data-on="blick" data-id="${esc(p.id)}"${A.sendet || sieht ? ' disabled' : ''}>${sieht ? 'Stellung sichtbar …' : 'Stellung ansehen · −30 s'}</button>` : ''}
      <div class="sp-knoepfe"><button type="button" class="bigbtn ghost" data-on="drehen">Brett drehen</button>
      <button type="button" class="bigbtn ghost" data-on="remis" data-id="${esc(p.id)}"${angebot === mein ? ' disabled' : ''}>${angebot === mein ? 'Remis angeboten' : angebot ? 'Remis annehmen' : 'Remis anbieten'}</button>
      <button type="button" class="bigbtn danger" data-on="aufgeben" data-id="${esc(p.id)}">${p.zuege.length < 2 ? 'Abbrechen' : 'Aufgeben'}</button></div>`;
  } else {
    const titel = p.status === 'abgelehnt' ? 'Abgelehnt' : p.status === 'zurueckgezogen' ? 'Zurückgezogen' : G.ergebnisText(p, mein);
    h += `<div class="card sp-ende"><b>${esc(titel)}</b><span class="mute">${esc(p.grund || '')}</span></div>
      ${hatPartie('on:' + p.id) ? `<button type="button" class="bigbtn" data-on="analyse" data-id="${esc(p.id)}">Analyse ansehen</button>` : ''}
      <div class="sp-knoepfe"><button type="button" class="bigbtn ghost" data-on="revanche" data-id="${esc(p.id)}">Revanche</button><a class="bigbtn ghost" href="#freunde">Zu den Freunden</a></div>`;
  }
  return h + '</div>';
}
/** Blind ziehen: Start- und Zielfeld antippen. Die Figur sieht man nicht, der Zug muss aber regelgerecht sein. */
function blindTippe(sq) {
  const p = A.partie;
  if (!p || A.zieht || A.sendet) return;
  const s = G.stand(p, ich().id);
  A.hinweis = '';
  if (!s.binDran || s.ungueltig) { A.bvon = null; neuZeichnen(); return; }
  if (!A.bvon || A.bvon === sq) { A.bvon = A.bvon === sq ? null : sq; neuZeichnen(); return; }
  const von = A.bvon, m = s.brett.moves({ square: von, verbose: true }).find(x => x.to === sq);
  A.bvon = null;
  if (!m) { A.hinweis = `${von}–${sq} ist kein erlaubter Zug.`; neuZeichnen(); return; }
  sendeZug(von, sq, m.promotion ? 'q' : undefined, true);
}
/** 30 Sekunden von der eigenen Uhr, dafür ein paar Sekunden die Stellung. Die Strafe bucht der Server (gleiche Uhr für beide). */
async function blick(id) {
  await mitServer(async () => {
    uebernimm(await api.rpc('blick', { partie: id }));
    A.sicht = Date.now() + SICHT_MS; A.bvon = null;
    setTimeout(neuZeichnen, SICHT_MS + 50);
  });
}
function ziele(s, figuren, von) {
  return s.binDran && !A.zieht ? s.brett.moves({ square: von, verbose: true }).map(m => m.to) : vorZiele(figuren, von);
}

// ------------------------------------------------------------ Aktionen
async function mitServer(tun) {
  if (A.sendet) return;
  A.sendet = true; A.meldung = ''; neuZeichnen();
  try { await tun(); } catch (e) { A.meldung = e.message; A.hinweis = route()[0] === 'online' ? e.message : A.hinweis; }
  A.sendet = false; neuZeichnen();
}

async function nachAnmeldung() {
  const alt = abgleichNutzer(localStorage);
  if (alt && alt !== ich().id) {
    if (!confirm('Auf diesem Gerät liegen die Daten eines anderen Kontos. Durch die Daten dieses Kontos ersetzen?')) { await api.abmelden(); return; }
    leereGeraet(localStorage);
  }
  localStorage.setItem('sc.kontoFrage', '1');
  await gleicheAb(api, localStorage);
  location.hash = '#heute';
  location.reload();   // alle Seiten starten mit dem Stand des Kontos
}

function absenden() {
  const seite = route()[0];
  if (seite === 'freunde') {
    const name = A.suche.trim();
    if (!name) return;
    mitServer(async () => {
      const [s] = await api.rpc('suche_spieler', { name });
      if (!s) throw new Error(`Niemand heisst «${name}». Achte auf die genaue Schreibweise.`);
      if (s.id === ich().id) throw new Error('Das bist du selbst.');
      const da = A.freundschaften.find(f => f.von === s.id || f.an === s.id);
      if (da && !da.angenommen && da.von === s.id) { await api.anfrage(`/rest/v1/freundschaften?von=eq.${s.id}&an=eq.${ich().id}`, { method: 'PATCH', body: { angenommen: true } }); melde('freund', { an: s.id }); }
      else if (da) throw new Error(da.angenommen ? `${s.anzeigename} ist schon dein Freund.` : 'Deine Anfrage ist schon unterwegs.');
      else { await api.anfrage('/rest/v1/freundschaften', { method: 'POST', body: { von: ich().id, an: s.id } }); melde('anfrage', { an: s.id }); }
      A.suche = ''; letzte.liste = 0; laedt = false; await ladeListe();
    });
    return;
  }
  mitServer(async () => {
    A.wechselt = true;
    try {
      if (A.modus === 'neu') {
        const fehlt = haken.pruefe();
        if (fehlt) throw new Error(fehlt);
        await api.registrieren({ ...A.form, anzeigename: haken.name() });
        haken.speichere();
      } else await api.anmelden(A.form.email, A.form.passwort);
      A.form.passwort = '';
      await nachAnmeldung();
    } finally { A.wechselt = false; }
  });
}

const frisch = async () => { letzte.liste = 0; await ladeListe(); };

function klick(a, id) {
  const mein = ich() && ich().id;
  if (a === 'modus') { A.modus = id; A.meldung = ''; }
  else if (a === 'schliessen') { A.weg.add(id); einladung(); return; }
  else if (a === 'auf') A.offen = A.offen === id ? null : id;
  else if (a === 'zeit') A.zeit = id;
  else if (a === 'farbe') A.farbe = id;
  else if (a === 'art') { A.blind = id === 'blind'; A.duell = id === 'duell'; }
  else if (a === 'duell-fordern') { mitServer(async () => { await fordereDuell(id); A.offen = null; }); return; }
  else if (a === 'duell-ja' || a === 'duell-nein') { mitServer(() => antworteDuell(id, a === 'duell-ja')); return; }
  else if (a === 'duell-zurueck') { mitServer(() => zurueckDuell(id)); return; }
  else if (a === 'blick') { blick(id); return; }
  else if (a === 'drehen') A.umdrehen = !A.umdrehen;
  else if (a === 'analyse') { zeigeAnalyse('on:' + id); return; }
  else if (a === 'push-an') { A.sendet = true; A.meldung = ''; pushEinschalten(api).catch(e => { A.meldung = e.message; }).finally(() => { A.sendet = false; neuZeichnen(); }); return; }   // direkt aus dem Tipp, ohne Zwischenschritt
  else if (a === 'push-aus') { mitServer(() => pushAusschalten(api)); return; }
  else if (a === 'name') {
    const name = A.form.benutzername.trim();
    mitServer(async () => { await api.anfrage('/rest/v1/spieler', { method: 'POST', body: { id: mein, benutzername: name, anzeigename: name } }); await frisch(); });
    return;
  } else if (a === 'fordern') {
    mitServer(async () => { if (A.blind && A.zeit === '0') throw new Error('Blind braucht eine Bedenkzeit.');
      const p = await api.rpc('fordere_heraus', { gegner: id, bedenkzeit: A.zeit, farbe: A.farbe, ...(A.blind ? { blind: true } : {}) })
        .catch(e => { throw new Error(A.blind && /function|schema cache|PGRST202|blind/i.test(e.message) ? 'Blind ist auf dem Server noch nicht eingerichtet (Migration 20261203_blind.sql fehlt). Normal geht schon.' : e.message); }); melde('herausforderung', { partie: p.id }); A.offen = null; await frisch(); location.hash = '#online:' + p.id; });
    return;
  } else if (a === 'annehmen') {
    mitServer(async () => { const p = await api.rpc('antworte', { partie: id, annehmen: true }); melde('angenommen', { partie: p.id }); await frisch(); if (partieId() === p.id) uebernimm(p); else location.hash = '#online:' + p.id; });
    return;
  } else if (a === 'ablehnen') { mitServer(async () => { await api.rpc('antworte', { partie: id, annehmen: false }); await frisch(); if (partieId()) location.hash = '#freunde'; }); return; }
  else if (a === 'zurueck') { mitServer(async () => { await api.rpc('zurueckziehen', { partie: id }); await frisch(); if (partieId()) location.hash = '#freunde'; }); return; }
  else if (a === 'freund-ja') { mitServer(async () => { await api.anfrage(`/rest/v1/freundschaften?von=eq.${id}&an=eq.${mein}`, { method: 'PATCH', body: { angenommen: true } }); melde('freund', { an: id }); await frisch(); }); return; }
  else if (a === 'freund-weg' || a === 'freund-entfernen') {
    if (a === 'freund-entfernen' && !confirm(`${person(id).anzeigename} aus deinen Freunden entfernen?`)) return;
    mitServer(async () => { await api.anfrage(`/rest/v1/freundschaften?or=(and(von.eq.${mein},an.eq.${id}),and(von.eq.${id},an.eq.${mein}))`, { method: 'DELETE' }); A.offen = null; await frisch(); });
    return;
  } else if (a === 'aufgeben') {
    const p = A.partie;
    if (!confirm(p && p.zuege.length < 2 ? 'Partie abbrechen?' : 'Wirklich aufgeben?')) return;
    mitServer(async () => { uebernimm(await api.rpc('aufgeben', { partie: id })); });
    return;
  } else if (a === 'remis') { mitServer(async () => { uebernimm(await api.rpc('remis', { partie: id })); }); return; }
  else if (a === 'revanche') {
    const p = A.partie;
    mitServer(async () => { const neu = await api.rpc('fordere_heraus', { gegner: p.weiss === mein ? p.schwarz : p.weiss, bedenkzeit: p.zeit, farbe: p.weiss === mein ? 'b' : 'w', ...(p.blind ? { blind: true } : {}) }); melde('herausforderung', { partie: neu.id }); location.hash = '#online:' + neu.id; });
    return;
  } else return;
  neuZeichnen();
}

if (typeof document !== 'undefined') {
  steuern(() => {
    const p = A.partie;
    if (route()[0] !== 'online' || !p || p.id !== partieId() || p.status !== 'laeuft' || p.blind || !ich()) return null;
    const s = G.stand(p, ich().id), figuren = mitPremoves(fenKarte(s.brett.fen()), A.vor);
    if (s.ungueltig) return null;
    const dran = s.binDran && !A.zieht;
    return {
      figuren, dran, farbe: s.farbe, wahl: A.feld, neu: neuZeichnen,
      waehle: sq => { A.feld = sq; },
      ziele: von => ziele(s, figuren, von),
      ziehen: (von, nach, umw, gezogen) => { if (dran) sendeZug(von, nach, umw, gezogen); else { A.vor = [{ von, nach, umw }]; A.feld = null; neuZeichnen(); } },
      vorLoeschen: () => { A.vor = []; },
    };
  });
  document.addEventListener('click', e => {
    const f = e.target.closest && e.target.closest('[data-on="feld"]');
    if (f) { if (A.partie && A.partie.blind && A.partie.status === 'laeuft') blindTippe(f.dataset.sq); else if (e.detail === 0) tippeFeld(f.dataset.sq); return; }   // Maus und Finger laufen über brett-zug.js
    const t = e.target.closest && e.target.closest('[data-on]');
    if (t) klick(t.dataset.on, t.dataset.id || t.dataset.v);
  });
  document.addEventListener('submit', e => { if (e.target.matches && e.target.matches('[data-on-form]')) { e.preventDefault(); absenden(); } });
  document.addEventListener('input', e => {
    const k = e.target && e.target.dataset && e.target.dataset.onF;
    if (!k) return;
    if (k === 'suche') A.suche = e.target.value; else A.form[k] = e.target.value;
  });
  document.addEventListener('visibilitychange', () => {
    if (!ich()) return;
    if (document.visibilityState === 'visible') { letzte.liste = 0; letzte.partie = 0; abgleichen(); }
    else abgleichen();
  });
  window.addEventListener('hashchange', () => {
    A.meldung = ''; A.hinweis = '';
    if (route()[0] === 'duell') nachOben();
    if (route()[0] === 'online') { A.vor = []; A.feld = null; A.bvon = null; A.sicht = 0; blindZuruecksetzen(); letzte.partie = 0; nachOben(); }
    einladung();
  });
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && typeof e.data.ziel === 'string' && e.data.ziel.startsWith('#')) { location.hash = e.data.ziel; letzte.liste = 0; letzte.partie = 0; } });
}
