/* ============================================================
   Blindschach-Übungen — die Leiter (9.11.2026, Bauvertrag jarvis-deploy/BLINDSCHACH-UEBUNGEN-VERTRAG.md)

   Justin: „ganz viele verschiedene Dinge … Target, Visualisation, wirklich alles, was zum Blind Chess gehört … das
   genialste Wow-System, womit ich Blind Chess in einem Monat lernen kann.“ Nachtrag: „als Leiter, Level 1 … 20, von
   leicht nach schwer, bis ganz oben alleine blind gegen den Computer.“

   Also: 29 Levels. Ein Level = eine Übung mit festem Schwierigkeits-Rahmen (Stufe lo–hi). Innerhalb des Levels passt
   sich die Stufe still an (6 richtige in Folge ODER 10 von 12 → schwerer, 3 falsche in Folge → leichter, nie aus dem
   Rahmen). Oben: Mattführung (K+D, K+T) und Blindpartien über opts.blindpartie({elo, spicken, level, fen?, farbe?,
   ziel?, zugGrenze?, zurueck}) → BrettBlindpartie.oeffne.
   Gefühl wie Target (von Justin gutgeheissen): Öffnen = sofort üben, endlos, keine Uhr, keine Punkte, kein Zähler.
   Antwort → der ganze Hintergrund blitzt grün/rot (Web Animations auf .bu-blitz, nicht blockierend), die nächste
   Aufgabe steht sofort da. Bei Fehler zeigt eine Pille kurz die Lösung, ohne anzuhalten. Am Brett nie a–h/1–8.
   Vor jeder Merk-Phase 600 ms Ruhe. Vorlesen (de-CH vor de-DE) als Knopf im Kopf; bei Zugfolge, Stellung nachbauen
   und Langer Partie heisst Vorlesen „nur hören“.

   Geschafft (Kritik-Runde 9.11.): zählt nur auf der OBERSTEN Stufe des Levels. 27 von 30 dort → vorläufig;
   an einem späteren Tag 9 von 10 dort → oranger Haken. Partie-Levels: nur eine BEENDETE Partie mit mind. 25 eigenen
   Zügen, Sieg oder Remis gegen mind. diese Stärke; Spicken-Levels höchstens 3 Blicke, Ohne-Levels kein Blick;
   Mattführung: Matt innerhalb der Zuggrenze. Keine Sperre.
   Der 30-Tage-Plan ist seit 10.11.2026 weg (Justin: „voll rausmachen“); die Liste zeigt „Als Nächstes“ am nächsten Level.
   Alte Felder heute/fertigeTage im Speicher bleiben unangetastet (werden nur nicht mehr gelesen).

   Speicher: localStorage 'jait.uebungen.v1' {v:2, start, sicht, seite, ton, heute:{iso, ids}, fertigeTage:{iso:1},
   l:{levelId:{stufe, rf, ff, letzte, fenster (letzte 30), oben (letzte 30 oben), best (Bestätigung), vorlaeufig,
   geschafft, laeufe:[{am,n,r,schnitt}], tage:{iso:sek}, partien:[beendete], beendet:{iso:1}}}}. Gesichert auch bei
   visibilitychange (hidden) und pagehide. Target liest/schreibt weiter 'jait.target.v1'
   (gleiches Format wie js/brett-target.js). Gesperrter Speicher = nur diese Sitzung.
   Bedienung: pointerdown (schnell), Mac-Tasten: Esc zurück · Leertaste Seite wechseln · ←/→ zwei Knöpfe · 1–4 Wahl ·
   0–9 Zahl · a–h + 1–8 Feld/Zug · K D T L S B (Weiss) / k d t l s b (Schwarz) / 0 leer · Enter Fertig/weiter ·
   Rücktaste löschen. Keine rAF-Schleife, nichts an :root, nur Klassen bu- (und vorhandene bt-).
   Globale: window.Chess (chess.js 1.4), LearnChessData (Puzzles), LearnChessBoard.glyph (Figuren, sonst Unicode).
   ============================================================ */
const BrettUebungen = (() => {
  const KEY = 'jait.uebungen.v1';
  const TKEY = 'jait.target.v1';
  const FL = 'abcdefgh';
  const FENSTER = 30, GESCHAFFT_MIN = 27, MIN_SPEICHERN = 5, LAEUFE_MAX = 30, TARGET_MAX = 60, ZIEL_SEK = 300;
  const PARTIE_SEK = 600, MIN_PARTIE_ZUEGE = 25, MAX_BLICKE = 3, PAUSE_MS = 600;
  const GRUEN = 'rgba(52, 199, 89, .62)', ROT = 'rgba(255, 59, 48, .58)';
  const DE = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' };
  const NAME = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
  const UC = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const ZURUECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg>';
  const PFEIL = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>';
  const HAKEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 6.8"/></svg>';
  const NB = ' ';

  /* ============================================================
     GEOMETRIE (reine Logik, auch für die Tests)
     ============================================================ */
  const fx = (s) => FL.indexOf(s[0]);
  const rx = (s) => Number(s[1]) - 1;
  const feld = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? FL[f] + (r + 1) : null);
  const ALLE = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) ALLE.push(FL[f] + (r + 1));
  const dunkel = (s) => (fx(s) + rx(s)) % 2 === 0;                 // a1 dunkel, h1 hell
  const cheb = (a, b) => Math.max(Math.abs(fx(a) - fx(b)), Math.abs(rx(a) - rx(b)));
  const aufDiag = (a, b) => a !== b && Math.abs(fx(a) - fx(b)) === Math.abs(rx(a) - rx(b));
  const SPR = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const hops = (s) => SPR.map(([a, b]) => feld(fx(s) + a, rx(s) + b)).filter(Boolean);
  const istHop = (a, b) => hops(a).indexOf(b) >= 0;
  function kBaum(a) {
    const d = { [a]: 0 }, von = {}, q = [a];
    while (q.length) { const c = q.shift(); for (const h of hops(c)) if (d[h] === undefined) { d[h] = d[c] + 1; von[h] = c; q.push(h); } }
    return { d, von };
  }
  const kdist = (a, b) => kBaum(a).d[b];
  function kWeg(a, b) { const { von } = kBaum(a); const w = [b]; while (w[0] !== a) w.unshift(von[w[0]]); return w.slice(1); }
  const RICHT = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  RICHT.q = RICHT.r.concat(RICHT.b);
  /* Felder, die Figur t auf s erreicht. besetzt = Set der Felder mit Figuren.
     mitTreffer: das erste besetzte Feld zählt mit (Angriff); sonst nicht (eigene Figur im Weg). */
  function ziele(t, s, besetzt, mitTreffer) {
    const B = besetzt || new Set();
    if (t === 'n') return hops(s).filter((x) => mitTreffer || !B.has(x));
    if (t === 'k') return ALLE.filter((x) => cheb(x, s) === 1 && (mitTreffer || !B.has(x)));
    const o = [];
    for (const [a, b] of RICHT[t]) {
      let f = fx(s) + a, r = rx(s) + b;
      while (feld(f, r)) { const x = feld(f, r); if (B.has(x)) { if (mitTreffer) o.push(x); break; } o.push(x); f += a; r += b; }
    }
    return o;
  }
  const bauernAngriff = (s, c) => [-1, 1].map((d) => feld(fx(s) + d, rx(s) + (c === 'w' ? 1 : -1))).filter(Boolean);
  function dazwischen(a, b) {
    const sf = Math.sign(fx(b) - fx(a)), sr = Math.sign(rx(b) - rx(a)), o = [];
    let f = fx(a) + sf, r = rx(a) + sr;
    while (feld(f, r) && feld(f, r) !== b) { o.push(feld(f, r)); f += sf; r += sr; }
    return o;
  }

  /* ---------- Zufall ---------- */
  const zint = (rnd, n) => Math.floor(rnd() * n);
  const zwahl = (rnd, a) => a[zint(rnd, a.length)];
  const zbereich = (rnd, lo, hi) => lo + zint(rnd, hi - lo + 1);
  const zfeld = (rnd) => ALLE[zint(rnd, 64)];
  function mischen(rnd, a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = zint(rnd, i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  function seed(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- Schach-Helfer ---------- */
  const CH = () => (typeof window !== 'undefined' && window.Chess) || null;
  const LCD = () => (typeof LearnChessData !== 'undefined' ? LearnChessData : (typeof window !== 'undefined' && window.LearnChessData) || null);
  function neu(fen) { const C = CH(); if (!C) return null; try { return fen ? new C(fen) : new C(); } catch (e) { return null; } }
  const sanDe = (s) => String(s).replace(/O-O-O/g, '0-0-0').replace(/O-O/g, '0-0').replace(/[KQRBN]/g, (c) => ({ K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' }[c]));
  const zugText = (i, san) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${NB}${sanDe(san)}`;
  /* Zugliste ab Halbzug ab (Nummern nur vor Weiss-Zügen und vor dem ersten gezeigten Schwarz-Zug) */
  function zugListe(sans, ab) {
    const a = ab || 0;
    return sans.slice(a).map((s, j) => { const i = a + j; return i % 2 === 0 || j === 0 ? zugText(i, s) : sanDe(s); }).join(' ');
  }
  function fenMap(fen) {
    const m = {};
    fen.split(' ')[0].split('/').forEach((zeile, i) => {
      let f = 0;
      for (const ch of zeile) {
        if (/\d/.test(ch)) f += Number(ch);
        else { m[FL[f] + (8 - i)] = { t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b' }; f++; }
      }
    });
    return m;
  }
  function mapFen(m, zug) {
    const zeilen = [];
    for (let r = 8; r >= 1; r--) {
      let z = '', leer = 0;
      for (let f = 0; f < 8; f++) {
        const p = m[FL[f] + r];
        if (!p) { leer++; continue; }
        if (leer) { z += leer; leer = 0; }
        z += p.c === 'w' ? p.t.toUpperCase() : p.t;
      }
      zeilen.push(z + (leer || ''));
    }
    return `${zeilen.join('/')} ${zug} - - 0 1`;
  }
  const figurenZahl = (fen) => Object.keys(fenMap(fen)).length;
  /* legal = chess.js nimmt sie an UND die Seite, die nicht am Zug ist, steht nicht im Schach */
  function legal(fen) {
    const c = neu(fen);
    if (!c) return false;
    const t = fen.split(' ');
    const anders = neu(`${t[0]} ${t[1] === 'w' ? 'b' : 'w'} - - 0 1`);
    if (!anders || anders.inCheck()) return false;
    const m = fenMap(fen);
    return !Object.keys(m).some((s) => m[s].t === 'p' && (s[1] === '1' || s[1] === '8'));
  }
  function spiegeln(fen) {                         // Farben tauschen, Brett spiegeln: Weiss-Aufgabe wird Schwarz-Aufgabe
    const m = fenMap(fen), n = {};
    Object.keys(m).forEach((s) => { n[s[0] + (9 - Number(s[1]))] = { t: m[s].t, c: m[s].c === 'w' ? 'b' : 'w' }; });
    return mapFen(n, fen.split(' ')[1] === 'w' ? 'b' : 'w');
  }
  const ORD = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
  function figurenListe(fen) {
    const m = fenMap(fen);
    return ['w', 'b'].map((c) => {
      const xs = Object.keys(m).filter((s) => m[s].c === c)
        .sort((a, b) => ORD[m[a].t] - ORD[m[b].t] || fx(a) - fx(b) || rx(a) - rx(b));
      return [c === 'w' ? 'Weiss' : 'Schwarz', xs.map((s) => DE[m[s].t] + s).join(' ')];
    });
  }
  const figurWort = (c, t) => {
    const adj = c === 'w' ? 'weiss' : 'schwarz';
    return `${t === 'q' ? 'die' : 'der'} ${adj}e ${NAME[t]}`;
  };
  const code = (p) => (p ? (p.c === 'w' ? (DE[p.t] || 'B') : (DE[p.t] || 'B').toLowerCase()) : '');
  const codeText = (k) => {
    if (!k) return 'leer';
    const c = k === k.toUpperCase() ? 'weiss' : 'schwarz', t = { K: 'k', D: 'q', T: 'r', L: 'b', S: 'n', B: 'p' }[k.toUpperCase()];
    return `${t === 'q' ? 'eine' : 'ein'} ${c}${t === 'q' ? 'e' : 'er'} ${NAME[t]}`;
  };

  /* Zufällige, legale Stellung. weiss/schwarz = Figurenarten ausser König. */
  function zufallsStellung(rnd, weiss, schwarz, o) {
    o = o || {};
    for (let v = 0; v < 400; v++) {
      const m = {};
      const wk = o.wk || zfeld(rnd);
      let bk = o.bk || zfeld(rnd);
      if (cheb(wk, bk) < 2) continue;
      m[wk] = { t: 'k', c: 'w' }; m[bk] = { t: 'k', c: 'b' };
      let ok = true;
      for (const [c, liste] of [['w', weiss], ['b', schwarz]]) {
        for (const t of liste) {
          let s = null;
          for (let i = 0; i < 60 && !s; i++) {
            const x = zfeld(rnd);
            if (m[x]) continue;
            if (t === 'p' && (x[1] === '1' || x[1] === '8')) continue;
            if (t === 'p' && ((c === 'w' && x[1] === '7') || (c === 'b' && x[1] === '2')) && rnd() < 0.8) continue;
            s = x;
          }
          if (!s) { ok = false; break; }
          m[s] = { t, c };
        }
      }
      if (!ok) continue;
      const fen = mapFen(m, o.zug || 'w');
      if (legal(fen)) return fen;
    }
    return null;
  }

  /* ============================================================
     ERÖFFNUNGEN — Hauptlinien (SAN englisch intern, Anzeige deutsch). Im Test mit chess.js nachgespielt.
     ============================================================ */
  const LINIEN = [
    ['Italienisch', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5'],
    ['Evansgambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O Nge7 cxd4 d5 exd5 Nxd5'],
    ['Zweispringerspiel', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5'],
    ['Spanisch, geschlossen', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7'],
    ['Spanisch, Berliner Verteidigung', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8'],
    ['Schottisch', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6'],
    ['Russisch (Petroff)', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4 Nb4'],
    ['Philidor-Verteidigung', 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O Re1 c6'],
    ['Königsgambit', 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6 Bc4 d5 exd5 Bd6 d4'],
    ['Wiener Partie', 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5'],
    ['Sizilianisch, Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7'],
    ['Sizilianisch, Drachen', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8'],
    ['Sizilianisch, Sweschnikow', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6 Nd5 f5'],
    ['Sizilianisch, Alapin', 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 Bc4 Nb6 Bb3 d5 exd6 Qxd6 O-O Be6'],
    ['Französisch, Winawer', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4'],
    ['Französisch, Tarrasch', 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6 exf6 Nxf6'],
    ['Französisch, Vorstoss', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4 Nbd2 Na5'],
    ['Caro-Kann, klassisch', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6'],
    ['Caro-Kann, Vorstoss', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7 O-O Ne7'],
    ['Skandinavisch', 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6'],
    ['Pirc, Österreichischer Angriff', 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6 O-O c5 d5'],
    ['Aljechin-Verteidigung', 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7 c4 Nb6'],
    ['Damengambit abgelehnt', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5'],
    ['Damengambit angenommen', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 dxc5 Bxc5 Qxd8+ Kxd8'],
    ['Slawisch', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O Nbd7 Qe2 Bg6'],
    ['Londoner System', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3'],
    ['Königsindisch', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7'],
    ['Grünfeld-Indisch', 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Be3 Qa5 Qd2 O-O Rc1'],
    ['Nimzoindisch', 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6 Bg5 Bb7 f3 h6 Bh4 d5'],
    ['Damenindisch', 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7 Bg2 c6 Bc3 d5'],
    ['Katalanisch', 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7'],
    ['Moderne Benoni', 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O'],
    ['Holländisch, Leningrader', 'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6 Nc3 Qe8 d5'],
    ['Englisch', 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O'],
  ].map(([name, z]) => ({ name, zuege: z.split(' ') }));
  const linieUci = new Map();                     // name → [{uci, san, from, to}] (einmal nachgespielt)
  function linieZuege(L) {
    if (linieUci.has(L.name)) return linieUci.get(L.name);
    const c = neu();
    const o = [];
    if (c) {
      for (const s of L.zuege) {
        let m = null;
        try { m = c.move(s); } catch (e) { m = null; }
        if (!m) break;
        o.push({ uci: m.from + m.to + (m.promotion || ''), san: m.san, from: m.from, to: m.to });
      }
    }
    linieUci.set(L.name, o);
    return o;
  }
  const gemeinsam = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
  /* Kennzug: ab so vielen Halbzügen ist die Linie von jeder anderen unterscheidbar (Eröffnung erkennen zeigt nie weniger) */
  LINIEN.forEach((L) => { L.kenn = 1 + Math.max(...LINIEN.filter((x) => x !== L).map((x) => gemeinsam(x.zuege, L.zuege))); });

  /* Meisterpartien für „Lange Partie“ (im Test mit chess.js nachgespielt) */
  const PARTIEN = [
    ['Morphy gegen Herzog Karl und Graf Isouard, Paris 1858', 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'],
    ['Anderssen gegen Kieseritzky, London 1851', 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#'],
    ['Anderssen gegen Dufresne, Berlin 1852', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#'],
    ['Réti gegen Tartakower, Wien 1910', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#'],
    ['D. Byrne gegen Fischer, New York 1956', 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6'],
    ['Ed. Lasker gegen Thomas, London 1912', 'd4 e6 Nf3 f5 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+ Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#'],
    ['Lewitzki gegen Marshall, Breslau 1912', 'd4 e6 e4 d5 Nc3 c5 Nf3 Nc6 exd5 exd5 Be2 Nf6 O-O Be7 Bg5 O-O dxc5 Be6 Nd4 Bxc5 Nxe6 fxe6 Bg4 Qd6 Bh3 Rae8 Qd2 Bb4 Bxf6 Rxf6 Rad1 Qc5 Qe2 Bxc3 bxc3 Qxc3 Rxd5 Nd4 Qh5 Ref8 Re5 Rh6 Qg5 Rxh3 Rc5 Qg3'],
    ['Rotlewi gegen Rubinstein, Lodz 1907', 'd4 d5 Nf3 e6 e3 c5 c4 Nc6 Nc3 Nf6 dxc5 Bxc5 a3 a6 b4 Bd6 Bb2 O-O Qd2 Qe7 Bd3 dxc4 Bxc4 b5 Bd3 Rd8 Qe2 Bb7 O-O Ne5 Nxe5 Bxe5 f4 Bc7 e4 Rac8 e5 Bb6+ Kh1 Ng4 Be4 Qh4 g3 Rxc3 gxh4 Rd2 Qxd2 Bxe4+ Qg2 Rh3'],
  ].map(([name, z]) => ({ name, zuege: z.split(' ') }));

  /* Eigene Blind-Taktiken und Matt-in-2 (offline erzeugt mit einer 0x88-Suche, 3–4 Halbzüge + Schlagabtausch:
     genau ein Zug gewinnt mind. 2 Bauerneinheiten, kein zweiter mehr als ½). Format „Brett Seite Zug“, | getrennt. */
  const TAKTIK_ROH = [
    'r1bqkb1r/p1pp1p1p/1p2pnp1/n7/1BPP4/4PNP1/PPQ1KP1P/RN3B1R b f8b4|rn1q1rk1/1p2bppp/p2p4/4p3/4P1n1/1PN1BP2/1PPQ2PP/2KR1B1R w f3g4|r3k2r/p1p1qpbp/2p3p1/4pb2/1Pn5/3PP1P1/P2Q1P1P/RNBRN1K1 w d3c4|r1q1kbnr/p3pp2/1pp3bp/8/3P4/2P2N2/PP2QPPR/1RB1KB2 b g6b1|3kb3/b1p3pB/8/2B1P3/5P1p/1PKP4/8/8 b a7c5|1r5k/p2r1pp1/6np/1B1p4/1P3P2/P1R1P1P1/1KQ4P/7b b b8b5',
    'r1bq1br1/p1ppkp2/2p3p1/4N2p/1PnPp3/P6P/1BP2PP1/RN1Q1RK1 w e5c4|r3kb1r/1pqbpppp/n1p2n1B/p7/3P4/2NB1N2/PPP1QPPP/R4K1R b g7h6|8/3k4/p1p1B3/8/1P6/4b3/1K6/1B4b1 b d7e6|r1bqkb1r/pp3ppp/8/3pp3/2n2B2/1QP5/PP2NPPP/RN2K2R b e5f4|r1bqr1k1/ppp1npbp/3pn1p1/3P4/2P1PRP1/8/PP2B2P/RNBQN1K1 w d5e6|r3kr2/pbp2ppp/1pp5/n3P3/Pb6/1P3N2/R1PB1PPP/1N3R1K w d2b4',
    '8/5k2/1B6/8/K2bp3/8/8/8 b d4b6|rnbqk2r/pp3pp1/4p3/2bpP2p/8/Q2P1N2/PP3PPP/R1B1K1NR b c5a3|r2q1k1r/ppp2ppp/2n2n2/b2p1b2/3PP3/2BB1N2/PP2QPPP/RN2K2R w e4f5|4r1k1/8/p3R3/8/8/4P3/2K5/8 w e6e8|2rq1rk1/4pp1p/ppbp3b/6p1/4BPP1/5N2/PPPQN2P/2K1R2R b c6e4|1rk2b2/p6r/1p1q2p1/2p2n1p/P3PPpP/3P4/1P1BQ3/R1K3NR w e4f5',
    'rnbq3r/pp2kp1p/3p1npb/2pP4/4P3/2N1BN2/PP2BPPP/R2QK2R w e3h6|4k1n1/p7/3p1p1p/P1p2P2/R1P3Pb/1P3b1P/1K6/6N1 w g1f3|rn2kb2/pp3q1r/3p1B2/2pP2pp/8/PP2PNPb/4KPBP/R3Q2R b h3g2|r1b1kr2/1pqnppbp/p2p1np1/1N6/4P3/P3BP1P/NPP3P1/R2QKB1R b a6b5|rn2kbnr/1p2pp1p/p1p1b1p1/q7/2BP4/2N1QN2/PPPB1PPP/R3K2R b e6c4|rnqbk2r/7p/1p1PBpp1/p3p2P/Pn1p4/N4P1R/1PPK1P2/R1B4Q b c8e6',
    'r1bq4/p1p2k2/2p2pr1/n2p2pp/PP1P4/1Q4P1/2P2P1P/RNB3RK w b4a5|r2qkb1r/p5pp/2p2p2/nB1np3/8/7P/PPPP1P1P/RNBQK2R b c6b5|rq2kbnr/pp1n1pp1/2p1p2p/7P/3P4/3Q1PN1/PPPN2P1/R1B1K2R b b8g3|8/6N1/2k3Nn/8/n7/7K/8/1r2R3 b b1e1|r3r3/p2k3p/2p2p2/3p4/P1p2P2/6KP/1PR2P2/4R3 b e8e1|rn1q1rk1/ppp3b1/5ppp/4p1n1/2Pp1P2/8/PP1NQ1PP/R1B1KRN1 w f4g5',
    'r2qk2r/1pp2p1p/pnnPp3/4P1pb/8/3B4/PPP1QPPP/RNB1R2K b h5e2|r4r2/4b3/4p1B1/3p2P1/knp4P/P3BP1R/4K3/6N1 w a3b4|rq2k1nr/pp3pp1/4p2p/4n3/2Q5/4PN2/PPb3PP/RN2KBR1 b e5c4|r1bqkbnr/p1pp1ppp/2p5/6B1/4P3/8/PPP2PPP/RN1QKB1R w g5d8|1k6/r7/p5p1/P1p1PR2/b1Bp4/P7/1P6/4K3 b g6f5|2b1r3/2p2p1r/1k3p2/6b1/p3B3/P2N4/1P5P/RN3K1R b e8e4',
    '2r4r/1p1b4/2p3kp/p3pp2/P6P/N5P1/n1BP1P2/2R2K1R b a2c1|3N1Bn1/4n2k/8/7N/8/5r2/3K4/1b5R w h5f4|rnbqkb1r/pQ3ppn/4p2p/2pp4/2PP1P2/4P1P1/PP4BP/RNB2KNR b c8b7|B2k4/7p/2p2pP1/1P6/5pP1/8/3K4/4b3 w d2e1|r1q2rk1/n2bbppp/p2p4/3np1N1/1pp1P3/1PPP2PP/P1B2P1K/RNBQR3 w e4d5|4r3/p5b1/1p1krp2/3p3P/1P5P/P4P2/8/1R1K1BR1 w g1g7',
    'r2k2n1/pb3qpr/1p2p3/1P1pPp1p/3P1P1N/1nN3PP/Pb1B2BQ/3KR2R w a2b3|rnbq1rk1/pppp1ppp/4pn2/8/1bPP4/P1N5/1PQ1PPPP/R1BK1BNR w a3b4|r1b1k2r/1p1n1ppp/p1p1B3/8/3P3P/4PNP1/PP1K1P2/R6R b f7e6|r1bq1rk1/pp1n1pp1/1bp2n1p/3Np3/4P3/1B3N1P/PPP2PP1/1RBQR1K1 b c6d5|r7/p1B2kb1/2p2pp1/1r5p/P2P4/4K1P1/5P1P/4R2R w a4b5|8/3k4/8/4B2p/8/6b1/8/1K6 b g3e5',
    'r3r2k/pb1pqp1p/npp1pnp1/6B1/P1PP2P1/Q4P1B/1P1KP2P/R5NR w a3e7|1rb2k1r/pp1q2b1/1n2p1n1/3p2Np/3P1P2/6P1/PPB1N2P/R1BQK2R w c2g6|r2qk2r/pp1n1pp1/4pn1p/1N3b2/PbBp4/1P2PN2/3Q1PPP/R1B1R1K1 w d2b4|rnbq1rk1/1pp1bppp/p3p3/2n5/2QP4/N4NP1/PP2PPBP/R1B2RK1 w d4c5|1r3br1/1p2pqpn/Q1p1p1k1/N6p/PP1PN3/6P1/2P2P1P/1R2KR2 b b7a6|2r1k1nr/q2n2p1/1pp2bbp/pN1Ppp2/P1P4P/3Q1PP1/1P1N3R/R1B1KB2 b c6b5',
    'rn1q2k1/1p4pr/pnpbpp2/4N3/2PP4/1P2B3/P3QPPP/R4RK1 b f6e5|rn3q2/4rkb1/1p2p1p1/pb2Pp1p/3P3P/3B2P1/P2B1P2/R2Q1KNR b b5d3|r1bq1rk1/pppnppbp/3p1np1/4N3/1P1PPP2/2N5/P1P3PP/R1BQKB1R b d6e5|r3kbnr/1pqn2p1/p1p1p3/3pPp1p/2NP1B1P/2P5/PP3PP1/R2QKB1R b d5c4|rn2kb2/1pq1pppr/p1p4p/4P3/7P/N2Q1P2/PPP2P2/R1B1K2R w d3h7|1rbq1rk1/pp1nbppp/3p4/1PpP2B1/2Bp4/5N2/P1P2PPP/R2Q1RK1 b e7g5',
    '1n3bnr/r2qkppp/1pp1p3/p1NpP3/P2P3P/4Q1P1/1PP2P2/R1B1KB1R b b6c5|rn2k1nr/2q3p1/2p1p2p/ppb2p1P/8/2PQB1N1/PP1K1PPR/1R3B2 w e3c5|rnb2rk1/pppppq1p/5npb/2P2pB1/3P4/N4NPP/PP2PPB1/R2Q1RK1 w g5h6|1q3r2/4k2p/r1np2p1/pp1P1p1n/B1Q2PbP/2R5/PP4P1/NN2KR2 b b5c4|8/1r1b1k2/7p/1pp1R3/5P2/5P1P/2r2B1K/7R b c2f2|7k/n3N3/8/1p4N1/8/8/4n3/5K2 w f1e2',
    'r1bkq2r/pp4bp/B1n1p1p1/4Pp2/Q7/1Rp2N2/P3KPPP/2B4R b b7a6|rn5r/p2pkp2/2p1pn1p/1b4p1/3PN1P1/4P2B/1R3P1P/1N2K2R b f6e4|r1bqk2r/p1pp1ppp/1p6/3Pn3/2B1n3/2N5/PP1N1PPP/R2Q1K1R b e4d2|r2qkb1r/pp1n1ppp/2p1pn2/3pPb2/3P4/5N2/PPPNBPPP/R1BQK2R w e5f6|2r2kn1/pp3r2/7p/P1p2p1P/2P3p1/2R2NP1/5P2/3KR3 b g4f3|4k3/p7/2p5/p2n4/P7/1r1PB2P/4B1K1/8 b d5e3',
    'r3qrk1/2p2p2/bpn1p3/p3Q2p/3P3P/P4PK1/4P1P1/R4BNR b c6e5|rnb1kb1r/pp1p1ppp/8/q1pn4/8/2N1B3/PP2PPPP/R2QKBNR w d1d5|rnq1k2r/pppnbpp1/3Pp3/7p/2PP1P2/P7/1P1Qb1PP/RNB1NRK1 b e2f1|r1b1kb1r/ppp2ppp/1nn5/3qp3/8/2N1PNP1/PP1P1PBP/R1BQ1RK1 w c3d5|rnbqk2r/1ppp3p/p1n4b/4N1B1/4p2P/P2P1PpK/1PP1B3/RN1Q3R b h6g5|rn1qkbnr/pp2pp1p/2p3p1/3P4/4b3/6N1/PPP2PPP/R1BQKBNR w g3e4',
    '1k4N1/4r2n/8/8/2p5/8/8/1K5R w g8e7|3rkbnr/1p1b3p/p1q1p3/n1PpPpp1/3P2B1/P1P4P/2QN1PPN/R1B1K1R1 b f5g4|n7/3k4/4p3/8/P1K5/6nN/4N3/8 b g3e2|r1b3r1/p7/4p3/p1kpK3/8/5PR1/2P2RP1/6N1 w g3g8|7k/8/8/8/4P2p/1r3R2/7K/8 b b3f3|2kN1n2/6r1/7p/6bp/1P2Rp2/8/3R1N1P/5Kn1 b g5d8',
    'r1bk1b1r/1pp2ppp/2p5/p3Pn2/7N/2P5/PP3PPP/RNB2RK1 b f5h4|8/1r6/1p6/4k2n/4N3/8/R7/4K3 b e5e4|r4k2/7p/6p1/P2P4/8/P4PP1/4r3/3R1K2 w f1e2|rnbq2kr/pp3p2/2p2p1p/3p4/1Q1PN3/2P5/P3PPPP/R3KB1R b d5e4|2nb1r2/1bpq1pk1/3p2p1/1P1Qp2p/1PP5/5P2/3P2PP/1NB1RK2 b b7d5|1r1k3r/1pp3p1/2p1bp1p/p3Pn2/P2bNB2/1PP3P1/5PKP/RN3R2 w c3d4',
    'r1b2b1r/2pkqppp/p1n5/1p1p4/3P3P/NPn2N2/PBP1QPP1/R3KB1R b c3e2|r1bqkr2/ppp1bppp/1nn5/4p3/8/2N3PB/PP1PPP1P/R1BQNRK1 b c8h3|6k1/p2rR1N1/8/1P6/8/1K6/3P4/4n3 b d7e7|1r6/1kpr4/p4p2/1pP4p/8/P1PRBP1K/6P1/1N6 w d3d7|r2k1bnr/pp2qpp1/4p2p/2n4P/8/1Q4N1/PPPN1PP1/R1B1K2R b c5b3|rn1Bkb1r/6pp/3P1p2/p6n/N3p3/P1P3P1/1P3P1P/R2RK3 b e8d8',
    'r1bq1rnk/7p/p1npp3/5p2/3P1P2/1p2BNPP/4P3/R1QK1BR1 w c1c6|4k3/2B4p/8/2P3p1/1P2P3/8/6K1/5b2 w g2f1|r1bqk1nr/pp3ppp/2n1p3/2ppP1B1/3P4/P1P5/2P2PPP/R2QKBNR b d8g5|r1bqk2r/pp1pbppp/2n2n2/2pP4/N7/8/PP2PPPP/R1BQKBNR w d5c6|r1bqk2r/p4pp1/2pb1n1p/4p3/P1n5/5N2/1PPPBPPP/RNBQK2R w e2c4|2b2k2/6pr/ppp2n2/7p/PP2rp1P/2PN4/1B2R1KP/2R5 b e4e2',
    '2b1qrk1/r3bp1p/1p3Bp1/pNp3P1/P2Q4/1P1p1B2/2P2P1P/R3R1K1 b c5d4|1rb3k1/p2r1p2/1n2pp2/1P4N1/2pp1P2/P7/4P1PP/2RK1B1R b f6g5|r1b1k2r/1ppq1pbp/1n1p1np1/pN4N1/P1BPPB2/7P/RPP3PR/3QK3 b b6c4|rnbq2kb/pppr3p/3pp1p1/Q2n1p2/2PP1B2/5NP1/PP2PPBP/RN3RK1 w c4d5|rnbq1rk1/1pppp1bp/5npB/p4p2/3P4/5NP1/PPP1PPBP/RN1QR1K1 b g7h6|8/2pk4/1p6/p7/P1P2bP1/2PK4/8/2R5 b f4c1',
    'rn1k4/p3bppr/1p2p3/5qPp/3pN3/P2K1N1P/1P3P2/RQB4R b f5f3|1k3b2/R7/3b4/2B1n3/1r4p1/2N5/2K5/2B5 b d6c5|rnbq1rk1/ppp2ppp/4pb2/3p4/2PPN3/4P3/PP3PPP/R2QKBNR b d5e4|rnb1kb1r/pppp1p1p/5q2/8/2B1npNP/8/PPPP2P1/RNBQK2R w g4f6|1nq3r1/3bk3/2p1p1p1/pP1B4/6P1/N1Q5/5P2/4R1K1 b c6d5|rn1qkb1r/pp2pppp/3p1n2/8/b2NP3/2N5/PPP1BPPP/R1BQK2R w c3a4',
    'rn2qb1r/pp1kpppp/2p1bn1B/8/PPpP4/R1N2NP1/4PP1P/3QKB1R b g7h6|k4N2/q7/8/8/8/1K6/6n1/5Q2 w f1g2|rn1qkb1r/ppp1pppp/8/3np3/3P2bN/1P6/P1P2PPP/RNBQKB1R b g4d1|2R5/5p1k/5P1r/p3PK2/8/r1P5/8/R7 b a3a1|r2qkb1r/pp1nnppp/4p3/1BPpP3/3B4/5b2/PPP2PPP/RN1Q2RK b f3d1|rnbqkb1r/pp3ppp/3p4/2pP2B1/6n1/2N5/PP2PPPP/R2QKBNR b d8g5',
    '8/8/Rp2k2p/5p2/1P5p/3Kb3/1P6/8 w d3e3|r2k4/p1pnq3/2n5/1P1QNP1r/b7/P7/3N4/1R2KBR1 b e7e5|r2q1rk1/pppbppbp/n2p1np1/8/N2PPP2/3B1N2/PPPK2PP/R1BQ3R b d7a4|r4bnr/1pk1q3/p1np1p1p/4p1p1/2P1P3/1N2B1Pb/PP1KNP1P/RQ3BR1 w f1h3|4r2q/pp5k/1n2R3/b2p2p1/1p1P4/2P1Q1PP/PBP1K3/1R6 w e6e8|6kr/8/8/7p/r6B/3R4/1R5K/8 b a4h4',
    '2rk2r1/5p2/pp3q1p/6p1/b1PpP3/3B1P2/P1Q2K1P/R6R b a4c2|8/n1r5/8/8/8/2k1P3/2P1R3/4K1Rr b h1g1|rn1qk2r/pb1p1ppp/2p1pn2/1Pb5/3P3N/1PB3P1/P2NPP1P/R2QKB1R w d4c5|rnbqk1nr/p4ppp/1p2p3/3pP3/2BP1P2/P1P5/2PB2PP/R2QK1NR b d5c4|7k/8/8/4p1P1/1P6/1R6/8/K2b4 b d1b3|rn2kb1r/ppBbpppp/2p5/q7/P1BP2nP/2N2N2/1PP2PP1/R2QK1R1 b a5c7',
    'r1bq1r1k/2p2pbp/n2pp1p1/p3P3/2BP1P1P/P1N1nN2/1PP3P1/R1BQK1R1 w c1e3|3k3r/rp2n1pp/2p2p2/p1P1P3/P3PP2/3B1Pn1/R6P/2BK3R w h2g3|1n1q3r/2Q2k2/rp3npp/p3Pp2/4b3/P7/1PPB1PBP/R3K1R1 b d8c7|8/3k4/5bR1/1p6/8/8/4K3/8 w g6f6|rn1qk1r1/ppp1ppbp/3p1np1/5b2/3PPP2/2N2N2/PPPK2PP/R1BQ1B1R w e4f5|r1b1k1n1/ppQ4r/8/5pqp/P7/2PKP3/6P1/RN3B1R w c7h7',
    '1n6/3p4/4rk2/1rP1Rp1p/N7/1P4P1/P3RK2/8 b e6e5|k7/8/8/p7/8/8/2R5/n5K1 b a1c2|1nb1kbr1/rpqn1ppp/3p4/p3p3/4P2P/4B3/PPPN1PP1/RNQ1KB1R w e3a7|3nr2r/p2b1nk1/1p2p3/3p2Bp/P2P4/6P1/RP2NRKP/1B6 b f7g5',
  ].join('|');
  const MATT2_ROH = [
    '7k/b1r5/8/2Q5/8/3K1B2/5P2/8 w c5f8|4R2Q/2nn1k2/8/5P2/8/8/7P/4K3 w h8h5,h8g8|1k6/5R2/3Rb3/8/P7/2P5/8/7K w d6e6|k7/p7/1RK1prr1/5p2/8/8/6Q1/8 w c6c7|2k5/8/1K5Q/8/2P5/8/8/8 w h6d2|6kb/1R6/5nK1/P3P3/8/8/6N1/8 w b7b8',
    '6k1/8/5Q2/1PKp4/3N4/8/8/8 w d4e6,d4f5|k7/n1B5/Kb3R2/8/8/8/8/8 w f6f8|4k3/Np2ppb1/8/7p/PP6/6q1/1R2KPrn/1Q1R4 b g2f2,g3f2|5k2/p2Q1p2/3r1B2/2P5/8/8/2K2P2/8 w d7c8|k7/p7/K6N/3p3B/8/8/8/R7 w a1b1|rnb5/p4p1r/1pP3kp/4P1b1/2Bp4/q4PR1/1PPQNK2/1RB5 w g3g5',
    '6k1/2p5/6p1/6K1/8/2P2R2/P7/4R3 w g5h6,g5g6|8/4k3/R7/4p3/8/8/1KQ5/8 w c2h7,c2c7',
  ].join('|');

  /* ============================================================
     ÜBUNGEN — Erzeuger: (stufe 1–5, rnd, ctx{sicht, seite}) → Aufgabe
     Aufgabe {key, zeigen?:{art:'folge'|'stellung', …}, fragen:[Frage], daten}
     Frage {art: feld|felder|weg|zwei|wahl|name|zahl|figur|zug, soll, frage, gross, zusatz, liste, optionen, bereich,
            brett:{sicht, fen?, mark?}, verbergen?, start/ziel/min (weg), loesung, zeig}
     ============================================================ */
  const JN = ['Ja', 'Nein'];
  const hd = (s) => (dunkel(s) ? 'dunkel' : 'hell');
  const plural = (n, e, m) => `${n}${NB}${n === 1 ? e : m}`;

  const GEN = {};

  GEN.target = (s, rnd, ctx) => {
    const f = zfeld(rnd);
    return { key: f, fragen: [{ art: 'feld', gross: f, soll: f, brett: { sicht: ctx.sicht }, loesung: '', zeig: [f] }], daten: { f } };
  };

  GEN.farbe = (s, rnd) => {
    if (s <= 2) {
      const f = zfeld(rnd);
      return { key: f, daten: { f }, fragen: [{ art: 'zwei', gross: f, frage: 'Hell oder dunkel?', optionen: ['Hell', 'Dunkel'],
        soll: dunkel(f) ? 1 : 0, loesung: `${f} ist ${hd(f)}` }] };
    }
    const a = zfeld(rnd);
    const gleich = rnd() < 0.5;
    let b;
    do { b = zfeld(rnd); } while (b === a || (dunkel(a) === dunkel(b)) !== gleich);
    return { key: a + b, daten: { a, b }, fragen: [{ art: 'zwei', gross: `${a} · ${b}`, frage: 'Gleiche Farbe?', optionen: JN,
      soll: gleich ? 0 : 1, loesung: `${a} ${hd(a)}, ${b} ${hd(b)}` }] };
  };

  GEN.feldname = (s, rnd, ctx) => {
    const rand = (x) => Math.min(fx(x), 7 - fx(x), rx(x), 7 - rx(x));
    const pool = ALLE.filter((x) => (s === 1 ? rand(x) === 0 : s === 2 ? rand(x) <= 1 : true));
    const f = zwahl(rnd, pool);
    return { key: f, daten: { f }, fragen: [{ art: 'name', frage: s >= 4 ? 'Welches Feld hat geleuchtet?' : 'Welches Feld leuchtet?', soll: f,
      brett: { sicht: ctx.sicht, mark: [f] }, verbergen: s === 4 ? 1500 : s >= 5 ? 700 : 0, loesung: `Das war ${f}` }] };
  };

  GEN.diagonale = (s, rnd) => {
    const ja = rnd() < 0.5;
    for (;;) {
      const a = zfeld(rnd);
      let kand;
      if (ja) {
        const [lo, hi] = s === 1 ? [1, 2] : s === 2 ? [2, 4] : [3, 7];
        kand = ALLE.filter((x) => aufDiag(a, x) && cheb(a, x) >= lo && cheb(a, x) <= hi);
      } else if (s === 1) {
        kand = ALLE.filter((x) => x !== a && !aufDiag(a, x) && cheb(a, x) <= 3);
      } else if (s === 2) {
        kand = ALLE.filter((x) => x !== a && !aufDiag(a, x) && dunkel(x) === dunkel(a) && cheb(a, x) >= 2 && cheb(a, x) <= 5);
      } else {
        kand = ALLE.filter((x) => x !== a && !aufDiag(a, x) && dunkel(x) === dunkel(a) && cheb(a, x) >= 3
          && Math.abs(Math.abs(fx(a) - fx(x)) - Math.abs(rx(a) - rx(x))) === 2);
      }
      if (!kand.length) continue;
      const b = zwahl(rnd, kand);
      return { key: a + b, daten: { a, b }, fragen: [{ art: 'zwei', gross: `${a} · ${b}`, frage: 'Auf einer Diagonale?', optionen: JN,
        soll: ja ? 0 : 1, loesung: ja ? `Ja: ${[a].concat(dazwischen(a, b), [b]).join(' ')}` : `Nein, ${a} und ${b} liegen nicht auf einer Diagonale` }] };
    }
  };

  /* Bildschirm-Richtung (rechts = +x, oben = +y) aus Sicht des Nutzers */
  const RTEXT = { '0,1': 'nach oben', '0,-1': 'nach unten', '1,0': 'nach rechts', '-1,0': 'nach links',
    '1,1': 'nach rechts oben', '-1,1': 'nach links oben', '1,-1': 'nach rechts unten', '-1,-1': 'nach links unten' };
  GEN.spaziergang = (s, rnd, ctx) => {
    const sicht = ctx.sicht === 'b' ? 'b' : 'w', k = sicht === 'b' ? -1 : 1;
    const segs = s >= 5 ? 3 : s === 4 ? 2 : 1;
    const maxN = s === 1 ? 3 : s === 2 ? 4 : s === 3 ? 6 : 4;
    const dirs = Object.keys(RTEXT).map((t) => t.split(',').map(Number)).filter(([x, y]) => (s === 1 ? x === 0 || y === 0 : true));
    for (;;) {
      const start = zfeld(rnd);
      let p = start, ok = true, letzte = null;
      const schritte = [];
      for (let i = 0; i < segs && ok; i++) {
        const moegl = [];
        for (const [sx, sy] of dirs) {
          if (letzte && ((sx === -letzte[0] && sy === -letzte[1]) || (sx === letzte[0] && sy === letzte[1]))) continue;
          for (let n = 1; n <= maxN; n++) if (feld(fx(p) + sx * k * n, rx(p) + sy * k * n)) moegl.push([sx, sy, n]);
        }
        if (!moegl.length) { ok = false; break; }
        const [sx, sy, n] = zwahl(rnd, moegl);
        p = feld(fx(p) + sx * k * n, rx(p) + sy * k * n);
        schritte.push([sx, sy, n]);
        letzte = [sx, sy];
      }
      if (!ok || p === start) continue;
      const text = schritte.map(([sx, sy, n]) => `${plural(n, 'Feld', 'Felder')} ${RTEXT[sx + ',' + sy]}`).join(', dann ');
      return { key: start + text, daten: { start, schritte, sicht, ziel: p },
        fragen: [{ art: 'feld', frage: 'Von', gross: start, zusatz: text, soll: p, brett: { sicht }, loesung: `Ziel war ${p}`, zeig: [p] }] };
    }
  };

  GEN.erreicht = (s, rnd) => {
    const arten = s === 1 ? ['r', 'b'] : s === 2 ? ['r', 'b', 'q'] : ['r', 'b', 'q', 'n', 'k'];
    const nBlock = s >= 5 ? 2 : s === 4 ? 1 : 0;
    for (;;) {
      const t = zwahl(rnd, arten), x = zfeld(rnd);
      const blocker = [];
      if (nBlock && 'rbq'.includes(t)) {
        for (let i = 0; i < nBlock; i++) {
          const auf = ziele(t, x, new Set(blocker), false).filter((y) => cheb(x, y) >= 1 && cheb(x, y) <= 4 && y[1] !== '1' && y[1] !== '8');
          if (auf.length) blocker.push(zwahl(rnd, auf));
        }
      }
      const B = new Set(blocker);
      const reich = ziele(t, x, B, false);
      const ja = rnd() < 0.5;
      let kand;
      if (ja) kand = reich;
      else {
        const hinter = blocker.length ? ziele(t, x, new Set(), false).filter((y) => !reich.includes(y) && !B.has(y)) : [];
        const andere = { r: 'b', b: 'r', q: 'n', n: 'b', k: 'n' }[t];
        const falle = ziele(andere, x, new Set(), false).filter((y) => !reich.includes(y) && !B.has(y));
        kand = hinter.length && rnd() < 0.7 ? hinter : falle.length ? falle : ALLE.filter((y) => y !== x && !reich.includes(y) && !B.has(y));
      }
      if (!kand.length) continue;
      const y = zwahl(rnd, kand);
      const zus = blocker.length ? `Eigene${blocker.length > 1 ? ' Bauern' : 'r Bauer'} auf ${blocker.join(' und ')}` : '';
      const grund = !ja && blocker.some((b) => dazwischen(x, y).includes(b)) ? `Nein, ${blocker.find((b) => dazwischen(x, y).includes(b))} steht im Weg` : (ja ? 'Ja, das geht' : 'Nein, das geht nicht');
      return { key: t + x + y, daten: { t, x, y, blocker }, fragen: [{ art: 'zwei', frage: 'In einem Zug?', gross: `${DE[t]}${x} → ${y}`,
        zusatz: zus, optionen: JN, soll: ja ? 0 : 1, loesung: grund }] };
    }
  };

  GEN.springerweg = (s, rnd) => {
    const [lo, hi] = [[1, 2], [2, 3], [3, 4], [3, 5], [4, 6]][s - 1];
    for (;;) {
      const ecke = s >= 5 && rnd() < 0.35;
      const a = ecke ? zwahl(rnd, ['a1', 'h1', 'a8', 'h8', 'b2', 'g7']) : zfeld(rnd), b = zfeld(rnd);
      if (a === b) continue;
      const d = kdist(a, b);
      if (d < lo || d > hi) continue;
      const w = kWeg(a, b);
      return { key: a + b, daten: { a, b }, fragen: [{ art: 'zahl', bereich: [1, 6], gross: `${a} → ${b}`, frage: 'Wie viele Springerzüge?',
        soll: d, loesung: `${plural(d, 'Zug', 'Züge')}: ${[a].concat(w).join(' ')}` }] };
    }
  };

  GEN.allefelder = (s, rnd, ctx) => {
    for (;;) {
      let t, x, nb = 0;
      if (s === 1) { t = zwahl(rnd, ['k', 'n']); x = feld(zbereich(rnd, 2, 5), zbereich(rnd, 2, 5)); }
      else if (s === 2) { t = 'n'; x = zfeld(rnd); }
      else if (s === 3) { t = 'b'; x = zfeld(rnd); }
      else if (s === 4) { t = zwahl(rnd, ['r', 'b']); x = zfeld(rnd); nb = 1; }
      else { t = 'q'; x = zfeld(rnd); nb = zbereich(rnd, 2, 3); }
      const blocker = [];
      for (let i = 0; i < nb; i++) {
        const auf = ziele(t, x, new Set(blocker), false).filter((y) => cheb(x, y) <= 3 && y[1] !== '1' && y[1] !== '8');
        if (auf.length) blocker.push(zwahl(rnd, auf));
      }
      if (blocker.length < nb) continue;
      const soll = ziele(t, x, new Set(blocker), false).sort();
      if (soll.length < 2) continue;
      const zus = blocker.length ? `Eigene${blocker.length > 1 ? ' Bauern' : 'r Bauer'} auf ${blocker.join(' und ')}` : '';
      return { key: t + x + blocker.join(''), daten: { t, x, blocker }, fragen: [{ art: 'felder', gross: `${DE[t]}${x}`,
        frage: 'Tippe alle Felder, die die Figur erreicht', zusatz: zus, soll, brett: { sicht: ctx.sicht },
        loesung: `${plural(soll.length, 'Feld', 'Felder')}: ${soll.join(' ')}`, zeig: soll }] };
    }
  };

  GEN.springertour = (s, rnd, ctx) => {
    const [lo, hi] = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 5]][s - 1];
    for (;;) {
      const a = zfeld(rnd), b = zfeld(rnd);
      const d = kdist(a, b);
      if (a === b || d < lo || d > hi) continue;
      const w = kWeg(a, b);
      return { key: a + b, daten: { a, b }, fragen: [{ art: 'weg', start: a, ziel: b, min: d, gross: `${a} → ${b}`,
        frage: s >= 4 ? 'Tippe den kürzesten Weg' : `Tippe den Weg · ${plural(d, 'Zug', 'Züge')}`, soll: w, brett: { sicht: ctx.sicht },
        loesung: `Kürzester Weg: ${[a].concat(w).join(' ')}`, zeig: w }] };
    }
  };

  /* Partie nachspielen, mit Herkunft jeder Figur (für „Wo steht der Springer von g1?“) */
  function nachspielen(sans) {
    const c = neu();
    const herkunft = {};                          // feld jetzt → Startfeld
    ALLE.forEach((x) => { if (c.get(x)) herkunft[x] = x; });
    const sq = [], bewegt = new Set();
    for (const s of sans) {
      const m = c.move(s);
      const id = herkunft[m.from];
      bewegt.add(id);
      delete herkunft[m.from];
      if (m.captured) delete herkunft[m.flags.includes('e') ? m.to[0] + m.from[1] : m.to];
      herkunft[m.to] = id;
      if (m.flags.includes('k')) { const r = m.from[1]; bewegt.add(herkunft['h' + r]); herkunft['f' + r] = herkunft['h' + r]; delete herkunft['h' + r]; sq.push('h' + r, 'f' + r); }
      if (m.flags.includes('q')) { const r = m.from[1]; bewegt.add(herkunft['a' + r]); herkunft['d' + r] = herkunft['a' + r]; delete herkunft['a' + r]; sq.push('a' + r, 'd' + r); }
      sq.push(m.from, m.to);
    }
    return { c, herkunft, bewegt, felder: Array.from(new Set(sq)) };
  }
  function woText(p, von, vergangen) {
    const verb = vergangen ? 'stand' : 'steht';
    return p.type === 'k' || p.type === 'q' ? `Wo ${verb} ${figurWort(p.color, p.type)}?` : `Wo ${verb} der ${NAME[p.type]} von ${von}?`;
  }
  /* eine Frage zur Stellung nach sans: was steht auf X / wo steht die Figur von Y / greift Weiss X an */
  function stellungsFrage(rnd, sans, arten, sicht, nurFelder) {
    const { c, herkunft, bewegt, felder } = nachspielen(sans);
    const pool = nurFelder || felder;
    const art = zwahl(rnd, arten);
    let f = null;
    if (art === 'wo') {
      const kand = Object.keys(herkunft).filter((x) => bewegt.has(herkunft[x]));
      if (kand.length) {
        const jetzt = zwahl(rnd, kand), p = c.get(jetzt);
        f = { art: 'feld', frage: woText(p, herkunft[jetzt], false), soll: jetzt, loesung: `Auf ${jetzt}`, zeig: [jetzt], daten: { typ: 'wo', von: herkunft[jetzt] } };
      }
    }
    if (art === 'angriff') {
      const farbeA = rnd() < 0.5 ? 'w' : 'b';
      const ja = rnd() < 0.5;
      const kand = ALLE.filter((x) => rx(x) >= 2 && rx(x) <= 5 && c.isAttacked(x, farbeA) === ja);
      if (kand.length) {
        const x = zwahl(rnd, kand);
        f = { art: 'zwei', frage: `Greift ${farbeA === 'w' ? 'Weiss' : 'Schwarz'} das Feld ${x} an?`, optionen: JN, soll: ja ? 0 : 1,
          loesung: ja ? `Ja, ${x} ist angegriffen` : `Nein, ${x} ist nicht angegriffen`, daten: { typ: 'angriff', farbeA, x } };
      }
    }
    if (!f) {
      const x = zwahl(rnd, pool);
      const p = c.get(x);
      const k = p ? code({ t: p.type, c: p.color }) : '';
      f = { art: 'figur', frage: `Was steht auf ${x}?`, soll: k, loesung: `Auf ${x}: ${codeText(k)}`, daten: { typ: 'steht', x } };
    }
    f.daten.sans = sans.slice();
    f.brett = { sicht };
    return f;
  }
  const folge = (sans, ab, ms, frage) => ({ art: 'folge', zuege: sans.slice(ab).map((z, j) => zugText(ab + j, z)), san: sans.slice(ab), ms, frage });

  GEN.zugfolge = (s, rnd, ctx) => {
    const [lo, hi] = [[4, 4], [6, 6], [8, 10], [12, 16], [18, 20]][s - 1];
    const ms = [1600, 1400, 1200, 1000, 900][s - 1];
    const L = zwahl(rnd, LINIEN.filter((x) => x.zuege.length >= lo));
    const n = Math.min(L.zuege.length, zbereich(rnd, lo, hi));
    const sans = L.zuege.slice(0, n);
    const f = stellungsFrage(rnd, sans, s <= 2 ? ['steht', 'wo'] : ['steht', 'wo', 'angriff'], ctx.sicht);
    f.zeigen = folge(sans, 0, ms, 'Merk dir die Züge');
    return { key: L.name + n + f.frage, daten: { linie: L.name, sans }, fragen: [f] };
  };

  /* Stellung nachbauen: nach N Zügen nacheinander zeigen, wo sechs genannte Figuren stehen */
  GEN.nachbauen = (s, rnd, ctx) => {
    const n = [8, 10, 12, 14, 16][s - 1], ms = [1600, 1450, 1300, 1150, 1000][s - 1];
    const L = zwahl(rnd, LINIEN.filter((x) => x.zuege.length >= n));
    const sans = L.zuege.slice(0, n);
    const { c, herkunft, bewegt } = nachspielen(sans);
    const alle = Object.keys(herkunft);
    const sechs = mischen(rnd, alle.filter((x) => bewegt.has(herkunft[x])))
      .concat(mischen(rnd, alle.filter((x) => !bewegt.has(herkunft[x]) && c.get(x).type !== 'p'))).slice(0, 6);
    const fragen = sechs.map((x) => ({ art: 'feld', frage: woText(c.get(x), herkunft[x], false), soll: x, brett: { sicht: ctx.sicht },
      loesung: `Auf ${x}`, zeig: [x], daten: { typ: 'wo', von: herkunft[x], sans } }));
    fragen[0].zeigen = folge(sans, 0, ms, 'Merk dir die Stellung');
    return { key: L.name + n, daten: { linie: L.name, sans }, fragen };
  };

  /* Lange Partie: echte Meisterpartie, alle paar Halbzüge eine Kontrollfrage */
  GEN.langpartie = (s, rnd, ctx) => {
    const len = [20, 24, 30, 36, 40][s - 1], takt = [6, 7, 8, 9, 10][s - 1], ms = [1500, 1350, 1200, 1100, 1000][s - 1];
    const kand = PARTIEN.filter((p) => p.zuege.length >= len);
    const P = zwahl(rnd, kand.length ? kand : PARTIEN);
    const n = Math.min(len, P.zuege.length);
    const fragen = [];
    for (let bis = takt; bis <= n; bis += takt) {
      const sans = P.zuege.slice(0, bis);
      const neuFelder = nachspielen(sans).felder.filter((x) => P.zuege.slice(bis - takt, bis).some((z) => z.includes(x)));
      const f = stellungsFrage(rnd, sans, s <= 1 ? ['steht', 'wo'] : ['steht', 'wo', 'angriff'], ctx.sicht, neuFelder.length ? neuFelder : null);
      f.zeigen = folge(sans, bis - takt, ms, bis === takt ? P.name : 'Weiter');
      fragen.push(f);
    }
    return { key: P.name + n, daten: { partie: P.name, n, takt }, fragen };
  };

  const STELLUNG_ARTEN = ['p', 'p', 'p', 'p', 'n', 'b', 'r', 'n', 'b', 'r', 'q'];
  function stellungMit(rnd, n, zug) {
    const rest = Math.max(0, n - 2), w = [], b = [];
    for (let i = 0; i < rest; i++) (i % 2 === 0 ? w : b).push(zwahl(rnd, STELLUNG_ARTEN));
    return zufallsStellung(rnd, w, b, { zug });
  }
  GEN.merken = (s, rnd, ctx) => {
    const n = [4, 6, 8, 10, 12][s - 1], ms = [4000, 3500, 3000, 2500, 2000][s - 1];
    let fen = null;
    const D = LCD();
    if (s >= 3 && D && rnd() < 0.5) {
      const p = D.puzzles().filter((x) => Math.abs(figurenZahl(x.fen) - n) <= 1);
      if (p.length) fen = zwahl(rnd, p).fen;
    }
    if (!fen) fen = stellungMit(rnd, n, 'w');
    const m = fenMap(fen);
    const besetzt = Object.keys(m);
    const nah = ALLE.filter((x) => !m[x] && besetzt.some((y) => cheb(x, y) === 1));
    const x = rnd() < 0.6 || !nah.length ? zwahl(rnd, besetzt) : zwahl(rnd, nah);
    const k = code(m[x]);
    const f1 = { art: 'figur', frage: `Was stand auf ${x}?`, soll: k, loesung: `Auf ${x}: ${codeText(k)}`, daten: { x }, brett: null };
    const zaehl = {};
    besetzt.forEach((y) => { const id = m[y].c + m[y].t; zaehl[id] = (zaehl[id] || 0) + 1; });
    let einzel = besetzt.filter((y) => zaehl[m[y].c + m[y].t] === 1 && m[y].t !== 'k' && m[y].t !== 'p');
    if (!einzel.length) einzel = besetzt.filter((y) => m[y].t === 'k');
    const y = zwahl(rnd, einzel.filter((z) => z !== x).length ? einzel.filter((z) => z !== x) : einzel);
    const f2 = { art: 'feld', frage: `Wo stand ${figurWort(m[y].c, m[y].t)}?`, soll: y, brett: { sicht: ctx.sicht }, loesung: `Auf ${y}`, zeig: [y], daten: { y } };
    const fragen = rnd() < 0.5 ? [f1, f2] : [f2, f1];
    fragen[0].zeigen = { art: 'stellung', fen, ms, sicht: ctx.sicht, frage: 'Merk dir die Stellung' };
    return { key: fen, daten: { fen }, fragen };
  };

  GEN.lesen = (s, rnd) => {
    const [lo, hi] = [[3, 5], [6, 7], [8, 9], [10, 12], [13, 16]][s - 1];
    const art = zwahl(rnd, ['schach', 'angriff', 'besetzt']);
    const ja = rnd() < 0.5;
    for (let v = 0; v < 600; v++) {
      const n = zbereich(rnd, lo, hi);
      const rest = Math.max(0, n - 2), w = [], b = [];
      for (let i = 0; i < rest; i++) (rnd() < 0.5 ? w : b).push(zwahl(rnd, STELLUNG_ARTEN));
      if (art === 'schach' && ja) {
        const zug = rnd() < 0.5 ? 'w' : 'b';
        const fen = zufallsStellung(rnd, w, b, { zug });
        if (!fen) continue;
        if (!neu(fen).inCheck()) continue;
        const wer = zug === 'w' ? 'Weiss' : 'Schwarz';
        return { key: fen, daten: { fen, art, wer: zug }, fragen: [{ art: 'zwei', liste: figurenListe(fen), gross: `Steht ${wer} im Schach?`, optionen: JN, soll: 0, loesung: `Ja, ${wer} steht im Schach` }] };
      }
      const fen = zufallsStellung(rnd, w, b, { zug: 'w' });
      if (!fen) continue;
      const m = fenMap(fen);
      const besetzt = new Set(Object.keys(m));
      if (art === 'schach') {
        const cb = neu(fen.replace(' w ', ' b '));
        if (neu(fen).inCheck() || !cb || cb.inCheck()) continue;
        const wer = rnd() < 0.5 ? 'Weiss' : 'Schwarz';
        return { key: fen, daten: { fen, art, wer: wer === 'Weiss' ? 'w' : 'b' }, fragen: [{ art: 'zwei', liste: figurenListe(fen), gross: `Steht ${wer} im Schach?`, optionen: JN, soll: 1, loesung: 'Nein, kein Schach' }] };
      }
      if (art === 'angriff') {
        const figs = Object.keys(m).filter((x) => m[x].t !== 'k' && (s >= 2 || m[x].t !== 'p'));
        if (!figs.length) continue;
        const x = zwahl(rnd, figs), p = m[x];
        const an = p.t === 'p' ? bauernAngriff(x, p.c) : ziele(p.t, x, besetzt, true);
        // nie auf eine eigene Figur fragen (das hiesse „deckt“, nicht „greift an“)
        let kand;
        if (ja) kand = an.filter((y) => !m[y] || m[y].c !== p.c);
        else {
          const frei = p.t === 'p' ? [] : ziele(p.t, x, new Set(), false).filter((y) => !an.includes(y) && (!m[y] || m[y].c !== p.c));
          kand = frei.length ? frei : ALLE.filter((y) => y !== x && !an.includes(y) && cheb(x, y) <= 3 && (!m[y] || m[y].c !== p.c));
        }
        if (!kand.length) continue;
        const y = zwahl(rnd, kand);
        const wer = p.t === 'p' ? `der Bauer ${x}` : `${DE[p.t]}${x}`;
        return { key: fen + x + y, daten: { fen, art, x, y }, fragen: [{ art: 'zwei', liste: figurenListe(fen), gross: `Greift ${wer} das Feld ${y} an?`,
          optionen: JN, soll: ja ? 0 : 1, loesung: ja ? `Ja, ${wer} greift ${y} an` : `Nein, ${wer} greift ${y} nicht an` }] };
      }
      const nah = ALLE.filter((y) => Object.keys(m).some((z) => cheb(y, z) === 1));
      const kand = nah.filter((y) => !!m[y] === ja);
      if (!kand.length) continue;
      const y = zwahl(rnd, kand);
      return { key: fen + y, daten: { fen, art, y }, fragen: [{ art: 'zwei', liste: figurenListe(fen), gross: `Steht auf ${y} eine Figur?`, optionen: JN,
        soll: ja ? 0 : 1, loesung: ja ? `Ja, auf ${y} steht ${codeText(code(m[y]))}` : `Nein, ${y} ist leer` }] };
    }
    return GEN.lesen(1, rnd);
  };

  /* Schachgebote: alle Felder, auf denen die ziehende Seite Schach geben kann */
  GEN.schachgebote = (s, rnd) => {
    const [lo, hi] = [[4, 6], [6, 8], [8, 10], [10, 13], [13, 16]][s - 1];
    for (let v = 0; v < 800; v++) {
      const zug = rnd() < 0.5 ? 'w' : 'b';
      const fen = stellungMit(rnd, zbereich(rnd, lo, hi), zug);
      if (!fen) continue;
      const c = neu(fen);
      if (c.inCheck()) continue;
      const soll = Array.from(new Set(c.moves({ verbose: true }).filter((m) => /[+#]$/.test(m.san)).map((m) => m.to))).sort();
      if (!soll.length || soll.length > 6) continue;
      const wer = zug === 'w' ? 'Weiss' : 'Schwarz';
      return { key: fen, daten: { fen }, fragen: [{ art: 'felder', liste: figurenListe(fen), gross: `Wo kann ${wer} Schach geben?`, frage: 'Alle Zielfelder tippen, dann Fertig',
        soll, brett: { sicht: zug }, loesung: `${plural(soll.length, 'Feld', 'Felder')}: ${soll.join(' ')}`, zeig: soll }] };
    }
    return GEN.schachgebote(1, rnd);
  };

  /* Hängende Figuren: gegnerische Figuren, die angegriffen und nicht gedeckt sind */
  GEN.haengend = (s, rnd) => {
    const [lo, hi] = [[4, 6], [6, 8], [8, 10], [10, 13], [13, 16]][s - 1];
    for (let v = 0; v < 800; v++) {
      const zug = rnd() < 0.5 ? 'w' : 'b', geg = zug === 'w' ? 'b' : 'w';
      const fen = stellungMit(rnd, zbereich(rnd, lo, hi), zug);
      if (!fen) continue;
      const c = neu(fen);
      if (c.inCheck()) continue;
      const m = fenMap(fen);
      const soll = Object.keys(m).filter((x) => m[x].c === geg && m[x].t !== 'k' && c.isAttacked(x, zug) && !c.isAttacked(x, geg)).sort();
      if (!soll.length || soll.length > 4) continue;
      const wer = geg === 'w' ? 'weissen' : 'schwarzen';
      return { key: fen, daten: { fen, zug }, fragen: [{ art: 'felder', liste: figurenListe(fen), gross: `Welche ${wer} Figuren hängen?`, frage: 'Angegriffen und ungedeckt: tippen, dann Fertig',
        soll, brett: { sicht: zug }, loesung: `Hängend: ${soll.map((x) => DE[m[x].t] + x).join(' ')}`, zeig: soll }] };
    }
    return GEN.haengend(1, rnd);
  };

  /* Matt in 1: Stellungen nach Mustern erzeugen, alle Mattzüge mit chess.js bestimmen */
  function mattZuege(fen) {
    const c = neu(fen);
    if (!c) return null;
    const ms = c.moves({ verbose: true }).filter((m) => m.san.endsWith('#'));
    const uci = new Set(), unter = new Set();
    ms.forEach((m) => { if (!m.promotion || m.promotion === 'q') uci.add(m.from + m.to); else unter.add(m.from + m.to); });
    if (Array.from(unter).some((u) => !uci.has(u))) return null;          // Matt nur mit Unterverwandlung: weg
    return { uci: Array.from(uci), san: ms.filter((m) => !m.promotion || m.promotion === 'q').map((m) => m.san) };
  }
  function mattVersuch(rnd, s) {
    const rand = ALLE.filter((x) => fx(x) === 0 || fx(x) === 7 || rx(x) === 7 || rx(x) === 0);
    if (s === 1) {
      const bk = zwahl(rnd, rand.filter((x) => rx(x) === 7 || fx(x) === 0 || fx(x) === 7));
      const wk = zwahl(rnd, ALLE.filter((x) => cheb(x, bk) === 2));
      return zufallsStellung(rnd, rnd() < 0.5 ? ['q'] : ['r', 'r'], [], { wk, bk });
    }
    if (s === 2) {
      const bk = zwahl(rnd, ALLE.filter((x) => rx(x) >= 6));
      const wk = zwahl(rnd, ALLE.filter((x) => cheb(x, bk) === 2));
      return zufallsStellung(rnd, zwahl(rnd, [['r'], ['q'], ['r', 'b'], ['r', 'n'], ['q', 'n'], ['q', 'b']]), [], { wk, bk });
    }
    if (s === 3) {
      const bk = zwahl(rnd, ['g8', 'h8', 'f8', 'b8', 'c8']);
      const m = {};
      m[bk] = { t: 'k', c: 'b' };
      const f = fx(bk);
      [-1, 0, 1].forEach((d) => { const x = feld(f + d, 6); if (x && rnd() < 0.85) m[x] = { t: 'p', c: 'b' }; });
      const wk = zwahl(rnd, ALLE.filter((x) => rx(x) <= 1 && !m[x]));
      m[wk] = { t: 'k', c: 'w' };
      const leer = () => { let x; do { x = zfeld(rnd); } while (m[x]); return x; };
      for (const t of zwahl(rnd, [['r'], ['q'], ['r', 'r'], ['q', 'n'], ['r', 'b']])) m[leer()] = { t, c: 'w' };
      if (rnd() < 0.6) m[leer()] = { t: zwahl(rnd, ['r', 'b', 'n']), c: 'b' };
      for (let i = 0; i < zbereich(rnd, 0, 2); i++) { const x = zwahl(rnd, ALLE.filter((y) => !m[y] && rx(y) >= 1 && rx(y) <= 3)); m[x] = { t: 'p', c: 'w' }; }
      const fen = mapFen(m, 'w');
      return legal(fen) ? fen : null;
    }
    const weiss = s === 4 ? [zwahl(rnd, ['q', 'r']), zwahl(rnd, ['r', 'b', 'n']), 'p'] : [zwahl(rnd, ['q', 'r']), zwahl(rnd, ['r', 'b', 'n']), zwahl(rnd, ['b', 'n']), 'p', 'p'];
    const schwarz = s === 4 ? [zwahl(rnd, ['r', 'b', 'n']), 'p', 'p'] : [zwahl(rnd, ['r', 'b', 'n']), zwahl(rnd, ['r', 'b', 'n', 'q']), 'p', 'p', 'p'];
    const bk = zwahl(rnd, ALLE.filter((x) => rx(x) >= 6));
    return zufallsStellung(rnd, weiss, schwarz, { bk, zug: 'w' });
  }
  GEN.matt1 = (s, rnd) => {
    const maxM = s === 1 ? 3 : 2;
    const D = LCD();
    let fen = null, mz = null;
    if (s >= 5 && D && rnd() < 0.4) {
      const p = D.byThema('matt-in-eins').filter((x) => figurenZahl(x.fen) <= 16);
      if (p.length) { fen = zwahl(rnd, p).fen; mz = mattZuege(fen); if (!mz || !mz.uci.length) fen = null; }
    }
    for (let v = 0; v < 6000 && !fen; v++) {
      const f = mattVersuch(rnd, s);
      if (!f) continue;
      if (neu(f).inCheck()) continue;
      const m = mattZuege(f);
      if (!m || !m.uci.length || m.uci.length > maxM) continue;
      fen = f; mz = m;
    }
    if (!fen) return s > 1 ? GEN.matt1(s - 1, rnd) : GEN.matt1(1, Math.random);          // nichts gefunden: eine Stufe tiefer statt Absturz
    if (s >= 2 && rnd() < 0.35) { fen = spiegeln(fen); mz = mattZuege(fen); }
    const zug = fen.split(' ')[1];
    const wer = zug === 'w' ? 'Weiss' : 'Schwarz';
    return { key: fen, daten: { fen }, fragen: [{ art: 'zug', liste: figurenListe(fen), frage: `${wer} am Zug`, gross: 'Matt in 1', soll: mz.uci,
      brett: { sicht: zug }, loesung: `Matt: ${mz.san.map(sanDe).join(' oder ')}`, zeig: [mz.uci[0].slice(0, 2), mz.uci[0].slice(2, 4)] }] };
  };

  /* Puzzle blind: eigene geprüfte Taktiken (eindeutiger Gewinnzug, Suche 3–4 Halbzüge) + LearnChessData, nach Figurenzahl */
  const BAND = [[5, 11], [9, 15], [13, 19], [17, 24], [22, 32]];
  let taktikCache = null, matt2Cache = null;
  function taktiken() {
    if (!taktikCache) {
      taktikCache = TAKTIK_ROH.split('|').filter(Boolean).map((z, i) => { const [b, s, u] = z.split(' '); const fen = `${b} ${s} - - 0 1`; return { id: 't' + i, fen, u, n: figurenZahl(fen) }; });
      const D = LCD();
      if (D) D.puzzles().forEach((p) => taktikCache.push({ id: p.id, fen: p.fen, u: p.loesung[0].slice(0, 4), n: figurenZahl(p.fen), thema: D.themaLabel(p.themen[0]) }));
    }
    return taktikCache;
  }
  const puzzlePool = (s) => taktiken().filter((t) => t.n >= BAND[s - 1][0] && t.n <= BAND[s - 1][1]);
  GEN.puzzle = (s, rnd) => {
    const pool = puzzlePool(s);
    if (!pool.length) return GEN.matt1(Math.min(5, s), rnd);
    const p = zwahl(rnd, pool);
    const c = neu(p.fen);
    const m = c.move({ from: p.u.slice(0, 2), to: p.u.slice(2, 4), promotion: 'q' });
    const zug = p.fen.split(' ')[1];
    const th = p.thema ? p.thema.toLowerCase().replace(/^./, (x) => x.toUpperCase()) : m.san.endsWith('#') ? 'Matt' : 'Material gewinnen';
    return { key: p.id, daten: { id: p.id, fen: p.fen, u: p.u }, fragen: [{ art: 'zug', liste: figurenListe(p.fen), frage: `${zug === 'w' ? 'Weiss' : 'Schwarz'} am Zug`,
      gross: 'Bester Zug?', zusatz: s <= 2 ? `Thema: ${th}` : '', soll: [p.u], brett: { sicht: zug }, loesung: `Richtig: ${sanDe(m.san)}`, zeig: [p.u.slice(0, 2), p.u.slice(2, 4)] }] };
  };

  /* Matt in 2 (geprüft): erster Zug, dann antwortet der Gegner am zähesten, dann das Matt */
  function matt2Daten() {
    if (!matt2Cache) {
      matt2Cache = MATT2_ROH.split('|').filter(Boolean).map((z, i) => { const [b, s, u] = z.split(' '); const fen = `${b} ${s} - - 0 1`; return { id: 'm' + i, fen, u: u.split(','), n: figurenZahl(fen) }; })
        .sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1));
    }
    return matt2Cache;
  }
  const matt2Pool = (s) => { const d = matt2Daten(), k = d.length / 5; return d.slice(Math.floor((s - 1) * k), Math.floor(s * k)); };
  function zaehesteAntwort(c) {
    let best = null, bestN = 99;
    c.moves({ verbose: true }).forEach((m) => { c.move(m); const mz = mattZuege(c.fen()); const k = mz ? mz.uci.length : 99; c.undo(); if (k >= 1 && k < bestN) { bestN = k; best = m; } });
    return best;
  }
  GEN.matt2 = (s, rnd) => {
    const pool = matt2Pool(s);
    if (!pool.length) return GEN.matt1(s, rnd);
    const p = zwahl(rnd, pool);
    const c = neu(p.fen);
    const zug = p.fen.split(' ')[1], wer = zug === 'w' ? 'Weiss' : 'Schwarz', geg = zug === 'w' ? 'Schwarz' : 'Weiss';
    const erster = c.move({ from: p.u[0].slice(0, 2), to: p.u[0].slice(2, 4), promotion: 'q' }); c.undo();
    const a = { key: p.id, daten: { id: p.id, fen: p.fen, u: p.u }, fragen: [{ art: 'zug', liste: figurenListe(p.fen), frage: `${wer} am Zug`, gross: 'Matt in 2', soll: p.u,
      brett: { sicht: zug }, loesung: `Erster Zug: ${sanDe(erster.san)}`, zeig: [p.u[0].slice(0, 2), p.u[0].slice(2, 4)] }] };
    a.naechste = (r, ist) => {
      if (a.fragen.length >= 2) return null;
      const u = r ? String(ist).slice(0, 4) : p.u[0];
      const m1 = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: 'q' });
      const antw = zaehesteAntwort(c);
      if (!antw) return null;
      c.move(antw);
      const mz = mattZuege(c.fen());
      if (!mz || !mz.uci.length) return null;
      const f = { art: 'zug', frage: 'Jetzt das Matt', gross: `${geg}: ${sanDe(antw.san)}`, zugtext: `${sanDe(m1.san)} ${sanDe(antw.san)}`, soll: mz.uci, brett: { sicht: zug },
        loesung: `Matt: ${mz.san.map(sanDe).join(' oder ')}`, zeig: [mz.uci[0].slice(0, 2), mz.uci[0].slice(2, 4)], vorlesen: antw.san, daten: { fen: c.fen() } };
      a.fragen.push(f);
      return f;
    };
    return a;
  };

  GEN.erkennen = (s, rnd) => {
    const L = zwahl(rnd, LINIEN);
    let andere = LINIEN.filter((x) => x !== L);
    if (s >= 4) andere = andere.slice().sort((a, b) => gemeinsam(b.zuege, L.zuege) - gemeinsam(a.zuege, L.zuege) || rnd() - 0.5).slice(0, 5);
    else if (s === 1) andere = andere.filter((x) => gemeinsam(x.zuege, L.zuege) < 2);
    const opt = mischen(rnd, andere).slice(0, 3);
    // nie kürzer als der Kennzug der Linie (sonst passte ein falscher Name genauso)
    const len = Math.min(L.zuege.length, Math.max(L.kenn, s === 1 ? L.zuege.length : s === 2 ? 12 : s === 3 ? L.kenn + 2 : L.kenn));
    const alle = mischen(rnd, opt.concat([L]));
    const sans = L.zuege.slice(0, len);
    return { key: L.name + len, daten: { name: L.name, len, optionen: alle.map((x) => x.name) }, fragen: [{ art: 'wahl', frage: 'Welche Eröffnung?',
      zugtext: zugListe(sans), optionen: alle.map((x) => x.name), soll: alle.indexOf(L), loesung: L.name }] };
  };

  /* Eröffnung blind: der Name steht immer da; jeder Zug, der in IRGENDEINER Linie mit genau dieser Folge steht, gilt,
     danach geht es mit der Linie weiter, die dazu passt */
  GEN.eroeffnung = (s, rnd, ctx) => {
    const seite = ctx.seite === 'b' ? 'b' : 'w';
    let L = zwahl(rnd, LINIEN);
    const maxN = s === 1 ? 10 : s === 2 ? 14 : 99;
    const sichtbar = [99, 99, 6, 3, 1][s - 1];
    const sans = [];
    const passend = () => LINIEN.filter((x) => x.zuege.length > sans.length && sans.every((z, i) => x.zuege[i] === z));
    const stellung = () => { const c = neu(); sans.forEach((z) => c.move(z)); return c; };
    if (seite === 'b') sans.push(L.zuege[0]);
    const a = { key: L.name + seite, daten: { seite, start: L.name, verlauf: [] }, fragen: [] };
    function frage() {
      if (sans.length >= Math.min(L.zuege.length, maxN)) return null;
      const kand = passend();
      if (!kand.length) return null;
      if (kand.indexOf(L) < 0) L = kand[0];
      const c = stellung();
      const soll = [], sanVon = {};
      kand.forEach((x) => { const m = c.move(x.zuege[sans.length]); c.undo(); const u = m.from + m.to; if (soll.indexOf(u) < 0) { soll.push(u); sanVon[u] = m.san; } });
      const haupt = c.move(L.zuege[sans.length]); c.undo();
      const i = sans.length;
      const ab = Math.max(0, i - sichtbar);
      return { art: 'zug', frage: i === 0 ? 'Du hast Weiss' : 'Dein Zug', gross: i > 0 ? `${seite === 'w' ? 'Schwarz' : 'Weiss'}: ${sanDe(sans[i - 1])}` : 'Dein erster Zug',
        zugtext: i ? (ab > 0 ? '… ' : '') + zugListe(sans, ab) : '', zusatz: L.name, soll, sanVon, brett: { sicht: seite },
        loesung: `Richtig: ${sanDe(haupt.san)}`, zeig: [haupt.from, haupt.to], vorlesen: i > 0 ? sans[i - 1] : '', daten: { sans: sans.slice(), linie: L.name } };
    }
    a.naechste = (r, ist) => {
      const f = a.fragen[a.fragen.length - 1];
      const u = r ? String(ist).slice(0, 4) : f.zeig[0] + f.zeig[1];
      const c = stellung();
      const kand = passend().filter((x) => { const m = c.move(x.zuege[sans.length]); c.undo(); return m.from + m.to === u; });
      if (kand.length && kand.indexOf(L) < 0) L = kand[0];
      sans.push(L.zuege[sans.length]);
      a.daten.verlauf.push(L.name);
      if (sans.length >= Math.min(L.zuege.length, maxN)) { a.ende = L.name; return null; }
      sans.push(L.zuege[sans.length]);                     // die Gegenseite antwortet aus derselben Linie
      const nf = frage();
      if (nf) a.fragen.push(nf); else a.ende = L.name;
      return nf;
    };
    a.fragen.push(frage());
    return a;
  };

  /* ============================================================
     DIE LEITER (29 Levels, leicht → schwer, oben alleine blind gegen den Computer)
     ============================================================ */
  const LEVELS = [
    { id: 'farbe', ue: 'farbe', st: [1, 3], g: 'Brett', name: 'Farbe', satz: 'Feld hell oder dunkel?' },
    { id: 'target', ue: 'target', st: [1, 1], g: 'Brett', name: 'Target', satz: 'Feld antippen · ohne Ende' },
    { id: 'feldname', ue: 'feldname', st: [1, 4], g: 'Brett', name: 'Feld nennen', satz: 'Ein Feld leuchtet, du nennst es' },
    { id: 'diagonale', ue: 'diagonale', st: [1, 3], g: 'Brett', name: 'Diagonale', satz: 'Zwei Felder auf einer Diagonale?' },
    { id: 'spaziergang', ue: 'spaziergang', st: [1, 5], g: 'Brett', name: 'Spaziergang', satz: 'Von c1 drei nach rechts oben: wohin?' },
    { id: 'erreicht', ue: 'erreicht', st: [1, 5], g: 'Figuren', name: 'Erreicht?', satz: 'Kommt die Figur in einem Zug hin?' },
    { id: 'springerweg', ue: 'springerweg', st: [1, 5], g: 'Figuren', name: 'Springer-Weg', satz: 'Wie viele Springerzüge von X nach Y?' },
    { id: 'allefelder', ue: 'allefelder', st: [1, 5], g: 'Figuren', name: 'Alle Felder', satz: 'Jedes Feld tippen, das die Figur erreicht' },
    { id: 'springertour', ue: 'springertour', st: [1, 5], g: 'Figuren', name: 'Springer-Tour', satz: 'Den Weg Feld für Feld tippen' },
    { id: 'zugfolge', ue: 'zugfolge', st: [1, 5], g: 'Visualisieren', name: 'Zugfolge', satz: '4 bis 20 Halbzüge im Kopf, dann eine Frage' },
    { id: 'merken-wenig', ue: 'merken', st: [1, 2], g: 'Visualisieren', name: 'Stellung merken', satz: 'Wenige Figuren kurz sehen, dann zwei Fragen' },
    { id: 'lesen', ue: 'lesen', st: [1, 4], g: 'Visualisieren', name: 'Stellung lesen', satz: 'Nur die Figurenliste, dann ja oder nein' },
    { id: 'erkennen', ue: 'erkennen', st: [1, 4], g: 'Eröffnungen', name: 'Eröffnung erkennen', satz: 'Züge lesen, Namen wählen' },
    { id: 'schachgebote', ue: 'schachgebote', st: [1, 4], g: 'Taktik blind', name: 'Schachgebote', satz: 'Alle Felder, auf denen du Schach gibst' },
    { id: 'haengend', ue: 'haengend', st: [1, 4], g: 'Taktik blind', name: 'Hängende Figuren', satz: 'Angegriffen und ungedeckt' },
    { id: 'matt1', ue: 'matt1', st: [1, 5], g: 'Taktik blind', name: 'Matt in 1', satz: 'Figurenliste lesen, Mattzug eingeben' },
    { id: 'eroeffnung', ue: 'eroeffnung', st: [1, 5], g: 'Eröffnungen', name: 'Eröffnung blind', satz: 'Deine Linie Zug um Zug, ohne Brett' },
    { id: 'nachbauen', ue: 'nachbauen', st: [1, 5], g: 'Visualisieren', name: 'Stellung nachbauen', satz: 'Nach den Zügen sechs Figuren finden' },
    { id: 'merken-viel', ue: 'merken', st: [3, 5], g: 'Visualisieren', name: 'Volle Stellung merken', satz: '8 bis 12 Figuren, kürzer sichtbar' },
    { id: 'puzzle', ue: 'puzzle', st: [1, 5], g: 'Taktik blind', name: 'Puzzle blind', satz: 'Den einen Gewinnzug finden' },
    { id: 'langpartie', ue: 'langpartie', st: [1, 5], g: 'Visualisieren', name: 'Lange Partie', satz: 'Meisterpartie im Kopf, Kontrollfragen' },
    { id: 'matt-dame', partie: { art: 'matt', figur: 'q', elo: 2000, spicken: false, zugGrenze: 25 }, g: 'Mattführung', name: 'Matt mit der Dame', satz: 'K+D gegen K, blind, in 25 Zügen' },
    { id: 'matt-turm', partie: { art: 'matt', figur: 'r', elo: 2000, spicken: false, zugGrenze: 35 }, g: 'Mattführung', name: 'Matt mit dem Turm', satz: 'K+T gegen K, blind, in 35 Zügen' },
    { id: 'partie-600', partie: { elo: 600, spicken: true }, g: 'Blindpartie', name: 'Gegen 600', satz: 'Spicken erlaubt, höchstens 3 Blicke' },
    { id: 'partie-800', partie: { elo: 800, spicken: true }, g: 'Blindpartie', name: 'Gegen 800', satz: 'Spicken erlaubt, höchstens 3 Blicke' },
    { id: 'partie-mittel', partie: { art: 'mittel', elo: 800, spicken: true }, g: 'Blindpartie', name: 'Ab Mittelspiel, 800', satz: 'Start nach einer Hauptlinie' },
    { id: 'partie-800-ohne', partie: { elo: 800, spicken: false }, g: 'Blindpartie', name: 'Gegen 800 ohne Blick', satz: 'Kein Spicken' },
    { id: 'partie-1100', partie: { elo: 1100, spicken: false }, g: 'Blindpartie', name: 'Gegen 1100', satz: 'Kein Spicken' },
    { id: 'partie-1400', partie: { elo: 1400, spicken: false }, g: 'Blindpartie', name: 'Gegen 1400', satz: 'Kein Spicken · ganz oben' },
  ].map((l, i) => Object.assign(l, { nr: i + 1 }));
  const LV = {};
  LEVELS.forEach((l) => { LV[l.id] = l; });

  /* Icons (9.11., Justin: „für alles noch ein Icon“): eine Kachel pro Level, Linien-SVG im Cockpit-Strich; Figuren-
     Levels zeigen die echte Figur (LearnChessBoard.glyph), Partien eine dunkle Kachel. Bedeutung vor Schmuck. */
  const SV = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
  const AUGE = '<path d="M2.5 10s2.8-5.2 7.5-5.2S17.5 10 17.5 10s-2.8 5.2-7.5 5.2S2.5 10 2.5 10z"/>';
  const IKON = {
    farbe: SV('<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path class="f" d="M5 16.5h9a2.5 2.5 0 0 0 2.5-2.5V5z"/>'),
    target: SV('<circle cx="10" cy="10" r="6.5"/><circle class="f" cx="10" cy="10" r="2"/><path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4"/>'),
    feldname: SV('<rect x="2.5" y="4" width="15" height="12" rx="3"/><text x="10" y="13.4" text-anchor="middle">e4</text>'),
    diagonale: SV('<rect x="3.5" y="3.5" width="13" height="13" rx="2.5"/><path class="d" d="M5.5 14.5l9-9"/>'),
    spaziergang: SV('<path d="M4.5 16V10.5h5.5V5h4.5"/><path d="M12.5 3l2.5 2-2.5 2"/><circle class="f" cx="4.5" cy="16" r="1.6"/>'),
    erreicht: SV('<circle class="f" cx="5" cy="15" r="1.9"/><path d="M6.8 13.2 15 5M10 5h5v5"/>'),
    allefelder: SV('<circle class="f" cx="5" cy="5" r="1.6"/><circle class="f" cx="10" cy="5" r="1.6"/><circle class="f" cx="15" cy="5" r="1.6"/><circle class="f" cx="5" cy="10" r="1.6"/><circle cx="10" cy="10" r="2.2"/><circle class="f" cx="15" cy="10" r="1.6"/><circle class="f" cx="5" cy="15" r="1.6"/><circle class="f" cx="10" cy="15" r="1.6"/><circle class="f" cx="15" cy="15" r="1.6"/>'),
    springertour: SV('<path d="M4.5 16V9.5h3M7.5 9.5l5.5-.2M13 9.3V4h2.5"/><circle class="f" cx="4.5" cy="16" r="1.6"/><circle class="f" cx="15.5" cy="4" r="1.6"/>'),
    zugfolge: SV('<path d="M8.5 5.5h8M8.5 10h8M8.5 14.5h5"/><text x="4.6" y="7.3" text-anchor="middle" class="k">1</text><text x="4.6" y="11.8" text-anchor="middle" class="k">2</text><text x="4.6" y="16.3" text-anchor="middle" class="k">3</text>'),
    'merken-wenig': SV(AUGE + '<circle cx="10" cy="10" r="2.3"/>'),
    lesen: SV('<rect x="4" y="2.5" width="12" height="15" rx="2.5"/><path d="M7 7h6M7 10h6M7 13h3.5"/>'),
    erkennen: SV('<path d="M2.8 5.2c2.6-1.1 5.1-1 7.2.6 2.1-1.6 4.6-1.7 7.2-.6v10.2c-2.6-1.1-5.1-1-7.2.6-2.1-1.6-4.6-1.7-7.2-.6z"/><path d="M10 5.8V16"/>'),
    schachgebote: SV('<path d="M10 4v12M4 10h12" stroke-width="2.6"/>'),
    haengend: SV('<path d="M10 3.2 17.5 16.3h-15z"/><path d="M10 8.3v3.6"/><circle class="f" cx="10" cy="14.1" r="1.1"/>'),
    matt1: SV('<path d="M7.6 3.5 6.2 16.5M13.8 3.5l-1.4 13M3.8 7.5h13M3.2 12.5h13" stroke-width="2"/>'),
    eroeffnung: SV('<path d="M10 17V10M10 10 5 4.5M10 10l5-5.5"/><circle class="f" cx="10" cy="17" r="1.6"/><circle class="f" cx="5" cy="4.5" r="1.6"/><circle class="f" cx="15" cy="4.5" r="1.6"/>'),
    nachbauen: SV('<rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1.4"/><rect class="f" x="11" y="3.5" width="5.5" height="5.5" rx="1.4"/><rect class="f" x="3.5" y="11" width="5.5" height="5.5" rx="1.4"/><rect x="11" y="11" width="5.5" height="5.5" rx="1.4" stroke-dasharray="2 1.6"/>'),
    'merken-viel': SV(AUGE + '<circle class="f" cx="10" cy="10" r="2.6"/><path d="M10 1.5v1.6M4 3.4l1 1.3M16 3.4l-1 1.3"/>'),
    puzzle: SV('<path d="M4 7.5h3.2a2.3 2.3 0 1 1 4.4 0H15v3.4a2.3 2.3 0 1 1 0 4.4V17H4z"/>'),
    langpartie: SV('<path d="M5.5 3h9.5v14H5.5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5.5 3z"/><path d="M7.5 7h5M7.5 10h5M7.5 13h3"/>'),
    brille: SV('<circle cx="5.6" cy="11" r="3.4"/><circle cx="14.4" cy="11" r="3.4"/><path d="M9 11h2M2.2 9.6 3 6.5M17.8 9.6 17 6.5"/>'),
    kursMix: SV('<path d="M3 6.5h3.2c3.3 0 4.3 7 7.6 7H17M3 13.5h3.2c1.4 0 2.3-1.2 3-2.6M17 6.5h-3.2c-1.4 0-2.3 1.2-3 2.6"/><path d="M15 4.5l2 2-2 2M15 11.5l2 2-2 2"/>'),
  };
  const FIGUR_IKON = { springerweg: ['n', 'w'], 'matt-dame': ['q', 'w'], 'matt-turm': ['r', 'w'] };
  function ikon(id) {
    const l = LV[id];
    const fig = FIGUR_IKON[id] || (l && l.partie ? ['k', 'w'] : id === 'partieSehend' ? ['n', 'w'] : null);
    if (fig) {
      const dunkel = (l && l.partie && l.partie.art !== 'matt') || id === 'partieSehend';
      const blind = l && l.partie && l.partie.spicken === false && l.partie.art !== 'matt';
      return `<span class="bt-ri bu-ik${dunkel ? ' dunkel' : ''}" aria-hidden="true">${glyph(fig[0], fig[1])}${blind ? '<i class="bu-ik-zu"></i>' : ''}</span>`;
    }
    return `<span class="bt-ri bu-ik" aria-hidden="true">${IKON[id] || IKON.target}</span>`;
  }
  const UEBUNGEN = LEVELS.map((l) => ({ id: l.id, gruppe: l.g, name: l.name, satz: l.satz, nr: l.nr, uebung: l.ue || null, partie: l.partie || null }));

  /* ---------- Prüfer ---------- */
  function pruefe(f, a) {
    switch (f.art) {
      case 'feld': case 'name': return a === f.soll;
      case 'felder': { const x = Array.from(new Set(a || [])).sort(); return x.length === f.soll.length && x.join() === f.soll.slice().sort().join(); }
      case 'weg': return wegStand(f, a) === 'ok';
      case 'zwei': case 'wahl': case 'zahl': return Number(a) === f.soll;
      case 'figur': return a === f.soll;
      case 'zug': return f.soll.indexOf(String(a).slice(0, 4)) >= 0;
      default: return false;
    }
  }
  /* Weg Feld für Feld: 'weiter' | 'ok' | 'falsch' */
  function wegStand(f, weg) {
    let p = f.start;
    for (let i = 0; i < weg.length; i++) {
      if (!istHop(p, weg[i])) return 'falsch';
      p = weg[i];
      if (p === f.ziel) return i + 1 === f.min ? 'ok' : 'falsch';
      if (i + 1 >= f.min) return 'falsch';
    }
    return 'weiter';
  }

  /* ---------- Stand pro Level ---------- */
  const isoVon = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const heute = () => isoVon(new Date());
  const einsen = (s) => (s || '').split('').filter((c) => c === '1').length;
  function leerLevel(l) {
    return { stufe: l.st ? l.st[0] : 1, rf: 0, ff: 0, letzte: '', fenster: '', oben: '', best: '', vorlaeufig: null, geschafft: null,
      laeufe: [], tage: {}, partien: [], beendet: {} };
  }
  function lst(stand, id) {
    if (!stand.l[id]) stand.l[id] = leerLevel(LV[id]);
    const x = stand.l[id], l = LV[id];
    ['letzte', 'fenster', 'oben', 'best'].forEach((k) => { if (typeof x[k] !== 'string') x[k] = ''; });
    ['tage', 'beendet'].forEach((k) => { if (!x[k] || typeof x[k] !== 'object') x[k] = {}; });
    if (!Array.isArray(x.laeufe)) x.laeufe = [];
    if (!Array.isArray(x.partien)) x.partien = [];
    if (l.st) x.stufe = Math.min(l.st[1], Math.max(l.st[0], Number(x.stufe) || l.st[0]));
    return x;
  }
  /* Antwort eintragen.
     Stufe (nur im Rahmen des Levels): 6 richtige in Folge ODER 10 von 12 → höher; 3 falsche in Folge → tiefer.
     Geschafft zählt nur auf der OBERSTEN Stufe: 27 von 30 dort → vorläufig; an einem späteren Tag 9 von 10 dort → Haken. */
  function eintragen(stand, id, r, iso) {
    const l = LV[id], x = lst(stand, id), bit = r ? '1' : '0';
    iso = iso || heute();
    const out = { neu: '', vorlaeufigJetzt: false, geschafftJetzt: false };
    x.fenster = (x.fenster + bit).slice(-FENSTER);
    const oben = !l.st || x.stufe === l.st[1];
    if (oben && !x.geschafft) {
      if (x.vorlaeufig && iso > x.vorlaeufig) {
        x.best = (x.best + bit).slice(-10);
        if (x.best.length >= 10 && einsen(x.best) >= 9) { x.geschafft = iso; out.geschafftJetzt = true; }
      } else {
        x.oben = (x.oben + bit).slice(-FENSTER);
        if (!x.vorlaeufig && x.oben.length >= FENSTER && einsen(x.oben) >= GESCHAFFT_MIN) { x.vorlaeufig = iso; out.vorlaeufigJetzt = true; }
      }
    }
    x.letzte = (x.letzte + bit).slice(-12);
    if (r) { x.rf++; x.ff = 0; } else { x.ff++; x.rf = 0; }
    if (l.st && x.stufe < l.st[1] && (x.rf >= 6 || (x.letzte.length >= 12 && einsen(x.letzte) >= 10))) { x.stufe++; x.rf = 0; x.ff = 0; x.letzte = ''; out.neu = 'hoch'; }
    else if (l.st && x.stufe > l.st[0] && x.ff >= 3) { x.stufe--; x.ff = 0; x.rf = 0; x.letzte = ''; out.neu = 'runter'; }
    return out;
  }
  /* Partie-Ergebnis von BrettBlindpartie: {ergebnis, elo, spicken, zuege (eigene), blicke} */
  const istSieg = (res) => {
    const e = String(res.ergebnis || '').toLowerCase();
    if (/niederlage|verlor|aufgabe|aufgegeben/.test(e)) return false;
    if (/sieg|gewonn|gewinn|win/.test(e)) return true;
    if ((e === '1-0' || e === '0-1') && (res.farbe === 'w' || res.farbe === 'b')) return (e === '1-0') === (res.farbe === 'w');
    return false;
  };
  const istRemis = (res) => /remis|patt|draw|unentsch|½|1\/2/.test(String(res.ergebnis || '').toLowerCase());
  const beendet = (res) => {
    if (!res) return false;
    const e = String(res.ergebnis || '').toLowerCase().trim();
    if (!e || /offen|abgebrochen|l(ae|ä)uft|unterbrochen|pause/.test(e)) return false;
    return res.beendet === undefined ? true : !!res.beendet;
  };
  const eigeneZuege = (res) => Number(res.eigeneZuege != null ? res.eigeneZuege : res.zuege) || 0;
  function partieZaehlt(l, res) {
    if (!res || !l.partie || !beendet(res)) return false;
    const p = l.partie, zuege = eigeneZuege(res), blicke = Number(res.blicke) || 0;
    if (p.art === 'matt') return istSieg(res) && zuege > 0 && zuege <= p.zugGrenze && !res.spicken && blicke === 0;
    if (!(istSieg(res) || istRemis(res))) return false;
    if (Number(res.elo) < p.elo || zuege < MIN_PARTIE_ZUEGE) return false;
    if (p.spicken) return blicke <= MAX_BLICKE;
    return !res.spicken && blicke === 0;
  }
  function partieEintragen(stand, id, res, iso, sek) {
    const l = LV[id], x = lst(stand, id);
    iso = iso || heute();
    x.tage[iso] = (x.tage[iso] || 0) + Math.max(0, Number(sek) || 0);
    if (!res || !beendet(res)) return false;                 // offene Partie: nur die Zeit zählt, nie als „Zuletzt offen“
    x.partien = x.partien.concat([{ am: new Date().toISOString(), ergebnis: String(res.ergebnis || ''), elo: Number(res.elo) || 0,
      spicken: !!res.spicken, zuege: eigeneZuege(res), blicke: Number(res.blicke) || 0 }]).slice(-LAEUFE_MAX);
    x.beendet[iso] = 1;
    if (!x.geschafft && partieZaehlt(l, res)) { x.geschafft = iso; return true; }
    return false;
  }
  const istGeschafft = (stand, id) => !!(stand.l[id] && stand.l[id].geschafft);
  const naechstesLevel = (stand) => LEVELS.find((l) => !istGeschafft(stand, l.id)) || null;
  function erledigt(stand, id, iso) {
    const x = stand.l[id];
    if (!x) return false;
    if (LV[id].partie) return !!(x.beendet && x.beendet[iso]) || ((x.tage && x.tage[iso]) || 0) >= PARTIE_SEK;
    return ((x.tage && x.tage[iso]) || 0) >= ZIEL_SEK;
  }

  /* ============================================================
     SPEICHER
     ============================================================ */
  let st = null;
  const leerStand = () => ({ v: 2, start: null, sicht: 'w', seite: 'w', ton: false, heute: null, fertigeTage: {}, l: {} });
  function laden() {
    const leer = leerStand();
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!o || typeof o !== 'object') return leer;
      return { v: 2, start: typeof o.start === 'string' ? o.start : null, sicht: o.sicht === 'b' ? 'b' : 'w', seite: o.seite === 'b' ? 'b' : 'w', ton: !!o.ton,
        heute: o.heute && typeof o.heute.iso === 'string' && Array.isArray(o.heute.ids) ? o.heute : null,
        fertigeTage: o.fertigeTage && typeof o.fertigeTage === 'object' ? o.fertigeTage : {},
        l: o.l && typeof o.l === 'object' ? o.l : {} };
    } catch (e) { return leer; }
  }
  function sichern() {
    if (!st) return;
    Object.keys(st.l).forEach((id) => {                         // Tage älter als 40 weg
      ['tage', 'beendet'].forEach((k) => { const t = st.l[id][k] || {}; Object.keys(t).sort().slice(0, -40).forEach((d) => delete t[d]); });
    });
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* gesperrt: bleibt in dieser Sitzung */ }
  }
  const stand = () => { if (!st) st = laden(); Object.keys(st.l).forEach((id) => { if (!LV[id]) delete st.l[id]; }); return st; };
  let tst = null;
  function targetLaden() {
    const leer = { sicht: 'w', laeufe: [] };
    try {
      const o = JSON.parse(localStorage.getItem(TKEY) || 'null');
      if (!o || typeof o !== 'object') return leer;
      return { sicht: o.sicht === 'b' ? 'b' : 'w', laeufe: Array.isArray(o.laeufe) ? o.laeufe.slice(-TARGET_MAX) : [] };
    } catch (e) { return leer; }
  }
  function targetSichern() { if (tst) { try { localStorage.setItem(TKEY, JSON.stringify(tst)); } catch (e) { /* nur Sitzung */ } } }
  const tstand = () => { if (!tst) tst = targetLaden(); return tst; };

  /* ---------- Startstellungen für Partie-Levels ---------- */
  function mattStartFen(figur, rnd) {
    for (let v = 0; v < 500; v++) {
      const bk = feld(zbereich(rnd, 2, 5), zbereich(rnd, 2, 5));
      const fen = zufallsStellung(rnd, [figur], [], { bk, zug: 'w' });
      if (!fen) continue;
      const c = neu(fen);
      if (!c.isGameOver() && !neu(fen.replace(' w ', ' b ')).inCheck()) return fen;
    }
    return figur === 'q' ? '8/8/3k4/8/8/8/8/3QK3 w - - 0 1' : '8/8/3k4/8/8/8/8/3RK3 w - - 0 1';
  }
  function mittelStartFen(rnd) {
    const L = zwahl(rnd, LINIEN.filter((x) => x.zuege.length >= 18));
    const c = neu();
    L.zuege.forEach((z) => c.move(z));
    return { fen: c.fen(), farbe: c.turn(), linie: L.name };
  }

  /* ---------- Vorlesen (Web Speech, de-CH vor de-DE) ---------- */
  const sprache = typeof window !== 'undefined' && 'speechSynthesis' in window;
  let stimme = null;
  function stimmeWaehlen() {
    try {
      const v = speechSynthesis.getVoices() || [];
      stimme = v.find((x) => /^de-CH/i.test(x.lang)) || v.find((x) => /^de-DE/i.test(x.lang)) || v.find((x) => /^de/i.test(x.lang)) || null;
    } catch (e) { stimme = null; }
  }
  /* SAN → gesprochenes Deutsch: „Springer f 3“, „Läufer schlägt c 6, Schach“, „kurze Rochade“ */
  function sprechText(san) {
    const s = String(san || '');
    if (/^O-O-O/.test(s)) return 'lange Rochade' + (/#/.test(s) ? ', Matt' : /\+/.test(s) ? ', Schach' : '');
    if (/^O-O/.test(s)) return 'kurze Rochade' + (/#/.test(s) ? ', Matt' : /\+/.test(s) ? ', Schach' : '');
    const W = { K: 'König', Q: 'Dame', R: 'Turm', B: 'Läufer', N: 'Springer' };
    const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?$/.exec(s);
    if (!m) return s;
    const teile = [];
    teile.push(m[1] ? W[m[1]] : (m[4] ? `Bauer ${m[2]}` : ''));
    if (m[1] && (m[2] || m[3])) teile.push(`${m[2] || ''} ${m[3] || ''}`.trim());
    if (m[4]) teile.push('schlägt');
    teile.push(`${m[5][0]} ${m[5][1]}`);
    if (m[7]) teile.push(`wird ${W[m[7]]}`);
    let t = teile.filter(Boolean).join(' ');
    if (m[8] === '+') t += ', Schach';
    if (m[8] === '#') t += ', Matt';
    return t;
  }
  function sprich(text, fertig) {
    if (!sprache || !text) { if (fertig) fertig(); return; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = stimme ? stimme.lang : 'de-DE';
      if (stimme) u.voice = stimme;
      u.rate = 1.02;
      let fertigT = 0, ok = false;
      const los = () => { if (ok) return; ok = true; clearTimeout(fertigT); if (fertig) fertig(); };
      u.onend = los; u.onerror = los;
      fertigT = setTimeout(los, 4000);                    // falls onend nie kommt (Safari)
      speechSynthesis.speak(u);
    } catch (e) { if (fertig) fertig(); }
  }
  function stumm() { if (sprache) { try { speechSynthesis.cancel(); } catch (e) { /* nichts */ } } }

  /* ============================================================
     OBERFLÄCHE: Liste (malen)
     ============================================================ */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sek = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')}${NB}s`;
  const ruhig = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  let listeEl = null, listeOpts = {};
  const verdrahtet = typeof WeakSet !== 'undefined' ? new WeakSet() : new Set();

  function ergebnisWort(res) {
    if (istSieg(res)) return 'gewonnen';
    if (istRemis(res)) return 'remis';
    return 'verloren';
  }
  function zuletztText(l) {
    if (l.id === 'target') {
      const t = tstand().laeufe;
      const x = t[t.length - 1];
      return x ? `Zuletzt ${x.r} von ${x.n} · Ø ${sek(x.schnitt || 0)}` : '';
    }
    const x = st.l[l.id];
    if (!x) return '';
    if (l.partie) {
      const p = (x.partien || []).filter(beendet).slice(-1)[0];
      return p ? `Zuletzt ${ergebnisWort(p)}${p.zuege ? ` · ${plural(p.zuege, 'Zug', 'Züge')}` : ''}${l.partie.spicken ? ` · ${plural(p.blicke, 'Blick', 'Blicke')}` : ''}` : '';
    }
    if (x.vorlaeufig && !x.geschafft) return x.vorlaeufig === heute() ? 'Vorläufig · ab morgen bestätigen' : 'Vorläufig · heute bestätigen';
    const r = x.laeufe[x.laeufe.length - 1];
    return r ? `Zuletzt ${r.r} von ${r.n} · Ø ${sek(r.schnitt || 0)}` : '';
  }
  const punkte = (l) => {
    if (!l.st || l.st[0] === l.st[1]) return '';
    const x = st.l[l.id], n = l.st[1] - l.st[0] + 1, i = (x ? x.stufe : l.st[0]) - l.st[0] + 1;
    return `<span class="bu-punkte" aria-label="Stufe ${i} von ${n}">${Array.from({ length: n }, (_, k) => `<i${k < i ? ' class="an"' : ''}></i>`).join('')}</span>`;
  };
  function leiterHTML() {
    const n = naechstesLevel(st);
    let gruppe = '';
    const z = [];
    LEVELS.forEach((l) => {
      if (l.g !== gruppe) { gruppe = l.g; z.push(`<div class="bu-gruppe" role="presentation">${esc(l.g)}</div>`); }
      const x = st.l[l.id], ok = !!(x && x.geschafft), vorl = !ok && !!(x && x.vorlaeufig), naechst = n && n.id === l.id;
      const unter = naechst ? `Als Nächstes · ${zuletztText(l) || l.satz}` : (zuletztText(l) || l.satz);
      z.push(`<button type="button" class="bu-stufe${ok ? ' ok' : ''}${vorl ? ' vorl' : ''}${naechst ? ' naechst' : ''}" data-bu-auf="${l.id}" aria-label="Level ${l.nr}: ${esc(l.name)}${ok ? ', geschafft' : vorl ? ', vorläufig' : ''}">
        <span class="bu-nr">${l.nr}</span>${ikon(l.id)}
        <span class="bt-rt"><b>${esc(l.name)}</b><small>${esc(unter)}</small></span>
        ${ok ? '' : punkte(l)}<span class="bu-haken${ok ? ' an' : vorl ? ' halb' : ''}" aria-hidden="true">${ok || vorl ? HAKEN : PFEIL}</span></button>`);
    });
    return `<div class="bu-leiter">${z.join('')}</div>`;
  }

  function malen(container, opts) {
    if (!container) return;
    stand(); tstand();
    listeEl = container; listeOpts = opts || {};
    const extra = [];
    if (typeof listeOpts.partieSehend === 'function') extra.push(`<button type="button" class="bu-klein" data-bu-extern="partieSehend">${ikon('partieSehend')}<span class="bt-rt"><b>Partie sehend</b><small>Mit Brett gegen die KI</small></span><span class="bu-pf" aria-hidden="true">${PFEIL}</span></button>`);
    if (typeof listeOpts.brille === 'function') extra.push(`<button type="button" class="bu-klein" data-bu-extern="brille">${ikon('brille')}<span class="bt-rt"><b>Auf der Brille</b><small>Even G2 · Kopf, Stimme, Lehrer</small></span><span class="bu-pf" aria-hidden="true">${PFEIL}</span></button>`);
    if (typeof listeOpts.kursMix === 'function') extra.push(`<button type="button" class="bu-klein" data-bu-extern="kursMix">${ikon('kursMix')}<span class="bt-rt"><b>Kurs-Mix</b><small>Die 64 Schritte frei gemischt</small></span><span class="bu-pf" aria-hidden="true">${PFEIL}</span></button>`);
    container.innerHTML = `<div class="bu-abschnitt">${leiterHTML()}${extra.length ? `<div class="bu-extra">${extra.join('')}</div>` : ''}</div>`;
    container.hidden = false;
    if (!verdrahtet.has(container)) {
      verdrahtet.add(container);
      container.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bu-auf], [data-bu-extern]');
        if (!b || !container.contains(b)) return;
        e.preventDefault();
        if (b.dataset.buExtern) { const f = listeOpts[b.dataset.buExtern]; if (typeof f === 'function') f(); return; }
        oeffne(b.dataset.buAuf);
      });
    }
  }
  function neuMalen() { if (listeEl && listeEl.isConnected) malen(listeEl, listeOpts); }

  /* ============================================================
     OBERFLÄCHE: Läufer
     ============================================================ */
  let el = null, offen = false, R = null, L = null;
  let pilleT = 0, zeigT = 0, phaseT = 0, verbergT = 0;
  const $ = (s) => el.querySelector(s);
  const glyph = (t, c) => (typeof LearnChessBoard !== 'undefined' && LearnChessBoard && typeof LearnChessBoard.glyph === 'function'
    ? LearnChessBoard.glyph(t, c) : `<b class="bt-uc ${c}" aria-hidden="true">${UC[t]}&#xFE0E;</b>`);
  const TON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="f" d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z"/><path class="w" d="M13.5 7.2a4 4 0 0 1 0 5.6M15.6 5.2a7 7 0 0 1 0 9.6"/></svg>';
  const OHR = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 13a6 6 0 1 1 12 0c0 3-2 4.2-3.2 5.6-1 1.2-1 2.4-1.8 3.6a3.5 3.5 0 0 1-6.3-1.4"/><path d="M13.5 13.2a2.5 2.5 0 0 1 5 0"/></svg>';
  const NUR_HOEREN = ['zugfolge', 'nachbauen', 'langpartie'];

  function bauen() {
    el = document.createElement('div');
    el.className = 'bt bu';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `
      <div class="bu-blitz" aria-hidden="true"></div>
      <header class="bt-kopf bu-kopf">
        <button type="button" class="bt-zu" data-bu-zu aria-label="Zurück">${ZURUECK}</button>
        <div class="bt-titel"><small data-bu-unter></small><b data-bu-titel></b></div>
        <button type="button" class="bt-rund bt-ton" data-bu-ton aria-label="Vorlesen" aria-pressed="false">${TON}</button>
        <button type="button" class="bt-rund bu-sicht" data-bu-sicht hidden></button>
      </header>
      <div class="bu-pille" data-bu-pille aria-live="polite"></div>
      <section class="bu-lauf" data-bu-lauf></section>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-bu-zu]')) { zu(); return; }
      if (e.target.closest('[data-bu-ton]')) { tonUmschalten(); return; }
      if (e.target.closest('[data-bu-sicht]')) seiteSetzen();
    });
    el.addEventListener('pointerdown', tipp);
    el.addEventListener('contextmenu', (e) => { if (e.target.closest('.bu-rb')) e.preventDefault(); });
    window.addEventListener('resize', () => { if (offen) brettGroesse(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { sichern(); targetSichern(); }            // beim Wegwechseln nichts verlieren
      if (!R) return;
      if (document.hidden) R.weg = performance.now();
      else if (R.weg) { const d = performance.now() - R.weg; R.seit += d; R.aktiv += d; R.weg = 0; }
    });
    window.addEventListener('pagehide', () => { sichern(); targetSichern(); });
    if (sprache) { stimmeWaehlen(); try { speechSynthesis.addEventListener('voiceschanged', stimmeWaehlen); } catch (e) { /* alte Safari */ } }
  }

  /* Schalter: Target/Brett-Übungen = Sicht, Eröffnung blind = Seite, sonst keiner (ein runder Knopf mit König) */
  const MIT_SICHT = ['target', 'feldname', 'spaziergang', 'allefelder', 'springertour', 'zugfolge', 'merken', 'nachbauen', 'langpartie'];
  function schalter() { return L.ue === 'eroeffnung' ? 'seite' : MIT_SICHT.indexOf(L.ue) >= 0 ? 'sicht' : ''; }
  function sichtJetzt() { return L.ue === 'target' ? tstand().sicht : st.sicht; }
  function seiteSetzen() {
    const art = schalter();
    if (!art) return;
    const w = (art === 'seite' ? st.seite : sichtJetzt()) === 'w' ? 'b' : 'w';
    if (art === 'seite') st.seite = w;
    else if (L.ue === 'target') { tstand().sicht = w; targetSichern(); }
    else st.sicht = w;
    sichern();
    segMalen();
    stumm();
    neueAufgabe();
  }
  function segMalen() {
    const art = schalter(), b = $('[data-bu-sicht]');
    b.hidden = !art;
    if (!art) return;
    const v = art === 'seite' ? st.seite : sichtJetzt();
    b.innerHTML = `<span class="bu-fg">${glyph('k', v)}</span>`;
    b.setAttribute('aria-label', `${art === 'seite' ? 'Deine Seite' : 'Sicht'}: ${v === 'w' ? 'Weiss' : 'Schwarz'} · tippen zum Wechseln`);
  }
  function tonMalen() {
    const b = $('[data-bu-ton]');
    b.hidden = !sprache;
    b.classList.toggle('an', !!st.ton);
    b.setAttribute('aria-pressed', String(!!st.ton));
    b.setAttribute('aria-label', st.ton ? 'Vorlesen an' : 'Vorlesen aus');
  }
  function tonUmschalten() {
    st.ton = !st.ton;
    sichern();
    tonMalen();
    if (st.ton) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { /* nichts */ } } else stumm();
  }
  function kopfMalen(extra) {
    const x = lst(st, L.id);
    const n = L.st ? L.st[1] - L.st[0] + 1 : 1, i = L.st ? x.stufe - L.st[0] + 1 : 1;
    const dots = n > 1 ? ` · ${'●'.repeat(i)}${'○'.repeat(n - i)}` : '';
    const zustand = x.geschafft ? ' · geschafft' : x.vorlaeufig ? ' · vorläufig' : '';
    $('[data-bu-unter]').textContent = extra || `Level ${L.nr}${zustand}${dots}`;
    $('[data-bu-unter]').classList.toggle('bu-orange', !!extra || !!x.geschafft);
    $('[data-bu-titel]').textContent = L.name;
  }

  function ctx() { return { sicht: sichtJetzt(), seite: st.seite }; }
  function neueAufgabe() {
    clearTimeout(phaseT); clearTimeout(verbergT);
    const x = lst(st, L.id);
    const sperre = L.ue === 'target' ? 6 : L.ue === 'puzzle' || L.ue === 'matt2' ? 50 : 8;
    let a = null;
    for (let i = 0; i < 20; i++) {
      a = GEN[L.ue](x.stufe, Math.random, ctx());
      if (R.zuletzt.indexOf(a.key) < 0) break;
    }
    R.zuletzt.push(a.key);
    while (R.zuletzt.length > sperre) R.zuletzt.shift();
    R.a = a; R.fi = 0;
    frageStart();
  }

  /* ---------- Merk-Phase vor einer Frage: 600 ms ruhig, dann Züge nacheinander / Stellung kurz ---------- */
  function zeigenStart(z) {
    R.phase = 'pause';
    R.z = z;
    const lauf = $('[data-bu-lauf]');
    lauf.className = 'bu-lauf';
    lauf.innerHTML = `<div class="bu-oben voll"><small class="bu-fr">${esc(z.frage)}</small><b class="bu-gross g2 bu-leise">&nbsp;</b></div><div class="bu-unten"><p class="bu-tipp">&nbsp;</p></div>`;
    phaseT = setTimeout(() => {
      if (!R || R.phase !== 'pause') return;
      R.phase = 'zeigen';
      if (z.art === 'folge') { R.zi = 0; folgeMalen(); return; }
      lauf.innerHTML = `<div class="bu-oben"><small class="bu-fr">${esc(z.frage)}</small></div>
        <div class="bu-bwrap"><div class="bu-rb" data-bu-brett>${brettHTML({ sicht: z.sicht, fen: z.fen })}</div></div>
        <div class="bu-unten"><p class="bu-tipp">Tippen, wenn du sie hast</p></div>`;
      lauf.className = 'bu-lauf mit-brett';
      brettGroesse();
      phaseT = setTimeout(zeigenEnde, z.ms);
    }, PAUSE_MS);
  }
  const nurHoeren = () => !!st.ton && sprache && NUR_HOEREN.indexOf(L.ue) >= 0;
  function folgeMalen() {
    const z = R.z, lauf = $('[data-bu-lauf]');
    const hoeren = nurHoeren();
    lauf.className = 'bu-lauf';
    lauf.innerHTML = `<div class="bu-oben voll"><small class="bu-fr">${esc(z.frage)}</small>
      ${hoeren ? `<span class="bu-ohr bu-neu" aria-label="Nur hören">${OHR}</span>` : `<b class="bu-gross g2 bu-neu">${esc(z.zuege[R.zi])}</b>`}</div>
      <div class="bu-unten"><p class="bu-tipp">${hoeren ? 'Nur hören · tippen = weiter' : 'Tippen = schneller'}</p></div>`;
    clearTimeout(phaseT);
    const zi = R.zi;
    if (st.ton && sprache) sprich(sprechText(z.san[zi]), () => { if (R && R.phase === 'zeigen' && R.zi === zi) phaseT = setTimeout(folgeWeiter, 350); });
    else phaseT = setTimeout(folgeWeiter, z.ms);
  }
  function folgeWeiter() {
    if (!R || R.phase !== 'zeigen') return;
    R.zi++;
    if (R.zi >= R.z.zuege.length) zeigenEnde(); else folgeMalen();
  }
  function zeigenEnde() {
    if (!R || R.phase !== 'zeigen') return;
    clearTimeout(phaseT);
    R.sperre = performance.now() + 350;
    R.f._gezeigt = true;
    frageStart();
  }

  /* ---------- Frage ---------- */
  function frageStart() {
    R.f = R.a.fragen[R.fi];
    if (R.f.zeigen && !R.f._gezeigt) { zeigenStart(R.f.zeigen); return; }
    R.phase = 'frage';
    R.seit = performance.now();
    R.in = { name: { f: '', r: '' }, felder: [], weg: [], von: '', tasten: '' };
    frageMalen();
    if (st.ton && R.f.vorlesen) sprich(sprechText(R.f.vorlesen));
  }
  function grossKlasse(t) { const n = String(t).length; return n <= 3 ? 'g1' : n <= 9 ? 'g2' : n <= 18 ? 'g3' : 'g4'; }
  function frageMalen() {
    const f = R.f, lauf = $('[data-bu-lauf]');
    const brett = f.brett !== undefined && f.brett !== null && ['feld', 'felder', 'weg', 'zug', 'name'].indexOf(f.art) >= 0;
    const ziel = L.ue === 'target';
    const teile = [];
    if (f.liste) teile.push(`<div class="bu-liste">${f.liste.map(([w, t]) => `<div><span>${w}</span><b>${esc(t) || '–'}</b></div>`).join('')}</div>`);
    if (f.frage) teile.push(f.gross ? `<small class="bu-fr">${esc(f.frage)}</small>` : `<b class="bu-frage">${esc(f.frage)}</b>`);
    if (f.gross) teile.push(`<b class="bu-gross ${ziel ? 'g0' : grossKlasse(f.gross)}">${esc(f.gross)}</b>`);
    if (f.zugtext) teile.push(`<p class="bu-zugtext">${esc(f.zugtext)}</p>`);
    if (f.zusatz) teile.push(`<p class="bu-zusatz">${esc(f.zusatz)}</p>`);
    if (f.art === 'name' || f.art === 'zug') teile.push(`<span class="bu-eingabe" data-bu-eingabe></span>`);
    const sicht = brett ? (f.brett.sicht || sichtJetzt()) : 'w';
    lauf.className = `bu-lauf${brett ? ' mit-brett' : ''}${ziel ? ' ziel' : ''}${f.liste ? ' mit-liste' : ''}`;
    const sig = brett ? `${sicht}|${f.brett.fen || ''}|${(f.brett.mark || []).join()}` : '';
    const altB = lauf.querySelector('[data-bu-brett]');
    const behalten = brett && altB && altB.dataset.sig === sig && !f.brett.mark;
    const brettTeil = brett ? `<div class="bu-bwrap"><div class="bu-rb" data-bu-brett data-sig="${sig}">${brettHTML({ sicht, fen: f.brett.fen, mark: f.brett.mark })}</div></div>` : '';
    if (behalten) {
      // gleiches leeres Brett: stehen lassen, damit das Lösungsfeld weiter aufleuchten kann (wie Target)
      lauf.querySelector('.bu-oben').innerHTML = teile.join('');
      lauf.querySelector('.bu-unten').innerHTML = eingabeHTML(f);
      altB.querySelectorAll('.sel, .weg, .an').forEach((q) => q.classList.remove('sel', 'weg', 'an'));
    } else {
      lauf.innerHTML = `<div class="bu-oben${brett ? '' : ' voll'}">${teile.join('')}</div>${brettTeil}<div class="bu-unten">${eingabeHTML(f)}</div>`;
    }
    if (!behalten) brettGroesse(); else { const o = lauf.querySelector('.bu-oben'); if (o && o.scrollHeight > o.clientHeight + 1) brettGroesse(); }
    if (f.verbergen) verbergT = setTimeout(() => { const q = lauf.querySelector('.bu-q.mark'); if (q) q.classList.remove('mark'); }, f.verbergen);
    eingabeMalen();
  }
  /* Brett so gross wie Platz ist: Breite, aber nie höher als der Rest unter Aufgabe und über der Eingabe.
     Einmal messen pro neuem Brett (kein Lauf pro Bild), damit das Brett zwischen gleichen Aufgaben stillsteht. */
  function brettGroesse() {
    const lauf = $('[data-bu-lauf]'), rb = lauf.querySelector('.bu-rb');
    if (!rb) return;
    const o = lauf.querySelector('.bu-oben'), u = lauf.querySelector('.bu-unten');
    const gap = parseFloat(getComputedStyle(lauf).rowGap) || 12;
    const kinder = o ? Array.from(o.children).filter((c) => !c.hidden) : [];
    const oh = kinder.reduce((a, c) => a + c.offsetHeight, 0) + Math.max(0, kinder.length - 1) * 6;
    const uh = u && u.offsetHeight ? u.offsetHeight + gap : 0;
    const frei = lauf.clientHeight - 4 - oh - gap - uh - (L.ue === 'target' ? 110 - Math.min(110, oh) : 8);
    const bw = Math.floor(Math.max(150, Math.min(lauf.clientWidth, 520, frei)));
    lauf.style.setProperty('--bu-bw', `${bw}px`);
  }
  function brettHTML(o) {
    const reihen = o.sicht === 'b' ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const linien = o.sicht === 'b' ? FL.split('').reverse() : FL.split('');
    const m = o.fen ? fenMap(o.fen) : {};
    const mk = new Set(o.mark || []);
    const namen = !(L && (L.ue === 'target' || L.ue === 'feldname'));   // sonst stünde die Lösung auf dem Brett
    const z = [];
    reihen.forEach((r) => linien.forEach((c) => {
      const s = c + r, p = m[s];
      z.push(`<div class="bu-q ${dunkel(s) ? 'd' : 'h'}${mk.has(s) ? ' mark' : ''}" data-q="${s}"${namen ? ` data-n="${s}"` : ''}>${p ? glyph(p.t, p.c) : ''}</div>`);
    }));
    return z.join('');
  }
  const FIG_W = ['K', 'D', 'T', 'L', 'S', 'B'];
  const FT = { K: 'k', D: 'q', T: 'r', L: 'b', S: 'n', B: 'p' };
  function eingabeHTML(f) {
    switch (f.art) {
      case 'zwei': return `<div class="bt-knoepfe">${f.optionen.map((o, i) => `<button type="button" data-bu-wert="${i}"${i === 1 && /^Dunkel$/.test(o) ? ' class="dunkel"' : ''}>${esc(o)}<kbd>${i ? '→' : '←'}</kbd></button>`).join('')}</div>`;
      case 'wahl': return `<div class="bt-wahl sp1">${f.optionen.map((o, i) => `<button type="button" data-bu-wert="${i}"><kbd>${i + 1}</kbd>${esc(o)}</button>`).join('')}</div>`;
      case 'zahl': { const [lo, hi] = f.bereich; const z = []; for (let i = lo; i <= hi; i++) z.push(`<button type="button" data-bu-wert="${i}">${i}</button>`); return `<div class="bu-zahlen" style="grid-template-columns:repeat(${hi - lo + 1},minmax(0,1fr))">${z.join('')}</div>`; }
      case 'figur': {
        const reihe = (c) => `<div class="bt-f6">${FIG_W.map((k) => { const kk = c === 'w' ? k : k.toLowerCase(); return `<button type="button" data-bu-wert="${kk}" aria-label="${c === 'w' ? 'weiss' : 'schwarz'} ${NAME[FT[k]]}"><span class="bt-fg">${glyph(FT[k], c)}</span><small>${k}</small></button>`; }).join('')}</div>`;
        return `<div class="bt-figuren">${reihe('w')}${reihe('b')}<button type="button" class="bt-leer" data-bu-wert="">Leer<kbd>0</kbd></button></div>`;
      }
      case 'name': return `<div class="bt-tasten"><div class="bt-r8">${FL.split('').map((c) => `<button type="button" data-bu-name="${c}">${c}</button>`).join('')}</div>
        <div class="bt-r8">${'12345678'.split('').map((c) => `<button type="button" data-bu-name="${c}">${c}</button>`).join('')}</div></div>`;
      case 'felder': return `<button type="button" class="bt-start" data-bu-fertig>Fertig<kbd>↵</kbd></button>`;
      default: return '';
    }
  }
  function eingabeMalen() {
    const e = el.querySelector('[data-bu-eingabe]');
    if (!e) return;
    let t = '';
    if (R.f.art === 'name') t = `${R.in.name.f || '·'}${R.in.name.r || '·'}`;
    if (R.f.art === 'zug') t = R.in.tasten ? R.in.tasten : R.in.von ? `${R.in.von}–` : '';
    e.textContent = t;
    e.hidden = !t;
    el.querySelectorAll('[data-bu-name]').forEach((b) => b.classList.toggle('an', b.dataset.buName === R.in.name.f || b.dataset.buName === R.in.name.r));
  }

  /* ---------- Eingaben ---------- */
  function vorphaseWeiter() {
    if (R.phase === 'pause') return;
    if (R.z.art === 'folge') { stumm(); folgeWeiter(); } else zeigenEnde();
  }
  function tipp(e) {
    if (!R || !offen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (R.phase === 'zeigen' || R.phase === 'pause') {
      if (e.target.closest('.bu-kopf')) return;
      e.preventDefault();
      vorphaseWeiter();
      return;
    }
    if (R.sperre && performance.now() < R.sperre) { e.preventDefault(); return; }   // schnelles Weitertippen beantwortet nichts aus Versehen
    const q = e.target.closest('[data-q]');
    if (q && el.contains(q)) { e.preventDefault(); feldTipp(q.dataset.q); return; }
    const w = e.target.closest('[data-bu-wert]');
    if (w) { e.preventDefault(); wert(w.dataset.buWert); return; }
    const n = e.target.closest('[data-bu-name]');
    if (n) { e.preventDefault(); nameTaste(n.dataset.buName); return; }
    if (e.target.closest('[data-bu-fertig]')) { e.preventDefault(); fertig(); }
  }
  function wert(v) {
    const f = R.f;
    if (f.art === 'zwei' || f.art === 'wahl' || f.art === 'zahl') { const n = Number(v); if (f.art === 'zahl' ? n >= f.bereich[0] && n <= f.bereich[1] : n >= 0 && n < f.optionen.length) antwort(n); }
    else if (f.art === 'figur') antwort(v);
  }
  function nameTaste(c) {
    if (R.f.art !== 'name') return;
    if (/[a-h]/.test(c)) R.in.name.f = c; else if (/[1-8]/.test(c)) R.in.name.r = c;
    eingabeMalen();
    if (R.in.name.f && R.in.name.r) antwort(R.in.name.f + R.in.name.r);
  }
  function qEl(s) { return el.querySelector(`[data-q="${s}"]`); }
  function feldTipp(s) {
    const f = R.f;
    if (f.art === 'feld') { antwort(s); return; }
    if (f.art === 'felder') {
      const i = R.in.felder.indexOf(s);
      if (i >= 0) R.in.felder.splice(i, 1); else R.in.felder.push(s);
      const q = qEl(s); if (q) q.classList.toggle('sel', i < 0);
      return;
    }
    if (f.art === 'weg') {
      if (s === f.start && !R.in.weg.length) return;
      R.in.weg.push(s);
      const q = qEl(s); if (q) q.classList.add('weg');
      if (wegStand(f, R.in.weg) !== 'weiter') antwort(R.in.weg.slice());
      return;
    }
    if (f.art === 'zug') {
      if (!R.in.von) { R.in.von = s; const q = qEl(s); if (q) q.classList.add('sel'); eingabeMalen(); return; }
      if (R.in.von === s) { R.in.von = ''; const q = qEl(s); if (q) q.classList.remove('sel'); eingabeMalen(); return; }
      antwort(R.in.von + s);
    }
  }
  function fertig() { if (R && R.phase === 'frage' && R.f.art === 'felder') antwort(R.in.felder.slice()); }

  function antwort(ist) {
    const f = R.f, jetzt = performance.now();
    const r = pruefe(f, ist);
    const ms = Math.max(0, jetzt - R.seit);
    R.antworten.push({ r, ms, soll: f.soll, ist });
    const iso = heute(), x = lst(st, L.id);
    x.tage[iso] = (x.tage[iso] || 0) + Math.min(60, (jetzt - R.aktiv) / 1000);
    R.aktiv = jetzt;
    const ein = eintragen(st, L.id, r, iso);
    if (R.antworten.length % 5 === 0 || ein.vorlaeufigJetzt || ein.geschafftJetzt) sichern();
    blitz(r);
    stumm();
    if (!r) fehlerZeigen(f, ist);
    if (ein.geschafftJetzt) kopfMalen(`Level ${L.nr} geschafft`);
    else if (ein.vorlaeufigJetzt) kopfMalen(`Level ${L.nr} vorläufig · morgen bestätigen`);
    else kopfMalen();
    let weiter = null;
    if (R.a.naechste) weiter = R.a.naechste(r, ist);
    else { R.fi++; weiter = R.fi < R.a.fragen.length ? R.a.fragen[R.fi] : null; }
    if (weiter) { R.fi = R.a.fragen.indexOf(weiter); frageStart(); return; }
    if (R.a.ende && r) pille(`${R.a.ende} · Linie zu Ende`, 'gut');
    neueAufgabe();
  }
  function blitz(richtig) {
    const b = $('.bu-blitz');
    if (!b.animate) { b.style.background = richtig ? GRUEN : ROT; setTimeout(() => { b.style.background = 'transparent'; }, 160); return; }
    b.animate([{ backgroundColor: richtig ? GRUEN : ROT }, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: ruhig() ? 200 : 340, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
  function pille(text, art) {
    const p = $('[data-bu-pille]');
    p.textContent = text;
    p.className = `bu-pille an ${art || ''}`;
    clearTimeout(pilleT);
    pilleT = setTimeout(() => { p.className = 'bu-pille'; }, art === 'gut' ? 1400 : 2200);
  }
  function fehlerZeigen(f, ist) {
    if (f.loesung) pille(f.loesung, 'nein');
    // auf dem (gleichen leeren) Brett leuchtet die Lösung kurz auf; das nächste Brett wird dafür stehen gelassen
    clearTimeout(zeigT);
    const felder = (f.zeig || []).slice();
    const falsch = L.ue === 'target' ? [] : f.art === 'feld' ? [ist] : f.art === 'felder' ? (ist || []).filter((s) => f.soll.indexOf(s) < 0) : [];
    setTimeout(() => {
      felder.forEach((s) => { const q = qEl(s); if (q) q.classList.add('zeig'); });
      falsch.forEach((s) => { const q = qEl(s); if (q) q.classList.add('nein'); });
      zeigT = setTimeout(() => el.querySelectorAll('.bu-q.zeig, .bu-q.nein').forEach((q) => q.classList.remove('zeig', 'nein')), f.art === 'feld' && L.ue === 'target' ? 650 : 1100);
    }, 0);
  }

  /* ---------- Tasten (Mac) ---------- */
  function taste(e) {
    if (!offen || !R) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();                                   // Brett und Cockpit darunter schlafen
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); zu(); return; }
    if (k === ' ') { e.preventDefault(); seiteSetzen(); return; }
    if (R.phase === 'zeigen' || R.phase === 'pause') { if (k === 'Enter' || k === 'ArrowRight') { e.preventDefault(); vorphaseWeiter(); } return; }
    const f = R.f;
    if (f.art === 'zwei' && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); antwort(k === 'ArrowLeft' ? 0 : 1); return; }
    if (f.art === 'wahl' && /^[1-4]$/.test(k) && Number(k) <= f.optionen.length) { e.preventDefault(); antwort(Number(k) - 1); return; }
    if (f.art === 'zahl' && /^[0-9]$/.test(k)) { e.preventDefault(); wert(k); return; }
    if (f.art === 'figur') {
      if (k === '0' || k === '-') { e.preventDefault(); antwort(''); return; }
      if (/^[KDTLSB]$/i.test(k)) { e.preventDefault(); antwort(k); return; }
      return;
    }
    if (f.art === 'name' && /^[a-h1-8]$/.test(k)) { e.preventDefault(); nameTaste(k); return; }
    if (['feld', 'felder', 'weg', 'zug'].indexOf(f.art) >= 0) {
      if (k === 'Enter' && f.art === 'felder') { e.preventDefault(); fertig(); return; }
      if (k === 'Backspace') { e.preventDefault(); R.in.tasten = R.in.tasten.slice(0, -1); eingabeMalen(); return; }
      if (/^[a-h1-8]$/.test(k)) {
        e.preventDefault();
        const t = R.in.tasten + k;
        R.in.tasten = /^[a-h]([1-8]([a-h][1-8]?)?)?$/.test(t) ? t : (/^[a-h]$/.test(k) ? k : R.in.tasten);
        if (f.art === 'zug') { eingabeMalen(); if (R.in.tasten.length === 4) { const z = R.in.tasten; R.in.tasten = ''; antwort(z); } return; }
        if (R.in.tasten.length === 2) { const s = R.in.tasten; R.in.tasten = ''; feldTipp(s); }
      }
    }
  }

  /* ---------- auf / zu ---------- */
  function levelVon(id) {
    if (typeof id === 'number') return LEVELS[id - 1] || null;
    if (LV[id]) return LV[id];
    const m = /^L?(\d+)$/i.exec(String(id || ''));
    if (m) return LEVELS[Number(m[1]) - 1] || null;
    return LEVELS.find((l) => l.ue === id) || null;
  }
  function oeffne(id) {
    stand(); tstand();
    const l = levelVon(id);
    if (!l) return false;
    if (!st.start) { st.start = heute(); sichern(); }
    if (l.partie) { partieStarten(l); return true; }
    if (!CH() && ['target', 'farbe', 'feldname', 'diagonale', 'spaziergang', 'erreicht', 'springerweg', 'allefelder', 'springertour'].indexOf(l.ue) < 0) {
      console.warn('[BrettUebungen] chess.js fehlt'); return false;
    }
    if (offen) zuStill();
    if (!el) bauen();
    L = l;
    // Brett.oeffne() setzt Geschwister von .bt auf inert; existierte dieses Fenster schon, wäre es sonst nicht antippbar
    el.inert = false; el.removeAttribute('inert');
    el.setAttribute('aria-label', `Level ${l.nr} · ${l.name}`);
    R = { antworten: [], zuletzt: [], a: null, fi: 0, f: null, z: null, phase: '', seit: 0, aktiv: performance.now(), weg: 0, in: null };
    el.hidden = false;
    offen = true;
    window.addEventListener('keydown', taste, true);
    kopfMalen(); segMalen(); tonMalen();
    $('[data-bu-pille]').className = 'bu-pille';
    neueAufgabe();
    return true;
  }
  /* Partie-Levels: opts.blindpartie(o) reicht o an BrettBlindpartie.oeffne weiter.
     zurueck({ergebnis: sieg|remis|niederlage|aufgabe|offen, beendet, eigeneZuege, blicke, …}) kommt beim Schliessen; Dauer misst dieses Modul selbst. */
  function partieStarten(l) {
    const p = l.partie, seit = Date.now();
    const o = { elo: p.elo, spicken: p.spicken, level: l.nr };
    if (p.art === 'matt') Object.assign(o, { fen: mattStartFen(p.figur, Math.random), farbe: 'w', ziel: 'matt', zugGrenze: p.zugGrenze, fragen: false });
    if (p.art === 'mittel') { const m = mittelStartFen(Math.random); Object.assign(o, { fen: m.fen, farbe: m.farbe }); }
    o.zurueck = (res) => { partieEintragen(st, l.id, res || null, heute(), Math.min(3 * 3600, (Date.now() - seit) / 1000)); sichern(); neuMalen(); };
    const f = typeof listeOpts.blindpartie === 'function' ? listeOpts.blindpartie : (typeof BrettBlindpartie !== 'undefined' ? (x) => BrettBlindpartie.oeffne(x) : null);
    if (typeof f === 'function') f(o);
  }
  function rundeSichern() {
    if (!R || !L) return;
    const a = R.antworten;
    if (a.length >= MIN_SPEICHERN) {
      const r = a.filter((x) => x.r).length, schnitt = Math.round(a.reduce((s, x) => s + x.ms, 0) / a.length);
      if (L.ue === 'target') {
        const t = tstand();
        t.laeufe.push({ am: new Date().toISOString(), sicht: t.sicht, n: a.length, r, schnitt, fehler: a.filter((x) => !x.r).slice(-30).map((x) => [x.soll, x.ist]) });
        t.laeufe = t.laeufe.slice(-TARGET_MAX);
        targetSichern();
      }
      const x = lst(st, L.id);
      x.laeufe.push({ am: new Date().toISOString(), n: a.length, r, schnitt });
      x.laeufe = x.laeufe.slice(-LAEUFE_MAX);
    }
    sichern();
  }
  function zuStill() {
    clearTimeout(phaseT); clearTimeout(verbergT); clearTimeout(zeigT); clearTimeout(pilleT);
    stumm();
    rundeSichern();
    R = null; offen = false;
    if (el) el.hidden = true;
    window.removeEventListener('keydown', taste, true);
  }
  function zu() {
    if (!el || !offen) return;
    const id = L && L.id;
    zuStill();
    neuMalen();
    if (listeEl && id) { const b = listeEl.querySelector(`.bu-stufe[data-bu-auf="${id}"]`); if (b) b.focus({ preventScroll: true }); }
  }

  /* ---------- Selbsttest (Browser-Konsole) ---------- */
  function selftest() {
    const fehler = [];
    if (!CH()) return { ok: false, fehler: ['chess.js fehlt'] };
    const rnd = seed(7);
    LEVELS.filter((l) => l.ue).forEach((l) => {
      for (let s = l.st[0]; s <= l.st[1]; s++) {
        for (let i = 0; i < 3; i++) {
          let a;
          try { a = GEN[l.ue](s, rnd, { sicht: i % 2 ? 'b' : 'w', seite: i % 2 ? 'b' : 'w' }); } catch (e) { fehler.push(`${l.id} s${s}: ${e.message}`); continue; }
          a.fragen.forEach((f) => { if (!pruefe(f, f.soll[0] && f.art === 'zug' ? f.soll[0] : f.soll)) fehler.push(`${l.id} s${s}: Lösung wird nicht angenommen`); });
        }
      }
    });
    LINIEN.forEach((Li) => { if (linieZuege(Li).length !== Li.zuege.length) fehler.push(`Linie ${Li.name} nicht legal`); });
    if (puzzlePool(1).length < 20) fehler.push('zu wenige Puzzles');
    return { ok: !fehler.length, fehler };
  }

  return {
    malen, oeffne, offen: () => offen, zu, UEBUNGEN, LEVELS, selftest,
    _frage: () => (R && R.phase === 'frage' ? R.f : null), _phase: () => (R ? R.phase : ''),
    _intern: { GEN, pruefe, wegStand, LINIEN, PARTIEN, linieZuege, eintragen, partieEintragen, partieZaehlt, naechstesLevel, erledigt,
      fenMap, figurenListe, sanDe, sprechText, mattZuege, legal, spiegeln, seed, kdist, ziele, figurenZahl, leerStand, taktiken, puzzlePool, matt2Daten, matt2Pool,
      zaehesteAntwort, mattStartFen, mittelStartFen, IKON, FIGUR_IKON, BAND, FENSTER, GESCHAFFT_MIN, ZIEL_SEK, PARTIE_SEK, MIN_PARTIE_ZUEGE, MAX_BLICKE, RTEXT, stand },
  };
})();
window.BrettUebungen = BrettUebungen;
