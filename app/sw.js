// Service Worker: nur für Benachrichtigungen (nichts wird zwischengespeichert).
// web/sw.js lädt diese Datei, darum sind die Pfade vom eigenen Ort aus berechnet.
const BILD = new URL('../app/icon-192.png', self.location.href).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Französisch (sw.js?lang=fr): die festen Texte des Servers übersetzen
const FR = new URL(self.location.href).searchParams.get('lang') === 'fr';
const SAETZE = [
  [/^Puzzle-Duell$/, 'Duel de problèmes'], [/^(.*) fordert dich zum Puzzle-Duell heraus\.$/, '$1 te défie à un duel de problèmes.'],
  [/^Neue Freundschaftsanfrage$/, 'Nouvelle demande d’ami'], [/^Anfrage angenommen$/, 'Demande acceptée'], [/^Herausforderung$/, 'Défi'],
  [/^Es geht los$/, 'C’est parti'], [/^Partie beendet$/, 'Partie terminée'], [/^Du bist am Zug$/, 'À toi de jouer'], [/^Es gibt etwas Neues\.$/, 'Il y a du nouveau.'],
  [/^(.*) möchte mit dir befreundet sein\.$/, '$1 voudrait être ton ami.'], [/^(.*) ist jetzt dein Freund\.$/, '$1 est maintenant ton ami.'],
  [/^(.*) fordert dich heraus \((.*)\)\.$/, '$1 te défie ($2).'], [/^(.*) hat deine Herausforderung angenommen\.$/, '$1 a accepté ton défi.'], [/^(.*) hat gezogen\.$/, '$1 a joué.'],
];
const sage = t => { if (!FR) return t; const s = SAETZE.find(([re]) => re.test(t)); return s ? t.replace(s[0], s[1]) : t; };

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) { d = {}; }
  e.waitUntil(self.registration.showNotification(sage(d.titel || 'Schach-Coach'), {
    body: sage(d.text || 'Es gibt etwas Neues.'), icon: BILD, badge: BILD, tag: d.tag, renotify: !!d.tag, data: { ziel: d.ziel || '#freunde' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = String((e.notification.data && e.notification.data.ziel) || '#freunde');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(fenster => {
    const eigenes = fenster.find(f => f.url.startsWith(self.registration.scope));
    if (eigenes) { eigenes.postMessage({ ziel }); return eigenes.focus(); }
    return self.clients.openWindow(self.registration.scope + ziel);
  }));
});
