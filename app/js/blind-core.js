// Blindschach: kleine reine Hilfen (Felder, Figurennamen). Von tests/blind.test.mjs geprüft.
export const FILES = 'abcdefgh';
export const FIG_NAME = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };

/** a1 ist dunkel: Summe aus Linie (0–7) und Reihe (1–8) ungerade = dunkel. */
export const feldFarbe = sq => ((sq.charCodeAt(0) - 97) + Number(sq[1])) % 2 === 1 ? 'dunkel' : 'hell';
