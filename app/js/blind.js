// Blindschach-Reiter: Übungen (Farbe, Feld, Merken) und die Blindpartie gegen Stockfish. Alles lokal, ohne Server.
// Regeln: kein Brett, keine Koordinaten am Brett, Eingabe durch Antippen von «Von» und «Nach».
import { Engine } from './engine.js';
import * as c from './blind-core.js';

const KEY = 'sc.blind';
const lese = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const sichere = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* egal */ } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const GLYPHE = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const ARTEN = ['p', 'n', 'b', 'r', 'q', 'k'];

let neuZeichnen = () => {};
let st = lese();                                   // Bestwerte und Partien
const B = { schirm: 'menue', einst: { farbe: 'zufall', elo: 1320, ansage: true, blicke: true } };
let engine = null;
let zeiger = 0;                                    // zählt Neustarts, damit späte Engine-Antworten verworfen werden

export function startBlind(rerender) { neuZeichnen = rerender; }

// ------------------------------------------------------------ Brett
function brett({ figuren = null, wahl = null, umdrehen = false, klick = true, markiert = {} } = {}) {
  const reihen = umdrehen ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const linien = umdrehen ? [...c.FILES].reverse() : [...c.FILES];
  let h = `<div class="bl-brett${klick ? '' : ' stumm'}" role="group" aria-label="Brett">`;
  for (const r of reihen) for (const f of linien) {
    const sq = f + r, p = figuren && figuren[sq];
    const dunkel = c.feldFarbe(sq) === 'dunkel';
    h += `<button type="button" class="bl-f ${dunkel ? 'd' : 'l'}${wahl === sq ? ' sel' : ''}${markiert[sq] ? ' ' + markiert[sq] : ''}" data-bl="feld" data-sq="${sq}" aria-label="Feld"${klick ? '' : ' disabled'}>${p ? `<i class="${p.c}">${GLYPHE[p.t]}</i>` : ''}</button>`;
  }
  return h + '</div>';
}

function neuStartWerte() { zeiger++; if (engine) { engine.terminate(); engine = null; } B.uebung = null; B.partie = null; }

// ------------------------------------------------------------ Menü
function menue() {
  const a = st.farbe, t = st.feld, m = st.merken, pt = st.partien || [];
  const letzte = pt[0];
  return `<h1>Blind</h1><p class="sub">Schach ohne Brett: erst Felder, dann Stellungen, dann eine ganze Partie.</p>
  <div class="card"><b>Übungen</b>
    <div class="task" data-bl="start" data-art="farbe"><div class="t"><b>Hell oder dunkel?</b><span class="mute small">${a ? 'Bestwert ' + a.r + ' von 20 in ' + a.sek + ' s' : 'Ein Feld, hell oder dunkel, 20 Aufgaben'}</span></div><span class="go ghost">Los</span></div>
    <div class="task" data-bl="start" data-art="feld"><div class="t"><b>Feld antippen</b><span class="mute small">${t ? 'Bestwert ' + t.r + ' von 20 in ' + t.sek + ' s' : 'Ein Feldname, du tippst es auf dem leeren Brett'}</span></div><span class="go ghost">Los</span></div>
    <div class="task" data-bl="start" data-art="merken"><div class="t"><b>Stellung merken</b><span class="mute small">${m ? 'Bestwert ' + m.r + ' von ' + m.n + ' Figuren' : 'Wenige Figuren kurz sehen, dann das Brett leer: wo standen sie?'}</span></div><span class="go ghost">Los</span></div>
  </div>
  <div class="card"><b>Blindpartie</b><p class="mute small" style="margin:4px 0 12px">Eine ganze Partie gegen Stockfish, ohne Brett. Der Zug wird angesagt, du tippst Von und Nach auf dem leeren Brett.${letzte ? ` Zuletzt: ${esc(letzte.res)}, ${letzte.zuege} Züge, ${letzte.illegal} Fehlversuche.` : ''}</p>
    <button class="bigbtn" data-bl="partie-setup">Partie einrichten</button></div>`;
}

// ------------------------------------------------------------ Übungen
function uebungStart(art) {
  neuStartWerte();
  const u = { art, i: 0, richtig: 0, t0: Date.now(), n: 20, hinweis: '' };
  if (art === 'merken') { u.n = 5; u.anzahl = [3, 3, 4, 4, 5]; u.total = 0; u.gesamt = 0; merkRunde(u); }
  else u.sq = c.wahl(c.alleFelder());
  B.uebung = u; B.schirm = 'uebung';
}
function merkRunde(u) {
  u.figuren = c.merkAufgabe(u.anzahl[u.i]);
  u.phase = 'zeigen'; u.frage = 0; u.reihe = c.mische(u.figuren.map((_, i) => i)); u.treffer = 0;
  const id = zeiger;
  u.sek = 3 + u.figuren.length * 1.5;
  setTimeout(() => { if (id === zeiger && B.uebung === u && u.phase === 'zeigen') { u.phase = 'fragen'; neuZeichnen(); } }, u.sek * 1000);
}
function uebungAntwort(wert) {
  const u = B.uebung; if (!u) return;
  if (u.art === 'farbe' || u.art === 'feld') {
    const ok = u.art === 'farbe' ? c.feldFarbe(u.sq) === wert : u.sq === wert;
    if (ok) u.richtig++;
    u.hinweis = ok ? '' : (u.art === 'farbe' ? `${u.sq} war ${c.feldFarbe(u.sq)}.` : `Das war nicht ${u.sq}.`);
    u.i++;
    if (u.i >= u.n) return uebungEnde();
    u.sq = c.wahl(c.alleFelder().filter(f => f !== u.sq));
  } else if (u.art === 'merken' && u.phase === 'fragen') {
    const f = u.figuren[u.reihe[u.frage]];
    if (f.sq === wert) { u.treffer++; u.hinweis = ''; } else u.hinweis = `Falsch, sie stand auf ${f.sq}.`;
    u.frage++;
    if (u.frage >= u.figuren.length) {
      u.richtig += u.treffer; u.gesamt += u.figuren.length; u.i++;
      if (u.i >= u.n) return uebungEnde();
      merkRunde(u);
    }
  }
}
function uebungEnde() {
  const u = B.uebung; u.fertig = true;
  u.sek = Math.round((Date.now() - u.t0) / 1000);
  const art = u.art, neu = { r: u.richtig, sek: u.sek, n: art === 'merken' ? u.gesamt : u.n };
  const alt = st[art];
  const besser = !alt || neu.r / neu.n > alt.r / alt.n || (neu.r / neu.n === alt.r / alt.n && neu.sek < alt.sek);
  if (besser) { st[art] = neu; sichere(st); }
  u.neuerBestwert = besser;
}
function uebungHtml() {
  const u = B.uebung;
  const kopf = (titel) => `<div class="row"><button class="go ghost" data-bl="menue">‹ Zurück</button><span class="mute small">${esc(titel)}</span></div>`;
  if (u.fertig) {
    const n = u.art === 'merken' ? u.gesamt : u.n;
    return `${kopf('Fertig')}<div class="card" style="margin-top:12px"><div class="big">${u.richtig}<span class="mute" style="font-size:24px"> / ${n}</span></div>
      <p class="mute">${u.sek} Sekunden${u.neuerBestwert ? ' · neuer Bestwert' : ''}</p></div>
      <button class="bigbtn" data-bl="start" data-art="${u.art}">Nochmal</button><button class="bigbtn ghost" data-bl="menue">Zum Menü</button>`;
  }
  const fort = `<div class="prog"><i style="width:${Math.round(u.i / u.n * 100)}%"></i></div>`;
  const hinweis = u.hinweis ? `<p class="mute small" style="text-align:center;min-height:20px">${esc(u.hinweis)}</p>` : '<p style="min-height:20px"></p>';
  if (u.art === 'farbe') return `${kopf('Hell oder dunkel?')}${fort}<div class="card bl-frage"><span class="mute">Hell oder dunkel?</span><div class="bl-gross">${u.sq}</div></div>${hinweis}
    <div class="seg"><button data-bl="antwort" data-w="hell">Hell</button><button data-bl="antwort" data-w="dunkel">Dunkel</button></div>`;
  if (u.art === 'feld') return `${kopf('Feld antippen')}${fort}<div class="card bl-frage"><span class="mute">Tippe das Feld</span><div class="bl-gross">${u.sq}</div></div>${hinweis}${brett()}`;
  // merken
  const figuren = Object.fromEntries(u.figuren.map(f => [f.sq, { t: f.t, c: f.c }]));
  if (u.phase === 'zeigen') return `${kopf('Merken')}${fort}<p class="sub">Merke dir die Felder. Gleich ist das Brett leer.</p>${brett({ figuren, klick: false })}
    <button class="bigbtn ghost" data-bl="weiter">Bereit</button>`;
  const f = u.figuren[u.reihe[u.frage]];
  return `${kopf('Merken')}${fort}<div class="card bl-frage"><span class="mute">Wo stand</span><div class="bl-gross" style="font-size:34px">${c.FIG_NAME[f.t]} (${f.c === 'w' ? 'weiss' : 'schwarz'})</div></div>${hinweis}${brett()}`;
}

// ------------------------------------------------------------ Blindpartie
function partieSetup() {
  const e = B.einst;
  const seg = (feld, werte) => `<div class="seg">${werte.map(([w, t]) => `<button class="${e[feld] === w ? 'on' : ''}" data-bl="einst" data-f="${feld}" data-w="${w}">${t}</button>`).join('')}</div>`;
  return `<div class="row"><button class="go ghost" data-bl="menue">‹ Zurück</button><span class="mute small">Blindpartie</span></div>
    <h1 style="margin-top:14px">Partie einrichten</h1>
    <label>Deine Farbe</label>${seg('farbe', [['w', 'Weiss'], ['b', 'Schwarz'], ['zufall', 'Zufall']])}
    <label>Gegner<small>Stockfish mit begrenzter Spielstärke (ungefähre Elo)</small></label>${seg('elo', [[1320, '1320'], [1500, '1500'], [1700, '1700'], [1900, '1900']])}
    <label>Zug ansagen<small>Der Zug des Gegners wird vorgelesen (Ton am Gerät an)</small></label>${seg('ansage', [[true, 'An'], [false, 'Aus']])}
    <label>Brett zeigen<small>Ein Blick von 3 Sekunden, wird gezählt</small></label>${seg('blicke', [[true, 'Erlaubt'], [false, 'Nie']])}
    <button class="bigbtn" data-bl="partie-los">Partie starten</button>`;
}
async function partieStart() {
  neuStartWerte();
  const e = B.einst, farbe = e.farbe === 'zufall' ? (Math.random() < 0.5 ? 'w' : 'b') : e.farbe;
  const p = { chess: new c.Chess(), farbe, eigene: 0, illegal: 0, blicke: 0, fragen: 0, richtigeFragen: 0, unscharf: null, letzteEigen: '', letzteGegner: '', ansageText: '', wahl: null, hinweis: '', frage: null, peek: false, ende: null, denkt: false };
  B.partie = p; B.schirm = 'partie';
  try { engine = new Engine(); await engine.setElo(e.elo); }
  catch (err) { p.hinweis = 'Die Engine liess sich nicht laden: ' + err.message; }
  if (farbe === 'b') await gegnerZug(); else neuZeichnen();
}
async function gegnerZug() {
  const p = B.partie, id = zeiger;
  if (!p || p.ende || !engine || p.chess.turn() === p.farbe) return neuZeichnen();
  p.denkt = true; neuZeichnen();
  let r = null;
  try { r = await engine.evaluate(p.chess.fen(), 8); } catch (e) { r = null; }
  if (id !== zeiger || B.partie !== p) return;
  p.denkt = false;
  if (!r || !r.best) { partieEnde(p.chess.isCheckmate() || p.chess.isDraw() || p.chess.isStalemate() ? null : 'Fehler'); return; }
  const m = p.chess.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] || 'q' });
  p.letzteGegner = c.sanDe(m.san); p.ansageText = c.sagen(m);
  vorlesen(p.ansageText);
  if (p.chess.isGameOver()) return partieEnde(null);
  naechsteFrage(p);
  neuZeichnen();
}
function naechsteFrage(p) {
  if (p.eigene > 0 && p.eigene % 7 === 0 && p.fragenFuer !== p.eigene) {
    p.frage = c.kontrollFrage(p.chess); p.fragenFuer = p.eigene;
  }
}
function vorlesen(text) {
  if (!B.einst.ansage || !text || typeof speechSynthesis === 'undefined') return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; speechSynthesis.speak(u); } catch (e) { /* ohne Ton */ }
}
function eigenerZug(sq) {
  const p = B.partie;
  if (!p || p.ende || p.denkt || p.frage || p.chess.turn() !== p.farbe) return;
  if (!p.wahl) { p.wahl = sq; p.hinweis = ''; return; }
  if (p.wahl === sq) { p.wahl = null; return; }
  const m = c.legalerZug(p.chess, p.wahl, sq);
  if (!m) {
    p.illegal++; p.hinweis = 'Das geht so nicht.'; p.wahl = null;
    if (!p.unscharf) p.unscharf = { fen: p.chess.fen(), nr: p.eigene + 1, grund: 'Ein Zug, der nicht ging' };
    return;
  }
  const z = p.chess.move({ from: m.from, to: m.to, promotion: m.promotion || undefined });
  p.eigene++; p.wahl = null; p.hinweis = ''; p.letzteEigen = c.sanDe(z.san); p.ansageText = '';
  if (p.chess.isGameOver()) { partieEnde(null); return; }
  gegnerZug();
}
function fragenAntwort(w) {
  const p = B.partie; if (!p || !p.frage) return;
  p.fragen++;
  if (w === p.frage.soll) { p.richtigeFragen++; p.hinweis = 'Richtig.'; }
  else {
    p.hinweis = p.frage.soll === 'leer' ? `Falsch, ${p.frage.sq} war leer.` : `Falsch, auf ${p.frage.sq} stand ${c.FIG_NAME[p.frage.soll]}.`;
    if (!p.unscharf) p.unscharf = { fen: p.chess.fen(), nr: p.eigene + 1, grund: `Kontrollfrage zu ${p.frage.sq}` };
  }
  p.frage = null;
}
function blick() {
  const p = B.partie; if (!p || !B.einst.blicke || p.peek || p.ende) return;
  p.peek = true; p.blicke++;
  const id = zeiger;
  setTimeout(() => { if (id === zeiger && B.partie === p) { p.peek = false; neuZeichnen(); } }, 3000);
}
function partieEnde(art) {
  const p = B.partie; if (!p || p.ende) return;
  const res = art === 'aufgegeben' ? c.ergebnis(p.chess, p.farbe, true) : (art === 'Fehler' ? 'offen' : c.ergebnis(p.chess, p.farbe, false));
  p.ende = res; p.denkt = false;
  if (res !== 'offen') {
    st.partien = [{ res, zuege: p.eigene, illegal: p.illegal, blicke: p.blicke, fragen: `${p.richtigeFragen}/${p.fragen}`, elo: B.einst.elo, am: new Date().toISOString().slice(0, 10) }, ...(st.partien || [])].slice(0, 30);
    sichere(st);
  }
  if (engine) { engine.terminate(); engine = null; }
  neuZeichnen();
}
function partieHtml() {
  const p = B.partie, umdrehen = p.farbe === 'b';
  if (p.ende) {
    const u = p.unscharf;
    return `<h1>${p.ende === 'Sieg' ? 'Gewonnen' : p.ende === 'Niederlage' ? 'Verloren' : p.ende === 'Remis' ? 'Remis' : 'Abgebrochen'}</h1>
      <p class="sub">${p.hinweis ? esc(p.hinweis) : 'Die Partie ist zu Ende.'}</p>
      <div class="card"><div class="stats">
        <div class="stat"><b>${p.eigene}</b><span>Züge</span></div><div class="stat"><b>${p.illegal}</b><span>Fehlversuche</span></div><div class="stat"><b>${p.blicke}</b><span>Blicke</span></div></div>
        <p class="mute small" style="margin:12px 0 0">Kontrollfragen: ${p.richtigeFragen} von ${p.fragen} richtig.</p></div>
      ${u ? `<h2>Hier wurde dein Bild unscharf</h2><div class="card"><p style="margin:0 0 10px">Vor deinem ${u.nr}. Zug: ${esc(u.grund)}. So sah die Stellung aus:</p>${brett({ figuren: c.figurenKarte(new c.Chess(u.fen)), klick: false, umdrehen })}</div>` : '<div class="card tip"><span>Keine Fehlversuche und keine falsche Kontrollfrage. Sauber.</span></div>'}
      <button class="bigbtn" data-bl="partie-setup">Nochmal</button><button class="bigbtn ghost" data-bl="menue">Zum Menü</button>`;
  }
  const figuren = p.peek ? c.figurenKarte(p.chess) : null;
  const gross = p.denkt ? 'Gegner denkt …' : (p.ansageText || (p.eigene ? 'Du bist dran.' : 'Du beginnst.'));
  let mitte;
  if (p.frage) {
    mitte = `<div class="card bl-frage"><span class="mute">Kontrollfrage</span><div class="bl-gross" style="font-size:34px">Was steht auf ${p.frage.sq}?</div></div>
      <div class="seg" style="flex-wrap:wrap">${[...ARTEN, 'leer'].map(a => `<button data-bl="frage" data-w="${a}">${a === 'leer' ? 'Leer' : c.FIG_NAME[a]}</button>`).join('')}</div>`;
  } else mitte = brett({ figuren, wahl: p.wahl, umdrehen, klick: !p.peek });
  return `<div class="row"><button class="go ghost" data-bl="aufgeben">Aufgeben</button><span class="mute small">Du: ${p.farbe === 'w' ? 'Weiss' : 'Schwarz'} · Gegner ${B.einst.elo}</span></div>
    <div class="card bl-frage" style="margin-top:12px"><span class="mute small">${p.letzteGegner ? 'Gegner: ' + esc(p.letzteGegner) : '&nbsp;'}${p.letzteEigen ? ' · Du: ' + esc(p.letzteEigen) : ''}</span><div class="bl-gross" style="font-size:${p.ansageText.length > 22 ? 24 : 30}px">${esc(gross)}</div></div>
    <p class="mute small" style="text-align:center;min-height:20px">${esc(p.hinweis)}</p>${mitte}
    ${B.einst.blicke && !p.frage ? `<button class="bigbtn ghost" data-bl="blick"${p.peek ? ' disabled' : ''}>Brett zeigen (3 s, ${p.blicke} bisher)</button>` : ''}`;
}

// ------------------------------------------------------------ Ansicht und Ereignisse
export function viewBlind() {
  try {
    if (B.schirm === 'uebung' && B.uebung) return uebungHtml();
    if (B.schirm === 'setup') return partieSetup();
    if (B.schirm === 'partie' && B.partie) return partieHtml();
    return menue();
  } catch (e) { return `<div class="card warn">Blind-Fehler: ${esc(e.message)}</div>`; }
}

document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-bl]');
  if (!t) return;
  const a = t.dataset.bl;
  if (a === 'menue') { neuStartWerte(); B.schirm = 'menue'; }
  else if (a === 'start') uebungStart(t.dataset.art);
  else if (a === 'partie-setup') { neuStartWerte(); B.schirm = 'setup'; }
  else if (a === 'einst') { const w = t.dataset.w; B.einst[t.dataset.f] = w === 'true' ? true : w === 'false' ? false : (isNaN(Number(w)) ? w : Number(w)); }
  else if (a === 'partie-los') { partieStart(); return; }
  else if (a === 'feld') {
    if (B.schirm === 'uebung') uebungAntwort(t.dataset.sq); else if (B.schirm === 'partie') eigenerZug(t.dataset.sq);
  }
  else if (a === 'antwort') uebungAntwort(t.dataset.w);
  else if (a === 'weiter' && B.uebung) B.uebung.phase = 'fragen';
  else if (a === 'frage') fragenAntwort(t.dataset.w);
  else if (a === 'blick') blick();
  else if (a === 'aufgeben') { if (confirm('Partie aufgeben?')) partieEnde('aufgegeben'); return; }
  else return;
  neuZeichnen();
});
