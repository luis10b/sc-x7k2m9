// Oberfläche und Ablauf: Start oder Anmeldung -> Partien laden -> im Browser analysieren -> Plan anzeigen.
import { Engine } from './engine.js';
import { analyzeGame, kurzPgn } from './analyze.js';
import { Chess } from '../vendor/chess.js';
import * as src from './sources.js';
import { buildPlan, nextGoal } from './plan.js';
import { store, DEFAULT_PROFILE } from './store.js';
import { viewBlind, startBlind } from './blind.js';
import { scrollStand, scrolleZu, startRest } from './seite.js';
import { blindProfilHtml } from './blind-analyse.js';
import { themeHtml, themeStart } from './theme.js';
import { sprachwahl, spracheStart } from './sprache.js';
themeStart();
spracheStart();
import { viewLernen, startLernen } from './lernen.js';
import { viewSpielen, startSpiel, imSpiel, laufendePartie, appWertung, zeigeFremd, fremdHaken } from './spiel.js';
import { api, startOnline, viewKonto, viewOnline, viewOnlinePartie, viewDuell, kontoDetails, kontoHaken, kontoModus, benutzername, ladeKonto, abmelden, viewFreund, speichereBild, benachrichtigungen } from './online.js';
import { pushAusschalten } from './push.js';
import { leereGeraet } from './abgleich.js';
import { avatar, bildAusDatei, FIGUREN } from './bild.js';
import { figurSvg } from './blind-brett.js';
import { viewHeute as heuteSeite, startHeute, langzeitHtml, tagesStand, gesamtHtml } from './heute.js';
import { ZEITFORMATE, zeitformat, passendeSpiele } from './heute-plan.js';
import { isoVon } from './heute-core.js';
import { startBogen } from './bogen.js';

const $ = s => document.querySelector(s);
const STAND = 2;   // Form der gespeicherten Ratings; ältere werden neu geladen
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => { if (!d) return ''; const p = String(d).slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.` : d; };

const S = {
  profile: store.profile(), games: store.games(), ratings: store.ratings(), puzzles: store.puzzles(),
  syncing: false, progress: null, error: null, form: null, filter: 'alle', engine: null, stop: false, nochmal: false, gezaehlt: 0, gast: false, gespeichert: false,
};

// ------------------------------------------------------------ Ablauf
function banner() {
  const el = $('#banner');
  if (S.progress) {
    el.innerHTML = `<div class="b">${esc(S.progress.text)}<div class="prog"><i style="width:${Math.round((S.progress.pct || 0) * 100)}%"></i></div></div>`;
  } else if (S.error) {
    el.innerHTML = `<div class="b" style="background:var(--bad-bg);border-color:var(--bad)">${esc(S.error)}</div>`;
  } else el.innerHTML = '';
}

/** Partien der eingetragenen Accounts im gewählten Zeitformat. Andere bleiben gespeichert, werden aber nicht gezeigt. */
const meine = () => (S.profile ? passendeSpiele(S.games, S.profile) : []);

function primaryRatings() {
  const mit = S.ratings.filter(r => r.value != null);
  const cc = mit.filter(r => r.source === 'chess.com');
  return cc.length ? cc : mit;
}

/** Zählt die heute gespielten Partien, damit sich die Aufgabe «Partien spielen» selbst abhakt. */
async function zaehleHeute() {
  const p = S.profile;
  if (!p) return;
  S.gezaehlt = Date.now();
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const z = zeitformat(p);
  try {
    const n = await src.countGamesSince(p, z, Math.floor(d.getTime() / 1000));
    if (S.profile !== p) return;
    store.set('tag.partien', { datum: isoVon(d), z, n });
    if (currentTab() === 'heute') render(true);
  } catch (e) { /* ohne Netz bleibt der letzte Stand */ }
}

async function sync() {
  const p = S.profile;
  if (!p) return;
  if (S.syncing) { S.nochmal = true; S.stop = true; return; }
  S.syncing = true; S.error = null; S.progress = { text: 'Lade Partien …', pct: 0 }; banner();
  zaehleHeute();
  let engine = null;
  try {
    const z = zeitformat(p), lists = [], ratings = [], fehler = [];
    const quellen = [...p.chesscom.map(u => ['chess.com', u]), ...(p.lichess ? [['lichess', p.lichess]] : [])];
    for (const [source, u] of quellen) {
      try {
        const r = source === 'lichess' ? await src.fetchLichessGames(u, { limit: 100, timeClass: z }) : await src.fetchChessCom(u, { limit: 300, timeClass: z });
        lists.push(...r.games.slice(0, p.maxGames));
        const hist = r.games.filter(g => g.myRating != null).map(g => [g.ts, g.myRating, g.result]).sort((a, b) => a[0] - b[0]);
        ratings.push({ v: STAND, label: u, source, cls: z, value: r.rating ? r.rating.value : null, hist, gesamt: r.gesamt });
      } catch (e) { fehler.push(e.message); }
    }
    if (!ratings.length) throw new Error(fehler[0] || 'Unbekannter Fehler.');
    if (S.nochmal) return;   // Profil wurde inzwischen geändert: gleich neu laden
    S.ratings = ratings; store.setRatings(ratings);
    if (!lists.length && !meine().length) throw new Error(fehler[0] || `Keine Partien in ${ZEITFORMATE[z]} gefunden. Wähle im Profil ein anderes Zeitformat.`);
    if (fehler.length) S.error = fehler.join(' ');
    // Schon analysierte Partien, denen die Züge noch fehlen (ältere Fassung der App): Züge nachtragen
    const geholt = new Map(lists.map(g => [g.id, g]));
    let nachgetragen = false;
    for (const g of S.games) {
      if (g.pgn || !geholt.has(g.id)) continue;
      try { const c = new Chess(); c.loadPgn(geholt.get(g.id).pgn); g.pgn = kurzPgn(c); nachgetragen = true; } catch (e) { /* ohne Züge weiter */ }
    }
    if (nachgetragen) store.setGames(S.games);
    const known = new Set(S.games.map(g => g.id));
    const todo = lists.filter(g => !known.has(g.id)).sort((a, b) => b.ts - a.ts);
    if (todo.length) {
      if (typeof WebAssembly === 'undefined') throw new Error('Dein Browser unterstützt die Analyse nicht (WebAssembly fehlt).');
      engine = new Engine(); S.engine = engine;
      for (let i = 0; i < todo.length && !S.stop; i++) {
        S.progress = { text: `Analysiere Partie ${i + 1} von ${todo.length} …`, pct: i / todo.length }; banner();
        const res = await analyzeGame(todo[i], engine, {
          depth: p.depth,
          onProgress: (k, n) => { S.progress.pct = (i + k / n) / todo.length; banner(); },
          shouldStop: () => S.stop,
        });
        if (res) {
          S.games = [res, ...S.games].sort((a, b) => (b.ts || 0) - (a.ts || 0));
          store.setGames(S.games);
          if (currentTab() === 'heute' || currentTab() === 'partien' || currentTab() === 'fehler') render(true);
        }
      }
    }
    if (p.lichessToken) {
      try { S.puzzles = await src.fetchPuzzleStats(p.lichessToken); store.setPuzzles(S.puzzles); }
      catch (e) { S.error = e.message; }
    }
    store.setLastSync(Date.now());
  } catch (e) {
    S.error = e.message || 'Unbekannter Fehler.';
  } finally {
    if (engine) engine.terminate();
    S.engine = null; S.syncing = false; S.progress = null; S.stop = false;
    banner(); render(true);
    if (S.nochmal) { S.nochmal = false; await sync(); }
  }
}

// ------------------------------------------------------------ Hilfen
const currentTab = () => { const t = (location.hash || '#heute').slice(1).split(':')[0]; return VIEWS[t] ? t : 'heute'; };
const plan = () => buildPlan({ profile: S.profile, ratings: primaryRatings(), games: meine(), puzzles: S.puzzles });
const heuteDaten = () => ({ spiel: { laufend: laufendePartie(), wertung: appWertung().r }, profile: S.profile, p: plan(), games: meine(), allGames: S.games, ratings: S.ratings, store });

// ------------------------------------------------------------ Anmeldung / Profil
function formState() {
  if (!S.form) {
    const p = S.profile || DEFAULT_PROFILE;
    S.form = { name: p.name || '', accounts: p.chesscom.length ? [...p.chesscom] : [''], timeClass: p.timeClass || '', lichess: p.lichess, token: p.lichessToken, minutes: p.minutes, goal: p.goal || '', depth: p.depth, maxGames: p.maxGames };
  }
  return S.form;
}
const seg = (name, values, fmt = v => v) => `<div class="seg">${values.map(v => `<button type="button" data-seg="${name}" data-v="${v}" class="${String(formState()[name]) === String(v) ? 'on' : ''}">${fmt(v)}</button>`).join('')}</div>`;
const zurueckZuProfil = titel => `<div class="sp-kopf"><a class="chip" href="#profil">‹ Profil</a><h1>${titel}</h1></div>`;
const zeileZu = (ziel, titel, unter) => `<a class="ln-kachel" href="${ziel}"><span class="m"><b>${titel}</b><span class="mute small">${esc(unter)}</span></span><span class="mute">›</span></a>`;
const meldung = () => (S.error ? `<div class="err-msg">${esc(S.error)}</div>` : S.gespeichert ? '<div class="card tip">Gespeichert.</div>' : '');

/** Name und Schach-Accounts: beim Registrieren, beim ersten Start und unter Profil → Konto. */
function schachFelder() {
  const f = formState();
  return `<div class="card">
    <label for="f-name">Wie soll die App dich nennen?<small>So sehen dich auch deine Freunde.</small></label>
    <input id="f-name" data-f="name" type="text" value="${esc(f.name)}" maxlength="20" placeholder="z. B. Alex" autocomplete="given-name" spellcheck="false">
    <label for="f-cc0">Chess.com-Benutzername<small>Kein Chess.com-Passwort nötig. Bei mehreren Accounts zählt der Durchschnitt.</small></label>
    ${f.accounts.map((a, i) => `<div class="acc-zeile"><input id="f-cc${i}" data-acc="${i}" type="text" value="${esc(a)}" placeholder="${i ? 'Weiterer Benutzername' : 'z. B. magnuscarlsen'}" aria-label="Chess.com-Account ${i + 1}" autocapitalize="none" autocomplete="off" spellcheck="false">${f.accounts.length > 1 ? `<button type="button" class="acc-weg" data-act="acc-weg" data-i="${i}" aria-label="Account ${i + 1} entfernen">×</button>` : ''}</div>`).join('')}
    <button type="button" class="acc-mehr" data-act="acc-neu">+ Weiteren Account</button>
    <label for="f-li">Lichess-Benutzername (optional)</label>
    <input id="f-li" data-f="lichess" type="text" value="${esc(f.lichess)}" placeholder="z. B. DrNykterstein" autocapitalize="none" autocomplete="off" spellcheck="false">
  </div>`;
}
const zeitFeld = () => `<label>Zeit pro Tag</label>${seg('minutes', [30, 60, 90, 120], v => v + ' Min.')}`;

/** Erster Start: Konto erstellen, anmelden oder ohne Konto loslegen. */
function viewStart() {
  if (api.nutzer() || S.gast) {
    return `${sprachwahl('oben')}<h1>Dein Schach-Coach</h1><p class="sub">Gib deinen Benutzernamen ein. Die App holt deine Partien und baut dir einen Plan.</p>
      ${meldung()}${schachFelder()}<div class="card">${zeitFeld()}</div><button class="bigbtn" type="button" data-act="save">Los geht’s</button>
      ${api.nutzer() ? '' : '<p class="fr-fuss"><button type="button" class="fr-link" data-act="start-zurueck">Zurück</button></p>'}`;
  }
  return `${sprachwahl('oben')}<div class="pf-kopf pf-start"><img src="${new URL('../icon.svg', import.meta.url).href}" alt=""><h1>Dein Schach-Coach</h1><p class="sub">Deine Partien, dein Training und deine Freunde in einem Konto.</p></div>
    ${meldung()}<button class="bigbtn" type="button" data-act="start-neu">Konto erstellen</button><button class="bigbtn ghost" type="button" data-act="start-anmelden">Anmelden</button>
    <p class="fr-fuss"><button type="button" class="fr-link" data-act="start-gast">Ohne Konto starten</button></p>`;
}

// ------------------------------------------------------------ Profil: Übersicht und drei Unterseiten
function viewProfil() {
  const unter = (location.hash.split(':')[1] || '');
  if (unter === 'konto') return profilKonto();
  if (unter === 'einstellungen') return profilEinstellungen();
  if (unter === 'statistik') return zurueckZuProfil('Statistik') + gesamtHtml(heuteDaten()) + blindProfilHtml() + langzeitHtml()
    + '<p class="fr-fuss"><button type="button" class="fr-link" data-act="resync">Neue Partien laden</button></p>';
  ladeKonto();
  const p = S.profile, angemeldet = !!api.nutzer(), name = p.name || benutzername() || 'Du';
  const accounts = [...p.chesscom, ...(p.lichess ? [p.lichess] : [])].join(', ');
  return `<div class="pf-kopf"><button type="button" class="pf-bildknopf" data-act="bild-auf" aria-expanded="${!!S.bildWahl}" aria-label="Profilbild ändern">${avatar(p.bild, name, 'pf-bild')}<i aria-hidden="true">✎</i></button><h1>${esc(name)}</h1>
      <p class="sub">${benutzername() ? '@' + esc(benutzername()) : angemeldet ? esc(api.nutzer().email) : 'Ohne Konto'}</p></div>
    ${S.bildWahl ? bildWahl(p.bild) : ''}
    ${zeileZu('#profil:konto', 'Konto', accounts || 'Noch kein Schach-Account')}
    ${zeileZu('#profil:statistik', 'Statistik', 'Rating, Genauigkeit und Verlauf')}
    ${zeileZu('#profil:einstellungen', 'Einstellungen', 'Training, Analyse und Darstellung')}`;
}
/** Profilbild: eigenes Foto oder eine Figur. */
function bildWahl(bild) {
  return `<div class="card"><b>Profilbild</b>
    <label class="bigbtn" for="f-bild">Foto wählen</label><input id="f-bild" type="file" accept="image/*" hidden>
    <div class="pf-figuren">${FIGUREN.map(f => `<button type="button" data-act="bild" data-v="figur:${f}" class="${bild === 'figur:' + f ? 'on' : ''}" aria-label="Figur ${f}">${figurSvg(f, 'w')}</button>`).join('')}</div>
    ${bild ? '<button type="button" class="fr-link" data-act="bild" data-v="">Bild entfernen</button>' : ''}
    ${S.bildFehler ? `<div class="err-msg">${esc(S.bildFehler)}</div>` : ''}</div>`;
}
async function setzeBild(bild) {
  S.profile = { ...S.profile, bild };
  store.setProfile(S.profile);
  S.bildWahl = false; S.bildFehler = null; render(true);
  try { await speichereBild(bild); } catch (e) { S.bildFehler = e.message; S.bildWahl = true; render(true); }
}
function profilKonto() {
  return zurueckZuProfil('Konto') + meldung() + kontoDetails.oben() + '<h2>Deine Angaben</h2>' + schachFelder()
    + '<button class="bigbtn" type="button" data-act="save">Speichern</button>' + kontoDetails.unten();
}
function profilEinstellungen() {
  const f = formState();
  return zurueckZuProfil('Einstellungen') + meldung() + `<h2>Training</h2><div class="card">
      <label>Zahlen aus<small>Ohne Auswahl: Schnellschach (z. B. 10 Min.).</small></label>
      <div class="seg">${Object.entries(ZEITFORMATE).map(([k, n]) => `<button type="button" data-tc="${k}" class="${f.timeClass === k ? 'on' : ''}" aria-pressed="${f.timeClass === k}">${n}</button>`).join('')}</div>
      ${zeitFeld()}
      <label for="f-goal">Ziel-Rating (optional)<small>Leer lassen: nächste volle Hundert.</small></label>
      <input id="f-goal" data-f="goal" type="number" inputmode="numeric" value="${esc(f.goal)}" placeholder="z. B. 1200"></div>
    <h2>Analyse</h2><div class="card"><label>Genauigkeit<small>Genauer dauert länger.</small></label>${seg('depth', [10, 12, 14], v => ({ 10: 'Schnell', 12: 'Normal', 14: 'Genau' }[v]))}
      <label>Partien pro Durchgang</label>${seg('maxGames', [5, 10, 20])}</div>
    <div class="card"><b>Lichess-Puzzles verbinden (optional)</b>
      <p class="mute small" style="margin:6px 0 12px">Damit kennt die App deine schwachen Puzzle-Themen. Es wird nur Lesezugriff auf deine Puzzle-Statistik angefragt.</p>
      ${f.token ? '<p style="margin:0 0 8px">✓ Verbunden</p>' : ''}
      <button class="bigbtn ghost" type="button" data-act="li-login">Mit Lichess anmelden</button>
      <details style="border:0"><summary style="padding:10px 0">Oder Token einfügen</summary>
      <p class="mute small" style="margin-top:0">Auf lichess.org/account/oauth/token einen Token mit dem Recht «puzzle:read» erstellen und hier einfügen.</p>
      <input data-f="token" type="password" value="${esc(f.token)}" placeholder="lip_…" autocomplete="off"></details></div>
    <button class="bigbtn" type="button" data-act="save">Speichern</button>
    ${benachrichtigungen() ? '<h2>Benachrichtigungen</h2>' + benachrichtigungen() : ''}
    <h2>Darstellung</h2>${themeHtml()}
    <div class="card"><label>Sprache / Langue</label>${sprachwahl()}</div>
    <p class="fr-fuss"><button type="button" class="fr-link" data-act="wipe">Alle Daten auf diesem Gerät löschen</button></p>`;
}

/** Formular als Profilfelder; leere und doppelte Accounts fallen weg. */
function draftProfile() {
  const f = formState();
  const namen = f.accounts.flatMap(a => a.split(/[,\s]+/)).map(a => a.trim()).filter(Boolean);
  const chesscom = namen.filter((a, i) => namen.findIndex(b => b.toLowerCase() === a.toLowerCase()) === i);
  return { name: (f.name || '').trim(), chesscom, lichess: (f.lichess || '').trim(), timeClass: f.timeClass || '', minutes: Number(f.minutes) || 60, goal: Number(f.goal) || null, depth: Number(f.depth) || 12, maxGames: Number(f.maxGames) || 10 };
}
const OHNE_ACCOUNT = 'Bitte gib mindestens einen Benutzernamen von Chess.com oder Lichess ein.';
function saveForm() {
  const d = draftProfile();
  if (!d.chesscom.length && !d.lichess) { S.error = OHNE_ACCOUNT; render(true); return false; }
  // Gespeicherte Partien bleiben: gezeigt werden immer nur die der eingetragenen Accounts im gewählten Zeitformat.
  S.profile = { ...DEFAULT_PROFILE, ...(S.profile || {}), ...d, lichessToken: (formState().token || '').trim() };
  store.setProfile(S.profile);
  S.ratings = []; store.setRatings([]);
  S.error = null; S.form = null;
  return true;
}

// ------------------------------------------------------------ Ansichten
function viewHeute() { return heuteSeite(heuteDaten()); }

/** Kopf von «Partien»: Spielen, Verlauf und Fehler teilen sich einen Reiter, hier wird umgeschaltet. */
const partienKopf = (aktiv, unter = '') => `<h1>Partien</h1>${unter ? `<p class="sub">${unter}</p>` : ''}
  <div class="umschalter">${[['spielen', 'Spielen'], ['partien', 'Verlauf'], ['fehler', 'Fehler']].map(([k, n]) => `<a href="#${k}" class="${k === aktiv ? 'on' : ''}"${k === aktiv ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</div>`;

function viewPartien() {
  const all = meine();
  if (!all.length) return `${partienKopf('partien')}<div class="card mute">${S.syncing ? 'Die erste Analyse läuft …' : 'Noch keine analysierten Partien.'}</div>`;
  const accounts = [...new Set(all.map(g => g.account))];
  const games = S.filter === 'alle' ? all : all.filter(g => g.account === S.filter);
  let h = partienKopf('partien', `${accounts.length > 1 ? 'Alle Accounts zusammen' : esc(accounts[0] || '')} · ${ZEITFORMATE[zeitformat(S.profile)]}`);
  if (accounts.length > 1) h += `<div>${['alle', ...accounts].map(a => `<a class="chip" href="#partien" data-filter="${esc(a)}" style="${a === S.filter ? 'background:var(--accent);color:var(--accent-d);font-weight:700' : ''}">${a === 'alle' ? 'Alle' : esc(a)}</a>`).join('')}</div>`;
  h += '<div class="gitter">' + games.map(g => {
    const bad = g.counts.Blunder + g.counts.Mistake;
    const body = `<span class="res"></span><div class="m"><b>${esc(g.opening)}</b><span class="mute small">${esc(fmtDate(g.date))} · ${esc(g.color)} · ${esc(g.time_class || '')} · ${g.moves} Züge</span></div>
      <div class="r"><b>${g.accuracy != null ? Math.round(g.accuracy) + ' %' : '–'}</b>${bad} Fehler</div>`;
    if (g.pgn) return `<button type="button" class="game ${esc(g.result)}" data-rv="${esc(g.id)}">${body}</button>`;
    return g.url ? `<a class="game ${esc(g.result)}" href="${esc(g.url)}" target="_blank" rel="noopener">${body}</a>` : `<div class="game ${esc(g.result)}">${body}</div>`;
  }).join('') + '</div>';
  return h;
}

function bars(entries, cls) {
  if (!entries.length) return '<p class="mute small">Noch nichts gefunden.</p>';
  const max = Math.max(...entries.map(e => e[1]));
  return entries.map(([k, v]) => `<div style="margin:10px 0"><div class="row"><span>${esc(k)}</span><b>${v}</b></div><div class="bar ${cls || ''}"><i style="width:${(100 * v / max).toFixed(0)}%"></i></div></div>`).join('');
}
function viewFehler() {
  const games = meine().slice(0, 20);
  if (!games.length) return `${partienKopf('fehler')}<div class="card mute">${S.syncing ? 'Die erste Analyse läuft …' : 'Noch keine analysierten Partien.'}</div>`;
  const tag = {}, ph = {};
  for (const g of games) for (const e of g.errors) if (e.class !== 'Inaccuracy') {
    tag[e.tag || 'Sonstiger Fehler'] = (tag[e.tag || 'Sonstiger Fehler'] || 0) + 1;
    ph[e.phase] = (ph[e.phase] || 0) + 1;
  }
  const sorted = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  let h = partienKopf('fehler', `Aus deinen letzten ${games.length} Partien`);
  h += `<div class="gitter"><div class="card"><b>Was passiert am häufigsten?</b>${bars(sorted(tag), 'red')}</div>
    <div class="card"><b>Wann?</b>${bars(sorted(ph), 'amber')}</div></div>`;
  h += `<h2>Zum Nachspielen</h2><p class="mute small" style="margin:0 4px 10px">Stellung öffnen und erst selbst den besten Zug suchen.</p>`;
  h += '<div class="gitter">';
  for (const g of games.slice(0, 6)) {
    const errs = g.errors.filter(e => e.class !== 'Inaccuracy');
    if (!errs.length) continue;
    h += `<div class="card"><div class="row"><b>${esc(fmtDate(g.date))} · ${esc(g.opening)}</b><span class="mute small">${esc(g.result)}</span></div>`;
    for (const e of errs) {
      const fen = String(e.fen_before).replace(/ /g, '_');
      const col = g.color === 'Weiss' ? 'white' : 'black';
      h += `<div class="err"><span class="pill ${esc(e.class)}">${esc(e.class)}</span> Zug ${e.move_number}: <b>${esc(e.san)}</b>${e.best ? `, besser <b>${esc(e.best)}</b>` : ''}
        <div class="mute small" style="margin:4px 0 8px">${esc(e.tag || '')}</div>
        ${g.pgn ? `<button type="button" class="go ghost" data-rv="${esc(g.id)}" data-ply="${(e.move_number - 1) * 2 + (g.color === 'Weiss' ? 1 : 2)}" data-review="${esc(g.id)}:${e.move_number}">Zug ansehen</button>`
          : `<a class="go ghost" data-review="${esc(g.id)}:${e.move_number}" href="https://lichess.org/analysis/${esc(fen)}?color=${col}" target="_blank" rel="noopener">Stellung ansehen</a>`}</div>`;
    }
    h += '</div>';
  }
  h += '</div>';
  h += `<div class="card" style="padding:4px 14px;margin-top:18px"><details><summary>Vor jedem Zug</summary><div style="padding:0 4px 12px">${plan().rules.map((x, i) => `<div style="display:flex;gap:12px;padding:6px 0"><b style="color:var(--accent)">${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div></details></div>`;
  return h;
}

const QUICK = [['hangingPiece', 'Hanging piece'], ['fork', 'Fork'], ['pin', 'Pin'], ['skewer', 'Skewer'], ['mateIn1', 'Matt in 1'], ['mateIn2', 'Matt in 2'], ['backRankMate', 'Grundreihe'], ['discoveredAttack', 'Abzugsangriff']];
function viewPuzzles() {
  let h = `<h1>Puzzles</h1><p class="sub">Auf Lichess, gratis</p>
    <div class="card"><a class="go" style="display:block;text-align:center;padding:14px;margin-bottom:12px" href="https://lichess.org/training" target="_blank" rel="noopener">Puzzles starten</a>
    ${QUICK.map(([k, l]) => `<a class="chip" href="https://lichess.org/training/${k}" target="_blank" rel="noopener">${l}</a>`).join('')}
    <div style="margin-top:4px"><a class="chip" href="https://lichess.org/practice" target="_blank" rel="noopener">Practice</a><a class="chip" href="https://lichess.org/storm" target="_blank" rel="noopener">Storm</a><a class="chip" href="https://lichess.org/streak" target="_blank" rel="noopener">Streak</a></div></div>`;
  const L = S.puzzles;
  if (!L) return h + `<div class="card"><b>Deine Puzzle-Statistik</b><p class="mute small">Verbinde Lichess in den Einstellungen, dann zeigt die App deine schwächsten Themen und passt den Plan darauf an.</p><a class="go" href="#profil:einstellungen">Zu den Einstellungen</a></div>`;
  for (const days of ['7', '30']) {
    const p = L.periods && L.periods[days];
    if (!p) continue;
    h += `<h2>Letzte ${days} Tage</h2><div class="card"><div class="row"><span><b style="font-size:22px">${p.nb}</b> Puzzles</span><b>${p.win_rate ?? '–'} % richtig</b></div>`;
    if (days === '30') {
      const th = (p.themes || []).filter(t => t.nb >= 3 && t.win_rate != null).slice(0, 6);
      h += `<p class="mute small">Deine schwächsten Themen:</p>` + th.map(t =>
        `<div style="margin:10px 0"><div class="row"><a href="https://lichess.org/training/${esc(t.key)}" target="_blank" rel="noopener">${esc(t.theme)}</a><span class="mute small">${t.win_rate} % · ${t.nb}×</span></div><div class="bar ${t.win_rate < 60 ? 'red' : t.win_rate < 75 ? 'amber' : ''}"><i style="width:${t.win_rate}%"></i></div></div>`).join('');
    }
    h += '</div>';
  }
  return h;
}

const VIEWS = { heute: viewHeute, spielen: () => (imSpiel() ? '' : partienKopf('spielen')) + viewSpielen(), partien: viewPartien, fehler: viewFehler, puzzles: viewPuzzles, lernen: viewLernen, blind: viewBlind, freunde: viewOnline, freund: viewFreund, konto: viewKonto, online: viewOnlinePartie, duell: viewDuell, profil: viewProfil };

function render(keepScroll) {
  const y = scrollStand();
  const first = !S.profile;
  const tab = first ? (currentTab() === 'konto' ? 'konto' : 'start') : currentTab();
  document.body.dataset.tab = tab;   // für das Aussehen auf dem Laptop (web/web.css)
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.t === (tab === 'fehler' || tab === 'spielen' ? 'partien' : tab === 'online' || tab === 'duell' || tab === 'freund' ? 'freunde' : tab === 'konto' ? 'profil' : tab)));
  $('#nav').style.display = first ? 'none' : '';
  try {
    $('#view').innerHTML = tab === 'start' ? viewStart() : VIEWS[tab]();
    if (!first && tab !== 'heute') tagesStand(heuteDaten());   // Tagesstand auch merken, wenn man anderswo übt
  }
  catch (e) { $('#view').innerHTML = `<div class="card warn">Anzeige-Fehler: ${esc(e.message)}</div>`; }
  scrolleZu(keepScroll ? y : 0);
}

// ------------------------------------------------------------ Ereignisse
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-filter],[data-seg],[data-tc],[data-act],[data-review],[data-start],[data-rv]');
  if (!t) return;
  if (t.dataset.review) {   // angesehene Fehlerstellung zählt für die Tagesaufgabe; der Link öffnet sich normal
    const datum = isoVon(new Date()), alt = store.get('tag.fehler', {});
    const ids = alt.datum === datum ? alt.ids : [];
    if (!ids.includes(t.dataset.review)) store.set('tag.fehler', { datum, ids: [...ids, t.dataset.review] });
    if (!t.dataset.rv) return;
  }
  if (t.dataset.rv) {
    const g = S.games.find(x => x.id === t.dataset.rv);
    if (g && g.pgn) zeigeFremd(g, Number(t.dataset.ply) || 0);
    return;
  }
  if (t.dataset.filter) { e.preventDefault(); S.filter = t.dataset.filter; render(true); return; }
  if (t.dataset.start) { S.gast = true; if (location.hash === '#heute') render(false); return; }   // «Ohne Konto weiter» beim ersten Start
  if (t.dataset.seg) { formState()[t.dataset.seg] = Number(t.dataset.v); render(true); return; }
  if (t.dataset.tc) { const f = formState(); f.timeClass = f.timeClass === t.dataset.tc ? '' : t.dataset.tc; render(true); return; }
  const act = t.dataset.act;
  if (act === 'acc-neu') { formState().accounts.push(''); render(true); $(`#f-cc${formState().accounts.length - 1}`)?.focus(); }
  else if (act === 'acc-weg') { formState().accounts.splice(Number(t.dataset.i), 1); render(true); }
  else if (act === 'save') {
    const first = !S.profile;
    const draft = { ...formState() };
    if (!saveForm()) return;
    S.error = null; S.gespeichert = !first; render(!first);
    if (first) location.hash = '#heute';
    await sync();
    if (first && S.error && !meine().length) { // Anmeldung fehlgeschlagen: zurück zum Formular
      const msg = S.error; S.profile = null; store.setProfile(null); S.form = draft; S.error = msg; S.progress = null; banner(); render(false);
    }
  } else if (act === 'start-neu' || act === 'start-anmelden') { kontoModus(act === 'start-neu' ? 'neu' : 'anmelden'); location.hash = '#konto'; }
  else if (act === 'start-gast' || act === 'start-zurueck') { S.gast = act === 'start-gast'; S.error = null; render(false); }
  else if (act === 'abmelden') await abmelden();
  else if (act === 'bild-auf') { S.bildWahl = !S.bildWahl; S.bildFehler = null; render(true); }
  else if (act === 'bild') await setzeBild(t.dataset.v);
  else if (act === 'resync') { location.hash = '#heute'; await sync(); }
  else if (act === 'li-login') { store.setProfile({ ...(S.profile || DEFAULT_PROFILE), ...draftProfile() }); await src.lichessLogin(); }
  else if (act === 'wipe') {
    if (confirm('Alle Daten auf diesem Gerät löschen? Ein Konto und das dort Gespeicherte bleiben bestehen.')) {
      await pushAusschalten(api).catch(() => {}); await api.abmelden();
      leereGeraet(localStorage); store.clear(); location.hash = ''; location.reload();
    }
  }
});
document.addEventListener('input', e => {
  const d = e.target && e.target.dataset;
  if (!d) return;
  if (d.f) formState()[d.f] = e.target.value;
  if (d.acc != null) formState().accounts[Number(d.acc)] = e.target.value;
});
document.addEventListener('change', async e => {
  if (!e.target || e.target.id !== 'f-bild' || !e.target.files[0]) return;
  try { await setzeBild(await bildAusDatei(e.target.files[0])); }
  catch (err) { S.bildFehler = err.message; render(true); }
});
// Zurück von Chess.com oder Lichess: neu zeichnen und die heutigen Partien neu zählen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.profile) return;
  if (currentTab() === 'heute') render(true);
  if (Date.now() - S.gezaehlt > 20000) zaehleHeute();
});
// iPhone: Nach dem Schliessen der Tastatur bleibt die Ansicht manchmal verschoben. Zurücksetzen, wenn kein Feld mehr aktiv ist.
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) window.scrollTo(0, 0); }, 80));
window.addEventListener('hashchange', () => { S.bildWahl = false; S.form = null; S.gespeichert = false; S.error = S.profile ? S.error : null; render(false); });
// Beim Registrieren gehören Name und Schach-Accounts gleich zum Konto
kontoHaken({
  felder: () => `<h2>Dein Schach</h2>${schachFelder()}<div class="card">${zeitFeld()}</div>`,
  pruefe: () => { const d = draftProfile(); return d.chesscom.length || d.lichess ? '' : OHNE_ACCOUNT; },
  name: () => draftProfile().name,
  speichere: () => { saveForm(); },
});

startBlind(() => render(true));
startLernen(() => render(true));
startSpiel(() => { if (currentTab() === 'spielen') render(true); }, store);
fremdHaken((id, acc) => {   // die gründliche Analyse ist genauer: ihre Zahl gilt auch in der Liste
  const g = S.games.find(x => x.id === id);
  if (g && acc != null) { g.accuracy = acc; store.setGames(S.games); }
});
navigator.storage?.persist?.();   // bittet den Browser, die gespeicherten Daten nicht von selbst zu löschen
startHeute(() => render(true), store);
startBogen();
startOnline(() => { if (['freunde', 'freund', 'konto', 'online', 'duell', 'profil'].includes(currentTab())) render(true); }, store);

// ------------------------------------------------------------ Start
function startWeg() {
  const el = $('#start');
  if (!el) return;
  setTimeout(() => { el.classList.add('weg'); setTimeout(() => el.remove(), 320); }, startRest(performance.now(), window.startSeit || 0));
}

(async () => {
  try {
    const token = await src.lichessHandleRedirect();
    if (token) {
      const base = S.profile || { ...DEFAULT_PROFILE };
      S.profile = { ...base, lichessToken: token };
      if (!S.profile.lichess) { try { const r = await fetch('https://lichess.org/api/account', { headers: { Authorization: 'Bearer ' + token } }); if (r.ok) S.profile.lichess = (await r.json()).username || ''; } catch (e) { /* egal */ } }
      if (S.profile.chesscom.length || S.profile.lichess) store.setProfile(S.profile); else S.profile = null;
      S.form = null;
    }
  } catch (e) { S.error = e.message; }
  // Einmal am Anfang nach dem Konto fragen (lässt sich überspringen)
  if (S.profile && !api.nutzer() && !localStorage.getItem('sc.kontoFrage') && !location.hash.includes(':')) { localStorage.setItem('sc.kontoFrage', '1'); location.hash = '#konto'; }
  render(false); banner(); startWeg();
  if (S.profile) {
    const stale = Date.now() - store.lastSync() > 60 * 60 * 1000;
    const anders = !S.ratings.length || S.ratings.some(r => r.cls !== zeitformat(S.profile) || r.v !== STAND);
    if (stale || anders || !meine().length) sync(); else zaehleHeute();
  }
})();
