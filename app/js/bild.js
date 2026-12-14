// Profilbild: ein eigenes Foto, verkleinert auf ein kleines JPEG, sonst der Anfangsbuchstabe. Früher gewählte
// Schachfiguren («figur:n») werden weiter angezeigt. Die gleiche Prüfung steht in der Datenbank (Migration 20261216_profilbild_rangliste.sql).
import { figurSvg } from './blind-brett.js';

const GUELTIG = /^(figur:[kqrbnp]|data:image\/jpeg;base64,[A-Za-z0-9+/=]+)$/;
export const bildGueltig = b => typeof b === 'string' && b.length <= 40000 && GUELTIG.test(b);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Runder Kreis mit Bild, Figur oder Anfangsbuchstabe. klasse: «fr-bild» (klein) oder «pf-bild» (gross). */
export function avatar(bild, name, klasse = 'fr-bild') {
  const innen = !bildGueltig(bild) ? esc(String(name || '?')[0].toUpperCase())
    : bild.startsWith('figur:') ? figurSvg(bild[6], 'w') : `<img src="${bild}" alt="">`;
  return `<span class="${klasse}" aria-hidden="true">${innen}</span>`;
}

let wahl = null;
/** Öffnet die Fotoauswahl des Geräts. Das Feld hängt ausserhalb der Seite: Wird sie neu gezeichnet, während man noch
 *  in den Fotos ist, kommt das gewählte Bild trotzdem an. Muss direkt aus einem Tipp aufgerufen werden. */
export function fotoWaehlen(fertig, fehler) {
  if (!wahl) {
    wahl = document.createElement('input');
    wahl.type = 'file'; wahl.accept = 'image/*'; wahl.id = 'f-bild'; wahl.hidden = true;
    document.body.appendChild(wahl);
  }
  wahl.onchange = async () => {
    const datei = wahl.files[0];
    if (!datei) return;
    try { await fertig(await bildAusDatei(datei)); } catch (e) { fehler(e); }
  };
  wahl.value = '';   // auch dasselbe Foto nochmals wählen können
  wahl.click();
}

/** Ein Foto vom Gerät: in der Mitte quadratisch ausschneiden und klein speichern. */
export async function bildAusDatei(datei, groesse = 160) {
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    await new Promise((ok, nein) => { img.onload = ok; img.onerror = () => nein(new Error('Dieses Bild lässt sich nicht öffnen.')); img.src = url; });
    const k = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas');
    c.width = c.height = groesse;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, groesse, groesse);
    g.drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, 0, 0, groesse, groesse);
    for (const q of [0.82, 0.65, 0.45]) {
      const d = c.toDataURL('image/jpeg', q);
      if (bildGueltig(d)) return d;
    }
    throw new Error('Dieses Bild ist zu gross.');
  } finally { URL.revokeObjectURL(url); }
}
