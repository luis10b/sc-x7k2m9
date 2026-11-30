// Heute-Seite: ruhig und knapp. Oben der Verlauf (Genauigkeit der letzten Partien), darunter die Aufgaben des Tages aus dem ganzen System
// (Kurs, Eröffnung, Puzzles, Endspiel, dazu der Plan aus den Partien) und der Fortschritt in allen Bereichen. Reine Ansicht: die Daten
// kommen aus main.js (Partien, Plan) und den Übersichten von Kurs und Lernen.
import { kursUebersicht } from './blind-kurs.js';
import { lernenUebersicht } from './lernen.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isoVon = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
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
    };
  } catch (e) { return { geschafft: 0, vorl: 0, sekHeute: 0, tage: [] }; }
}

/** Serie: aufeinanderfolgende Tage mit etwas Geübtem bis heute (ist heute noch leer, zählt gestern). */
function serie(tage) {
  const set = new Set(tage);
  const d = new Date();
  if (!set.has(isoVon(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(isoVon(d)) && n < 400) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ------------------------------------------------------------ Graph
/** Verlauf als weiche Linie mit Fläche. werte: Zahlen von alt nach neu. */
function verlauf(werte) {
  const W = 375, H = 130, px = 14, py = 16;
  if (werte.length < 2) return `<div class="hz-leer">Sobald zwei Partien analysiert sind, siehst du hier deinen Verlauf.</div>`;
  const lo = Math.max(0, Math.floor(Math.min(...werte) / 5) * 5 - 5), hi = Math.min(100, Math.ceil(Math.max(...werte) / 5) * 5 + 5);
  const x = i => px + (W - 2 * px) * i / (werte.length - 1);
  const y = v => H - py - (H - 2 * py) * (v - lo) / Math.max(1, hi - lo);
  const pts = werte.map((v, i) => [x(i), y(v)]);
  // weiche Kurve (Catmull-Rom nach Bézier)
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  const mitte = (lo + hi) / 2;
  return `<svg class="hz-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf der Genauigkeit">
    <defs><linearGradient id="hzf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a45f" stop-opacity=".28"/><stop offset="1" stop-color="#c9a45f" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${y(hi - 5).toFixed(1)}" y2="${y(hi - 5).toFixed(1)}" class="hz-raster"/><line x1="0" x2="${W}" y1="${y(mitte).toFixed(1)}" y2="${y(mitte).toFixed(1)}" class="hz-raster"/><line x1="0" x2="${W}" y1="${y(lo + 5).toFixed(1)}" y2="${y(lo + 5).toFixed(1)}" class="hz-raster"/>
    <path d="${d}L${last[0].toFixed(1)} ${H}L${pts[0][0].toFixed(1)} ${H}Z" fill="url(#hzf)"/>
    <path d="${d}" fill="none" stroke="#c9a45f" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4.5" fill="#000" stroke="#c9a45f" stroke-width="2.4" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Letzte Ergebnisse als Punkte: Sand = Sieg, Grau = Remis, Rot = Niederlage (älteste links). */
function ergebnisse(games) {
  const l = games.slice(0, 12).reverse();
  if (!l.length) return '';
  return `<div class="hz-punkte" aria-label="Letzte Ergebnisse">${l.map(g => `<i class="${g.result === 'Sieg' ? 'w' : g.result === 'Niederlage' ? 'l' : 'r'}" title="${esc(g.result)}"></i>`).join('')}</div>`;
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

// ------------------------------------------------------------ Seite
/** ctx: {p (Plan), games, store, istErledigt(id)}. */
export function viewHeute(ctx) {
  const { p, games, store } = ctx;
  const now = new Date(), idx = (now.getDay() + 6) % 7, today = p.days[idx];
  const hour = now.getHours();
  const hallo = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const k = kursUebersicht(), l = lernenUebersicht(), le = leiterStand();
  const st = p.stats, r = p.rating;

  // --- Kopf mit Graph
  const acc = games.filter(g => g.accuracy != null).slice(0, 30).reverse().map(g => g.accuracy);
  const gross = r.average != null ? { v: r.average, t: 'Rating' } : (st.avg_accuracy != null ? { v: Math.round(st.avg_accuracy) + ' %', t: 'Genauigkeit' } : { v: '–', t: 'Noch keine Partien' });
  const tage = [...(k ? k.tage : []), ...l.tage, ...le.tage, ...games.map(g => String(g.date || '').slice(0, 10))].filter(Boolean);
  const s = serie(tage);
  let h = `<p class="hz-datum">${esc(today.name)}, ${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${s ? ` · Serie ${s} ${s === 1 ? 'Tag' : 'Tage'}` : ''}</p><h1 style="margin-top:0">${hallo}</h1>`;
  if (p.warning) h += `<div class="card warn"><b>Heute Pause</b><br>${esc(p.warning)}</div>`;
  h += `<section class="hz-kopf"><div class="hz-zahl"><b>${esc(gross.v)}</b><span>${esc(gross.t)}${r.average != null && r.goal > r.average ? ` · noch ${r.goal - r.average} bis ${r.goal}` : ''}</span></div>
    ${verlauf(acc)}${ergebnisse(games)}
    ${st.games ? `<div class="hz-zahlen"><div><b>${st.avg_accuracy != null ? Math.round(st.avg_accuracy) + ' %' : '–'}</b><span>Genauigkeit</span></div><div><b>${st.wins}/${st.games}</b><span>Siege</span></div><div><b>${st.blunders_per_game ?? '–'}</b><span>Blunder je Partie</span></div></div>` : ''}</section>`;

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
