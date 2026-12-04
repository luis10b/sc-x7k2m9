// Blind gegen Freunde: Ansage (mit Vorlesen) und die Eingaben «Liste», «Brett», «Tasten» wie beim Spiel gegen den Computer.
// Schreibweise, Ansage und Auswertung der Tasten kommen aus der Blindpartie (blind/brett-blindpartie.js).
import { ladeBlindModule } from './blind-legacy.js';
import { sprache } from './sprache.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const EINGABEN = [['knoepfe', 'Liste'], ['brett', 'Brett'], ['tasten', 'Tasten']];
const lies = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const merke = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* gilt dann nur jetzt */ } };

let H = null;                        // Helfer der Blindpartie, sobald geladen
let neu = () => {}, spiele = () => {};
let art = lies('sc.blind.eingabe', 'brett'), ton = lies('sc.blind.ton', 'an') === 'an';
let puffer = '', hinweis = '', stand = null, moegliche = [], gesagt = '';

/** rerender zeichnet die Seite, zug(von, nach, umwandlung) spielt einen eigenen Zug. */
export function startOnlineBlind(rerender, zug) { neu = rerender; spiele = zug; }
export const blindEingabe = () => (H ? art : 'brett');
export function blindZuruecksetzen() { puffer = ''; hinweis = ''; }

function sprich(text) {
  if (!ton || !text || typeof speechSynthesis === 'undefined') return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); } catch (e) { /* ohne Stimme */ }
}
function lade() { if (!H) ladeBlindModule().then(m => { H = m.BrettBlindpartie._intern; neu(); }).catch(() => {}); }

/** Ein neuer Zug des Gegners wird einmal vorgelesen. */
export function blindAnsagen(partieId, zuege, letzter, vomGegner) {
  const marke = partieId + ':' + zuege;
  if (!H || !letzter || marke === gesagt) return;
  gesagt = marke;
  if (vomGegner) sprich(H.ansage(letzter));
}

/**
 * Die Teile der Blind-Ansicht. s: Stand aus online-spiel-core, namen: {w, b}, dran: darf ich jetzt ziehen?
 * ansage = grosse Karte oben, wahl = Umschalter für die Eingabe, feld = Liste oder Tasten (leer bei «Brett»).
 */
export function blindTeile({ id, s, namen, dran }) {
  lade();
  const verlauf = s.brett.history({ verbose: true }), letzter = verlauf[verlauf.length - 1] || null;
  if (stand !== id + ':' + verlauf.length) { stand = id + ':' + verlauf.length; puffer = ''; hinweis = ''; }
  moegliche = dran ? s.brett.moves({ verbose: true }) : [];
  blindAnsagen(id, verlauf.length, letzter, !!letzter && letzter.color !== s.farbe);
  const wer = letzter ? `${letzter.color === s.farbe ? 'Du' : namen[letzter.color]} · ${letzter.color === 'w' ? 'Weiss' : 'Schwarz'}` : `Du hast ${s.farbe === 'w' ? 'Weiss' : 'Schwarz'}`;
  const gross = letzter ? (H ? H.anzeige(letzter.san) : letzter.san) : dran ? 'Dein Zug' : '…';
  const ansage = `<div class="ob-ansage"><button type="button" class="ob-text" data-ob="nochmal" aria-label="Letzten Zug nochmal vorlesen"><small>${esc(wer)}</small><b>${esc(gross)}</b><span>${esc(letzter && H ? H.ansage(letzter) : letzter ? '' : 'Die Partie beginnt.')}</span></button>
    <button type="button" class="ob-ton${ton ? ' an' : ''}" data-ob="ton" aria-pressed="${ton}">Vorlesen ${ton ? 'an' : 'aus'}</button></div>`;
  const wahl = `<div class="umschalter ob-wahl">${EINGABEN.map(([k, t]) => `<button type="button" data-ob="art" data-v="${k}" class="${blindEingabe() === k ? 'on' : ''}" aria-pressed="${blindEingabe() === k}"${H || k === 'brett' ? '' : ' disabled'}>${t}</button>`).join('')}</div>`;
  let feld = '';
  if (blindEingabe() === 'knoepfe') {
    const gruppen = H.gruppieren(moegliche);
    feld = `<div class="card ob-feld">${gruppen.length ? gruppen.map(g => `<div class="ob-gruppe"><span>${g.name}</span><div>${g.zuege.map(z => `<button type="button" data-ob="san" data-v="${esc(z.san)}">${esc(z.text)}</button>`).join('')}</div></div>`).join('') : '<p class="mute">Du bist gerade nicht am Zug.</p>'}</div>`;
  } else if (blindEingabe() === 'tasten') {
    const t = (k, text, kl = '') => `<button type="button" class="${kl}" data-ob="taste" data-v="${k}">${text || k}</button>`;
    feld = `<div class="card ob-feld"><div class="ob-anzeige" aria-live="polite">${hinweis ? esc(hinweis) : puffer ? esc(puffer) : '<span class="mute">Zug tippen</span>'}</div>
      <div class="ob-reihe">${['K', 'D', 'T', 'L', 'S'].map(k => t(k)).join('')}${t('x', '×')}</div>
      <div class="ob-reihe">${[...'abcdefgh'].map(k => t(k)).join('')}</div>
      <div class="ob-reihe">${[1, 2, 3, 4, 5, 6, 7, 8].map(k => t(String(k))).join('')}</div>
      <div class="ob-reihe">${t('0-0')}${t('0-0-0')}${t('Backspace', '⌫')}${t('Enter', 'Ziehen', 'los')}</div></div>`;
  }
  return { ansage, wahl, feld, letzter };
}

function zieheZug(m) { puffer = ''; hinweis = ''; spiele(m.from, m.to, m.promotion); }
function taste(k) {
  hinweis = '';
  if (k === 'Backspace') puffer = puffer.slice(0, -1);
  else if (k === 'Enter') {
    if (!moegliche.length) hinweis = 'Du bist nicht am Zug.';
    else {
      const e = H.eingabeEnter(moegliche, H.normPuffer(puffer));
      if (e.art === 'zug') { zieheZug(e.zug); return; }
      hinweis = { leer: 'Zuerst einen Zug tippen.', unvollstaendig: 'Der Zug ist noch nicht ganz.', mehrdeutig: 'Zwei Figuren passen: Linie oder Reihe dazu.', illegal: `«${puffer}» ist nicht möglich.` }[e.art];
      puffer = '';
    }
  } else if (k === '0-0' || k === '0-0-0') puffer = k;
  else puffer = H.anhaengen(puffer, k).slice(0, 8);
  neu();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-ob]');
    if (!t) return;
    const a = t.dataset.ob, v = t.dataset.v;
    if (a === 'art') { art = v; merke('sc.blind.eingabe', v); blindZuruecksetzen(); neu(); }
    else if (a === 'ton') { ton = !ton; merke('sc.blind.ton', ton ? 'an' : 'aus'); neu(); if (ton) sprich('Vorlesen an'); }
    else if (a === 'nochmal') { const el = t.querySelector('span'); sprich(el && el.textContent); }
    else if (a === 'san') { const m = moegliche.find(x => x.san === v); if (m) zieheZug(m); }
    else if (a === 'taste' && H) taste(v);
  });
  // Am Laptop lässt sich der Zug auch direkt tippen
  document.addEventListener('keydown', e => {
    if (!H || e.metaKey || e.ctrlKey || e.altKey || !document.querySelector('#view .ob-anzeige') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    // Auf Französisch tippt man R, F, C für Roi, Fou, Cavalier: auf die deutschen Buchstaben abbilden
    const k = sprache() === 'fr' ? { R: 'K', F: 'L', C: 'S' }[e.key] || e.key : e.key;
    if (k === 'Enter' || k === 'Backspace') { e.preventDefault(); taste(k); }
    else if (H.zeichen(k) !== null) { e.preventDefault(); taste(k); }
  });
}
