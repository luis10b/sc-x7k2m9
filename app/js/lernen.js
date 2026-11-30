// Lernen-Reiter: Eröffnungen, Verteidigungen, Mittelspiel-Strategien, Endspiel und Puzzles. Alles lokal, ohne Server.
// Inhalte: js/lernen-daten.js und lernen/*.json. Logik: js/lernen-core.js. Speicher: localStorage «sc.lernen».
import { brett, fenKarte, figurSvg } from './blind-brett.js';
import { Chess } from '../vendor/chess.js';
import { nachOben } from './seite.js';
import { GRUPPEN, OEFFNUNGEN, STRATEGIEN, ENDSPIEL } from './lernen-daten.js';
import { linie, stellungNach, zugNr, neuerTrainer, gegnerZug, spielerZug, spielerDran, tipp, loesungSan, ziele, uebernehmen, zielErreicht, START_FEN } from './lernen-core.js';
import { holePuzzle, stufe, tafel } from './lichess-puzzle.js';
import { schachFeld, vorZiele, mitPremoves } from './brett-logik.js';
import { steuern, tippeFeld, gleiten, zieht, schliessen } from './brett-zug.js';

const KEY = 'sc.lernen';
const WEITER_MS = 1400;   // so lange bleibt ein gelöstes Puzzle stehen
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const lese = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const sichere = () => { try { localStorage.setItem(KEY, JSON.stringify(sp)); } catch (e) { /* bleibt in dieser Sitzung */ } };
let sp = lese();                                    // {oeff:{id:{mal,best}}, puz:{gruppe:{ids:[]}}, end:{id:mal}}
sp.oeff = sp.oeff || {}; sp.puz = sp.puz || {}; sp.end = sp.end || {}; sp.tage = sp.tage || {};
const heuteIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

let neu = () => {};
let daten = { puz: null, end: null, fehler: '' };
let A = { schirm: 'hub' };                          // aktueller Bildschirm: {schirm, ...Parameter}
let T = null;                                       // laufender Trainer
let timer = null;

export function startLernen(rerender) { neu = rerender; ladeDaten(); }

function ladeDaten() {
  if (daten.puz || daten.fehler) return;
  const holen = f => fetch(new URL('../lernen/' + f, import.meta.url)).then(r => { if (!r.ok) throw new Error(f + ' fehlt'); return r.json(); });
  Promise.all([holen('puzzles.json'), holen('endspiel.json')])
    .then(([p, e]) => { daten.puz = p; daten.end = e.stellungen; neu(); })
    .catch(e => { daten.fehler = e.message; neu(); });
}

// ------------------------------------------------------------ Bausteine
const chip = (ziel, text) => `<a class="chip" href="#lernen" data-ln="nav" data-ziel="${esc(ziel)}">${esc(text)}</a>`;
const kachel = (ziel, titel, unter, rechts) => `<button type="button" class="ln-kachel" data-ln="nav" data-ziel="${esc(ziel)}"><span class="m"><b>${esc(titel)}</b><span class="mute small">${esc(unter || '')}</span></span><span class="mute small">${esc(rechts || '')}</span><span class="mute">›</span></button>`;
const kopf = (titel, unter, zurueck) => `<h1>${esc(titel)}</h1><p class="sub">${zurueck ? chip(zurueck[0], '‹ ' + zurueck[1]) + ' ' : ''}${esc(unter || '')}</p>`;
const ICON = {
  tipp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  loesung: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
};
const warte = () => '<div class="card mute">Lädt …</div>';

const oeffnung = id => OEFFNUNGEN.find(o => o.id === id);
const geuebt = id => (sp.oeff[id] && sp.oeff[id].mal) || 0;
const gruppeGeuebt = ids => OEFFNUNGEN.filter(o => ids.includes(o.gruppe) && geuebt(o.id) > 0).length;
const gruppeAnzahl = ids => OEFFNUNGEN.filter(o => ids.includes(o.gruppe)).length;
const geloest = g => ((sp.puz[g] && sp.puz[g].ids) || []).length;

// ------------------------------------------------------------ Hub
function hub() {
  const gesamtP = daten.puz ? Object.keys(daten.puz).reduce((s, k) => s + geloest(k), 0) : 0;
  return `${kopf('Lernen', 'Eröffnungen, Verteidigungen, Strategien und Puzzles an einem Ort')}
    ${kachel('liste:weiss', 'Eröffnungen mit Weiss', `${gruppeAnzahl(['weiss'])} Eröffnungen mit Plan und Falle`, `${gruppeGeuebt(['weiss'])} geübt`)}
    ${kachel('liste:verteidigung', 'Verteidigungen mit Schwarz', 'Gegen 1.e4 und gegen 1.d4', `${gruppeGeuebt(['e4', 'd4'])} von ${gruppeAnzahl(['e4', 'd4'])}`)}
    ${kachel('strategie', 'Mittelspiel: Strategien', `${STRATEGIEN.length} Lektionen, dazu passende Puzzles`, '')}
    ${kachel('endspiel', 'Endspiel', `${ENDSPIEL.length} Lektionen mit Stellungen zum Üben`, '')}
    ${kachel('puzzles', 'Puzzles', 'Nach Thema: Gabel, Matt, Opfer, Endspiel und mehr', gesamtP ? `${gesamtP} gelöst` : '')}
    <p class="mute small" style="margin:18px 4px 0">Deine Lichess-Puzzle-Statistik findest du <a href="#puzzles">hier</a>.</p>`;
}

// ------------------------------------------------------------ Eröffnungen
function liste(art) {
  const ids = art === 'weiss' ? ['weiss'] : ['e4', 'd4'];
  let h = kopf(art === 'weiss' ? 'Mit Weiss' : 'Verteidigungen', art === 'weiss' ? 'Wähle eine Eröffnung' : 'Antworten für Schwarz', ['hub', 'Lernen']);
  GRUPPEN.filter(g => ids.includes(g.id)).forEach(g => {
    if (art !== 'weiss') h += `<h2>${esc(g.titel)}</h2>`;
    h += OEFFNUNGEN.filter(o => o.gruppe === g.id).map(o => kachel('oeff:' + o.id, o.name, o.eco + ' · ' + o.idee.split('. ')[0].slice(0, 60), geuebt(o.id) ? `${geuebt(o.id)}×` : '')).join('');
  });
  return h;
}

function oeffnungSeite(id) {
  const o = oeffnung(id);
  if (!o) return kopf('Eröffnung', '', ['hub', 'Lernen']) + '<div class="card warn">Diese Eröffnung gibt es nicht.</div>';
  const zurueck = [o.gruppe === 'weiss' ? 'liste:weiss' : 'liste:verteidigung', o.gruppe === 'weiss' ? 'Mit Weiss' : 'Verteidigungen'];
  const modus = A.modus || 'lernen';
  let h = kopf(o.name, o.eco, zurueck);
  h += `<div class="seg"><button class="${modus === 'lernen' ? 'on' : ''}" data-ln="modus" data-m="lernen">Lernen</button><button class="${modus === 'ueben' ? 'on' : ''}" data-ln="modus" data-m="ueben">Üben</button></div>`;
  return h + (modus === 'ueben' ? oeffnungUeben(o) : oeffnungLernen(o));
}

function oeffnungLernen(o) {
  const z = linie(A.falle && o.falle ? o.falle.zuege : o.zuege);
  const n = Math.min(A.n ?? 0, z.length);
  const fen = stellungNach(z, n);
  const letzt = n > 0 ? { [z[n - 1].von]: 'letzt', [z[n - 1].nach]: 'letzt' } : {};
  const matt = schachFeld(fen);
  if (matt) letzt[matt] = (letzt[matt] || '') + ' schach';
  let h = `<p class="sub" style="margin-top:-6px">${esc(o.idee)}</p>`;
  h += brett({ figuren: fenKarte(fen), umdrehen: o.fuer === 'b', klick: false, markiert: letzt, attr: 'ln', koord: true });
  h += `<div class="seg"><button data-ln="schritt" data-d="-99" aria-label="Anfang">«</button><button data-ln="schritt" data-d="-1" aria-label="Zurück">‹</button><button data-ln="schritt" data-d="1" aria-label="Vor">›</button><button data-ln="schritt" data-d="99" aria-label="Ende">»</button></div>`;
  const komText = A.falle ? (n === z.length ? o.falle.text : '') : (o.kommentare[n - 1] || '');
  const aktuell = n > 0 ? `${zugNr(n - 1)} ${z[n - 1].san}` : 'Grundstellung';
  h += `<div class="card"><b>${esc(aktuell)}</b>${komText ? `<p style="margin:6px 0 0">${esc(komText)}</p>` : `<p class="mute small" style="margin:6px 0 0">${n === 0 ? 'Tippe auf ›, um die Linie Zug für Zug zu sehen.' : ''}</p>`}</div>`;
  h += `<div class="card"><div class="ln-zuege">${z.map((m, i) => `${i % 2 === 0 ? `<span class="mute">${i / 2 + 1}.</span> ` : ''}<button type="button" class="ln-zug${i === n - 1 ? ' on' : ''}" data-ln="gehe" data-n="${i + 1}">${esc(m.san)}</button>`).join(' ')}</div></div>`;
  if (!A.falle) h += `<h2>Plan</h2><div class="card"><ul class="ln-liste">${o.plan.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
  if (o.falle) h += `<button class="bigbtn ghost" data-ln="falle">${A.falle ? '‹ Zurück zur Hauptlinie' : 'Falle ansehen: ' + esc(o.falle.name)}</button>`;
  return h;
}

function oeffnungUeben(o) {
  if (!T || T.id !== o.id) { starteOeffnungsTrainer(o); }
  return trainerAnsicht({
    hinweis: `Spiele die Züge der ${esc(o.name)} als ${o.fuer === 'w' ? 'Weiss' : 'Schwarz'}. Der Gegner antwortet von selbst.`,
    fertigHtml: () => `<div class="card tip"><b>Geschafft</b><span class="mute small"> ${T.fehler ? T.fehler + ' Fehler' : 'ohne Fehler'}</span></div><button class="bigbtn" data-ln="nochmal">Nochmal üben</button>`,
    umdrehen: o.fuer === 'b',
  });
}
function starteOeffnungsTrainer(o) {
  stoppeTimer();
  const z = linie(o.zuege);
  T = neuerTrainer({ fen: START_FEN, zuege: z.map(m => m.uci), spieler: o.fuer });
  T.id = o.id; T.art = 'oeff';
  gegnerSpaeter();
}

// ------------------------------------------------------------ Trainer (Puzzles, Endspiel, Eröffnung üben)
function stoppeTimer() { if (timer) { clearTimeout(timer); timer = null; } schliessen(); }
function gegnerSpaeter(ms = 550) {
  stoppeTimer();
  const t = T;
  timer = setTimeout(() => {
    timer = null;
    if (T !== t) return;
    let m = null;
    try { m = gegnerZug(t); } catch (e) { t.nachricht = 'Fehler in der Aufgabe.'; }
    t.marke = null;
    if (t.fertig) { beendet(t); t.vor = []; }
    neu();
    if (m) gleiten(m.from, m.to);
    if (t.vor && t.vor.length) timer = setTimeout(() => { timer = null; if (T === t) premoveAusfuehren(t); }, 220);
  }, ms);
}
function premoveAusfuehren(t) {
  const v = t.vor.shift();
  if (!v || !spielerDran(t)) return;
  if (zugMachen(t, v.von, v.nach, v.umw, false) !== 'richtig') t.vor = [];   // nicht mehr möglich oder falsch: alles verwerfen
}
/** Eigener Zug (gezogen, getippt oder vorgemerkt) mit Rückmeldung wie bei Chess.com: Haken oder Kreuz auf dem Zielfeld. */
function zugMachen(t, von, nach, umw, gezogen) {
  clearTimeout(t.markeT);
  t.wahl = null; t.marke = null;
  const figur = fenKarte(t.chess.fen())[von];
  const r = spielerZug(t, von, nach, umw);
  if (r === 'richtig') {
    t.nachricht = ''; t.marke = { art: 'ok', von, nach };
    if (t.fertig) { beendet(t); t.vor = []; } else gegnerSpaeter();
  } else if (r === 'falsch') {
    if (t.endziel) pruefeMitTafel(t, von, nach, umw, figur);
    else ablehnen(t, von, nach, figur);
  } else t.nachricht = '';
  neu();
  if (r !== 'illegal' && !gezogen) gleiten(von, nach);
  return r;
}
/** Falscher Zug: kurz mit Kreuz zeigen, dann zurücknehmen. */
function ablehnen(t, von, nach, figur, grund) {
  const s = loesungSan(t);
  t.nachricht = grund || (t.fehler >= 2 && s ? `Nicht ganz. Gesucht ist ${s}.` : 'Nicht ganz. Versuche es noch einmal.');
  t.marke = { art: 'nein', von, nach, figur };
  clearTimeout(t.markeT);
  t.markeT = setTimeout(() => { if (T === t && t.marke && t.marke.art === 'nein') { t.marke = null; neu(); gleiten(nach, von); } }, 900);
}
/** Endspiel ohne Matt: Jeder Zug zählt, der das Ergebnis hält (Gewinn bleibt Gewinn, Remis bleibt Remis). Das weiss die
 *  Endspieltafel von Lichess genau; der Gegner antwortet dann mit ihrem besten Zug. */
async function pruefeMitTafel(t, von, nach, umw, figur) {
  const vorher = t.chess.fen();
  const m = t.chess.moves({ verbose: true }).find(x => x.from === von && x.to === nach && (!x.promotion || x.promotion === (umw || 'q')));
  const zug = { from: von, to: nach, promotion: m && m.promotion };
  t.prueft = true; t.nachricht = 'Prüfe den Zug …'; t.marke = { art: 'prueft', von, nach, figur };
  let urteil = null;
  try { const c = new Chess(vorher); c.move(zug); urteil = c.isGameOver() ? { ergebnis: c.isCheckmate() ? 'loss' : 'draw', bester: null } : await tafel(c.fen()); }
  catch (e) { urteil = null; }
  if (T !== t || t.chess.fen() !== vorher) return;
  t.prueft = false;
  if (urteil && urteil.ergebnis === (t.endziel === 'remis' ? 'draw' : 'loss')) {
    t.fehler--; t.nachricht = ''; t.marke = { art: 'ok', von, nach };
    uebernehmen(t, zug, zielErreicht(vorher, zug, t.endziel));
    t.antwort = urteil.bester;
    if (t.fertig) { beendet(t); t.vor = []; } else gegnerSpaeter();
  } else {
    t.vor = [];
    ablehnen(t, von, nach, figur, urteil ? (t.endziel === 'remis' ? 'Damit verlierst du. Versuche es noch einmal.' : 'Damit ist der Gewinn weg. Versuche es noch einmal.')
      : 'Ohne Netz zählt hier nur die gespeicherte Lösung. Versuche es noch einmal.');
  }
  neu();
}
function beendet(t) {
  const tag = sp.tage[heuteIso()] = sp.tage[heuteIso()] || { puz: 0, oeff: 0, end: 0 };
  tag[t.art === 'oeff' ? 'oeff' : t.art === 'puz' ? 'puz' : 'end']++;
  if (t.art === 'oeff') { const e = sp.oeff[t.id] = sp.oeff[t.id] || { mal: 0, best: null }; e.mal++; e.best = e.best == null ? t.fehler : Math.min(e.best, t.fehler); }
  else if (t.art === 'puz') { const g = sp.puz[t.gruppe] = sp.puz[t.gruppe] || { ids: [] }; if (!g.ids.includes(t.pid)) g.ids.push(t.pid); }
  else if (t.art === 'end') sp.end[t.id] = (sp.end[t.id] || 0) + 1;
  sichere();
  if (t.art === 'puz') timer = setTimeout(() => { timer = null; if (T === t && location.hash === '#lernen') { T = null; neu(); } }, WEITER_MS);
}
function trainerAnsicht({ hinweis, fertigHtml, umdrehen, extra }) {
  const t = T;
  t.vor = t.vor || [];
  const dran = spielerDran(t), markiert = {};
  const dazu = (sq, k) => { markiert[sq] = markiert[sq] ? markiert[sq] + ' ' + k : k; };
  const figuren = mitPremoves(fenKarte(t.chess.fen()), t.vor);
  const falsch = t.marke && t.marke.art !== 'ok' && t.marke.figur ? t.marke : null;   // noch nicht (oder nie) gespielter Zug
  if (falsch) { delete figuren[falsch.von]; figuren[falsch.nach] = falsch.figur; }
  else if (t.letzter) { dazu(t.letzter.von, 'letzt'); dazu(t.letzter.nach, 'letzt'); }
  const schach = !falsch && !t.vor.length ? schachFeld(t.chess.fen()) : null;
  if (schach) dazu(schach, 'schach');
  t.vor.forEach(v => { dazu(v.von, 'vor'); dazu(v.nach, 'vor'); });
  if (t.marke) dazu(t.marke.nach, 'bd-' + t.marke.art);
  if (t.wahl) zielFelder(t, t.wahl, figuren).forEach(s => dazu(s, 'ziel'));
  if (t.tipp) dazu(t.tipp, 'tipp');
  if (zieht()) dazu(zieht(), 'zieht');
  let h = hinweis ? `<p class="sub" style="margin-top:-6px">${hinweis}</p>` : '';
  const status = t.fertig ? (t.fehler ? 'Gelöst.' : 'Sauber gelöst!') : dran ? `${t.spieler === 'w' ? 'Weiss' : 'Schwarz'} am Zug` : 'Der Gegner zieht …';
  h += `<div class="ln-blase"><span class="av">${figurSvg('n', 'b')}</span><span class="tx">${esc(t.nachricht || status)}${t.fehler && !t.fertig ? ` (${t.fehler} Fehler)` : ''}</span></div>`;
  h += brett({ figuren, wahl: t.wahl || null, umdrehen, klick: !t.fertig, markiert, attr: 'ln', koord: true, zug: !t.fertig });
  if (t.fertig) h += fertigHtml();
  else h += `<div class="ln-leiste"><button data-ln="tipp">${ICON.tipp}Tipp</button><button data-ln="loesung"${t.fehler >= 1 ? '' : ' disabled'}>${ICON.loesung}Lösung</button></div>`;
  return h + (extra || '');
}

/** Wohin die Figur darf: am eigenen Zug die erlaubten Züge, sonst die Möglichkeiten für einen Premove. */
const zielFelder = (t, von, figuren) => (spielerDran(t) ? ziele(t.chess, von) : vorZiele(figuren, von));
/** Beschreibt für brett-zug.js das Brett, das gerade bedient werden kann. */
steuern(() => {
  const t = T;
  if (!t || t.fertig || t.prueft || location.hash !== '#lernen') return null;
  t.vor = t.vor || [];
  const figuren = mitPremoves(fenKarte(t.chess.fen()), t.vor), dran = spielerDran(t);
  return {
    figuren, dran, farbe: t.spieler, wahl: t.wahl || null, neu,
    waehle: sq => { t.wahl = sq; if (sq) { t.tipp = null; t.nachricht = ''; if (t.marke && t.marke.art === 'nein') t.marke = null; } },
    ziele: von => zielFelder(t, von, figuren),
    ziehen: (von, nach, umw, gezogen) => {
      if (spielerDran(t)) zugMachen(t, von, nach, umw, gezogen);
      else { t.vor.push({ von, nach, umw }); t.wahl = null; neu(); }
    },
    vorLoeschen: () => { t.vor = []; },
  };
});

// ------------------------------------------------------------ Mittelspiel
function strategieListe() {
  return kopf('Mittelspiel', 'Strategien, die Partien entscheiden', ['hub', 'Lernen']) + STRATEGIEN.map(s => kachel('str:' + s.id, s.titel, s.kurz, '')).join('');
}
function strategieSeite(id) {
  const s = STRATEGIEN.find(x => x.id === id);
  if (!s) return strategieListe();
  let h = kopf(s.titel, s.kurz, ['strategie', 'Mittelspiel']);
  h += `<div class="card">${s.text.map(t => `<p style="margin:0 0 10px">${esc(t)}</p>`).join('')}</div>`;
  h += `<div class="card tip"><b>Merke</b><span>${esc(s.merke)}</span></div>`;
  h += `<h2>Passende Puzzles</h2>` + (daten.puz ? s.puzzles.map(g => kachel('puz:' + g, daten.puz[g].name, 'Puzzles von Lichess', geloest(g) ? `${geloest(g)} gelöst` : '')).join('') : warte());
  return h;
}

// ------------------------------------------------------------ Endspiel
function endspielListe() {
  return kopf('Endspiel', 'Die Grundlagen, die Punkte bringen', ['hub', 'Lernen']) + ENDSPIEL.map(e => {
    const n = e.ueben.filter(i => sp.end[i]).length;
    return kachel('end:' + e.id, e.titel, e.kurz, e.ueben.length ? `${n} von ${e.ueben.length}` : '');
  }).join('');
}
function endspielSeite(id) {
  const e = ENDSPIEL.find(x => x.id === id);
  if (!e) return endspielListe();
  let h = kopf(e.titel, e.kurz, ['endspiel', 'Endspiel']);
  h += `<div class="card">${e.text.map(t => `<p style="margin:0 0 10px">${esc(t)}</p>`).join('')}</div>`;
  if (e.ueben.length) {
    h += `<h2>Üben</h2>` + (daten.end ? e.ueben.map(i => { const s = daten.end.find(x => x.id === i); return s ? kachel('stell:' + i, s.titel, s.ziel, sp.end[i] ? 'gelöst' : '') : ''; }).join('') : warte());
  }
  if (e.puzzles.length) h += `<h2>Passende Puzzles</h2>` + (daten.puz ? e.puzzles.map(g => kachel('puz:' + g, daten.puz[g].name, 'Puzzles von Lichess', geloest(g) ? `${geloest(g)} gelöst` : '')).join('') : warte());
  return h;
}
function stellungSeite(id) {
  const s = daten.end && daten.end.find(x => x.id === id);
  if (!s) return daten.end ? kopf('Stellung', '', ['endspiel', 'Endspiel']) + '<div class="card warn">Stellung nicht gefunden.</div>' : kopf('Stellung', '', ['endspiel', 'Endspiel']) + warte();
  const e = ENDSPIEL.find(x => x.ueben.includes(id));
  if (!T || T.art !== 'end' || T.id !== id) {
    stoppeTimer(); T = neuerTrainer({ fen: s.fen, zuege: s.zuege }); T.art = 'end'; T.id = id;
    if (!T.mattZiel) T.endziel = /schlägst|remis|hält/i.test(s.ziel) ? 'remis' : 'gewinn';
    if (!spielerDran(T)) gegnerSpaeter();
  }
  let h = kopf(s.titel, s.ziel, ['end:' + (e ? e.id : ''), e ? e.titel : 'Endspiel']);
  const naechste = e && e.ueben[e.ueben.indexOf(id) + 1];
  h += trainerAnsicht({
    umdrehen: T.spieler === 'b',
    fertigHtml: () => `<div class="card tip" style="flex-direction:column"><b>Gelöst</b>${(s.weg || []).map(w => `<span class="mute small" style="margin-top:4px">${esc(w)}</span>`).join('')}</div>
      ${naechste ? `<button class="bigbtn" data-ln="nav" data-ziel="stell:${esc(naechste)}">Nächste Stellung</button>` : ''}<button class="bigbtn ghost" data-ln="nochmal">Nochmal</button>`,
  });
  return h;
}

// ------------------------------------------------------------ Puzzles
function puzzleMenue() {
  let h = kopf('Puzzles', 'Wähle ein Thema', ['hub', 'Lernen']);
  if (!daten.puz) return h + warte();
  h += Object.entries(daten.puz).map(([g, d]) => kachel('puz:' + g, d.name, 'Von Lichess', geloest(g) ? `${geloest(g)} gelöst` : '')).join('');
  return h;
}
/* Vorrat: je Thema liegt das nächste Puzzle schon bereit, damit es nach dem Lösen sofort weitergeht. */
const vorrat = {}, laedt = {};
/** Mittleres Rating aus der App, für die Schwierigkeit der Lichess-Puzzles. */
function meinRating() {
  try { const w = JSON.parse(localStorage.getItem('sc.ratings')).map(r => r.value).filter(Boolean); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; }
  catch (e) { return null; }
}
/** Gespeichertes Lichess-Puzzle (ohne Netz): das erste ungelöste, sonst irgendeines. */
function gespeichertes(g, nicht) {
  const alle = daten.puz[g].puzzles.filter(x => x[0] !== nicht), gel = new Set((sp.puz[g] && sp.puz[g].ids) || []);
  return alle.find(x => !gel.has(x[0])) || alle[Math.floor(Math.random() * alle.length)];
}
async function nachladen(g, nicht) {
  if (laedt[g] || vorrat[g]) return;
  laedt[g] = true;
  const gel = new Set((sp.puz[g] && sp.puz[g].ids) || []);
  try {
    let p = null;
    for (let v = 0; v < 3; v++) { p = await holePuzzle(g, stufe(meinRating())); if (p[0] !== nicht && !gel.has(p[0])) break; }
    vorrat[g] = { p, live: true };
  } catch (e) {
    vorrat[g] = { p: gespeichertes(g, nicht), live: false };
  } finally {
    laedt[g] = false;
    if (A.schirm === 'puz' && A.id === g && !T) neu();
  }
}
function puzzleSeite(g) {
  const d = daten.puz && daten.puz[g];
  if (!d) return daten.puz ? puzzleMenue() : kopf('Puzzles', '', ['puzzles', 'Puzzles']) + warte();
  const gel = ((sp.puz[g] && sp.puz[g].ids) || []).length;
  if (!T || T.art !== 'puz' || T.gruppe !== g) {
    const v = vorrat[g];
    if (!v) { nachladen(g); return kopf(d.name, `${gel} gelöst`, ['puzzles', 'Puzzles']) + '<div class="card mute">Hole ein Puzzle von Lichess …</div>'; }
    delete vorrat[g];
    const [pid, fen, zuege, wertung] = v.p;
    stoppeTimer();
    const turn = fen.split(' ')[1];
    T = neuerTrainer({ fen, zuege: zuege.split(' '), mattGenuegt: true, spieler: turn === 'w' ? 'b' : 'w' });   // der erste Zug der Liste ist der des Gegners
    T.art = 'puz'; T.gruppe = g; T.pid = pid; T.wertung = wertung; T.live = v.live;
    gegnerSpaeter(700);
    nachladen(g, pid);
  }
  let h = kopf(d.name, `Wertung ${T.wertung} · ${gel} gelöst`, ['puzzles', 'Puzzles']);
  h += trainerAnsicht({
    umdrehen: T.spieler === 'b',
    fertigHtml: () => '<p class="ln-weiter">Nächstes Puzzle …</p>',
  });
  h += `<p class="ln-quelle">${T.live ? 'Live von' : 'Gespeichertes Puzzle von'} <a href="https://lichess.org/training/${esc(T.pid)}" target="_blank" rel="noopener">Lichess #${esc(T.pid)}</a></p>`;
  return h;
}

// ------------------------------------------------------------ Stand für die Heute-Seite
const PUZ_WOCHE = ['matt2', 'gabel', 'fesselung', 'ablenkung', 'grundreihe', 'opfer', 'abzug'];
export function lernenUebersicht() {
  const heute = sp.tage[heuteIso()] || { puz: 0, oeff: 0, end: 0 };
  const o = OEFFNUNGEN.slice().sort((a, b) => geuebt(a.id) - geuebt(b.id))[0];
  const g = PUZ_WOCHE[(new Date().getDay() + 6) % 7];
  const stell = daten.end ? daten.end.find(x => !sp.end[x.id]) : null;
  return {
    oeffN: OEFFNUNGEN.filter(x => geuebt(x.id) > 0).length, oeffGesamt: OEFFNUNGEN.length,
    puzN: Object.keys(sp.puz).reduce((n, k) => n + geloest(k), 0), endN: Object.keys(sp.end).length, endGesamt: daten.end ? daten.end.length : 10,
    heute, tage: Object.keys(sp.tage), proTag: sp.tage,
    vorschlag: { oeff: { id: o.id, name: o.name }, puz: { id: g, name: daten.puz && daten.puz[g] ? daten.puz[g].name : g }, end: stell ? { id: stell.id, name: stell.titel } : null },
  };
}

/** Anzeigename zu einer Eröffnung, Puzzle-Gruppe oder Endspiel-Stellung; null, solange die Daten laden. */
export function lernenName(art, id) {
  if (art === 'oeff') { const o = oeffnung(id); return o ? o.name : null; }
  if (art === 'puz') return daten.puz && daten.puz[id] ? daten.puz[id].name : null;
  const s = daten.end && daten.end.find(x => x.id === id);
  return s ? s.titel : null;
}

// ------------------------------------------------------------ Ansicht und Ereignisse
export function viewLernen() {
  try {
    ladeDaten();
    const { schirm, id } = A;
    if (daten.fehler) return kopf('Lernen', '', null) + `<div class="card warn">${esc(daten.fehler)}</div>`;
    if (schirm === 'liste') return liste(id);
    if (schirm === 'oeff') return oeffnungSeite(id);
    if (schirm === 'strategie') return strategieListe();
    if (schirm === 'str') return strategieSeite(id);
    if (schirm === 'endspiel') return endspielListe();
    if (schirm === 'end') return endspielSeite(id);
    if (schirm === 'stell') return stellungSeite(id);
    if (schirm === 'puzzles') return puzzleMenue();
    if (schirm === 'puz') return puzzleSeite(id);
    return hub();
  } catch (e) { return `<div class="card warn">Lernen-Fehler: ${esc(e.message)}</div>`; }
}

function gehe(ziel) {
  const [s, id, modus] = String(ziel).split(':');
  stoppeTimer(); T = null;
  A = { schirm: s, id: id || null, modus: modus || undefined };
  nachOben();
}

// Tastatur (Laptop): Pfeil links und rechts blättern durch die Züge einer Linie.
document.addEventListener('keydown', e => {
  const d = e.key === 'ArrowLeft' ? '-1' : e.key === 'ArrowRight' ? '1' : null;
  if (!d || location.hash !== '#lernen' || e.metaKey || e.ctrlKey || e.altKey) return;
  const knopf = document.querySelector(`#view [data-ln="schritt"][data-d="${d}"]`);
  if (knopf) { e.preventDefault(); knopf.click(); }
});

document.addEventListener('click', e => {
  // Ein Tipp auf den Reiter «Lernen» führt aus einer Unterseite zurück zum Hub.
  const reiter = e.target.closest && e.target.closest('nav a[data-t="lernen"]');
  if (reiter && A.schirm !== 'hub') { stoppeTimer(); T = null; A = { schirm: 'hub' }; neu(); nachOben(); return; }
  const t = e.target.closest && e.target.closest('[data-ln]');
  if (!t) return;
  const a = t.dataset.ln;
  if (t.tagName === 'A') e.preventDefault();
  if (a === 'nav') { gehe(t.dataset.ziel === 'hub' ? 'hub' : t.dataset.ziel); if (location.hash !== '#lernen') { location.hash = '#lernen'; return; } }
  else if (a === 'modus') { A.modus = t.dataset.m; stoppeTimer(); T = null; }
  else if (a === 'schritt') { const o = oeffnung(A.id); const z = linie(A.falle && o.falle ? o.falle.zuege : o.zuege); A.n = Math.max(0, Math.min(z.length, (A.n ?? 0) + Number(t.dataset.d))); }
  else if (a === 'gehe') A.n = Number(t.dataset.n);
  else if (a === 'falle') { A.falle = !A.falle; A.n = 0; }
  else if (a === 'feld') { if (e.detail === 0) tippeFeld(t.dataset.sq); return; }   // Maus und Finger laufen über brett-zug.js
  else if (a === 'tipp') { if (T) { tipp(T); } }
  else if (a === 'loesung') { if (T && !T.fertig) T.nachricht = `Gesucht ist ${loesungSan(T)}.`; }
  else if (a === 'nochmal') { const alt = T; stoppeTimer(); T = null; if (alt && alt.art === 'oeff') A.modus = 'ueben'; }
  else return;
  neu();
});
