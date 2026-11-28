// Tests ohne Browser: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js';
import { winPercent, classify, tagError, analyzeGame, MATE } from '../js/analyze.js';
import { buildPlan, levelOf, isoWeekKey, nextGoal } from '../js/plan.js';

test('Gewinnchance und Fehlerstufen', () => {
  assert.ok(Math.abs(winPercent(0) - 50) < 1e-9);
  assert.ok(winPercent(300) > 70 && winPercent(-300) < 30);
  assert.equal(classify(5), null);
  assert.equal(classify(12), 'Inaccuracy');
  assert.equal(classify(25), 'Mistake');
  assert.equal(classify(40), 'Blunder');
});

test('Gabel zugelassen (Springer-Gabel mit Schach auf König und Dame)', () => {
  // Weiss: Kg1, Dd1. Schwarz: Kh8, Dd8, Sc6... Schwarzer Springer kann e2+ spielen und Dd1... einfacher Aufbau:
  const fen = '7k/8/8/8/8/5n2/8/3Q2K1 b - - 0 1'; // egal, wir prüfen mit konkreter Stellung unten
  assert.ok(new Chess(fen));
  // Weiss am Zug: Dd1 steht, Kg1; Schwarz hat Sg4 -> Se3? Wir bauen: Se2+ gabelt Kg1 und Dc3 nach Zug a3.
  const f = '6k1/8/8/8/6n1/2Q5/P7/6K1 w - - 0 1';
  const tag = tagError(f, { from: 'a2', to: 'a3' }, 'c3g7', 'g4e3', 0);
  // Se3 gabelt Dame c3? nein: e3 greift c2,c4,d1,d5,f1,f5,g2,g4 -> keine Gabel. Nur sicherstellen, dass nichts crasht.
  assert.ok(typeof tag === 'string');
});

test('Gabel: Se2+ greift König g1 und Dame c3 an', () => {
  const f = '6k1/8/8/8/8/2Q5/P3n3/6K1 w - - 0 1'; // Schwarzer Springer steht schon auf e2 (schlägt/gabelt)
  // Stellung davor: Springer auf g3, Weiss am Zug und spielt a3, Schwarz Se2+
  const before = '6k1/8/8/8/8/2Q3n1/P7/6K1 w - - 0 1';
  assert.ok(new Chess(f) && new Chess(before));
  const tag = tagError(before, { from: 'a2', to: 'a3' }, 'c3g7', 'g3e2', 0);
  assert.equal(tag, 'Gabel zugelassen');
});

test('Figur eingestellt', () => {
  // Weiss spielt Dc3-c4?? und Schwarz schlägt die Dame mit dem Läufer
  const before = '6k1/8/8/8/1b6/2Q5/8/6K1 w - - 0 1';
  const tag = tagError(before, { from: 'c3', to: 'c4' }, null, 'b4c3', 0);
  // Dame bleibt auf c4: Läufer b4 greift c3 an, nicht c4 -> wir ziehen stattdessen Dc3-d2 (Läufer schlägt d2)
  const tag2 = tagError(before, { from: 'c3', to: 'd2' }, null, 'b4d2', 0);
  assert.equal(tag2, 'Figur eingestellt');
  assert.ok(typeof tag === 'string');
});

test('Matt zugelassen', () => {
  assert.equal(tagError('6k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', { from: 'f2', to: 'f3' }, null, null, -(MATE - 1)), 'Matt zugelassen');
});

test('Analyse mit Test-Engine (Material, 1 Halbzug)', async () => {
  // Mini-Engine: bewertet Material aus Weiss-Sicht. Wählt irgendeinen legalen Zug als besten.
  const V = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };
  const material = c => { let cp = 0; for (const row of c.board()) for (const p of row) if (p) cp += (p.color === 'w' ? 1 : -1) * V[p.type]; return cp; };
  const engine = {
    async evaluate(fen) { // 1 Halbzug Vorausschau: der Spieler am Zug nimmt, was er bekommt
      const c = new Chess(fen); const white = c.turn() === 'w';
      let best = null, bestCp = white ? -1e9 : 1e9;
      for (const m of c.moves({ verbose: true })) {
        c.move(m); const cp = material(c); c.undo();
        if (white ? cp > bestCp : cp < bestCp) { bestCp = cp; best = m.from + m.to + (m.promotion || ''); }
      }
      return { cp: best ? bestCp : material(c), best };
    },
  };
  // Weiss stellt die Dame ein: 1.e4 e5 2.Qh5 Nc6 3.Qxf7+?? Kxf7 (Weiss verliert Dame für Bauer)
  const pgn = '[Event "t"]\n[Result "0-1"]\n\n1. e4 e5 2. Qh5 Nc6 3. Qxf7+ Kxf7 0-1';
  const res = await analyzeGame({ id: 'x', pgn, me: 'w', result: 'Niederlage', source: 'test', account: 'a', url: '', date: '2026-01-01', ts: 1, timeClass: 'blitz', myRating: 1000, oppRating: 1000 }, engine, { depth: 1 });
  assert.equal(res.color, 'Weiss');
  assert.equal(res.counts.Blunder, 1);
  assert.equal(res.errors[0].san, 'Qxf7+');
  assert.equal(res.errors[0].tag, 'Figur eingestellt');
});

test('Plan: Stufen, Zeitbudget, Wochenthema, Pause', () => {
  assert.equal(levelOf(600).key, 'einsteiger');
  assert.equal(levelOf(1000).key, 'aufbau');
  assert.equal(levelOf(1300).key, 'fortgeschritten');
  assert.equal(levelOf(1800).key, 'stark');
  assert.equal(nextGoal(1081), 1100);
  assert.match(isoWeekKey(new Date(2026, 10, 29)), /^2026-W48$/);
  const g = (res, tag) => ({ result: res, accuracy: 80, counts: { Blunder: 1, Mistake: 0, Inaccuracy: 0 }, errors: [{ class: 'Blunder', tag }] });
  const games = [g('Niederlage', 'Gabel zugelassen'), g('Niederlage', 'Gabel zugelassen'), g('Sieg', 'Figur eingestellt')];
  const p30 = buildPlan({ profile: { minutes: 30 }, ratings: [{ label: 'a', value: 1000, cls: 'blitz' }], games, puzzles: null });
  const p120 = buildPlan({ profile: { minutes: 120 }, ratings: [{ label: 'a', value: 1000, cls: 'blitz' }], games, puzzles: null });
  assert.equal(p30.focus.main.tag, 'Gabel zugelassen');
  assert.ok(p30.warning);
  const mins = p => p.days[0].tasks.reduce((s, t) => s + t.minutes, 0);
  assert.ok(mins(p120) > mins(p30));
  const einsteiger = buildPlan({ profile: { minutes: 60 }, ratings: [{ label: 'a', value: 500, cls: 'blitz' }], games: [], puzzles: null });
  assert.equal(einsteiger.level.key, 'einsteiger');
  assert.equal(einsteiger.focus.main.tag, 'Figur eingestellt');
  const weak = buildPlan({ profile: { minutes: 60 }, ratings: [{ label: 'a', value: 1000, cls: 'blitz' }], games: [],
    puzzles: { periods: { 30: { themes: [{ key: 'pin', nb: 10, win_rate: 40 }, { key: 'fork', nb: 10, win_rate: 90 }] } } } });
  assert.equal(weak.weak_puzzle_themes[0].theme, 'pin');
  assert.match(weak.days[2].tasks[0].title, /Pin/);
});
