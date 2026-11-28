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

/** Lädt die neuesten Partien eines Chess.com-Accounts. */
export async function fetchChessCom(user, { limit = 20, maxArchives = 3 } = {}) {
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
      if (g.rules !== 'chess' || !g.pgn) continue;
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
  // Aktuelles Rating: der Zeitmodus, in dem du zuletzt am meisten gespielt hast
  let rating = null;
  try {
    const stats = await getJSON(`${CC}${encodeURIComponent(u)}/stats`);
    const tally = {};
    for (const g of games) tally[g.timeClass] = (tally[g.timeClass] || 0) + 1;
    const order = Object.keys(tally).sort((a, b) => tally[b] - tally[a]);
    for (const cls of order) {
      const v = stats['chess_' + cls] && stats['chess_' + cls].last && stats['chess_' + cls].last.rating;
      if (v) { rating = { value: v, cls }; break; }
    }
  } catch (e) { /* Rating aus der letzten Partie nehmen */ }
  if (!rating && games.length) rating = { value: games[0].myRating, cls: games[0].timeClass };
  return { games, rating };
}

/** Lädt die neuesten Partien eines Lichess-Accounts. */
export async function fetchLichessGames(user, { limit = 20 } = {}) {
  const u = user.trim();
  let text;
  try {
    const r = await fetch(`${LI}/api/games/user/${encodeURIComponent(u)}?max=${limit}&pgnInJson=true&opening=true&moves=false`,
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
  let rating = null;
  try {
    const info = await getJSON(`${LI}/api/user/${encodeURIComponent(u)}`);
    const tally = {};
    for (const g of games) tally[g.timeClass] = (tally[g.timeClass] || 0) + 1;
    for (const cls of Object.keys(tally).sort((a, b) => tally[b] - tally[a])) {
      const v = info.perfs && info.perfs[cls] && info.perfs[cls].rating;
      if (v) { rating = { value: v, cls }; break; }
    }
  } catch (e) { /* egal */ }
  if (!rating && games.length) rating = { value: games[0].myRating, cls: games[0].timeClass };
  return { games, rating };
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
