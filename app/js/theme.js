// Hell/Dunkel: "auto" folgt dem Gerät, sonst die gemerkte Wahl. Das Attribut data-theme steht auf <html>.
const KEY = 'sc.theme';
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
const wahl = () => { try { const v = localStorage.getItem(KEY); return v === 'hell' || v === 'dunkel' ? v : 'auto'; } catch (e) { return 'auto'; } };
const wirkt = w => (w === 'auto' ? (mq && mq.matches ? 'hell' : 'dunkel') : w);

function anwenden() {
  const t = wirkt(wahl()) === 'hell' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  const farbe = t === 'light' ? '#f5f2ea' : '#000000';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', farbe));
  // iOS-Leiste: im hellen Theme schwarze Schrift, sonst über Dunkel kein Kontrast
  document.querySelectorAll('meta[name=apple-mobile-web-app-status-bar-style]').forEach(m => m.setAttribute('content', t === 'light' ? 'default' : 'black'));
}

export function themeHtml() {
  const w = wahl();
  const b = (v, n) => `<button type="button" data-theme-set="${v}" class="${w === v ? 'on' : ''}" aria-pressed="${w === v}">${n}</button>`;
  return `<div class="card"><label>Darstellung<small>Auto folgt dem Gerät.</small></label><div class="seg">${b('auto', 'Auto')}${b('hell', 'Hell')}${b('dunkel', 'Dunkel')}</div></div>`;
}

export function themeStart() {
  anwenden();
  if (mq && mq.addEventListener) mq.addEventListener('change', anwenden);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-theme-set]');
    if (!b) return;
    try { localStorage.setItem(KEY, b.dataset.themeSet); } catch (err) { /* ohne Speicher gilt die Wahl nur bis zum Neuladen */ }
    anwenden();
    b.parentElement.querySelectorAll('button').forEach(x => { const an = x === b; x.classList.toggle('on', an); x.setAttribute('aria-pressed', String(an)); });
  });
}
