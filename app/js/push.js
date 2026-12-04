// Benachrichtigungen auf diesem Gerät ein- und ausschalten (Web Push). Verschickt werden sie von der
// Supabase-Funktion «benachrichtige»; angezeigt vom Service Worker (sw.js).
const MERKER = 'sc.push';

/** Der Service Worker erfährt die Sprache über die Adresse, damit auch die Benachrichtigungen passen. */
export const SW_DATEI = () => { try { return localStorage.getItem('app.sprache') === 'fr' ? 'sw.js?lang=fr' : 'sw.js'; } catch (e) { return 'sw.js'; } };

export const kannPush = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** iPhone oder iPad im normalen Browser: Benachrichtigungen gibt es dort nur für die App vom Home-Bildschirm. */
export const nurVomHomeBildschirm = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !kannPush();
export const pushAn = () => kannPush() && Notification.permission === 'granted' && localStorage.getItem(MERKER) === 'an';

export function schluesselBytes(text) {
  const b = atob(String(text).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(b, z => z.charCodeAt(0));
}

/** Muss direkt aus einem Tipp heraus aufgerufen werden, sonst fragt der Browser nicht. */
export async function pushEinschalten(api) {
  if (!kannPush()) throw new Error(nurVomHomeBildschirm() ? 'Füge die App zuerst zum Home-Bildschirm hinzu und öffne sie von dort.' : 'Dieser Browser kann keine Benachrichtigungen.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Benachrichtigungen sind in den Einstellungen des Geräts blockiert.');
  await navigator.serviceWorker.register(SW_DATEI());
  const reg = await navigator.serviceWorker.ready;
  const { schluessel } = await api.funktion('benachrichtige');
  let abo = await reg.pushManager.getSubscription();
  if (abo) {   // mit altem Schlüssel angelegt? Dann neu.
    const alt = new Uint8Array(abo.options.applicationServerKey || []), neu = schluesselBytes(schluessel);
    if (alt.length !== neu.length || alt.some((x, i) => x !== neu[i])) { await abo.unsubscribe(); abo = null; }
  }
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselBytes(schluessel) });
  const j = abo.toJSON();
  await api.anfrage('/rest/v1/push_abos?on_conflict=nutzer,endpoint', { method: 'POST', body: { nutzer: api.nutzer().id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, kopf: { Prefer: 'resolution=merge-duplicates' } });
  localStorage.setItem(MERKER, 'an');
}

export async function pushAusschalten(api) {
  localStorage.removeItem(MERKER);
  if (!kannPush()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const abo = reg && await reg.pushManager.getSubscription();
  if (!abo) return;
  try { await api.anfrage('/rest/v1/push_abos?endpoint=eq.' + encodeURIComponent(abo.endpoint), { method: 'DELETE' }); } catch (e) { /* wird beim nächsten Versuch vom Server entfernt */ }
  await abo.unsubscribe();
}
