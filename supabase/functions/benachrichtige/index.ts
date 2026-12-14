// Supabase Edge Function «benachrichtige»: verschickt Web-Push-Nachrichten an Freunde.
// GET  → öffentlicher Schlüssel (das Schlüsselpaar wird beim ersten Aufruf erzeugt und bleibt in der Datenbank).
// POST → {art, partie?, an?} vom angemeldeten Nutzer. Den Text bestimmt immer die Funktion selbst, und nur, wenn es
//        das Ereignis in der Datenbank wirklich gibt: Man kann niemandem beliebige Nachrichten schicken.
import webpush from "npm:web-push@3.6.7";

const BASIS = Deno.env.get("SUPABASE_URL")!;
const ausListe = (name: string) => { try { return JSON.parse(Deno.env.get(name) ?? "{}").default as string | undefined; } catch { return undefined; } };
const GEHEIM = ausListe("SUPABASE_SECRET_KEYS") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OFFEN = ausListe("SUPABASE_PUBLISHABLE_KEYS") ?? Deno.env.get("SUPABASE_ANON_KEY")!;
const PUSH_DIENSTE = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const antwort = (daten: unknown, status = 200) => new Response(JSON.stringify(daten), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function db(pfad: string, init: RequestInit = {}) {
  const kopf: Record<string, string> = { apikey: GEHEIM, "Content-Type": "application/json", ...(init.headers as Record<string, string> ?? {}) };
  if (!GEHEIM.startsWith("sb_")) kopf.Authorization = "Bearer " + GEHEIM;
  const r = await fetch(`${BASIS}/rest/v1/${pfad}`, { ...init, headers: kopf });
  const text = await r.text();
  if (!r.ok) throw new Error(`Datenbank ${r.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function schluessel(): Promise<{ oeffentlich: string; privat: string }> {
  let z = await db("push_schluessel?select=oeffentlich,privat&id=eq.1");
  if (!z.length) {
    const neu = webpush.generateVAPIDKeys();
    await db("push_schluessel?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ id: 1, oeffentlich: neu.publicKey, privat: neu.privateKey }) });
    z = await db("push_schluessel?select=oeffentlich,privat&id=eq.1");
  }
  return z[0];
}

async function werIst(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch(`${BASIS}/auth/v1/user`, { headers: { apikey: OFFEN, Authorization: auth } });
  return r.ok ? (await r.json()).id : null;
}

type Nachricht = { an: string; titel: string; text: string; ziel: string; tag: string };

/** Schickt eine Nachricht an alle Geräte einer Person. Gibt zurück, wie viele angekommen sind. */
async function sende(n: Nachricht, s: { oeffentlich: string; privat: string }) {
  const abos = await db(`push_abos?select=endpoint,p256dh,auth&nutzer=eq.${n.an}&limit=10`);
  let gesendet = 0;
  for (const a of abos) {
    let host = "";
    try { host = new URL(a.endpoint).hostname; } catch { continue; }
    if (!PUSH_DIENSTE.some((m) => m.test(host))) continue;   // nur an echte Push-Dienste senden
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        JSON.stringify({ titel: n.titel, text: n.text, ziel: n.ziel, tag: n.tag }),
        { vapidDetails: { subject: "https://luis10b.github.io/sc-x7k2m9/", publicKey: s.oeffentlich, privateKey: s.privat }, TTL: 86400, urgency: "high" });
      gesendet++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db(`push_abos?nutzer=eq.${n.an}&endpoint=eq.${encodeURIComponent(a.endpoint)}`, { method: "DELETE" });
      else console.error("Senden fehlgeschlagen", status);
    }
  }
  return gesendet;
}

/** Am Abend: alle erinnern, die gestern zuletzt etwas gemacht haben. Höchstens einmal pro Tag. */
async function flamme() {
  const tag = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Zurich" });
  const heute = tag(new Date()), gestern = tag(new Date(Date.now() - 86400000));
  const leute = await db(`erinnerung?select=nutzer,serie&zuletzt=eq.${gestern}&serie=gt.0&or=(gemeldet.is.null,gemeldet.lt.${heute})&limit=500`);
  if (!leute.length) return 0;
  const s = await schluessel();
  let gesendet = 0;
  for (const p of leute) {
    await db(`erinnerung?nutzer=eq.${p.nutzer}`, { method: "PATCH", body: JSON.stringify({ gemeldet: heute }) });
    gesendet += await sende({ an: p.nutzer, titel: "Deine Flamme geht aus", text: `${p.serie} ${p.serie === 1 ? "Tag" : "Tage"} in Folge. Mach heute noch etwas!`, ziel: "#heute", tag: "flamme" }, s);
  }
  return gesendet;
}

/** Wer bekommt welche Nachricht? null, wenn es das Ereignis nicht gibt. */
async function nachricht(ich: string, art: string, partieId: string, anId: string) {
  const name = async () => (await db(`spieler?select=anzeigename&id=eq.${ich}`))[0]?.anzeigename ?? "Jemand";
  if (art === "anfrage" || art === "freund") {
    if (!UUID.test(anId)) return null;
    const filter = art === "anfrage" ? `von=eq.${ich}&an=eq.${anId}&angenommen=eq.false` : `von=eq.${anId}&an=eq.${ich}&angenommen=eq.true`;
    if (!(await db(`freundschaften?select=von&${filter}`)).length) return null;
    return { an: anId, titel: art === "anfrage" ? "Neue Freundschaftsanfrage" : "Anfrage angenommen", text: art === "anfrage" ? `${await name()} möchte mit dir befreundet sein.` : `${await name()} ist jetzt dein Freund.`, ziel: "#freunde", tag: `${art}:${ich}` };
  }
  if (!UUID.test(partieId)) return null;
  if (art === "duell" || art === "duell-angenommen") {   // Puzzle-Duell: hier ist «partie» die Nummer des Duells
    const d = (await db(`duelle?select=von,an,status,id&id=eq.${partieId}`))[0];
    if (!d) return null;
    if (art === "duell" && d.status === "angefragt" && d.von === ich) return { an: d.an, titel: "Puzzle-Duell", text: `${await name()} fordert dich zum Puzzle-Duell heraus.`, ziel: "#freunde", tag: `duell:${d.id}` };
    if (art === "duell-angenommen" && d.status === "laeuft" && d.an === ich) return { an: d.von, titel: "Es geht los", text: `${await name()} hat deine Herausforderung angenommen.`, ziel: `#duell:${d.id}`, tag: `duell:${d.id}` };
    return null;
  }
  const p = (await db(`partien?select=*&id=eq.${partieId}`))[0];
  if (!p || (p.weiss !== ich && p.schwarz !== ich)) return null;
  const gegner = p.weiss === ich ? p.schwarz : p.weiss;
  const zeit = p.zeit === "0" ? "ohne Uhr" : p.zeit;
  if (art === "herausforderung" && p.status === "angefragt" && p.von === ich) {
    return { an: gegner, titel: "Herausforderung", text: `${await name()} fordert dich heraus (${zeit}).`, ziel: "#freunde", tag: `partie:${p.id}` };
  }
  if (art === "angenommen" && p.status === "laeuft" && p.von !== ich && p.zuege.length === 0) {
    return { an: gegner, titel: "Es geht los", text: `${await name()} hat deine Herausforderung angenommen.`, ziel: `#online:${p.id}`, tag: `partie:${p.id}` };
  }
  const letzterWar = p.zuege.length % 2 ? p.weiss : p.schwarz;
  if (art === "zug" && p.zeit === "0" && p.zuege.length && letzterWar === ich && (p.status === "laeuft" || p.status === "beendet")) {
    return { an: gegner, titel: p.status === "beendet" ? "Partie beendet" : "Du bist am Zug", text: `${await name()} hat gezogen.`, ziel: `#online:${p.id}`, tag: `partie:${p.id}` };
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === "GET") return antwort({ schluessel: (await schluessel()).oeffentlich });
    if (req.method !== "POST") return antwort({ fehler: "Nicht erlaubt." }, 405);
    const cron = req.headers.get("x-cron");
    if (cron) {   // nur der eigene Zeitplan kennt das Geheimnis
      const [g] = await db("cron_geheimnis?select=wert&id=eq.1");
      if (!g || g.wert !== cron) return antwort({ fehler: "Nicht erlaubt." }, 403);
      return antwort({ gesendet: await flamme() });
    }
    const ich = await werIst(req);
    if (!ich) return antwort({ fehler: "Bitte melde dich an." }, 401);
    const { art, partie, an } = await req.json().catch(() => ({}));
    const n = await nachricht(ich, String(art ?? ""), String(partie ?? ""), String(an ?? ""));
    if (!n) return antwort({ gesendet: 0 });
    return antwort({ gesendet: await sende(n, await schluessel()) });
  } catch (e) {
    console.error(e);
    return antwort({ fehler: "Das hat nicht geklappt." }, 500);
  }
});
