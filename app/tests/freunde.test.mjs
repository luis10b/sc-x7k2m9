// Tests ohne Browser und ohne Netz: node --test tests/freunde.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ccWerte, liWerte, zusammen, rangliste, zuletzt, herausfordernUrl, nameGueltig, schluessel, ladePerson, eigeneKonten, forderungsKonto } from '../js/freunde-daten.js';
import { gruss } from '../js/heute-plan.js';

const JETZT = Date.UTC(2026, 10, 30, 12) / 1000, TAG = 86400;
const partie = (alter, rating, result, extra = {}) => ({ rules: 'chess', time_class: 'rapid', end_time: JETZT - alter * TAG,
  white: { username: 'Anna', rating, result }, black: { username: 'bob', rating: 900, result: result === 'win' ? 'resigned' : 'win' }, ...extra });

test('Chess.com: Veränderung gegenüber dem Stand vor 7 Tagen, Partien und Siege der Woche', () => {
  const games = [partie(10, 1000, 'win'), partie(3, 1010, 'win'), partie(2, 1002, 'checkmated'), partie(1, 1015, 'win'),
    partie(1, 1500, 'win', { time_class: 'blitz' }), partie(1, 700, 'win', { rules: 'chess960' })];
  const w = ccWerte({ chess_rapid: { last: { rating: 1015 } }, chess_blitz: { last: { rating: 1500 } } }, games, 'anna', JETZT);
  assert.deepEqual(w.rapid, { rating: 1015, delta: 15, partien: 3, siege: 2 });
  assert.deepEqual(w.blitz, { rating: 1500, delta: 0, partien: 1, siege: 1 });   // nur eine Partie, nichts davor
  assert.deepEqual(w.bullet, { rating: null, delta: null, partien: 0, siege: 0 });
});
test('Chess.com: ohne Partie in der Woche keine Veränderung; ungewertete zählen nicht fürs Rating', () => {
  const stats = { chess_rapid: { last: { rating: 1000 } } };
  assert.equal(ccWerte(stats, [partie(12, 1000, 'win')], 'Anna', JETZT).rapid.delta, null);
  const w = ccWerte(stats, [partie(12, 990, 'win'), partie(1, 400, 'win', { rated: false })], 'Anna', JETZT);
  assert.deepEqual([w.rapid.delta, w.rapid.partien], [null, 1]);
});
test('Lichess: Rating, Veränderung aus dem Verlauf, Siege aus den Partien', () => {
  const user = { perfs: { rapid: { games: 20, rating: 1540 }, blitz: { games: 0, rating: 1500 } } };
  const verlauf = [{ name: 'Rapid', points: [[2026, 10, 1, 1500], [2026, 10, 20, 1520], [2026, 10, 28, 1540]] }];
  const spiel = (winner, speed = 'rapid') => ({ speed, createdAt: (JETZT - TAG) * 1000, winner, players: { white: { user: { name: 'Carl' } }, black: { user: { name: 'dora' } } } });
  const w = liWerte(user, verlauf, [spiel('white'), spiel('black'), spiel(undefined)], 'carl', JETZT);
  assert.deepEqual(w.rapid, { rating: 1540, delta: 20, partien: 3, siege: 1 });
  assert.equal(w.blitz.rating, null);   // Startwert ohne Partien ist kein Rating
});
test('Eigene Accounts werden zu «Du» zusammengefasst', () => {
  const e = (rating, delta, partien, siege) => ({ werte: Object.fromEntries(['rapid', 'blitz', 'bullet'].map(f => [f, { rating, delta, partien, siege }])) });
  assert.deepEqual(zusammen([e(1000, 10, 2, 1), e(1201, null, 3, 3), undefined]).werte.rapid, { rating: 1101, delta: 10, partien: 5, siege: 4 });
  assert.equal(zusammen([undefined, {}]), null);
});
test('Rangliste: stärkste zuerst, ohne Rating am Ende', () => {
  const p = (name, rating) => ({ name, werte: rating === undefined ? null : { rapid: { rating } } });
  assert.deepEqual(rangliste([p('c'), p('a', 900), p('d', null), p('b', 1200)], 'rapid').map(x => x.name), ['b', 'a', 'c', 'd']);
});
test('Zuletzt online, Links und Namen', () => {
  assert.deepEqual([60, 1800, 3 * 3600, 5 * TAG].map(s => zuletzt(JETZT - s, JETZT)), ['gerade online', 'vor 30 Min. online', 'vor 3 Std. online', 'vor 5 Tagen online']);
  assert.equal(zuletzt(null, JETZT), '');
  assert.equal(herausfordernUrl('lichess', 'Carl'), 'https://lichess.org/?user=Carl#friend');
  assert.equal(herausfordernUrl('chess.com', 'Anna'), 'https://www.chess.com/play/online/new?opponent=Anna');
  assert.ok(nameGueltig(' luis_10-b ') && !nameGueltig('a b') && !nameGueltig('../x') && !nameGueltig(''));
  assert.equal(schluessel('chess.com', ' Anna '), 'chess.com:anna');
});
test('Begrüssung mit dem Namen aus dem Profil, sonst nur «Hallo»', () => {
  assert.deepEqual([gruss({ name: 'Alex' }), gruss({ name: '' }), gruss(null)], ['Hallo Alex', 'Hallo', 'Hallo']);
});
test('Konto für Herausforderungen: die Wahl, solange es den Account gibt, sonst der erste', () => {
  const p = { chesscom: ['Anna', 'anna2'], lichess: 'AnnaL', forderung: 'lichess:annal' };
  assert.deepEqual(eigeneKonten(p).map(k => k.name), ['Anna', 'anna2', 'AnnaL']);
  assert.equal(forderungsKonto(p), 'lichess:annal');
  assert.equal(forderungsKonto({ ...p, lichess: '' }), 'chess.com:anna');
  assert.equal(forderungsKonto({ chesscom: [] }), '');
});
test('Unbekannter Benutzer: verständliche Meldung', async () => {
  const echt = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 404, ok: false });
  try { await assert.rejects(ladePerson('chess.com', 'niemand', JETZT), /Chess\.com-Benutzer «niemand» nicht gefunden/); }
  finally { globalThis.fetch = echt; }
});
