// Profilbild: eine Schachfigur («figur:n») oder ein eigenes Foto, verkleinert auf ein kleines JPEG. Ohne Bild der
// Anfangsbuchstabe. Die gleiche Prüfung steht in der Datenbank (Migration 20261216_profilbild_rangliste.sql).
import { figurSvg } from './blind-brett.js';

export const FIGUREN = ['k', 'q', 'r', 'b', 'n', 'p'];
const GUELTIG = /^(figur:[kqrbnp]|data:image\/jpeg;base64,[A-Za-z0-9+/=]+)$/;
export const bildGueltig = b => typeof b === 'string' && b.length <= 40000 && GUELTIG.test(b);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Runder Kreis mit Bild, Figur oder Anfangsbuchstabe. klasse: «fr-bild» (klein) oder «pf-bild» (gross). */
export function avatar(bild, name, klasse = 'fr-bild') {
  const innen = !bildGueltig(bild) ? esc(String(name || '?')[0].toUpperCase())
    : bild.startsWith('figur:') ? figurSvg(bild[6], 'w') : `<img src="${bild}" alt="">`;
  return `<span class="${klasse}" aria-hidden="true">${innen}</span>`;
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
