// Heute-Seite: zuerst die Aufgaben des Tages (abhaken, direkt hinspringen), darunter Rating, Kennzahlen und Trainingsstand.
// Rechnung in js/heute-plan.js. Unten: der Langzeit-Verlauf in 5-Tage-Runden, der im Profil steht.
import { kursUebersicht } from './blind-kurs.js';
import { figurSvg } from './blind-brett.js';
import { eroeffStand } from './blind-eroeffnung.js';
import { lernenUebersicht, lernenName } from './lernen.js';
import { BLOCK, isoVon, serie, reihen, blockTage, runden, rundeSumme, normiert } from './heute-core.js';
import { ZEITFORMATE, TAGE_STATISTIK, zeitformat, tagesAufgaben, istFertig, pauseFaellig, wocheVon, mittelRating, ratingPunkte, ratingFenster, messwerte, kennzahl, bilanz } from './heute-plan.js';
import { nextGoal } from './plan.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEITER_LEVELS = 29;

// ------------------------------------------------------------ Daten
/** Leiter (29 Levels): aus dem Speicher des Cockpit-Moduls, ohne das Modul zu laden. */
function leiterStand() {
  try {
    const d = JSON.parse(localStorage.getItem('jait.uebungen.v1')) || {};
    const l = d.l || {};
    const ids = Object.keys(l);
    return {
      geschafft: ids.filter(i => l[i].geschafft).length,
      tage: Object.keys(d.fertigeTage || {}),
      proTag: ids.reduce((o, i) => { Object.keys(l[i].tage || {}).forEach(t => { o[t] = (o[t] || 0) + (l[i].tage[t] || 0); }); return o; }, {}),
    };
  } catch (e) { return { geschafft: 0, tage: [], proTag: {} }; }
}

/** Welche Übungen heute drankommen: einmal pro Tag gewählt, damit die Liste beim Abhaken nicht wechselt. */
function auswahl(store, heute, l) {
  let a = store.get('tag.auswahl', null);
  if (!a || a.datum !== heute) a = { datum: heute };
  ['puz', 'oeff', 'end'].forEach(k => { if (!a[k] && l.vorschlag[k]) a[k] = l.vorschlag[k].id; });
  store.set('tag.auswahl', a);
  const o = {};
  ['puz', 'oeff', 'end'].forEach(k => { if (a[k]) o[k] = { id: a[k], name: lernenName(k, a[k]) || a[k] }; });
  return o;
}

/** Aufgaben des Tages mit ihrem Stand; merkt sich «x von y erledigt» für die Wochenanzeige.
 *  ctx: {profile, p (Plan), games (passende Partien), store} */
export function tagesStand(ctx) {
  const { profile, p, games, store } = ctx;
  const heute = isoVon(new Date());
  const k = kursUebersicht(), l = lernenUebersicht();
  const gesehen = store.get('tag.fehler', {});
  const partien = store.get('tag.partien', {});
  const z = zeitformat(profile);
  const pause = pauseFaellig(games, heute);
  const fehlerZahl = games.slice(0, 6).reduce((n, g) => n + g.errors.filter(e => e.class !== 'Inaccuracy').length, 0);
  const aufgaben = tagesAufgaben({
    minuten: profile.minutes, z, pause, fehlerZahl, picks: auswahl(store, heute, l),
    fokus: p.focus.main, lichessSpiel: !profile.chesscom.length,
    stand: {
      partien: partien.datum === heute && partien.z === z ? partien.n : 0,
      fehler: gesehen.datum === heute ? gesehen.ids.length : 0,
      puz: l.heute.puz, oeff: l.heute.oeff, end: l.heute.end, blind: k ? k.heute : 0,
    },
  }).map(a => {
    const manuell = store.done(`${heute}:${a.key}`);
    return { ...a, id: `${heute}:${a.key}`, manuell, fertig: istFertig(a, manuell) };
  });
  const log = store.get('tag.log', {});
  log[heute] = { n: aufgaben.filter(a => a.fertig).length, von: aufgaben.length };
  store.set('tag.log', log);

  // Flamme: an welchen Tagen wurde etwas gemacht? Der Stand geht (mit Konto) an den Server, für die Erinnerung am Abend.
  const tage = [...(k ? k.tage : []), ...l.tage, ...leiterStand().tage, ...(ctx.allGames || games).map(g => String(g.date || '').slice(0, 10)),
    ...Object.keys(log).filter(t => log[t].n > 0), ...store.get('modi.tage', [])].filter(Boolean);
  const flamme = { tag: tage.filter(t => t <= heute).sort().pop() || '', serie: serie(tage) };
  if (JSON.stringify(store.get('flamme.stand', null)) !== JSON.stringify(flamme)) store.set('flamme.stand', flamme);
  return { heute, aufgaben, pause, log, k, l, flamme };
}

// ------------------------------------------------------------ 5-Tage-Runden (für den Verlauf im Profil)
const FARBE = { acc: 'var(--k-acc)', lern: 'var(--k-lern)', fehl: 'var(--k-fehl)' };
let neuZeichnen = () => {};
let ablage = null;
const lies = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const schreibe = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bleibt in dieser Sitzung */ } };
/** Start der laufenden 5-Tage-Runde. Fertige Runden gehen ins Langzeit-Protokoll (Profil); nur wenn alle Daten da sind (bereit). */
function rundeStart(heute, games, lernProTag, bereit) {
  let b = lies('sc.hz.block', null);
  if (!b || !b.start) { b = { start: heute }; schreibe('sc.hz.block', b); }
  if (!bereit) return b.start;
  const r = runden(b.start, heute);
  if (r.fertig.length) {
    const log = lies('sc.hz.log', []);
    r.fertig.forEach(st => { const t = blockTage(st); log.push({ von: st, bis: t[t.length - 1], ...rundeSumme(t, games, lernProTag) }); });
    schreibe('sc.hz.log', log.slice(-120));
    schreibe('sc.hz.block', { start: r.aktuell });
    return r.aktuell;
  }
  return b.start;
}
export function startHeute(rerender, store) { neuZeichnen = rerender; ablage = store; }

// ------------------------------------------------------------ Bausteine
const HAKEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5 8.5 14 15 6.5"/></svg>';
const FLAMME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2.5c.4 3-1.4 4.6-3 6.6-1.3 1.6-2.2 3.2-2.2 5.2a5.2 5.2 0 0 0 10.4 0c0-1.7-.7-3-1.6-4.2-.2 1.1-.8 1.9-1.6 2.2.5-3.6-.6-7.4-2-9.8z"/></svg>';
/** Verlaufslinie; leer, solange es weniger als zwei Werte gibt. */
function linie(werte, hoehe, klasse) {
  if (werte.length < 2) return `<span class="h-linie ${klasse}" aria-hidden="true"></span>`;
  const lo = Math.min(...werte), hi = Math.max(...werte), W = 100;
  const pts = werte.map((v, i) => `${(W * i / (werte.length - 1)).toFixed(1)} ${(hi === lo ? hoehe / 2 : 3 + (hoehe - 6) * (1 - (v - lo) / (hi - lo))).toFixed(1)}`);
  return `<svg class="h-linie ${klasse}" viewBox="0 0 ${W} ${hoehe}" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join('L')}"/></svg>`;
}
const balken = anteil => `<span class="h-balken"><i style="width:${Math.max(0, Math.min(100, anteil * 100)).toFixed(1)}%"></i></span>`;
const titel = (text, rechts = '') => `<div class="h-titel"><h2>${esc(text)}</h2><span>${esc(rechts)}</span></div>`;
const aenderung = (delta, besser, zusatz = '') => `<span class="h-delta${besser ? ' gut' : ''}">${delta ? `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}${esc(zusatz)}` : '&nbsp;'}</span>`;

function aufgabeHtml(a, naechste) {
  const extern = a.url.startsWith('http');
  const data = a.ln ? `data-ln="nav" data-ziel="${esc(a.ln)}"` : a.bl ? `data-bl="${esc(a.bl)}"` : '';
  const fest = a.fertig && !a.manuell;   // von der App erkannt: nicht von Hand zurücknehmen
  const zaehler = !a.fertig && a.auto && a.soll > 1 ? `<span class="h-zaehl">${Math.min(a.ist, a.soll)}/${a.soll}</span>` : '';
  return `<div class="h-aufgabe${a.fertig ? ' fertig' : ''}${naechste ? ' naechste' : ''}">
    <button type="button" class="h-haken" data-haken="${esc(a.id)}" aria-pressed="${a.fertig}" aria-label="${esc(a.titel)} erledigt"${fest ? ' disabled' : ''}><i>${a.fertig ? HAKEN : ''}</i></button>
    <a class="h-ziel" href="${esc(a.url)}" ${extern ? 'target="_blank" rel="noopener"' : data}><span class="t"><b>${esc(a.titel)}</b><small>${esc(a.info)} · ${a.min} Min.</small></span>${zaehler}<span class="h-pfeil" aria-hidden="true">${extern ? '↗' : '›'}</span></a></div>`;
}

/** Accounts, aus denen der Durchschnitt gebildet wird: Chess.com, sonst Lichess (die Skalen sind verschieden). */
function wertungsBasis(ratings) {
  const mit = ratings.filter(r => r.value != null);
  const cc = mit.filter(r => r.source === 'chess.com');
  return cc.length ? cc : mit;
}
const ratingTitel = basis => (basis.length > 1 ? `Rating · Ø ${basis.length} Accounts` : 'Rating');
/** Eine Kachel: Wert, Änderung, Verlaufslinie und worauf er beruht. Mit href ist sie anklickbar. */
function kachel(name, text, { delta = null, besser = null, verlauf = [], unter = '', href = '' } = {}) {
  const tag = href ? 'a' : 'div';
  return `<${tag} class="h-kachel"${href ? ` href="${href}"` : ''}><small>${esc(name)}</small><b>${esc(text)}</b>${verlauf.length ? aenderung(delta, besser) + linie(verlauf, 28, '') : ''}<em>${esc(unter)}</em></${tag}>`;
}
const partienText = n => `${n} ${n === 1 ? 'Partie' : 'Partien'}`;

// ------------------------------------------------------------ Seite
/** ctx: {profile, p (Plan), games (passende Partien), allGames, ratings, store} */
export function viewHeute(ctx) {
  const { profile, games, allGames, ratings, store, formate } = ctx;
  const { heute, aufgaben, pause, log, k, l, flamme } = tagesStand(ctx);
  const le = leiterStand(), now = new Date();

  // 5-Tage-Runden für das Profil weiterführen
  const lernProTag = {};
  const plus = (t, n) => { lernProTag[t] = (lernProTag[t] || 0) + n; };
  Object.entries(l.proTag || {}).forEach(([t, v]) => plus(t, (v.puz || 0) + 5 * (v.oeff || 0) + 5 * (v.end || 0)));   // Puzzle 1, Eröffnung und Endspiel je 5 Punkte
  Object.entries(k ? k.proTag : {}).forEach(([t, n]) => plus(t, n * 0.4));                                          // Kurs-Karte 0,4
  Object.entries(le.proTag || {}).forEach(([t, sek]) => plus(t, sek / 60));                                         // Leiter: 1 Punkt je Minute
  rundeStart(heute, games, lernProTag, !!k);

  // Kopf
  const s = flamme.serie;
  const datum = now.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = `<header class="h-kopf"><div><b>${esc(datum)}</b></div>
    <span class="h-serie${s ? '' : ' aus'}" title="Tage in Folge">${FLAMME}${s}</span></header>`;
  if (s && flamme.tag !== heute) h += `<div class="h-flamme">${FLAMME}<span><b>Deine Flamme: ${s} ${s === 1 ? 'Tag' : 'Tage'}</b><small>Mach heute noch etwas, sonst geht sie aus.</small></span></div>`;

  // Woche und Aufgaben
  const offen = aufgaben.filter(a => !a.fertig);
  const woche = wocheVon(heute).map((t, i) => {
    const e = log[t], anteil = e && e.von ? e.n / e.von : 0;
    return `<span class="h-tag${t === heute ? ' heute' : ''}${anteil >= 1 ? ' voll' : ''}"><small>${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][i]}</small><i style="--p:${Math.round(anteil * 100)}%">${anteil >= 1 ? HAKEN : ''}</i></span>`;
  }).join('');
  h += '<div class="spalten"><div>';   // auf dem Laptop nebeneinander: links die Aufgaben, rechts die Zahlen
  const sp = ctx.spiel || {};
  h += `<a class="h-spielen" href="#spielen">${figurSvg('n', 'b')}<span><b>${sp.laufend ? 'Partie fortsetzen' : 'Partie spielen'}</b><small>${sp.laufend ? `gegen ${esc(sp.laufend)}` : `App-Wertung ${sp.wertung ?? '–'}`}</small></span><i aria-hidden="true">›</i></a>`;
  h += `<section class="h-karte h-liste"><div class="h-woche" aria-label="Erledigte Aufgaben dieser Woche">${woche}</div>
    <div class="h-stand"><b>${aufgaben.length - offen.length} von ${aufgaben.length}</b><span>${offen.length ? `noch ${offen.reduce((n, a) => n + a.min, 0)} Min.` : 'Alles erledigt'}</span></div>
    ${balken(aufgaben.length ? (aufgaben.length - offen.length) / aufgaben.length : 0)}
    ${pause ? '<p class="h-pause">2 Niederlagen in Folge: heute keine Partien mehr.</p>' : ''}
    ${[...offen, ...aufgaben.filter(a => a.fertig)].map((a, i) => aufgabeHtml(a, i === 0 && !a.fertig)).join('')}</section>`;

  // Rating und Partien: nur die letzten Tage, siehe TAGE_STATISTIK (alles zusammen steht im Profil)
  const z = zeitformat(profile), jetzt = Math.floor(Date.now() / 1000), ab = jetzt - TAGE_STATISTIK * 86400;
  // Die Karte lässt sich zwischen den Zeitformaten und zwischen 1 und 7 Tagen umschalten
  const wahl = store.get('heute.wahl', {}), rz = ZEITFORMATE[wahl.z] ? wahl.z : z, tage = wahl.tage === 1 ? 1 : TAGE_STATISTIK;
  const eintraege = (formate && formate[rz]) || (rz === z ? ratings : []);
  const basis = wertungsBasis(eintraege);
  const schnitt = mittelRating(basis), punkte = ratingPunkte(basis), verlauf = ratingFenster(punkte, jetzt - tage * 86400);
  const delta = verlauf.length > 1 && schnitt != null ? schnitt - verlauf[0] : null;
  const eigenes = rz === z && profile.goal;   // das Ziel aus dem Profil gehört zum Zeitformat des Trainings
  const ziel = eigenes ? profile.goal : nextGoal(schnitt);
  const start = eigenes ? Math.min(punkte.length ? Math.min(...punkte.map(x => x.v)) : ziel - 200, ziel - 100) : ziel - 100;
  const ruhig = schnitt != null && punkte.length && !verlauf.length;
  const knopf = (art, wert, name, an) => `<button type="button" data-${art}="${wert}" class="${an ? 'on' : ''}" aria-pressed="${an}">${name}</button>`;
  h += '</div><div>';
  h += titel(ratingTitel(basis));
  h += `<section class="h-karte"><div class="umschalter h-um">${[['rapid', 'Schnell'], ['blitz', 'Blitz'], ['bullet', 'Bullet']].map(([k, n]) => knopf('hz', k, n, rz === k)).join('')}</div>
    <div class="h-rating"><div><b>${schnitt ?? '–'}</b>${ruhig ? '<span class="h-delta">keine Partie</span>' : aenderung(delta, delta > 0)}</div>${linie(verlauf, 44, 'gross')}</div>
    ${schnitt != null ? `${balken((schnitt - start) / (ziel - start))}<div class="h-skala"><span>${schnitt < ziel ? `noch ${ziel - schnitt}` : 'erreicht'}</span><span>Ziel ${ziel}</span></div>` : `<p class="h-leer">${formate || rz === z ? `Noch keine Wertung in ${esc(ZEITFORMATE[rz])}.` : 'Noch nicht geladen.'}</p>`}
    ${eintraege.length > 1 ? `<div class="h-konten">${eintraege.map(r => `<span><small>${esc(r.label)}${r.source === 'lichess' ? ' · Lichess' : ''}</small><b>${r.value ?? '–'}</b></span>`).join('')}</div>` : ''}
    <div class="umschalter h-um h-zeit">${knopf('ht', 1, '1 Tag', tage === 1)}${knopf('ht', TAGE_STATISTIK, '7 Tage', tage !== 1)}</div></section>`;

  // Kennzahlen
  h += titel('Deine Partien', `letzte ${TAGE_STATISTIK} Tage`);
  h += `<div class="h-kacheln">${['acc', 'sieg', 'fehl'].map(art => {
    const m = kennzahl(art, messwerte[art](art === 'sieg' ? ratings : games), jetzt, TAGE_STATISTIK);
    return kachel(m.name, m.text, { delta: m.delta, besser: m.besser, verlauf: m.linie, href: art === 'fehl' ? '#fehler' : '#partien',
      unter: art === 'sieg' ? partienText(m.n) : `${m.n} analysiert` });
  }).join('')}</div>`;

  // Training
  const zeile = (name, wert, von, href, data = '') => `<a class="h-reihe" href="${href}" ${data}><span><b>${esc(name)}</b><small>${wert} / ${von}</small></span>${balken(wert / von)}</a>`;
  h += titel('Training');
  h += `<section class="h-karte">${k ? zeile('Blind-Kurs', k.gem, k.gesamt, '#blind', 'data-bl="kurs-auf"') : ''}
    ${zeile('Blind-Leiter', le.geschafft, LEITER_LEVELS, '#blind', 'data-bl="menue"')}
    ${zeile('Eröffnungen blind', eroeffStand().n, eroeffStand().gesamt, '#blind', 'data-bl="eroeff-auf"')}
    ${zeile('Eröffnungen', l.oeffN, l.oeffGesamt, '#lernen', 'data-ln="nav" data-ziel="liste:weiss"')}
    ${zeile('Endspiel', l.endN, l.endGesamt, '#lernen', 'data-ln="nav" data-ziel="endspiel"')}
    ${zeile('Puzzles', l.puzN, (Math.floor(l.puzN / 50) + 1) * 50, '#lernen', 'data-ln="nav" data-ziel="puzzles"')}</section>`;
  h += '</div></div>';
  return h;
}

// ------------------------------------------------------------ Profil: Gesamt
/** Alles zusammen: ganzer geladener Rating-Verlauf, Bilanz aller Partien und Mittel aller analysierten. */
export function gesamtHtml({ profile, games, ratings }) {
  const basis = wertungsBasis(ratings);
  const schnitt = mittelRating(basis), punkte = ratingPunkte(basis), b = bilanz(ratings);
  const delta = punkte.length > 1 && schnitt != null ? schnitt - punkte[0].v : null;
  const seit = punkte.length ? new Date(punkte[0].ts * 1000).toLocaleDateString('de-CH', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
  const acc = kennzahl('acc', messwerte.acc(games)), fehl = kennzahl('fehl', messwerte.fehl(games));
  return `${titel('Gesamt', ZEITFORMATE[zeitformat(profile)])}
    <section class="h-karte"><small class="h-ueber">${esc(ratingTitel(basis))}</small><div class="h-rating"><div><b>${schnitt ?? '–'}</b>${aenderung(delta, delta > 0)}</div>${linie(punkte.map(x => x.v), 44, 'gross')}</div>
      <div class="h-skala"><span>${seit ? `seit ${esc(seit)}` : 'Noch keine Partien geladen'}</span><span>heute</span></div></section>
    <div class="h-kacheln h-zweite">${kachel('Partien', b.partien ? b.partien.toLocaleString('de-CH') : '–', { unter: 'insgesamt' })}
      ${kachel('Siege', b.siegQuote == null ? '–' : b.siegQuote + ' %', { unter: 'insgesamt' })}
      ${kachel('Bestwert', String(b.best ?? '–'), { unter: 'je erreicht' })}</div>
    <div class="h-kacheln h-zwei h-zweite">${kachel(acc.name, acc.text, { verlauf: acc.linie, unter: `${acc.n} analysierte Partien` })}
      ${kachel(fehl.name, fehl.text, { verlauf: fehl.linie, unter: 'je analysierte Partie' })}</div>`;
}

document.addEventListener('click', ev => {
  const um = ev.target.closest && ev.target.closest('[data-hz],[data-ht]');
  if (um && ablage) {
    const w = ablage.get('heute.wahl', {});
    ablage.set('heute.wahl', um.dataset.hz ? { ...w, z: um.dataset.hz } : { ...w, tage: Number(um.dataset.ht) });
    neuZeichnen();
    return;
  }
  const t = ev.target.closest && ev.target.closest('[data-haken]');
  if (!t || !ablage) return;
  ablage.setDone(t.dataset.haken, t.getAttribute('aria-pressed') !== 'true');
  neuZeichnen();
});

/** Weiche Linie durch alle vorhandenen Punkte einer Reihe; Pfad und letzter Punkt. */
function pfad(werte, x, y) {
  const pts = werte.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
  if (pts.length < 2) return null;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return { d, erster: pts[0], letzter: pts[pts.length - 1] };
}

/** Kurven mit eigener Skala je Reihe (oben = mehr). Ohne Daten: ruhiger Hinweis. */
function kurven(r, n = BLOCK) {
  const W = 375, H = 130, px = 14, py = 16;
  const x = i => px + (W - 2 * px) * i / Math.max(1, n - 1);
  let svg = '', hatLinie = false;
  const hoehe = (art, v) => H - py - (H - 2 * py) * normiert(art, v);   // gemeinsame Skala: gleiche Höhe heisst gleich viel Fortschritt
  const ZEIGEN = ['acc', 'lern', 'fehl'];
  ZEIGEN.forEach(k => {
    const werte = r[k];
    const vorhanden = werte.filter(a => a != null).length;
    if (!vorhanden) return;
    if (k === 'lern' && !werte.some(a => a > 0)) return;
    if (vorhanden === 1) {   // ein einzelner Punkt: nur der Punkt, die Linie folgt am nächsten Tag
      const i = werte.findIndex(a => a != null);
      hatLinie = true;
      svg += `<circle cx="${x(i).toFixed(1)}" cy="${hoehe(k, werte[i]).toFixed(1)}" r="4.2" style="fill:var(--bg);stroke:${FARBE[k]}" stroke-width="2.4"/>`;
      return;
    }
    const f = pfad(werte, x, v => hoehe(k, v));
    if (!f) return;
    hatLinie = true;
    if (k === 'acc') svg += `<path d="${f.d}L${f.letzter[0].toFixed(1)} ${H}L${f.erster[0].toFixed(1)} ${H}Z" fill="url(#hzf)"/>`;
    svg += `<path d="${f.d}" fill="none" style="stroke:${FARBE[k]}" stroke-width="${k === 'acc' ? 2.6 : 2.2}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f.letzter[0].toFixed(1)}" cy="${f.letzter[1].toFixed(1)}" r="4.2" style="fill:var(--bg);stroke:${FARBE[k]}" stroke-width="2.4"/>`;
  });
  if (!hatLinie) return `<div class="hz-leer">Sobald du heute etwas gespielt oder geübt hast, wächst hier deine Kurve. Alle 5 Tage beginnt eine neue Runde.</div>`;
  return `<svg class="hz-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kurven der laufenden Runde">
    <defs><linearGradient id="hzf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--k-acc)" stop-opacity=".22"/><stop offset="1" style="stop-color:var(--k-acc)" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${py}" y2="${py}" class="hz-raster"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="hz-raster"/><line x1="0" x2="${W}" y1="${H - py}" y2="${H - py}" class="hz-raster"/>${svg}</svg>`;
}

// ------------------------------------------------------------ Profil: Langzeit-Verlauf
/** Alle fertigen 5-Tage-Runden als Kurven und Liste. Steht im Profil unter dem Formular. */
export function langzeitHtml() {
  const log = lies('sc.hz.log', []);
  const fmt = iso => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  let h = `<h2>Verlauf</h2>`;
  if (!log.length) return h + `<div class="card mute small">Alle 5 Tage schliesst die App eine Runde ab und legt sie hier ab. So wächst dein Verlauf über Wochen und Monate.</div>`;
  const letzte = log.slice(-24);
  h += `<div class="card">${letzte.length > 1 ? kurven({ acc: letzte.map(r => r.acc), lern: letzte.map(r => r.lern), fehl: letzte.map(r => r.fehl) }, letzte.length) : ''}
    <p class="mute small" style="margin:10px 0 0">${letzte.length} ${letzte.length === 1 ? 'Runde' : 'Runden'} à 5 Tage · Genauigkeit, Lernpunkte und Fehler je Partie</p></div>`;
  h += `<div class="card" style="padding:6px 16px">${log.slice(-12).reverse().map(r => `<div class="row" style="padding:10px 0;border-top:1px solid var(--line)"><span><b>${fmt(r.von)}–${fmt(r.bis)}</b></span><span class="mute small">${r.acc != null ? Math.round(r.acc) + ' %' : '–'} · ${r.fehl != null ? r.fehl + ' Fehler' : '–'} · ${r.lern} Pkt.</span></div>`).join('')}</div>`;
  return h;
}
