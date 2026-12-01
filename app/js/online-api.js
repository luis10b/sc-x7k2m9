// Verbindung zu Supabase: Anmeldung, Datenbank und Funktionen, nur mit fetch (keine fremde Bibliothek).
// Der Publishable Key ist absichtlich öffentlich. Wer was sehen darf, regelt die Datenbank selbst (Row Level Security).
// Reine Logik mit austauschbarem fetch und Speicher, geprüft in tests/online.test.mjs.
export const SUPABASE_URL = 'https://amnhhjyjzrtjgvapafhi.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_KbMyUD-MDU6SJEd0rcAWiw_lyGdHeic';
export const SITZUNG = 'sc.sitzung';

const MELDUNGEN = {
  invalid_credentials: 'E-Mail oder Passwort stimmt nicht.',
  user_already_exists: 'Mit dieser E-Mail gibt es schon ein Konto.',
  email_exists: 'Mit dieser E-Mail gibt es schon ein Konto.',
  weak_password: 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.',
  email_address_invalid: 'Diese E-Mail-Adresse wird nicht angenommen.',
  validation_failed: 'Bitte prüfe E-Mail und Passwort.',
  email_not_confirmed: 'Diese E-Mail ist noch nicht bestätigt.',
  over_request_rate_limit: 'Zu viele Versuche. Warte ein paar Minuten.',
  signup_disabled: 'Neue Konten sind gerade ausgeschaltet.',
  unexpected_failure: 'Das hat nicht geklappt. Vielleicht ist der Benutzername schon vergeben.',
};
export const nameGueltig = n => /^[A-Za-z0-9_-]{3,20}$/.test(String(n || '').trim());

export function neuerClient({ url = SUPABASE_URL, key = SUPABASE_KEY, speicher, hole = (...a) => fetch(...a), jetzt = () => Date.now() }) {
  const lies = () => { try { return JSON.parse(speicher.getItem(SITZUNG)) || null; } catch (e) { return null; } };
  const merke = s => { if (s) speicher.setItem(SITZUNG, JSON.stringify(s)); else speicher.removeItem(SITZUNG); };
  let erneuert = null;   // läuft gerade eine Erneuerung?

  async function sende(pfad, { method = 'GET', body, token, kopf = {} } = {}) {
    let r;
    try {
      r = await hole(url + pfad, {
        method,
        headers: { apikey: key, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...kopf },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw Object.assign(new Error('Keine Verbindung zum Server.'), { netz: true }); }
    const text = await r.text();
    let daten = null;
    try { daten = text ? JSON.parse(text) : null; } catch (e) { daten = null; }
    if (!r.ok) {
      const code = daten && (daten.error_code || daten.code);
      const meldung = MELDUNGEN[code] || (daten && (daten.message || daten.msg || daten.fehler))
        || (r.status >= 500 ? 'Der Server antwortet nicht. Vielleicht ist das Projekt pausiert.' : `Fehler ${r.status}`);
      throw Object.assign(new Error(meldung), { status: r.status, code });
    }
    return daten;
  }

  const alsSitzung = d => ({
    zugang: d.access_token, erneuern: d.refresh_token, bis: d.expires_at || Math.floor(jetzt() / 1000) + (d.expires_in || 3600),
    nutzer: { id: d.user.id, email: d.user.email },
  });

  async function erneuere() {
    const s = lies();
    if (!s) return null;
    if (!erneuert) {
      erneuert = sende('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.erneuern } })
        .then(d => { const neu = alsSitzung(d); merke(neu); return neu; })
        .catch(e => {
          if (e.status === 400 || e.status === 401 || e.status === 403) { merke(null); return null; }   // Sitzung ist ungültig
          throw e;
        })
        .finally(() => { erneuert = null; });
    }
    return erneuert;
  }
  /** Gültiges Zugangs-Token oder null (nicht angemeldet). Erneuert kurz vor Ablauf. */
  async function token() {
    let s = lies();
    if (s && s.bis - jetzt() / 1000 < 60) s = await erneuere();
    return s ? s.zugang : null;
  }

  /** Anfrage als angemeldeter Nutzer; nach «abgelaufen» einmal neu versuchen. */
  async function anfrage(pfad, opt = {}) {
    const t = await token();
    try { return await sende(pfad, { ...opt, token: t }); }
    catch (e) {
      if (e.status !== 401 || !t) throw e;
      const neu = await erneuere();
      if (!neu) throw Object.assign(new Error('Bitte melde dich neu an.'), { status: 401 });
      return sende(pfad, { ...opt, token: neu.zugang });
    }
  }

  const rpc = (name, werte) => anfrage('/rest/v1/rpc/' + name, { method: 'POST', body: werte });

  return {
    sitzung: lies,
    nutzer: () => { const s = lies(); return s ? s.nutzer : null; },
    token, anfrage, rpc,
    funktion: (name, body) => anfrage('/functions/v1/' + name, body === undefined ? {} : { method: 'POST', body }),
    async registrieren({ email, passwort, benutzername, anzeigename }) {
      const name = String(benutzername || '').trim();
      if (!nameGueltig(name)) throw new Error('Benutzername: 3 bis 20 Zeichen, nur Buchstaben, Zahlen, - und _.');
      if (String(passwort || '').length < 8) throw new Error('Das Passwort braucht mindestens 8 Zeichen.');
      if (!(await sende('/rest/v1/rpc/name_frei', { method: 'POST', body: { name } }))) throw new Error(`Der Benutzername «${name}» ist schon vergeben.`);
      const d = await sende('/auth/v1/signup', { method: 'POST', body: { email: String(email).trim(), password: passwort, data: { benutzername: name, anzeigename: String(anzeigename || '').trim() } } });
      if (!d || !d.access_token) throw new Error('Das Konto wartet auf eine Bestätigung per E-Mail. Diese ist in Supabase noch eingeschaltet.');
      merke(alsSitzung(d));
      return lies().nutzer;
    },
    async anmelden(email, passwort) {
      const d = await sende('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: String(email).trim(), password: passwort } });
      merke(alsSitzung(d));
      return lies().nutzer;
    },
    async abmelden() {
      const s = lies();
      merke(null);
      if (s) { try { await sende('/auth/v1/logout?scope=local', { method: 'POST', token: s.zugang }); } catch (e) { /* lokal ist man abgemeldet */ } }
    },
  };
}
