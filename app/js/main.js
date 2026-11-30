// Oberfläche und Ablauf: Anmeldung -> Partien laden -> im Browser analysieren -> Plan anzeigen.
import { Engine } from './engine.js';
import { analyzeGame } from './analyze.js';
import * as src from './sources.js';
import { buildPlan, nextGoal } from './plan.js';
import { store, DEFAULT_PROFILE } from './store.js';
import { viewBlind, startBlind } from './blind.js';
import { viewLernen, startLernen } from './lernen.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => { if (!d) return ''; const p = String(d).slice(0, 10).split('-'); return p.length === 3 ? `${p[2]}.${p[1]}.` : d; };

const S = {
  profile: store.profile(), games: store.games(), ratings: store.ratings(), puzzles: store.puzzles(),
  syncing: false, progress: null, error: null, form: null, filter: 'alle', engine: null, stop: false,
};

// ------------------------------------------------------------ Ablauf
function banner() {
  const el = $('#banner');
  if (S.progress) {
    el.innerHTML = `<div class="b">${esc(S.progress.text)}<div class="prog"><i style="width:${Math.round((S.progress.pct || 0) * 100)}%"></i></div></div>`;
  } else if (S.error) {
    el.innerHTML = `<div class="b" style="background:#4d2422;border-color:#6b2f2c">${esc(S.error)}</div>`;
  } else el.innerHTML = '';
}

function primaryRatings() {
  const cc = S.ratings.filter(r => r.source === 'chess.com');
  return cc.length ? cc : S.ratings;
}

async function sync() {
  const p = S.profile;
  if (S.syncing || !p) return;
  S.syncing = true; S.error = null; S.progress = { text: 'Lade Partien …', pct: 0 }; banner();
  let engine = null;
  try {
    const lists = [], ratings = [];
    for (const u of p.chesscom) {
      const r = await src.fetchChessCom(u, { limit: 30 });
      lists.push(...r.games.slice(0, p.maxGames));
      if (r.rating) ratings.push({ label: u, value: r.rating.value, cls: r.rating.cls, source: 'chess.com' });
    }
    if (p.lichess) {
      const r = await src.fetchLichessGames(p.lichess, { limit: 30 });
      lists.push(...r.games.slice(0, p.maxGames));
      if (r.rating) ratings.push({ label: p.lichess, value: r.rating.value, cls: r.rating.cls, source: 'lichess' });
    }
    if (!lists.length && !S.games.length) throw new Error('Keine Standard-Partien gefunden. Spiel ein paar Partien und lade danach neu.');
    S.ratings = ratings; store.setRatings(ratings);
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
  }
}

// ------------------------------------------------------------ Hilfen
const currentTab = () => { const t = (location.hash || '#heute').slice(1); return VIEWS[t] ? t : 'heute'; };
const plan = () => buildPlan({ profile: S.profile, ratings: primaryRatings(), games: S.games, puzzles: S.puzzles });

function ring(pct) {
  const r = 40, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, pct));
  return `<div class="ring"><svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="${r}" fill="none" stroke="#272a25" stroke-width="10"/>
    <circle cx="48" cy="48" r="${r}" fill="none" stroke="#c9a45f" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c * v).toFixed(1)} ${c.toFixed(1)}"/></svg><b>${Math.round(v * 100)}%</b></div>`;
}
function taskHtml(t) {
  const done = store.done(t.id);
  let link = '';
  if (t.url) link = `<a class="go" href="${esc(t.url)}" target="_blank" rel="noopener">Los</a>`;
  else if (t.kind === 'review') link = `<a class="go ghost" href="#fehler">Ansehen</a>`;
  return `<div class="task ${done ? 'done' : ''}"><input type="checkbox" data-k="${esc(t.id)}" ${done ? 'checked' : ''} aria-label="erledigt">
    <div class="t"><b>${esc(t.title)}</b><span class="mute small">${t.minutes} Min.</span></div>${link}</div>`;
}

// ------------------------------------------------------------ Anmeldung / Profil
function formState() {
  if (!S.form) {
    const p = S.profile || DEFAULT_PROFILE;
    S.form = { chesscom: p.chesscom.join(', '), lichess: p.lichess, token: p.lichessToken, minutes: p.minutes, goal: p.goal || '', depth: p.depth, maxGames: p.maxGames };
  }
  return S.form;
}
function viewForm(first) {
  const f = formState();
  const seg = (name, values, fmt = v => v) => `<div class="seg">${values.map(v => `<button type="button" data-seg="${name}" data-v="${v}" class="${String(f[name]) === String(v) ? 'on' : ''}">${fmt(v)}</button>`).join('')}</div>`;
  let h = first
    ? `<h1>Dein Schach-Coach</h1><p class="sub">Gib deinen Benutzernamen ein. Die App holt deine Partien, analysiert sie auf deinem Gerät und baut dir einen Plan nur für dich. Kein Passwort nötig.</p>`
    : `<h1>Profil</h1><p class="sub">Alle Daten bleiben auf diesem Gerät.</p>`;
  if (S.error && first) h += `<div class="err-msg">${esc(S.error)}</div>`;
  h += `<div class="card">
    <label for="f-cc">Chess.com-Benutzername<small>Mehrere Accounts mit Komma trennen. Deine Partien sind öffentlich, kein Login nötig.</small></label>
    <input id="f-cc" data-f="chesscom" type="text" value="${esc(f.chesscom)}" placeholder="z. B. magnuscarlsen" autocapitalize="none" autocomplete="off" spellcheck="false">
    <label for="f-li">Lichess-Benutzername (optional)</label>
    <input id="f-li" data-f="lichess" type="text" value="${esc(f.lichess)}" placeholder="z. B. DrNykterstein" autocapitalize="none" autocomplete="off" spellcheck="false">
    <label>Zeit pro Tag</label>${seg('minutes', [30, 60, 90, 120], v => v + ' Min.')}
    <label for="f-goal">Ziel-Rating (optional)<small>Leer lassen: nächste volle Hundert.</small></label>
    <input id="f-goal" data-f="goal" type="number" inputmode="numeric" value="${esc(f.goal)}" placeholder="z. B. 1200">
  </div>`;
  h += `<div class="card"><b>Lichess-Puzzles verbinden (optional)</b>
    <p class="mute small" style="margin:6px 0 12px">Damit kennt die App deine schwachen Puzzle-Themen. Es wird nur Lesezugriff auf deine Puzzle-Statistik angefragt.</p>
    ${f.token ? '<p style="margin:0 0 8px">✓ Verbunden</p>' : ''}
    <button class="bigbtn ghost" type="button" data-act="li-login">Mit Lichess anmelden</button>
    <details style="border:0"><summary style="padding:10px 0">Oder Token einfügen</summary>
    <p class="mute small" style="margin-top:0">Auf lichess.org/account/oauth/token einen Token mit dem Recht «puzzle:read» erstellen und hier einfügen.</p>
    <input data-f="token" type="password" value="${esc(f.token)}" placeholder="lip_…" autocomplete="off"></details></div>`;
  if (!first) {
    h += `<div class="card"><b>Analyse</b>
      <label>Genauigkeit<small>Genauer dauert länger.</small></label>${seg('depth', [10, 12, 14], v => ({ 10: 'Schnell', 12: 'Normal', 14: 'Genau' }[v]))}
      <label>Partien pro Durchgang</label>${seg('maxGames', [5, 10, 20])}</div>`;
  }
  h += `<button class="bigbtn" type="button" data-act="save">${first ? 'Los geht’s' : 'Speichern und neu laden'}</button>`;
  if (!first) {
    h += `<button class="bigbtn ghost" type="button" data-act="resync">Jetzt neue Partien laden</button>
      <button class="bigbtn danger" type="button" data-act="wipe">Alle Daten auf diesem Gerät löschen</button>
      <p class="mute small" style="text-align:center">Die Analyse nutzt Stockfish und läuft komplett im Browser.</p>`;
  }
  return h;
}

function saveForm() {
  const f = formState();
  const cc = f.chesscom.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
  const li = (f.lichess || '').trim();
  if (!cc.length && !li) { S.error = 'Bitte gib mindestens einen Benutzernamen ein.'; render(true); return false; }
  const old = S.profile;
  S.profile = {
    ...DEFAULT_PROFILE, ...(old || {}), chesscom: cc, lichess: li, lichessToken: (f.token || '').trim(),
    minutes: Number(f.minutes) || 60, goal: Number(f.goal) || null, depth: Number(f.depth) || 12, maxGames: Number(f.maxGames) || 10,
  };
  store.setProfile(S.profile);
  // Andere Accounts als vorher: alte Partien verwerfen
  const names = a => JSON.stringify(a.map(x => x.toLowerCase()).sort());
  if (old && (names(old.chesscom) !== names(cc) || old.lichess.toLowerCase() !== li.toLowerCase())) {
    S.games = []; S.ratings = []; store.setGames([]); store.setRatings([]);
  }
  S.error = null; S.form = null;
  return true;
}

// ------------------------------------------------------------ Ansichten
function viewHeute() {
  const p = plan();
  const now = new Date(), idx = (now.getDay() + 6) % 7, today = p.days[idx], tasks = today.tasks;
  const doneN = tasks.filter(t => store.done(t.id)).length;
  const hour = now.getHours();
  const hello = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
  const r = p.rating, st = p.stats, cur = r.average;
  const next = r.goal;
  const pct = cur ? (cur - (next - 300)) / 300 : 0;
  let h = `<h1>${hello}</h1><p class="sub">${esc(today.name)}, ${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.</p>`;
  if (p.warning) h += `<div class="card warn"><b>Heute Pause</b><br>${esc(p.warning)}</div>`;
  h += `<div class="card"><div class="hero"><div><div class="mute small">Rating${r.accounts.length > 1 ? ' (Ø deiner Accounts)' : ''}</div><div class="big">${cur ?? '–'}</div>
      <div class="mute small" style="margin-top:6px">${cur && cur < next ? `Noch ${next - cur} bis ${next}` : `Ziel ${next}`}</div></div>${ring(pct)}</div>
    ${st.games ? `<div class="stats"><div class="stat"><b>${st.wins}/${st.games}</b><span>Siege</span></div>
      <div class="stat"><b>${st.avg_accuracy != null ? Math.round(st.avg_accuracy) + ' %' : '–'}</b><span>Genauigkeit</span></div>
      <div class="stat"><b>${st.blunders_per_game ?? '–'}</b><span>Blunder</span></div></div>` : ''}
    <div style="margin-top:12px"><span class="lvl">Stufe: ${esc(p.level.label)}</span><span class="lvl">Zeitformat: ${esc(p.level.tc)}</span></div>
    <div class="mute small">${r.accounts.map(a => `${esc(a.label)} ${a.value} (${esc(a.cls)})`).join(' · ')}</div></div>`;
  h += `<h2>Heute · ${doneN} von ${tasks.length}</h2><div class="card"><div class="prog"><i style="width:${tasks.length ? 100 * doneN / tasks.length : 0}%"></i></div>${tasks.map(taskHtml).join('')}${doneN === tasks.length ? '<p style="text-align:center;margin:12px 0 2px"><b>Alles erledigt. Stark!</b></p>' : ''}</div>`;
  h += `<div class="card tip"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c9a45f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.4 1 2.5h6c0-1.1.3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg><div>${esc(p.level.tip)}${st.games ? '' : '<br><span class="mute">Sobald deine Partien analysiert sind, wird der Plan auf deine echten Fehler zugeschnitten.</span>'}</div></div>`;
  const m = p.focus.main, s = p.focus.second;
  h += `<h2>Diese Woche</h2><div class="card"><div class="row"><b style="font-size:18px">${esc(m.tag)}</b><a class="go" href="${esc(m.url)}" target="_blank" rel="noopener">Puzzles</a></div>
    <p class="mute" style="margin:8px 0 0">${esc(m.advice)}</p>
    <div class="row" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><span>Zweites Thema: <b>${esc(s.tag)}</b></span><a class="go ghost" href="${esc(s.url)}" target="_blank" rel="noopener">Puzzles</a></div></div>`;
  h += `<h2>Vor jedem Zug</h2><div class="card">${p.rules.map((x, i) => `<div style="display:flex;gap:12px;padding:7px 0"><b style="color:var(--accent)">${i + 1}</b><span>${esc(x)}</span></div>`).join('')}</div>`;
  h += `<h2>Mehr</h2><div class="card" style="padding:4px 14px"><details><summary>Ganze Woche</summary>${p.days.map((d, i) => `<details ${i === idx ? 'open' : ''} style="margin-left:6px"><summary>${esc(d.name)}</summary>${d.tasks.map(taskHtml).join('')}</details>`).join('')}</details>
    <details><summary>Als App installieren</summary><div style="padding:0 4px 14px" class="small mute">iPhone: Teilen → «Zum Home-Bildschirm». Android: Menü ⋮ → «App installieren».</div></details></div>`;
  return h;
}

function viewPartien() {
  const all = S.games;
  if (!all.length) return `<h1>Partien</h1><div class="card mute">${S.syncing ? 'Die erste Analyse läuft …' : 'Noch keine analysierten Partien.'}</div>`;
  const accounts = [...new Set(all.map(g => g.account))];
  const games = S.filter === 'alle' ? all : all.filter(g => g.account === S.filter);
  let h = `<h1>Partien</h1><p class="sub">${accounts.length > 1 ? 'Alle Accounts zusammen' : esc(accounts[0] || '')}</p>`;
  if (accounts.length > 1) h += `<div>${['alle', ...accounts].map(a => `<a class="chip" href="#partien" data-filter="${esc(a)}" style="${a === S.filter ? 'background:var(--accent);color:var(--accent-d);font-weight:700' : ''}">${a === 'alle' ? 'Alle' : esc(a)}</a>`).join('')}</div>`;
  h += games.map(g => {
    const bad = g.counts.Blunder + g.counts.Mistake;
    const body = `<span class="res"></span><div class="m"><b>${esc(g.opening)}</b><span class="mute small">${esc(fmtDate(g.date))} · ${esc(g.color)} · ${esc(g.time_class || '')} · ${g.moves} Züge</span></div>
      <div class="r"><b>${g.accuracy != null ? Math.round(g.accuracy) + ' %' : '–'}</b>${bad} Fehler</div>`;
    return g.url ? `<a class="game ${esc(g.result)}" href="${esc(g.url)}" target="_blank" rel="noopener">${body}</a>` : `<div class="game ${esc(g.result)}">${body}</div>`;
  }).join('');
  return h;
}

function bars(entries, cls) {
  if (!entries.length) return '<p class="mute small">Noch nichts gefunden.</p>';
  const max = Math.max(...entries.map(e => e[1]));
  return entries.map(([k, v]) => `<div style="margin:10px 0"><div class="row"><span>${esc(k)}</span><b>${v}</b></div><div class="bar ${cls || ''}"><i style="width:${(100 * v / max).toFixed(0)}%"></i></div></div>`).join('');
}
function viewFehler() {
  const games = S.games.slice(0, 20);
  if (!games.length) return `<h1>Fehler</h1><div class="card mute">${S.syncing ? 'Die erste Analyse läuft …' : 'Noch keine analysierten Partien.'}</div>`;
  const tag = {}, ph = {};
  for (const g of games) for (const e of g.errors) if (e.class !== 'Inaccuracy') {
    tag[e.tag || 'Sonstiger Fehler'] = (tag[e.tag || 'Sonstiger Fehler'] || 0) + 1;
    ph[e.phase] = (ph[e.phase] || 0) + 1;
  }
  const sorted = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  let h = `<h1>Fehler</h1><p class="sub">Aus deinen letzten ${games.length} Partien</p>`;
  h += `<div class="card"><b>Was passiert am häufigsten?</b>${bars(sorted(tag), 'red')}</div>`;
  h += `<div class="card"><b>Wann?</b>${bars(sorted(ph), 'amber')}</div>`;
  h += `<h2>Zum Nachspielen</h2><p class="mute small" style="margin:0 4px 10px">Stellung öffnen und erst selbst den besten Zug suchen.</p>`;
  for (const g of games.slice(0, 6)) {
    const errs = g.errors.filter(e => e.class !== 'Inaccuracy');
    if (!errs.length) continue;
    h += `<div class="card"><div class="row"><b>${esc(fmtDate(g.date))} · ${esc(g.opening)}</b><span class="mute small">${esc(g.result)}</span></div>`;
    for (const e of errs) {
      const fen = String(e.fen_before).replace(/ /g, '_');
      const col = g.color === 'Weiss' ? 'white' : 'black';
      h += `<div class="err"><span class="pill ${esc(e.class)}">${esc(e.class)}</span> Zug ${e.move_number}: <b>${esc(e.san)}</b>${e.best ? `, besser <b>${esc(e.best)}</b>` : ''}
        <div class="mute small" style="margin:4px 0 8px">${esc(e.tag || '')}</div>
        <a class="go ghost" href="https://lichess.org/analysis/${esc(fen)}?color=${col}" target="_blank" rel="noopener">Stellung ansehen</a></div>`;
    }
    h += '</div>';
  }
  return h;
}

const QUICK = [['hangingPiece', 'Hanging piece'], ['fork', 'Fork'], ['pin', 'Pin'], ['skewer', 'Skewer'], ['mateIn1', 'Matt in 1'], ['mateIn2', 'Matt in 2'], ['backRankMate', 'Grundreihe'], ['discoveredAttack', 'Abzugsangriff']];
function viewPuzzles() {
  let h = `<h1>Puzzles</h1><p class="sub">Auf Lichess, gratis</p>
    <div class="card"><a class="go" style="display:block;text-align:center;padding:14px;margin-bottom:12px" href="https://lichess.org/training" target="_blank" rel="noopener">Puzzles starten</a>
    ${QUICK.map(([k, l]) => `<a class="chip" href="https://lichess.org/training/${k}" target="_blank" rel="noopener">${l}</a>`).join('')}
    <div style="margin-top:4px"><a class="chip" href="https://lichess.org/practice" target="_blank" rel="noopener">Practice</a><a class="chip" href="https://lichess.org/storm" target="_blank" rel="noopener">Storm</a><a class="chip" href="https://lichess.org/streak" target="_blank" rel="noopener">Streak</a></div></div>`;
  const L = S.puzzles;
  if (!L) return h + `<div class="card"><b>Deine Puzzle-Statistik</b><p class="mute small">Verbinde Lichess im Profil, dann zeigt die App deine schwächsten Themen und passt den Plan darauf an.</p><a class="go" href="#profil">Zum Profil</a></div>`;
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

const VIEWS = { heute: viewHeute, partien: viewPartien, fehler: viewFehler, puzzles: viewPuzzles, lernen: viewLernen, blind: viewBlind, profil: () => viewForm(false) };

function render(keepScroll) {
  const y = window.scrollY;
  const first = !S.profile;
  const tab = first ? 'start' : currentTab();
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  $('#nav').style.display = first ? 'none' : '';
  try { $('#view').innerHTML = first ? viewForm(true) : VIEWS[tab](); }
  catch (e) { $('#view').innerHTML = `<div class="card warn">Anzeige-Fehler: ${esc(e.message)}</div>`; }
  window.scrollTo(0, keepScroll ? y : 0);
}

// ------------------------------------------------------------ Ereignisse
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-filter],[data-seg],[data-act]');
  if (!t) return;
  if (t.dataset.filter) { e.preventDefault(); S.filter = t.dataset.filter; render(true); return; }
  if (t.dataset.seg) { formState()[t.dataset.seg] = Number(t.dataset.v); render(true); return; }
  const act = t.dataset.act;
  if (act === 'save') {
    const first = !S.profile;
    const draft = { ...formState() };
    if (!saveForm()) return;
    S.error = null; render(false);
    if (first) location.hash = '#heute';
    await sync();
    if (first && S.error && !S.games.length) { // Anmeldung fehlgeschlagen: zurück zum Formular
      const msg = S.error; S.profile = null; store.setProfile(null); S.form = draft; S.error = msg; S.progress = null; banner(); render(false);
    }
  } else if (act === 'resync') { location.hash = '#heute'; await sync(); }
  else if (act === 'li-login') { saveFormDraft(); store.setProfile({ ...(S.profile || DEFAULT_PROFILE), ...draftProfile() }); await src.lichessLogin(); }
  else if (act === 'wipe') {
    if (confirm('Alle Daten auf diesem Gerät löschen?')) { store.clear(); location.hash = ''; location.reload(); }
  }
});
function draftProfile() {
  const f = formState();
  return { chesscom: f.chesscom.split(/[,\s]+/).map(s => s.trim()).filter(Boolean), lichess: (f.lichess || '').trim(), minutes: Number(f.minutes) || 60, goal: Number(f.goal) || null, depth: Number(f.depth) || 12, maxGames: Number(f.maxGames) || 10 };
}
function saveFormDraft() { /* Formularwerte stehen schon in S.form (input-Ereignis) */ }
document.addEventListener('input', e => {
  const k = e.target && e.target.dataset && e.target.dataset.f;
  if (k) formState()[k] = e.target.value;
});
document.addEventListener('change', e => {
  const k = e.target && e.target.dataset && e.target.dataset.k;
  if (!k) return;
  store.setDone(k, e.target.checked);
  render(true);
});
window.addEventListener('hashchange', () => { S.form = null; render(false); });

startBlind(() => render(true));
startLernen(() => render(true));

// ------------------------------------------------------------ Start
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
  render(false); banner();
  if (S.profile) {
    const stale = Date.now() - store.lastSync() > 60 * 60 * 1000;
    if (stale || !S.games.length) sync();
  }
})();
