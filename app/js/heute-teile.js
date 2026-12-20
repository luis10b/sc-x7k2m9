// Kleine Bausteine der Statistik-Karten (Verlaufslinie, Änderung, Kachel), von «Heute» und der Freundesseite benutzt.
// Ohne Abhängigkeiten, damit sie sich auch in Tests laden lassen.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Verlaufslinie; leer, solange es weniger als zwei Werte gibt. */
export function linie(werte, hoehe, klasse) {
  if (werte.length < 2) return `<span class="h-linie ${klasse}" aria-hidden="true"></span>`;
  const lo = Math.min(...werte), hi = Math.max(...werte), W = 100;
  const pts = werte.map((v, i) => `${(W * i / (werte.length - 1)).toFixed(1)} ${(hi === lo ? hoehe / 2 : 3 + (hoehe - 6) * (1 - (v - lo) / (hi - lo))).toFixed(1)}`);
  return `<svg class="h-linie ${klasse}" viewBox="0 0 ${W} ${hoehe}" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join('L')}"/></svg>`;
}
export const aenderung = (delta, besser, zusatz = '') => `<span class="h-delta${besser ? ' gut' : ''}">${delta ? `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}${esc(zusatz)}` : '&nbsp;'}</span>`;
/** Eine Kachel: Wert, Änderung, Verlaufslinie und worauf er beruht. Mit href ist sie anklickbar. */
export function kachel(name, text, { delta = null, besser = null, verlauf = [], unter = '', href = '' } = {}) {
  const tag = href ? 'a' : 'div';
  return `<${tag} class="h-kachel"${href ? ` href="${href}"` : ''}><small>${esc(name)}</small><b>${esc(text)}</b>${verlauf.length ? aenderung(delta, besser) + linie(verlauf, 28, '') : ''}<em>${esc(unter)}</em></${tag}>`;
}
