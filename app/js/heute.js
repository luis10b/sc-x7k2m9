// Heute-Seite: ruhig und knapp. Oben der Verlauf (Genauigkeit der letzten Partien), darunter die Aufgaben des Tages aus dem ganzen System
// (Kurs, Eröffnung, Puzzles, Endspiel, dazu der Plan aus den Partien) und der Fortschritt in allen Bereichen. Reine Ansicht: die Daten
// kommen aus main.js (Partien, Plan) und den Übersichten von Kurs und Lernen.
import { kursUebersicht } from './blind-kurs.js';
import { lernenUebersicht } from './lernen.js';
import { figurSvg } from './blind-brett.js';
import { BLOCK, isoVon, serie, reihen, blockTage, runden, rundeSumme, normiert, kennzahlen, LINEALE, lage, zone } from './heute-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEITER_LEVELS = 29;

// ------------------------------------------------------------ Daten
/** Leiter (29 Levels): aus dem Speicher des Cockpit-Moduls, ohne das Modul zu laden. */
function leiterStand() {
  try {
    const d = JSON.parse(localStorage.getItem('jait.uebungen.v1')) || {};
    const l = d.l || {};
    const ids = Object.keys(l);
    const heute = isoVon(new Date());
    return {
      geschafft: ids.filter(i => l[i].geschafft).length,
      vorl: ids.filter(i => l[i].vorlaeufig && !l[i].geschafft).length,
      sekHeute: ids.reduce((n, i) => n + ((l[i].tage && l[i].tage[heute]) || 0), 0),
      tage: Object.keys(d.fertigeTage || {}),
      proTag: ids.reduce((o, i) => { Object.keys(l[i].tage || {}).forEach(t => { o[t] = (o[t] || 0) + (l[i].tage[t] || 0); }); return o; }, {}),
    };
  } catch (e) { return { geschafft: 0, vorl: 0, sekHeute: 0, tage: [], proTag: {} }; }
}

// ------------------------------------------------------------ Kurven
const FARBE = { acc: '#c9a45f', lern: '#6fbf73', fehl: '#e0615a' };
let serienAn = (() => { try { return JSON.parse(localStorage.getItem('sc.hz.serien')) || { acc: true, lern: true, fehl: true }; } catch (e) { return { acc: true, lern: true, fehl: true }; } })();
let neuZeichnen = () => {};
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
export function startHeute(rerender) { neuZeichnen = rerender; }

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
    if (!serienAn[k]) return;
    const werte = r[k];
    const vorhanden = werte.filter(a => a != null).length;
    if (!vorhanden) return;
    if (k === 'lern' && !werte.some(a => a > 0)) return;
    if (vorhanden === 1) {   // ein einzelner Punkt: nur der Punkt, die Linie folgt am nächsten Tag
      const i = werte.findIndex(a => a != null);
      hatLinie = true;
      svg += `<circle cx="${x(i).toFixed(1)}" cy="${hoehe(k, werte[i]).toFixed(1)}" r="4.2" fill="#000" stroke="${FARBE[k]}" stroke-width="2.4"/>`;
      return;
    }
    const f = pfad(werte, x, v => hoehe(k, v));
    if (!f) return;
    hatLinie = true;
    if (k === 'acc') svg += `<path d="${f.d}L${f.letzter[0].toFixed(1)} ${H}L${f.erster[0].toFixed(1)} ${H}Z" fill="url(#hzf)"/>`;
    svg += `<path d="${f.d}" fill="none" stroke="${FARBE[k]}" stroke-width="${k === 'acc' ? 2.6 : 2.2}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f.letzter[0].toFixed(1)}" cy="${f.letzter[1].toFixed(1)}" r="4.2" fill="#000" stroke="${FARBE[k]}" stroke-width="2.4"/>`;
  });
  if (!hatLinie) return `<div class="hz-leer">Sobald du heute etwas gespielt oder geübt hast, wächst hier deine Kurve. Alle 5 Tage beginnt eine neue Runde.</div>`;
  return `<svg class="hz-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kurven der laufenden Runde">
    <defs><linearGradient id="hzf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a45f" stop-opacity=".22"/><stop offset="1" stop-color="#c9a45f" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${py}" y2="${py}" class="hz-raster"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="hz-raster"/><line x1="0" x2="${W}" y1="${H - py}" y2="${H - py}" class="hz-raster"/>${svg}</svg>`;
}

/** Drei Spalten unter den Kurven: Farbe, Name, Wert. Antippen schaltet die Kurve ein oder aus. */
function schalter(wert) {
  const e = (k, name, w) => `<button type="button" class="hz-sp${serienAn[k] ? ' an' : ''}" data-hz="${k}" aria-pressed="${serienAn[k] ? 'true' : 'false'}"><span class="k"><i style="background:${FARBE[k]}"></i>${name}</span><b>${esc(w.v)}</b><small>${esc(w.u)}</small></button>`;
  return `<div class="hz-spalten">${e('acc', 'Genauigkeit', wert.acc)}${e('lern', 'Lernen', wert.lern)}${e('fehl', 'Fehler', wert.fehl)}</div>`;
}

document.addEventListener('click', ev => {
  const t = ev.target.closest && ev.target.closest('[data-hz]');
  if (!t) return;
  serienAn[t.dataset.hz] = !serienAn[t.dataset.hz];
  try { localStorage.setItem('sc.hz.serien', JSON.stringify(serienAn)); } catch (e) { /* egal */ }
  neuZeichnen();
});

/** Letzte Ergebnisse als Punkte: Sand = Sieg, Grau = Remis, Rot = Niederlage (älteste links). */
function ergebnisse(games) {
  const l = games.slice(0, 12).reverse();
  if (!l.length) return '';
  const siege = l.filter(g => g.result === 'Sieg').length;
  return `<div class="hz-ergebnis"><div class="hz-punkte" aria-label="Letzte Ergebnisse">${l.map(g => `<i class="${g.result === 'Sieg' ? 'w' : g.result === 'Niederlage' ? 'l' : 'r'}" title="${esc(g.result)}"></i>`).join('')}</div><span>${siege} von ${l.length} gewonnen</span></div>`;
}

// ------------------------------------------------------------ Bausteine
const zeile = ({ titel, unter, fertig, href, data, check }) => {
  const kopf = `<span class="hz-ring${fertig ? ' ok' : ''}" aria-hidden="true">${fertig ? '<svg viewBox="0 0 20 20"><path d="M5 10.5 8.5 14 15 6.5"/></svg>' : ''}</span><span class="hz-t"><b>${esc(titel)}</b><small>${esc(unter)}</small></span>`;
  if (check) return `<label class="hz-zeile"><input type="checkbox" data-k="${esc(check)}"${fertig ? ' checked' : ''} aria-label="erledigt">${kopf}</label>`;
  return `<a class="hz-zeile" href="${esc(href)}" ${data || ''}>${kopf}<span class="hz-pfeil" aria-hidden="true">›</span></a>`;
};
const balken = ({ titel, wert, anteil, vorl = 0, href, data }) => `<a class="hz-fort" href="${esc(href)}" ${data || ''}>
  <span class="hz-fort-k"><b>${esc(titel)}</b><small>${esc(wert)}</small></span>
  <span class="hz-bar"><i style="width:${Math.max(0, Math.min(100, anteil * 100)).toFixed(1)}%"></i>${vorl ? `<i class="v" style="width:${Math.max(0, Math.min(100, vorl * 100)).toFixed(1)}%"></i>` : ''}</span></a>`;

// ------------------------------------------------------------ Kennzahlen der Runde
const lineal = (art, name, wert, hinweis) => {
  const L = LINEALE[art];
  if (wert == null) return `<div class="hz-m leer"><div class="hz-m-k"><span>${esc(name)}</span><b>–</b></div><div class="hz-skala"><span class="hz-ticks">${L.ticks.map(() => '<i></i>').join('')}</span></div><div class="hz-m-t">${L.ticks.map(t => `<span>${esc(L.fmt(t))}</span>`).join('')}</div></div>`;
  const pct = lage(art, wert), z = zone(pct);
  return `<div class="hz-m"><div class="hz-m-k"><span>${esc(name)}${hinweis ? `<small>${esc(hinweis)}</small>` : ''}</span><b class="z${z}">${esc(L.fmt(wert))}</b></div>
    <div class="hz-skala"><span class="hz-ticks">${L.ticks.map(() => '<i></i>').join('')}</span><i class="hz-mk ${z}" style="left:${pct.toFixed(1)}%"></i></div>
    <div class="hz-m-t">${L.ticks.map(t => `<span>${esc(L.fmt(t))}</span>`).join('')}</div></div>`;
};
function kennzahlenHtml(kz, tagNr) {
  return `<h2>Diese Runde · Tag ${tagNr || 1} von ${BLOCK}</h2><div class="hz-metriken">
    ${lineal('elo', 'Wertung', kz.elo, kz.partien ? `${kz.partien} ${kz.partien === 1 ? 'Partie' : 'Partien'}` : '')}
    ${lineal('acc', 'Genauigkeit', kz.acc)}
    ${lineal('sieg', 'Siegquote', kz.sieg)}
    ${lineal('fehl', 'Fehler je Partie', kz.fehl, 'weniger ist besser')}
    ${lineal('lern', 'Lernen', kz.lern > 0 ? kz.lern : (kz.lern === 0 ? 0 : null))}</div>`;
}

// ------------------------------------------------------------ Seite
/** ctx: {p (Plan), games, store, istErledigt(id)}. */
export function viewHeute(ctx) {
  const { p, games, store } = ctx;
  const now = new Date(), idx = (now.getDay() + 6) % 7, today = p.days[idx];
  const k = kursUebersicht(), l = lernenUebersicht(), le = leiterStand();
  const st = p.stats, r = p.rating;

  // --- Kopf mit Graph
  const heuteIso = isoVon(now);
  const lernProTag = {};
  const plus = (t, n) => { lernProTag[t] = (lernProTag[t] || 0) + n; };
  Object.entries(l.proTag || {}).forEach(([t, v]) => plus(t, (v.puz || 0) + 5 * (v.oeff || 0) + 5 * (v.end || 0)));   // Puzzle 1, Eröffnung und Endspiel je 5 Punkte
  Object.entries(k ? k.proTag : {}).forEach(([t, n]) => plus(t, n * 0.4));                                          // Kurs-Karte 0,4
  Object.entries(le.proTag || {}).forEach(([t, sek]) => plus(t, sek / 60));                                         // Leiter: 1 Punkt je Minute
  const start = rundeStart(heuteIso, games, lernProTag, !!k);
  const tage5 = blockTage(start);
  const tagNr = tage5.indexOf(heuteIso) + 1;
  const R = reihen(tage5, games, lernProTag);
  R.lern = R.lern.map((v, i) => (tage5[i] > heuteIso ? null : v));
  const letzte = a => { const v = a.filter(z => z != null); return v.length ? v[v.length - 1] : null; };
  const wert = {
    acc: { v: letzte(R.acc) != null ? Math.round(letzte(R.acc)) + ' %' : '–', u: 'zuletzt' },
    lern: { v: '+' + Math.round(letzte(R.lern) || 0), u: 'Punkte' },
    fehl: { v: letzte(R.fehl) != null ? String(Math.round(letzte(R.fehl) * 10) / 10) : '–', u: 'je Partie' },
  };
  const gross = r.average != null ? { v: r.average, t: 'Rating' } : (st.avg_accuracy != null ? { v: Math.round(st.avg_accuracy) + ' %', t: 'Genauigkeit' } : { v: '–', t: 'Noch keine Partien' });
  const tage = [...(k ? k.tage : []), ...l.tage, ...le.tage, ...games.map(g => String(g.date || '').slice(0, 10))].filter(Boolean);
  const s = serie(tage);
  let h = `<div class="hz-top"><span></span><span class="hz-ritter" aria-hidden="true">${figurSvg('n', 'w')}</span><span class="hz-flamme${s ? '' : ' aus'}" title="Serie"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 2.5c.4 3-1.4 4.6-3 6.6-1.3 1.6-2.2 3.2-2.2 5.2a5.2 5.2 0 0 0 10.4 0c0-1.7-.7-3-1.6-4.2-.2 1.1-.8 1.9-1.6 2.2.5-3.6-.6-7.4-2-9.8z"/></svg><b>${s}</b></span></div>`;
  if (p.warning) h += `<div class="card warn"><b>Heute Pause</b><br>${esc(p.warning)}</div>`;
  h += `<section class="hz-kopf"><div class="hz-zahl"><b>${esc(gross.v)}</b><span>${esc(gross.t)}${r.average != null && r.goal > r.average ? ` · noch ${r.goal - r.average} bis ${r.goal}` : ''}</span></div>
    ${kurven(R)}<div class="hz-achse"><span>${String(tage5[0]).slice(8, 10)}.${String(tage5[0]).slice(5, 7)}.</span><span>Tag ${tagNr || 1} von ${BLOCK}</span></div>${schalter(wert)}${ergebnisse(games)}</section>${kennzahlenHtml(kennzahlen(tage5, games, letzte(R.lern) || 0), tagNr)}`;

  // --- Aufgaben des Tages
  const auto = [];
  if (k) auto.push({ titel: k.akt ? `Blind: ${k.akt.id} ${k.akt.name}` : 'Blind: alle Schritte offen', unter: `${k.faellig ? k.faellig + ' Wiederholung' + (k.faellig > 1 ? 'en' : '') + ' fällig · ' : ''}5 Min. · ${k.heute} Karten heute`, fertig: k.heute >= 10, href: '#blind', data: 'data-bl="kurs-auf"' });
  auto.push({ titel: `Eröffnung: ${l.vorschlag.oeff.name}`, unter: '5 Min. · Üben', fertig: l.heute.oeff >= 1, href: '#lernen', data: `data-ln="nav" data-ziel="oeff:${esc(l.vorschlag.oeff.id)}"` });
  auto.push({ titel: `Puzzles: ${l.vorschlag.puz.name}`, unter: `10 Min. · ${l.heute.puz} von 3 gelöst`, fertig: l.heute.puz >= 3, href: '#lernen', data: `data-ln="nav" data-ziel="puz:${esc(l.vorschlag.puz.id)}"` });
  if (l.vorschlag.end && idx % 2 === 0) auto.push({ titel: `Endspiel: ${l.vorschlag.end.name}`, unter: '5 Min. · Stellung lösen', fertig: l.heute.end >= 1, href: '#lernen', data: `data-ln="nav" data-ziel="stell:${esc(l.vorschlag.end.id)}"` });
  const plan = today.tasks.filter(t => t.kind !== 'puzzle').map(t => ({ titel: t.title.replace(/\s*\(.*?\)\.?\s*$/, '').replace(/\.\s.*$/, ''), unter: `${t.minutes} Min.`, fertig: store.done(t.id), check: t.id }));
  const alle = [...auto, ...plan];
  const n = alle.filter(a => a.fertig).length;
  h += `<h2>Heute · ${n} von ${alle.length}</h2><div class="hz-liste">${alle.map(zeile).join('')}</div>`;

  // --- Fortschritt
  h += `<h2>Fortschritt</h2><div class="hz-liste hz-fortschritt">`;
  if (k) h += balken({ titel: 'Blind-Kurs', wert: `${k.gem} von ${k.gesamt} gemeistert`, anteil: k.gem / k.gesamt, vorl: (k.gem + k.vorl) / k.gesamt, href: '#blind', data: 'data-bl="kurs-auf"' });
  h += balken({ titel: 'Blind-Leiter', wert: `${le.geschafft} von ${LEITER_LEVELS} Levels`, anteil: le.geschafft / LEITER_LEVELS, vorl: (le.geschafft + le.vorl) / LEITER_LEVELS, href: '#blind' });
  h += balken({ titel: 'Eröffnungen', wert: `${l.oeffN} von ${l.oeffGesamt} geübt`, anteil: l.oeffN / l.oeffGesamt, href: '#lernen', data: 'data-ln="nav" data-ziel="liste:weiss"' });
  h += balken({ titel: 'Endspiel', wert: `${l.endN} von ${l.endGesamt} gelöst`, anteil: l.endN / l.endGesamt, href: '#lernen', data: 'data-ln="nav" data-ziel="endspiel"' });
  h += balken({ titel: 'Puzzles', wert: `${l.puzN} gelöst`, anteil: Math.min(1, l.puzN / 560), href: '#lernen', data: 'data-ln="nav" data-ziel="puzzles"' });
  h += `</div>`;

  // --- Fokus der Woche (aus den eigenen Partien)
  const m = p.focus.main;
  h += `<h2>Fokus der Woche</h2><div class="hz-fokus"><b>${esc(m.tag)}</b><p>${esc(m.advice)}</p></div>`;

  h += `<h2>Mehr</h2><div class="card" style="padding:4px 14px"><details><summary>Vor jedem Zug</summary><div style="padding:0 4px 12px">${p.rules.map((x, i) => `<div style="display:flex;gap:12px;padding:6px 0"><b style="color:var(--accent)">${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div></details>
    <details><summary>Ganze Woche</summary>${p.days.map((d, i) => `<details ${i === idx ? 'open' : ''} style="margin-left:6px"><summary>${esc(d.name)}</summary>${d.tasks.map(t => `<div class="small mute" style="padding:4px 0 8px 4px">${esc(t.title)} · ${t.minutes} Min.</div>`).join('')}</details>`).join('')}</details>
    <details><summary>Als App installieren</summary><div style="padding:0 4px 14px" class="small mute">iPhone: Teilen → «Zum Home-Bildschirm». Android: Menü ⋮ → «App installieren».</div></details></div>`;
  return h;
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
