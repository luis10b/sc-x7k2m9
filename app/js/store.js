// Alles bleibt lokal im Browser (localStorage). Es gibt keinen Server.
const P = 'sc.';
const read = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; } };

export const DEFAULT_PROFILE = {
  name: '', forderung: '', chesscom: [], lichess: '', lichessToken: '', minutes: 60, goal: null, depth: 12, maxGames: 10, timeClass: '',
};

export const store = {
  profile: () => { const p = read('profile', null); return p ? { ...DEFAULT_PROFILE, ...p } : null; },
  setProfile: v => write('profile', v),
  games: () => read('games', []),
  setGames: v => write('games', v.slice(0, 300)),
  ratings: () => read('ratings', []),
  setRatings: v => write('ratings', v),
  puzzles: () => read('puzzles', null),
  setPuzzles: v => write('puzzles', v),
  done: id => read('done:' + id, false),
  setDone: (id, v) => write('done:' + id, v),
  lastSync: () => read('lastSync', 0),
  setLastSync: v => write('lastSync', v),
  get: (k, d) => read(k, d),
  set: (k, v) => write(k, v),
  clear() {
    try { Object.keys(localStorage).filter(k => k.startsWith(P)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* egal */ }
  },
};
