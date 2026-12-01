// Service Worker: nur für Benachrichtigungen (nichts wird zwischengespeichert).
// web/sw.js lädt diese Datei, darum sind die Pfade vom eigenen Ort aus berechnet.
const BILD = new URL('../app/icon-192.png', self.location.href).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) { d = {}; }
  e.waitUntil(self.registration.showNotification(d.titel || 'Schach-Coach', {
    body: d.text || 'Es gibt etwas Neues.', icon: BILD, badge: BILD, tag: d.tag, renotify: !!d.tag, data: { ziel: d.ziel || '#freunde' },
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
