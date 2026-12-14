// Blind-Reiter: Menü mit Etappen (Kurs, 64 Schritte), Leiter (29 Levels) und freier Blindpartie.
// Kurs: js/blind-kurs.js. Leiter und Blindpartie: Cockpit-Module in blind/, geladen über js/blind-legacy.js.
import { ladeBlindModule } from './blind-legacy.js';
import { nachOben } from './seite.js';
import { startKurs, kursHtml, kursKlick, kursStand } from './blind-kurs.js';
import { startAnalyse } from './blind-analyse.js';
import { startEroeff, eroeffHtml, eroeffKlick, eroeffZurueck, eroeffStand } from './blind-eroeffnung.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

let neuZeichnen = () => {};
let schirm = 'menue';                              // 'menue' | 'kurs' | 'eroeff'

export function startBlind(rerender) { neuZeichnen = rerender; startKurs(rerender); startEroeff(rerender); startAnalyse(rerender); }

function menue() {
  return `<p class="sp-zurueck"><a class="fr-zurueck" href="#lernen">‹ Lernen</a></p><h1>Blind</h1><p class="sub">Schach ohne Brett: erst Felder, dann Stellungen, dann eine ganze Partie.</p>
  <div class="card"><b>Etappen</b><p class="mute small" style="margin:4px 0 12px">8 Etappen mit 64 Schritten, vom Feldnamen bis zur ganzen Partie. ${esc(kursStand())}</p>
    <button class="bigbtn" data-bl="kurs-auf">Zum Kurs</button></div>
  <div class="card"><b>Eröffnungen blind</b><p class="mute small" style="margin:4px 0 12px">Linien und Meisterpartien ohne Brett: erst hören, dann nachspielen. ${eroeffStand().n} von ${eroeffStand().gesamt} geübt.</p>
    <button class="bigbtn" data-bl="eroeff-auf">Eröffnungen üben</button></div>
  <h2>Leiter</h2><div id="bl-leiter"><span class="mute small">Lädt …</span></div>
  <div class="card"><b>Freie Blindpartie</b><p class="mute small" style="margin:4px 0 12px">Eine ganze Partie gegen Stockfish, ohne Brett: Gegner, Farbe und Eingabe stellst du selbst ein.</p>
    <button class="bigbtn" data-bl="partie">Partie einrichten</button></div>`;
}

/** Leiter (29 Levels) aus dem Cockpit in die Seite malen; die Level-Fenster öffnen sich darüber. */
function fuelleLeiter() {
  ladeBlindModule().then(m => {
    const h = document.getElementById('bl-leiter');
    if (h) m.BrettUebungen.malen(h, { blindpartie: o => m.BrettBlindpartie.oeffne(o || {}) });
  }).catch(e => { const h = document.getElementById('bl-leiter'); if (h) h.innerHTML = `<span class="mute small">${esc(e.message)}</span>`; });
}

export function viewBlind() {
  try {
    if (schirm === 'kurs') return kursHtml();
    if (schirm === 'eroeff') return eroeffHtml();
    setTimeout(fuelleLeiter, 0);
    return menue();
  } catch (e) { return `<div class="card warn">Blind-Fehler: ${esc(e.message)}</div>`; }
}

document.addEventListener('click', e => {
  const be = e.target.closest && e.target.closest('[data-be]');
  if (be && schirm === 'eroeff') {
    if (be.tagName === 'A') e.preventDefault();
    if (be.dataset.be === 'menue') { eroeffZurueck(); schirm = 'menue'; nachOben(); neuZeichnen(); return; }
    if (eroeffKlick(be)) neuZeichnen();
    return;
  }
  const t = e.target.closest && e.target.closest('[data-bl]');
  if (!t) return;
  const a = t.dataset.bl;
  if (t.tagName === 'A') e.preventDefault();
  if (a === 'kurs-auf') { schirm = 'kurs'; if (location.hash !== '#blind') { location.hash = '#blind'; return; } neuZeichnen(); return; }
  if (a === 'eroeff-auf') { schirm = 'eroeff'; if (location.hash !== '#blind') { location.hash = '#blind'; return; } nachOben(); neuZeichnen(); return; }
  if (a === 'menue') { schirm = 'menue'; if (location.hash !== '#blind') { location.hash = '#blind'; return; } neuZeichnen(); return; }
  if (a === 'partie') { ladeBlindModule().then(m => m.BrettBlindpartie.oeffne({})); return; }
  if (schirm === 'kurs' && kursKlick(t, e)) neuZeichnen();
});
