/* ============================================================
   BrettKurs — Blindschach-Kurs: 64 Schritte = 64 Felder (8.11.2026, Bau-Agent A „Kurs“)
   Vertrag: jarvis-deploy/BLINDSCHACH-VERTRAG.md. Reine Logik, kein DOM, klassisches Skript (Safari/WKWebView).
   Reihe = Etappe (1–8), Linie = Schritt (a–g), h = Meilenstein der Etappe (gemischt, Stufe 3, auf Zeit).
   Etappen 1–3 laufen ohne chess.js. Etappen 4–8 brauchen window.Chess (chess.js 1.4) beim Aufruf von
   aufgabe() — nicht schon beim Laden dieser Datei. Jede Schachaufgabe wird beim Erzeugen mit chess.js gebaut
   und geprüft (Legalität, Matt, Gabel, Schach); tools/brett_kurs_test.js prüft alles noch einmal unabhängig.

   Schnittstelle wie im Vertrag: ETAPPEN, SCHRITTE, aufgabe, pruefen, stand, plan, selftest. Alles Folgende ist
   ZUSATZ (nichts entfernt). k2 = Nacharbeit nach Kritiker 1 (8.11.): Stufe-3-Pflicht, Meisterschaft in zwei Sitzungen,
   Sitzung nach Zeit, Figurentastatur, Matt als Zielfeld, Varianten, Sprechtext.

   AUFGABE (jede Karte)
   · stufe 1–3 · quelle (Meilenstein: Herkunftsschritt) · text (Zusatz, darf mit der Frage sichtbar sein) · gross
   · zielMs JE KARTE (Grundzeit des Schritts + Eingabezeit: Brett 0,7 s, blinde Tastatur 1 s je weiteres Feld)
   · dauerMs = geschätzte Gesamtdauer der Karte (Anzeige + 0,8 × zielMs + 1,8 s Lesen/Rückmeldung) → Sitzung nach Zeit
   · san / san_de (Lösungszug englisch / deutsch K D T L S), wenn die Lösung ein Zug ist
   · Felder mit „_“ sind intern (Prüfer, Tests, Varianten): nicht anzeigen, aber mit der Aufgabe aufbewahren.
   · NEUE ART figur: {art:'figur', frage, feld?} – Figurentastatur mit 13 Knöpfen. Antwort = Code aus
     BrettKurs.FIGUR_CODES: 'K','D','T','L','S','B' (Weiss), 'k','d','t','l','s','b' (Schwarz), '' = leer
     (pruefen nimmt auch 'leer'). Ersetzt „Was steht auf …?“ und „Welcher Stein wurde zuletzt geschlagen?“.
   · Matt in 1/2 (e6, f6, g6, b8, h6) ist jetzt art feld: Zielfeld des (ersten) Mattzugs tippen, die ziehende Figur
     steht in der Frage. Mehrere richtige Felder möglich (_p.wert), pruefen kennt sie.
   · folge: dann = innere Aufgabe {art, frage, …}; Antwort und Zeitmessung gelten dann (ms ab dann.frage).
     zeige[i] = {t (Text: „12. Sf3“, „12… Sc6“, „A · 3. Lc4“, „Weiss: Kg1, Tf1, Bauern f2 g2“), ms, sprich}
   · sprich = deutscher Sprechtext für Web Speech (de-DE): „Springer f drei“, „e schlägt d fünf“, „kurze Rochade,
     Schach“, „Zug 5: Läufer c vier“, „Brett A: …“, „Weiss: König g eins, Turm f eins, Bauern f zwei, g zwei“.
     Auf jedem zeige-Eintrag und auf stellung-Karten (ganze Stellung; nicht bei c1, dort wäre es die Lösung).
     Anzeigedauer beim Vorlesen: max(ms, Sprechdauer + 300 ms).
   · stellung: koordinaten (bool) = Koordinaten beim Aufblitzen (Stufe 1 ja, sonst nein; c1 nie), sprich (s. o.).
   · zwei bei Ja/Nein: links = {wert:'nein'}, rechts = {wert:'ja'}.

   aufgabe(schrittId, rng, verlauf, opts)
   · verlauf: frühere Karten/Antworten, älteste zuerst ({schritt, stufe|l, richtig|r} genügt; B setzt a.richtig).
     Stufe ↑ wenn auf der aktuellen Stufe ≥ 4 der letzten 5 richtig (letzte richtig); ↓ bei ≥ 3 Fehlern in den
     letzten 5. Keine id der letzten 6 Karten.
   · opts.stufe = 1|2|3 erzwingt die Stufe (für plan-Einträge mit stufe, z. B. Bestätigung/Wiederholung = 3).
   · opts.wie = frühere Aufgabe → NEUE Variante: gleicher Motor, gleiche Stufe, gleicher Fragetyp, andere Karte
     (Fehler-Topf: nicht dieselbe Karte nochmals, sondern ein Geschwister).

   stand(schrittStand, schrittId) – id als 2. Argument (oder schrittStand.id)
   · Antworten {r, ms, t, l, z}: l = Stufe der Karte, z = zielMs der Karte (Tempo wird je Antwort an z gemessen).
   · Rückgabe: {gemeistert, vorlaeufig, fortschritt, quote, msMedian, tempo (Median ms/z), n, sicher, stufe3
     (Anteil Stufe 3 relativ zur Pflicht), bestaetigungFehl, ziel, gemeistertAm?, vorlaeufigAm?}.
   · vorläufig = erstes Fenster (letzte ziel.n) mit Quote ≥ ziel.quote, Tempo-Median ≤ 1 und ≥ 60 % Stufe 3
     (Etappe 1: ≥ 50 % Stufe ≥ 2 und ≥ 25 % Stufe 3). Der nächste Schritt öffnet sofort (Feld halb gefüllt).
   · gemeistert = Bestätigung an einem SPÄTEREN Tag: ≥ 6 Karten auf Stufe 3, Quote wie ziel.quote mit einem Fehler
     Gnade, Tempo-Median ≤ 1,1. Erst dann gemeistertAm speichern (B tut das, sobald stand().gemeistert).
     Optional speicherbar: vorlaeufigAm. Gespeichertes gemeistertAm bleibt gültig (alte Stände, Migration).

   plan(gesamtStand, heuteIso) → zusätzlich
   · pruefen: [ids] Bestätigungen, die heute fällig sind · vorlaeufig: [ids] · wiederholungstag: bool
   · wdh {id:{stufe 0–6, faellig, wackelt}} (aus den Antworten gerechnet; speichern/anzeigen erlaubt), gemeistertAm,
     wackelt [ids], minuten (Schätzung der Sitzung).
   · sitzung = {laenge (Obergrenze Karten, ≤ 40), zielSek: 300, mischung: [{schritt, anteil (Kartenanteil), karten
     (Richtzahl), art: 'pruefen'|'neu'|'wdh'|'auffrischen', stufe?}]}. B füllt nach Zeit (Σ dauerMs ≈ zielSek),
     höchstens laenge Karten; Einträge art 'pruefen' kommen ZUERST als Block; stufe an aufgabe(…, {stufe}) geben.
   · Bestätigung 6 Karten (nach Fehlversuch 40 % der Sitzung). Wiederholung je fälligem Schritt ≥ 4 Karten auf Stufe 3.
     Bestanden = ≥ 75 % und Tempo-Median ≤ 1,25 → Stufe + 1, Abstände 1, 3, 7, 16, 35, 70, 120 Tage;
     durchgefallen → Stufe − 2, morgen wieder fällig (wackelt). Karten werden ab Fälligkeit gesammelt, bis 4 da sind.
   · Schulden-Bremse: ≥ 6 fällig → halb neu, halb Wiederholung; ≥ 12 fällig oder ein Schritt mehr als
     max(5 Tage, halber Abstand) überfällig →
     Aufräumtag ohne neuen Schritt (hinweis sagt es, neu bleibt der nächste Schritt für morgen).
   · Ab Etappe 2 ohne Fälligkeit: kurz Auffrischen (vorheriger + am längsten nicht geübter Schritt).

   Sonst: brauchtChess(id) · richtigeAntwort(aufgabe) · sanSprich(san) · MOTOREN · FIGUR_CODES · ZIEL_SEK · version.
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------- Brett-Geometrie (ohne chess.js) ---------- */
  const FILES = 'abcdefgh';
  const ALLE = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) ALLE.push(FILES[f] + (r + 1));
  const fx = (s) => FILES.indexOf(s[0]);
  const rx = (s) => Number(s[1]) - 1;
  const sq = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null);
  const istFeld = (s) => typeof s === 'string' && /^[a-h][1-8]$/.test(s);
  /* a1 ist dunkel: (Linie + Reihe) gerade = schwarz — dieselbe Regel wie brett.js (rechts = weiss) */
  const farbe = (s) => ((fx(s) + 1 + Number(s[1])) % 2 === 0 ? 'schwarz' : 'weiss');
  const dF = (a, b) => Math.abs(fx(a) - fx(b));
  const dR = (a, b) => Math.abs(rx(a) - rx(b));
  const cheb = (a, b) => Math.max(dF(a, b), dR(a, b));
  const aufDiag = (a, b) => a !== b && dF(a, b) === dR(a, b);
  const aufGerade = (a, b) => a !== b && (a[0] === b[0] || a[1] === b[1]);
  const INNEN = ALLE.filter((s) => fx(s) >= 2 && fx(s) <= 5 && rx(s) >= 2 && rx(s) <= 5);
  const istRand = (s) => s[0] === 'a' || s[0] === 'h' || s[1] === '1' || s[1] === '8';
  function beziehung(a, b) {
    if (a[0] === b[0]) return 'Linie';
    if (a[1] === b[1]) return 'Reihe';
    return aufDiag(a, b) ? 'Diagonale' : 'Keine';
  }
  /* Felder echt zwischen a und b auf gemeinsamer Linie/Reihe/Diagonale, sonst null */
  function zwischen(a, b) {
    if (a === b || !(aufGerade(a, b) || aufDiag(a, b))) return null;
    const sf = Math.sign(fx(b) - fx(a)), sr = Math.sign(rx(b) - rx(a));
    const out = [];
    for (let f = fx(a) + sf, r = rx(a) + sr; sq(f, r) !== b; f += sf, r += sr) out.push(sq(f, r));
    return out;
  }
  const STRAHLEN = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  STRAHLEN.q = STRAHLEN.r.concat(STRAHLEN.b);
  const SPRUENGE = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  function strahl(s, d) {
    const out = [];
    for (let f = fx(s) + d[0], r = rx(s) + d[1]; sq(f, r); f += d[0], r += d[1]) out.push(sq(f, r));
    return out;
  }
  /* Felder, die eine Figur (k q r b n) von s aus angreift; besetzt sperrt Linien (das Sperrfeld zählt mit) */
  function wirkung(t, s, besetzt) {
    if (t === 'n' || t === 'k') return (t === 'n' ? SPRUENGE : STRAHLEN.q).map(([a, b]) => sq(fx(s) + a, rx(s) + b)).filter(Boolean);
    const out = [];
    for (const d of STRAHLEN[t]) for (const x of strahl(s, d)) { out.push(x); if (besetzt && besetzt.has(x)) break; }
    return out;
  }
  const WEGE = {};
  function springerWege(a) {
    if (WEGE[a]) return WEGE[a];
    const dist = { [a]: 0 }, vor = {}, q = [a];
    while (q.length) {
      const c = q.shift();
      for (const h of wirkung('n', c)) if (dist[h] === undefined) { dist[h] = dist[c] + 1; vor[h] = c; q.push(h); }
    }
    return (WEGE[a] = { dist, vor });
  }
  function springerPfad(a, b) {
    const { vor } = springerWege(a);
    const p = [b];
    while (p[0] !== a) p.unshift(vor[p[0]]);
    return p;
  }
  function diagonaleDurch(x, steigend) {
    return strahl(x, steigend ? [-1, -1] : [-1, 1]).reverse().concat([x], strahl(x, steigend ? [1, 1] : [1, -1]));
  }

  /* ---------- Zufall (nur über rng, damit Tests deterministisch sind) ---------- */
  const zuf = (rng, n) => Math.floor(rng() * n);
  const eins = (rng, arr) => arr[zuf(rng, arr.length)];
  const vonBis = (rng, a, b) => a + zuf(rng, b - a + 1);
  function mischen(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = zuf(rng, i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function median(xs) {
    if (!xs.length) return 0;
    const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  const gross1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  /* ---------- Sprache ---------- */
  const NAME = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
  const BUCH = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' };
  const FARBWORT = { w: 'Weiss', b: 'Schwarz' };
  const JA = { wert: 'ja', label: 'Ja' }, NEIN = { wert: 'nein', label: 'Nein' };
  function figur(c, t, artikel) {
    const adj = c === 'w' ? 'weiss' : 'schwarz';
    if (artikel) return (t === 'q' ? 'die ' : 'der ') + adj + 'e ' + NAME[t];
    return adj + (t === 'q' ? 'e ' : 'er ') + NAME[t];
  }
  const sanDe = (san) => String(san).replace(/[KQRBN]/g, (ch) => BUCH[ch.toLowerCase()]);
  const ohneZeichen = (san) => String(san).replace(/[+#]/g, '');
  const BLIND = { koordinaten: false, brettZeigen: false };
  /* Figurentastatur (Art 'figur'): Grossbuchstabe = Weiss, klein = Schwarz, '' = leer */
  const CODE = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: 'B' };
  const codeVon = (x) => (x ? (x.color === 'w' ? CODE[x.type] : CODE[x.type].toLowerCase()) : '');
  const CODES = ['', 'K', 'D', 'T', 'L', 'S', 'B', 'k', 'd', 't', 'l', 's', 'b'];
  /* Sprechform für Web Speech (de-DE): „Springer f drei“, „e schlägt d fünf“, „kurze Rochade, Schach“ */
  const ZAHLWORT = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];
  const feldSprich = (s) => s[0] + ' ' + ZAHLWORT[Number(s[1])];
  const SAN_NAME = { K: 'König', Q: 'Dame', R: 'Turm', B: 'Läufer', N: 'Springer' };
  function sanSprich(san) {
    let s = String(san), zusatz = '';
    if (s.endsWith('#')) { zusatz = ', Matt'; s = s.slice(0, -1); } else if (s.endsWith('+')) { zusatz = ', Schach'; s = s.slice(0, -1); }
    if (s === 'O-O') return 'kurze Rochade' + zusatz;
    if (s === 'O-O-O') return 'lange Rochade' + zusatz;
    let promo = '';
    const pm = s.match(/=([QRBN])$/);
    if (pm) { promo = ' wird ' + SAN_NAME[pm[1]]; s = s.slice(0, -2); }
    const m = s.match(/^([KQRBN])?([a-h]?[1-8]?)(x?)([a-h][1-8])$/);
    if (!m) return s + zusatz;
    const dis = (m[2] || '').split('').filter(Boolean).map((ch) => (/\d/.test(ch) ? ZAHLWORT[Number(ch)] : ch)).join(' ');
    const t = m[1] ? SAN_NAME[m[1]] + (dis ? ' ' + dis + (m[3] ? ' schlägt ' : ' nach ') : m[3] ? ' schlägt ' : ' ') + feldSprich(m[4])
      : (m[3] ? dis + ' schlägt ' : '') + feldSprich(m[4]);
    return t + promo + zusatz;
  }
  /* Antwortbrett je Stufe: 1 Brett mit Koordinaten, 2 Brett ohne, 3 blind (Tastatur a–h, 1–8) */
  function feldModus(L, p) {
    const m = (p && p.feld) || 'stufe';
    if (m === 'blind') return { koordinaten: false, brettZeigen: false };
    if (m === 'brett') return { koordinaten: L === 1, brettZeigen: true };
    return { koordinaten: L === 1, brettZeigen: L < 3 };
  }
  const kernEins = (feld, extra) => Object.assign({ _p: { typ: 'eins', wert: [feld] } }, extra);

  /* ---------- chess.js-Helfer ---------- */
  function CH() {
    const C = root.Chess;
    if (typeof C !== 'function') throw new Error('BrettKurs: chess.js (window.Chess) fehlt');
    return C;
  }
  const gegner = (c) => (c === 'w' ? 'b' : 'w');
  function steine(c) {
    const out = [];
    c.board().forEach((reihe) => reihe.forEach((x) => { if (x) out.push({ sq: x.square, c: x.color, t: x.type }); }));
    return out;
  }
  const koenig = (c, col) => (steine(c).find((x) => x.t === 'k' && x.c === col) || {}).sq;
  const kurz = (c, s) => { const x = c.get(s); return x.type === 'p' ? 'Bauer ' + s : BUCH[x.type] + s; };
  function fenAus(liste, zug) {
    const m = {};
    liste.forEach((x) => { m[x.sq] = x; });
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', leer = 0;
      for (let f = 0; f < 8; f++) {
        const x = m[sq(f, r)];
        if (!x) { leer++; continue; }
        if (leer) { row += leer; leer = 0; }
        row += x.c === 'w' ? x.t.toUpperCase() : x.t;
      }
      rows.push(row + (leer ? leer : ''));
    }
    return rows.join('/') + ' ' + (zug || 'w') + ' - - 0 1';
  }
  /* lädt nur, was legal ist: die Seite, die nicht am Zug ist, steht nicht im Schach; ruhig = auch kein Schach */
  function laden(fen, ruhig) {
    const C = CH();
    let c;
    try { c = new C(fen); } catch (e) { return null; }
    const z = c.turn(), k = koenig(c, gegner(z));
    if (!k || c.isAttacked(k, z)) return null;
    if (ruhig && c.isCheck()) return null;
    return c;
  }
  const ORDNUNG = 'kqrbnp';
  function seiteText(c, col) {
    const st = steine(c).filter((x) => x.c === col)
      .sort((a, b) => ORDNUNG.indexOf(a.t) - ORDNUNG.indexOf(b.t) || (a.sq < b.sq ? -1 : 1));
    const teile = st.filter((x) => x.t !== 'p').map((x) => BUCH[x.t] + x.sq);
    const b = st.filter((x) => x.t === 'p').map((x) => x.sq);
    if (b.length) teile.push((b.length === 1 ? 'Bauer ' : 'Bauern ') + b.join(' '));
    return FARBWORT[col] + ': ' + teile.join(', ');
  }
  function seiteSprich(c, col) {
    const st = steine(c).filter((x) => x.c === col)
      .sort((a, b) => ORDNUNG.indexOf(a.t) - ORDNUNG.indexOf(b.t) || (a.sq < b.sq ? -1 : 1));
    const teile = st.filter((x) => x.t !== 'p').map((x) => NAME[x.t] + ' ' + feldSprich(x.sq));
    const b = st.filter((x) => x.t === 'p').map((x) => feldSprich(x.sq));
    if (b.length) teile.push((b.length === 1 ? 'Bauer ' : 'Bauern ') + b.join(', '));
    return FARBWORT[col] + ': ' + teile.join(', ');
  }
  const stellungSprich = (c) => seiteSprich(c, 'w') + '. ' + seiteSprich(c, 'b') + '. ' + FARBWORT[c.turn()] + ' am Zug.';
  function ansage(c, msProStein) {
    const n = (col) => steine(c).filter((x) => x.c === col).length;
    return [
      { t: seiteText(c, 'w'), ms: 1500 + msProStein * n('w'), sprich: seiteSprich(c, 'w') },
      { t: seiteText(c, 'b'), ms: 1500 + msProStein * n('b'), sprich: seiteSprich(c, 'b') },
      { t: FARBWORT[c.turn()] + ' am Zug', ms: 1200, sprich: FARBWORT[c.turn()] + ' am Zug' },
    ];
  }
  const GRENZE = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  /* Zufallsstellung: Könige + o.w weisse und o.b schwarze Steine; Läufer einer Seite auf verschiedenen Farben */
  function zufallsStellung(rng, o) {
    const typen = o.typen || 'qrrbbnnppppp';
    for (let v = 0; v < 300; v++) {
      const belegt = new Set(), liste = [];
      const frei = (bauer) => {
        for (let i = 0; i < 80; i++) {
          const s = ALLE[zuf(rng, 64)];
          if (!belegt.has(s) && !(bauer && (s[1] === '1' || s[1] === '8'))) return s;
        }
        return null;
      };
      const wk = frei(false); belegt.add(wk); liste.push({ sq: wk, c: 'w', t: 'k' });
      let bk = null;
      for (let i = 0; i < 80 && !bk; i++) { const s = frei(false); if (s && cheb(s, wk) >= 2) bk = s; }
      if (!bk) continue;
      belegt.add(bk); liste.push({ sq: bk, c: 'b', t: 'k' });
      let ok = true;
      for (const [col, n] of [['w', o.w], ['b', o.b]]) {
        const zahl = {};
        for (let i = 0; i < n && ok; i++) {
          let t = 'p';
          for (let k = 0; k < 30; k++) { t = typen[zuf(rng, typen.length)]; if ((zahl[t] || 0) < GRENZE[t]) break; }
          let s = null;
          for (let k = 0; k < 30; k++) {
            s = frei(t === 'p');
            const zweiter = t === 'b' && liste.find((x) => x.c === col && x.t === 'b');
            if (s && !(zweiter && farbe(zweiter.sq) === farbe(s))) break;
            s = null;
          }
          if (!s) { ok = false; break; }
          zahl[t] = (zahl[t] || 0) + 1; belegt.add(s); liste.push({ sq: s, c: col, t });
        }
      }
      if (!ok) continue;
      const c = laden(fenAus(liste, o.zug || 'w'), o.ruhig);
      if (c) return c;
    }
    return null;
  }

  /* ---------- Partien: Spielstand mit Herkunft jeder Figur (ids[feld] = Startfeld) ---------- */
  function partieNeu(fen) {
    const C = CH();
    const c = fen ? new C(fen) : new C();
    const ids = {};
    steine(c).forEach((x) => { ids[x.sq] = x.sq; });
    const t = c.fen().split(' ');
    return { c, ids, zuege: [], geschlagen: [], umgewandelt: new Set(), bewegt: new Set(), startFen: c.fen(), startNr: Number(t[5]) || 1, startZug: t[1], buchPlies: 0, linie: null, analyseAb: null };
  }
  function ziehe(P, zug) {
    const m = P.c.move(zug);
    const id = P.ids[m.from];
    delete P.ids[m.from];
    if (m.captured) {
      const cap = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
      P.geschlagen.push({ id: P.ids[cap], c: gegner(m.color), t: m.captured, feld: cap, ply: P.zuege.length });
      delete P.ids[cap];
    }
    P.ids[m.to] = id;
    P.bewegt.add(id);
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const r = m.from[1], kurzR = m.flags.includes('k');
      const von = (kurzR ? 'h' : 'a') + r, nach = (kurzR ? 'f' : 'd') + r;
      P.ids[nach] = P.ids[von]; P.bewegt.add(P.ids[von]); delete P.ids[von];
    }
    if (m.promotion) P.umgewandelt.add(id);
    P.zuege.push(m);
    return m;
  }
  const WERT = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  /* Plausibler, nicht starker Zug: entwickeln, rochieren, freie Figuren schlagen, nichts einstellen, etwas Zufall */
  function heuristischerZug(c, rng, ply) {
    const ms = c.moves({ verbose: true });
    if (!ms.length) return null;
    const opp = gegner(c.turn()), imSchach = c.isCheck();
    let best = null, bs = -1e9;
    for (const m of ms) {
      let s = rng() * 1.2;
      if (m.captured) s += WERT[m.captured];
      if (m.promotion) s += m.promotion === 'q' ? 8 : -5;
      if (m.san.endsWith('#')) s += 100; else if (m.san.endsWith('+')) s += 0.3;
      if (m.flags.includes('k') || m.flags.includes('q')) s += 1.6;
      if (m.piece !== 'k') {
        const att = c.attackers(m.to, opp);
        if (att.length) {
          const def = c.attackers(m.to, m.color).filter((x) => x !== m.from).length;
          const minAtt = Math.min.apply(null, att.map((x) => (c.get(x).type === 'k' ? (def ? 99 : 0) : WERT[c.get(x).type])));
          s -= (def ? Math.max(0, WERT[m.piece] - minAtt) : WERT[m.piece]) * 0.95;
        }
      }
      const heim = m.color === 'w' ? '1' : '8';
      if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === heim) s += 0.8;
      if (m.piece === 'n' && (m.to[0] === 'a' || m.to[0] === 'h') && !m.captured) s -= 0.7;
      if (m.piece === 'p' && ply < 14) s += 'de'.includes(m.from[0]) ? 0.5 : 'cf'.includes(m.from[0]) ? 0.2 : -0.25;
      if (m.piece === 'q' && ply < 10 && !m.captured) s -= 0.6;
      if (m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q') && !imSchach) s -= 1.5;
      if (m.piece === 'r' && ply < 16 && !m.captured && m.from[1] === heim) s -= 0.4;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  /* ---------- Daten: Eröffnungslinien (englische SAN, mit chess.js geprüft) ---------- */
  const LINIEN = [
    ['italienisch', 'Italienisch', 'offen', 0, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 a4 Ba7 h3 h6 Nbd2 Re8'],
    ['spanisch', 'Spanisch', 'offen', 0, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7'],
    ['schottisch', 'Schottisch', 'offen', 0, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 g6 Bb2 Bg7'],
    ['london', 'London-System', 'london', 1, 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6 Ne5 Bb7 f4 Ne7'],
    ['londonKid', 'London gegen Königsindisch', 'london', 1, 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7 O-O c5 c3 b6 a4 Bb7 Nbd2 a6'],
    ['londonDb6', 'London gegen …Db6', 'london', 1, 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qb3 c4 Qc2 Bf5 Qc1 e6 Nf3 Nf6 Nbd2 Be7 Be2 O-O'],
    ['caroKlassisch', 'Caro-Kann, klassisch', 'caro', 1, 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6 Bd2 Ngf6 O-O-O Be7'],
    ['caroVorstoss', 'Caro-Kann, Vorstoss', 'caro', 1, 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6 c3 Nge7 Be3 cxd4 cxd4 Ng6 Nc3 Be7'],
    ['caroAbtausch', 'Caro-Kann, Abtausch', 'caro', 1, 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bxf3 Nxf3 Bd6 Bxd6 Qxd6 O-O O-O'],
    ['damengambit', 'Damengambit, abgelehnt', 'dg', 1, 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7 O-O Nxc3 Rxc3 e5'],
    ['slawisch', 'Slawisch', 'dg', 1, 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7 e4 Bg6'],
    ['angenommen', 'Damengambit, angenommen', 'dg', 0, 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 dxc5 Bxc5 Qxd8+ Kxd8 Be2 Ke7 Nbd2 Nbd7'],
    ['najdorf', 'Sizilianisch, Najdorf', 'scharf', 0, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5'],
    ['winawer', 'Französisch, Winawer', 'scharf', 0, 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6 f4 Bd7'],
    ['koenigsindisch', 'Königsindisch', 'scharf', 0, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5'],
  ].map(([id, name, gruppe, eigen, san]) => ({ id, name, gruppe, eigen: !!eigen, zuege: san.split(' ') }));
  const LINIE = {};
  LINIEN.forEach((l) => { LINIE[l.id] = l; });
  const LIN_IDS = LINIEN.map((l) => l.id);
  const linienDer = (gruppen) => LINIEN.filter((l) => gruppen.includes(l.gruppe)).map((l) => l.id);
  const EIGENE = LINIEN.filter((l) => l.eigen).map((l) => l.id);

  /* Bekannte Fallen und Meisterpartien (gemeinfreie Notationen, mit chess.js nachgespielt). analyse = nicht gespielte Schlusszüge. */
  const PARTIEN = [
    ['narr', 'Narrenmatt (die kürzeste Partie)', 0, '1.f3 e5 2.g4 Qh4#'],
    ['schaefer', 'Schäfermatt', 0, '1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7#'],
    ['caroErstickt', 'Caro-Kann-Falle: ersticktes Matt', 0, '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Qe2 Ngf6 6.Nd6#'],
    ['blackburne', 'Blackburne-Shilling-Falle', 0, '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxe5 Qg5 5.Nxf7 Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3#'],
    ['englund', 'Englund-Gambit-Falle', 0, '1.d4 e5 2.dxe5 Nc6 3.Nf3 Qe7 4.Bf4 Qb4+ 5.Bd2 Qxb2 6.Bc3 Bb4 7.Qd2 Bxc3 8.Qxc3 Qc1#'],
    ['budapest', 'Budapester Falle', 0, '1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.Bf4 Nc6 5.Nf3 Bb4+ 6.Nbd2 Qe7 7.a3 Ngxe5 8.axb4 Nd3#'],
    ['petrow', 'Petrow-Falle', 0, '1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nc6 4.Nxc6 dxc6 5.d3 Bc5 6.Bg5 Nxe4 7.Bxd8 Bxf2+ 8.Ke2 Bg4#'],
    ['legal', 'Légal – Saint Brie, Paris 1750', 0, '1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6 5.Nxe5 Bxd1 6.Bxf7+ Ke7 7.Nd5#'],
    ['reti', 'Réti – Tartakower, Wien 1910', 0, '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Qd3 e5 6.dxe5 Qa5+ 7.Bd2 Qxe5 8.O-O-O Nxe4 9.Qd8+ Kxd8 10.Bg5+ Kc7 11.Bd8#'],
    ['aljechin', 'Aljechin – Vasic, Banja Luka 1931', 0, '1.e4 e6 2.d4 d5 3.Nc3 Bb4 4.Bd3 Bxc3+ 5.bxc3 h6 6.Ba3 Nd7 7.Qe2 dxe4 8.Bxe4 Ngf6 9.Bd3 b6 10.Qxe6+ fxe6 11.Bg6#'],
    ['fischer', 'Fischer – Fine, New York 1963', 2, '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O dxc3 8.Qb3 Qe7 9.Nxc3 Nf6 10.Nd5 Nxd5 11.exd5 Ne5 12.Nxe5 Qxe5 13.Bb2 Qg5 14.h4 Qxh4 15.Bxg7 Rg8 16.Rfe1+ Kd8 17.Qg3 Qxg3 18.Bf6#'],
    ['oper', 'Morphy – Herzog/Graf, Paris 1858 (Opernpartie)', 0, '1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#'],
    ['marshall', 'Marshall – Burn, Paris 1900', 2, '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 b6 7.Bd3 Bb7 8.cxd5 exd5 9.Bxf6 Bxf6 10.h4 g6 11.h5 Re8 12.hxg6 hxg6 13.Qc2 Bg7 14.Bxg6 fxg6 15.Qxg6 Nd7 16.Ng5 Qf6 17.Rh8+ Kxh8 18.Qh7#'],
    ['nimzowitsch', 'Nimzowitsch – Alapin, 1911', 0, '1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.exd5 Nxd5 5.Nf3 c5 6.Nxd5 Qxd5 7.Be3 cxd4 8.Nxd4 a6 9.Be2 Qxg2 10.Bf3 Qg6 11.Qd2 e5 12.O-O-O exd4 13.Bxd4 Nc6 14.Bf6 Qxf6 15.Rhe1+ Be7 16.Bxc6+ Kf8 17.Qd8+ Bxd8 18.Re8#'],
    ['lasker', 'Ed. Lasker – Thomas, London 1912', 0, '1.d4 e6 2.Nf3 f5 3.Nc3 Nf6 4.Bg5 Be7 5.Bxf6 Bxf6 6.e4 fxe4 7.Nxe4 b6 8.Ne5 O-O 9.Bd3 Bb7 10.Qh5 Qe7 11.Qxh7+ Kxh7 12.Nxf6+ Kh6 13.Neg4+ Kg5 14.h4+ Kf4 15.g3+ Kf3 16.Be2+ Kg2 17.Rh2+ Kg1 18.Kd2#'],
    ['unsterbliche', 'Anderssen – Kieseritzky, London 1851 (Die Unsterbliche)', 0, '1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7#'],
  ].map(([id, name, analyse, pgn]) => {
    const zuege = pgn.replace(/\d+\./g, ' ').trim().split(/\s+/);
    return { id, name, zuege, gespielt: zuege.length - analyse };
  });
  const PARTIE = {};
  PARTIEN.forEach((g) => { PARTIE[g.id] = g; });
  /* Matt-Stellen in den Partien: [partie, Halbzüge davor, Matt in n, ab Stufe] — Schlusszüge mit chess.js geprüft */
  const MATTSTELLEN = [
    ['narr', 3, 1, 1], ['schaefer', 6, 1, 1], ['caroErstickt', 10, 1, 1], ['blackburne', 13, 1, 1],
    ['legal', 12, 1, 1], ['reti', 20, 1, 1], ['aljechin', 20, 1, 1],
    ['englund', 15, 1, 2], ['budapest', 15, 1, 2], ['petrow', 15, 1, 2],
    ['oper', 32, 1, 2], ['nimzowitsch', 34, 1, 2], ['lasker', 34, 1, 2],
    ['unsterbliche', 44, 1, 3], ['fischer', 34, 1, 3], ['marshall', 34, 1, 3],
    ['legal', 10, 2, 3], ['oper', 30, 2, 3],
  ];

  /* Mattaufgaben (Justins Blindfold-Trainer, per Brute Force geprüft): Stellungsteil der FEN, Weiss am Zug.
     M2: „Stellung|alle Schlüsselzüge“. Varianten: an der d/e-Mitte spiegeln und/oder Farben tauschen. */
  const M1K = ["8/8/4R3/6R1/8/8/3K4/7k","k7/2K5/8/8/3r4/2Q5/8/8","8/4N3/5R2/8/8/1K6/8/k7","8/8/1R1K4/8/8/8/4R3/7k","3R4/8/8/8/8/8/5K1k/8","8/6Q1/4R3/8/8/K7/8/1k6","5k2/8/5K2/8/8/8/1Q6/3n4","8/8/8/8/8/K7/7Q/1k6","6k1/1Q6/R7/1K6/8/8/8/8","6R1/8/8/8/8/3K4/7N/3k4","6r1/8/3Q2b1/8/8/1K6/6R1/7k","2K5/8/8/8/k7/8/3R4/1Q6","5R2/8/8/5K1k/8/8/8/4Q3","6k1/4Q3/8/8/8/2R5/8/3K4","8/6R1/8/K7/3B2Pk/5Q2/8/8","4k2K/6R1/8/8/8/R7/8/8","8/6R1/8/6R1/8/1K6/8/7k","8/8/1R6/8/6R1/8/2K5/k7","8/8/8/8/6R1/K7/4R3/2k5","2n5/8/R7/8/7P/7K/4P3/7k","8/8/8/2R2K1k/8/6Q1/8/8","7k/8/8/8/4R3/8/6R1/3K4","3Q4/5K1k/8/8/8/8/5R2/8","1R6/8/k7/8/K7/R7/8/8","8/8/8/8/8/8/5K1k/1Q6","8/8/8/5K1k/8/8/8/2Q5","1K6/8/8/8/1Q6/2R5/8/k7","8/2K5/k7/8/3Q4/8/6N1/8","2k3K1/7Q/8/8/5R2/8/8/8","8/4K3/4Q3/5N1k/6p1/8/5r2/8"];
  const M1G = ["6Q1/2bPp3/7k/4p3/2P1B3/N7/8/5K2","8/1B3N2/8/6Kp/1r6/8/1Q6/6kr","2K5/8/8/P7/p1Q1P3/3N2R1/8/k7","1R6/1p2Qr2/8/8/k7/3B1p2/3N4/K5N1","n6k/4p2p/3Q3P/2K5/8/4r3/8/8","7k/P4B2/2p3P1/8/2Q5/8/3K4/8","5n2/2r5/b3B1P1/8/k7/3N4/1K1Q4/8","2kb4/8/3p1p1N/3Br3/8/8/1Q3KP1/8","8/4p3/3Q4/7P/5p2/5R2/6Bk/5K2","5B2/2r5/K7/3pN3/pN5k/R4Q2/8/8","8/P5KN/k7/8/1Q5R/7P/1p6/8","8/2p5/8/Pp3p2/5K1k/8/4Q3/8","8/8/5q1N/8/6Q1/k7/1pBP2K1/8","4B3/K4p2/8/4r3/2Q5/1N3p1k/6R1/7q","8/k7/4Q3/2KB4/2N4P/5p2/3q4/8","8/2R5/p4p2/8/5K1n/4N3/4Q3/6k1","2kq4/6R1/7N/5b2/P7/8/2NP2Q1/5K2","8/8/2P5/K4R2/n7/4N2k/8/5Nb1","3k4/3P3N/2Q2K2/8/8/3p3B/8/8","8/p7/1p6/8/1Q6/5N1q/8/3k2K1","7r/4P2b/1r6/5R2/8/2K3N1/8/3k4","2k2B2/6r1/P2b4/1N1p4/8/8/R4K2/4Q3","2N3K1/1B6/8/1Q6/3p4/7k/2p4P/8","k7/7R/6K1/8/1Q4p1/N6b/1pP5/8","8/6Q1/4r3/2p1P3/5p1k/K7/8/5R2","8/p6k/7P/7b/P1K5/8/1Q6/8","k5n1/8/PK1P1N2/7Q/4b3/P7/8/8","8/6Np/1R6/8/2QK4/k7/5P1P/2r2n2","1n6/1B2r3/2P1P3/7p/8/1K5R/8/k7","4R3/8/8/p5r1/3B4/3P1n2/k1K5/2Q5","7k/2n2K2/b2pN3/8/5Q1p/6N1/5P2/8","k7/2BP4/8/1Q6/nN4K1/8/3q4/8","k7/8/8/K6b/3pP3/1Q2P2p/1Rp5/8","Q7/2N5/Kp6/8/8/8/7R/kb6","8/7p/p4N2/5P2/8/5PKn/3Q4/5k2","8/4p2N/8/1p4Q1/k7/8/1K2BbP1/8","5nK1/1p6/4Q3/8/8/2r4P/2R5/k2r4","8/P2r4/8/1N5K/5P2/Q2p4/p7/Bk6","6R1/3K4/8/5B1P/7k/5Q2/7N/5q2","8/rr3PR1/8/8/3P4/8/8/2QK1k2"];
  const M2 = ["4k3/8/1R6/8/8/3Q4/8/1K6|Rb7,Qh7","8/1R6/8/8/8/4K3/8/5k2|Rg7","3R4/6k1/Q7/8/6K1/8/8/8|Rd7+,Kf5,Kg5","8/8/8/6N1/7Q/3K4/8/5k2|Qh2,Qh1+","1k6/8/4Q3/8/4R3/8/8/7K|Qd7,Qf7","8/8/8/8/K7/R2R4/8/7k|Ra2,Rd2","R7/7k/8/8/8/R7/3K4/8|Rg3","8/7p/Q4P1R/8/8/8/8/1K2k3|Qa2,Rh2","8/8/8/2R5/4R3/5K2/8/k7|Rb5,Rb4","8/8/8/k7/N7/8/K1Q5/8|Qb3","k7/8/8/8/8/4RK2/8/5R2|Rb3,Rb1","4Q3/8/R7/8/8/4K1k1/8/8|Qg8+,Rg6+","4k3/8/1N6/8/8/6Q1/2K5/8|Qg7","7k/8/8/8/7K/2R5/4Q3/8|Rc7,Rg3,Qe7","6k1/3N4/5K2/8/8/1R6/8/8|Kg6","8/8/5Q2/6K1/3R4/8/8/7k|Rg4,Rd2","3Q4/1KR5/8/8/8/8/8/4k3|Rc2","k7/8/5Q2/1N1K4/8/8/8/8|Kc6","8/8/7Q/4R3/8/8/k7/4K3|Qb6,Rb5","8/8/4K3/8/7k/4R3/8/8|Kf5","8/8/8/4Q3/3K4/8/8/2kN4|Qe2,Kd3","8/2R5/1Q6/8/7k/8/8/7K|Qg6,Qg1","2k5/8/8/1R6/8/2K4R/8/8|Rh7","8/8/k7/3R4/8/3K4/8/4R3|Rb1","8/6R1/8/8/K6Q/8/8/5k2|Qh2","8/7k/5K2/3R4/6N1/8/8/8|Kf7","5K1R/8/8/8/8/k7/8/1R6|Rh2","R2K4/8/2R5/8/8/8/8/1k6|Rb8+","8/k2N4/4Q3/8/8/K7/8/8|Qb3,Qb6+","8/k3K3/8/4Q3/8/8/4R3/8|Qb5","R7/7k/3Q4/3K4/8/8/8/8|Ra7+,Qg3","1N1R4/7P/8/7k/8/5p2/8/K7|Rg8","6k1/8/R7/7K/Q7/8/8/8|Qd7","7k/4K3/8/8/8/8/4N1Q1/8|Kf8,Kf7,Kf6","8/8/3QK3/7k/8/8/8/4R3|Qg3,Kf5,Rg1","8/7k/8/8/K4R2/5R2/8/8|Rg4,Rg3","8/k7/8/8/3R3K/8/8/6R1|Rb4,Rb1","8/6Q1/k7/8/1K6/8/8/8|Kc5","8/4K3/2Q1R3/8/8/8/k7/8|Qb7,Qb5","8/8/6Q1/8/4K3/8/7k/8|Kf3","8/5Q2/8/3r4/8/6K1/8/6k1|Qf2+,Qxd5","8/8/8/2RK4/8/3Q4/8/7k|Rc2,Qe2,Qd2","8/8/R7/8/3R4/8/8/2K4k|Rg6,Ra2,Rg4","8/7k/8/8/6K1/1R6/2R5/8|Rb7+,Rc7+","3Q4/K7/8/8/2R5/8/8/4k3|Rc2"];

  function fenTransform(stellung, spiegeln, tauschen) {
    let rows = stellung.split('/').map((r) => r.replace(/\d/g, (d) => '.'.repeat(Number(d))).split(''));
    if (spiegeln) rows = rows.map((r) => r.reverse());
    if (tauschen) rows = rows.reverse().map((r) => r.map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())));
    return rows.map((r) => r.join('').replace(/\.+/g, (m) => String(m.length))).join('/') + ' ' + (tauschen ? 'b' : 'w') + ' - - 0 1';
  }
  const feldTransform = (s, spiegeln, tauschen) => sq(spiegeln ? 7 - fx(s) : fx(s), tauschen ? 7 - rx(s) : rx(s));

  /* ============================================================
     Fragen zu einer Stellung (Etappen 4–8). ctx = {c, ids?, P?, bauern?, opfer?, schluessel?}
     Jede liefert einen Kern {key, art, frage, …, _p, _l, _f?, _q} oder null (passt hier nicht).
     ============================================================ */
  const F = {};
  function figurVon(x, von) { return x.t === 'k' ? figur(x.c, 'k', true) : figur(x.c, x.t, true) + ' von ' + von; }
  F.wo = function (ctx, L, rng, p) {
    const c = ctx.c, st = steine(c), P = ctx.P;
    let kand;
    if (ctx.ids) {
      /* nur Steine, die gezogen haben – sonst stünde die Lösung in der Frage („Springer von g1“ → g1) */
      kand = st.filter((x) => ctx.ids[x.sq] && ctx.ids[x.sq] !== x.sq && !(P && P.umgewandelt.has(ctx.ids[x.sq])));
      if (p && p.nur) {
        kand = kand.filter((x) => p.nur.includes(x.t));
        if (p.nur[0] === 'p') { const um = kand.filter((x) => ctx.ids[x.sq][0] !== x.sq[0]); if (um.length && rng() < 0.7) kand = um; }
      } else { const fig = kand.filter((x) => x.t !== 'p' && x.t !== 'k'); if (fig.length && rng() < 0.8) kand = fig; }
    } else {
      /* ohne Zugfolge: nur Eindeutiges (einziger Typ dieser Farbe oder Läufer mit eigener Feldfarbe) */
      kand = st.filter((x) => {
        if (x.t === 'p') return false;
        const gleich = st.filter((y) => y.c === x.c && y.t === x.t);
        return gleich.length === 1 || (x.t === 'b' && gleich.filter((y) => farbe(y.sq) === farbe(x.sq)).length === 1);
      });
      if (p && p.nur) kand = kand.filter((x) => p.nur.includes(x.t));
      const ohneK = kand.filter((x) => x.t !== 'k');
      if (ohneK.length && rng() < 0.85) kand = ohneK;
    }
    if (!kand.length) return null;
    const x = eins(rng, kand);
    let label;
    if (ctx.ids) label = figurVon(x, ctx.ids[x.sq]);
    else if (x.t === 'b' && st.filter((y) => y.c === x.c && y.t === 'b').length > 1) label = 'der ' + (farbe(x.sq) === 'weiss' ? 'weissfeldrige' : 'schwarzfeldrige') + ' Läufer von ' + FARBWORT[x.c];
    else label = figur(x.c, x.t, true);
    return Object.assign({ key: 'wo:' + x.sq + ':' + label, art: 'feld', frage: 'Wo steht ' + label + '?', anzahl: 1 }, feldModus(L, p),
      kernEins(x.sq, { _l: gross1(label) + ' steht auf ' + x.sq + '.', _f: [x.sq], _q: { typ: 'wo', feld: x.sq, c: x.c, t: x.t, von: ctx.ids ? ctx.ids[x.sq] : null } }));
  };
  F.was = function (ctx, L, rng) {
    const c = ctx.c, st = steine(c);
    let feld = null;
    const r = rng();
    if (ctx.P && ctx.P.zuege.length && r < 0.3) {
      const leer = Array.from(new Set(ctx.P.zuege.map((m) => m.from))).filter((s) => !c.get(s));
      if (leer.length) feld = eins(rng, leer);
    }
    if (!feld && r < 0.85) { const pool = st.filter((x) => x.t !== 'k'); if (pool.length) feld = eins(rng, pool).sq; }
    if (!feld) {
      const nah = ALLE.filter((s) => !c.get(s) && st.some((x) => cheb(x.sq, s) === 1));
      if (!nah.length) return null;
      feld = eins(rng, nah);
    }
    const ist = c.get(feld);
    return { key: 'was:' + feld, art: 'figur', frage: 'Was steht auf ' + feld + '?', feld, _p: { typ: 'code', wert: codeVon(ist) },
      _l: ist ? 'Auf ' + feld + ' steht ' + figur(ist.color, ist.type, true) + '.' : feld + ' ist leer.', _f: [feld], _q: { typ: 'was', feld } };
  };
  F.anzahl = function (ctx, L, rng) {
    const st = steine(ctx.c), col = rng() < 0.5 ? 'w' : 'b';
    const arten = ['bauern', 'figuren'];
    if (ctx.P && ctx.P.geschlagen.length) arten.push('geschlagen', 'geschlagen');
    const art = eins(rng, arten);
    let liste, frage;
    if (art === 'bauern') { liste = st.filter((x) => x.c === col && x.t === 'p').map((x) => x.sq); frage = 'Wie viele Bauern hat ' + FARBWORT[col] + '?'; }
    else if (art === 'figuren') { liste = st.filter((x) => x.c === col && x.t !== 'p').map((x) => BUCH[x.t] + x.sq); frage = 'Wie viele Figuren hat ' + FARBWORT[col] + ' (ohne Bauern, König mitgezählt)?'; }
    else { liste = ctx.P.geschlagen.map((g) => gross1(figur(g.c, g.t, false))); frage = 'Wie viele Steine wurden bisher geschlagen (Bauern mitgezählt)?'; }
    const n = liste.length;
    if (n > 9) return null;
    return { key: 'anz:' + art + (art === 'geschlagen' ? '' : col), art: 'zahl', frage, max: 9, _p: { typ: 'zahl', wert: n },
      _l: n + (n ? ': ' + liste.join(', ') : '') + '.', _q: { typ: 'anzahl', art, c: col, n } };
  };
  F.angriff = function (ctx, L, rng) {
    const c = ctx.c, st = steine(c).filter((x) => x.t !== 'k');
    if (!st.length) return null;
    const will = rng() < 0.5;
    const pool = st.filter((x) => (c.attackers(x.sq, gegner(x.c)).length > 0) === will);
    if (!pool.length) return null;                                // sonst kippt die Antwort einseitig – lieber ein anderer Fragetyp
    const x = eins(rng, pool), att = c.attackers(x.sq, gegner(x.c)), ja = att.length > 0;
    return { key: 'an:' + x.sq, art: 'zwei', frage: 'Wird ' + figur(x.c, x.t, true) + ' auf ' + x.sq + ' angegriffen?', gross: (BUCH[x.t] || '') + x.sq,
      links: NEIN, rechts: JA, _p: { typ: 'wert', wert: ja ? 'ja' : 'nein' },
      _l: ja ? 'Ja – ' + att.map((s) => kurz(c, s)).join(', ') + (att.length > 1 ? ' greifen an.' : ' greift an.') : 'Nein – keine gegnerische Figur greift ' + x.sq + ' an.',
      _f: [x.sq].concat(att), _q: { typ: 'angriff', feld: x.sq, ja } };
  };
  F.rochade = function (ctx, L, rng) {
    const c = ctx.c, P = ctx.P;
    if (!P || P.startFen.split(' ')[2] !== 'KQkq') return null;
    const col = rng() < 0.5 ? 'w' : 'b', seite = rng() < 0.5 ? 'k' : 'q';
    const ja = !!c.getCastlingRights(col)[seite];
    let grund = 'Das Recht ist weg.';
    const turm = (seite === 'k' ? 'h' : 'a') + (col === 'w' ? '1' : '8');
    for (const m of P.zuege) {
      if (m.color === col && (m.flags.includes('k') || m.flags.includes('q'))) { grund = FARBWORT[col] + ' hat schon rochiert (' + sanDe(m.san) + ').'; break; }
      if (m.color === col && m.piece === 'k') { grund = 'Der König hat schon gezogen (' + sanDe(m.san) + ').'; break; }
      if (m.color === col && m.from === turm) { grund = 'Der Turm von ' + turm + ' hat gezogen (' + sanDe(m.san) + ').'; break; }
      if (m.color !== col && m.to === turm) { grund = 'Der Turm auf ' + turm + ' wurde geschlagen.'; break; }
    }
    return { key: 'ro:' + col + seite, art: 'zwei', frage: 'Darf ' + FARBWORT[col] + ' noch ' + (seite === 'k' ? 'kurz' : 'lang') + ' rochieren (das Recht, nicht unbedingt jetzt)?',
      gross: seite === 'k' ? 'O-O' : 'O-O-O', links: NEIN, rechts: JA, _p: { typ: 'wert', wert: ja ? 'ja' : 'nein' },
      _l: ja ? 'Ja – König und Turm ' + turm + ' haben noch nicht gezogen.' : 'Nein – ' + grund, _q: { typ: 'rochade', c: col, seite, ja } };
  };
  F.geschlagen = function (ctx, L, rng) {
    const P = ctx.P;
    if (!P || !P.geschlagen.length) return null;
    const g = P.geschlagen[P.geschlagen.length - 1];
    return { key: 'gs:' + P.geschlagen.length, art: 'figur', frage: 'Welcher Stein wurde zuletzt geschlagen?', _p: { typ: 'code', wert: codeVon({ color: g.c, type: g.t }) },
      _l: gross1(figur(g.c, g.t, true)) + ' auf ' + g.feld + ' (' + sanDe(P.zuege[g.ply].san) + ').', _f: [g.feld], _q: { typ: 'geschlagen' } };
  };
  /* Hat ein Stein schon gezogen? (statt „Wo steht der Springer von g1?“, wenn er noch dort steht) */
  F.gezogen = function (ctx, L, rng) {
    const P = ctx.P;
    if (!ctx.ids || !P) return null;
    const st = steine(ctx.c).filter((x) => x.t !== 'k' && x.t !== 'p' && ctx.ids[x.sq] && !P.umgewandelt.has(ctx.ids[x.sq]));
    if (!st.length) return null;
    const will = rng() < 0.5;
    let pool = st.filter((x) => P.bewegt.has(ctx.ids[x.sq]) === will);
    if (!pool.length) pool = st;
    const x = eins(rng, pool), von = ctx.ids[x.sq], ja = P.bewegt.has(von), wer = figurVon(x, von);
    return { key: 'gz:' + von, art: 'zwei', frage: 'Hat ' + wer + ' schon gezogen?', gross: BUCH[x.t] + von, links: NEIN, rechts: JA,
      _p: { typ: 'wert', wert: ja ? 'ja' : 'nein' }, _l: ja ? 'Ja – ' + gross1(wer) + ' steht jetzt auf ' + x.sq + '.' : 'Nein – ' + gross1(wer) + ' steht noch auf ' + von + '.',
      _f: [x.sq], _q: { typ: 'gezogen', von, feld: x.sq } };
  };
  F.linieBauer = function (ctx, L, rng) {
    const st = steine(ctx.c), col = rng() < 0.5 ? 'w' : 'b';
    const mit = new Set(st.filter((x) => x.c === col && x.t === 'p').map((x) => x.sq[0]));
    const ohne = FILES.split('').filter((f) => !mit.has(f)), da = Array.from(mit);
    if (!ohne.length || da.length < 3) return null;
    const r = eins(rng, ohne);
    const opts = mischen(rng, da).slice(0, 3).concat([r]).sort();
    return { key: 'lb:' + col + r, art: 'wahl', frage: 'Auf welcher dieser Linien hat ' + FARBWORT[col] + ' keinen Bauern?', optionen: opts.map((f) => f + '-Linie'),
      _p: { typ: 'index', wert: opts.indexOf(r) }, _l: 'Auf der ' + r + '-Linie hat ' + FARBWORT[col] + ' keinen Bauern.', _q: { typ: 'linieBauer', c: col, linie: r } };
  };
  F.bauerWo = function (ctx, L, rng, p) {
    const st = steine(ctx.c), col = rng() < 0.5 ? 'w' : 'b';
    const bauern = st.filter((x) => x.c === col && x.t === 'p');
    const einzeln = bauern.filter((x) => bauern.filter((y) => y.sq[0] === x.sq[0]).length === 1);
    if (!einzeln.length) return null;
    const heim = col === 'w' ? '2' : '7', bewegt = einzeln.filter((x) => x.sq[1] !== heim);
    const x = eins(rng, bewegt.length && rng() < 0.8 ? bewegt : einzeln);
    return Object.assign({ key: 'bw:' + x.sq, art: 'feld', frage: 'Wo steht der ' + (col === 'w' ? 'weisse ' : 'schwarze ') + x.sq[0] + '-Bauer?', anzahl: 1 }, feldModus(L, p),
      kernEins(x.sq, { _l: 'Der ' + x.sq[0] + '-Bauer steht auf ' + x.sq + '.', _f: [x.sq], _q: { typ: 'wo', feld: x.sq, c: col, t: 'p' } }));
  };
  const GRUPPEN = [
    { id: 'wP', c: 'w', t: 'p', l: 'die weissen Bauern' }, { id: 'bP', c: 'b', t: 'p', l: 'die schwarzen Bauern' },
    { id: 'wL', c: 'w', t: 'bn', l: 'die weissen Läufer und Springer' }, { id: 'bL', c: 'b', t: 'bn', l: 'die schwarzen Läufer und Springer' },
    { id: 'wF', c: 'w', t: 'kqrbn', l: 'die weissen Figuren (ohne Bauern)' }, { id: 'bF', c: 'b', t: 'kqrbn', l: 'die schwarzen Figuren (ohne Bauern)' },
    { id: 'wA', c: 'w', t: 'kqrbnp', l: 'alle weissen Steine' }, { id: 'bA', c: 'b', t: 'kqrbnp', l: 'alle schwarzen Steine' },
    { id: 'S', c: 'wb', t: 'qr', l: 'alle Türme und Damen' },
  ];
  F.alle = function (ctx, L, rng, p) {
    const st = steine(ctx.c), max = [4, 6, 8][L - 1];
    const gr = GRUPPEN.filter((g) => !(p && p.gruppen) || p.gruppen.includes(g.id));
    const ok = mischen(rng, gr).map((g) => ({ g, felder: st.filter((x) => g.c.includes(x.c) && g.t.includes(x.t)).map((x) => x.sq).sort() }))
      .filter((x) => x.felder.length >= 1 && x.felder.length <= max);
    if (!ok.length) return null;
    const w = ok[0], n = w.felder.length;
    return Object.assign({ key: 'al:' + w.g.id, art: 'feld', frage: 'Wo stehen ' + w.g.l + '? (' + n + (n === 1 ? ' Feld)' : ' Felder)'), anzahl: n }, feldModus(L, p),
      { _p: { typ: 'alle', wert: w.felder }, _l: gross1(w.g.l) + ': ' + w.felder.join(' ') + '.', _f: w.felder, _q: { typ: 'alle', c: w.g.c, t: w.g.t } });
  };
  const langText = (t, von, nach, schlag) => BUCH[t] + von + (schlag ? 'x' : '–') + nach;
  function warumIllegal(c, x, t, auf, zug) {
    if (auf && auf.color === zug) return 'auf ' + t + ' steht eine eigene Figur.';
    if (x.t === 'p') {
      if (x.sq[0] === t[0] && auf) return 'der Bauer ist blockiert – ' + t + ' ist besetzt.';
      if (x.sq[0] !== t[0] && !auf) return 'ein Bauer zieht nur schräg, wenn er schlägt.';
    }
    const block = (x.t === 'n' || x.t === 'k' || x.t === 'p' ? [] : zwischen(x.sq, t) || []).filter((s) => c.get(s));
    if (block.length) return 'der Weg ist versperrt (' + block.join(', ') + ').';
    return 'der eigene König stünde danach im Schach.';
  }
  F.legal = function (ctx, L, rng) {
    const c = ctx.c, zug = c.turn(), ms = c.moves({ verbose: true });
    if (!ms.length) return null;
    const legal = new Set(ms.map((m) => m.from + m.to));
    let text, ja, grund = '', von, nach;
    if (rng() < 0.5) {
      const pool = ms.filter((m) => !m.flags.includes('k') && !m.flags.includes('q') && !m.promotion);
      const fig = pool.filter((m) => m.piece !== 'p');
      if (!pool.length) return null;
      const m = eins(rng, fig.length && rng() < 0.75 ? fig : pool);
      text = langText(m.piece, m.from, m.to, !!m.captured); ja = true; von = m.from; nach = m.to;
    } else {
      const kand = [];
      steine(c).forEach((x) => {
        if (x.c !== zug) return;
        const ziele = x.t === 'p' ? [0, -1, 1].map((d) => sq(fx(x.sq) + d, rx(x.sq) + (zug === 'w' ? 1 : -1))).filter(Boolean) : wirkung(x.t, x.sq, null);
        ziele.forEach((t) => {
          if (legal.has(x.sq + t) || (x.t === 'p' && (t[1] === '8' || t[1] === '1'))) return;
          const auf = c.get(t);
          if (auf && auf.color === zug && rng() < 0.85) return;
          kand.push({ x, t, auf });
        });
      });
      if (!kand.length) return null;
      const k = eins(rng, kand);
      text = langText(k.x.t, k.x.sq, k.t, !!(k.auf && k.auf.color !== zug)); ja = false; von = k.x.sq; nach = k.t;
      grund = warumIllegal(c, k.x, k.t, k.auf, zug);
    }
    return { key: 'lg:' + text, art: 'zwei', frage: FARBWORT[zug] + ' ist am Zug. Ist ' + text + ' erlaubt?', gross: text, links: NEIN, rechts: JA,
      _p: { typ: 'wert', wert: ja ? 'ja' : 'nein' }, _l: ja ? 'Ja – ' + text + ' ist legal.' : 'Nein – ' + grund, _f: [von, nach], _q: { typ: 'legal', von, nach, ja } };
  };
  const nurDamenUmwandlung = (ms) => ms.filter((m) => !m.promotion || m.promotion === 'q');
  function zugWahl(rng, richtig, falsch, frage, key, l, q) {
    const opt = mischen(rng, [richtig].concat(falsch));
    return { key, art: 'wahl', frage, optionen: opt.map((m) => sanDe(ohneZeichen(m.san))), _p: { typ: 'index', wert: opt.indexOf(richtig) },
      _l: l, _f: [richtig.from, richtig.to], san: richtig.san, san_de: sanDe(richtig.san), _q: Object.assign({ optionen: opt.map((m) => m.san) }, q) };
  }
  F.schachZug = function (ctx, L, rng) {
    const c = ctx.c, ms = nurDamenUmwandlung(c.moves({ verbose: true }));
    const sch = ms.filter((m) => /[+#]/.test(m.san)), nicht = ms.filter((m) => !/[+#]/.test(m.san));
    if (!sch.length || nicht.length < 3) return null;
    const r = eins(rng, sch);
    return zugWahl(rng, r, mischen(rng, nicht).slice(0, 3), FARBWORT[c.turn()] + ' ist am Zug. Welcher Zug gibt Schach?', 'sz:' + r.san,
      sanDe(r.san) + ' gibt Schach.', { typ: 'schachZug' });
  };
  F.naechster = function (ctx, L, rng) {
    const P = ctx.P;
    if (!P || !P.linie || P.buchPlies !== P.zuege.length || P.zuege.length >= P.linie.zuege.length) return null;
    const c = ctx.c, ms = nurDamenUmwandlung(c.moves({ verbose: true }));
    const r = ms.find((m) => m.san === P.linie.zuege[P.zuege.length]);
    if (!r) return null;
    const rest = ms.filter((m) => m !== r);
    const plaus = rest.filter((m) => m.piece === r.piece || (m.piece !== 'k' && m.piece !== 'q' && 'bcdefg'.includes(m.from[0])));
    const falsch = mischen(rng, plaus.length >= 3 ? plaus : rest).slice(0, 3);
    if (falsch.length < 3) return null;
    const nr = P.startNr + Math.floor((P.zuege.length + (P.startZug === 'b' ? 1 : 0)) / 2);
    return zugWahl(rng, r, falsch, P.linie.name + ': Wie geht die Linie weiter? (' + FARBWORT[c.turn()] + ' am Zug)', 'nx:' + P.linie.id + ':' + P.zuege.length,
      'Die Linie geht mit ' + nr + (c.turn() === 'w' ? '. ' : '… ') + sanDe(r.san) + ' weiter.', { typ: 'naechster', linie: P.linie.id, ply: P.zuege.length });
  };
  /* Matt als Erzeugung: Zielfeld tippen; die ziehende Figur steht in der Frage (eindeutig benannt) */
  function benannteFigur(c, von) {
    const x = c.get(von), gleich = steine(c).filter((y) => y.c === x.color && y.t === x.type);
    return x.type === 'k' || gleich.length === 1 ? figur(x.color, x.type, true) : figur(x.color, x.type, true) + ' von ' + von;
  }
  F.matt = function (ctx, L, rng, p) {
    const c = ctx.c, ms = c.moves({ verbose: true }), matt = ms.filter((m) => m.san.endsWith('#'));
    if (!matt.length) return null;
    const r = eins(rng, matt), von = r.from, eigene = matt.filter((m) => m.from === von);
    const ziele = Array.from(new Set(eigene.map((m) => m.to))).sort(), auch = matt.filter((m) => m.from !== von);
    return Object.assign({ key: 'mt:' + von, art: 'feld', frage: FARBWORT[c.turn()] + ' setzt in einem Zug matt: wohin zieht ' + benannteFigur(c, von) + '?', anzahl: 1 }, feldModus(L, p),
      { _p: { typ: 'eins', wert: ziele }, _l: Array.from(new Set(eigene.map((m) => sanDe(m.san)))).join(' oder ') + ' ist Matt.' + (auch.length ? ' Auch Matt: ' + auch.map((m) => sanDe(m.san)).join(', ') + '.' : ''),
        _f: [von].concat(ziele), san: r.san, san_de: sanDe(r.san), _q: { typ: 'mattFeld', von, n: 1 } });
  };
  /* ist m ein Schlüssel für Matt in 2 (oder sofort Matt)? Bricht beim ersten Gegenbeweis ab — schnell für falsche Züge */
  function istSchluessel2(c, m) {
    c.move(m);
    try {
      if (c.isCheckmate()) return true;
      const antw = c.moves({ verbose: true });
      if (!antw.length) return false;
      for (const a of antw) {
        c.move(a);
        const hat = c.moves().some((s) => s.endsWith('#'));
        c.undo();
        if (!hat) return false;
      }
      return true;
    } finally { c.undo(); }
  }
  const SCHL2 = {};   // fen+Feld → Zielfelder der Schlüsselzüge dieser Figur (Suche auf vollem Brett kostet; Stellungen kehren wieder)
  F.matt2 = function (ctx, L, rng, p) {
    const c = ctx.c, ms = c.moves({ verbose: true });
    const r = ms.find((m) => m.san === eins(rng, ctx.schluessel));
    if (!r) return null;
    const von = r.from, k = c.fen() + von;
    if (!SCHL2[k]) SCHL2[k] = Array.from(new Set(ms.filter((m) => m.from === von && istSchluessel2(c, m)).map((m) => m.to))).sort();
    const ziele = SCHL2[k];
    if (!ziele.includes(r.to)) return null;
    c.move(r);
    const a = c.moves({ verbose: true })[0];
    let weiter = '';
    if (a) { c.move(a); const mm = c.moves().find((x) => x.endsWith('#')); c.undo(); weiter = ' Zum Beispiel ' + sanDe(r.san) + ' ' + sanDe(a.san) + ' ' + sanDe(mm || '') + '.'; }
    c.undo();
    return Object.assign({ key: 'm2:' + von, art: 'feld', frage: FARBWORT[c.turn()] + ' setzt in zwei Zügen matt. Erster Zug: wohin zieht ' + benannteFigur(c, von) + '?', anzahl: 1 }, feldModus(L, p),
      { _p: { typ: 'eins', wert: ziele }, _l: sanDe(r.san) + ' – danach ist jede Antwort matt.' + weiter, _f: [von].concat(ziele), san: r.san, san_de: sanDe(r.san), _q: { typ: 'mattFeld', von, n: 2 } });
  };
  F.haengt = function (ctx, L, rng, p) {
    const c = ctx.c, opfer = ctx.opfer || (rng() < 0.5 ? 'w' : 'b');
    const h = steine(c).filter((x) => x.c === opfer && x.t !== 'k' && c.attackers(x.sq, gegner(opfer)).length > 0 && c.attackers(x.sq, opfer).length === 0);
    if (h.length !== 1) return null;
    const x = h[0], att = c.attackers(x.sq, gegner(opfer));
    return Object.assign({ key: 'hg:' + x.sq, art: 'feld', frage: 'Welcher ' + (opfer === 'w' ? 'weisse' : 'schwarze') + ' Stein hängt (angegriffen und ungedeckt)?', anzahl: 1 }, feldModus(L, p),
      kernEins(x.sq, { _l: gross1(figur(x.c, x.t, true)) + ' auf ' + x.sq + ' – angegriffen von ' + att.map((s) => kurz(c, s)).join(', ') + ', von niemandem gedeckt.',
        _f: [x.sq].concat(att), _q: { typ: 'haengt', feld: x.sq, c: opfer } }));
  };
  const FT = {
    wo: F.wo, was: F.was, anzahl: F.anzahl, angriff: F.angriff, rochade: F.rochade, geschlagen: F.geschlagen,
    linieBauer: F.linieBauer, bauerWo: F.bauerWo, alle: F.alle, legal: F.legal, schachZug: F.schachZug,
    naechster: F.naechster, matt: F.matt, haengt: F.haengt, gezogen: F.gezogen,
    schachAnzahl: (ctx) => {
      const c = ctx.c, ms = c.moves({ verbose: true });
      if (ms.some((m) => m.promotion)) return null;
      const sch = ms.filter((m) => /[+#]/.test(m.san));
      if (!sch.length || sch.length > 6) return null;
      return { key: 'ca', art: 'zahl', frage: 'Wie viele verschiedene Schachgebote hat ' + FARBWORT[c.turn()] + '?', max: 9, _p: { typ: 'zahl', wert: sch.length },
        _l: sch.length + ': ' + sch.map((m) => sanDe(m.san)).join(', ') + '.', _f: Array.from(new Set(sch.map((m) => m.to))), _q: { typ: 'checks' } };
    },
    haengtGegner: (ctx, L, rng, p) => F.haengt({ c: ctx.c, opfer: gegner(ctx.c.turn()) }, L, rng, p),
    woBauer: (ctx, L, rng, p) => F.wo(ctx, L, rng, Object.assign({}, p, { nur: ['p'] })),
    woKoenigTurm: (ctx, L, rng, p) => F.wo(ctx, L, rng, Object.assign({}, p, { nur: ['k', 'r'] })),
    alleBauern: (ctx, L, rng, p) => F.alle(ctx, L, rng, Object.assign({}, p, { gruppen: ['wP', 'bP'] })),
  };
  function frageAus(ctx, typen, L, rng, p) {
    for (const t of mischen(rng, typen)) { const f = FT[t](ctx, L, rng, p); if (f) { f._t = t; return f; } }
    return null;
  }
  /* Hüllen: innere Aufgabe → dann; interne Felder und san bleiben oben */
  function trenne(inner) {
    const dann = {}, meta = {};
    Object.keys(inner).forEach((k) => {
      if (k === 'key') return;
      if (k[0] === '_' || k === 'san' || k === 'san_de') meta[k] = inner[k]; else dann[k] = inner[k];
    });
    return { dann, meta };
  }
  /* extra: {koordinaten (beim Aufblitzen), sprich (Ansage der ganzen Stellung für „nur hören“)} */
  function inStellung(fen, zeigeMs, frage, inner, key, extra) {
    const { dann, meta } = trenne(inner);
    return Object.assign({ key: key + '|' + inner.key, art: 'stellung', frage, fen, zeigeMs }, extra || {}, { dann }, meta, { _fen: fen });
  }
  function inFolge(zeige, frage, inner, key, pos) {
    const { dann, meta } = trenne(inner);
    return Object.assign({ key: key + '|' + inner.key, art: 'folge', frage, zeige, dann }, meta, { _pos: pos });
  }
  const posVon = (P) => ({ start: P.startFen, zuege: P.zuege.map((m) => m.san), ende: P.c.fen() });
  function zugListe(P, ms, brett) {
    let n = P.startNr, col = P.startZug;
    return P.zuege.map((m, i) => {
      const ana = P.analyseAb != null && i >= P.analyseAb;
      const t = (brett ? brett + ' · ' : '') + n + (col === 'w' ? '. ' : '… ') + sanDe(m.san) + (ana ? ' (Analyse)' : '');
      const sprich = (brett ? 'Brett ' + brett + ': ' : '') + (ana ? 'Analyse: ' : '') + (col === 'w' && (i === 0 || n % 5 === 0) ? 'Zug ' + n + ': ' : '') + sanSprich(m.san);
      if (col === 'b') n++;
      col = gegner(col);
      return { t, ms, sprich };
    });
  }
  function spielErzeugen(rng, plies, o) {
    const P = partieNeu(null);
    const pool = (o && o.linien) || LIN_IDS;
    if (o && (o.nurLinie || rng() < (o.anteil == null ? 0.85 : o.anteil))) {
      const l = LINIE[eins(rng, pool)];
      const k = o.nurLinie ? Math.min(plies, l.zuege.length) : vonBis(rng, Math.min(2, plies), Math.min(plies, l.zuege.length));
      for (let i = 0; i < k; i++) ziehe(P, l.zuege[i]);
      P.linie = l; P.buchPlies = k;
    }
    while (P.zuege.length < plies && !P.c.isGameOver()) {
      const m = heuristischerZug(P.c, rng, P.zuege.length);
      if (!m) break;
      ziehe(P, m);
    }
    return P;
  }
  /* Echte Stellung: Schnappschuss einer plausiblen Partie (Buchlinie + Fortsetzung), auf nMin–nMax Steine gekürzt –
     behalten werden die Könige und die Steine nahe an Königen und letzten Zügen (dort liegen die Chunks). */
  const SPIELE = [];   // Vorrat erzeugter Partien (Stellung + Brennpunkte); Abwechslung kommt aus Partie und Schnitt
  function schnappschuss(rng) {
    if (SPIELE.length >= 24 && rng() < 0.75) return eins(rng, SPIELE);
    const P = spielErzeugen(rng, vonBis(rng, 14, 36), { anteil: 0.8 });
    const g = { alle: steine(P.c), zug: P.c.turn(), fokus: [koenig(P.c, 'w'), koenig(P.c, 'b')].concat(P.zuege.slice(-4).map((m) => m.to)) };
    if (SPIELE.length < 40) SPIELE.push(g); else SPIELE[zuf(rng, 40)] = g;
    return g;
  }
  function echteStellung(rng, nMin, nMax, o) {
    o = o || {};
    for (let v = 0; v < 40; v++) {
      const { alle, fokus, zug } = schnappschuss(rng);
      if (alle.length < nMin) continue;
      for (let w = 0; w < 6; w++) {
        let st = alle;
        if (alle.length > nMax) {
          const n = vonBis(rng, nMin, nMax);
          const rest = alle.filter((x) => x.t !== 'k').map((x) => ({ x, d: Math.min.apply(null, fokus.map((f) => cheb(f, x.sq))) + rng() * 3 }))
            .sort((a, b) => a.d - b.d).slice(0, n - 2).map((y) => y.x);
          st = alle.filter((x) => x.t === 'k').concat(rest);
        }
        const c = laden(fenAus(st, o.zug || zug), o.ruhig);
        if (c && (!o.pruef || o.pruef(c))) return c;
      }
    }
    return null;
  }
  function partieAus(g, plies) {
    const P = partieNeu(null);
    for (let i = 0; i < plies; i++) ziehe(P, g.zuege[i]);
    P.partie = g; P.analyseAb = g.gespielt;
    return P;
  }

  /* ============================================================
     MOTOREN — Generator je Aufgabenfamilie: (p = Schritt-Parameter, L = Stufe 1–3, rng) → Kern | null
     ============================================================ */
  const M = {};
  M.farbe = function (p, L, rng) {
    const pool = L === 1 ? ALLE.filter((s) => s[1] <= '2' || s[1] >= '7' || 'de'.includes(s[0])) : L === 2 ? ALLE : ALLE.filter((s) => !istRand(s));
    const s = eins(rng, pool), f = farbe(s), summe = fx(s) + 1 + Number(s[1]);
    return { key: s, art: 'zwei', frage: 'Welche Farbe?', gross: s, links: { wert: 'schwarz', label: 'Schwarz' }, rechts: { wert: 'weiss', label: 'Weiss' },
      _p: { typ: 'wert', wert: f }, _l: s + ' ist ' + f, _f: [s], _e: s[0] + ' = ' + (fx(s) + 1) + ', plus ' + s[1] + ' = ' + summe + (summe % 2 ? ' – ungerade, also weiss' : ' – gerade, also schwarz'),
      _q: { typ: 'farbe', feld: s } };
  };
  M.finden = function (p, L, rng) {
    const s = eins(rng, L === 3 ? INNEN.concat(ALLE.filter((x) => !istRand(x))) : ALLE);
    return Object.assign({ key: s, art: 'feld', frage: 'Tippe ' + s + '.', anzahl: 1, koordinaten: L === 1, brettZeigen: true },
      kernEins(s, { _l: 'Das ist ' + s + '.', _f: [s], _q: { typ: 'feld', feld: s } }));
  };
  M.benennen = function (p, L, rng) {
    const PAARE = [['e1', 'e8'], ['a1', 'h8'], ['h1', 'a8'], ['d1', 'd8']];
    for (let v = 0; v < 100; v++) {
      const s = eins(rng, ALLE);
      const pr = PAARE.find(([w, b]) => w !== s && b !== s && !wirkung('n', s).includes(b));
      if (!pr) continue;
      const fen = fenAus([{ sq: pr[0], c: 'w', t: 'k' }, { sq: pr[1], c: 'b', t: 'k' }, { sq: s, c: 'w', t: 'n' }], 'w');
      return inStellung(fen, [3000, 1800, 1100][L - 1], 'Wo steht der weisse Springer? Lies das Feld.',
        Object.assign({ key: s, art: 'feld', frage: 'Auf welchem Feld stand der Springer?', anzahl: 1 }, BLIND,
          kernEins(s, { _l: 'Der Springer stand auf ' + s + '.', _f: [s], _q: { typ: 'feld', feld: s } })), 'bn', { koordinaten: false });
    }
    return null;
  };
  const RICHT = [
    [[0, 1], 'eins nach oben'], [[0, -1], 'eins nach unten'], [[-1, 0], 'eins nach links'], [[1, 0], 'eins nach rechts'],
    [[1, 1], 'schräg nach rechts oben'], [[-1, 1], 'schräg nach links oben'], [[1, -1], 'schräg nach rechts unten'], [[-1, -1], 'schräg nach links unten'],
    [[0, 2], 'zwei nach oben'], [[0, -2], 'zwei nach unten'], [[2, 0], 'zwei nach rechts'], [[-2, 0], 'zwei nach links'],
    [[1, 2], 'zwei nach oben, eins nach rechts'], [[-1, 2], 'zwei nach oben, eins nach links'], [[2, 1], 'zwei nach rechts, eins nach oben'],
    [[2, -1], 'zwei nach rechts, eins nach unten'], [[1, -2], 'zwei nach unten, eins nach rechts'], [[-1, -2], 'zwei nach unten, eins nach links'],
    [[-2, 1], 'zwei nach links, eins nach oben'], [[-2, -1], 'zwei nach links, eins nach unten'],
  ];
  M.nachbar = function (p, L, rng) {
    const pool = L === 1 ? RICHT.slice(0, 4) : L === 2 ? RICHT.slice(4, 12) : RICHT.slice(4, 8).concat(RICHT.slice(12));
    for (let v = 0; v < 200; v++) {
      const s = eins(rng, ALLE), [d, t] = eins(rng, pool), z = sq(fx(s) + d[0], rx(s) + d[1]);
      if (!z) continue;
      return Object.assign({ key: s + ':' + d.join(','), art: 'feld', frage: 'Von ' + s + ' ' + t + ': welches Feld?', anzahl: 1 }, BLIND,
        kernEins(z, { _l: s + ' ' + t + ' ist ' + z + '.', _f: [s, z], _q: { typ: 'nachbar', von: s, d, feld: z } }));
    }
    return null;
  };
  M.farbpaar = function (p, L, rng) {
    for (let v = 0; v < 500; v++) {
      const a = eins(rng, ALLE), b = eins(rng, ALLE);
      if (a === b) continue;
      const df = dF(a, b), dr = dR(a, b);
      if (L === 1 && df && dr) continue;
      if (L === 3 && df + dr < 6) continue;
      const gleich = farbe(a) === farbe(b), sum = df + dr;
      return { key: a + '-' + b, art: 'zwei', frage: 'Gleiche Farbe?', gross: a + ' · ' + b, links: { wert: 'nein', label: 'Verschieden' }, rechts: { wert: 'ja', label: 'Gleich' },
        _p: { typ: 'wert', wert: gleich ? 'ja' : 'nein' }, _l: gleich ? a + ' und ' + b + ' sind beide ' + farbe(a) : a + ' ist ' + farbe(a) + ', ' + b + ' ist ' + farbe(b),
        _e: 'Abstand ' + df + ' + ' + dr + ' = ' + sum + (sum % 2 ? ' – ungerade, also verschieden' : ' – gerade, also gleich'), _f: [a, b], _q: { typ: 'farbpaar', a, b } };
    }
    return null;
  };
  const LINIE_OPT = ['Linie', 'Reihe', 'Diagonale', 'Keine'];
  M.linie = function (p, L, rng) {
    const ziel = eins(rng, ['Linie', 'Reihe', 'Diagonale', 'Diagonale', 'Keine', 'Keine']);   // Linie/Reihe liest man ab – seltener
    for (let v = 0; v < 3000; v++) {
      const a = eins(rng, ALLE), b = eins(rng, ALLE);
      if (a === b || beziehung(a, b) !== ziel) continue;
      if (L === 1 && ziel === 'Diagonale' && dF(a, b) > 3) continue;
      if (L === 3 && ziel === 'Keine' && !(farbe(a) === farbe(b) && Math.abs(dF(a, b) - dR(a, b)) <= 2)) continue;
      const wie = ziel === 'Linie' ? 'gleicher Buchstabe' : ziel === 'Reihe' ? 'gleiche Zahl' : ziel === 'Diagonale' ? dF(a, b) + ' Linien und ' + dR(a, b) + ' Reihen' : dF(a, b) + ' Linien, ' + dR(a, b) + ' Reihen – ungleich';
      return { key: a + '-' + b, art: 'wahl', frage: 'Was verbindet ' + a + ' und ' + b + '?', optionen: LINIE_OPT.slice(), _p: { typ: 'index', wert: LINIE_OPT.indexOf(ziel) },
        _l: ziel === 'Keine' ? a + ' und ' + b + ': keine gemeinsame Linie (' + wie + ').' : a + ' und ' + b + ': ' + ziel + ' (' + wie + ').',
        _f: [a, b].concat(zwischen(a, b) || []), _q: { typ: 'linie', a, b } };
    }
    return null;
  };
  M.spiegel = function (p, L, rng) {
    const art = L === 1 ? 'reihe' : eins(rng, L === 2 ? ['reihe', 'linie'] : ['reihe', 'linie', 'beide']);
    const s = eins(rng, ALLE);
    const t = sq(art === 'reihe' ? fx(s) : 7 - fx(s), art === 'linie' ? rx(s) : 7 - rx(s));
    const wie = art === 'reihe' ? 'Weiss ↔ Schwarz (Reihe → 9 minus Reihe)' : art === 'linie' ? 'Damenflügel ↔ Königsflügel (a↔h, b↔g, c↔f, d↔e)' : 'beides: Weiss ↔ Schwarz und Flügel';
    return Object.assign({ key: s + art, art: 'feld', frage: 'Spiegle ' + s + ': ' + wie.split(' (')[0] + '.', anzahl: 1 }, BLIND,
      kernEins(t, { _l: s + ' gespiegelt ist ' + t + '.', _e: wie, _f: [s, t], _q: { typ: 'spiegel', von: s, art } }));
  };
  const DIAGR = [[[1, 1], 'rechts oben'], [[-1, 1], 'links oben'], [[1, -1], 'rechts unten'], [[-1, -1], 'links unten']];
  M.diagonale = function (p, L, rng) {
    for (let v = 0; v < 2000; v++) {
      const s = eins(rng, ALLE);
      if (p.modus === 'ende') {
        const [d, t] = eins(rng, DIAGR), st = strahl(s, d);
        if (st.length < 2 || (L === 1 && !istRand(s)) || (L === 3 && istRand(s))) continue;
        const z = st[st.length - 1];
        return Object.assign({ key: s + t, art: 'feld', frage: 'Von ' + s + ' schräg nach ' + t + ' bis zum Rand: welches Feld?', anzahl: 1 }, feldModus(L, p),
          kernEins(z, { _l: 'Die Diagonale endet auf ' + z + ' (' + s + '–' + z + ').', _f: [s].concat(st), _q: { typ: 'diagEnde', von: s, d } }));
      }
      let frage, felder, key;
      if (L === 1) {
        if (!istRand(s)) continue;
        const [d, t] = eins(rng, DIAGR), st = strahl(s, d);
        if (st.length < 2) continue;
        felder = [s].concat(st); key = s + t;
        frage = 'Wie viele Felder hat die Diagonale ab ' + s + ' nach ' + t + ' (' + s + ' mitgezählt)?';
      } else {
        const steigend = rng() < 0.5;
        felder = diagonaleDurch(s, steigend); key = s + (steigend ? '/' : '\\');
        if (felder.length < 2 || (L === 3 && istRand(s))) continue;
        frage = 'Wie viele Felder hat die Diagonale durch ' + s + ' von ' + (steigend ? 'links unten nach rechts oben' : 'links oben nach rechts unten') + '?';
      }
      return { key, art: 'zahl', frage, max: 8, _p: { typ: 'zahl', wert: felder.length }, _l: felder.length + ' Felder: ' + felder[0] + ' bis ' + felder[felder.length - 1] + '.',
        _f: felder, _q: { typ: 'diagLaenge', felder } };
    }
    return null;
  };
  M.zwischen = function (p, L, rng) {
    for (let v = 0; v < 3000; v++) {
      const a = eins(rng, ALLE), b = eins(rng, ALLE), zw = zwischen(a, b);
      if (!zw || !zw.length) continue;
      const diag = aufDiag(a, b);
      if ((L === 1 && diag) || (L === 2 && !diag) || zw.length > (L === 3 ? 6 : 4)) continue;
      const n = zw.length;
      return Object.assign({ key: a + '-' + b, art: 'feld', frage: n === 1 ? 'Welches Feld liegt zwischen ' + a + ' und ' + b + '?' : 'Welche ' + n + ' Felder liegen zwischen ' + a + ' und ' + b + '?', anzahl: n },
        feldModus(L, p), { _p: { typ: 'alle', wert: zw.slice().sort() }, _l: 'Dazwischen: ' + zw.join(', ') + '.', _f: [a].concat(zw, [b]), _q: { typ: 'zwischen', a, b } });
    }
    return null;
  };
  M.kreuz = function (p, L, rng) {
    for (let v = 0; v < 2000; v++) {
      const x = eins(rng, ALLE), steigend = rng() < 0.5, d1 = diagonaleDurch(x, steigend);
      if (d1.length < 3) continue;
      if (x === d1[0] || x === d1[d1.length - 1]) continue;   // sonst stünde die Lösung im Namen
      const n1 = 'die Diagonale ' + d1[0] + '–' + d1[d1.length - 1];
      let n2, def2;
      if (L === 1) { n2 = 'die Reihe ' + x[1]; def2 = { art: 'reihe', r: x[1] }; }
      else if (L === 2) { n2 = 'die ' + x[0] + '-Linie'; def2 = { art: 'linie', f: x[0] }; }
      else {
        const d2 = diagonaleDurch(x, !steigend);
        if (d2.length < 3 || x === d2[0] || x === d2[d2.length - 1]) continue;
        n2 = 'die Diagonale ' + d2[0] + '–' + d2[d2.length - 1]; def2 = { art: 'diag', von: d2[0], bis: d2[d2.length - 1] };
      }
      const tausch = rng() < 0.5;
      return Object.assign({ key: x + L + (steigend ? '/' : '\\'), art: 'feld', frage: 'Wo kreuzen sich ' + (tausch ? n2 + ' und ' + n1 : n1 + ' und ' + n2) + '?', anzahl: 1 }, feldModus(L, p),
        kernEins(x, { _l: 'Sie kreuzen sich auf ' + x + '.', _f: [x], _q: { typ: 'kreuz', a: { art: 'diag', von: d1[0], bis: d1[d1.length - 1] }, b: def2 } }));
    }
    return null;
  };
  M.sicht = function (p, L, rng) {
    const nh = p.hindernisse[L - 1];
    const will = rng() < 0.5, t = eins(rng, p.figuren);
    for (let v = 0; v < 5000; v++) {
      const a = eins(rng, ALLE), b = eins(rng, ALLE);
      if (a === b) continue;
      const linie = t === 'b' ? aufDiag(a, b) : t === 'r' ? aufGerade(a, b) : aufDiag(a, b) || aufGerade(a, b);
      if (p.nurLinie && !linie) continue;
      const zw = linie ? zwischen(a, b) : [];
      if (linie && !zw.length) continue;                          // direkt nebeneinander: nichts zu prüfen
      if (!linie && nh > 0 && rng() < 0.75) continue;             // „liegt nicht auf einer Linie“ nur selten – geprüft wird der Weg
      const hind = new Set();
      if (linie && !will && nh > 0) { if (!zw.length) continue; hind.add(eins(rng, zw)); }
      for (let k = 0; k < 200 && hind.size < nh; k++) {
        const s = eins(rng, ALLE);
        if (s === a || s === b || hind.has(s) || zw.includes(s)) continue;
        if (zw.length && !zw.some((z) => cheb(z, s) === 1) && rng() < 0.7) continue;
        hind.add(s);
      }
      if (hind.size < nh) continue;
      const frei = linie && !zw.some((s) => hind.has(s));
      if (frei !== will) continue;
      const H = Array.from(hind).sort(), blocker = zw.filter((s) => hind.has(s));
      const wer = t === 'q' ? 'die Dame' : 'der ' + NAME[t];
      const frage = p.nurLinie ? NAME[t] + ' auf ' + a + ', Ziel ' + b + ', Figuren auf ' + H.join(', ') + '. Freie Sicht?'
        : 'Erreicht ' + wer + ' von ' + a + ' das Feld ' + b + ' in einem Zug?' + (H.length ? ' Andere Figuren: ' + H.join(', ') + '.' : '');
      const ohne = t === 'b' ? 'einer Diagonale' : t === 'r' ? 'einer Linie oder Reihe' : 'einer Linie, Reihe oder Diagonale';
      return { key: t + a + b + H.join(''), art: 'zwei', frage, gross: BUCH[t] + a + ' → ' + b, links: NEIN, rechts: JA, _p: { typ: 'wert', wert: frei ? 'ja' : 'nein' },
        _l: frei ? 'Ja – ' + (zw.length ? zw.join(', ') + (zw.length > 1 ? ' sind' : ' ist') + ' frei.' : 'die Felder liegen direkt nebeneinander.')
          : !linie ? 'Nein – ' + a + ' und ' + b + ' liegen nicht auf ' + ohne + '.' : 'Nein – ' + blocker.join(', ') + ' steht im Weg.',
        _f: [a, b].concat(zw), _q: { typ: 'sicht', t, a, b, hind: H } };
    }
    return null;
  };
  const LAEUFER_OPT = ['1 Zug', '2 Züge', 'nie'];
  const anz = (n, eins1, mehr) => n + ' ' + (n === 1 ? eins1 : mehr);
  M.distanz = function (p, L, rng) {
    if (p.figur === 'k') {
      for (let v = 0; v < 3000; v++) {
        const a = eins(rng, ALLE), b = eins(rng, ALLE), d = cheb(a, b), lo = Math.min(dF(a, b), dR(a, b));
        if (!d || (L === 1 && d > 3) || (L === 2 && (d < 3 || d > 5)) || (L === 3 && (d < 4 || lo < 2))) continue;
        return { key: a + '-' + b, art: 'zahl', frage: 'König von ' + a + ' nach ' + b + ': wie viele Züge?', max: 7, _p: { typ: 'zahl', wert: d },
          _l: anz(d, 'Zug', 'Züge') + ' – ' + anz(dF(a, b), 'Linie', 'Linien') + ', ' + anz(dR(a, b), 'Reihe', 'Reihen') + ': die grössere Zahl zählt.', _f: [a, b], _q: { typ: 'distanz', figur: 'k', a, b } };
      }
      return null;
    }
    if (p.figur === 'b') {
      const ziel = eins(rng, LAEUFER_OPT);
      for (let v = 0; v < 3000; v++) {
        const a = eins(rng, ALLE), b = eins(rng, ALLE);
        if (a === b) continue;
        const k = farbe(a) !== farbe(b) ? 'nie' : aufDiag(a, b) ? '1 Zug' : '2 Züge';
        if (k !== ziel || (L === 1 && k === 'nie' && cheb(a, b) < 3) || (L === 3 && cheb(a, b) > 3)) continue;
        const ueber = ALLE.find((x) => aufDiag(a, x) && aufDiag(x, b));
        const l = k === 'nie' ? a + ' ist ' + farbe(a) + ', ' + b + ' ist ' + farbe(b) + ' – ein Läufer wechselt nie die Farbe.'
          : k === '1 Zug' ? a + '–' + b + ' ist eine Diagonale.' : 'Gleiche Farbe, keine gemeinsame Diagonale – über ' + ueber + ' in 2 Zügen.';
        return { key: a + '-' + b, art: 'wahl', frage: 'Läufer ' + a + ' nach ' + b + ': wie viele Züge?', optionen: LAEUFER_OPT.slice(), _p: { typ: 'index', wert: LAEUFER_OPT.indexOf(k) },
          _l: l, _f: k === '2 Züge' ? [a, ueber, b] : [a, b], _q: { typ: 'distanz', figur: 'b', a, b } };
      }
      return null;
    }
    const ziel = L === 1 ? eins(rng, [1, 2]) : L === 2 ? eins(rng, [2, 3]) : eins(rng, [3, 4, 4, 5]);
    for (let v = 0; v < 3000; v++) {
      const a = L === 3 && rng() < 0.25 ? eins(rng, ['a1', 'h1', 'a8', 'h8']) : eins(rng, ALLE);
      const W = springerWege(a), kand = ALLE.filter((b) => W.dist[b] === ziel);
      if (!kand.length) continue;
      const b = eins(rng, kand), weg = springerPfad(a, b);
      return { key: a + '-' + b, art: 'zahl', frage: 'Springer von ' + a + ' nach ' + b + ': wie viele Züge?', max: 6, _p: { typ: 'zahl', wert: ziel },
        _l: ziel + (ziel === 1 ? ' Zug' : ' Züge') + ', zum Beispiel ' + weg.join('–') + '.', _f: weg, _q: { typ: 'distanz', figur: 'n', a, b } };
    }
    return null;
  };
  M.quadrat = function (p, L, rng) {
    const will = rng() < 0.5;
    for (let v = 0; v < 5000; v++) {
      const pf = zuf(rng, 8), pr = L === 3 && rng() < 0.4 ? 2 : vonBis(rng, 3, 6);
      const P = FILES[pf] + pr, promo = FILES[pf] + '8', schritte = pr === 2 ? 5 : 8 - pr;
      const bk = eins(rng, ALLE);
      if (cheb(bk, P) <= 1) continue;   // daneben schlägt er einfach – die Regel gilt erst mit Abstand
      const zug = rng() < (L === 1 ? 0.7 : 0.5) ? 'b' : 'w';
      const grenze = schritte + (zug === 'b' ? 1 : 0), d = cheb(bk, promo), ja = d <= grenze;
      if (d <= 1) continue;
      const abstand = ja ? grenze - d : d - grenze - 1;
      if (ja !== will || (L === 1 && abstand < 2) || (L === 2 && (abstand < 1 || abstand > 2)) || (L === 3 && abstand > 1)) continue;
      const wks = ALLE.filter((s) => (pf <= 3 ? fx(s) >= 5 : fx(s) <= 2) && rx(s) <= 1 && cheb(s, promo) >= schritte + 2 && cheb(s, bk) >= 2 && s !== P);
      if (!wks.length) continue;
      const wk = eins(rng, wks);
      const fen = fenAus([{ sq: wk, c: 'w', t: 'k' }, { sq: P, c: 'w', t: 'p' }, { sq: bk, c: 'b', t: 'k' }], zug);
      if (root.Chess && !laden(fen)) continue;
      if (!root.Chess && zug === 'w' && Math.abs(fx(bk) - pf) === 1 && rx(bk) === pr) continue;
      const l = (ja ? 'Ja' : 'Nein') + ' – der König braucht ' + d + ' Züge bis ' + promo + ', der Bauer ' + schritte + (pr === 2 ? ' (mit Doppelschritt)' : '') +
        (zug === 'b' ? ', und Schwarz ist am Zug (einer mehr erlaubt).' : ', und Weiss ist am Zug.');
      return { key: P + bk + zug, art: 'zwei', frage: 'Holt der schwarze König den Bauern ein?', gross: 'Bauer ' + P + ' · König ' + bk,
        text: 'Weisser Bauer ' + P + ', schwarzer König ' + bk + ', weisser König ' + wk + ' (zu weit weg). ' + FARBWORT[zug] + ' am Zug.',
        links: { wert: 'nein', label: 'Läuft durch' }, rechts: { wert: 'ja', label: 'Holt ein' }, _p: { typ: 'wert', wert: ja ? 'ja' : 'nein' },
        _l: l, _f: [P, promo, bk], _q: { typ: 'quadrat', bauer: P, koenig: bk, wk, zug, fen } };
    }
    return null;
  };
  M.springer = function (p, L, rng) {
    for (let v = 0; v < 3000; v++) {
      if (p.modus === 'sprung') {
        const s = eins(rng, L === 1 ? INNEN : L === 2 ? ALLE.filter((x) => !['a1', 'h1', 'a8', 'h8'].includes(x)) : ALLE);
        const h = wirkung('n', s).sort();
        return Object.assign({ key: s, art: 'feld', frage: 'Springer auf ' + s + ': tippe alle ' + h.length + ' Sprungfelder.', anzahl: h.length }, feldModus(L, p),
          { _p: { typ: 'alle', wert: h }, _l: 'Von ' + s + ': ' + h.join(', ') + '.', _f: [s].concat(h), _q: { typ: 'sprung', von: s } });
      }
      if (p.modus === 'weg') {
        const a = eins(rng, ALLE), W = springerWege(a), n = L === 3 ? 3 : 2;
        const kand = ALLE.filter((b) => W.dist[b] === n);
        if (!kand.length) continue;
        const b = eins(rng, kand);
        const ok = wirkung('n', a).filter((x) => springerWege(x).dist[b] === n - 1).sort();
        const frage = n === 2 ? 'Springer ' + a + ' nach ' + b + ' in zwei Zügen: über welches Feld?' : 'Springer ' + a + ' nach ' + b + ' in drei Zügen: wohin geht der erste Sprung?';
        return Object.assign({ key: a + '-' + b, art: 'feld', frage, anzahl: 1 }, feldModus(L, p),
          { _p: { typ: 'eins', wert: ok }, _l: 'Möglich: ' + ok.join(', ') + ' – zum Beispiel ' + springerPfad(a, b).join('–') + '.', _f: [a].concat(ok, [b]), _q: { typ: 'weg', a, b, n } });
      }
      const k = eins(rng, ALLE), z = eins(rng, ALLE), zt = L === 1 ? 'q' : eins(rng, ['q', 'r']);
      if (k === z || cheb(k, z) < 2) continue;
      const ok = wirkung('n', k).filter((x) => wirkung('n', z).includes(x)).sort();
      if (!ok.length || (L === 1 && ok.length > 1 && rng() < 0.5)) continue;
      return Object.assign({ key: k + zt + z, art: 'feld', frage: 'Schwarzer König ' + k + ', ' + (zt === 'q' ? 'Dame ' : 'Turm ') + z + ': von welchem Feld greift ein Springer beide an?', anzahl: 1 },
        feldModus(L, p), { _p: { typ: 'eins', wert: ok }, _l: 'Gabelfeld' + (ok.length > 1 ? 'er: ' : ': ') + ok.join(', ') + '.', _f: [k, z].concat(ok), _q: { typ: 'gabelfeld', k, z } });
    }
    return null;
  };
  const DECK_PAARE = [[['r', 'b']], [['r', 'n'], ['b', 'n'], ['q', 'n']], [['q', 'n'], ['n', 'n'], ['q', 'b'], ['r', 'r'], ['k', 'n']]];
  M.deckung = function (p, L, rng) {
    for (let v = 0; v < 3000; v++) {
      const [t1, t2] = eins(rng, DECK_PAARE[L - 1]), a = eins(rng, ALLE), b = eins(rng, ALLE);
      if (a === b) continue;
      const bes = new Set([a, b]), B2 = wirkung(t2, b, bes);
      const gem = wirkung(t1, a, bes).filter((s) => B2.includes(s) && !bes.has(s)).sort();
      if (gem.length < 1 || gem.length > (L === 3 ? 5 : 4)) continue;
      const n = gem.length;
      return Object.assign({ key: t1 + a + t2 + b, art: 'feld', frage: NAME[t1] + ' ' + a + ' und ' + NAME[t2] + ' ' + b + ' (sonst leeres Brett): ' + (n === 1 ? 'welches Feld greifen beide an?' : 'welche ' + n + ' Felder greifen beide an?'), anzahl: n },
        feldModus(L, p), { _p: { typ: 'alle', wert: gem }, _l: 'Beide greifen an: ' + gem.join(', ') + '.', _f: [a, b].concat(gem), _q: { typ: 'deckung', t1, a, t2, b } });
    }
    return null;
  };
  /* Etappe 4: Stellung kurz zeigen, verstecken, Frage */
  M.bild = function (p, L, rng) {
    for (let v = 0; v < 60; v++) {
      let ctx;
      if (p.quelle === 'echt') {
        const [lo, hi] = p.n[L - 1], c = echteStellung(rng, lo, hi, { zug: 'w', ruhig: true });
        if (!c) continue;
        ctx = { c };
      } else if (p.quelle === 'zufall') {
        const [lo, hi] = p.n[L - 1], k = vonBis(rng, lo, hi), w = Math.ceil(k / 2) + (rng() < 0.3 ? -1 : 0);
        const c = zufallsStellung(rng, { w: Math.max(0, w), b: k - Math.max(0, w), zug: 'w', ruhig: true });
        if (!c) continue;
        ctx = { c };
      } else {
        const [lo, hi] = p.plies[L - 1];
        const P = spielErzeugen(rng, vonBis(rng, lo, hi), { anteil: p.quelle === 'eroeffnung' ? 0.7 : 0.5 });
        if (p.quelle === 'bauern') {
          const liste = steine(P.c).filter((x) => x.t === 'p' || x.t === 'k');
          const c = laden(fenAus(liste, 'w')) || laden(fenAus(liste, 'b'));
          if (!c) continue;
          ctx = { c, bauern: true };
        } else ctx = { c: P.c, P };
      }
      const inner = frageAus(ctx, p.fragen, L, rng, p);
      if (!inner) continue;
      return inStellung(ctx.c.fen(), p.zeige[L - 1], 'Präg dir die Stellung ein.', inner, hash(ctx.c.fen()), { koordinaten: L === 1, sprich: stellungSprich(ctx.c) });
    }
    return null;
  };
  /* Etappen 5, 7, 8: Züge zeigen, dann Frage (modus: folge | matt | simultan) */
  M.partie = function (p, L, rng) {
    const zugMs = p.zugMs[L - 1];
    for (let v = 0; v < 60; v++) {
      if (p.modus === 'matt') {
        const [gid, ply, art] = eins(rng, MATTSTELLEN.filter((x) => x[3] <= L)), g = PARTIE[gid], P = partieAus(g, ply);
        const inner = art === 1 ? F.matt({ c: P.c }, L, rng) : F.matt2({ c: P.c, schluessel: [g.zuege[ply]] }, L, rng);
        if (!inner) continue;
        /* ohne Partiename: „Schäfermatt“ oder „ersticktes Matt“ würde die Lösung verraten */
        return inFolge(zugListe(P, zugMs), 'Verfolge die Partie bis kurz vor dem Ende.', inner, 'mb:' + gid + ply, posVon(P));
      }
      if (p.modus === 'simultan') {
        const n = vonBis(rng, p.plies[L - 1][0], p.plies[L - 1][1]);
        const la = LINIE[eins(rng, LIN_IDS)], lbs = LINIEN.filter((l) => l.zuege[0] !== la.zuege[0]), lb = eins(rng, lbs);
        const A = spielErzeugen(rng, n, { linien: [la.id], nurLinie: true }), B = spielErzeugen(rng, n, { linien: [lb.id], nurLinie: true });
        const zA = zugListe(A, zugMs, 'A'), zB = zugListe(B, zugMs, 'B'), zeige = [];
        for (let i = 0; i < n; i++) zeige.push(zA[i], zB[i]);
        const welches = rng() < 0.5 ? 'A' : 'B', P = welches === 'A' ? A : B;
        const inner = frageAus({ c: P.c, ids: P.ids, P }, p.fragen, L, rng, p);
        if (!inner) continue;
        inner.frage = 'Brett ' + welches + ': ' + inner.frage;
        const pos = posVon(P); pos.brett = welches;
        return inFolge(zeige, 'Zwei Bretter: A = ' + la.name + ', B = ' + lb.name + '.', inner, 'sim:' + la.id + ':' + lb.id + ':' + n + welches, pos);
      }
      const plies = vonBis(rng, p.plies[L - 1][0], p.plies[L - 1][1]);
      let P, intro;
      if (p.meister) {
        const g = PARTIE[eins(rng, Array.isArray(p.meister[0]) ? p.meister[L - 1] : p.meister)];
        P = partieAus(g, Math.min(plies, g.gespielt));
        intro = g.name + ': verfolge die Partie.';
      } else if (p.start === 'ansage') {
        const [lo, hi] = p.figuren[L - 1];
        const c0 = echteStellung(rng, lo, hi, { zug: 'w', ruhig: true });
        if (!c0) continue;
        P = partieNeu(c0.fen());
        while (P.zuege.length < plies && !P.c.isGameOver()) ziehe(P, heuristischerZug(P.c, rng, 20));
        if (!P.zuege.length) continue;
        P.ansage = ansage(c0, [800, 650, 500][L - 1]);
        intro = 'Die Stellung wird angesagt, dann folgen die Züge.';
      } else {
        P = spielErzeugen(rng, plies, { linien: p.linien || LIN_IDS, nurLinie: !!p.nurLinie, anteil: p.anteil });
        intro = P.linie && P.buchPlies >= 4 ? P.linie.name + (P.buchPlies < P.zuege.length ? ' und weiter' : '') + ': verfolge die Züge.' : 'Ab der Grundstellung: verfolge die Züge.';
      }
      if (p.schlag && P.geschlagen.length < p.schlag[L - 1]) continue;
      if (p.bauernschlag && !P.zuege.some((m) => m.piece === 'p' && m.captured)) continue;
      if (p.rochade && !P.zuege.some((m) => m.piece === 'k' || (m.piece === 'r' && 'ah'.includes(m.from[0])))) continue;
      const inner = frageAus({ c: P.c, ids: P.ids, P }, p.fragen, L, rng, p);
      if (!inner) continue;
      const zeige = (P.ansage || []).concat(zugListe(P, zugMs));
      return inFolge(zeige, intro, inner, 'pt:' + hash(P.startFen + P.zuege.map((m) => m.san).join(' ')), posVon(P));
    }
    return null;
  };
  /* Etappe 6: Taktik aus einer gezeigten (Stufe 1–2) oder nur angesagten Stellung (Stufe 3) */
  function istGabel(c, m) {
    c.move(m);
    try {
      const att = c.attackers(m.to, 'b');
      if (att.some((s) => c.get(s).type !== 'k')) return false;
      if (att.length && !c.isAttacked(m.to, 'w')) return false;
      return wirkung('n', m.to).map((s) => c.get(s)).filter((x) => x && x.color === 'b' && 'kqr'.includes(x.type)).length >= 2;
    } finally { c.undo(); }
  }
  const TAKTIK = {
    schach(L, rng) {
      const will = rng() < 0.5;
      for (let v = 0; v < 60; v++) {
        const c = echteStellung(rng, 5 + L, 7 + L, { zug: 'w', ruhig: true });
        if (!c) continue;
        const ms = c.moves({ verbose: true }).filter((m) => /[+#]/.test(m.san) === will && !m.promotion);
        if (!ms.length) continue;
        c.move(eins(rng, ms));                        // Weiss hat eben gezogen – steht Schwarz jetzt im Schach?
        const kb = koenig(c, 'b'), att = c.attackers(kb, 'w');
        return { c, inner: { key: 's', art: 'zwei', frage: 'Steht der schwarze König im Schach?', gross: 'K' + kb, links: NEIN, rechts: JA,
          _p: { typ: 'wert', wert: will ? 'ja' : 'nein' }, _l: will ? 'Ja – ' + att.map((s) => kurz(c, s)).join(' und ') + ' gibt Schach.' : 'Nein – keine weisse Figur greift ' + kb + ' an.',
          _f: [kb].concat(att), _q: { typ: 'schach' } } };
      }
      return null;
    },
    checks(L, rng) {
      const [lo, hi] = [[1, 2], [1, 4], [2, 6]][L - 1];
      const c = echteStellung(rng, 5 + L, 7 + L, { zug: 'w', ruhig: true, pruef: (c) => {
        const ms = c.moves({ verbose: true }), n = ms.filter((m) => /[+#]/.test(m.san)).length;
        return !ms.some((m) => m.promotion) && n >= lo && n <= hi;
      } });
      if (!c) return null;
      const sch = c.moves({ verbose: true }).filter((m) => /[+#]/.test(m.san));
      return { c, inner: { key: 'c', art: 'zahl', frage: 'Wie viele verschiedene Schachgebote hat Weiss?', max: 9, _p: { typ: 'zahl', wert: sch.length },
        _l: sch.length + ': ' + sch.map((m) => sanDe(m.san)).join(', ') + '.', _f: Array.from(new Set(sch.map((m) => m.to))), _q: { typ: 'checks' } } };
    },
    haengt(L, rng) {
      const c = echteStellung(rng, 6 + L, 8 + L, { zug: 'w', ruhig: true, pruef: (c) => !!F.haengt({ c, opfer: 'b' }, L, () => 0.5, {}) });
      if (!c) return null;
      return { c, inner: F.haengt({ c, opfer: 'b' }, L, rng, {}) };
    },
    gabel(L, rng) {
      for (let v = 0; v < 1500; v++) {
        const G = eins(rng, L === 1 ? INNEN : ALLE), hops = wirkung('n', G);
        if (hops.length < 3) continue;
        const [kS, zS] = mischen(rng, hops), zT = L === 1 ? 'q' : eins(rng, ['q', 'r', 'r']);
        const nS = eins(rng, hops.filter((s) => s !== kS && s !== zS));
        const nW = wirkung('n', nS);
        if (nW.includes(kS) || nW.includes(zS)) continue;
        const belegt = new Set([G, kS, zS, nS]);
        const wkK = ALLE.filter((s) => !belegt.has(s) && cheb(s, kS) >= 2);
        if (!wkK.length) continue;
        const wk = eins(rng, wkK);
        belegt.add(wk);
        const liste = [{ sq: wk, c: 'w', t: 'k' }, { sq: nS, c: 'w', t: 'n' }, { sq: kS, c: 'b', t: 'k' }, { sq: zS, c: 'b', t: zT }];
        const extra = [0, vonBis(rng, 1, 2), vonBis(rng, 2, 4)][L - 1];
        for (let i = 0; i < extra; i++) {
          const t = eins(rng, ['p', 'p', 'b', 'r', 'n']);
          const s = eins(rng, ALLE.filter((x) => !belegt.has(x) && (t !== 'p' || (x[1] !== '1' && x[1] !== '8'))));
          belegt.add(s); liste.push({ sq: s, c: i % 2 ? 'b' : 'w', t });
        }
        const c = laden(fenAus(liste, 'w'), true);
        if (!c) continue;
        const gabeln = c.moves({ verbose: true }).filter((m) => m.piece === 'n' && istGabel(c, m));
        if (gabeln.length !== 1 || gabeln[0].to !== G) continue;
        const ziele = wirkung('n', G).filter((s) => { const x = c.get(s); return x && x.color === 'b' && 'kqr'.includes(x.type); });
        return { c, inner: Object.assign({ key: 'g', art: 'feld', frage: 'Mit welchem Springerzug greift Weiss zwei Figuren zugleich an? Tippe das Zielfeld.', anzahl: 1 }, feldModus(L, {}),
          kernEins(G, { _l: sanDe(gabeln[0].san) + ' greift ' + ziele.map((s) => kurz(c, s)).join(' und ') + ' an.', _f: [nS, G].concat(ziele), san: gabeln[0].san, san_de: sanDe(gabeln[0].san), _q: { typ: 'gabel' } })) };
      }
      return null;
    },
    matt1(L, rng, pool) {
      const arr = pool === 'k' ? M1K : M1G;
      for (let v = 0; v < 40; v++) {
        const i = zuf(rng, arr.length), sp = rng() < 0.5, ts = rng() < 0.35;
        const c = laden(fenTransform(arr[i], sp, ts));
        if (!c) continue;
        const inner = F.matt({ c }, L, rng);
        if (inner) { inner.key = pool + i + (sp ? 's' : '') + (ts ? 't' : ''); return { c, inner }; }
      }
      return null;
    },
    matt2(L, rng) {
      const C = CH();
      for (let v = 0; v < 40; v++) {
        const i = zuf(rng, M2.length), [stellung, keysTxt] = M2[i].split('|'), sp = rng() < 0.5, ts = rng() < 0.35;
        const c = laden(fenTransform(stellung, sp, ts));
        if (!c) continue;
        const orig = new C(stellung + ' w - - 0 1'), ms = c.moves({ verbose: true }), keys = [];
        keysTxt.split(',').forEach((san) => {
          const m = orig.move(san); orig.undo();
          const von = feldTransform(m.from, sp, ts), nach = feldTransform(m.to, sp, ts);
          const t = ms.find((x) => x.from === von && x.to === nach && (x.promotion || '') === (m.promotion || ''));
          if (t) keys.push(t.san);
        });
        const inner = keys.length ? F.matt2({ c, schluessel: keys }, L, rng) : null;
        if (inner) { inner.key = 'm2' + i + (sp ? 's' : '') + (ts ? 't' : ''); return { c, inner }; }
      }
      return null;
    },
  };
  M.taktik = function (p, L, rng) {
    const r = TAKTIK[p.typ](L, rng, p.pool);
    if (!r) return null;
    let inner = r.inner;
    /* Stufe 2: Fragetyp offen – wer nicht weiss, was gefragt wird, muss die ganze Stellung behalten statt vorzulösen */
    const QUER = ['angriff', 'wo', 'schachAnzahl', 'haengtGegner'];
    const quer = p.quer === 'haupt' ? null : QUER.includes(p.quer) ? [p.quer] : L === 2 && rng() < 0.4 ? QUER : null;
    if (quer) { const alt = frageAus({ c: r.c }, quer, L, rng, {}); if (alt) inner = alt; }
    const zug = FARBWORT[r.c.turn()] + ' am Zug';
    if (L <= 2) return inStellung(r.c.fen(), p.zeige[L - 1], 'Präg dir die Stellung ein – ' + zug + '.', inner, hash(r.c.fen()), { koordinaten: L === 1, sprich: stellungSprich(r.c) });
    return inFolge(ansage(r.c, 700), 'Die Stellung wird nur angesagt – kein Brett.', inner, hash(r.c.fen()), { start: r.c.fen(), zuege: [], ende: r.c.fen() });
  };

  /* ============================================================
     LEHRPLAN — 8 Etappen × 8 Schritte. Ziel {quote, ms (Median der Antwortzeit), n (Fenster)}.
     ============================================================ */
  const ETAPPEN = [
    { nr: 1, name: 'Das Brett', satz: 'Jedes Feld hat einen Namen und eine Farbe, und du weisst beides sofort, ohne zu suchen.' },
    { nr: 2, name: 'Linien im Kopf', satz: 'Diagonalen, Abstände und Kreuzungen rechnest du aus, statt sie zu suchen.' },
    { nr: 3, name: 'Figurenwege', satz: 'Du weisst, wohin jede Figur kommt: in einem Zug, in zwei oder nie.' },
    { nr: 4, name: 'Stellungen merken', satz: 'Du siehst eine Stellung kurz und beantwortest danach Fragen dazu.' },
    { nr: 5, name: 'Züge mitverfolgen', satz: 'Du liest Züge und führst die Stellung im Kopf nach.' },
    { nr: 6, name: 'Blind rechnen', satz: 'Du findest Schach, Gabel und Matt in einer Stellung, die nur angesagt wird.' },
    { nr: 7, name: 'Eröffnungen blind', satz: 'Du hältst bekannte Eröffnungen bis Zug zehn bis zwölf im Kopf.' },
    { nr: 8, name: 'Ganze Partien', satz: 'Du verfolgst ganze Partien blind und bist bereit für die Partie gegen die KI.' },
  ];
  const Z5 = [2600, 2200, 1800], Z7 = [2400, 2000, 1600], Z8 = [2200, 1800, 1500];
  const POS = ['wo', 'wo', 'was', 'angriff', 'anzahl', 'geschlagen'];
  /* [id, name, motor, p, [quote, ms, n], dauerMin, satz, erklaerung] */
  const PLAN = [
    ['a1', 'Farben', 'farbe', {}, [0.95, 2500, 24], 4, 'Wische die Farbe des Feldes: rechts weiss, links schwarz.',
      'Zähle Linie und Reihe zusammen, mit a = 1 bis h = 8. Gerade Summe heisst schwarz, ungerade heisst weiss: a1 = 1 + 1 = 2 ist schwarz, h1 = 8 + 1 = 9 ist weiss. Merk dir die Anker d4 und e5 schwarz, e4 und d5 weiss – und „weiss rechts unten“.'],
    ['b1', 'Feld finden', 'finden', {}, [0.9, 3000, 20], 4, 'Ein Feldname erscheint, und du tippst das Feld auf dem leeren Brett.',
      'Die Linien a bis h laufen von links nach rechts, die Reihen 1 bis 8 von unten nach oben (Weiss sitzt unten). Wähle zuerst das Viertel: a bis d oder e bis h, unten 1 bis 4 oder oben 5 bis 8. Die Mitte d4, e4, d5, e5 ist dein Kompass.'],
    ['c1', 'Feld benennen', 'benennen', {}, [0.9, 3000, 20], 4, 'Ein Springer blitzt kurz auf, und du nennst sein Feld blind.',
      'Lies immer zuerst den Buchstaben, dann die Zahl. Zähle vom nächsten Rand oder von der Mitte aus: die e-Linie ist die erste rechts der Mitte, Reihe 5 die erste über der Mitte. Sag das Feld innerlich, bevor du tippst.'],
    ['d1', 'Nachbarfelder', 'nachbar', {}, [0.9, 3500, 20], 4, 'Ein Schritt in eine Richtung: welches Feld ist das?',
      'Oben heisst Zahl plus eins, unten Zahl minus eins, rechts Buchstabe plus eins, links Buchstabe minus eins – immer aus Sicht von Weiss. Schräg ändert beides zugleich. Rechne es als kleine Rechnung: e4 schräg rechts oben ergibt f5.'],
    ['e1', 'Gleiche Farbe?', 'farbpaar', {}, [0.95, 3000, 24], 4, 'Zwei Felder: haben sie dieselbe Farbe?',
      'Du musst keine Farbe kennen. Zähle, wie weit die Felder auseinander liegen: Linien plus Reihen. Ist die Summe gerade, ist die Farbe gleich, sonst verschieden – c1 und f4 liegen 3 + 3 = 6 auseinander, also gleich.'],
    ['f1', 'Gemeinsame Linie', 'linie', {}, [0.9, 3500, 20], 4, 'Linie, Reihe, Diagonale oder nichts: was verbindet zwei Felder?',
      'Gleicher Buchstabe heisst Linie, gleiche Zahl heisst Reihe. Liegen sie gleich weit seitlich wie nach oben auseinander, ist es eine Diagonale. Sonst verbindet sie keine gerade Linie – dann helfen nur Springer und Umwege.'],
    ['g1', 'Spiegeln', 'spiegel', {}, [0.9, 3500, 20], 4, 'Spiegle ein Feld zwischen Weiss und Schwarz oder zwischen den Flügeln.',
      'Weiss ↔ Schwarz: die Zahl wird zu 9 minus Zahl, der Buchstabe bleibt (f2 ↔ f7, g1 ↔ g8). Damenflügel ↔ Königsflügel: a↔h, b↔g, c↔f, d↔e, die Zahl bleibt. So kennst du jede schwarze Stellung, wenn du die weisse kennst.'],
    ['h1', 'Brettkarte', 'mix', {}, [0.9, 3000, 24], 5, 'Alles aus Etappe 1 gemischt, auf Zeit und ohne Koordinaten.',
      'Jetzt zählt das Tempo: rechnen statt suchen. Wenn du hängst, sag die Regel innerlich auf, zum Beispiel „Summe gerade heisst schwarz“. Jeder Fehler zeigt dir, welche Regel noch nicht sitzt.'],

    ['a2', 'Diagonal-Ende', 'diagonale', { modus: 'ende' }, [0.9, 4000, 20], 5, 'Von einem Feld schräg bis zum Rand: wo endet die Diagonale?',
      'Zähle, wie weit es bis zum Rand ist – einmal für den Buchstaben, einmal für die Zahl. Die kleinere Zahl gewinnt: von c1 nach rechts oben sind es 5 Linien bis h und 7 Reihen bis 8, also 5 Schritte bis h6. Nenne die Diagonale danach mit ihren Enden: „c1–h6“.'],
    ['b2', 'Diagonal-Länge', 'diagonale', { modus: 'laenge' }, [0.9, 4500, 20], 5, 'Wie viele Felder hat eine Diagonale?',
      'Bestimme beide Enden und zähle die Buchstaben von Ende zu Ende, plus eins. Von links unten nach rechts oben gilt: 8 minus den Abstand zwischen Buchstabenzahl und Zahl (c1: 8 − 2 = 6). Von links oben nach rechts unten: 8 minus den Abstand der Summe zu 9.'],
    ['c2', 'Zwischenfelder', 'zwischen', {}, [0.9, 4000, 20], 5, 'Welche Felder liegen zwischen zwei Feldern auf einer Linie?',
      'Gehe vom ersten Feld Schritt für Schritt Richtung Ziel, ohne Start und Ziel. Auf einer Diagonale ändern sich Buchstabe und Zahl bei jedem Schritt um eins: c1 nach f4 ergibt d2 und e3. Genau diese Felder müssen frei sein, damit eine Figur durchkommt.'],
    ['d2', 'Kreuzpunkt', 'kreuz', {}, [0.9, 6000, 20], 5, 'Wo kreuzen sich eine Diagonale und eine Reihe, Linie oder zweite Diagonale?',
      'Bei Diagonale und Reihe: geh die Diagonale entlang, bis die Zahl stimmt. Bei Diagonale und Linie: geh, bis der Buchstabe stimmt. Zwei Diagonalen kreuzen sich nur, wenn sie dieselbe Farbe haben – sonst nie.'],
    ['e2', 'Freie Sicht?', 'sicht', { figuren: ['b', 'r'], hindernisse: [1, 2, 3], nurLinie: true }, [0.92, 5000, 24], 5, 'Sieht ein Läufer oder Turm sein Ziel, wenn andere Figuren herumstehen?',
      'Sag die Zwischenfelder auf und vergleiche sie mit den Hindernissen. Steht eines genau dazwischen, ist die Sicht zu; alles daneben stört nicht. Das ist der Kern jeder Fesselung und jedes Abzugs.'],
    ['f2', 'Königsabstand', 'distanz', { figur: 'k' }, [0.9, 3500, 20], 4, 'Wie viele Züge braucht der König von einem Feld zum anderen?',
      'Der König geht schräg und gerade zugleich. Der Abstand ist die grössere der beiden Differenzen: b2 nach g5 sind 5 Linien und 3 Reihen, also 5 Züge. Die kleinere Differenz läuft gratis mit.'],
    ['g2', 'Quadratregel', 'quadrat', {}, [0.92, 6000, 24], 5, 'Holt der König den Freibauern noch ein?',
      'Zähle die Züge des Bauern bis zur Umwandlung; von Reihe 2 aus zählt der Doppelschritt, also 5 Züge. Der König holt ihn, wenn er höchstens so viele Züge zum Umwandlungsfeld braucht – ist er selbst am Zug, darf es einer mehr sein. Das ist die Quadratregel: Kann der König ins Quadrat des Bauern treten, ist der Bauer gefangen.'],
    ['h2', 'Linien-Meister', 'mix', {}, [0.9, 5000, 24], 6, 'Etappe 2 gemischt, dazu Karten aus Etappe 1, auf Zeit.',
      'Jede Karte ist eine Rechnung, kein Bild: Enden benennen, Differenzen zählen, Regel anwenden. Langsam richtig schlägt schnell falsch; das Tempo kommt mit der Wiederholung.'],

    ['a3', 'Läufer-Wege', 'distanz', { figur: 'b' }, [0.9, 4000, 20], 5, 'Erreicht der Läufer das Feld in 1 Zug, in 2 Zügen oder nie?',
      'Zuerst die Farbe: ist das Ziel andersfarbig, kommt der Läufer nie hin. Gleiche Farbe und gleiche Diagonale heisst 1 Zug. Gleiche Farbe ohne gemeinsame Diagonale heisst genau 2 Züge, über einen Kreuzpunkt.'],
    ['b3', 'Turm und Dame', 'sicht', { figuren: ['r', 'q'], hindernisse: [0, 1, 2] }, [0.92, 4500, 24], 5, 'Erreicht ein Turm oder eine Dame das Feld in einem Zug?',
      'Der Turm braucht gleiche Linie oder gleiche Reihe, die Dame darf zusätzlich jede Diagonale nehmen – die Dame ist Turm plus Läufer. Danach den Weg prüfen: steht etwas dazwischen, ist er zu. Das Zielfeld selbst darf besetzt sein, dann wird geschlagen.'],
    ['c3', 'Springersprünge', 'springer', { modus: 'sprung' }, [0.9, 4000, 20], 5, 'Tippe alle Felder, die der Springer in einem Zug erreicht.',
      'Zwei in eine Richtung, eins zur Seite – das ergibt bis zu acht Felder im Ring um den Springer. Der Springer wechselt bei jedem Sprung die Farbe: von einem weissen Feld landet er immer auf einem schwarzen. Am Rand fallen Felder weg, in der Ecke bleiben zwei.'],
    ['d3', 'Springerabstand', 'distanz', { figur: 'n' }, [0.9, 6000, 20], 5, 'Wie viele Züge braucht der Springer von einem Feld zum anderen?',
      'Gleiche Farbe heisst gerade Zahl von Zügen, verschiedene Farbe ungerade. Ein Feld gerade daneben kostet 3 Züge, schräg daneben 2 – ausser aus der Ecke: a1 nach b2 kostet 4. Von der Mitte aus ist jedes Feld in höchstens 4 Zügen erreichbar.'],
    ['e3', 'Springerweg', 'springer', { modus: 'weg' }, [0.9, 6000, 20], 5, 'Der Springer soll in zwei oder drei Zügen ans Ziel: welches Feld kommt zuerst?',
      'Denk vom Ziel rückwärts: von welchen Feldern springt man ins Ziel? Welches davon erreichst du vom Start aus mit einem Sprung? Das ist dein Zwischenstopp.'],
    ['f3', 'Gabelfeld', 'springer', { modus: 'gabel' }, [0.9, 7000, 20], 5, 'Von welchem Feld greift ein Springer König und Dame oder Turm zugleich an?',
      'Ein Springer greift genau die Felder an, von denen aus man ihn mit einem Sprung erreichen würde. Suche also ein Feld, das von beiden Zielen einen Springersprung entfernt ist. Beide Ziele müssen dafür dieselbe Farbe haben, und das Gabelfeld hat die andere.'],
    ['g3', 'Doppelt gedeckt', 'deckung', {}, [0.9, 7000, 20], 6, 'Welche Felder greifen zwei Figuren gemeinsam an?',
      'Lege die Wirkungen übereinander: sag alle Felder der ersten Figur auf und prüfe bei der zweiten nur noch ja oder nein. Springer greifen nur Felder der anderen Farbe an, Läufer nur die eigene Farbe – das spart die Hälfte der Arbeit. Denk daran, dass sich die beiden Figuren gegenseitig die Linie versperren können.'],
    ['h3', 'Figurenwege', 'mix', {}, [0.9, 6000, 24], 6, 'Alle Figurenwege gemischt, dazu Karten aus Etappe 1 und 2.',
      'Jede Figur ist ein Muster: Läufer heisst Farbe plus Diagonale, Turm heisst Linie oder Reihe, Dame heisst beides, Springer heisst Farbwechsel, König heisst grösste Differenz. Sag das Muster, dann antworte.'],

    ['a4', 'Drei Figuren', 'bild', { quelle: 'zufall', n: [[1, 1], [1, 2], [2, 3]], zeige: [5000, 4000, 3000], fragen: ['wo', 'wo', 'was'] }, [0.8, 4000, 20], 5, 'Stellung kurz sehen, verstecken: wo stand welche Figur?',
      'Fotografiere nicht, sondern benenne: sag dir die Stellung als Satz, „weisser König g1, schwarzer König e8, Springer f3“. Worte halten länger als Bilder. Lies immer in derselben Reihenfolge: König, Dame, Türme, Läufer, Springer, Bauern.'],
    ['b4', 'Fünf Figuren', 'bild', { quelle: 'echt', n: [[5, 6], [6, 7], [7, 8]], zeige: [7000, 5500, 4500], fragen: ['wo', 'was', 'anzahl'] }, [0.8, 5000, 20], 5, 'Fünf bis acht Steine aus echten Partien merken und danach abfragen.',
      'Bilde Paare: welche Figuren stehen nah beieinander oder greifen sich an? „Läufer b5 gegen Springer c6“ ist eine Einheit statt zwei. So passen mehr Steine in den Kopf.'],
    ['c4', 'Acht Figuren', 'bild', { quelle: 'echt', n: [[8, 9], [9, 10], [10, 12]], zeige: [10000, 8000, 6000], fragen: ['wo', 'was', 'anzahl', 'angriff'] }, [0.8, 6000, 20], 5, 'Acht bis zwölf Steine aus echten Partien: Ort, Anzahl und Angriffe.',
      'Teile das Brett in Viertel und merke jedes Viertel als kleine Gruppe. Zuerst die Könige als Anker, dann was um sie herum steht. Kommt die Frage, geh nur das passende Viertel durch.'],
    ['d4', 'Bauernbild', 'bild', { quelle: 'bauern', plies: [[8, 12], [12, 16], [16, 22]], zeige: [8000, 6500, 5000], fragen: ['bauerWo', 'bauerWo', 'linieBauer', 'anzahl'] }, [0.8, 6000, 20], 5, 'Bauernstrukturen merken: welcher Bauer steht wo?',
      'Bauern sind das Skelett der Stellung und ziehen nie zurück. Sag sie Linie für Linie auf: „Weiss a2 b2 c3 d4 e3 f2 g2 h2“. Lücken und Doppelbauern fallen dabei sofort auf.'],
    ['e4', 'Eröffnungsbild', 'bild', { quelle: 'eroeffnung', plies: [[3, 5], [6, 8], [9, 12]], zeige: [9000, 7500, 6000], fragen: ['wo', 'wo', 'was', 'angriff'] }, [0.8, 7000, 20], 5, 'Eine echte Stellung nach ein paar Zügen merken.',
      'Eine echte Stellung ist die Grundstellung plus Änderungen. Merke nur, was sich bewegt hat: „Springer f3 und c6, Bauern e4 und e5, Läufer c4“. Alles andere steht noch zu Hause – das spart drei Viertel der Arbeit.'],
    ['f4', 'Wer greift an?', 'bild', { quelle: 'echt', n: [[7, 8], [8, 10], [9, 11]], zeige: [9000, 7500, 6000], fragen: ['angriff', 'haengt', 'haengt'] }, [0.8, 7000, 20], 5, 'Nach dem Verstecken: wer greift wen an, was hängt?',
      'Geh nach dem Verstecken jede Figur einmal durch: was greift sie an, was deckt sie? Angegriffen und ungedeckt heisst „hängt“. Diese Abtastung schützt dich später vor Einstellern.'],
    ['g4', 'Nachbauen', 'bild', { quelle: 'echt', n: [[4, 5], [5, 7], [7, 9]], zeige: [8000, 7000, 6000], fragen: ['alle'], feld: 'brett' }, [0.8, 6000, 20], 6, 'Tippe alle Felder einer Gruppe aus dem Kopf nach.',
      'Bau Gruppe für Gruppe nach: Könige, schwere Figuren, Leichtfiguren, zuletzt Bauern. Zähle schon beim Merken mit – „Weiss hat fünf Steine“ – dann merkst du, wenn einer fehlt.'],
    ['h4', 'Stellungs-Meister', 'mix', {}, [0.8, 7000, 20], 6, 'Bis zu zwölf Steine, kurz gezeigt, gemischte Fragen.',
      'Satz, Paare, Viertel: drei Werkzeuge mit einem Ziel – die Stellung als Beschreibung halten, nicht als Foto. Schau nach jedem Fehler, welche Gruppe gefehlt hat.'],

    ['a5', 'Erste Züge', 'partie', { plies: [[2, 2], [3, 3], [4, 4]], fragen: ['wo', 'wo', 'was'], zugMs: Z5, anteil: 0.6 }, [0.85, 5000, 16], 5, 'Zwei bis vier Halbzüge ab der Grundstellung mitverfolgen.',
      'Die Grundstellung kennst du, und jeder Zug ändert genau zwei Felder: das Startfeld wird leer, das Zielfeld besetzt. Sprich jeden Zug mit Startfeld mit: „Springer g1 nach f3“. So bleibt der Weg der Figur hängen.'],
    ['b5', 'Vier Halbzüge', 'partie', { plies: [[4, 4], [5, 6], [6, 7]], fragen: ['wo', 'wo', 'was', 'angriff'], zugMs: Z5 }, [0.85, 6000, 16], 5, 'Vier bis sieben Halbzüge, dann eine Frage zur Stellung.',
      'Halte nach jedem Zugpaar kurz inne: „Weiss hat e4 und Sf3, Schwarz e5 und Sc6“. Diese Mini-Zusammenfassung ist ein Trittstein. Du rechnest ab ihm weiter, nicht ab der Grundstellung.'],
    ['c5', 'Schlagen zählen', 'partie', { plies: [[6, 8], [7, 9], [8, 10]], schlag: [1, 1, 2], fragen: ['geschlagen', 'geschlagen', 'anzahl', 'was', 'wo'], zugMs: Z5, anteil: 0.5 }, [0.85, 7000, 16], 5, 'Mit Schlagzügen: wer hat was verloren?',
      'Jedes Schlagen ist eine Buchung: „Läufer schlägt Springer – der Springer ist weg“. Sprich das Opfer laut mit. Geisterfiguren, also geschlagene Steine, die im Kopf weiterleben, sind der häufigste Fehler beim Blindspiel.'],
    ['d5', 'Bauern-Buchführung', 'partie', { plies: [[6, 8], [8, 10], [10, 12]], bauernschlag: true, fragen: ['woBauer', 'woBauer', 'linieBauer', 'bauerWo', 'alleBauern'], zugMs: Z5, anteil: 0.5 }, [0.85, 7000, 16], 5, 'Bauern schlagen und wechseln die Linie – behalte sie trotzdem.',
      'Ein schlagender Bauer wechselt die Linie: nach exd5 ist der e-Bauer ein d-Bauer. Sag es genau so: „mein e-Bauer steht jetzt auf d5“. Doppelbauern und offene Linien entstehen genau in diesem Moment.'],
    ['e5', 'Rochade-Buch', 'partie', { plies: [[8, 10], [10, 12], [12, 14]], rochade: true, fragen: ['rochade', 'rochade', 'woKoenigTurm', 'woKoenigTurm', 'was'], zugMs: Z5 }, [0.85, 6000, 16], 5, 'Rochaden und Rochaderechte im Kopf behalten.',
      'Die Rochade bewegt zwei Figuren: kurz stehen König g1 und Turm f1, lang König c1 und Turm d1 (bei Schwarz auf Reihe 8). Rechte sind Geschichte: hat der König oder der Turm einmal gezogen, ist das Recht für immer weg, auch wenn er zurückkehrt.'],
    ['f5', 'Zehn Halbzüge', 'partie', { plies: [[8, 9], [10, 11], [12, 13]], fragen: POS, zugMs: Z5 }, [0.85, 8000, 16], 6, 'Acht bis dreizehn Halbzüge einer Partie verfolgen.',
      'Führe zwei Bücher: Material (wer hat was verloren) und Struktur (Bauern und Könige). Alle vier Halbzüge kommt ein Trittstein: die Stellung in drei Sätzen – Königsstellungen, Bauern, Figurenpaare.'],
    ['g5', 'Ansage + Züge', 'partie', { start: 'ansage', figuren: [[4, 4], [4, 5], [5, 6]], plies: [[2, 2], [3, 3], [4, 4]], fragen: ['wo', 'wo', 'was', 'angriff'], zugMs: Z5 }, [0.85, 9000, 16], 6, 'Eine Stellung wird angesagt, dann folgen Züge – alles blind.',
      'Speichere die Ansage in Gruppen: Könige, schwere Figuren, Leichtfiguren, Bauern. Wende dann jeden Zug darauf an. Wirst du unsicher, geh zurück zur Ansage und spiel die Züge neu ab – die Zugliste ist dein zweites Gedächtnis.'],
    ['h5', 'Mitverfolgen', 'mix', {}, [0.85, 9000, 16], 7, 'Gemischte Partien und Ansagen mit Kontrollfragen.',
      'Trittsteine, zwei Bücher, laut mitsprechen – das ist dein Werkzeug für jede Partie. Ein Fehler zeigt dir, welches Buch du vergessen hast: Material, Bauern oder Rochade.'],

    ['a6', 'Schach?', 'taktik', { typ: 'schach', zeige: [8000, 4000] }, [0.9, 6000, 20], 5, 'Steht der König in der gezeigten oder angesagten Stellung im Schach?',
      'Geh vom König aus nach aussen: Linien und Reihen (Turm, Dame), Diagonalen (Läufer, Dame, Bauer schräg davor) und die acht Springerfelder. Steht auf einer offenen Linie die passende Figur, ist es Schach. Vom König aus abzutasten ist schneller, als jede Figur einzeln zu prüfen.'],
    ['b6', 'Schachgebote', 'taktik', { typ: 'checks', zeige: [9000, 5000] }, [0.8, 15000, 15], 6, 'Wie viele verschiedene Schachgebote hat Weiss?',
      'Frag umgekehrt: von welchen Feldern aus würde eine Figur den König angreifen? Dann prüfe, welche eigene Figur eines dieser Felder in einem Zug erreicht. Vergiss die Abzugsschachs nicht: eine Figur zieht weg und öffnet eine Linie.'],
    ['c6', 'Hängende Figur', 'taktik', { typ: 'haengt', zeige: [9000, 5000] }, [0.8, 10000, 15], 6, 'Welcher schwarze Stein steht angegriffen und ungedeckt?',
      'Stell für jeden gegnerischen Stein zwei Fragen: greife ich ihn an, und deckt ihn jemand? Angegriffen und ungedeckt heisst „hängt“. Fang bei den wertvollsten Steinen an, die Dame zuerst.'],
    ['d6', 'Springergabel', 'taktik', { typ: 'gabel', zeige: [9000, 5000] }, [0.8, 12000, 15], 6, 'Finde den Springerzug, der zwei wertvolle Figuren zugleich angreift.',
      'Suche zwei wertvolle Ziele: König und Dame, König und Turm oder Dame und Turm. Das Gabelfeld liegt einen Springersprung von beiden entfernt und muss für deinen Springer erreichbar sein. Prüfe zuletzt, ob der Gegner den Springer dort schlagen kann.'],
    ['e6', 'Matt in 1 – klein', 'taktik', { typ: 'matt1', pool: 'k', zeige: [9000, 5000] }, [0.8, 12000, 15], 6, 'Wenige Figuren: auf welches Feld zieht die Figur, die matt setzt?',
      'Matt heisst Schach ohne Ausweg: kein Fluchtfeld, nichts kann schlagen, nichts kann dazwischen. Zähle zuerst die Fluchtfelder des Königs, dann suche das Schach, das alle zugleich nimmt. Prüfe dein Feld gegen diese drei Punkte, bevor du tippst.'],
    ['f6', 'Matt in 1 – gross', 'taktik', { typ: 'matt1', pool: 'g', zeige: [12000, 6000] }, [0.8, 20000, 15], 7, 'Mehr Figuren: finde das Mattfeld der genannten Figur.',
      'Bei vielen Figuren gilt die Reihenfolge: erst Schachs, dann Schlagzüge, dann Drohungen. Achte auf eigene Steine, die dem König Felder nehmen, und auf gegnerische, die blocken oder schlagen können.'],
    ['g6', 'Matt in 2', 'taktik', { typ: 'matt2', zeige: [12000, 6000] }, [0.8, 30000, 15], 8, 'Finde das Zielfeld des ersten Zugs eines Matts in zwei Zügen.',
      'Der erste Zug ist oft ein Schach, das nur eine Antwort lässt, oder ein stiller Zug, der ein Fluchtfeld nimmt. Spiel jede Antwort des Gegners im Kopf durch. Erst wenn auf jede ein Matt folgt, stimmt der Zug.'],
    ['h6', 'Rechen-Meister', 'mix', {}, [0.8, 20000, 20], 8, 'Schach, Gabel und Matt gemischt – nur aus der Ansage.',
      'Immer derselbe Ablauf: Stellung in Gruppen hören, Könige finden, dann Schachs, Schläge und Drohungen abtasten. Wer den Ablauf hat, muss nicht raten.'],

    ['a7', 'Sechs Halbzüge', 'partie', { nurLinie: true, plies: [[4, 5], [6, 6], [7, 8]], fragen: ['wo', 'wo', 'was', 'angriff'], zugMs: Z7 }, [0.85, 6000, 15], 6, 'Die ersten Halbzüge bekannter Eröffnungen mitverfolgen.',
      'Eröffnungen sind Geschichten mit festen Bildern: Italienisch heisst Läufer c4 gegen f7, Spanisch heisst Läufer b5 gegen den Springer c6. Benenne die Eröffnung, dann steht die halbe Stellung von selbst. Achte auf den ersten Zug, der vom Bild abweicht.'],
    ['b7', 'London-System', 'partie', { nurLinie: true, linien: linienDer(['london']), plies: [[8, 10], [11, 13], [14, 16]], fragen: ['wo', 'wo', 'was', 'angriff', 'naechster', 'rochade'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Dein London-System bis Zug acht im Kopf.',
      'Das London ist immer dasselbe Dreieck c3–d4–e3 mit dem Läufer f4 ausserhalb der Kette, Springern auf f3 und d2 und dem Läufer d3. Merke die Stellung als „London-Dreieck plus das, was Schwarz anders macht“. Tauscht Schwarz auf g3 und Weiss nimmt mit h2, wird der h-Bauer zum g-Bauern.'],
    ['c7', 'Caro-Kann', 'partie', { nurLinie: true, linien: linienDer(['caro']), plies: [[8, 10], [11, 14], [15, 18]], fragen: ['wo', 'wo', 'was', 'angriff', 'naechster', 'rochade'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Dein Caro-Kann als Schwarzer bis Zug neun im Kopf.',
      'Caro-Kann heisst Dreieck c6–d5–e6, und der helle Läufer kommt vor …e6 heraus, nach f5 oder g4. Klassisch wandert er f5–g6–h7, während Weiss den h-Bauern vorschiebt. Im Vorstoss steht die Kette d4–e5 gegen d5–e6, im Abtausch spielst du ein London mit vertauschten Farben.'],
    ['d7', 'Damengambit', 'partie', { nurLinie: true, linien: linienDer(['dg']), plies: [[10, 12], [13, 16], [17, 20]], fragen: ['wo', 'wo', 'was', 'angriff', 'naechster', 'rochade'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Damengambit, Slawisch und angenommenes Gambit bis Zug zehn.',
      'Im Damengambit greift c4 den Bauern d5 an. Im abgelehnten Gambit bleibt der Läufer c8 hinter …e6 eingesperrt und wird später über b7 oder nach …e5 befreit, im Slawischen kommt er vorher nach f5. Merke für jede Linie, wohin der helle Läufer von Schwarz geht.'],
    ['e7', 'Offene Spiele', 'partie', { nurLinie: true, linien: linienDer(['offen']), plies: [[10, 12], [13, 16], [17, 20]], fragen: ['wo', 'wo', 'was', 'angriff', 'rochade'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Italienisch, Spanisch und Schottisch bis Zug zehn.',
      'Nach 1.e4 e5 2.Sf3 Sc6 entscheidet der Läufer: c4 heisst Italienisch mit Ziel f7, b5 heisst Spanisch mit Druck auf c6, d4 sofort heisst Schottisch. Im Spanischen wandert der Läufer b5–a4–b3–c2: zähle seine Stationen mit.'],
    ['f7', 'Scharfe Systeme', 'partie', { nurLinie: true, linien: linienDer(['scharf']), plies: [[12, 14], [15, 17], [18, 22]], fragen: ['wo', 'wo', 'was', 'angriff', 'rochade', 'anzahl'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Najdorf, Winawer und Königsindisch bis Zug zehn.',
      'Jedes scharfe System hat ein Erkennungszeichen: Najdorf …a6, Winawer …Lb4 mit Lxc3, Königsindisch …g6, …Lg7 und …e5. Rochieren die Seiten entgegengesetzt, verfolge die stürmenden Bauern besonders genau. Dort fallen die Entscheidungen.'],
    ['g7', 'Nächster Zug', 'partie', { nurLinie: true, linien: EIGENE, plies: [[4, 8], [8, 12], [12, 18]], fragen: ['naechster', 'naechster', 'naechster', 'wo', 'was'], zugMs: Z7 }, [0.85, 8000, 15], 7, 'Deine eigenen Linien: den nächsten Zug abrufen und die Stellung halten.',
      'Eine Eröffnung kannst du blind spielen, wenn du sie als Plan kennst, nicht als Zugliste. Frag bei jedem Zug: welche Figur ist noch nicht entwickelt, und wohin gehört sie im Plan? Der Plan liefert den nächsten Zug von selbst.'],
    ['h7', 'Eröffnungs-Meister', 'mix', {}, [0.85, 9000, 20], 8, 'Beliebige Linie bis Zug zehn bis zwölf, gemischte Fragen, auf Zeit.',
      'Name, Struktur, Abweichung: erst die Eröffnung benennen, dann ihr Bauernskelett, dann merken, was anders läuft. So kostet dich die Eröffnung kaum Gedächtnis, und der Kopf ist frei für das Mittelspiel.'],

    ['a8', 'Miniaturen', 'partie', { meister: [['schaefer', 'caroErstickt', 'legal', 'blackburne'], ['legal', 'blackburne', 'reti', 'aljechin', 'englund', 'budapest', 'petrow'], ['reti', 'aljechin', 'englund', 'budapest', 'petrow']], plies: [[99, 99], [99, 99], [99, 99]], fragen: ['wo', 'wo', 'was', 'anzahl', 'alle'], zugMs: Z8, feld: 'brett' }, [0.8, 9000, 12], 7, 'Kurze Meisterpartien bis zum Matt verfolgen.',
      'Kurze Partien sind Geschichten mit Pointe: Légals Damenopfer, das erstickte Matt auf d6 im Caro-Kann, Rétis Damenopfer auf d8. Kenne die Pointe und verfolge, wie die Figuren dorthin kommen. Die Fallen lohnen sich doppelt – du spielst die Eröffnungen selbst.'],
    ['b8', 'Mattbild finden', 'partie', { modus: 'matt', zugMs: Z8 }, [0.8, 15000, 12], 8, 'Eine Partie bis kurz vor dem Matt: wohin zieht die Figur, die matt setzt?',
      'Am Ende einer Partie zählt, wo die Könige stehen und welche Figuren sie erreichen. Nach den Zügen: erst den gegnerischen König finden, dann seine Fluchtfelder, dann das Schach, das alles schliesst.'],
    ['c8', 'Partie bis Zug 10', 'partie', { meister: ['legal', 'reti', 'aljechin', 'fischer', 'oper', 'marshall', 'nimzowitsch', 'lasker', 'unsterbliche'], plies: [[12, 14], [15, 17], [18, 20]], fragen: POS, zugMs: Z8 }, [0.8, 9000, 12], 7, 'Die ersten zehn Züge einer Meisterpartie mitverfolgen.',
      'Bei fremden Partien hilft die Eröffnung als Gerüst: Philidor, Damengambit, Französisch – die ersten Züge kennst du schon. Ab dem ersten unbekannten Zug sprichst du jeden Zug mit Startfeld mit.'],
    ['d8', 'Rekonstruktion', 'partie', { meister: ['fischer', 'oper', 'marshall', 'nimzowitsch', 'lasker', 'unsterbliche'], plies: [[12, 16], [16, 22], [22, 30]], fragen: ['alle'], zugMs: Z8, feld: 'brett' }, [0.8, 8000, 12], 8, 'Nach der Zugfolge: tippe alle Felder einer Gruppe nach.',
      'Rekonstruiere in Gruppen: Bauern einer Farbe, dann Leichtfiguren, dann schwere Figuren. Geht eine Gruppe nicht auf, spiel die Zugliste im Kopf noch einmal ab. Das ist die Reset-Technik aller Blindspieler.'],
    ['e8', 'Lange Partie', 'partie', { meister: ['fischer', 'oper', 'marshall', 'nimzowitsch', 'lasker', 'unsterbliche'], plies: [[24, 28], [28, 33], [33, 45]], fragen: POS.concat(['alle', 'rochade']), zugMs: Z8, feld: 'brett' }, [0.8, 10000, 12], 9, 'Ganze Meisterpartien mit 24 bis 45 Halbzügen verfolgen.',
      'Lange Partien hältst du mit Trittsteinen: alle acht Halbzüge die drei Sätze – Könige, Bauern, Figurenpaare. Wandert eine Figur viel, wie die Dame in der Unsterblichen, zähle ihre Stationen mit.'],
    ['f8', 'Simultan', 'partie', { modus: 'simultan', plies: [[4, 5], [6, 7], [8, 10]], fragen: ['wo', 'wo', 'was', 'angriff'], zugMs: Z8 }, [0.8, 9000, 12], 8, 'Zwei Partien abwechselnd – halte beide Bretter getrennt.',
      'Gib jedem Brett ein Etikett: „A ist Italienisch, B ist London“. Wechsle bewusst: Etikett sagen, letzte Stellung kurz aufrufen, Zug anwenden. Das Etikett trennt die Bretter, damit nichts vermischt wird.'],
    ['g8', 'Blind am Zug', 'partie', { linien: EIGENE, anteil: 1, plies: [[14, 16], [18, 22], [22, 26]], fragen: ['legal', 'legal', 'schachZug', 'haengt', 'angriff'], zugMs: Z8 }, [0.8, 10000, 12], 8, 'Eigene Partie bis Zug zwölf: welcher Zug ist erlaubt, was hängt?',
      'Vor jedem eigenen Zug drei Kontrollen: steht mein König im Schach, ist der Weg frei, lässt der Zug etwas hängen? Diese Kontrolle unterscheidet Blindspielen von Blindraten. Genau so spielst du danach gegen die KI.'],
    ['h8', 'Blindpartie-Reife', 'mix', {}, [0.8, 12000, 20], 10, 'Lange Partien, harte Fragen, auf Zeit – danach die Partie gegen die KI.',
      'Wenn du das sicher kannst, kannst du eine ganze Partie blind spielen. Spiel danach gegen die KI im Blindmodus, erst mit Kontrollblick, dann ohne.'],
  ];
  const SCHRITT = {};
  const SCHRITTE = PLAN.map(([id, name, motor, p, z, dauerMin, satz, erklaerung]) => {
    const etappe = Number(id[1]), nr = FILES.indexOf(id[0]) + 1, meilenstein = id[0] === 'h';
    const s = { id, etappe, nr, name, satz, motor, art: '', ziel: { quote: z[0], ms: z[1], n: z[2] }, dauerMin, meilenstein, erklaerung, p };
    SCHRITT[id] = s;
    return s;
  });
  const ART_DES_MOTORS = { farbe: 'zwei', finden: 'feld', benennen: 'stellung', nachbar: 'feld', farbpaar: 'zwei', linie: 'wahl', spiegel: 'feld', zwischen: 'feld', kreuz: 'feld', sicht: 'zwei', quadrat: 'zwei', springer: 'feld', deckung: 'feld', bild: 'stellung', taktik: 'stellung' };
  SCHRITTE.forEach((s) => {
    if (s.meilenstein) { s.art = 'gemischt'; s.motoren = SCHRITTE.filter((x) => x.etappe === s.etappe && !x.meilenstein).map((x) => x.id); return; }
    s.art = ART_DES_MOTORS[s.motor] || (s.motor === 'diagonale' ? (s.p.modus === 'ende' ? 'feld' : 'zahl') : s.motor === 'distanz' ? (s.p.figur === 'b' ? 'wahl' : 'zahl') : 'folge');
  });
  /* öffentlich ohne interne Parameter p */
  const SCHRITTE_OEFF = SCHRITTE.map((s) => {
    const o = { id: s.id, etappe: s.etappe, nr: s.nr, name: s.name, satz: s.satz, motor: s.motor, art: s.art, ziel: Object.assign({}, s.ziel), dauerMin: s.dauerMin, meilenstein: s.meilenstein, erklaerung: s.erklaerung };
    if (s.motoren) o.motoren = s.motoren.slice();
    return o;
  });
  const MOTOREN = Object.keys(M);

  /* ---------- aufgabe ---------- */
  /* Stufe aus dem Verlauf: ↑ wenn auf der aktuellen Stufe ≥ 4 der letzten 5 richtig (und die letzte richtig),
     ↓ wenn ≥ 3 der letzten 5 falsch. So erreicht ein sicherer Lerner Stufe 3 nach rund 10 Karten und bleibt dort. */
  function stufeAus(id, verlauf) {
    const h = [];
    verlauf.forEach((v) => {
      const a = v && (v.aufgabe || v);
      if (!a || a.schritt !== id) return;
      const r = typeof v.richtig === 'boolean' ? v.richtig : typeof v.r === 'boolean' ? v.r : typeof v.r === 'number' ? !!v.r : a.richtig;
      if (typeof r !== 'boolean') return;
      const s = Number(a.stufe || v.stufe || v.l) || 1;
      h.push({ s: Math.max(1, Math.min(3, s)), r });
    });
    if (!h.length) return 1;
    const cur = h[h.length - 1].s, lauf = [];
    for (let i = h.length - 1; i >= 0 && h[i].s === cur; i--) lauf.unshift(h[i].r);
    const f5 = lauf.slice(-5);
    if (f5.filter((r) => !r).length >= 3) return Math.max(1, cur - 1);
    if (f5.length >= 5 && f5.filter(Boolean).length >= 4 && lauf[lauf.length - 1]) return Math.min(3, cur + 1);
    return cur;
  }
  function quelleFuer(s, rng) {
    if (s.etappe > 1 && rng() < 0.25) {
      const e = rng() < 0.5 ? s.etappe - 1 : 1 + zuf(rng, s.etappe - 1);
      return eins(rng, SCHRITTE.filter((x) => x.etappe === e && !x.meilenstein));
    }
    return eins(rng, SCHRITTE.filter((x) => x.etappe === s.etappe && !x.meilenstein));
  }
  /* Zeitziel je Karte: Grundzeit des Schritts + Eingabe (Brett 0,7 s, blinde Tastatur 1 s je weiteres Feld) */
  function zeitZiel(k, q) {
    const i = k.dann || k;
    let z = q.ziel.ms;
    if (i.art === 'feld') { const n = i.anzahl || 1; z += (n - 1) * (i.brettZeigen ? 700 : 1000) + (i.brettZeigen ? 0 : 600); }
    if (i.art === 'figur') z += 400;
    return Math.round(z / 100) * 100;
  }
  function fertig(k, s, q, L) {
    const zielMs = zeitZiel(k, q);
    const zeig = k.art === 'folge' ? k.zeige.reduce((a, x) => a + x.ms, 0) : k.art === 'stellung' ? k.zeigeMs : 0;
    const a = { id: s.id + ':' + (q !== s ? q.id + ':' : '') + k.key, schritt: s.id, art: k.art, frage: k.frage, zielMs, dauerMs: zeig + Math.round(zielMs * 0.8) + 1800, stufe: L };
    if (q !== s) a.quelle = q.id;
    Object.keys(k).forEach((key) => { if (key !== 'key' && key !== '_t' && !(key in a)) a[key] = k[key]; });
    a._v = { q: q.id, t: k._t || null };
    return a;
  }
  /* opts (optional): stufe = Stufe erzwingen (1–3); wie = frühere Aufgabe → eine NEUE Variante: gleicher Motor,
     gleiche Stufe, gleicher Fragetyp, andere Karte (Fehler-Topf fragt so die Regel ab, nicht die gemerkte Lösung). */
  function aufgabe(schrittId, rng, verlauf, opts) {
    const s = SCHRITT[schrittId];
    if (!s) throw new Error('BrettKurs: unbekannter Schritt ' + schrittId);
    rng = typeof rng === 'function' ? rng : Math.random;
    verlauf = Array.isArray(verlauf) ? verlauf : [];
    opts = opts || {};
    const wie = opts.wie && opts.wie._v && opts.wie.schritt === schrittId ? opts.wie : null;
    let L = s.meilenstein ? 3 : stufeAus(s.id, verlauf);
    if (!s.meilenstein && [1, 2, 3].includes(Number(opts.stufe))) L = Number(opts.stufe);
    if (wie && [1, 2, 3].includes(wie.stufe)) L = wie.stufe;
    const idsVor = (n) => new Set(verlauf.slice(-n).map((v) => v && (v.aufgabe || v).id).filter(Boolean));
    const sechs = idsVor(6), zwei = idsVor(2);
    if (wie) { sechs.add(wie.id); zwei.add(wie.id); }
    let a = null;
    for (let v = 0; v < 50; v++) {
      const q = wie ? SCHRITT[wie._v.q] || s : s.meilenstein ? quelleFuer(s, rng) : s;
      let pp = q.p;
      if (wie && v < 12 && q.p.fragen && wie._v.t) pp = Object.assign({}, q.p, { fragen: [wie._v.t] });
      if (wie && v < 12 && q.motor === 'taktik') pp = Object.assign({}, q.p, { quer: wie._v.t || 'haupt' });
      const k = M[q.motor](pp, L, rng);
      if (!k) continue;
      a = fertig(k, s, q, L);
      if (!(v < 35 ? sechs : zwei).has(a.id)) return a;   // kleine Pools: wenigstens nicht direkt nacheinander
    }
    if (a && !(wie && a.id === wie.id)) return a;
    throw new Error('BrettKurs: keine Aufgabe für ' + schrittId);
  }

  /* ---------- pruefen ---------- */
  function felderAus(x) {
    const arr = Array.isArray(x) ? x : x == null ? [] : [x];
    return Array.from(new Set(arr.map((s) => String(s).trim().toLowerCase()).filter(istFeld)));
  }
  /* Figurentastatur: '' = leer (auch 'leer', '-'), sonst ein Buchstabe aus CODES; null = keine gültige Eingabe */
  function codeAus(x) {
    if (x == null) return null;
    let c = String(x).trim();
    if (/^(leer|-)$/i.test(c)) c = '';
    return CODES.indexOf(c) >= 0 ? c : null;
  }
  function pruefen(a, antwort) {
    if (!a || !a._p) return { richtig: false, loesung: 'Unbekannte Aufgabe.' };
    const p = a._p, inner = a.dann || a;
    let richtig = false;
    if (p.typ === 'wert') richtig = antwort === p.wert || (!!antwort && antwort.wert === p.wert);
    else if (p.typ === 'index') {
      const i = typeof antwort === 'string' && inner.optionen && inner.optionen.indexOf(antwort) >= 0 ? inner.optionen.indexOf(antwort) : antwort === '' || antwort == null ? NaN : Number(antwort);
      richtig = i === p.wert;
    } else if (p.typ === 'zahl') richtig = antwort !== '' && antwort != null && Number(antwort) === p.wert;
    else if (p.typ === 'code') richtig = codeAus(antwort) === p.wert;
    else if (p.typ === 'eins') { const f = felderAus(antwort); richtig = f.length === 1 && p.wert.includes(f[0]); }
    else if (p.typ === 'alle') { const f = felderAus(antwort); richtig = f.length === p.wert.length && p.wert.every((x) => f.includes(x)); }
    const r = { richtig, loesung: a._l };
    if (a._f && a._f.length) r.felder = a._f.slice();
    if (a._e) r.erklaerung = a._e;
    if (!richtig && p.typ === 'alle') {
      const f = felderAus(antwort), fehlt = p.wert.filter((x) => !f.includes(x)), zuviel = f.filter((x) => !p.wert.includes(x));
      const t = (fehlt.length ? 'Gefehlt: ' + fehlt.join(', ') + '.' : '') + (zuviel.length ? (fehlt.length ? ' ' : '') + 'Falsch: ' + zuviel.join(', ') + '.' : '');
      if (t) r.erklaerung = r.erklaerung ? r.erklaerung + ' ' + t : t;
    }
    return r;
  }
  function richtigeAntwort(a) {
    const p = a._p;
    return p.typ === 'eins' ? [p.wert[0]] : p.typ === 'alle' ? p.wert.slice() : p.wert;
  }

  /* ---------- Tage ---------- */
  const zwei0 = (n) => (n < 10 ? '0' : '') + n;
  function tagAus(x) {
    if (!x) return null;
    if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) return x;
    const d = x instanceof Date ? x : new Date(x);
    if (isNaN(d.getTime())) return null;
    return d.getFullYear() + '-' + zwei0(d.getMonth() + 1) + '-' + zwei0(d.getDate());
  }
  function tagePlus(tag, n) {
    const d = new Date(tag + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  const tageZwischen = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);

  /* ---------- stand: Meisterschaft in zwei Sitzungen ----------
     1. vorläufig: das erste Fenster der letzten ziel.n Antworten mit Quote ≥ ziel.quote, Tempo-Median ≤ 1
        (ms / z je Antwort) und ≥ 60 % der Antworten auf Stufe 3 (Etappe 1: ≥ 50 % auf Stufe ≥ 2, ≥ 25 % auf 3).
     2. gemeistert: an einem späteren Tag ≥ 6 Karten auf Stufe 3 bestanden (Quote wie ziel.quote, ein Fehler Gnade,
        Tempo-Median ≤ 1,1). Erst ab da laufen die Wiederholungsabstände. */
  const STD_ZIEL = { quote: 0.9, ms: 2500, n: 20 };
  const tempoVon = (a, z) => (Number(a.ms) || 0) / (Number(a.z) > 0 ? Number(a.z) : z.ms);
  function stufenAnteil(f, s) {
    if (!f.length || !f.every((a) => typeof a.l === 'number')) return 1;      // alte Antworten ohne Stufe: nicht prüfbar
    const n3 = f.filter((a) => a.l === 3).length / f.length, n2 = f.filter((a) => a.l >= 2).length / f.length;
    return s && s.etappe === 1 ? Math.min(n2 / 0.5, n3 / 0.25) : n3 / 0.6;     // ≥ 1 heisst erfüllt
  }
  function fensterOk(f, z, s) {
    if (f.length < z.n) return false;
    if (f.filter((a) => a.r).length / f.length < z.quote - 1e-9) return false;
    if (median(f.map((a) => tempoVon(a, z))) > 1 + 1e-9) return false;
    return stufenAnteil(f, s) >= 1 - 1e-9;
  }
  function probeOk(arr, quote, gnade, tempo, z) {
    const n = arr.length, falsch = arr.filter((a) => !a.r).length;
    return falsch <= Math.floor(n * (1 - quote) + 1e-9) + (gnade && n >= 4 ? 1 : 0) && median(arr.map((a) => tempoVon(a, z))) <= tempo + 1e-9;
  }
  const BEST_N = 6, BEST_TEMPO = 1.1;
  function stand(st, id) {
    st = st || {};
    const s = SCHRITT[id || st.id || st.schritt], z = s ? s.ziel : STD_ZIEL;
    const ant = Array.isArray(st.antworten) ? st.antworten.filter((a) => a && typeof a === 'object') : [];
    const f = ant.slice(-z.n), n = f.length;
    const quote = n ? f.filter((a) => a.r).length / n : 0;
    const msMedian = n ? Math.round(median(f.map((a) => Number(a.ms) || 0))) : 0;
    const tempo = n ? Math.round(median(f.map((a) => tempoVon(a, z))) * 100) / 100 : 0;
    const sicher = fensterOk(f, z, s);
    let phase = 'lernen', gemTag = tagAus(st.gemeistertAm), vorTag = tagAus(st.vorlaeufigAm), vorIdx = -1, fehl = 0;
    if (gemTag) phase = 'gemeistert';
    else {
      if (vorTag) { phase = 'vorlaeufig'; ant.forEach((a, k) => { if (tagAus(a.t) && tagAus(a.t) <= vorTag) vorIdx = k; }); }
      else for (let i = z.n; i <= ant.length; i++) if (fensterOk(ant.slice(i - z.n, i), z, s)) { phase = 'vorlaeufig'; vorIdx = i - 1; vorTag = tagAus(ant[i - 1].t); break; }
      if (phase === 'vorlaeufig' && vorTag) {
        let topf = [];
        for (let k = vorIdx + 1; k < ant.length; k++) {
          const a = ant[k], t = tagAus(a.t);
          if (!t || t <= vorTag || (typeof a.l === 'number' && a.l !== 3)) continue;
          topf.push(a);
          const nt = k + 1 < ant.length ? tagAus(ant[k + 1].t) : null;
          if (topf.length >= BEST_N && nt !== t) {
            if (probeOk(topf, z.quote, true, BEST_TEMPO, z)) { phase = 'gemeistert'; gemTag = t; break; }
            fehl++; topf = [];
          }
        }
      }
    }
    const a3 = stufenAnteil(f, s);
    let fortschritt = phase === 'gemeistert' ? 1 : phase === 'vorlaeufig' ? 0.8 : 0;
    if (phase === 'lernen' && n) {
      const fq = Math.min(1, quote / z.quote), ft = tempo ? Math.min(1, 1 / tempo) : 0;
      fortschritt = Math.min(0.79, (n / z.n) * (fq * fq * 0.5 + ft * 0.25 + Math.min(1, a3) * 0.25));
    }
    const out = { gemeistert: phase === 'gemeistert', vorlaeufig: phase === 'vorlaeufig', fortschritt: Math.round(fortschritt * 100) / 100,
      quote: Math.round(quote * 1000) / 1000, msMedian, tempo, n, sicher, stufe3: Math.round(Math.min(1, a3) * 100) / 100, bestaetigungFehl: fehl, ziel: Object.assign({}, z) };
    if (gemTag) out.gemeistertAm = gemTag;
    if (vorTag) out.vorlaeufigAm = vorTag;
    return out;
  }

  /* ---------- plan ---------- */
  const ABSTAND = [1, 3, 7, 16, 35, 70, 120];
  const ZIEL_SEK = 300, MAX_KARTEN = 40, WDH_N = 4;
  /* Wiederholung: ab Fälligkeit gesammelt, bis ≥ 4 Karten da sind; bestanden = ≥ 75 % und Tempo-Median ≤ 1,25.
     Bestanden: Stufe + 1 (Abstände 1, 3, 7, 16, 35, 70, 120 Tage). Durchgefallen: Stufe − 2, morgen wieder fällig. */
  function wdhZustand(st, s, gemTag) {
    const ant = (st.antworten || []).filter((a) => a && tagAus(a.t) && tagAus(a.t) > gemTag);
    if (!ant.length && st.wdh && tagAus(st.wdh.faellig)) return { stufe: Math.max(0, Math.min(6, st.wdh.stufe | 0)), faellig: tagAus(st.wdh.faellig), wackelt: !!st.wdh.wackelt };
    let stufe = 0, faellig = tagePlus(gemTag, ABSTAND[0]), wackelt = false, topf = [];
    ant.forEach((a, k) => {
      const t = tagAus(a.t);
      if (t < faellig) return;
      topf.push(a);
      const nt = k + 1 < ant.length ? tagAus(ant[k + 1].t) : null;
      if (topf.length < WDH_N || nt === t) return;
      if (probeOk(topf, 0.75, false, 1.25, s.ziel)) { stufe = Math.min(6, stufe + 1); faellig = tagePlus(t, ABSTAND[stufe]); wackelt = false; }
      else { stufe = Math.max(0, stufe - 2); faellig = tagePlus(t, 1); wackelt = true; }
      topf = [];
    });
    return { stufe, faellig, wackelt };
  }
  function letzterTag(st) {
    const a = (st.antworten || []).filter((x) => x && x.t);
    return a.length ? tagAus(a[a.length - 1].t) : '';
  }
  /* geschätzte Sekunden je Karte auf Stufe 3 (aus 4 Probekarten, inkl. Lesen und Rückmeldung), einmal je Schritt */
  const SEK = {};
  function sekProKarte(id) {
    if (SEK[id]) return SEK[id];
    const s = SCHRITT[id];
    let sek = (s.dauerMin * 60) / 25;
    if (s.etappe < 4 || typeof root.Chess === 'function') {
      try {
        const rng = seedRng(Number.parseInt(hash('sek' + id), 36));
        let sum = 0;
        for (let i = 0; i < 4; i++) sum += aufgabe(id, rng, [], { stufe: 3 }).dauerMs;
        sek = sum / 4000 + 0.6;          // + Rückmeldung bei Fehlern im Mittel
      } catch (e) { /* Schätzung bleibt grob */ }
    }
    return (SEK[id] = Math.round(sek * 10) / 10);
  }
  function plan(gesamt, heuteIso) {
    const heute = tagAus(heuteIso) || tagAus(new Date());
    const S = (gesamt && gesamt.schritte) || {};
    const frei = [], gem = {}, wdh = {}, faellig = [], wackelt = [], heuteGem = [], vorl = [], heuteVorl = [], pruefIds = [], fehl = {};
    let neu = null;
    SCHRITTE.forEach((s) => {
      const st = S[s.id] || {}, x = stand(st, s.id);
      if (x.gemeistert) {
        frei.push(s.id);
        const gt = x.gemeistertAm || heute;
        gem[s.id] = gt;
        if (gt === heute) heuteGem.push(s.id);
        const w = wdhZustand(st, s, gt);
        wdh[s.id] = w;
        if (w.faellig <= heute) faellig.push(s.id);
        if (w.wackelt) wackelt.push(s.id);
      } else if (x.vorlaeufig) {
        frei.push(s.id); vorl.push(s.id);
        if (!x.vorlaeufigAm || x.vorlaeufigAm < heute) { pruefIds.push(s.id); fehl[s.id] = x.bestaetigungFehl; } else heuteVorl.push(s.id);
      } else if (!neu) { neu = s.id; frei.push(s.id); }
    });
    const idx = (id) => SCHRITTE.findIndex((s) => s.id === id);
    faellig.sort((a, b) => (wdh[b].wackelt - wdh[a].wackelt) || (wdh[a].faellig < wdh[b].faellig ? -1 : wdh[a].faellig > wdh[b].faellig ? 1 : 0) || idx(a) - idx(b));
    /* Schulden-Bremse: ≥ 6 fällig → halb neu, halb Wiederholung; ≥ 12 fällig oder > 5 Tage überfällig → Aufräumtag ohne Neues */
    /* überfällig zählt relativ zum Abstand: 6 Tage zu spät ist bei 2 Tagen viel, bei 70 Tagen kaum etwas */
    const aufraeumen = faellig.length >= 12 || faellig.some((id) => tageZwischen(wdh[id].faellig, heute) > Math.max(5, ABSTAND[wdh[id].stufe] / 2));
    const mitNeu = !!neu && !aufraeumen;
    const teile = [];
    let rest = ZIEL_SEK;
    /* lange Karten (> 30 s, Etappe 7–8): halbe Kartenzahl pro Tag – Bestätigung und Wiederholung sammeln über Tage */
    const proTag = (id, n) => (sekProKarte(id) > 30 ? Math.ceil(n / 2) : n);
    pruefIds.forEach((id) => {
      const k = fehl[id] ? Math.max(proTag(id, BEST_N), Math.ceil((0.4 * ZIEL_SEK) / sekProKarte(id))) : proTag(id, BEST_N);
      teile.push({ schritt: id, art: 'pruefen', karten: k, stufe: 3 }); rest -= k * sekProKarte(id);
    });
    const anteilW = !mitNeu ? 1 : faellig.length >= 6 ? 0.5 : faellig.length ? 0.3 : 0;
    let wBudget = Math.max(0, rest) * anteilW;
    const rev = [];
    for (const id of faellig) {
      const need = proTag(id, WDH_N) * sekProKarte(id);
      if (rev.length && need > wBudget) break;
      rev.push(id); wBudget -= need;
      if (rev.length >= (mitNeu ? 5 : 10)) break;
    }
    const wk = {};
    rev.forEach((id) => { wk[id] = proTag(id, WDH_N); });
    if (!mitNeu && rev.length) {
      let uebrig = rest - rev.reduce((a, id) => a + wk[id] * sekProKarte(id), 0);
      for (let i = 0; uebrig > 0 && i < 200; i++) {
        const id = rev[i % rev.length];
        if (wk[id] < 8) { wk[id]++; uebrig -= sekProKarte(id); } else if (rev.every((x) => wk[x] >= 8)) break;
      }
    }
    let auffrischen = [];
    if (mitNeu) {
      if (!rev.length && SCHRITT[neu].etappe >= 2) {
        const sicher = frei.filter((id) => id !== neu && !pruefIds.includes(id));
        const vorher = sicher.filter((id) => idx(id) < idx(neu)).pop();
        const aelteste = sicher.filter((id) => id !== vorher).sort((a, b) => (letzterTag(S[a] || {}) < letzterTag(S[b] || {}) ? -1 : 1) || idx(a) - idx(b))[0];
        auffrischen = [vorher, aelteste].filter(Boolean);
      }
      let nb = rest - rev.reduce((a, id) => a + wk[id] * sekProKarte(id), 0);
      const auf = auffrischen.map((id) => { const k = Math.max(3, Math.round((0.1 * ZIEL_SEK) / sekProKarte(id))); nb -= k * sekProKarte(id); return { schritt: id, art: 'auffrischen', karten: k }; });
      teile.push({ schritt: neu, art: 'neu', karten: Math.max(sekProKarte(neu) > 30 ? 2 : 6, Math.round(Math.max(0, nb) / sekProKarte(neu))) });
      auf.forEach((t) => teile.push(t));
    }
    rev.forEach((id) => teile.push({ schritt: id, art: 'wdh', karten: wk[id], stufe: 3 }));
    /* zu lang (> 1,3 × Ziel)? hintere Wiederholungen auf morgen schieben – sie bleiben fällig */
    const zeitVon = () => teile.reduce((a, t) => a + t.karten * sekProKarte(t.schritt), 0);
    while (zeitVon() > 1.3 * ZIEL_SEK && teile.filter((t) => t.art === 'wdh').length > 1) teile.splice(teile.map((t) => t.art).lastIndexOf('wdh'), 1);
    /* Deckel 40 Karten: zuerst den neuen Schritt kürzen (mindestens 6) */
    let summe = teile.reduce((a, t) => a + t.karten, 0);
    const tNeu = teile.find((t) => t.art === 'neu');
    if (summe > MAX_KARTEN && tNeu) { const weg = Math.max(0, Math.min(summe - MAX_KARTEN, tNeu.karten - 6)); tNeu.karten -= weg; summe -= weg; }
    const mischung = teile.map((t) => Object.assign({ schritt: t.schritt, anteil: Math.round((t.karten / summe) * 1000) / 1000, karten: t.karten, art: t.art }, t.stufe ? { stufe: t.stufe } : {}));
    if (mischung.length) mischung[0].anteil = Math.round((1 - mischung.slice(1).reduce((a, m) => a + m.anteil, 0)) * 1000) / 1000;
    const sek = teile.reduce((a, t) => a + t.karten * sekProKarte(t.schritt), 0);
    const minuten = mischung.length ? Math.max(1, Math.round(sek / 60)) : 0;
    const nenn = (id) => id + ' ' + SCHRITT[id].name;
    const teileText = [];
    if (pruefIds.length) teileText.push('Bestätigung ' + pruefIds.join(', '));
    if (mitNeu) teileText.push((SCHRITT[neu].meilenstein ? 'Meilenstein ' : '') + nenn(neu));
    const nRev = teile.filter((t) => t.art === 'wdh').length;
    if (nRev) teileText.push(nRev + (nRev === 1 ? ' Wiederholung' : ' Wiederholungen'));
    if (auffrischen.length) teileText.push('kurz ' + auffrischen.join(' und '));
    const frisch = neu && !((S[neu] && S[neu].antworten) || []).length;
    let hinweis;
    if (!mischung.length) hinweis = 'Alles gemeistert und nichts fällig – heute frei im Training Ground.';
    else if (aufraeumen && neu && nRev) hinweis = 'Heute aufräumen: ' + teileText.join(' + ') + (neu ? ', morgen geht es weiter mit ' + nenn(neu) : '') + ' · ca. ' + minuten + ' min';
    else if (frisch && heuteVorl.length) hinweis = heuteVorl[heuteVorl.length - 1] + ' sitzt vorläufig, morgen kommt die Bestätigung – weiter mit ' + teileText.join(' + ') + ' · ca. ' + minuten + ' min';
    else if (frisch && heuteGem.length) hinweis = heuteGem[heuteGem.length - 1] + ' sitzt seit heute – nach einer Pause weiter mit ' + teileText.join(' + ') + ' · ca. ' + minuten + ' min';
    else hinweis = 'Heute: ' + teileText.join(' + ') + ' · ca. ' + minuten + ' min';
    return { neu, wiederholen: faellig, frei, pruefen: pruefIds, vorlaeufig: vorl, wiederholungstag: aufraeumen && !!neu && nRev > 0,
      sitzung: { laenge: Math.min(MAX_KARTEN, summe), zielSek: ZIEL_SEK, mischung }, hinweis, wdh, gemeistertAm: gem, wackelt, minuten };
  }

  /* ---------- selftest ---------- */
  function seedRng(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const ARTEN = ['zwei', 'wahl', 'feld', 'zahl', 'figur', 'folge', 'stellung'];
  function selftest() {
    const fehler = [];
    if (farbe('a1') !== 'schwarz' || farbe('h1') !== 'weiss' || farbe('h8') !== 'schwarz' || farbe('e4') !== 'weiss') fehler.push('Feldfarben');
    if (SCHRITTE.length !== 64) fehler.push('64 Schritte');
    const mitChess = typeof root.Chess === 'function';
    const rng = seedRng(1385);
    SCHRITTE.forEach((s) => {
      if (s.etappe >= 4 && !mitChess) return;
      try {
        const verlauf = [];
        for (let i = 0; i < 2; i++) {
          const a = aufgabe(s.id, rng, verlauf);
          if (!a || ARTEN.indexOf(a.art) < 0 || !a.frage) { fehler.push(s.id + ': Aufgabe unvollständig'); return; }
          if (!pruefen(a, richtigeAntwort(a)).richtig) fehler.push(s.id + ': Prüfer');
          a.richtig = true;
          verlauf.push(a);
        }
      } catch (e) { fehler.push(s.id + ': ' + e.message); }
    });
    return { ok: !fehler.length, fehler, ohneChess: !mitChess };
  }

  const BrettKurs = {
    version: 'k2',
    ETAPPEN, SCHRITTE: SCHRITTE_OEFF, MOTOREN, FIGUR_CODES: CODES.slice(), ZIEL_SEK,
    aufgabe, pruefen, stand, plan, selftest, richtigeAntwort, sanSprich,
    brauchtChess: (id) => !!SCHRITT[id] && SCHRITT[id].etappe >= 4,
    _intern: { LINIEN, PARTIEN, MATTSTELLEN, M1K, M1G, M2, fenTransform, feldTransform, farbe, seedRng, stufeAus, tagePlus, ABSTAND, sekProKarte },
  };
  root.BrettKurs = BrettKurs;
})(typeof window !== 'undefined' ? window : globalThis);
