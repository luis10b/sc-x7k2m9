// Datenquellen: Chess.com (öffentliche API, nur Benutzername) und Lichess (Benutzername, optional Token).
// Alles läuft direkt im Browser. Es gibt keinen Server und keine Weitergabe von Daten.

async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

const CC = 'https://api.chess.com/pub/player/';
const LI = 'https://lichess.org';

function openingFromEcoUrl(pgn) {
  const m = /\[ECOUrl "([^"]+)"\]/.exec(pgn || '');
  if (!m) return null;
  let name = m[1].replace(/\/$/, '').split('/').pop();
  name = name.split(/-\d+\./)[0];
  return name.replace(/-/g, ' ');
}

function ccResult(r) {
  if (r === 'win') return 'Sieg';
  if (['checkmated', 'timeout', 'resigned', 'abandoned', 'lose', 'kingofthehill', 'threecheck', 'bughousepartnerlose'].includes(r)) return 'Niederlage';
  return 'Remis';
}

/** Lädt die neuesten Partien eines Chess.com-Accounts in einem Zeitformat (rapid, blitz, bullet). */
export async function fetchChessCom(user, { limit = 20, maxArchives = 6, timeClass = 'rapid' } = {}) {
  const u = user.trim();
  let archives;
  try {
    archives = (await getJSON(`${CC}${encodeURIComponent(u)}/games/archives`)).archives || [];
  } catch (e) {
    if (e.status === 404) throw new Error(`Chess.com-Benutzer «${u}» nicht gefunden.`);
    throw new Error('Chess.com ist gerade nicht erreichbar. Versuch es später nochmal.');
  }
  const games = [];
  for (const url of archives.slice(-maxArchives).reverse()) {
    if (games.length >= limit) break;
    let month;
    try { month = await getJSON(url); } catch (e) { continue; }
    for (const g of (month.games || []).slice().reverse()) {
      if (g.rules !== 'chess' || !g.pgn || (timeClass && g.time_class !== timeClass)) continue;
      const white = g.white.username.toLowerCase() === u.toLowerCase();
      const me = white ? g.white : g.black, opp = white ? g.black : g.white;
      games.push({
        id: 'cc:' + (String(g.url).match(/(\d+)$/) || [, g.uuid])[1],
        source: 'chess.com', account: u, url: g.url, pgn: g.pgn, me: white ? 'w' : 'b',
        result: ccResult(me.result), timeClass: g.time_class,
        date: new Date((g.end_time || 0) * 1000).toISOString().slice(0, 10), ts: g.end_time || 0,
        myRating: me.rating, oppRating: opp.rating, opening: openingFromEcoUrl(g.pgn),
      });
      if (games.length >= limit) break;
    }
  }
  // Aktuelles Rating im gewählten Zeitformat
  let rating = null, gesamt = null;
  if (!timeClass) return { games, rating, gesamt };   // alle Formate: nur die Partien
  try {
    const stats = await getJSON(`${CC}${encodeURIComponent(u)}/stats`);
    const s = stats['chess_' + timeClass];
    const v = s && s.last && s.last.rating;
    if (v) rating = { value: v, cls: timeClass };
    if (s && s.record) gesamt = { siege: s.record.win || 0, niederlagen: s.record.loss || 0, remis: s.record.draw || 0, best: (s.best && s.best.rating) || null };
  } catch (e) { /* Rating aus der letzten Partie nehmen */ }
  if (!rating && games.length) rating = { value: games[0].myRating, cls: timeClass };
  return { games, rating, gesamt };
}

/** Lädt die neuesten Partien eines Lichess-Accounts in einem Zeitformat. */
export async function fetchLichessGames(user, { limit = 20, timeClass = 'rapid' } = {}) {
  const u = user.trim();
  let text;
  try {
    const r = await fetch(`${LI}/api/games/user/${encodeURIComponent(u)}?max=${limit}${timeClass ? '&perfType=' + timeClass : ''}&pgnInJson=true&opening=true`,
      { headers: { Accept: 'application/x-ndjson' } });
    if (r.status === 404) throw new Error(`Lichess-Benutzer «${u}» nicht gefunden.`);
    if (!r.ok) throw new Error('Lichess ist gerade nicht erreichbar.');
    text = await r.text();
  } catch (e) {
    if (e.message.startsWith('Lichess')) throw e;
    throw new Error('Lichess ist gerade nicht erreichbar.');
  }
  const games = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const g = JSON.parse(line);
    if (g.variant && g.variant !== 'standard') continue;
    const wn = g.players?.white?.user?.name, bn = g.players?.black?.user?.name;
    const white = (wn || '').toLowerCase() === u.toLowerCase();
    if (!white && (bn || '').toLowerCase() !== u.toLowerCase()) continue;
    const me = white ? g.players.white : g.players.black, opp = white ? g.players.black : g.players.white;
    let result = 'Remis';
    if (g.winner) result = (g.winner === 'white') === white ? 'Sieg' : 'Niederlage';
    if (!g.pgn) continue;
    games.push({
      id: 'li:' + g.id, source: 'lichess', account: u, url: `${LI}/${g.id}`, pgn: g.pgn, me: white ? 'w' : 'b',
      result, timeClass: g.speed, date: new Date(g.createdAt).toISOString().slice(0, 10), ts: Math.floor(g.createdAt / 1000),
      myRating: me.rating, oppRating: opp.rating, opening: g.opening ? g.opening.name : null,
    });
  }
  let rating = null, gesamt = null;
  if (!timeClass) return { games, rating, gesamt };
  try {
    const info = await getJSON(`${LI}/api/user/${encodeURIComponent(u)}`);
    const perf = info.perfs && info.perfs[timeClass];
    if (perf && perf.games && perf.rating) { rating = { value: perf.rating, cls: timeClass }; gesamt = { partien: perf.games }; }
  } catch (e) { /* egal */ }
  if (!rating && games.length) rating = { value: games[0].myRating, cls: timeClass };
  return { games, rating, gesamt };
}

/** Für die Rating-Karte: alle Partien der letzten zwei Monate eines Accounts und die heutigen Werte je Zeitformat. */
export async function fetchWertungen(quelle, user) {
  const u = user.trim(), lichess = quelle === 'lichess';
  const { games } = lichess ? await fetchLichessGames(u, { limit: 100, timeClass: '' }) : await fetchChessCom(u, { limit: 3000, maxArchives: 2, timeClass: '' });
  const aktuell = {};
  try {
    const d = await getJSON(lichess ? `${LI}/api/user/${encodeURIComponent(u)}` : `${CC}${encodeURIComponent(u)}/stats`);
    for (const z of ['rapid', 'blitz', 'bullet']) aktuell[z] = (lichess ? d.perfs?.[z]?.games && d.perfs[z].rating : d['chess_' + z]?.last?.rating) || undefined;
  } catch (e) { /* dann zählt der Wert der letzten Partie */ }
  return { games, aktuell };
}

/** Zählt die seit «seit» (Sekunden) beendeten Partien im Zeitformat, über alle Accounts. Für den Haken «Partien spielen».
 *  Wirft, wenn ein Account nicht abgefragt werden konnte (dann bleibt der alte Stand stehen). */
export async function countGamesSince({ chesscom = [], lichess = '' }, timeClass, seit) {
  let n = 0;
  for (const u of chesscom) {
    const archives = (await getJSON(`${CC}${encodeURIComponent(u.trim())}/games/archives`, { cache: 'no-cache' })).archives || [];
    for (const url of archives.slice(-2)) {
      const month = await getJSON(url, { cache: 'no-cache' });
      n += (month.games || []).filter(g => g.rules === 'chess' && g.time_class === timeClass && g.end_time >= seit).length;
    }
  }
  if (lichess) {
    const r = await fetch(`${LI}/api/games/user/${encodeURIComponent(lichess)}?since=${seit * 1000}&max=50&perfType=${timeClass}&moves=false`,
      { headers: { Accept: 'application/x-ndjson' } });
    if (!r.ok) throw new Error('Lichess ist gerade nicht erreichbar.');
    n += (await r.text()).split('\n').filter(l => l.trim()).length;
  }
  return n;
}

// ------------------------------------------------------------ Lichess Puzzle-Statistik (braucht Token)
export function themeKey(name) {
  const words = name.replace(/'/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
  return words.length ? words[0].toLowerCase() + words.slice(1).map(w => w[0].toUpperCase() + w.slice(1)).join('') : name;
}

export async function fetchPuzzleStats(token) {
  const headers = { Authorization: 'Bearer ' + token };
  const out = { updated: new Date().toISOString(), periods: {}, username: null };
  for (const days of [7, 30]) {
    let dash;
    try { dash = await getJSON(`${LI}/api/puzzle/dashboard/${days}`, { headers }); }
    catch (e) {
      if (e.status === 401) throw new Error('Der Lichess-Token ist ungültig oder abgelaufen.');
      throw new Error('Lichess-Puzzles konnten nicht geladen werden.');
    }
    const g = dash.global || {};
    const nb = g.nb || 0;
    const themes = Object.entries(dash.themes || {}).map(([key, v]) => {
      const res = (v && v.results) || v || {};
      const name = (v && v.theme) || key;
      const n = res.nb || 0, fw = res.firstWins || 0;
      return { theme: name, key: themeKey(name), nb: n, win_rate: n ? Math.round(1000 * fw / n) / 10 : null };
    }).sort((a, b) => (a.win_rate == null) - (b.win_rate == null) || (a.win_rate || 0) - (b.win_rate || 0));
    out.periods[days] = { days, nb, win_rate: nb ? Math.round(1000 * (g.firstWins || 0) / nb) / 10 : null, themes };
  }
  try { out.username = (await getJSON(`${LI}/api/account`, { headers })).username; } catch (e) { /* egal */ }
  return out;
}

// ------------------------------------------------------------ Anmeldung bei Lichess (OAuth mit PKCE, nur Lesezugriff)
const CLIENT_ID = 'schach-coach-basis';
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function lichessLogin() {
  const verifier = rand(48), state = rand(12);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('sc.pkce', JSON.stringify({ verifier, state }));
  const redirect = location.origin + location.pathname;
  const q = new URLSearchParams({
    response_type: 'code', client_id: CLIENT_ID, redirect_uri: redirect, scope: 'puzzle:read',
    code_challenge_method: 'S256', code_challenge: challenge, state,
  });
  location.href = `${LI}/oauth?${q}`;
}

/** Wird beim Start aufgerufen: tauscht den Code nach der Rückkehr von Lichess gegen einen Token. */
export async function lichessHandleRedirect() {
  const p = new URLSearchParams(location.search);
  const code = p.get('code'), state = p.get('state');
  if (!code || !state) return null;
  const saved = JSON.parse(sessionStorage.getItem('sc.pkce') || 'null');
  history.replaceState({}, '', location.pathname + location.hash);
  if (!saved || saved.state !== state) return null;
  sessionStorage.removeItem('sc.pkce');
  const r = await fetch(`${LI}/api/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, code_verifier: saved.verifier,
      redirect_uri: location.origin + location.pathname, client_id: CLIENT_ID,
    }),
  });
  if (!r.ok) throw new Error('Anmeldung bei Lichess fehlgeschlagen.');
  return (await r.json()).access_token || null;
}
