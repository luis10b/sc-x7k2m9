// Aufbau der Seite: Gescrollt wird nur im Bereich #seite, nicht das ganze Dokument. So bleibt die Leiste auf jedem Gerät
// fest an ihrem Platz. Zum Scrollen deshalb immer diese Funktionen nehmen, nicht window.scrollTo.
const kasten = () => (typeof document === 'undefined' ? null : document.getElementById('seite'));
export const scrollStand = () => { const k = kasten(); return k ? k.scrollTop : 0; };
export function scrolleZu(y) { const k = kasten(); if (k) k.scrollTop = y; }
export const nachOben = () => scrolleZu(0);

/** So lange ist der Startbildschirm mindestens zu sehen. */
export const START_MS = 3000;
/** Wie lange er noch bleiben muss, wenn er seit «seit» angezeigt wird (beides in Millisekunden). */
export const startRest = (jetzt, seit) => Math.max(0, START_MS - (jetzt - seit));
