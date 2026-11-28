// Trainingsplan: passt sich an Rating (Stufe), eigene Fehler, Puzzle-Schwächen und Zeitbudget an.
// Reine Logik ohne Browser-Abhängigkeiten, getestet in tests/.

export const TAG_THEMES = {
  'Figur eingestellt': [['hangingPiece', 'Hanging piece']],
  'Gabel zugelassen': [['fork', 'Fork']],
  'Matt zugelassen': [['mateIn1', 'Mate in 1'], ['mateIn2', 'Mate in 2']],
  'Gegnerisches Schach übersehen': [['defensiveMove', 'Defensive move'], ['mateIn1', 'Mate in 1']],
  'Gewinnzug verpasst': [['pin', 'Pin'], ['skewer', 'Skewer'], ['discoveredAttack', 'Discovered attack']],
  'Sonstiger Fehler': [['advantage', 'Advantage'], ['endgame', 'Endgame']],
};
export const TAG_ADVICE = {
  'Figur eingestellt': 'Vor jedem Zug: Hängt bei mir etwas? Hängt bei ihm etwas?',
  'Gabel zugelassen': 'Vor jedem Zug: Welche Felder erreicht ein Springer mit Schach?',
  'Matt zugelassen': 'Vor jedem Zug alle gegnerischen Schachs und Mattdrohungen ansehen.',
  'Gegnerisches Schach übersehen': 'Gewohnheit «Schachs zuerst»: erst alle gegnerischen Schachs ansehen.',
  'Gewinnzug verpasst': 'Vor jedem Zug alle Schlagzüge und Schachs ansehen, auch für dich.',
  'Sonstiger Fehler': 'Ruhig spielen und Stellungen nach dem Spiel in Ruhe anschauen.',
};
const TACTIC_THEMES = {
  hangingPiece: 'Hanging piece', fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discoveredAttack: 'Discovered attack',
  mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', backRankMate: 'Back rank mate',
  defensiveMove: 'Defensive move', trappedPiece: 'Trapped piece', attraction: 'Attraction', deflection: 'Deflection',
  exposedKing: 'Exposed king', quietMove: 'Quiet move', zugzwang: 'Zugzwang', advantage: 'Advantage', endgame: 'Endgame',
};

// Stufen nach Rating. pool = Puzzle-Themen, wenn noch keine eigenen Fehler bekannt sind.
export const LEVELS = [
  { key: 'einsteiger', label: 'Einsteiger', max: 700, tc: '15+10',
    pool: ['hangingPiece', 'mateIn1', 'fork', 'mateIn2', 'pin', 'backRankMate'],
    fallbackTags: ['Figur eingestellt', 'Matt zugelassen', 'Gabel zugelassen'],
    learn: [['Lichess Practice: Basic Checkmates', 'https://lichess.org/practice'],
            ['Lichess Practice: Piece Checkmates', 'https://lichess.org/practice'],
            ['Lichess Practice: Bauernendspiele (Grundlagen)', 'https://lichess.org/practice']],
    tip: 'Zuerst Figuren schützen und Mattdrohungen sehen. Das bringt auf deiner Stufe am meisten.' },
  { key: 'aufbau', label: 'Aufbau', max: 1100, tc: '10+0 oder 15+10',
    pool: ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn2', 'defensiveMove'],
    fallbackTags: ['Figur eingestellt', 'Gabel zugelassen', 'Matt zugelassen'],
    learn: [['Lichess Practice: Basic Checkmates', 'https://lichess.org/practice'],
            ['Lichess Practice: Bauernendspiele', 'https://lichess.org/practice'],
            ['Lichess Practice: Turmendspiele', 'https://lichess.org/practice']],
    tip: 'Kaum noch Figuren einstellen und Gabeln sehen bringt dich am schnellsten weiter.' },
  { key: 'fortgeschritten', label: 'Fortgeschritten', max: 1500, tc: '15+10',
    pool: ['fork', 'pin', 'skewer', 'deflection', 'attraction', 'discoveredAttack', 'mateIn3', 'trappedPiece', 'advantage'],
    fallbackTags: ['Gabel zugelassen', 'Gewinnzug verpasst', 'Figur eingestellt'],
    learn: [['Endspiel-Training: Turmendspiele (Lichess Practice)', 'https://lichess.org/practice'],
            ['Eröffnung: dein Repertoire im Opening Explorer prüfen', 'https://lichess.org/opening'],
            ['Endspiel-Puzzles (Lichess)', 'https://lichess.org/training/endgame']],
    tip: 'Jetzt zählen Rechnen und ein festes Eröffnungs-Repertoire. Nimm dir Zeit pro Zug.' },
  { key: 'stark', label: 'Stark', max: Infinity, tc: '15+10 oder 30+0',
    pool: ['advantage', 'endgame', 'deflection', 'quietMove', 'zugzwang', 'mateIn3', 'attraction'],
    fallbackTags: ['Gewinnzug verpasst', 'Sonstiger Fehler', 'Gabel zugelassen'],
    learn: [['Endspiel-Technik (Lichess Practice)', 'https://lichess.org/practice'],
            ['Eröffnungs-Repertoire vertiefen (Opening Explorer)', 'https://lichess.org/opening'],
            ['Eine Meisterpartie in Ruhe nachspielen', 'https://lichess.org/tv']],
    tip: 'Fehler werden selten. Plane Stellungen aus deinen Partien und arbeite an Technik und Strategie.' },
];

export const levelOf = rating => LEVELS.find(l => (rating || 0) < l.max) || LEVELS[1];
export const nextGoal = rating => (Math.floor((rating || 0) / 100) + 1) * 100;
const lichess = theme => `https://lichess.org/training/${theme}`;
const round5 = n => Math.max(5, Math.round(n / 5) * 5);
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function isoWeekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}

/** Gewichtete Fehlermuster der letzten 20 Partien (Blunder 2 Punkte, Mistake 1). */
export function focusTags(games, level) {
  const counter = {};
  for (const g of games.slice(0, 20)) for (const e of g.errors) {
    if ((e.class === 'Mistake' || e.class === 'Blunder') && e.tag) counter[e.tag] = (counter[e.tag] || 0) + (e.class === 'Blunder' ? 2 : 1);
  }
  const ordered = Object.keys(counter).filter(t => t !== 'Sonstiger Fehler').sort((a, b) => counter[b] - counter[a]);
  if (counter['Sonstiger Fehler']) ordered.push('Sonstiger Fehler');
  for (const t of level.fallbackTags) if (ordered.length < 2 && !ordered.includes(t)) ordered.push(t);
  return { tags: ordered, counter };
}

export function weakPuzzleThemes(puzzles) {
  const period = puzzles && puzzles.periods && puzzles.periods[30];
  if (!period) return [];
  return period.themes
    .filter(t => TACTIC_THEMES[t.key] && t.nb >= 5 && t.win_rate != null && t.win_rate < 85)
    .sort((a, b) => a.win_rate - b.win_rate).slice(0, 3)
    .map(t => ({ theme: t.key, label: TACTIC_THEMES[t.key], win_rate: t.win_rate, nb: t.nb, url: lichess(t.key) }));
}

const themeEntry = (tag, i = 0) => { const l = TAG_THEMES[tag]; return l[Math.min(i, l.length - 1)]; };

/**
 * profile: {minutes, goal, platform}, ratings: [{label,value,cls}], games: neueste zuerst
 */
export function buildPlan({ profile, ratings, games, puzzles, now = new Date() }) {
  const values = ratings.map(r => r.value).filter(Boolean);
  const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
  const level = levelOf(average);
  const week = isoWeekKey(now);
  const { tags, counter } = focusTags(games, level);
  const [mainTag, secondTag] = tags;
  const [mainKey, mainLabel] = themeEntry(mainTag);
  const [secondKey, secondLabel] = themeEntry(secondTag, mainTag === secondTag ? 1 : 0);
  const weak = weakPuzzleThemes(puzzles);
  // Ohne eigene Schwächen: Themen aus dem Pool der Stufe
  const poolPick = i => { const k = level.pool[i % level.pool.length]; return { theme: k, label: TACTIC_THEMES[k], url: lichess(k) }; };
  const weak1 = weak[0] || poolPick(2), weak2 = weak[1] || poolPick(4);

  const B = Math.max(20, Math.min(180, profile.minutes || 60));
  const puzzleMin = Math.min(45, Math.max(10, round5(B * 0.33)));
  const gameN = Math.max(1, Math.min(3, Math.round(B * 0.6 / 20)));
  const learnMin = Math.min(40, Math.max(10, round5(B * 0.35)));
  const reviewMin = Math.min(30, Math.max(10, round5(B * 0.2)));
  const playUrl = profile.platform === 'lichess' ? 'https://lichess.org/' : 'https://www.chess.com/play/online';
  const playTitle = `${gameN} ${gameN === 1 ? 'Partie' : 'Partien'} (${level.tc}, gewertet). Blunder-Check vor jedem Zug.`;
  const reviewTitle = '1 Partie analysieren: nur rote und orange Züge (Tab «Fehler»).';

  const task = (day, n, title, minutes, url, kind) => ({ id: `${week}-${day}-${n}`, title, minutes, url: url || null, kind });
  const puzzle = (day, label, key, extra = '') => task(day, 1, `Puzzles: ${label}${extra}`, puzzleMin, lichess(key), 'puzzle');
  const game = day => task(day, 2, playTitle, gameN * 20, playUrl, 'game');
  const review = (day, title = reviewTitle) => task(day, 3, title, reviewMin, null, 'review');
  const learn = (day, i) => { const [t, u] = level.learn[i % level.learn.length]; return task(day, 2, t, learnMin, u, 'learn'); };

  const days = [
    [puzzle(0, mainLabel, mainKey, ' (langsam lösen)'), game(0), review(0)],
    [puzzle(1, secondLabel, secondKey), learn(1, 0), review(1)],
    [puzzle(2, weak1.label, weak1.theme, weak[0] ? ' (deine Schwäche)' : ''), game(2), review(2)],
    [puzzle(3, mainLabel, mainKey), learn(3, 1), review(3)],
    [task(4, 1, 'Puzzle Storm: 3 Runden', Math.min(puzzleMin, 15), 'https://lichess.org/storm', 'puzzle'), game(4), review(4)],
    [puzzle(5, weak2.label, weak2.theme), learn(5, 2), review(5, 'Fehlerliste der Woche durchgehen und Wochenfazit schreiben')],
    [task(6, 1, 'Puzzle Streak, locker', Math.min(puzzleMin, 15), 'https://lichess.org/streak', 'puzzle'),
     task(6, 2, '1 Partie spielen oder frei', 30, playUrl, 'game')],
  ].map((tasks, i) => ({ name: DAYS[i], tasks }));

  const recent = games.slice(0, 20);
  const accs = recent.map(g => g.accuracy).filter(a => a != null);
  const blunders = recent.reduce((s, g) => s + g.counts.Blunder, 0);
  const lastTwo = games.slice(0, 2).map(g => g.result);
  const goal = profile.goal || nextGoal(average);

  return {
    updated: now.toISOString(), week, level: { key: level.key, label: level.label, tip: level.tip, tc: level.tc },
    focus: {
      main: { tag: mainTag, theme: mainKey, label: mainLabel, points: counter[mainTag] || 0, advice: TAG_ADVICE[mainTag], url: lichess(mainKey) },
      second: { tag: secondTag, theme: secondKey, label: secondLabel, points: counter[secondTag] || 0, advice: TAG_ADVICE[secondTag], url: lichess(secondKey) },
    },
    weak_puzzle_themes: weak,
    days,
    rules: [
      TAG_ADVICE[mainTag],
      'Vor jedem Zug: Was will der Gegner? Hängt bei mir etwas? Hängt bei ihm etwas?',
      'Welche Schachs und Schlagzüge hat er nach meinem Zug?',
      'Nur Mistakes und Blunders analysieren, gelbe Züge ignorieren.',
      'Nach 2 Niederlagen in Folge: Pause, nur Puzzles.',
    ].filter((r, i, a) => a.indexOf(r) === i),
    rating: { average, goal, accounts: ratings },
    stats: {
      games: recent.length, wins: recent.filter(g => g.result === 'Sieg').length,
      avg_accuracy: accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length * 10) / 10 : null,
      blunders_per_game: recent.length ? Math.round(blunders / recent.length * 100) / 100 : null,
    },
    warning: lastTwo.length === 2 && lastTwo.every(r => r === 'Niederlage')
      ? 'Deine letzten 2 Partien waren Niederlagen: Pause, heute nur Puzzles.' : null,
  };
}
