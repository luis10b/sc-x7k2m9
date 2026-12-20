// Statistik eines Freundes aus seinen öffentlichen Chess.com-Daten: Rating mit Verlauf, Siege und Genauigkeit
// für ein Zeitformat und 1 oder 7 Tage. Reine Rechnung, gleiche Bausteine wie die Karte auf «Heute».
import { wertungenAus, ratingPunkte, ratingFenster, messwerte, kennzahl } from './heute-plan.js';

/** games: [{timeClass, ts, myRating, result, ccAcc}], aktuell: {rapid, blitz, bullet}, z: Zeitformat, tage: 1 oder 7, jetzt: Sekunden. */
export function freundStatistik(games, aktuell, z, tage, jetzt) {
  const eintrag = wertungenAus(games, aktuell, '', 'chess.com')[z];
  const verlauf = ratingFenster(ratingPunkte([eintrag]), jetzt - tage * 86400);
  const delta = verlauf.length > 1 && eintrag.value != null ? eintrag.value - verlauf[0] : null;
  const gepruft = games.filter(g => g.timeClass === z && g.ccAcc != null).map(g => ({ ts: g.ts || 0, accuracy: g.ccAcc }));
  return {
    wert: eintrag.value, delta, verlauf,
    acc: kennzahl('acc', messwerte.acc(gepruft), jetzt, tage),
    sieg: kennzahl('sieg', messwerte.sieg([eintrag]), jetzt, tage),
  };
}
