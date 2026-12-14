// Die Seiten «Freunde» und «Freund» zeichnen, ohne Browser und ohne Netz: So fällt ein fehlender Name sofort auf.
import test from 'node:test';
import assert from 'node:assert/strict';

test('Freunde und Freundesseite lassen sich zeichnen', async () => {
  const ICH = '11111111-1111-4111-8111-111111111111', ER = '22222222-2222-4222-8222-222222222222';
  const ablage = new Map([['sc.sitzung', JSON.stringify({ zugang: 't', erneuern: 'r', bis: 4102444800, nutzer: { id: ICH, email: 'probe@example.test' } })]]);
  globalThis.localStorage = { getItem: k => ablage.get(k) ?? null, setItem: (k, v) => ablage.set(k, v), removeItem: k => ablage.delete(k) };
  globalThis.location = { hash: '#freunde' };
  globalThis.fetch = async url => {
    const u = String(url);
    const d = u.includes('/spieler') ? [{ id: ICH, benutzername: 'probe', anzeigename: 'Probe' }, { id: ER, benutzername: 'max', anzeigename: 'Max', bild: 'figur:n' }]
      : u.includes('/freundschaften') ? [{ von: ICH, an: ER, angenommen: true }]
      : u.includes('/rangliste') ? [{ id: ER, siege: 2, remis: 0, niederlagen: 1, du_siege: 1, du_remis: 0, du_niederlagen: 2 }] : [];
    return { ok: true, status: 200, text: async () => JSON.stringify(d), json: async () => d, headers: { get: () => 'application/json' } };
  };
  const O = await import('../js/online.js');
  assert.match(O.viewOnline(), /Lade/);
  await new Promise(f => setTimeout(f, 100));
  assert.match(O.viewOnline(), /Rangliste/);
  assert.match(O.viewOnline(), /#freund:2222/);
  location.hash = '#freund:' + ER;
  const seite = O.viewFreund();
  assert.match(seite, /Herausforderung senden/);
  assert.match(seite, /Puzzle-Duell/);
});
