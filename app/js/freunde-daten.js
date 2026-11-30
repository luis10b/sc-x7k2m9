// Daten für den Reiter «Freunde»: nur, was Chess.com und Lichess öffentlich zeigen (Rating, Partien, zuletzt online).
// Rechnen ohne Oberfläche und Speicher, geprüft in tests/freunde.test.mjs.
const CC = 'https://api.chess.com/pub/player/';
const LI = 'https://lichess.org';
export const FORMATE = ['rapid', 'blitz', 'bullet'];
export const QUELLEN = { 'chess.com': 'Chess.com', lichess: 'Lichess' };
export const TAGE = 7;

export const schluessel = (quelle, name) => `${quelle}:${String(name).trim().toLowerCase()}`;
/** Eigene Accounts eines Profils als {quelle, name}, Chess.com zuerst. */
export const eigeneKonten = ({ chesscom = [], lichess = '' }) => [...chesscom.map(name => ({ quelle: 'chess.com', name })), ...(lichess ? [{ quelle: 'lichess', name: lichess }] : [])];
/** Auf welchem eigenen Account Herausforderungen ankommen sollen: die Wahl, wenn es ihn noch gibt, sonst der erste. */
export function forderungsKonto(profile, wahl = profile.forderung) {
  const keys = eigeneKonten(profile).map(k => schluessel(k.quelle, k.name));
  return keys.includes(wahl) ? wahl : keys[0] || '';
}
export const nameGueltig = name => /^[A-Za-z0-9_-]{2,30}$/.test(String(name).trim());

const mittel = l => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);
const wert = (rating, delta, partien, siege) => ({ rating, delta, partien, siege });

/** Chess.com: Rating aus den Gesamtzahlen, Fortschritt aus den Partien der letzten Tage.
 *  Veränderung = jetziges Rating minus Stand vor dem Zeitraum (ohne frühere Partie: nach der ersten im Zeitraum). */
export function ccWerte(stats, games, name, jetzt) {
  const ab = jetzt - TAGE * 86400, ich = String(name).toLowerCase();
  const seite = g => (g.white.username.toLowerCase() === ich ? g.white : g.black.username.toLowerCase() === ich ? g.black : null);
  return Object.fromEntries(FORMATE.map(f => {
    const liste = games.filter(g => g.rules === 'chess' && g.time_class === f && seite(g)).sort((a, b) => a.end_time - b.end_time);
    const neu = liste.filter(g => g.end_time >= ab);
    const gewertet = neu.filter(g => g.rated !== false);
    const davor = liste.filter(g => g.end_time < ab && g.rated !== false).pop();
    const letzte = stats['chess_' + f] && stats['chess_' + f].last;
    const rating = letzte ? letzte.rating : null;
    const start = davor || gewertet[0];
    const delta = rating != null && gewertet.length && start ? rating - seite(start).rating : null;
    return [f, wert(rating, delta, neu.length, neu.filter(g => seite(g).result === 'win').length)];
  }));
}

const LI_NAME = { rapid: 'Rapid', blitz: 'Blitz', bullet: 'Bullet' };
/** Lichess: Rating aus dem Profil, Veränderung aus dem Rating-Verlauf [Jahr, Monat ab 0, Tag, Rating]. */
export function liWerte(user, verlauf, games, name, jetzt) {
  const ab = jetzt - TAGE * 86400, ich = String(name).toLowerCase();
  return Object.fromEntries(FORMATE.map(f => {
    const perf = user.perfs && user.perfs[f];
    const rating = perf && perf.games ? perf.rating : null;
    const punkte = ((verlauf.find(v => v.name === LI_NAME[f]) || {}).points || []).map(([j, m, t, r]) => ({ ts: Date.UTC(j, m, t, 12) / 1000, r }));
    const neu = punkte.filter(p => p.ts >= ab), davor = punkte.filter(p => p.ts < ab).pop();
    const start = davor || neu[0];
    const delta = rating != null && neu.length && start ? rating - start.r : null;
    const meine = games.filter(g => g.speed === f && g.createdAt / 1000 >= ab);
    const siege = meine.filter(g => g.winner && ((g.players[g.winner].user || {}).name || '').toLowerCase() === ich).length;
    return [f, wert(rating, delta, meine.length, siege)];
  }));
}

/** Mehrere eigene Accounts auf einer Seite zu einem Eintrag «Du»: Ratings gemittelt, Partien zusammengezählt. */
export function zusammen(eintraege) {
  const da = eintraege.filter(e => e && e.werte);
  if (!da.length) return null;
  return {
    online: null,
    werte: Object.fromEntries(FORMATE.map(f => {
      const w = da.map(e => e.werte[f]);
      return [f, wert(mittel(w.map(x => x.rating).filter(v => v != null)), mittel(w.map(x => x.delta).filter(v => v != null)),
        w.reduce((s, x) => s + x.partien, 0), w.reduce((s, x) => s + x.siege, 0))];
    })),
  };
}

/** Stärkste zuerst; wer in diesem Format kein Rating hat, steht am Ende. */
export function rangliste(personen, format) {
  const r = p => (p.werte && p.werte[format].rating != null ? p.werte[format].rating : -1);
  return personen.slice().sort((a, b) => r(b) - r(a) || a.name.localeCompare(b.name));
}

export function zuletzt(ts, jetzt) {
  if (!ts) return '';
  const min = Math.max(0, Math.floor((jetzt - ts) / 60));
  if (min < 10) return 'gerade online';
  if (min < 60) return `vor ${min} Min. online`;
  if (min < 48 * 60) return `vor ${Math.floor(min / 60)} Std. online`;
  return `vor ${Math.floor(min / 1440)} Tagen online`;
}

/** Öffnet die Herausforderung direkt beim Anbieter; die Benachrichtigung kommt dann von dort. */
export const herausfordernUrl = (quelle, name) => (quelle === 'lichess'
  ? `${LI}/?user=${encodeURIComponent(name)}#friend`
  : `https://www.chess.com/play/online/new?opponent=${encodeURIComponent(name)}`);
export const profilUrl = (quelle, name) => (quelle === 'lichess' ? `${LI}/@/${encodeURIComponent(name)}` : `https://www.chess.com/member/${encodeURIComponent(name)}`);

// ------------------------------------------------------------ Laden
async function holen(url, quelle, name, ndjson) {
  let r;
  try { r = await fetch(url, ndjson ? { headers: { Accept: 'application/x-ndjson' } } : undefined); }
  catch (e) { throw new Error(`${QUELLEN[quelle]} ist gerade nicht erreichbar.`); }
  if (r.status === 404) { const e = new Error(`${QUELLEN[quelle]}-Benutzer «${name}» nicht gefunden.`); e.unbekannt = true; throw e; }
  if (!r.ok) throw new Error(`${QUELLEN[quelle]} ist gerade nicht erreichbar.`);
  return ndjson ? (await r.text()).split('\n').filter(l => l.trim()).map(l => JSON.parse(l)) : r.json();
}

/** Alles zu einem Account: {name (richtige Schreibweise), online, werte}. Wirft mit verständlicher Meldung. */
export async function ladePerson(quelle, name, jetzt = Math.floor(Date.now() / 1000)) {
  const n = String(name).trim();
  if (quelle === 'lichess') {
    const u = encodeURIComponent(n);
    const user = await holen(`${LI}/api/user/${u}`, quelle, n);
    if (user.disabled) throw new Error(`Der Lichess-Account «${n}» ist geschlossen.`);
    const verlauf = await holen(`${LI}/api/user/${u}/rating-history`, quelle, n);
    const games = await holen(`${LI}/api/games/user/${u}?since=${(jetzt - TAGE * 86400) * 1000}&max=100&perfType=${FORMATE.join(',')}&moves=false`, quelle, n, true);
    return { name: user.username || n, online: user.seenAt ? Math.floor(user.seenAt / 1000) : null, werte: liWerte(user, verlauf, games, n, jetzt) };
  }
  const basis = CC + encodeURIComponent(n.toLowerCase());
  const profil = await holen(basis, quelle, n);
  const stats = await holen(`${basis}/stats`, quelle, n);
  const monate = ((await holen(`${basis}/games/archives`, quelle, n)).archives || []).slice(-2).reverse();
  const games = [];
  for (const url of monate) {   // den Monat davor nur laden, wenn im neusten nichts Älteres als 7 Tage steht (Monate sind gross)
    games.push(...((await holen(url, quelle, n)).games || []));
    if (games.some(g => g.end_time < jetzt - TAGE * 86400)) break;
  }
  const schreibweise = String(profil.url || '').split('/').pop();
  return { name: schreibweise.toLowerCase() === n.toLowerCase() ? schreibweise : n, online: profil.last_online || null, werte: ccWerte(stats, games, n, jetzt) };
}
