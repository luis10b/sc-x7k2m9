// Bedienung wie bei Chess.com: Figur ziehen oder antippen, Premoves, Auswahl bei der Umwandlung, gleitende Züge.
// Kennt keine Übung: Jede Seite beschreibt über steuern(), was gerade geht. Gilt für alle Bretter mit data-zug.
import { figurSvg } from './blind-brett.js';
import { brauchtUmwandlung } from './brett-logik.js';

const ZIEH_AB = 6;   // Pixel, ab denen aus einem Tippen ein Ziehen wird
const quellen = [];   // mehrere Seiten können ein Brett bedienen (Lernen, Spielen); zuständig ist, wer etwas zurückgibt
const holen = () => { for (const q of quellen) { const k = q(); if (k) return k; } return null; };
let zug = null, wahlFenster = null;

/** Feld, von dem gerade gezogen wird (dort wird die Figur blass gezeichnet). */
export const zieht = () => (zug && zug.gezogen ? zug.von : null);

const feldBei = (x, y) => { const e = document.elementFromPoint(x, y); return e ? e.closest('.bl-brett[data-zug] [data-sq]') : null; };

/** k: {figuren, farbe, wahl, waehle(sq|null), ziele(von), ziehen(von, nach, umw, gezogen), dran, vorLoeschen(), neu()} */
function tippen(k, sq) {
  const p = k.figuren[sq];
  if (k.wahl && k.wahl !== sq && k.ziele(k.wahl).includes(sq)) { versuchen(k, k.wahl, sq, false); return false; }
  if (p && p.c === k.farbe) { const war = k.wahl === sq; k.waehle(sq); k.neu(); return { war }; }
  k.waehle(null);
  if (!k.dran) k.vorLoeschen();   // anderswo antippen bricht Premoves ab
  k.neu();
  return false;
}
/** Tastatur-Bedienung (Enter auf einem Feld). */
export function tippeFeld(sq) { const k = holen(); if (k) { const r = tippen(k, sq); if (r && r.war) { k.waehle(null); k.neu(); } } }

function versuchen(k, von, nach, gezogen) {
  const fertig = umw => { const j = holen(); if (j) j.ziehen(von, nach, umw, gezogen); };
  if (brauchtUmwandlung(k.figuren, von, nach) && k.dran) umwandlung(nach, k.farbe, fertig);
  else fertig(undefined);   // Premove-Umwandlung wird immer eine Dame
}

/** Auswahlspalte am Zielfeld: Dame, Springer, Turm, Läufer. Daneben tippen bricht ab. */
function umwandlung(nach, farbe, fertig) {
  schliessen();
  const q = document.querySelector(`.bl-brett[data-zug] [data-sq="${nach}"]`);
  if (!q) return fertig('q');
  const r = q.getBoundingClientRect(), nachUnten = r.top < window.innerHeight / 2;
  const el = document.createElement('div');
  el.className = 'zug-umw';
  el.innerHTML = `<div style="left:${r.left}px;width:${r.width}px;top:${nachUnten ? r.top : r.bottom - 4 * r.height}px;flex-direction:${nachUnten ? 'column' : 'column-reverse'}">
    ${[['q', 'Dame'], ['n', 'Springer'], ['r', 'Turm'], ['b', 'Läufer']].map(([t, n]) => `<button type="button" data-umw="${t}" aria-label="${n}" style="height:${r.height}px">${figurSvg(t, farbe)}</button>`).join('')}</div>`;
  el.addEventListener('click', ev => {
    const b = ev.target.closest('[data-umw]');
    schliessen();
    if (b) fertig(b.dataset.umw); else { const k = holen(); if (k) { k.waehle(null); k.neu(); } }
  });
  document.body.appendChild(el);
  wahlFenster = el;
}
export function schliessen() { if (wahlFenster) { wahlFenster.remove(); wahlFenster = null; } }

/** Lässt die Figur vom Startfeld auf ihr neues Feld gleiten (nach dem Neuzeichnen aufrufen). */
export function gleiten(von, nach) {
  const a = document.querySelector(`.bl-brett [data-sq="${von}"]`), b = document.querySelector(`.bl-brett [data-sq="${nach}"]`);
  const fig = b && b.querySelector('.ch-pc');
  if (!a || !fig || !fig.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  b.style.overflow = 'visible'; b.style.zIndex = '4';
  fig.animate([{ transform: `translate(${ra.left - rb.left}px, ${ra.top - rb.top}px)` }, { transform: 'translate(0, 0)' }], { duration: 180, easing: 'ease-out' })
    .finished.finally(() => { b.style.overflow = ''; b.style.zIndex = ''; }).catch(() => {});
}

function aufraeumen() {
  if (!zug) return;
  if (zug.geist) zug.geist.remove();
  document.querySelectorAll('.bl-f.hover').forEach(f => f.classList.remove('hover'));
  zug = null;
}

export function steuern(holeKontext) {
  quellen.push(holeKontext);
  if (quellen.length > 1) return;   // die Ereignisse hängen schon
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    const q = e.target.closest && e.target.closest('.bl-brett[data-zug] [data-sq]');
    const k = q && holen();
    if (!k) return;
    e.preventDefault();
    if (q.hasPointerCapture && q.hasPointerCapture(e.pointerId)) q.releasePointerCapture(e.pointerId);
    aufraeumen();
    const sq = q.dataset.sq, r = q.getBoundingClientRect();
    const t = tippen(k, sq);
    if (t) zug = { von: sq, id: e.pointerId, x: e.clientX, y: e.clientY, groesse: r.width, touch: e.pointerType === 'touch', gezogen: false, war: t.war, geist: null };
  });
  document.addEventListener('pointermove', e => {
    if (!zug || e.pointerId !== zug.id) return;
    if (!zug.gezogen) {
      if (Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < ZIEH_AB) return;
      const k = holen(), p = k && k.figuren[zug.von];
      if (!p) return aufraeumen();
      zug.gezogen = true;
      zug.geist = document.createElement('div');
      zug.geist.className = 'zug-geist';
      zug.geist.innerHTML = figurSvg(p.t, p.c);
      document.body.appendChild(zug.geist);
      k.neu();
    }
    e.preventDefault();
    const g = zug.groesse * (zug.touch ? 1.7 : 1.15);   // am Handy grösser und über dem Finger
    Object.assign(zug.geist.style, { width: g + 'px', height: g + 'px', left: (e.clientX - g / 2) + 'px', top: (e.clientY - g * (zug.touch ? 0.95 : 0.55)) + 'px' });
    const ziel = feldBei(e.clientX, e.clientY);
    document.querySelectorAll('.bl-f.hover').forEach(f => { if (f !== ziel) f.classList.remove('hover'); });
    if (ziel) ziel.classList.add('hover');
  }, { passive: false });
  document.addEventListener('pointerup', e => {
    if (!zug || e.pointerId !== zug.id) return;
    const { von, gezogen, war } = zug, ziel = feldBei(e.clientX, e.clientY);
    aufraeumen();
    const k = holen();
    if (!k) return;
    const sq = ziel && ziel.dataset.sq;
    if (gezogen) {
      if (sq && sq !== von && k.ziele(von).includes(sq)) versuchen(k, von, sq, true);
      else { if (sq !== von) k.waehle(null); k.neu(); }   // zurück aufs Startfeld = Auswahl bleibt
    } else if (war) { k.waehle(null); k.neu(); }          // zweites Antippen hebt die Auswahl auf
  });
  document.addEventListener('pointercancel', e => { if (zug && e.pointerId === zug.id) { aufraeumen(); const k = holen(); if (k) k.neu(); } });
  window.addEventListener('hashchange', () => { aufraeumen(); schliessen(); });
}
