// Blindschach-Kurs: 8 Etappen mit je 8 Schritten (a–g üben, h = Meilenstein), 64 Schritte. Die Aufgaben und Regeln kommen aus
// blind/brett-kurs.js (Cockpit-Modul, reine Logik); hier sind Karte, Sitzung und Speicher im Stil der App.
// Eine Sitzung dauert etwa 5 Minuten. Stufe, Tempo und Wiederholung rechnet BrettKurs aus den gespeicherten Antworten.
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { ladeBlindModule } from './blind-legacy.js';
import { FIG_NAME } from './blind-core.js';

const KEY = 'sc.kurs';
const SITZUNG_MS = 300000, KARTEN_MAX = 30;
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const heute = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const TYP = { K: 'k', D: 'q', T: 'r', L: 'b', S: 'n', B: 'p' };

let K = null, neu = () => {}, ladeFehler = '';
let st = lese();
let S = null;                                         // laufende Sitzung
let ansicht = 'karte';                                // 'karte' | 'spiel'

function lese() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.schritte && typeof d.schritte === 'object') return d;
  } catch (e) { /* neu */ }
  return { version: 1, schritte: {} };
}
const sichere = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* bleibt in dieser Sitzung */ } };
const roh = id => st.schritte[id] || { id, antworten: [], gemeistertAm: null, wdh: null, erklaert: false };
const eintrag = id => (st.schritte[id] = st.schritte[id] || { id, antworten: [], gemeistertAm: null, wdh: null, erklaert: false });

export function startKurs(rerender) {
  neu = rerender;
  if (K || ladeFehler) return;
  ladeBlindModule().then(m => { K = m.BrettKurs; neu(); }).catch(e => { ladeFehler = e.message; neu(); });
}

// ------------------------------------------------------------ Lage der 64 Schritte
function standVon(id) {
  try { return K.stand(roh(id), id) || {}; } catch (e) { return {}; }
}
function lage() {
  const h = heute();
  const liste = K.SCHRITTE.map(s => ({ s, st: standVon(s.id) }));
  liste.forEach(z => {
    z.vorl = !!z.st.vorlaeufig;
    z.gem = !z.vorl && (!!z.st.gemeistert || !!roh(z.s.id).gemeistertAm);
    z.sitzt = z.gem || z.vorl;
    if (z.gem && !roh(z.s.id).gemeistertAm) { eintrag(z.s.id).gemeistertAm = z.st.gemeistertAm || h; }
  });
  let p = null;
  try { p = K.plan(st, h); } catch (e) { p = null; }
  const frei = new Set((p && p.frei) || []);
  const pruefen = new Set((p && p.pruefen) || []);
  const wdh = new Set((p && Array.isArray(p.wiederholen) && p.wiederholen) || []);
  liste.forEach((z, i) => {
    z.frei = z.sitzt || i === 0 || liste[i - 1].sitzt || frei.has(z.s.id);
    z.faellig = z.gem && wdh.has(z.s.id);
    z.pruefung = pruefen.has(z.s.id);
  });
  let akt = p && p.neu ? liste.find(z => z.s.id === p.neu && !z.sitzt) : null;
  if (!akt) akt = liste.find(z => z.frei && !z.sitzt) || null;
  const nach = {}; liste.forEach(z => { nach[z.s.id] = z; });
  return { liste, nach, akt, faellig: liste.filter(z => z.faellig || z.pruefung), gem: liste.filter(z => z.gem).length, vorl: liste.filter(z => z.vorl).length };
}

// ------------------------------------------------------------ Karte
function karteHtml() {
  const L = lage();
  const heuteZ = L.faellig[0] || L.akt;
  const grund = L.faellig[0] ? (L.faellig[0].pruefung ? 'Bestätigung fällig' : 'Wiederholung fällig') : 'Nächster Schritt';
  let h = `<h1>Etappen</h1><p class="sub"><a class="chip" href="#blind" data-bl="menue">‹ Menü</a> ${L.gem} gemeistert · ${L.vorl} vorläufig · 64 Schritte</p>`;
  if (heuteZ) {
    h += `<div class="card tip"><div style="flex:1"><b>${esc(grund)}: ${esc(heuteZ.s.id)} ${esc(heuteZ.s.name)}</b><div class="mute small" style="margin-top:2px">${esc(heuteZ.s.satz)}</div></div></div>
      <button class="bigbtn" data-bl="k-los" data-id="${esc(heuteZ.s.id)}">Sitzung starten</button>`;
  }
  K.ETAPPEN.forEach(e => {
    const zeilen = L.liste.filter(z => z.s.etappe === e.nr);
    const gem = zeilen.filter(z => z.sitzt).length;
    h += `<h2>Etappe ${e.nr} · ${esc(e.name)}</h2><div class="card"><p class="mute small" style="margin:0 0 12px">${esc(e.satz)}</p><div class="bl-schritte">`;
    h += zeilen.map(z => {
      const k = z.gem ? 'gem' : z.vorl ? 'vorl' : z.frei ? 'frei' : 'zu';
      return `<button type="button" class="bl-schritt ${k}${z.faellig || z.pruefung ? ' faellig' : ''}${L.akt === z ? ' akt' : ''}" data-bl="k-los" data-id="${esc(z.s.id)}"${z.frei ? '' : ' disabled'}><b>${esc(z.s.id)}</b><small>${esc(z.s.name)}</small></button>`;
    }).join('');
    h += `</div><p class="mute small" style="margin:10px 0 0">${gem} von 8 sitzen</p></div>`;
  });
  return h;
}

// ------------------------------------------------------------ Sitzung
function erzeugen(id) {
  const verlauf = roh(id).antworten.slice(-12).map(a => ({ schritt: id, l: a.l, stufe: a.l, r: a.r, richtig: a.r }));
  try { const a = K.aufgabe(id, Math.random, verlauf, {}); return a && a.art ? a : null; } catch (e) { console.warn('[Kurs] aufgabe', id, e); return null; }
}
const dauer = a => Number(a.dauerMs) || 6000;

function sitzungStart(id) {
  stoppe();
  S = { id, i: -1, karten: [], richtig: 0, geschaetzt: 0, phase: 'intro', a: null, t: null, seit: 0, auswahl: [], zahl: '', buf: '', hinweis: '' };
  ansicht = 'spiel';
  if (!roh(id).erklaert) { S.phase = 'intro'; } else naechste();
}
function stoppe() { if (S && S.timer) { clearTimeout(S.timer); S.timer = null; } }
function los() {
  if (!S || S.phase !== 'intro') return;
  eintrag(S.id).erklaert = true; sichere(); naechste();
}
function naechste() {
  stoppe();
  S.i++;
  if (S.i >= KARTEN_MAX || (S.i > 0 && S.geschaetzt >= SITZUNG_MS)) return ende();
  let a = null;
  for (let v = 0; v < 4 && !a; v++) a = erzeugen(S.id);
  if (!a) return ende();
  S.a = a; S.geschaetzt += dauer(a);
  S.auswahl = []; S.zahl = ''; S.buf = ''; S.hinweis = '';
  if (a.art === 'folge') zeigeFolge(0);
  else if (a.art === 'stellung') zeigeStellung();
  else frage(a);
}
function zeigeFolge(j) {
  const z = Array.isArray(S.a.zeige) ? S.a.zeige : [];
  if (j >= z.length) return frage(S.a.dann || {});
  S.phase = 'folge'; S.j = j;
  S.timer = setTimeout(() => { if (S && S.phase === 'folge' && S.j === j) { zeigeFolge(j + 1); neu(); } }, Math.max(300, Number(z[j].ms) || 1500));
}
function zeigeStellung() {
  S.phase = 'stellung';
  S.timer = setTimeout(() => { if (S && S.phase === 'stellung') { frage(S.a.dann || {}, true); neu(); } }, Math.max(500, Number(S.a.zeigeMs) || 4000));
}
function frage(t, aufBrett) {
  S.t = t; S.phase = 'frage'; S.aufBrett = !!aufBrett; S.seit = performance.now();
}
function ueberspringen() {
  if (!S) return;
  if (S.phase === 'folge') { stoppe(); zeigeFolge(S.j + 1); }
  else if (S.phase === 'stellung') { stoppe(); frage(S.a.dann || {}, true); }
}
function antwort(wert) {
  if (!S || S.phase !== 'frage') return;
  const ms = Math.max(0, Math.round(performance.now() - S.seit));
  let res;
  try { res = K.pruefen(S.a, wert) || {}; } catch (e) { res = { richtig: false, loesung: 'Konnte die Antwort nicht prüfen.' }; }
  const r = !!res.richtig;
  const e = { r: r ? 1 : 0, ms, t: Date.now() };
  if (typeof S.a.stufe === 'number') e.l = S.a.stufe;
  const z = Number(S.a.zielMs || (S.a.dann && S.a.dann.zielMs));
  if (z > 0) e.z = z;
  const ei = eintrag(S.id); ei.antworten.push(e); if (ei.antworten.length > 400) ei.antworten.shift();
  sichere();
  S.karten.push({ r, ms }); if (r) S.richtig++;
  S.phase = 'rueck'; S.res = res; S.gegeben = wert; S.ms = ms;
  if (r) S.timer = setTimeout(() => { if (S && S.phase === 'rueck') { naechste(); neu(); } }, 650);
}
function ende() {
  stoppe();
  S.phase = 'ende';
  const L = lage(); sichere();
  S.nachher = L.nach[S.id];
}

// ------------------------------------------------------------ Ansicht der Sitzung
const kopfZeile = () => {
  const s = K.SCHRITTE.find(x => x.id === S.id) || { id: S.id, name: '', etappe: 0 };
  return `<h1>${esc(s.name)}</h1><p class="sub"><a class="chip" href="#blind" data-bl="k-karte">‹ Etappen</a> ${esc(s.id)} · Etappe ${s.etappe}</p>`;
};
const fortschritt = () => `<div class="prog"><i style="width:${Math.min(100, Math.round(S.geschaetzt / SITZUNG_MS * 100 * (S.i / Math.max(1, S.i + 1))))}%"></i></div>`;
const frageKarte = (t, extra) => {
  const gross = t.gross != null && t.gross !== '' ? `<div class="bl-gross">${esc(t.gross)}</div>` : '';
  return `<div class="card bl-frage"><span class="mute">${esc(t.frage || '')}</span>${gross}${t.text ? `<div class="mute small" style="margin-top:6px">${esc(t.text)}</div>` : ''}${extra || ''}</div>`;
};
const fkarte = fen => (fen ? fenKarte(fen) : null);
const markKarte = m => { const o = {}; (Array.isArray(m) ? m : []).forEach(f => { if (/^[a-h][1-8]$/.test(f)) o[f] = 'mk'; }); return o; };

function eingabeHtml(t) {
  const art = t.art;
  if (art === 'zwei' && t.links && t.rechts) return `<div class="seg"><button data-bl="k-zwei" data-s="links">${esc(t.links.label)}</button><button data-bl="k-zwei" data-s="rechts">${esc(t.rechts.label)}</button></div>`;
  if (art === 'wahl' && Array.isArray(t.optionen)) return `<div class="seg" style="flex-direction:column">${t.optionen.slice(0, 4).map((o, j) => `<button data-bl="k-wahl" data-j="${j}" style="text-align:left;padding:14px">${esc(o)}</button>`).join('')}</div>`;
  if (art === 'zahl') {
    const max = Number.isFinite(Number(t.max)) && t.max !== '' && t.max != null ? Math.max(0, Math.floor(Number(t.max))) : 9;
    const min = Number.isFinite(Number(t.min)) && t.min != null ? Math.max(0, Math.floor(Number(t.min))) : 0;
    if (max > 9) return `<p class="bl-gross" style="font-size:34px;text-align:center;min-height:40px">${esc(S.zahl) || '&nbsp;'}</p><div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => `<button data-bl="k-ziffer" data-d="${d}">${d}</button>`).join('')}</div>
      <div class="seg"><button data-bl="k-zweg">⌫</button><button class="on" data-bl="k-zok">OK</button></div>`;
    const ds = []; for (let d = Math.min(min, max); d <= max; d++) ds.push(d);
    return `<div class="seg">${ds.map(d => `<button data-bl="k-zahl" data-d="${d}">${d}</button>`).join('')}</div>`;
  }
  if (art === 'figur') {
    const reihe = c => ['K', 'D', 'T', 'L', 'S', 'B'].map(f => { const code = c === 'w' ? f : f.toLowerCase(); return `<button data-bl="k-fig" data-c="${code}" aria-label="${c === 'w' ? 'Weiss' : 'Schwarz'} ${FIG_NAME[TYP[f]]}" class="bl-figtaste">${figurSvg(TYP[f], c)}</button>`; }).join('');
    return `<div class="seg">${reihe('w')}</div><div class="seg">${reihe('b')}</div><div class="seg"><button data-bl="k-fig" data-c="">Leer</button></div>`;
  }
  if (art === 'feld') {
    const n = Math.max(1, Number(t.anzahl) || 1);
    if (t.brettZeigen !== false) {
      return brett({ figuren: fkarte(t.fen), markiert: markKarte(t.markiert), koord: t.koordinaten !== false, klick: true })
        + (n > 1 ? `<p class="mute small" style="text-align:center">${S.auswahl.length} von ${n} gewählt: ${esc(S.auswahl.join(' '))}</p><button class="bigbtn" data-bl="k-fertig"${S.auswahl.length === n ? '' : ' disabled'}>Fertig</button>` : '');
    }
    const tasten = (liste, att) => `<div class="seg">${liste.map(v => `<button data-bl="${att}" data-v="${v}">${v}</button>`).join('')}</div>`;
    return `<p class="bl-gross" style="font-size:34px;text-align:center;min-height:40px">${esc(S.buf)}${S.buf.length < 2 ? '…' : ''}</p>${S.auswahl.length ? `<p class="mute small" style="text-align:center">${esc(S.auswahl.join(' '))}</p>` : ''}
      ${tasten([...'abcdefgh'], 'k-linie')}${tasten([1, 2, 3, 4, 5, 6, 7, 8], 'k-reihe')}<div class="seg"><button data-bl="k-fweg">⌫</button>${n > 1 ? `<button class="on" data-bl="k-fertig"${S.auswahl.length === n ? '' : ' disabled'}>Fertig</button>` : ''}</div>`;
  }
  return `<div class="card warn">Diese Karte kann ich noch nicht zeigen (${esc(art || '?')}).</div><button class="bigbtn ghost" data-bl="k-weiter">Überspringen</button>`;
}

function rueckHtml() {
  const r = S.res || {}, t = S.t || {};
  const richtig = !!r.richtig;
  const lsg = typeof r.loesung === 'string' ? r.loesung : '';
  let loesungBrett = '';
  if (!richtig && t.art === 'feld' && typeof K.richtigeAntwort === 'function') {
    try {
      const soll = [].concat(K.richtigeAntwort(S.a) || []).filter(f => /^[a-h][1-8]$/.test(f));
      if (soll.length) loesungBrett = brett({ figuren: fkarte(t.fen), markiert: Object.fromEntries(soll.map(f => [f, 'gut'])), klick: false, koord: t.koordinaten !== false });
    } catch (e) { /* ohne Lösungsbrett */ }
  }
  return `<div class="card ${richtig ? 'tip' : 'warn'}"><b>${richtig ? 'Richtig' : 'Falsch'}</b> <span class="mute small">${(S.ms / 1000).toFixed(1)} s</span>${lsg ? `<div style="margin-top:4px">${esc(lsg)}</div>` : ''}</div>${loesungBrett}
    ${richtig ? '' : '<button class="bigbtn" data-bl="k-weiter">Weiter</button>'}`;
}

function spielHtml() {
  if (S.phase === 'intro') {
    const s = K.SCHRITTE.find(x => x.id === S.id);
    return `${kopfZeile()}<div class="card tip" style="flex-direction:column"><b>Neu: ${esc(s.name)}</b><p style="margin:6px 0 0">${esc(s.satz)}</p></div>
      ${s.erklaerung ? `<div class="card"><b>So denkst du</b><p class="mute" style="margin:6px 0 0">${esc(s.erklaerung)}</p></div>` : ''}<button class="bigbtn" data-bl="k-intro">Los</button>`;
  }
  if (S.phase === 'ende') {
    const n = S.karten.length, q = n ? Math.round(S.richtig / n * 100) : 0;
    const z = S.nachher || {};
    const med = n ? Math.round(S.karten.map(k => k.ms).sort((a, b) => a - b)[Math.floor(n / 2)] / 100) / 10 : 0;
    const status = z.gem ? 'Gemeistert.' : z.vorl ? 'Vorläufig sicher. Der nächste Schritt ist offen, morgen bestätigst du diesen noch einmal.' : 'Noch nicht sicher. Mach weiter, bis es sitzt.';
    return `${kopfZeile()}<div class="card"><div class="big">${S.richtig}<span class="mute" style="font-size:24px"> / ${n}</span></div><p class="mute">${q} % richtig · mittlere Zeit ${med} s</p></div>
      <div class="card ${z.sitzt ? 'tip' : ''}"><span>${esc(status)}</span></div>
      <button class="bigbtn" data-bl="k-los" data-id="${esc(S.id)}">Nochmal</button><button class="bigbtn ghost" data-bl="k-karte">Zur Karte</button>`;
  }
  const kopf = kopfZeile() + fortschritt();
  if (S.phase === 'folge') {
    const z = S.a.zeige || [], e = z[S.j] || {};
    const dots = z.length <= 16 ? `<div style="text-align:center;margin-top:10px">${z.map((_, k) => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 3px;background:${k < S.j ? 'var(--accent)' : k === S.j ? 'var(--text)' : 'var(--card2)'}"></span>`).join('')}</div>` : `<div class="mute small" style="text-align:center;margin-top:8px">${S.j + 1} / ${z.length}</div>`;
    const t = String(e.t == null ? '' : e.t);
    return `${kopf}<button type="button" class="card bl-frage" data-bl="k-skip" style="width:100%;border:0;color:inherit;font:inherit"><span class="mute">${esc(S.a.frage || 'Merke dir')}</span><div class="bl-gross" style="font-size:${t.length > 16 ? 24 : t.length > 7 ? 34 : 48}px">${esc(t)}</div>${dots}</button><p class="mute small" style="text-align:center">Tippen = weiter</p>`;
  }
  if (S.phase === 'stellung') {
    return `${kopf}<p class="sub">${esc(S.a.frage || 'Präg dir die Stellung ein.')}</p>${brett({ figuren: fkarte(S.a.fen), klick: false, koord: S.a.koordinaten !== false })}<button class="bigbtn ghost" data-bl="k-skip">Hab’s · weiter</button>`;
  }
  if (S.phase === 'rueck') return kopf + (S.t && S.t.art === 'feld' && !(S.res && S.res.richtig) ? frageKarte(S.t) : '') + rueckHtml();
  return kopf + frageKarte(S.t || {}) + eingabeHtml(S.t || {});
}

// ------------------------------------------------------------ Öffentlich
export function kursHtml() {
  if (ladeFehler) return `<h1>Etappen</h1><p class="sub"><a class="chip" href="#blind" data-bl="menue">‹ Menü</a></p><div class="card warn">${esc(ladeFehler)}</div>`;
  if (!K) return `<h1>Etappen</h1><p class="sub"><a class="chip" href="#blind" data-bl="menue">‹ Menü</a></p><div class="card mute">Lädt …</div>`;
  try { return ansicht === 'spiel' && S ? spielHtml() : karteHtml(); }
  catch (e) { return `<div class="card warn">Kurs-Fehler: ${esc(e.message)}</div>`; }
}
export function kursStand() {
  if (!K) return '';
  try { const L = lage(); return `${L.gem} von 64 Schritten gemeistert, ${L.vorl} vorläufig`; } catch (e) { return ''; }
}
/** Klick-Behandlung; gibt true zurück, wenn der Klick dem Kurs gehörte (dann neu zeichnen). */
export function kursKlick(t, e) {
  const a = t.dataset.bl;
  if (!a.startsWith('k-') && a !== 'feld') return false;
  if (a === 'feld') {
    if (!S || S.phase !== 'frage' || S.t.art !== 'feld') return false;
    const sq = t.dataset.sq, n = Math.max(1, Number(S.t.anzahl) || 1);
    if (n === 1) { antwort([sq]); return true; }
    const i = S.auswahl.indexOf(sq);
    if (i >= 0) S.auswahl.splice(i, 1); else if (S.auswahl.length < n) S.auswahl.push(sq);
    return true;
  }
  if (a === 'k-los') { if (t.disabled) return true; sitzungStart(t.dataset.id); return true; }
  if (a === 'k-karte') { stoppe(); S = null; ansicht = 'karte'; return true; }
  if (a === 'k-intro') { los(); return true; }
  if (a === 'k-skip') { ueberspringen(); return true; }
  if (a === 'k-weiter') { if (S && S.phase === 'rueck') naechste(); else if (S && S.phase === 'frage') { naechste(); } return true; }
  if (!S || S.phase !== 'frage') return true;
  if (a === 'k-zwei') antwort(S.t[t.dataset.s].wert);
  else if (a === 'k-wahl') antwort(Number(t.dataset.j));
  else if (a === 'k-zahl') antwort(Number(t.dataset.d));
  else if (a === 'k-ziffer') { if (S.zahl.length < 3) S.zahl += t.dataset.d; }
  else if (a === 'k-zweg') S.zahl = S.zahl.slice(0, -1);
  else if (a === 'k-zok') { if (S.zahl !== '') antwort(Number(S.zahl)); }
  else if (a === 'k-fig') antwort(t.dataset.c);
  else if (a === 'k-linie') S.buf = t.dataset.v;
  else if (a === 'k-reihe') {
    if (/^[a-h]$/.test(S.buf)) {
      const sq = S.buf + t.dataset.v, n = Math.max(1, Number(S.t.anzahl) || 1); S.buf = '';
      if (n === 1) antwort([sq]); else if (S.auswahl.length < n && !S.auswahl.includes(sq)) S.auswahl.push(sq);
    }
  }
  else if (a === 'k-fweg') { if (S.buf) S.buf = ''; else S.auswahl.pop(); }
  else if (a === 'k-fertig') { if (S.auswahl.length === Math.max(1, Number(S.t.anzahl) || 1)) antwort(S.auswahl.slice()); }
  return true;
}
/** Stand für die Heute-Seite; null, solange das Kurs-Modul noch lädt. */
export function kursUebersicht() {
  if (!K) return null;
  try {
    const L = lage();
    const h0 = new Date(); h0.setHours(0, 0, 0, 0);
    let heuteN = 0; const proTag = {};
    Object.values(st.schritte).forEach(sc => (sc.antworten || []).forEach(a => { if (a.t >= h0.getTime()) heuteN++; if (a.t) { const d = isoVonMs(a.t); proTag[d] = (proTag[d] || 0) + 1; } }));
    return { gem: L.gem, vorl: L.vorl, gesamt: K.SCHRITTE.length, akt: L.akt ? { id: L.akt.s.id, name: L.akt.s.name } : null, faellig: L.faellig.length, heute: heuteN, tage: Object.keys(proTag), proTag };
  } catch (e) { return null; }
}
const isoVonMs = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const kursOffen = () => ansicht === 'spiel' && !!S;
