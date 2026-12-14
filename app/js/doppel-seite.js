// Spielen → Doppelgänger: erstellen, auswählen, gegen ihn spielen. Rechnung in js/doppel-core.js, Laden in js/doppel.js.
import * as Dp from './doppel.js';
import { figurSvg } from './blind-brett.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const E = { user: '', offen: null, lauft: null, fehler: '', erste: {}, freunde: undefined, netzFehler: false, geholt: 0, vonFreund: false };
let holeFreunde = async () => null;
/** main.js sagt, woher die Freunde kommen (Konto). */
export const setzeFreunde = fn => { holeFreunde = fn; };

const kennung = user => 'cc:' + String(user).trim().toLowerCase();

/** Alle Freunde stehen immer da: schon gelernt, noch zu lernen oder ohne Chess.com-Name. */
function freundeHtml(alle, offen) {
  const hinweis = t => `<p class="mute small">${t}</p>`;
  let h = '<h2>Deine Freunde</h2>';
  if (E.netzFehler) return h + hinweis('Deine Freunde sind gerade nicht erreichbar.');
  if (E.freunde === undefined) return h + hinweis('Lade …');
  if (E.freunde === null) return h + hinweis('Mit einem Konto stehen hier deine Freunde.');
  if (!E.freunde.length) return h + hinweis('Noch keine Freunde. Füge sie unter «Freunde» hinzu.');
  const zeile = f => {
    const d = f.cc ? alle.find(x => x.id === kennung(f.cc)) : null;
    const an = d && offen && d.id === offen.id;
    return `<button type="button" class="dp-freund${an ? ' on' : ''}" data-dp="freund" data-u="${esc(f.cc)}"${!f.cc || E.lauft ? ' disabled' : ''} aria-pressed="${!!an}">
      <span class="m"><b>${esc(f.name)}</b><span class="mute small">${f.cc ? `Chess.com · ${esc(f.cc)}` : 'noch kein Chess.com-Name'}</span></span>
      ${f.cc ? `<span class="mute small">${d ? `etwa ${d.elo}` : 'Antippen zum Lernen'}</span><span class="mute">›</span>` : ''}</button>`;
  };
  return h + `<div class="dp-freunde">${E.freunde.map(zeile).join('')}</div>` + (E.vonFreund ? standHtml() : '');
}

/** Fortschritt oder Fehler beim Lernen: dort, wo getippt wurde. */
function standHtml() {
  let h = '';
  if (E.lauft) h += `<div class="prog"><i id="dp-balken" style="width:${Math.round(100 * E.lauft.anteil)}%"></i></div><p class="mute small" id="dp-text">${esc(E.lauft.text)}</p>`;
  if (E.fehler) h += `<div class="err-msg">${esc(E.fehler)}</div>`;
  return h;
}

export function doppelHtml(ablage, wahl, zeiten, neu) {
  if (Date.now() - E.geholt > 30000) {
    E.geholt = Date.now();
    holeFreunde().then(x => { if (E.netzFehler || JSON.stringify(x) !== JSON.stringify(E.freunde)) { E.netzFehler = false; E.freunde = x; neu(); } })
      .catch(() => { if (!E.netzFehler && !E.freunde) { E.netzFehler = true; neu(); } });
  }
  const alle = Dp.liste(ablage);
  const offen = alle.find(d => d.id === E.offen) || alle[0] || null;
  if (offen && !E.erste[offen.id]) { E.erste[offen.id] = []; Dp.liebsteErste(offen).then(x => { E.erste[offen.id] = x; neu(); }); }
  const seg = (k, werte) => `<div class="umschalter">${werte.map(([v, n]) => `<button type="button" data-sp="wahl" data-k="${k}" data-v="${v}" class="${wahl[k] === v ? 'on' : ''}" aria-pressed="${wahl[k] === v}">${n}</button>`).join('')}</div>`;
  let h = `<p class="sp-zurueck"><button type="button" class="fr-zurueck" data-sp="menue">‹ Spielen</button></p>
    <h1>Doppelgänger</h1><p class="sub">Ein Bot, der wie dein Kollege spielt: seine Eröffnungen, seine Stärke, seine Fehler.</p>`;
  h += freundeHtml(alle, offen);
  const freund = d => (E.freunde || []).find(f => f.cc && kennung(f.cc) === d.id);
  if (offen) {
    const erste = E.erste[offen.id];
    h += `<div class="card dp-karte"><span class="dp-bild">${figurSvg('n', 'w')}</span><b>${esc(freund(offen)?.name || offen.name)}</b>
      <span class="mute small">Chess.com · etwa ${offen.elo}</span><span class="mute small">gelernt aus ${offen.partien} Partien</span>
      <div class="dp-zahlen"><div><b>${erste && erste.length ? esc(erste.join(', ')) : '–'}</b><small>erster Zug mit Weiss</small></div>
        <div><b>${offen.treffer != null ? offen.treffer + ' %' : '–'}</b><small>Eröffnungszüge vorausgesagt</small></div></div></div>
      <h2>Deine Farbe</h2>${seg('farbe', [['w', 'Weiss'], ['z', 'Zufall'], ['b', 'Schwarz']])}
      <h2>Bedenkzeit</h2>${seg('zeit', zeiten.map(z => [z.id, z.name]))}
      <button type="button" class="bigbtn" data-dp="spielen" data-id="${esc(offen.id)}">Gegen ${esc(freund(offen)?.name || offen.name)} spielen</button>
      <p class="dp-links"><button type="button" class="fr-link" data-dp="erneuern" data-id="${esc(offen.id)}">Neu lernen</button>
        <button type="button" class="fr-link" data-dp="loeschen" data-id="${esc(offen.id)}">Löschen</button></p>`;
  }
  const andere = alle.filter(d => !freund(d));
  h += `<h2>Gegen andere</h2><div class="card">
    ${andere.length ? `<div class="dp-liste">${andere.map(d => `<button type="button" class="chip${offen && d.id === offen.id ? ' on' : ''}" data-dp="zeig" data-id="${esc(d.id)}">${esc(d.name)}</button>`).join('')}</div>` : ''}
    <input id="f-doppel" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Chess.com-Benutzername" value="${esc(E.user)}"${E.lauft ? ' disabled' : ''}>`;
  if (!E.lauft) h += `<button type="button" class="bigbtn" data-dp="erstellen">Doppelgänger erstellen</button>`;
  if (!E.vonFreund || !E.freunde?.length) h += standHtml();
  h += `<p class="mute small">Du brauchst nur den Benutzernamen. Das Lernen dauert etwa eine Minute, lass die App offen. Auch du selbst geht: So spielst du gegen dich.</p></div>`;
  return h;
}

async function erstellen(ablage, user, neu) {
  if (E.lauft) return;
  if (!user.trim()) { E.fehler = 'Gib einen Benutzernamen ein.'; neu(); return; }
  E.lauft = { text: 'Partien werden geholt …', anteil: 0.02 }; E.fehler = ''; neu();
  try {
    const d = await Dp.erstelle(user, (text, anteil) => {
      E.lauft = { text, anteil };
      const b = document.getElementById('dp-balken'), t = document.getElementById('dp-text');
      if (b) b.style.width = Math.round(100 * anteil) + '%';
      if (t) t.textContent = text;
    });
    Dp.sichere(ablage, d);
    delete E.erste[d.id];
    E.offen = d.id; E.user = '';
  } catch (e) { E.fehler = e.message; }
  E.lauft = null; neu();
}

/** Tipp auf der Seite. starte(id) beginnt die Partie. */
export function doppelKlick(t, ablage, neu, starte) {
  const a = t.dataset.dp, id = t.dataset.id;
  if (a === 'zeig') { E.offen = id; neu(); }
  else if (a === 'freund') {
    const { u } = t.dataset, da = Dp.finde(ablage, kennung(u));
    if (da) { E.offen = da.id; neu(); } else { E.vonFreund = true; erstellen(ablage, u, neu); }
  }
  else if (a === 'spielen') starte(id);
  else if (a === 'erstellen') { E.vonFreund = false; erstellen(ablage, E.user, neu); }
  else if (a === 'erneuern') { const d = Dp.finde(ablage, id); if (d) { E.vonFreund = false; erstellen(ablage, d.name, neu); } }
  else if (a === 'loeschen') {
    const d = Dp.finde(ablage, id);
    if (d && confirm('Diesen Doppelgänger löschen?')) { Dp.loesche(ablage, id); E.offen = null; neu(); }
  }
}
export const doppelTippt = wert => { E.user = wert; };
