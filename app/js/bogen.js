// Bogen: die Navigation am Handy, genau wie im JAIT-Cockpit (Vorlage js/bogen.js dort), mit den Farben und Symbolen dieser App.
// Zugeklappt: ein Strich unten in der Mitte (wie der Home-Strich), ein Segment zeigt, wo man ist. Daumen auf den Strich öffnet
// einen gläsernen Halbkreis mit den sechs Zielen; gleiten, loslassen = hin. Schnell hochwischen und loslassen = nur öffnen.
// Runterwischen, daneben tippen oder zurück in die Nabe = zu. 1,5 s auf den Strich schaltet die Tab-Leiste an, 1,5 s auf die Leiste
// den Bogen wieder. Speicher 'sc.nav.stil' = 'bogen' (Standard) | 'leiste'. Nur am Handy; der Laptop behält sein Dock (web/web.css).
// Bauregeln: keine rAF-Schleife, nichts an :root ausser statischen Masswerten, pro Fingerbewegung genau EIN transform (der Zeiger).
import { HALTEN_MS, RING_AB, HUB, radius, radiusInnen, zielPos, wahl as wahlRechnung, keilWinkel, zeigerWinkel, loslassen } from './bogen-logik.js';

const KEY = 'sc.nav.stil';
const MQ = matchMedia('(max-width: 620px), (pointer: coarse) and (max-height: 620px)');

let nav = null, root = null, griff = null, bogen = null, anker = null, keil = null, zeiger = null, anzeigeB = null, anzeigeS = null, strichI = null, skala = null, toastEl = null;
let ziele = [], tabs = [];
let R = 0, RI = 130;
let offen = false, offenSeit = 0, zug = null, zuletztPointer = 0, aktivIdx = 0, gebaut = false, markiert = -9;
let halteT1 = 0, halteT2 = 0, toastT = 0;

const stil = () => { try { const v = localStorage.getItem(KEY); if (v === 'leiste' || v === 'bogen') return v; } catch (e) { /* privat */ } return 'bogen'; };
const telefon = () => MQ.matches;
const aktiv = () => gebaut && telefon() && stil() === 'bogen';

function setStil(v, meldung) {
  try { localStorage.setItem(KEY, v === 'leiste' ? 'leiste' : 'bogen'); } catch (e) { /* privat */ }
  anwenden();
  if (meldung) toast(meldung);
}
function anwenden() {
  const an = aktiv();
  if (!an && offen) zu(-1, true);
  if (an) document.documentElement.setAttribute('data-nav', 'bogen'); else document.documentElement.removeAttribute('data-nav');
  if (an) { geometrie(); hierMarkieren(); }
}

function bauen() {
  nav = document.getElementById('nav');
  if (!nav || gebaut) return;
  /* Ziele aus der Leiste lesen: eine Wahrheit für Reihenfolge, Namen und Symbole */
  tabs = Array.from(nav.querySelectorAll('a[data-t]')).map(a => ({ key: a.dataset.t, label: a.textContent.trim(), icon: (a.querySelector('svg') || {}).outerHTML || '', a }));
  if (!tabs.length) return;
  root = document.createElement('div');
  root.id = 'bogen'; root.className = 'bg';
  root.innerHTML =
    '<div class="bg-schleier" aria-hidden="true"></div>' +
    '<i class="bg-anker" aria-hidden="true"></i>' +
    '<div class="bg-bogen" id="bg-bogen" role="group" aria-label="Navigation">' +
      '<div class="bg-scheibe" aria-hidden="true"></div>' +
      '<svg class="bg-skala" aria-hidden="true"></svg>' +
      '<svg class="bg-keil" aria-hidden="true"></svg>' +
      '<i class="bg-zeiger" aria-hidden="true"></i>' +
      tabs.map((t, k) => `<button type="button" class="bg-ziel" data-k="${k}" aria-label="${t.label}">${t.icon}<span>${t.label}</span></button>`).join('') +
      '<div class="bg-nabe" aria-hidden="true"><svg class="bg-halte" viewBox="0 0 80 80"><circle cx="40" cy="40" r="37"/></svg><i></i></div>' +
      '<div class="bg-anzeige" aria-hidden="true"><b></b><small></small></div>' +
    '</div>' +
    '<button type="button" class="bg-griff" aria-label="Navigation öffnen" aria-expanded="false" aria-controls="bg-bogen"><span class="bg-strich"><i></i></span></button>';
  document.body.appendChild(root);

  griff = root.querySelector('.bg-griff'); bogen = root.querySelector('.bg-bogen'); anker = root.querySelector('.bg-anker');
  keil = root.querySelector('.bg-keil'); zeiger = root.querySelector('.bg-zeiger'); skala = root.querySelector('.bg-skala');
  anzeigeB = root.querySelector('.bg-anzeige b'); anzeigeS = root.querySelector('.bg-anzeige small'); strichI = root.querySelector('.bg-strich i');
  ziele = Array.from(root.querySelectorAll('.bg-ziel'));
  bogen.inert = true;

  griff.addEventListener('pointerdown', e => start(e, 'griff'), { passive: true });
  bogen.addEventListener('pointerdown', e => start(e, 'bogen'), { passive: true });
  /* Daneben tippen schliesst; in den ersten 400 ms wächst der Bogen noch, ein schneller zweiter Tipp zählt als Geste auf dem Bogen */
  root.querySelector('.bg-schleier').addEventListener('pointerdown', e => {
    if (Date.now() - offenSeit < 400) { start(e, 'bogen'); return; }
    zuletztPointer = Date.now(); zu(-1);
  }, { passive: true });
  /* iOS macht nach touchend einen click am Fingerort: nach dem Zuklappen läge dort schon die Seite */
  const stumm = e => { if (e.cancelable) e.preventDefault(); };
  [griff, bogen, root.querySelector('.bg-schleier')].forEach(el => el.addEventListener('touchend', stumm, { passive: false }));
  /* Tastatur und VoiceOver: echte Knöpfe, click ohne vorausgehende Fingergeste */
  const frisch = () => Date.now() - zuletztPointer < 700;
  griff.addEventListener('click', () => { if (frisch()) return; offen ? zu(-1) : auf(true); });
  ziele.forEach((z, k) => z.addEventListener('click', () => { if (!frisch()) waehle(k); }));
  root.querySelector('.bg-schleier').addEventListener('click', () => { if (!frisch()) zu(-1); });

  addEventListener('keydown', taste, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && offen) zu(-1, true); });
  /* aktuelles Ziel: die App setzt die Klasse «on» auf den Leisten-Eintrag */
  new MutationObserver(() => { if (aktiv()) hierMarkieren(); }).observe(nav, { attributes: true, attributeFilter: ['class'], subtree: true });
  leisteHalten();
  let w0 = innerWidth;
  addEventListener('resize', () => { if (innerWidth === w0) return; w0 = innerWidth; if (offen) zu(-1, true); if (aktiv()) geometrie(); }, { passive: true });
  if (MQ.addEventListener) MQ.addEventListener('change', anwenden); else if (MQ.addListener) MQ.addListener(anwenden);
  gebaut = true;
  anwenden();
}

/* Geometrie: Radius aus der Breite, Ziele auf dem Bogen, Skala und Keil als SVG */
function geometrie() {
  const vw = document.documentElement.clientWidth || innerWidth;
  const r = radius(vw);
  if (r === R) return;
  R = r; RI = radiusInnen(R);
  const n = tabs.length, D = 2 * R;
  bogen.style.setProperty('--r', R + 'px');
  bogen.style.setProperty('--zi', (RI - 46) + 'px');
  bogen.style.setProperty('--zl', '16px');
  ziele.forEach((z, k) => {
    const p = zielPos(k, n, R, RI), s = z.style;
    s.setProperty('--x', p.x.toFixed(1) + 'px'); s.setProperty('--y', p.y.toFixed(1) + 'px');
    /* zugeklappt sitzt jedes Ziel in der Nabe; gewählt hebt es sich 7 px nach aussen */
    s.setProperty('--dx', (R - p.x).toFixed(1) + 'px'); s.setProperty('--dy', (R - p.y).toFixed(1) + 'px');
    s.setProperty('--ox', (7 * Math.cos(p.th)).toFixed(1) + 'px'); s.setProperty('--oy', (-7 * Math.sin(p.th)).toFixed(1) + 'px');
    s.setProperty('--d', (k * 16) + 'ms');
  });
  /* Skala: 5°-Striche auf dem Rand, lange Striche an den Sektorgrenzen */
  const P = (rad, a) => [(R + rad * Math.cos(a)).toFixed(2), (R - rad * Math.sin(a)).toFixed(2)];
  let t = '';
  for (let g = 0; g <= 180; g += 5) {
    const a = g * Math.PI / 180, grenze = Math.abs((g / (180 / n)) - Math.round(g / (180 / n))) < 1e-6;
    const [x1, y1] = P(R - 3, a), [x2, y2] = P(R - (grenze ? 13 : 7), a);
    t += `<line class="${grenze ? 'g' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  skala.setAttribute('viewBox', `0 0 ${D} ${D}`);
  skala.innerHTML = `<circle class="ring" cx="${R}" cy="${R}" r="${RI - 38}"/>${t}`;
  /* Keil: ein Sektor nach oben, wird per rotate() auf das Ziel gedreht */
  const h = Math.PI / n / 2, r1 = HUB + 9, r2 = R - 16, a0 = Math.PI / 2 + h, a1 = Math.PI / 2 - h;
  const [ax, ay] = P(r1, a0), [bx, by] = P(r2, a0), [cx, cy] = P(r2, a1), [dx, dy] = P(r1, a1);
  const [ex, ey] = P(R - 2, a0 - 0.035), [fx, fy] = P(R - 2, a1 + 0.035);
  keil.setAttribute('viewBox', `0 0 ${D} ${D}`);
  keil.innerHTML = `<defs><radialGradient id="bg-keil-g" gradientUnits="userSpaceOnUse" cx="${R}" cy="${R}" r="${r2}"><stop offset="0" stop-opacity="0"/><stop offset=".45" stop-opacity=".02"/><stop offset="1" stop-opacity=".16"/></radialGradient></defs>`
    + `<path class="f" fill="url(#bg-keil-g)" d="M${ax} ${ay} L${bx} ${by} A${r2} ${r2} 0 0 1 ${cx} ${cy} L${dx} ${dy} A${r1} ${r1} 0 0 0 ${ax} ${ay}Z"/>`
    + `<path class="k" d="M${ex} ${ey} A${R - 2} ${R - 2} 0 0 1 ${fx} ${fy}"/>`;
}

/* ---------- Zustand ---------- */
function hierMarkieren() {
  const an = nav.querySelector('a.on');
  const key = an ? an.dataset.t : (document.body.dataset.tab || 'heute');
  aktivIdx = Math.max(0, tabs.findIndex(t => t.key === key));
  ziele.forEach((z, j) => { z.classList.toggle('hier', j === aktivIdx); if (j === aktivIdx) z.setAttribute('aria-current', 'page'); else z.removeAttribute('aria-current'); });
  strichI.style.width = (100 / tabs.length) + '%';
  strichI.style.transform = `translateX(${aktivIdx * 100}%)`;
  if (!zug) anzeigen(-1);
}
/* Anzeige im Zifferblatt: das Ziel unter dem Daumen (der Daumen verdeckt das Symbol) */
function anzeigen(s, art) {
  if (s >= 0) { anzeigeB.textContent = tabs[s].label; anzeigeS.textContent = 'Loslassen'; root.classList.add('hot'); return; }
  root.classList.remove('hot');
  if (art === 'halten') { anzeigeB.textContent = 'Leiste'; anzeigeS.textContent = 'Halten für die Leiste'; return; }
  anzeigeB.textContent = tabs[aktivIdx] ? tabs[aktivIdx].label : '';
  anzeigeS.textContent = art === 'zu' ? 'Loslassen schliesst' : 'Gleiten oder tippen';
}
function markiere(s) {
  if (s === markiert) return;
  if (markiert >= 0 && ziele[markiert]) ziele[markiert].classList.remove('hot');
  markiert = s;
  if (s >= 0) { ziele[s].classList.add('hot'); keil.style.transform = `rotate(${keilWinkel(s, tabs.length).toFixed(2)}deg)`; root.classList.add('keil'); }
  else root.classList.remove('keil');
  root.classList.toggle('mitte', s === -1);
  anzeigen(s, !zug || s >= 0 ? '' : zug.weit ? 'zu' : '');
}

function auf(perTaste) {
  if (offen) return;
  offen = true; offenSeit = Date.now();
  geometrie(); hierMarkieren(); markiere(-9);
  bogen.inert = false;
  root.classList.add('offen');
  griff.setAttribute('aria-expanded', 'true');
  if (perTaste && ziele[aktivIdx]) setTimeout(() => ziele[aktivIdx].focus(), 30);
}
function zu(k, sofort) {
  if (!offen) return;
  offen = false;
  const fokusDrin = root.contains(document.activeElement);
  halteAbbruch();
  if (zug) { fensterLos(); zug = null; }
  root.classList.remove('offen', 'zieht', 'drueckt', 'halten', 'mitte', 'keil', 'hot');
  root.classList.toggle('still', !!sofort);
  if (k >= 0 && ziele[k]) ziele[k].classList.add('gewaehlt');
  griff.setAttribute('aria-expanded', 'false');
  bogen.inert = true;
  if (fokusDrin) griff.focus({ preventScroll: true });
  setTimeout(() => { if (offen) return; ziele.forEach(z => z.classList.remove('hot', 'gewaehlt')); markiert = -9; root.classList.remove('still'); }, 340);
}
/* Ziel wählen: derselbe Weg wie die Leiste (Klick auf den Eintrag setzt den Hash und lässt die App umschalten) */
function waehle(k) {
  const t = tabs[k];
  if (!t) return;
  zu(k);
  t.a.click();
}

/* ---------- Die Geste ---------- */
function mitte() { const a = anker.getBoundingClientRect(); return { x: a.left, y: a.top }; }
const wahl = (x, y, z) => wahlRechnung(x, y, z.cx, z.cy, tabs.length);

function start(e, herkunft) {
  if (zug || !aktiv()) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  zuletztPointer = Date.now();
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* iOS fängt Touch ohnehin */ }
  const neu = !offen;
  if (neu) auf(false);
  const m = mitte(), t = performance.now();
  zug = { id: e.pointerId, herkunft: neu ? 'griff' : herkunft, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, cx: m.x, cy: m.y, weit: false, sel: -9, spur: [[e.clientX, e.clientY, t]], neu, sx: e.clientX, sy: e.clientY, still: t, besucht: false };
  zug.sel = wahl(e.clientX, e.clientY, zug);
  zug.d0 = Math.hypot(e.clientX - m.x, m.y - e.clientY);
  root.classList.add('drueckt');
  if (zug.herkunft === 'bogen') markiere(zug.sel >= 0 ? zug.sel : (zug.sel === -1 ? -1 : -9));   // schon das Antippen zeigt das Ziel
  addEventListener('pointermove', bewegen, { passive: true });
  addEventListener('pointerup', ende, { passive: true });
  addEventListener('pointercancel', abbruch, { passive: true });
  if (neu) {
    halteT1 = setTimeout(() => { if (zug && !zug.weit) { root.classList.add('halten'); anzeigen(-1, 'halten'); } }, RING_AB);
    halteT2 = setTimeout(() => { if (!zug || zug.weit) return; zug.erledigt = true; setStil('leiste', 'Tab-Leiste an · lange auf die Leiste drücken holt den Bogen zurück'); }, HALTEN_MS);
  }
}
function fensterLos() { removeEventListener('pointermove', bewegen); removeEventListener('pointerup', ende); removeEventListener('pointercancel', abbruch); }
function halteAbbruch() {
  clearTimeout(halteT1); clearTimeout(halteT2);
  if (root && root.classList.contains('halten')) { root.classList.remove('halten'); if (!zug || !zug.weit) anzeigen(-1); }
}
function bewegen(e) {
  const z = zug;
  if (!z || e.pointerId !== z.id) return;
  const x = e.clientX, y = e.clientY, t = performance.now();
  z.x = x; z.y = y;
  z.spur.push([x, y, t]); if (z.spur.length > 8) z.spur.shift();
  if (Math.hypot(x - z.sx, y - z.sy) > 6) { z.sx = x; z.sy = y; z.still = t; }
  if (!z.weit && Math.hypot(x - z.x0, y - z.y0) > 10) { z.weit = true; halteAbbruch(); root.classList.add('zieht'); }
  if (!z.weit) return;
  /* der Zeiger folgt dem Daumen: das Einzige, was pro Bewegung geschrieben wird */
  zeiger.style.transform = `rotate(${zeigerWinkel(x, y, z.cx, z.cy).toFixed(1)}deg)`;
  const s = wahl(x, y, z);
  if (s !== z.sel) { z.sel = s; if (s >= 0) z.besucht = true; markiere(s); }
}
function abbruch(e) {
  if (!zug || e.pointerId !== zug.id) return;
  fensterLos(); halteAbbruch(); zug = null;     // iOS hat die Berührung übernommen: offen lassen, nichts wählen
  root.classList.remove('drueckt', 'zieht', 'mitte');
  markiere(-9);
}
function ende(e) {
  const z = zug;
  if (!z || e.pointerId !== z.id) return;
  fensterLos(); halteAbbruch(); zug = null;
  zuletztPointer = Date.now();
  root.classList.remove('drueckt', 'zieht', 'mitte');
  const t = performance.now();
  if (z.weit && isFinite(e.clientX)) {          // der Loslass-Punkt zählt mit (iOS meldet ihn oft ohne eigenes pointermove)
    z.x = e.clientX; z.y = e.clientY; z.spur.push([z.x, z.y, t]);
    if (Math.hypot(z.x - z.sx, z.y - z.sy) > 6) z.still = t;
    const s = wahl(z.x, z.y, z);
    if (s !== z.sel) { z.sel = s; if (s >= 0) z.besucht = true; }
  }
  const erg = loslassen({ sel: z.sel, weit: z.weit, herkunft: z.herkunft, d0: z.d0, R, spur: z.spur, still: z.still, t, hoch: z.y0 - z.y, quer: Math.abs(z.x - z.x0), besucht: z.besucht, erledigt: !!z.erledigt });
  if (erg.aktion === 'waehle') waehle(erg.k);
  else if (erg.aktion === 'zu') zu(-1);
  else if (erg.aktion === 'offen') markiere(-9);
}

/* ---------- Tastatur ---------- */
function taste(e) {
  if (!offen) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); zu(-1); return; }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const i = ziele.indexOf(document.activeElement);
    const j = i < 0 ? aktivIdx : (i + (e.key === 'ArrowRight' ? 1 : -1) + ziele.length) % ziele.length;
    ziele[j].focus(); e.preventDefault(); e.stopImmediatePropagation();
  }
}

/* ---------- Leiste zu Bogen: 1,5 s auf die Tab-Leiste drücken ---------- */
function leisteHalten() {
  let id = null, x0 = 0, y0 = 0, t = 0;
  const los = () => { clearTimeout(t); id = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', los); removeEventListener('pointercancel', los); };
  const mv = e => { if (e.pointerId === id && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) los(); };
  nav.addEventListener('pointerdown', e => {
    if (!gebaut || !telefon() || stil() !== 'leiste' || id != null) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY;
    addEventListener('pointermove', mv, { passive: true }); addEventListener('pointerup', los, { passive: true }); addEventListener('pointercancel', los, { passive: true });
    t = setTimeout(() => {
      los();
      const sperre = ev => { ev.stopPropagation(); ev.preventDefault(); };   // der Eintrag unter dem Finger soll danach nicht auch noch wechseln
      addEventListener('click', sperre, true);
      setTimeout(() => removeEventListener('click', sperre, true), 900);
      setStil('bogen', 'Bogen an · Strich unten hochwischen');
    }, HALTEN_MS);
  }, { passive: true });
}

function toast(text) {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'bg-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
  toastEl.textContent = text; toastEl.classList.add('an');
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('an'), 3400);
}

export function startBogen() {
  try { bauen(); } catch (e) { document.documentElement.removeAttribute('data-nav'); }   // ohne Bogen bleibt die Leiste: nie die Navigation verlieren
}
export const bogenStatus = { stil, aktiv, offen: () => offen };
