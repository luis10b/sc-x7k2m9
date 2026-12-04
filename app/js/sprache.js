// Deutsch oder Französisch. Die App ist auf Deutsch geschrieben; bei Französisch wird beim Anzeigen übersetzt
// (Wörterbuch js/sprache-fr.js, Logik js/sprache-core.js). So braucht keine Seite eigenen Übersetzungs-Code.
// Die Wahl gilt pro Gerät und bleibt auch nach dem Abmelden.
import { baueUebersetzer } from './sprache-core.js';

const KEY = 'app.sprache';
export const SPRACHEN = { de: 'Deutsch', fr: 'Français' };
export function sprache() {
  try { const v = localStorage.getItem(KEY); if (v === 'de' || v === 'fr') return v; } catch (e) { /* privat */ }
  return typeof navigator !== 'undefined' && /^fr/i.test(navigator.language || '') ? 'fr' : 'de';
}

/** Zwei Knöpfe «DE | FR». data-nt = wird selbst nie übersetzt. */
export const sprachwahl = (klasse = '') => `<div class="sprachwahl ${klasse}" role="group" aria-label="Sprache / Langue" data-nt>${Object.keys(SPRACHEN).map(k => `<button type="button" data-sprache="${k}" class="${sprache() === k ? 'on' : ''}" aria-pressed="${sprache() === k}" title="${SPRACHEN[k]}">${k.toUpperCase()}</button>`).join('')}</div>`;

// ------------------------------------------------------------ Übersetzen der Anzeige
const ATTRIBUTE = ['placeholder', 'aria-label', 'title', 'alt'];
const TASTE = { K: 'R', D: 'D', T: 'T', L: 'F', S: 'C' };   // Figurenbuchstaben auf den Eingabetasten
const geschrieben = new WeakMap();
let u = null;

const gesperrt = el => !!(el && el.closest('script,style,textarea,[data-nt]'));
function textKnoten(n) {
  const wert = n.nodeValue, el = n.parentElement;
  if (!el || geschrieben.get(n) === wert || gesperrt(el) || !wert.trim()) return;
  const taste = TASTE[wert] && el.closest('[data-bp-t],[data-ob="taste"]');
  const neu = taste ? TASTE[wert] : u(wert);
  geschrieben.set(n, neu ?? wert);
  if (neu != null && neu !== wert) n.nodeValue = neu;
}
function attribute(el) {
  if (gesperrt(el)) return;
  for (const a of ATTRIBUTE) {
    const wert = el.getAttribute(a);
    if (!wert) continue;
    const neu = u(wert);
    if (neu != null && neu !== wert) el.setAttribute(a, neu);
  }
}
function baum(wurzel) {
  if (wurzel.nodeType === 3) { textKnoten(wurzel); return; }
  if (wurzel.nodeType !== 1) return;
  attribute(wurzel);
  const lauf = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = lauf.nextNode(); n; n = lauf.nextNode()) { if (n.nodeType === 3) textKnoten(n); else attribute(n); }
}

// Vorlesen: erst der ganze Satz, sonst Wort für Wort (Figuren, Zahlen)
const WOERTER = { König: 'roi', Dame: 'dame', Turm: 'tour', Läufer: 'fou', Springer: 'cavalier', Bauer: 'pion', schlägt: 'prend', Schach: 'échec', Schachmatt: 'échec et mat', Weiss: 'blancs', Schwarz: 'noirs',
  eins: 'un', zwei: 'deux', drei: 'trois', vier: 'quatre', fünf: 'cinq', sechs: 'six', sieben: 'sept', acht: 'huit' };
const gesprochen = text => u(text) ?? String(text).replace(/[A-Za-zÄÖÜäöü]+/g, w => WOERTER[w] || w);

function sprechenAufFranzoesisch() {
  if (typeof speechSynthesis === 'undefined' || !speechSynthesis.speak) return;
  const echt = speechSynthesis.speak.bind(speechSynthesis);
  try {
    speechSynthesis.speak = a => {
      if (a && a.text) {
        a.text = gesprochen(a.text); a.lang = 'fr-FR';
        const stimme = speechSynthesis.getVoices().find(v => /^fr/i.test(v.lang));
        if (stimme) a.voice = stimme; else if (a.voice) a.voice = null;
      }
      echt(a);
    };
  } catch (e) { /* dann bleibt die Stimme deutsch */ }
}

/** Am Anfang einmal aufrufen. Bei Deutsch passiert nichts. */
export async function spracheStart() {
  if (typeof document === 'undefined') return;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sprache]');
    if (!b || b.dataset.sprache === sprache()) return;
    try { localStorage.setItem(KEY, b.dataset.sprache); } catch (err) { return; }
    location.reload();
  });
  if (sprache() !== 'fr') return;
  document.documentElement.lang = 'fr';
  for (const f of ['toLocaleDateString', 'toLocaleString', 'toLocaleTimeString']) {   // Daten auf Französisch
    const echt = Date.prototype[f];
    Date.prototype[f] = function (ort, o) { return echt.call(this, ort === 'de-CH' ? 'fr-CH' : ort, o); };
  }
  const { default: woerter } = await import('./sprache-fr.js');
  u = baueUebersetzer(woerter);
  const frage = window.confirm.bind(window);
  window.confirm = text => frage(u(text) ?? text);
  sprechenAufFranzoesisch();
  baum(document.body);
  new MutationObserver(aenderungen => {
    for (const a of aenderungen) {
      if (a.type === 'characterData') textKnoten(a.target);
      else if (a.type === 'attributes') attribute(a.target);
      else a.addedNodes.forEach(baum);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTE });
}
