// Datenquelle: Chess.com (öffentliche API, nur der Benutzername).
// Alles läuft direkt im Browser. Es gibt keinen Server und keine Weitergabe von Daten.

async function getJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  return r.json();
}

const CC = 'https://api.chess.com/pub/player/';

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
        ccAcc: g.accuracies ? (white ? g.accuracies.white : g.accuracies.black) ?? null : null,   // nur wenn Chess.com die Partie geprüft hat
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

/** Nur der laufende Monat: die id der zuletzt beendeten Partie, sonst null. Billig genug zum häufigen Nachsehen
 *  (hat sich nichts geändert, antwortet Chess.com ohne Daten). */
export async function neustePartieId(user, jetzt = new Date()) {
  const monat = `${jetzt.getUTCFullYear()}/${String(jetzt.getUTCMonth() + 1).padStart(2, '0')}`;
  const d = await getJSON(`${CC}${encodeURIComponent(user.trim().toLowerCase())}/games/${monat}`, { cache: 'no-cache' });
  const g = (d.games || []).filter(g => g.rules === 'chess' && g.pgn).pop();
  return g ? 'cc:' + (String(g.url).match(/(\d+)$/) || [, g.uuid])[1] : null;
}

/** Für die Rating-Karte: alle Partien der letzten zwei Monate eines Accounts und die heutigen Werte je Zeitformat. */
export async function fetchWertungen(user) {
  const u = user.trim();
  const { games } = await fetchChessCom(u, { limit: 3000, maxArchives: 2, timeClass: '' });
  const aktuell = {};
  try {
    const d = await getJSON(`${CC}${encodeURIComponent(u)}/stats`);
    for (const z of ['rapid', 'blitz', 'bullet']) aktuell[z] = d['chess_' + z]?.last?.rating || undefined;
  } catch (e) { /* dann zählt der Wert der letzten Partie */ }
  return { games, aktuell };
}

/** Zählt die seit «seit» (Sekunden) beendeten Partien im Zeitformat, über alle Accounts. Für den Haken «Partien spielen».
 *  Wirft, wenn ein Account nicht abgefragt werden konnte (dann bleibt der alte Stand stehen). */
export async function countGamesSince({ chesscom = [] }, timeClass, seit) {
  let n = 0;
  for (const u of chesscom) {
    const archives = (await getJSON(`${CC}${encodeURIComponent(u.trim())}/games/archives`, { cache: 'no-cache' })).archives || [];
    for (const url of archives.slice(-2)) {
      const month = await getJSON(url, { cache: 'no-cache' });
      n += (month.games || []).filter(g => g.rules === 'chess' && g.time_class === timeClass && g.end_time >= seit).length;
    }
  }
  return n;
}
