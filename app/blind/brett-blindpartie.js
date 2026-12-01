/* ============================================================
   Blindpartie — eine ganze Partie gegen den Computer, ohne Brett (9.11.2026, Bauvertrag
   jarvis-deploy/BLINDSCHACH-UEBUNGEN-VERTRAG.md, Abschnitt „Blindpartie (B)“; Nacharbeit nach Kritik am selben Tag).

   Justin will in einem Monat blind spielen. Die Partie ist die Spitze der Leiter: alles andere übt Teile, hier
   kommt alles zusammen. Oben steht der letzte Zug gross als Text und wird auf Deutsch angesagt („Springer f6.
   Schach.“), darunter die Zugliste in deutscher Notation (K D T L S).

   Zwei Arten zu spielen:
   - BLIND (blind:true, Standard für Levels ohne Spicken): keine Liste der erlaubten Züge, die Zugliste zeigt nur den
     letzten Zug beider Seiten. Eingabe über das leere, unbeschriftete Brett (Von, Nach) oder ein Notations-Tastenfeld
     (K D T L S, a–h, 1–8, x, 0-0, 0-0-0, Enter), am Mac per Tastatur. Ein illegaler Versuch blitzt rot und wird
     gezählt: das ist das eigentliche Mass, ob das Bild im Kopf noch stimmt. Kontrollfragen (fragen:true) alle 6–10
     eigenen Züge vor deinem Zug: „Wo steht dein Läufer c1 jetzt?“, „Was steht auf f6?“, „Wird dein Springer auf f3
     angegriffen?“.
   - MIT HILFE (Levels mit Spicken, freies Spiel): zusätzlich die Knöpfe mit allen erlaubten Zügen als Schalter.
   „Brett zeigen“ (halten) nur, wenn Spicken erlaubt ist, und zählt die Blicke. Zurücknehmen bis 2 s nach dem eigenen
   Zug (auch wenn der Computer schon geantwortet hat: dann beide Halbzüge), blind höchstens 1× pro Partie.
   Nach der Partie: Bilanz (illegal, Kontrollfragen, längste fehlerfreie Strecke, Blicke) und „Hier wurde dein Bild
   unscharf“: der erste Zug mit illegalem Versuch oder falscher Kontrollfrage, mit der Stellung dazu.

   Regeln macht chess.js (Umwandlung, Rochade, en passant, Matt, Patt, dreifache Wiederholung, 50 Züge, zu wenig
   Material). Der Gegner ist LearnChessEngine (Stockfish lokal, Fehlermodell pickHumanlike in chooseMove). Die Engine
   läuft nur, solange das Fenster offen ist: erzeugt beim ersten Zug des Computers, beim Schliessen beendet.

   Schnittstelle:
     BrettBlindpartie.oeffne({zurueck, elo?, farbe?('w'|'b'|'zufall'), spicken?, level?, eingabe?('blind'|'knoepfe'),
       fragen?, fen?, ziel?('matt'), zugGrenze?})
   Mit elo (oder fen) startet sofort eine Partie (Level-Leiter aus brett-uebungen.js), sonst kommt das Start-Blatt.
   Läuft eine andere Partie, fragt der Kopf ruhig „weiterspielen oder neu?“ (neu = alte als abgebrochen ablegen).
   fen: Start ab Stellung, Farbe = wer am Zug ist, wenn nicht gesetzt. ziel:'matt' + zugGrenze: Sieg nur bei Matt
   innerhalb der Grenze (eigene Züge), alles andere ist eine Niederlage.
   Beim Schliessen: zurueck({ergebnis:'sieg'|'remis'|'niederlage'|'aufgabe'|'offen', beendet, elo, spicken, level,
   zuege, eigeneZuege, blicke, illegal, fragenRichtig, fragenFalsch, strecke, zurueckgenommen, ziel, zugGrenze}):
   das beste in dieser Sitzung beendete Ergebnis, sonst 'offen' mit beendet:false (die laufende Partie bleibt als
   laufend liegen und zählt nicht als Partie).

   Speicher localStorage 'jait.blindpartie.v1':
     { einst: {elo, farbe, spicken, knoepfe, fragen, vorlesen, eingabe:'knoepfe'|'brett'|'tasten'},
       laufend: {am, elo, farbe, spicken, blind, fragen, level, start, ziel, grenze, sans:[SAN englisch], blicke,
         illegal, fragenR, fragenF, strecke, besteStrecke, zurueck, fehler:[{ply, fen, art, text, feld}],
         naechsteFrage, zugFehler} | null,
       partien: [{… wie laufend ohne sans, dazu ende, ergebnis, erg, grund, zuege, eigeneZuege, pgn}] (letzte 30) }
   Die laufende Partie wird nach jedem Halbzug gesichert und beim Öffnen aus den Zügen neu aufgebaut (so kennt
   chess.js auch die Wiederholungen wieder). Gesperrter Speicher = nur diese Sitzung.

   Bedienung: Knöpfe der Zugliste per click (die Liste scrollt, ein Wischen darf keinen Zug auslösen); Brettfelder,
   Tastenfeld, Antworten und „Brett zeigen“ per pointerdown (schnell). Keine <input>, keine rAF-Schleifen.
   ============================================================ */
const BrettBlindpartie = (() => {
  const KEY = 'jait.blindpartie.v1';
  const MAX_PARTIEN = 30, MAX_FEHLER = 40;
  const ELO_MIN = 600, ELO_MAX = 2000, ELO_SCHRITT = 100, ELO_VORSCHLAG = 1200;
  const RUECK_MS = 2000;
  const FILES = 'abcdefgh';
  const DE = { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' };
  const FIG = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S' };
  const NAME = { k: 'König', q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer', p: 'Bauer' };
  const GRUPPEN = ['p', 'n', 'b', 'r', 'q', 'k'];                 // Reihenfolge der Knopf-Gruppen
  const RANG = { sieg: 4, remis: 3, niederlage: 2, aufgabe: 1 };
  const ERGEBNISSE = ['sieg', 'remis', 'niederlage', 'aufgabe', 'abgebrochen'];
  const UC = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const ZURUECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg>';
  const TON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="f" d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z"/><path class="w" d="M13.5 7.2a4 4 0 0 1 0 5.6M15.6 5.2a7 7 0 0 1 0 9.6"/></svg>';
  const AUGE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1.8 10S5 4.5 10 4.5 18.2 10 18.2 10 15 15.5 10 15.5 1.8 10 1.8 10z"/><circle cx="10" cy="10" r="2.6"/></svg>';
  const FAHNE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 17.5V3.5M5 4h9.5l-2 3.5 2 3.5H5"/></svg>';
  const GRUEN = 'rgba(52, 199, 89, .30)', ROT = 'rgba(255, 59, 48, .58)', GRUEN_FRAGE = 'rgba(52, 199, 89, .55)';

  /* ============================================================
     REINE LOGIK (ohne DOM; tools/brett_blindpartie_test.js prüft sie)
     ============================================================ */
  const ChessK = () => (typeof window !== 'undefined' && window.Chess) || null;
  const anders = (f) => (f === 'w' ? 'b' : 'w');

  /* SAN englisch → deutsch: Sf3, Lxb5+, e8=D, O-O bleibt O-O */
  const deSan = (san) => String(san || '').replace(/[KQRBN]/g, (c) => DE[c]);
  /* Anzeige auf Knöpfen: ohne +/# (Schach selbst sehen ist Teil der Übung), Rochade als 0-0 */
  const knopfText = (san) => deSan(san).replace(/[+#]/g, '').replace(/O/g, '0');
  const anzeige = (san) => deSan(san).replace(/O/g, '0');

  /* Ansage auf Deutsch: „Springer f6“, „Bauer schlägt d5“, „Turm a d1“, „kurze Rochade“, „. Schach“.
     Bei Bauernschlägen steht die Linie nur dabei, wenn zwei Bauern auf dasselbe Feld schlagen könnten. */
  function ansage(m) {
    if (!m) return '';
    const fl = String(m.flags || '');
    let t;
    if (fl.includes('k')) t = 'kurze Rochade';
    else if (fl.includes('q')) t = 'lange Rochade';
    else {
      let dis = '';
      if (m.piece !== 'p') {
        const mm = String(m.san).match(/^[KQRBN]([a-h]?[1-8]?)x?[a-h][1-8]/);
        dis = mm ? mm[1] : '';
      } else if (m.captured && m.before && ChessK()) {
        try {
          const c = new (ChessK())(m.before);
          if (c.moves({ verbose: true }).some((x) => x.piece === 'p' && x.captured && x.to === m.to && x.from !== m.from)) dis = m.from[0];
        } catch (e) { /* ohne Vorstellung: ohne Linie */ }
      }
      t = NAME[m.piece] + (dis ? ' ' + dis : '') + (m.captured ? ' schlägt ' : ' ') + m.to;
      if (fl.includes('e')) t += ' en passant';
      if (m.promotion) t += ', wird ' + NAME[m.promotion];
    }
    if (/#$/.test(m.san)) t += '. Schachmatt';
    else if (/\+$/.test(m.san)) t += '. Schach';
    return t;
  }

  /* Tastatur: ein Zeichen → Normalform (Linie a–h, Reihe 1–8, Figur K D T L S, Rochade 0), '' = still, null = fremd.
     Klein d/b sind Linien; Dame = D oder q, Läufer = L, l oder B. */
  const ZEICHEN = { K: 'K', k: 'K', D: 'D', Q: 'D', q: 'D', T: 'T', R: 'T', t: 'T', r: 'T', L: 'L', B: 'L', l: 'L', S: 'S', N: 'S', s: 'S', n: 'S' };
  function zeichen(k) {
    if (typeof k !== 'string' || k.length !== 1) return null;
    if (/[a-h1-8]/.test(k)) return k;
    if (k === '0' || k === 'o' || k === 'O') return '0';
    if (ZEICHEN[k]) return ZEICHEN[k];
    if ('x+#=-:'.includes(k)) return '';
    return null;
  }
  /* Anzeige-Puffer (mit x und -) → Vergleichsform */
  const normPuffer = (roh) => String(roh || '').split('').map((k) => zeichen(k) || '').join('');
  /* ein getipptes Zeichen an den Anzeige-Puffer hängen (deutsche Figur, x für Schlagen) */
  function anhaengen(roh, k) {
    const z = zeichen(k);
    if (z === null) return roh;
    if (z === '') return k === 'x' || k === ':' ? roh + 'x' : k === '-' ? roh + '-' : roh;
    return roh + z;
  }

  /* Schlüssel eines Zuges: deutsche SAN ohne x + # = -, dazu Figur+Ziel (Sf3 trifft auch Sgf3) und überzählige
     Herkunft (Sgf3, S1f3, Sg1f3 treffen auch Sf3: mehr zu sagen als nötig ist kein Fehler) */
  function schluessel(m) {
    const voll = deSan(m.san).replace(/[x+#=\-]/g, '').replace(/O/g, '0');
    const k = [voll];
    if (m.piece !== 'p' && !/[kq]/.test(m.flags)) {
      const F = FIG[m.piece];
      [F + m.to, F + m.from[0] + m.to, F + m.from[1] + m.to, F + m.from + m.to].forEach((x) => { if (!k.includes(x)) k.push(x); });
    }
    return k;
  }
  /* Beim Tippen: treffer (für gefilterte Knöpfe), auto (eindeutig und fertig, wird sofort gespielt) */
  function eingabe(moves, puf) {
    if (!puf) return { treffer: moves.slice(), auto: null };
    const tr = moves.filter((m) => schluessel(m).some((s) => s.startsWith(puf)));
    const genau = tr.filter((m) => schluessel(m).includes(puf));
    return { treffer: tr, auto: genau.length === 1 && tr.length === 1 ? genau[0] : null };
  }
  /* Enter: verrät nichts über die Stellung. Unvollständige Schreibweise = Hinweis, vollständige ohne passenden Zug =
     illegal (wird gezählt), zwei passende = mehrdeutig (Linie/Reihe dazu), Umwandlung ohne Figur = Dame. */
  const VOLLSTAENDIG = /^(?:[KDTLS]?[a-h]?[1-8]?[a-h][1-8][DTLS]?|000?)$/;
  function eingabeEnter(moves, puf) {
    if (!puf) return { art: 'leer', zug: null };
    if (!VOLLSTAENDIG.test(puf)) return { art: 'unvollstaendig', zug: null };
    let genau = moves.filter((m) => schluessel(m).includes(puf));
    if (!genau.length && /[a-h][18]$/.test(puf)) genau = moves.filter((m) => m.promotion === 'q' && schluessel(m)[0] === puf + 'D');
    if (genau.length === 1) return { art: 'zug', zug: genau[0] };
    if (genau.length > 1) {
      if (genau.every((m) => m.promotion && m.from === genau[0].from && m.to === genau[0].to)) return { art: 'zug', zug: genau.find((m) => m.promotion === 'q') };
      return { art: 'mehrdeutig', zug: null };
    }
    return { art: 'illegal', zug: null };
  }
  /* Brett-Eingabe: Von + Nach → Züge (Umwandlung: alle vier, die Wahl macht der Aufrufer) */
  const zuegeAusFeldern = (moves, von, nach) => moves.filter((m) => m.from === von && m.to === nach);
  const hatVon = (moves, von) => moves.some((m) => m.from === von);

  /* Knöpfe nach Figur: [{fig:'p', name:'Bauer', zuege:[{san, text}]}] in fester Reihenfolge, leere Gruppen fallen weg */
  function gruppieren(moves) {
    const g = {};
    moves.forEach((m) => { (g[m.piece] = g[m.piece] || []).push(m); });
    const ord = (a, b) => (a.from === b.from ? (a.to < b.to ? -1 : a.to > b.to ? 1 : 0) : a.from < b.from ? -1 : 1);
    const roch = (m) => (/[kq]/.test(m.flags) ? 1 : 0);
    return GRUPPEN.filter((p) => g[p]).map((p) => ({
      fig: p, name: NAME[p],
      zuege: g[p].slice().sort(p === 'k' ? (a, b) => roch(a) - roch(b) || ord(a, b) : ord).map((m) => ({ san: m.san, text: knopfText(m.san) }))
    }));
  }

  /* ---------- Stellung, Start ab FEN ---------- */
  function fenGueltig(fen) {
    if (typeof fen !== 'string' || !fen.trim() || !ChessK()) return false;
    try { new (ChessK())(fen.trim()); return true; } catch (e) { return false; }
  }
  const startFarbe = (fen) => (fen && String(fen).trim().split(/\s+/)[1] === 'b' ? 'b' : 'w');
  const startNummer = (fen) => { const n = fen ? Number(String(fen).trim().split(/\s+/)[5]) : 1; return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1; };
  /* Partie aus den Zügen neu aufbauen; illegal → null */
  function aufbauen(sans, fen) {
    const C = ChessK();
    if (!C) return null;
    let c;
    try { c = fen ? new C(fen) : new C(); } catch (e) { return null; }
    for (const s of sans) { let m = null; try { m = c.move(s); } catch (e) { m = null; } if (!m) return null; }
    return c;
  }
  /* wer zieht Halbzug i */
  const farbeVonPly = (i, fen) => (i % 2 === 0 ? startFarbe(fen) : anders(startFarbe(fen)));
  const eigeneZuege = (sans, fen, farbe) => sans.filter((s, i) => farbeVonPly(i, fen) === farbe).length;
  const zuegeZahl = (sans) => Math.ceil(sans.length / 2);
  /* Zugnummer des Halbzugs i */
  const nummerVonPly = (i, fen) => startNummer(fen) + Math.floor((i + (startFarbe(fen) === 'b' ? 1 : 0)) / 2);

  /* Zugliste als Paare in deutscher Notation; beginnt Schwarz, steht Weiss als null („…“) */
  function zugpaare(sans, fen, abPly) {
    const o = [];
    const ab = abPly || 0;
    for (let i = ab; i < sans.length; i++) {
      const nr = nummerVonPly(i, fen), w = farbeVonPly(i, fen) === 'w';
      let p = o[o.length - 1];
      if (!p || p.nr !== nr) { p = { nr, w: null, b: null, wi: -1, bi: -1 }; o.push(p); }
      if (w) { p.w = anzeige(sans[i]); p.wi = i; } else { p.b = anzeige(sans[i]); p.bi = i; }
    }
    return o;
  }
  /* blind: nur der letzte Zug beider Seiten */
  const kurzListe = (sans, fen) => zugpaare(sans, fen, Math.max(0, sans.length - 2));

  /* Figurenliste einer Stellung („Weiss: Kg1 Dd1 a2 · Schwarz: Ke8“), für den Start ab FEN */
  function figurenListe(c) {
    const ord = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
    const seite = (f) => c.board().flat().filter((x) => x && x.color === f)
      .sort((a, b) => ord[a.type] - ord[b.type] || (a.square < b.square ? -1 : 1))
      .map((x) => (x.type === 'p' ? '' : FIG[x.type]) + x.square).join(' ');
    return { w: seite('w'), b: seite('b') };
  }
  function figurenSprechen(c) {
    const ord = { k: 0, q: 1, r: 2, b: 3, n: 4, p: 5 };
    const seite = (f) => c.board().flat().filter((x) => x && x.color === f)
      .sort((a, b) => ord[a.type] - ord[b.type] || (a.square < b.square ? -1 : 1))
      .map((x) => NAME[x.type] + ' ' + x.square).join(', ');
    return 'Weiss: ' + seite('w') + '. Schwarz: ' + seite('b') + '.';
  }

  /* ---------- Ende ---------- */
  function endeGrund(c) {
    if (c.isCheckmate()) return { erg: c.turn() === 'w' ? '0-1' : '1-0', grund: 'Schachmatt' };
    if (c.isStalemate()) return { erg: '1/2-1/2', grund: 'Patt' };
    if (c.isThreefoldRepetition()) return { erg: '1/2-1/2', grund: 'dreifache Wiederholung' };
    if (c.isInsufficientMaterial()) return { erg: '1/2-1/2', grund: 'zu wenig Material' };
    if (c.isDrawByFiftyMoves ? c.isDrawByFiftyMoves() : c.isDraw()) return { erg: '1/2-1/2', grund: '50-Züge-Regel' };
    return null;
  }
  /* Ergebnis aus Justins Sicht */
  function ausSicht(erg, farbe, aufgegeben) {
    if (aufgegeben) return 'aufgabe';
    if (erg === '1/2-1/2') return 'remis';
    return (erg === '1-0') === (farbe === 'w') ? 'sieg' : 'niederlage';
  }
  /* Ende einer Partie d (mit Ziel „Matt in höchstens N“) nach dem letzten Halbzug in c, sonst null */
  function endePruefen(c, d) {
    const g = endeGrund(c);
    if (d.ziel === 'matt') {
      const eig = eigeneZuege(d.sans, d.start, d.farbe);
      if (g) {
        if (g.grund === 'Schachmatt' && c.turn() !== d.farbe) {
          const drin = !d.grenze || eig <= d.grenze;
          return { erg: g.erg, grund: drin ? 'Schachmatt' : 'Matt zu spät', ergebnis: drin ? 'sieg' : 'niederlage' };
        }
        return { erg: g.erg, grund: g.grund, ergebnis: 'niederlage' };   // Patt, Remis oder selbst matt: Ziel verfehlt
      }
      if (d.grenze && eig >= d.grenze && c.turn() !== d.farbe) return { erg: '*', grund: 'Zuggrenze erreicht', ergebnis: 'niederlage' };
      return null;
    }
    return g ? { erg: g.erg, grund: g.grund, ergebnis: ausSicht(g.erg, d.farbe) } : null;
  }

  /* ---------- PGN (englische SAN, wie jedes Schachprogramm es liest) ---------- */
  function pgnBauen(d, erg, grund) {
    const datum = /^\d{4}-\d{2}-\d{2}/.test(d.am || '') ? d.am.slice(0, 10).replace(/-/g, '.') : '????.??.??';
    const du = 'Justin', pc = 'Stockfish ' + d.elo;
    const kopf = [['Event', 'JAIT Blindpartie' + (d.level ? ' Level ' + d.level : '')], ['Site', 'JAIT'], ['Date', datum],
      ['White', d.farbe === 'w' ? du : pc], ['Black', d.farbe === 'w' ? pc : du], ['Result', erg || '*']];
    kopf.push([d.farbe === 'w' ? 'BlackElo' : 'WhiteElo', String(d.elo)]);
    if (d.start) { kopf.push(['SetUp', '1']); kopf.push(['FEN', d.start]); }
    if (grund) kopf.push(['Termination', grund]);
    kopf.push(['Blicke', String(d.blicke || 0)]);
    kopf.push(['Illegal', String(d.illegal || 0)]);
    const zuege = [];
    d.sans.forEach((s, i) => {
      const w = farbeVonPly(i, d.start) === 'w';
      if (w) zuege.push(nummerVonPly(i, d.start) + '. ' + s);
      else zuege.push((i === 0 ? nummerVonPly(i, d.start) + '... ' : '') + s);
    });
    return kopf.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + (zuege.join(' ') + ' ' + (erg || '*')).trim() + '\n';
  }

  /* ---------- Kontrollfragen ---------- */
  /* Wo steht jede Figur, gemessen an ihrem Startfeld dieser Partie (Herkunft): {feld: {von, t, f, prom}} */
  function herkunft(fen, sans) {
    const C = ChessK();
    const c = fen ? new C(fen) : new C();
    const ids = {};
    c.board().flat().filter(Boolean).forEach((x) => { ids[x.square] = { von: x.square, t: x.type, f: x.color, prom: false }; });
    for (const s of sans) {
      const m = c.move(s);
      const id = ids[m.from] || { von: m.from, t: m.piece, f: m.color, prom: false };
      delete ids[m.from];
      if (m.captured) delete ids[m.flags.includes('e') ? m.to[0] + m.from[1] : m.to];
      if (m.promotion) { id.t = m.promotion; id.prom = true; }
      ids[m.to] = id;
      const r = m.from[1];
      if (m.flags.includes('k') && ids['h' + r]) { ids['f' + r] = ids['h' + r]; delete ids['h' + r]; }
      if (m.flags.includes('q') && ids['a' + r]) { ids['d' + r] = ids['a' + r]; delete ids['a' + r]; }
    }
    return { c, ids };
  }
  const weiblich = (t) => t === 'q';
  const dein = (t) => (weiblich(t) ? 'deine' : 'dein');
  const derFarbe = (t, f) => (weiblich(t) ? 'die ' : 'der ') + (f === 'w' ? 'weisse' : 'schwarze');
  const einFarbe = (t, f) => (weiblich(t) ? 'eine ' : 'ein ') + (f === 'w' ? (weiblich(t) ? 'weisse' : 'weisser') : (weiblich(t) ? 'schwarze' : 'schwarzer'));
  /* nächste Frage nach 6–10 eigenen Zügen */
  const fragAbstand = (rng) => 6 + Math.floor((rng || Math.random)() * 5);

  /* Eine Frage für die Stellung c (Justin = farbe am Zug). {art:'wo'|'was'|'angriff', text, soll, …} oder null */
  function frageBauen(c, ids, farbe, rng, letzteArt) {
    const r = rng || Math.random;
    const wahl = (a) => a[Math.floor(r() * a.length)];
    const geg = anders(farbe);
    const felder = Object.keys(ids);
    const arten = [];
    const bewegt = felder.filter((q) => ids[q].t !== 'p' && !ids[q].prom && ids[q].von !== q);
    if (bewegt.length) arten.push('wo');
    arten.push('was');
    // Angriff: eigene Figuren ohne König; Bauern nur, wenn keine Figur mehr da ist und nur bewegte (a2 auf a2 ist geschenkt)
    let eigene = felder.filter((q) => ids[q].f === farbe && ids[q].t !== 'k' && ids[q].t !== 'p' && c.get(q));
    if (!eigene.length) eigene = felder.filter((q) => ids[q].f === farbe && ids[q].t === 'p' && ids[q].von !== q && c.get(q));
    if (eigene.length) arten.push('angriff');
    const auswahl = arten.length > 1 ? arten.filter((a) => a !== letzteArt) : arten;
    const art = wahl(auswahl);
    if (art === 'wo') {
      const eig = bewegt.filter((q) => ids[q].f === farbe), fr = bewegt.filter((q) => ids[q].f === geg);
      const pool = eig.length && fr.length ? (r() < 0.55 ? eig : fr) : bewegt;
      const q = wahl(pool), id = ids[q];
      const wer = id.f === farbe ? dein(id.t) + ' ' + NAME[id.t] : derFarbe(id.t, id.f) + ' ' + NAME[id.t];
      const text = 'Wo steht ' + wer + (id.t === 'k' ? '' : ' ' + id.von) + ' jetzt?';
      return { art, text, soll: q, figur: id.t, farbe: id.f, von: id.von, loesung: (id.f === farbe ? (weiblich(id.t) ? 'Deine ' : 'Dein ') : (weiblich(id.t) ? 'Die ' : 'Der ') + (id.f === 'w' ? 'weisse ' : 'schwarze ')) + NAME[id.t] + ' steht auf ' + q + '.' };
    }
    if (art === 'was') {
      const besetzt = felder;
      const leer = [];
      for (let ri = 1; ri <= 8; ri++) for (const fl of FILES) { const q = fl + ri; if (!ids[q]) leer.push(q); }
      // leere Felder nahe an Figuren sind die ehrlichen Fragen; ganz leere Ecken sind geschenkt
      const nah = leer.filter((q) => felder.some((p) => Math.max(Math.abs(FILES.indexOf(p[0]) - FILES.indexOf(q[0])), Math.abs(Number(p[1]) - Number(q[1]))) === 1));
      const q = r() < 0.6 || !nah.length ? wahl(besetzt) : wahl(nah);
      const p = c.get(q);
      const soll = p ? p.color + p.type : '';
      return { art, text: 'Was steht auf ' + q + '?', soll, feld: q,
        loesung: p ? 'Auf ' + q + ' steht ' + einFarbe(p.type, p.color) + ' ' + NAME[p.type] + '.' : 'Auf ' + q + ' steht nichts.' };
    }
    const angegriffen = eigene.filter((q) => c.isAttacked(q, geg)), frei = eigene.filter((q) => !c.isAttacked(q, geg));
    const pool = angegriffen.length && frei.length ? (r() < 0.5 ? angegriffen : frei) : eigene;
    const q = wahl(pool), t = ids[q].t, ja = c.isAttacked(q, geg);
    return { art: 'angriff', text: 'Wird ' + dein(t) + ' ' + NAME[t] + ' auf ' + q + ' angegriffen?', soll: ja, feld: q,
      loesung: ja ? 'Ja, ' + (weiblich(t) ? 'die' : 'der') + ' ' + NAME[t] + ' auf ' + q + ' wird angegriffen.' : 'Nein, auf ' + q + ' greift nichts an.' };
  }
  function frageRichtig(fr, antwort) {
    if (!fr) return false;
    if (fr.art === 'angriff') return antwort === fr.soll;
    return antwort === fr.soll;
  }

  /* ---------- Speicher ---------- */
  const eloKlemmen = (x, lo, hi) => { const n = Number(x); const v = Number.isFinite(n) ? n : ELO_VORSCHLAG; return Math.min(hi, Math.max(lo, v)); };
  const eloStufe = (x) => Math.round(eloKlemmen(x, ELO_MIN, ELO_MAX) / ELO_SCHRITT) * ELO_SCHRITT;
  const zahl = (x) => Math.max(0, Math.floor(Number(x) || 0));
  function normLaufend(l) {
    if (!l || typeof l !== 'object' || !Array.isArray(l.sans) || !l.sans.every((x) => typeof x === 'string')) return null;
    const start = typeof l.start === 'string' && fenGueltig(l.start) ? l.start : null;
    if (l.start && !start) return null;
    if (!aufbauen(l.sans, start)) return null;
    return {
      am: typeof l.am === 'string' ? l.am : new Date().toISOString(), elo: eloKlemmen(l.elo, 400, ELO_MAX),
      farbe: l.farbe === 'b' ? 'b' : 'w', spicken: l.spicken !== false, blind: l.blind === true, fragen: l.fragen === true,
      level: Number.isFinite(l.level) ? l.level : null, start, ziel: l.ziel === 'matt' ? 'matt' : null,
      grenze: Number.isFinite(l.grenze) && l.grenze > 0 ? Math.floor(l.grenze) : null,
      sans: l.sans.slice(), blicke: zahl(l.blicke), illegal: zahl(l.illegal), fragenR: zahl(l.fragenR), fragenF: zahl(l.fragenF),
      strecke: zahl(l.strecke), besteStrecke: zahl(l.besteStrecke), zurueck: zahl(l.zurueck),
      fehler: Array.isArray(l.fehler) ? l.fehler.filter((f) => f && typeof f === 'object' && typeof f.fen === 'string').slice(0, MAX_FEHLER) : [],
      naechsteFrage: Number.isFinite(l.naechsteFrage) ? l.naechsteFrage : 8, zugFehler: l.zugFehler === true
    };
  }
  function normSpeicher(o) {
    const leer = { einst: { elo: ELO_VORSCHLAG, farbe: 'w', spicken: true, knoepfe: true, fragen: false, vorlesen: true, eingabe: 'knoepfe' }, laufend: null, partien: [] };
    if (!o || typeof o !== 'object') return leer;
    const e = o.einst && typeof o.einst === 'object' ? o.einst : {};
    return {
      einst: { elo: eloStufe(e.elo), farbe: ['w', 'b', 'zufall'].includes(e.farbe) ? e.farbe : 'w', spicken: e.spicken !== false,
        knoepfe: e.knoepfe !== false, fragen: e.fragen === true, vorlesen: e.vorlesen !== false,
        eingabe: ['knoepfe', 'brett', 'tasten'].includes(e.eingabe) ? e.eingabe : 'knoepfe' },
      laufend: normLaufend(o.laufend),
      partien: Array.isArray(o.partien) ? o.partien.filter((p) => p && typeof p === 'object' && ERGEBNISSE.includes(p.ergebnis)).slice(-MAX_PARTIEN) : []
    };
  }
  /* Werte, nach denen eine laufende Partie zu einer Vorgabe passt */
  function passt(l, v) {
    if (!l || !v) return false;
    return l.elo === v.elo && l.spicken === v.spicken && l.level === v.level && l.blind === v.blind && (l.start || null) === (v.start || null)
      && (l.ziel || null) === (v.ziel || null) && (l.grenze || null) === (v.grenze || null) && (v.farbe === 'zufall' || l.farbe === v.farbe);
  }
  /* Eintrag für die Partienliste */
  function partieEintrag(d, ende, jetzt) {
    const e = { am: d.am, ende: jetzt || new Date().toISOString(), elo: d.elo, farbe: d.farbe, spicken: d.spicken, blind: d.blind, fragen: d.fragen,
      level: d.level, start: d.start, ziel: d.ziel, grenze: d.grenze,
      ergebnis: ende.ergebnis, erg: ende.erg, grund: ende.grund, zuege: zuegeZahl(d.sans), eigeneZuege: eigeneZuege(d.sans, d.start, d.farbe),
      blicke: d.blicke, illegal: d.illegal, fragenR: d.fragenR, fragenF: d.fragenF, besteStrecke: d.besteStrecke, zurueck: d.zurueck,
      fehler: d.fehler.slice(0, 3), pgn: pgnBauen(d, ende.erg, ende.grund) };
    return e;
  }
  /* Was zurueck() bekommt */
  function rueckgabe(x, beendet) {
    return { ergebnis: beendet ? x.ergebnis : 'offen', beendet: !!beendet, elo: x.elo, spicken: x.spicken !== false, level: x.level == null ? null : x.level,
      farbe: x.farbe, zuege: x.sans ? zuegeZahl(x.sans) : (x.zuege || 0), eigeneZuege: x.sans ? eigeneZuege(x.sans, x.start, x.farbe) : (x.eigeneZuege || 0),
      blicke: x.blicke || 0, illegal: x.illegal || 0, fragenRichtig: x.fragenR || 0, fragenFalsch: x.fragenF || 0, strecke: x.besteStrecke || 0,
      zurueckgenommen: x.zurueck || 0, ziel: x.ziel || null, zugGrenze: x.grenze || null };
  }
  /* Bestes beendetes Ergebnis der Sitzung (abgebrochene zählen nicht) */
  function bestesErgebnis(liste) {
    let b = null;
    (liste || []).forEach((p) => { if (RANG[p.ergebnis] && (!b || RANG[p.ergebnis] > RANG[b.ergebnis])) b = p; });
    return b;
  }
  /* Vorgabe aus den Optionen von oeffne() (null = freies Spiel mit Start-Blatt) */
  function vorgabeAus(o) {
    const hatElo = o.elo != null && Number.isFinite(Number(o.elo));
    const fen = typeof o.fen === 'string' && fenGueltig(o.fen) ? o.fen.trim() : null;
    if (!hatElo && !fen) return null;
    const spicken = o.spicken !== false;
    const blind = o.eingabe === 'blind' ? true : o.eingabe === 'knoepfe' ? false : !spicken;
    let farbe = o.farbe === 'w' || o.farbe === 'b' ? o.farbe : 'zufall';
    if (fen && farbe === 'zufall') farbe = startFarbe(fen);
    const g = Number(o.zugGrenze);
    return { elo: eloKlemmen(hatElo ? o.elo : (o.ziel === 'matt' ? 2000 : ELO_VORSCHLAG), 400, ELO_MAX), farbe, spicken, blind,
      fragen: typeof o.fragen === 'boolean' ? o.fragen : blind,
      level: o.level != null && Number.isFinite(Number(o.level)) ? Number(o.level) : null,
      start: fen, ziel: o.ziel === 'matt' ? 'matt' : null, grenze: Number.isFinite(g) && g > 0 ? Math.floor(g) : null };
  }

  /* ============================================================
     ZUSTAND
     ============================================================ */
  let el = null, offen = false, danach = null, st = null;
  let ansicht = 'start';              // 'start' | 'konflikt' | 'spiel' | 'ende'
  let P = null;                       // {d: st.laufend, c: Chess, letzter: {m, wer, text}, ende, frage, rueck}
  let eng = null, gen = 0, denkt = false, engFehler = '';
  let puffer = '', hinweis = '', hinweisT = 0, wahl = null, umw = null, aufgebenBis = 0, aufgebenT = 0, rueckT = 0, frageT = 0;
  let spickt = false, sitzung = [], vorgabe = null, endBrett = 'schluss', letzteRec = null;
  /* Protokoll und Analyse der App (js/blind-analyse.js): fehlt sie, läuft die Partie wie vorher */
  const protokoll = (e) => { try { return window.BlindAnalyse && window.BlindAnalyse.beiEnde ? window.BlindAnalyse.beiEnde(e) : null; } catch (err) { return null; } };

  const $ = (s) => el.querySelector(s);
  const ruhig = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const engineModul = () => (typeof LearnChessEngine !== 'undefined' ? LearnChessEngine : (window.LearnChessEngine || null));
  const farbeName = (f) => (f === 'w' ? 'Weiss' : 'Schwarz');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const art = () => {                 // aktive Eingabe-Art
    const e = st.einst.eingabe;
    if (P && P.d.blind && e === 'knoepfe') return 'tasten';
    return e;
  };

  function laden() {
    try { return normSpeicher(JSON.parse(window.localStorage.getItem(KEY) || 'null')); } catch (e) { return normSpeicher(null); }
  }
  function sichern() {
    if (!st) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* Privat-Modus: bleibt in dieser Sitzung */ }
  }

  /* ---------- Vorlesen (Web Speech; fehlt es, bleibt alles Text) ---------- */
  const sprache = (() => { try { return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'; } catch (e) { return false; } })();
  let stimme = null;
  function stimmeWaehlen() {
    if (!sprache) return;
    try {
      const v = speechSynthesis.getVoices() || [];
      stimme = v.find((s) => /^de[-_]CH/i.test(s.lang)) || v.find((s) => /^de[-_]DE/i.test(s.lang)) || v.find((s) => /^de/i.test(s.lang)) || null;
    } catch (e) { stimme = null; }
  }
  /* immer = auch ohne Schalter (ausdrücklich verlangt), dazu = nicht abbrechen, hinten anhängen */
  function sprich(text, immer, dazu) {
    if (!sprache || !text || (!immer && !(st && st.einst.vorlesen))) return;
    try {
      if (!dazu) speechSynthesis.cancel();
      if (!stimme) stimmeWaehlen();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = stimme ? stimme.lang : 'de-DE';
      if (stimme) u.voice = stimme;
      u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch (e) { /* stumm */ }
  }
  function stumm() { if (sprache) { try { speechSynthesis.cancel(); } catch (e) { /* nichts */ } } }
  /* iOS spricht nur nach einer Berührung: einmal leer anstossen (oeffne() läuft im Tipp des Aufrufers) */
  function spracheWecken() { if (sprache && st && st.einst.vorlesen) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { /* nichts */ } } }

  /* ============================================================
     AUFBAU
     ============================================================ */
  function bauen() {
    el = document.createElement('div');
    el.className = 'bt bp';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Blindpartie');
    el.innerHTML = `
      <div class="bp-blitz" aria-hidden="true"></div>
      <header class="bt-kopf bp-kopf">
        <button type="button" class="bt-zu" data-bp-zu aria-label="Zurück">${ZURUECK}</button>
        <div class="bt-titel"><small data-bp-unter>Blindschach · Partie</small><b data-bp-titel>Blindpartie</b></div>
        <button type="button" class="bt-rund bt-ton" data-bp-ton aria-label="Vorlesen" aria-pressed="false"${sprache ? '' : ' hidden'}>${TON}</button>
      </header>
      <section class="bp-start" data-bp-start hidden></section>
      <section class="bp-spiel" data-bp-spiel hidden>
        <div class="bp-ansage" data-bp-ansage role="button" tabindex="0" aria-label="Letzten Zug nochmal vorlesen">
          <div class="bp-zeile"><span class="bp-wer" data-bp-wer></span><span class="bp-status" data-bp-status></span></div>
          <b class="bp-zug" data-bp-zug aria-live="polite"></b>
          <span class="bp-sprech" data-bp-sprech></span>
        </div>
        <div class="bp-liste" data-bp-liste aria-label="Zugliste"></div>
        <div class="bp-karte" data-bp-karte hidden role="button" tabindex="0" aria-label="Brett antippen: Stellung zeigen oder wieder verbergen">
          <div class="bp-karte-in"><div class="bp-karte-v"><div class="bp-brett" data-bp-kartev aria-hidden="true"></div></div><div class="bp-karte-h"><div class="bp-brett offen" data-bp-karteh aria-hidden="true"></div></div></div>
          <small class="bp-karte-hinw" data-bp-hinw></small>
        </div>
        <div class="bp-mitte" data-bp-mitte>
          <div class="bp-knoepfe" data-bp-knoepfe></div>
          <div class="bp-brettfeld" data-bp-brettfeld><div class="bp-brett" data-bp-brett role="grid" aria-label="Leeres Brett: Von-Feld und Nach-Feld tippen"></div></div>
          <div class="bp-tasten" data-bp-tasten></div>
          <div class="bp-spick" data-bp-spick hidden><div class="bp-brett offen" data-bp-spickbrett aria-hidden="true"></div></div>
          <div class="bp-umw" data-bp-umw hidden></div>
          <div class="bp-frage" data-bp-frage hidden></div>
        </div>
        <footer class="bp-fuss">
          <button type="button" class="bp-blick" data-bp-blick aria-label="Brett zeigen, solange gedrückt">${AUGE}<small data-bp-blicke>0</small></button>
          <div class="bp-seg" role="radiogroup" aria-label="Eingabe" data-bp-segs></div>
          <button type="button" class="bp-aufgeben" data-bp-aufgeben aria-label="Aufgeben">${FAHNE}<span>Aufgeben?</span></button>
        </footer>
      </section>
      <section class="bp-ende" data-bp-ende hidden></section>`;
    document.body.appendChild(el);
    el.addEventListener('click', klick);
    el.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-bp-blick], [data-bp-brett], [data-bp-tasten], [data-bp-frage]')) e.preventDefault(); });
    $('[data-bp-brett]').addEventListener('pointerdown', feldTipp);
    $('[data-bp-tasten]').addEventListener('pointerdown', tastTipp);
    $('[data-bp-frage]').addEventListener('pointerdown', frageTipp);
    $('[data-bp-blick]').addEventListener('pointerdown', blickAn);
    $('[data-bp-umw]').addEventListener('pointerdown', umwTipp);
    window.addEventListener('pointerup', blickAus, true);
    window.addEventListener('pointercancel', blickAus, true);
    $('[data-bp-ansage]').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nochmalSagen(); } });
    if (sprache) { stimmeWaehlen(); try { speechSynthesis.addEventListener('voiceschanged', stimmeWaehlen); } catch (e) { /* alte Safari */ } }
  }

  const pressOk = (e) => !(e.pointerType === 'mouse' && e.button !== 0);

  function klick(e) {
    const z = (s) => e.target.closest(s);
    let b;
    if (z('[data-bp-zu]')) { zu(); return; }
    if (ansicht === 'spiel' && z('[data-bp-karte]')) { karteDrehen(); return; }
    if (z('[data-bp-analyse]')) { if (window.BlindAnalyse && letzteRec) window.BlindAnalyse.zeige(letzteRec); return; }
    if (z('[data-bp-ton]')) { st.einst.vorlesen = !st.einst.vorlesen; sichern(); tonMalen(); if (st.einst.vorlesen) { spracheWecken(); if (P && P.letzter) sprich(P.letzter.text); } else stumm(); return; }
    if (ansicht === 'start') {
      if ((b = z('[data-bp-elo]'))) { st.einst.elo = eloStufe(st.einst.elo + Number(b.dataset.bpElo) * ELO_SCHRITT); sichern(); startMalen(); return; }
      if ((b = z('[data-bp-set]'))) { const [k, v] = b.dataset.bpSet.split(':'); st.einst[k] = v === 'ja' ? true : v === 'nein' ? false : v; sichern(); startMalen(); return; }
      if (z('[data-bp-los]')) { spracheWecken(); losAusEinst(); return; }
      return;
    }
    if (ansicht === 'konflikt') {
      if (z('[data-bp-weiter]')) { spracheWecken(); weiterspielen(); return; }
      if (z('[data-bp-neu]')) { spracheWecken(); abbrechenLaufend(); neuePartie(vorgabe); return; }
      return;
    }
    if (ansicht === 'ende') {
      if (z('[data-bp-nochmal]')) { spracheWecken(); if (vorgabe) neuePartie(vorgabe); else { P = null; ansicht = 'start'; malen(); } return; }
      if (z('[data-bp-fertig]')) { zu(); return; }
      if ((b = z('[data-bp-endbrett]'))) { endBrett = b.dataset.bpEndbrett; endeMalen(); return; }
      return;
    }
    if ((b = z('[data-bp-san]'))) { spielerZug(b.dataset.bpSan); return; }
    if ((b = z('[data-bp-eingabe]'))) { st.einst.eingabe = b.dataset.bpEingabe; sichern(); wahl = null; umw = null; spielMalen(); return; }
    if (z('[data-bp-aufgeben]')) { aufgebenTipp(); return; }
    if (z('[data-bp-rueck]')) { zuruecknehmen(); return; }
    if (z('[data-bp-neu-engine]')) { engFehler = ''; spielMalen(); computerZug(); return; }
    if (z('[data-bp-ansage]')) { nochmalSagen(); }
  }

  function tonMalen() {
    const b = $('[data-bp-ton]');
    if (!b) return;
    b.classList.toggle('an', !!st.einst.vorlesen);
    b.setAttribute('aria-pressed', String(!!st.einst.vorlesen));
  }

  /* ============================================================
     PARTIE
     ============================================================ */
  function losAusEinst() {
    const e = st.einst;
    neuePartie({ elo: e.elo, farbe: e.farbe, spicken: e.spicken, blind: !e.knoepfe, fragen: e.fragen, level: null, start: null, ziel: null, grenze: null });
  }
  function neuePartie(cfg) {
    let farbe = cfg.farbe === 'w' || cfg.farbe === 'b' ? cfg.farbe : (Math.random() < 0.5 ? 'w' : 'b');
    if (cfg.start && cfg.farbe !== 'w' && cfg.farbe !== 'b') farbe = startFarbe(cfg.start);
    st.laufend = { am: new Date().toISOString(), elo: cfg.elo, farbe, spicken: cfg.spicken !== false, blind: !!cfg.blind, fragen: !!cfg.fragen,
      level: cfg.level, start: cfg.start || null, ziel: cfg.ziel || null, grenze: cfg.grenze || null, sans: [], blicke: 0, illegal: 0,
      fragenR: 0, fragenF: 0, strecke: 0, besteStrecke: 0, zurueck: 0, fehler: [], naechsteFrage: fragAbstand(), zugFehler: false };
    sichern();
    endBrett = 'schluss';
    partieAnnehmen();
    if (ansicht !== 'spiel') return;
    const d = P.d;
    if (d.start) sprich('Du hast ' + farbeName(d.farbe) + '. ' + figurenSprechen(P.c) + (d.ziel === 'matt' ? ' Setze matt' + (d.grenze ? ' in höchstens ' + d.grenze + ' Zügen.' : '.') : ''));
    else if (d.farbe === 'w') sprich('Du hast Weiss. Dein Zug.');
    computerZug();
  }
  /* die alte Partie weiterspielen: „Nochmal“ wiederholt danach ihre Werte, nicht die neue Vorgabe */
  function weiterspielen() {
    const l = st.laufend;
    vorgabe = l.level != null || l.start ? { elo: l.elo, farbe: l.farbe, spicken: l.spicken, blind: l.blind, fragen: l.fragen, level: l.level,
      start: l.start, ziel: l.ziel, grenze: l.grenze } : null;
    partieAnnehmen();
    computerZug();
  }
  /* alte laufende Partie als abgebrochen ablegen (nur wenn schon gezogen wurde) */
  function abbrechenLaufend() {
    const l = st.laufend;
    if (!l) return;
    if (l.sans.length) {
      { const ab = partieEintrag(l, { ergebnis: 'abgebrochen', erg: '*', grund: 'abgebrochen' }); st.partien.push(ab); protokoll({ ...ab, fehlerAlle: (l.fehler || []).slice() }); }
      st.partien = st.partien.slice(-MAX_PARTIEN);
    }
    st.laufend = null;
    sichern();
  }
  /* st.laufend → P (Chess neu aufbauen, letzten Zug für die Anzeige herleiten) */
  function partieAnnehmen() {
    gen++; denkt = false; engFehler = ''; puffer = ''; hinweis = ''; wahl = null; umw = null; aufgebenBis = 0;
    clearTimeout(rueckT); clearTimeout(frageT);
    const d = st.laufend;
    P = { d, c: null, letzter: null, ende: null, frage: null, rueck: null };
    aufbauenP();
    ansicht = 'spiel';
    const ende = endePruefen(P.c, d);
    if (ende) { beenden(ende); return; }
    malen();
    vielleichtFragen();
  }
  function aufbauenP() {
    const d = P.d;
    const c = d.start ? new (ChessK())(d.start) : new (ChessK())();
    let letzter = null;
    d.sans.forEach((s, i) => { const m = c.move(s); if (i === d.sans.length - 1) letzter = { m, wer: m.color === d.farbe ? 'du' : 'pc', text: ansage(m) }; });
    P.c = c; P.letzter = letzter;
  }

  const zuege = () => (P ? P.c.moves({ verbose: true }) : []);
  const amZug = () => !!(P && ansicht === 'spiel' && !denkt && !P.frage && P.c.turn() === P.d.farbe);
  const eigene = () => (P ? eigeneZuege(P.d.sans, P.d.start, P.d.farbe) : 0);

  function ziehen(spec, wer) {
    let m = null;
    try { m = P.c.move(spec); } catch (e) { m = null; }
    if (!m) return null;
    const d = P.d;
    d.sans.push(m.san);
    P.letzter = { m, wer, text: ansage(m) };
    if (wer === 'du') {               // Strecke: eigene Züge ohne illegalen Versuch oder falsche Kontrollfrage davor
      if (!d.zugFehler) { d.strecke++; d.besteStrecke = Math.max(d.besteStrecke, d.strecke); }
      d.zugFehler = false;
    }
    sichern();
    const ende = endePruefen(P.c, d);
    if (ende) beenden(ende);
    return m;
  }

  /* illegaler Versuch: zählt, Strecke reisst, erster Fehler wird gemerkt */
  function fehlerMerken(artF, text, feld) {
    const d = P.d;
    d.strecke = 0;
    d.zugFehler = true;
    if (d.fehler.length < MAX_FEHLER) d.fehler.push({ ply: d.sans.length, nr: nummerVonPly(d.sans.length, d.start), fen: P.c.fen(), art: artF, text, feld: feld || null });
  }
  function illegal(text) {
    if (!P) return;
    P.d.illegal++;
    fehlerMerken('illegal', text);
    sichern();
    blitz(false);
  }

  /* spec: SAN-Text oder {from, to, promotion} */
  function spielerZug(spec) {
    if (!amZug()) return false;
    const d = P.d;
    const vorher = { plies: d.sans.length, strecke: d.strecke, beste: d.besteStrecke, zugFehler: d.zugFehler };
    const m = ziehen(spec, 'du');
    puffer = ''; wahl = null; umw = null; hinweis = '';
    if (!m) { illegal('Versuch ' + (typeof spec === 'string' ? anzeige(spec) : spec.from + '–' + spec.to)); spielMalen(); return false; }
    blitz(true);
    if (ansicht !== 'spiel') return true;
    // Zurücknehmen: 2 s lang; blind höchstens einmal pro Partie
    if (!d.blind || d.zurueck < 1) {
      P.rueck = { bis: Date.now() + RUECK_MS, ...vorher };
      clearTimeout(rueckT);
      rueckT = setTimeout(() => { if (P) { P.rueck = null; if (ansicht === 'spiel') statusMalen(); } }, RUECK_MS + 30);
    }
    spielMalen();
    computerZug();
    return true;
  }
  function zuruecknehmen() {
    if (!P || ansicht !== 'spiel' || !P.rueck || Date.now() > P.rueck.bis) return false;
    const r = P.rueck, d = P.d;
    gen++; denkt = false; engFehler = '';
    d.sans = d.sans.slice(0, r.plies);
    d.strecke = r.strecke; d.besteStrecke = r.beste; d.zugFehler = r.zugFehler;
    d.zurueck++;
    P.rueck = null; P.frage = null;
    clearTimeout(rueckT); clearTimeout(frageT);
    aufbauenP();
    sichern();
    stumm();
    spielMalen();
    return true;
  }

  function engine() {
    if (eng) return eng;
    const E = engineModul();
    if (!E || typeof E.create !== 'function') return null;
    eng = E.create();
    return eng;
  }
  function engineBeenden() {
    if (eng) { try { eng.quit(); } catch (e) { /* schon weg */ } }
    eng = null;
  }

  async function computerZug() {
    if (!P || !offen || ansicht !== 'spiel' || denkt || engFehler) return;
    if (P.c.turn() === P.d.farbe) return;
    denkt = true;
    const meinGen = gen, g = P, t0 = Date.now();
    spielMalen();
    try {
      const e = engine();
      if (!e) throw new Error('Engine fehlt');
      const res = await e.chooseMove(g.c.fen(), g.d.elo);
      if (meinGen !== gen) return;
      const uci = res && res.uci;
      if (!uci) throw new Error('Kein Zug von der Engine');
      /* ein menschlicher Takt ab der Anfrage: stark denkt etwas länger, aber nie träge */
      let takt = (380 + (eloKlemmen(g.d.elo, 400, 2000) - 400) / 1600 * 600) * (0.75 + Math.random() * 0.5);
      if (ruhig()) takt = 150;
      const warte = Math.max(0, takt - (Date.now() - t0));
      if (warte) await new Promise((r) => setTimeout(r, warte));
      if (meinGen !== gen) return;
      denkt = false;
      const m = ziehen({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || 'q' }, 'pc');
      if (!m) throw new Error('Engine-Zug ' + uci + ' ist hier nicht legal');
      if (ansicht === 'spiel') { sprich(P.letzter.text); spielMalen(); vielleichtFragen(); setTimeout(vorAusfuehren, 160); }   // Premove, sobald alles fertig ist
    } catch (err) {
      if (meinGen === gen) { denkt = false; engFehler = String((err && err.message) || err); engineBeenden(); if (ansicht === 'spiel') spielMalen(); }
    } finally {
      if (meinGen === gen) denkt = false;
    }
  }

  /* ---------- Kontrollfragen ---------- */
  function vielleichtFragen() {
    if (!P || ansicht !== 'spiel' || !P.d.fragen || P.frage || P.c.turn() !== P.d.farbe) return;
    if (eigene() < P.d.naechsteFrage) return;
    const h = herkunft(P.d.start, P.d.sans);
    const fr = frageBauen(h.c, h.ids, P.d.farbe, Math.random, P.letzteArt);
    if (!fr) return;
    P.frage = { ...fr, antwort: null, puf: '' };
    P.letzteArt = fr.art;
    sprich(fr.text, false, true);
    spielMalen();
  }
  function frageBeantworten(antwort) {
    const fr = P && P.frage;
    if (!fr || fr.antwort !== null) return;
    const ok = frageRichtig(fr, antwort);
    fr.antwort = antwort; fr.ok = ok;
    const d = P.d;
    if (ok) d.fragenR++;
    else {
      d.fragenF++;
      const gegeben = fr.art === 'angriff' ? (antwort ? 'ja' : 'nein') : fr.art === 'was' ? (antwort ? einFarbe(antwort[1], antwort[0]) + ' ' + NAME[antwort[1]] : 'leer') : antwort;
      fehlerMerken('frage', fr.text + ' Deine Antwort: ' + gegeben + '. ' + fr.loesung, fr.art === 'wo' ? fr.soll : fr.feld);
    }
    d.naechsteFrage = eigene() + fragAbstand();
    sichern();
    if (ok) blitzFarbe(GRUEN_FRAGE); else blitz(false);
    if (!ok) sprich(fr.loesung, false, false);
    frageMalen();
    clearTimeout(frageT);
    frageT = setTimeout(() => { if (P && P.frage === fr) { P.frage = null; if (ansicht === 'spiel') spielMalen(); } }, ok ? 700 : 2200);
  }

  function aufgebenTipp() {
    if (!P || ansicht !== 'spiel') return;
    const jetzt = Date.now();
    if (aufgebenBis > jetzt) {
      aufgebenBis = 0;
      beenden({ erg: P.d.farbe === 'w' ? '0-1' : '1-0', grund: 'aufgegeben', ergebnis: 'aufgabe' });
      return;
    }
    aufgebenBis = jetzt + 3000;
    clearTimeout(aufgebenT);
    aufgebenT = setTimeout(() => { aufgebenBis = 0; if (ansicht === 'spiel') fussMalen(); }, 3050);
    fussMalen();
  }

  function beenden(ende) {
    const d = P.d;
    const eintrag = partieEintrag(d, ende);
    st.partien.push(eintrag);
    st.partien = st.partien.slice(-MAX_PARTIEN);
    st.laufend = null;
    sichern();
    sitzung.push({ ...eintrag, sans: d.sans.slice() });
    letzteRec = protokoll({ ...eintrag, fehlerAlle: d.fehler.slice() });
    gen++; denkt = false; puffer = ''; wahl = null; umw = null; spickt = false;
    clearTimeout(rueckT); clearTimeout(frageT);
    P.ende = eintrag; P.rueck = null; P.frage = null;
    endBrett = d.fehler.length ? 'unscharf' : 'schluss';
    ansicht = 'ende';
    malen();
    const satz = { sieg: 'Gewonnen', remis: 'Remis', niederlage: 'Verloren', aufgabe: 'Aufgegeben' }[ende.ergebnis];
    sprich((ende.grund === 'Schachmatt' ? 'Schachmatt. ' : ende.grund === 'Zuggrenze erreicht' ? 'Zuggrenze erreicht. ' : '') + satz + '.', false, true);
  }

  function nochmalSagen() {
    if (!P) return;
    if (P.frage && P.frage.antwort === null) { sprich(P.frage.text, true); return; }
    if (P.letzter) sprich(P.letzter.text, true);
    else sprich('Du hast ' + farbeName(P.d.farbe) + '. ' + (P.d.start ? figurenSprechen(P.c) : ''), true);
  }

  /* ---------- Eingabe: Brett ---------- */
  function feldTipp(e) {
    if (!pressOk(e)) return;
    const q = e.target.closest('[data-q]');
    if (!q) return;
    e.preventDefault();
    const von = q.dataset.q;
    if (q.releasePointerCapture && q.hasPointerCapture(e.pointerId)) q.releasePointerCapture(e.pointerId);
    feldWahl(von);
    // Ziehen: auf einem anderen Feld loslassen
    const los = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointerup', los, true);
      const z = document.elementFromPoint(ev.clientX, ev.clientY);
      const ziel = z && z.closest('[data-bp-brett] [data-q]');
      if (ziel && ziel.dataset.q !== von && wahl === von) feldWahl(ziel.dataset.q);
    };
    window.addEventListener('pointerup', los, true);
  }
  /* Premove wie bei Chess.com: solange der Computer denkt, Von- und Nach-Feld wählen (rot). Er wird sofort ausgeführt,
     wenn er dann noch erlaubt ist, sonst verfällt er ohne Fehler. */
  const premoveZeit = () => !!(P && ansicht === 'spiel' && !P.frage && (denkt || P.c.turn() !== P.d.farbe));
  function vorWahl(f) {
    const eigen = (x) => { const p = P.c.get(x); return !!p && p.color === P.d.farbe; };
    if (P.vor) { P.vor = null; wahl = eigen(f) ? f : null; }
    else if (!wahl) wahl = eigen(f) ? f : null;
    else if (f === wahl) wahl = null;
    else { P.vor = { from: wahl, to: f }; wahl = null; }
    brettMalen();
  }
  function vorAusfuehren() {
    const v = P && P.vor;
    if (!v) return;
    P.vor = null;
    const z = amZug() ? zuegeAusFeldern(zuege(), v.from, v.to) : [];
    if (!z.length) { brettMalen(); return; }
    const m = z.find((x) => x.promotion === 'q') || z[0];
    spielerZug({ from: m.from, to: m.to, promotion: m.promotion });
  }
  function feldWahl(f) {
    if (premoveZeit()) { vorWahl(f); return; }
    if (!amZug()) return;
    const ms = zuege();
    if (!wahl) {
      if (!hatVon(ms, f)) { illegal('Versuch von ' + f); return; }
      wahl = f; brettMalen(); return;
    }
    if (f === wahl) { wahl = null; brettMalen(); return; }
    const z = zuegeAusFeldern(ms, wahl, f);
    if (!z.length) { const von = wahl; wahl = null; illegal('Versuch ' + von + '–' + f); brettMalen(); return; }
    if (z.length > 1) { umw = { from: wahl, to: f }; umwMalen(); return; }
    spielerZug({ from: z[0].from, to: z[0].to, promotion: z[0].promotion });
  }
  function umwTipp(e) {
    if (!pressOk(e)) return;
    const b = e.target.closest('[data-bp-umwfig]');
    if (!b) { if (e.target.closest('[data-bp-umwweg]')) { e.preventDefault(); umw = null; wahl = null; umwMalen(); brettMalen(); } return; }
    e.preventDefault();
    const u = umw; umw = null; umwMalen();
    if (u) spielerZug({ from: u.from, to: u.to, promotion: b.dataset.bpUmwfig });
  }

  /* ---------- Eingabe: Notation (Tastenfeld und Mac-Tastatur) ---------- */
  function zeichenRein(k) {
    if (!amZug()) return;
    if (k === 'Backspace') { puffer = puffer.slice(0, -1); hinweis = ''; statusMalen(); tastenMalen(); knoepfeMalen(); return; }
    if (k === 'Enter') { enter(); return; }
    if (k === '0-0' || k === '0-0-0') { puffer = k; enter(); return; }
    const neu = anhaengen(puffer, k);
    if (neu === puffer || neu.length > 8) return;
    puffer = neu; hinweis = '';
    const r = eingabe(zuege(), normPuffer(puffer));
    if (r.auto) { spielerZug({ from: r.auto.from, to: r.auto.to, promotion: r.auto.promotion }); return; }
    statusMalen(); tastenMalen(); knoepfeMalen();
  }
  function enter() {
    const roh = puffer;
    const r = eingabeEnter(zuege(), normPuffer(puffer));
    if (r.art === 'leer') return;
    if (r.art === 'zug') { spielerZug({ from: r.zug.from, to: r.zug.to, promotion: r.zug.promotion }); return; }
    if (r.art === 'illegal') { puffer = ''; illegal('Versuch ' + roh); hinweisZeigen('Nicht möglich: ' + roh); return; }
    hinweisZeigen(r.art === 'mehrdeutig' ? 'Mehrdeutig: Linie oder Reihe dazu' : 'Unvollständig');
  }
  function hinweisZeigen(t) {
    hinweis = t;
    statusMalen(); tastenMalen(); knoepfeMalen();
    clearTimeout(hinweisT);
    hinweisT = setTimeout(() => { hinweis = ''; if (ansicht === 'spiel') { statusMalen(); tastenMalen(); } }, 1600);
  }
  function tastTipp(e) {
    if (!pressOk(e)) return;
    const b = e.target.closest('[data-bp-t]');
    if (!b) return;
    e.preventDefault();
    zeichenRein(b.dataset.bpT);
  }

  /* ---------- Kontrollfrage: Antworten ---------- */
  function frageTipp(e) {
    if (!pressOk(e) || !P || !P.frage || P.frage.antwort !== null) return;
    const q = e.target.closest('[data-q]'), b = e.target.closest('[data-bp-a]');
    if (q && P.frage.art === 'wo') { e.preventDefault(); frageBeantworten(q.dataset.q); return; }
    if (b) {
      e.preventDefault();
      const v = b.dataset.bpA;
      frageBeantworten(P.frage.art === 'angriff' ? v === 'ja' : v);
    }
  }

  /* ---------- Brett zeigen (halten) ---------- */
  function blickAn(e) {
    if (!P || ansicht !== 'spiel' || !P.d.spicken || P.frage) return;
    if (e && !pressOk(e)) return;
    if (e) e.preventDefault();
    if (spickt) return;
    spickt = true;
    P.d.blicke++;
    sichern();
    spickMalen();
    fussMalen();
  }
  function blickAus() {
    if (!spickt) return;
    spickt = false;
    if (el) { spickMalen(); fussMalen(); }
  }

  /* ---------- Rückmeldung ---------- */
  function blitzFarbe(farbe, dauer) {
    const b = $('.bp-blitz');
    if (!b) return;
    if (!b.animate) { b.style.background = farbe; setTimeout(() => { b.style.background = 'transparent'; }, 160); return; }
    b.animate([{ backgroundColor: farbe }, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: ruhig() ? 200 : dauer || 380, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
  const blitz = (richtig) => blitzFarbe(richtig ? GRUEN : ROT, richtig ? 420 : 340);

  /* ============================================================
     MALEN
     ============================================================ */
  function malen() {
    $('[data-bp-start]').hidden = ansicht !== 'start' && ansicht !== 'konflikt';
    $('[data-bp-spiel]').hidden = ansicht !== 'spiel';
    $('[data-bp-ende]').hidden = ansicht !== 'ende';
    tonMalen();
    kopfMalen();
    if (ansicht === 'start') startMalen();
    else if (ansicht === 'konflikt') konfliktMalen();
    else if (ansicht === 'spiel') spielMalen();
    else endeMalen();
  }
  function beschreibung(d) {
    const t = [];
    t.push(d.level ? 'Level ' + d.level : 'Blindpartie');
    if (d.ziel === 'matt') t.push(d.grenze ? 'höchstens ' + d.grenze + ' Züge' : 'Matt setzen');
    else t.push(farbeName(d.farbe));
    if (d.blind) t.push('blind');
    else if (!d.spicken) t.push('ohne Brett');
    return t.join(' · ');
  }
  function kopfMalen() {
    const d = P && (ansicht === 'spiel' || ansicht === 'ende') ? (P.ende || P.d) : null;
    let unter = 'Blindschach · Partie', titel = 'Blindpartie';
    if (ansicht === 'konflikt') { unter = 'Blindschach · Partie'; titel = 'Laufende Partie'; }
    else if (d) { unter = beschreibung(d); titel = d.ziel === 'matt' ? 'Mattführung' : 'Gegen ' + d.elo; }
    $('[data-bp-unter]').textContent = unter;
    $('[data-bp-titel]').textContent = titel;
  }

  function startMalen() {
    const e = st.einst;
    const seg = (k, wert, akt, text) => `<button type="button" role="radio" data-bp-set="${k}:${wert}" aria-checked="${akt === wert}">${text}</button>`;
    const jn = (b) => (b ? 'ja' : 'nein');
    const fertig = st.partien.filter((p) => RANG[p.ergebnis]);
    const anz = (k) => fertig.filter((p) => p.ergebnis === k).length;
    const l = fertig[fertig.length - 1];
    const wort = { sieg: 'Sieg', remis: 'Remis', niederlage: 'Niederlage', aufgabe: 'Aufgegeben' };
    const bilanz = fertig.length
      ? `<p class="bp-bilanz">${fertig.length} ${fertig.length === 1 ? 'Partie' : 'Partien'} · ${anz('sieg')} gewonnen · ${anz('remis')} remis · ${anz('niederlage') + anz('aufgabe')} verloren<br>
         <span>Zuletzt ${wort[l.ergebnis]} gegen ${l.elo} · ${l.eigeneZuege || l.zuege} Züge · ${l.illegal || 0} illegal · ${l.blicke} ${l.blicke === 1 ? 'Blick' : 'Blicke'}</span></p>`
      : '<p class="bp-bilanz">Kein Brett, nur Züge. Der Computer sagt seine Züge an, du hältst die Stellung im Kopf.</p>';
    $('[data-bp-start]').innerHTML = `
      <div class="bp-karte bp-elo">
        <small>Gegner</small>
        <div class="bp-elo-reihe">
          <button type="button" class="bp-pm" data-bp-elo="-1" aria-label="schwächer"${e.elo <= ELO_MIN ? ' disabled' : ''}>−</button>
          <b aria-live="polite">${e.elo}</b>
          <button type="button" class="bp-pm" data-bp-elo="1" aria-label="stärker"${e.elo >= ELO_MAX ? ' disabled' : ''}>+</button>
        </div>
        <span class="bp-elo-tx">Elo · ${e.elo < 1000 ? 'locker' : e.elo < 1400 ? 'etwa dein Niveau' : e.elo < 1700 ? 'stark' : 'sehr stark'} <kbd>←</kbd> <kbd>→</kbd></span>
      </div>
      <div class="bp-karte bp-wahl">
        <div class="bp-wahl-z"><span>Farbe</span><div class="bp-seg" role="radiogroup" aria-label="Farbe">
          ${seg('farbe', 'w', e.farbe, 'Weiss')}${seg('farbe', 'b', e.farbe, 'Schwarz')}${seg('farbe', 'zufall', e.farbe, 'Zufall')}</div></div>
        <div class="bp-wahl-z"><span>Zug-Knöpfe<small>Liste der erlaubten Züge</small></span><div class="bp-seg" role="radiogroup" aria-label="Zug-Knöpfe">
          ${seg('knoepfe', 'ja', jn(e.knoepfe), 'An')}${seg('knoepfe', 'nein', jn(e.knoepfe), 'Blind')}</div></div>
        <div class="bp-wahl-z"><span>Brett spicken</span><div class="bp-seg" role="radiogroup" aria-label="Brett spicken">
          ${seg('spicken', 'ja', jn(e.spicken), 'Erlaubt')}${seg('spicken', 'nein', jn(e.spicken), 'Aus')}</div></div>
        <div class="bp-wahl-z"><span>Kontrollfragen<small>alle 6–10 Züge</small></span><div class="bp-seg" role="radiogroup" aria-label="Kontrollfragen">
          ${seg('fragen', 'ja', jn(e.fragen), 'An')}${seg('fragen', 'nein', jn(e.fragen), 'Aus')}</div></div>
      </div>
      <button type="button" class="bt-start" data-bp-los>Partie starten <kbd>⏎</kbd></button>
      ${bilanz}`;
  }

  function konfliktMalen() {
    const l = st.laufend, v = vorgabe;
    const was = (x) => (x.level ? 'Level ' + x.level : 'Blindpartie') + (x.ziel === 'matt' ? ', Mattführung' : ', gegen ' + x.elo);
    $('[data-bp-start]').innerHTML = `
      <div class="bp-karte bp-konflikt">
        <p>Laufende Partie (${esc(was(l))}, ${eigeneZuege(l.sans, l.start, l.farbe)} Züge) weiterspielen oder neu?</p>
        <small>Neu legt die alte als abgebrochen ab.</small>
      </div>
      <button type="button" class="bt-sek breit" data-bp-weiter>Weiterspielen <kbd>⏎</kbd></button>
      <button type="button" class="bt-start" data-bp-neu>Neu: ${esc(was(v))}</button>`;
  }

  function spielMalen() {
    if (!P || ansicht !== 'spiel') return;
    const d = P.d, l = P.letzter;
    let wer, zug, sprech;
    if (l) {
      wer = (l.wer === 'du' ? 'Du' : 'Computer') + ' · ' + farbeName(l.m.color);
      zug = anzeige(l.m.san);
      sprech = l.text;
    } else {
      wer = 'Du hast ' + farbeName(d.farbe);
      zug = P.c.turn() === d.farbe ? 'Dein Zug' : '…';
      sprech = d.ziel === 'matt' ? 'Setze matt' + (d.grenze ? ' in höchstens ' + d.grenze + ' Zügen' : '') + '.' : d.start ? 'Start ab Stellung.' : P.c.turn() === d.farbe ? 'Die Partie beginnt.' : 'Der Computer eröffnet.';
    }
    $('[data-bp-wer]').textContent = wer;
    const z = $('[data-bp-zug]');
    z.textContent = zug;
    z.classList.toggle('text', !l);
    z.classList.toggle('schach', !!(l && /[+#]$/.test(l.m.san)));
    $('[data-bp-sprech]').textContent = sprech;
    statusMalen();
    listeMalen($('[data-bp-liste]'), d, d.blind);
    // Eingabe-Schalter: blind ohne Liste
    const arten = d.blind ? [['brett', 'Brett'], ['tasten', 'Tasten']] : [['knoepfe', 'Liste'], ['brett', 'Brett'], ['tasten', 'Tasten']];
    const a = art();
    $('[data-bp-segs]').innerHTML = arten.map(([k, t]) => `<button type="button" role="radio" data-bp-eingabe="${k}" aria-checked="${a === k}">${t}</button>`).join('');
    $('[data-bp-knoepfe]').hidden = a !== 'knoepfe';
    $('[data-bp-brettfeld]').hidden = a !== 'brett';
    $('[data-bp-tasten]').hidden = a !== 'tasten';
    $('[data-bp-mitte]').classList.toggle('wartet', !amZug() && !P.frage);
    knoepfeMalen(); brettMalen(); tastenMalen();
    umwMalen(); frageMalen(); spickMalen(); fussMalen();
  }
  function statusMalen() {
    if (!P || ansicht !== 'spiel') return;
    const s = $('[data-bp-status]');
    const rueckDa = P.rueck && Date.now() < P.rueck.bis;
    if (rueckDa) s.innerHTML = '<button type="button" class="bp-rueck" data-bp-rueck>↶ Zurück</button>';
    else if (engFehler) s.innerHTML = '<button type="button" class="bp-nochmal" data-bp-neu-engine>Computer hängt · nochmal</button>';
    else if (denkt) s.innerHTML = '<span class="bp-denkt">denkt</span>';
    else if (P.frage) s.innerHTML = '<span class="bp-dran">Kontrollfrage</span>';
    else if (hinweis) s.innerHTML = `<span class="bp-hinweis">${esc(hinweis)}</span>`;
    else if (puffer) s.innerHTML = `<span class="bp-puffer">${esc(puffer)}<i></i></span>`;
    else if (P.c.turn() === P.d.farbe) s.innerHTML = '<span class="bp-dran">Dein Zug</span>';
    else s.textContent = '';
  }

  function listeMalen(box, d, kurz) {
    const sans = d.sans;
    if (!sans.length) {
      if (d.start) { const f = figurenListe(aufbauen([], d.start)); box.innerHTML = `<span class="bp-figl"><b>Weiss</b> ${esc(f.w)}</span><span class="bp-figl"><b>Schwarz</b> ${esc(f.b)}</span>`; }
      else box.innerHTML = '<span class="bp-leer">Noch keine Züge</span>';
      return;
    }
    const n = sans.length;
    const paare = kurz ? kurzListe(sans, d.start) : zugpaare(sans, d.start);
    const zz = (t, idx) => (t == null ? '<span class="bp-lz leer">…</span>' : `<span class="bp-lz${idx === n - 1 ? ' jetzt' : ''}">${esc(t)}</span>`);
    box.innerHTML = paare.map((p) => `<span class="bp-paar"><span class="bp-nr">${p.nr}.</span>${zz(p.w, p.wi)}${p.b != null ? zz(p.b, p.bi) : ''}</span>`).join(' ');
    box.classList.toggle('kurz', !!kurz);
    box.scrollTop = box.scrollHeight;
  }

  function knoepfeMalen() {
    if (!P || ansicht !== 'spiel' || art() !== 'knoepfe') return;
    const box = $('[data-bp-knoepfe]');
    const alle = P.c.turn() === P.d.farbe ? zuege() : [];
    const sichtbar = new Set(eingabe(alle, normPuffer(puffer)).treffer.map((m) => m.san));
    const gr = gruppieren(alle);
    box.innerHTML = gr.length ? gr.map((g) => {
      const chips = g.zuege.filter((x) => sichtbar.has(x.san));
      if (!chips.length) return '';
      return `<div class="bp-gr"><span class="bp-gn">${g.name}</span><div class="bp-chips">${chips.map((x) =>
        `<button type="button" class="bp-k" data-bp-san="${esc(x.san)}">${esc(x.text)}</button>`).join('')}</div></div>`;
    }).join('') + '<p class="bp-tipp"><kbd>Sf3</kbd> <kbd>exd5</kbd> <kbd>0-0</kbd> tippen · <kbd>⏎</kbd></p>'
      : '<p class="bp-warte">Der Computer ist am Zug.</p>';
  }

  function tastenMalen() {
    if (!P || ansicht !== 'spiel' || art() !== 'tasten') return;
    const t = (k, text, kl) => `<button type="button" class="bp-t${kl ? ' ' + kl : ''}" data-bp-t="${k}">${text || k}</button>`;
    $('[data-bp-tasten]').innerHTML = `
      <div class="bp-anz${hinweis ? ' hinweis' : ''}" aria-live="polite">${hinweis ? esc(hinweis) : puffer ? esc(puffer) + '<i></i>' : '<span>Zug tippen</span>'}</div>
      <div class="bp-tr f">${['K', 'D', 'T', 'L', 'S'].map((k) => t(k)).join('')}${t('x', '×')}</div>
      <div class="bp-tr">${[...FILES].map((k) => t(k)).join('')}</div>
      <div class="bp-tr">${[1, 2, 3, 4, 5, 6, 7, 8].map((k) => t(String(k))).join('')}</div>
      <div class="bp-tr u">${t('0-0', '0-0', 'r')}${t('0-0-0', '0-0-0', 'r')}${t('Backspace', '⌫', 'w')}${t('Enter', 'Ziehen', 'los')}</div>`;
  }

  function quadrate(fig, markiert, wahlFeld, sicht, gut, schlecht) {
    const s = sicht || (P ? P.d.farbe : 'w');
    const reihen = s === 'b' ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const linien = s === 'b' ? [...FILES].reverse() : [...FILES];
    const z = [];
    reihen.forEach((r) => linien.forEach((c) => {
      const f = c + r, h = (FILES.indexOf(c) + r) % 2 === 1 ? 'd' : 'h';   // a1 ist dunkel
      const p = fig && fig[f];
      const kl = 'bp-q ' + h + (markiert && markiert.includes(f) ? ' zuletzt' : '') + (wahlFeld === f ? ' wahl' : '') + (gut === f ? ' gut' : '') + (schlecht === f ? ' schlecht' : '');
      z.push(`<div class="${kl}" data-q="${f}" role="gridcell" aria-label="${f}">${p ? figur(p) : ''}</div>`);
    }));
    return z.join('');
  }
  function figur(p) {
    if (typeof LearnChessBoard !== 'undefined' && LearnChessBoard && typeof LearnChessBoard.glyph === 'function') return LearnChessBoard.glyph(p.type, p.color);
    return `<b class="bp-uc ${p.color}" aria-hidden="true">${UC[p.type]}&#xFE0E;</b>`;
  }
  function figurenVon(c) {
    const m = {};
    c.board().forEach((reihe) => reihe.forEach((x) => { if (x) m[x.square] = x; }));
    return m;
  }
  function brettMalen() {
    if (!P || ansicht !== 'spiel' || art() !== 'brett') return;
    const l = P.letzter && P.letzter.m;
    $('[data-bp-brett]').innerHTML = quadrate(null, l ? [l.from, l.to] : null, wahl);
    if (P.vor) [P.vor.from, P.vor.to].forEach((f) => { const q = el.querySelector(`[data-bp-brett] [data-q="${f}"]`); if (q) q.classList.add('vor'); });
    $('[data-bp-mitte]').classList.toggle('premove', premoveZeit());
  }
  /* Feld des Königs im Schach, nur für Bretter, auf denen man die Figuren sieht */
  function imSchach(c) {
    if (!c.inCheck()) return null;
    let f = null;
    c.board().forEach((reihe) => reihe.forEach((x) => { if (x && x.type === 'k' && x.color === c.turn()) f = x.square; }));
    return f;
  }
  function umwMalen() {
    const u = $('[data-bp-umw]');
    if (!umw) { u.hidden = true; u.innerHTML = ''; return; }
    u.hidden = false;
    u.innerHTML = `<div class="bp-umw-karte"><small>Umwandlung auf ${umw.to}</small><div class="bp-umw-reihe">${['q', 'r', 'b', 'n'].map((t) =>
      `<button type="button" data-bp-umwfig="${t}">${NAME[t]}</button>`).join('')}</div><button type="button" class="bp-umw-weg" data-bp-umwweg>Abbrechen</button></div>`;
  }
  function frageMalen() {
    const box = $('[data-bp-frage]');
    const fr = P && P.frage;
    if (!fr) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const fertig = fr.antwort !== null;
    let antwort = '';
    if (fr.art === 'wo') {
      antwort = `<div class="bp-frage-brett"><div class="bp-brett">${quadrate(null, null, null, P.d.farbe, fertig ? fr.soll : null, fertig && !fr.ok ? fr.antwort : null)}</div></div>`;
    } else if (fr.art === 'angriff') {
      const k = (v, t) => `<button type="button" class="bp-a${fertig && fr.soll === (v === 'ja') ? ' gut' : ''}${fertig && !fr.ok && fr.antwort === (v === 'ja') ? ' schlecht' : ''}" data-bp-a="${v}">${t}</button>`;
      antwort = `<div class="bp-antw"><div class="bp-a2">${k('nein', 'Nein')}${k('ja', 'Ja')}</div></div>`;
    } else {
      const k = (v, t) => `<button type="button" class="bp-a${fertig && fr.soll === v ? ' gut' : ''}${fertig && !fr.ok && fr.antwort === v ? ' schlecht' : ''}" data-bp-a="${v}">${t}</button>`;
      const reihe = (f) => ['k', 'q', 'r', 'b', 'n', 'p'].map((t) => k(f + t, (f === 'w' ? '<i class="w"></i>' : '<i class="b"></i>') + (t === 'p' ? 'B' : FIG[t]))).join('');
      antwort = `<div class="bp-antw"><small>Weiss</small><div class="bp-a6">${reihe('w')}</div><small>Schwarz</small><div class="bp-a6">${reihe('b')}</div><div class="bp-a1">${k('', 'Leeres Feld')}</div></div>`;
    }
    box.innerHTML = `<div class="bp-frage-karte${fertig ? (fr.ok ? ' ok' : ' falsch') : ''}">
      <small>Kontrollfrage</small><b>${esc(fr.text)}</b>
      ${fertig ? `<span class="bp-frage-erg">${fr.ok ? 'Richtig' : esc(fr.loesung)}</span>` : ''}
      ${antwort}</div>`;
  }
  /* Brett als Karte (Quizlet): leeres Brett, Antippen dreht die Stellung nach oben, nochmal Antippen dreht zurück. Nur in der Eingabe ohne Brett (Tasten, Liste). */
  const karteDa = () => !!(P && ansicht === 'spiel' && art() !== 'brett');
  function karteDrehen() {
    if (!P || !karteDa() || P.frage) return;
    if (!P.d.spicken) {
      const k = $('[data-bp-karte]');
      if (k) { k.classList.remove('nein'); void k.offsetWidth; k.classList.add('nein'); }
      return;
    }
    if (spickt) blickAus(); else blickAn(null);
  }
  function karteMalen() {
    const k = $('[data-bp-karte]');
    if (!k) return;
    const da = karteDa();
    k.hidden = !da;
    if (!da) return;
    const v = $('[data-bp-kartev]');
    if (!v.firstChild) v.innerHTML = quadrate(null, null, null);
    $('[data-bp-hinw]').textContent = P.d.spicken ? (spickt ? 'Tippen: Stellung wieder verbergen' : 'Tippen: Stellung ansehen (zählt als Blick)') : 'In diesem Level ist kein Blick erlaubt';
  }
  function spickMalen() {
    const s = $('[data-bp-spick]');
    karteMalen();
    if (karteDa()) {
      s.hidden = true;
      const k = $('[data-bp-karte]');
      k.classList.toggle('auf', !!(spickt && P && !P.frage));   // eine Kontrollfrage darf nicht verdeckt werden
      if (spickt && P) {
        const l = P.letzter;
        $('[data-bp-karteh]').innerHTML = quadrate(figurenVon(P.c), l ? [l.m.from, l.m.to] : null, null);
        const kk = imSchach(P.c), qq = kk && $('[data-bp-karteh]').querySelector(`[data-q="${kk}"]`);
        if (qq) qq.classList.add('schach');
      }
      return;
    }
    if (!spickt || !P) { s.hidden = true; return; }
    const l = P.letzter;
    $('[data-bp-spickbrett]').innerHTML = quadrate(figurenVon(P.c), l ? [l.m.from, l.m.to] : null, null);
    const k = imSchach(P.c), q = k && $('[data-bp-spickbrett]').querySelector(`[data-q="${k}"]`);
    if (q) q.classList.add('schach');
    s.hidden = false;
  }
  function fussMalen() {
    if (!P) return;
    const b = $('[data-bp-blick]');
    b.hidden = !P.d.spicken;
    b.classList.toggle('drueckt', spickt);
    $('[data-bp-blicke]').textContent = String(P.d.blicke);
    const a = $('[data-bp-aufgeben]');
    const fragt = aufgebenBis > Date.now();
    a.classList.toggle('fragt', fragt);
    a.setAttribute('aria-label', fragt ? 'Wirklich aufgeben? Nochmal tippen' : 'Aufgeben');
  }

  function endeMalen() {
    const e = P && P.ende;
    if (!e) return;
    const titel = { sieg: 'Gewonnen', remis: 'Remis', niederlage: 'Verloren', aufgabe: 'Verloren' }[e.ergebnis];
    const ton = e.ergebnis === 'sieg' ? 'gut' : e.ergebnis === 'remis' ? '' : 'schlecht';
    const d = P.d, l = P.letzter;
    let zeile;
    if (e.ziel === 'matt') zeile = (e.grund === 'Schachmatt' ? 'Matt in ' + e.eigeneZuege + ' ' + (e.eigeneZuege === 1 ? 'Zug' : 'Zügen') : esc(e.grund.charAt(0).toUpperCase() + e.grund.slice(1)) + ' · ' + e.eigeneZuege + ' Züge') + (e.grenze ? ' · Grenze ' + e.grenze : '');
    else zeile = esc(e.grund.charAt(0).toUpperCase() + e.grund.slice(1)) + ' · ' + e.eigeneZuege + ' ' + (e.eigeneZuege === 1 ? 'Zug' : 'Züge');
    const kachel = (wert, name, schlecht) => `<span class="bp-kachel${schlecht ? ' schlecht' : ''}"><b>${wert}</b><small>${name}</small></span>`;
    const kacheln = [kachel(e.illegal, 'illegal', e.illegal > 0), d.fragen || e.fragenR + e.fragenF ? kachel(e.fragenR + '/' + (e.fragenR + e.fragenF), 'Fragen', e.fragenF > 0) : '',
      kachel(e.besteStrecke, 'Strecke'), e.spicken ? kachel(e.blicke, e.blicke === 1 ? 'Blick' : 'Blicke') : '', e.zurueck ? kachel(e.zurueck, 'zurück') : ''].join('');
    const f = d.fehler[0];
    let brett = '', unter = '';
    if (f && endBrett === 'unscharf') {
      const c = new (ChessK())(f.fen);
      brett = quadrate(figurenVon(c), null, null, d.farbe, f.art === 'frage' ? f.feld : null, null);
      unter = `<p class="bp-unscharf"><b>Hier wurde dein Bild unscharf</b> · Zug ${f.nr}: ${esc(f.text)}</p>`;
    } else {
      brett = quadrate(figurenVon(P.c), l ? [l.m.from, l.m.to] : null, null, d.farbe);
      unter = f ? '' : '<p class="bp-unscharf scharf">Dein Bild blieb die ganze Partie scharf.</p>';
    }
    const umschalter = f ? `<div class="bp-seg bp-endseg" role="radiogroup">
        <button type="button" role="radio" data-bp-endbrett="unscharf" aria-checked="${endBrett === 'unscharf'}">Unscharf</button>
        <button type="button" role="radio" data-bp-endbrett="schluss" aria-checked="${endBrett === 'schluss'}">Schluss</button></div>` : '';
    $('[data-bp-ende]').innerHTML = `
      <div class="bp-karte bp-erg">
        <b class="${ton}">${titel}</b>
        <span>${zeile}</span>
        <div class="bp-kacheln">${kacheln}</div>
      </div>
      ${unter}
      ${umschalter}
      <div class="bp-mitte bp-endbrett"><div class="bp-brettfeld"><div class="bp-brett offen" aria-label="Stellung">${brett}</div></div></div>
      <div class="bp-liste" data-bp-endliste></div>
      <div class="bp-ende-knoepfe">
        ${letzteRec ? '<button type="button" class="bt-sek" data-bp-analyse>Analyse</button>' : ''}
        <button type="button" class="bt-sek" data-bp-fertig>Fertig</button>
        <button type="button" class="bt-start" data-bp-nochmal>${vorgabe ? 'Nochmal' : 'Neue Partie'} <kbd>⏎</kbd></button>
      </div>`;
    listeMalen($('[data-bp-endliste]'), d, false);
  }

  /* ============================================================
     TASTEN (Mac)
     ============================================================ */
  function taste(e) {
    if (!offen) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();                               // Brett und Cockpit darunter schlafen
    if (e.key === 'Escape') {
      e.preventDefault();
      if (ansicht === 'spiel' && (puffer || wahl || umw)) { puffer = ''; wahl = null; umw = null; spielMalen(); return; }
      zu(); return;
    }
    if (ansicht === 'start') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); st.einst.elo = eloStufe(st.einst.elo + (e.key === 'ArrowRight' ? 1 : -1) * ELO_SCHRITT); sichern(); startMalen(); }
      else if (e.key === 'Enter') { e.preventDefault(); spracheWecken(); losAusEinst(); }
      return;
    }
    if (ansicht === 'konflikt') { if (e.key === 'Enter') { e.preventDefault(); weiterspielen(); } return; }
    if (ansicht === 'ende') {
      if (e.key === 'Enter') { e.preventDefault(); if (vorgabe) neuePartie(vorgabe); else { P = null; ansicht = 'start'; malen(); } }
      return;
    }
    // Kontrollfrage: Feld tippen (zwei Zeichen) oder j/n
    if (P && P.frage && P.frage.antwort === null) {
      const fr = P.frage;
      if (fr.art === 'angriff' && /^[jynJYN]$/.test(e.key)) { e.preventDefault(); frageBeantworten(/[jyJY]/.test(e.key)); return; }
      if (fr.art === 'angriff' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); frageBeantworten(e.key === 'ArrowRight'); return; }
      if (fr.art === 'wo' && /^[a-h1-8]$/.test(e.key)) {
        e.preventDefault();
        fr.puf = /^[a-h]$/.test(e.key) ? e.key : fr.puf.length === 1 ? fr.puf + e.key : '';
        if (fr.puf.length === 2) frageBeantworten(fr.puf);
        return;
      }
      if (e.key === ' ') e.preventDefault();
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (e.target && e.target.closest && e.target.closest('[data-bp-ansage]')) return;
      if (!e.repeat) blickAn(null);
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (puffer) zeichenRein('Backspace');
      else zuruecknehmen();
      return;
    }
    if (e.key === 'Enter') { if (!puffer) return; e.preventDefault(); zeichenRein('Enter'); return; }
    const z = zeichen(e.key);
    if (z === null) return;
    e.preventDefault();
    zeichenRein(e.key);
  }
  function tasteHoch(e) {
    if (!offen) return;
    if (e.key === ' ') { e.stopPropagation(); blickAus(); }
  }

  /* ============================================================
     AUF / ZU
     ============================================================ */
  function oeffne(o) {
    o = o || {};
    danach = typeof o.zurueck === 'function' ? o.zurueck : null;
    st = laden();
    if (!el) bauen();
    sitzung = [];
    spickt = false;
    vorgabe = vorgabeAus(o);
    el.hidden = false;
    offen = true;
    window.addEventListener('keydown', taste, true);
    window.addEventListener('keyup', tasteHoch, true);
    spracheWecken();
    const l = st.laufend;
    if (vorgabe) {
      if (!l) neuePartie(vorgabe);
      else if (passt(l, vorgabe)) { partieAnnehmen(); computerZug(); }
      else if (!l.sans.length) { st.laufend = null; neuePartie(vorgabe); }
      else { P = null; ansicht = 'konflikt'; malen(); }
    } else if (l) { partieAnnehmen(); computerZug(); }
    else { P = null; ansicht = 'start'; malen(); }
  }

  function ergebnisFuerZurueck() {
    const b = bestesErgebnis(sitzung);
    if (b) return rueckgabe(b, true);
    const d = st && st.laufend;
    if (d) return rueckgabe(d, false);
    const v = vorgabe || (st ? { ...st.einst, level: null } : {});
    return rueckgabe({ elo: v.elo, spicken: v.spicken, level: v.level, farbe: v.farbe, ziel: v.ziel, grenze: v.grenze }, false);
  }

  function zu() {
    if (!el || !offen) return;
    gen++; denkt = false;
    engineBeenden();
    stumm();
    spickt = false;
    [aufgebenT, rueckT, frageT, hinweisT].forEach(clearTimeout);
    if (P && P.frage && P.frage.antwort !== null) P.frage = null;
    if (P) P.rueck = null;
    sichern();
    offen = false;
    el.hidden = true;
    window.removeEventListener('keydown', taste, true);
    window.removeEventListener('keyup', tasteHoch, true);
    const r = ergebnisFuerZurueck();
    if (ansicht === 'ende') { P = null; ansicht = 'start'; }
    if (danach) { const d = danach; danach = null; d(r); }
  }

  /* ============================================================
     SELBSTTEST (reine Logik, ohne Engine)
     ============================================================ */
  function selftest() {
    const fehler = [];
    const ok = (c, m) => { if (!c) fehler.push(m); };
    const C = ChessK();
    if (!C) return { ok: false, fehler: ['chess.js fehlt'] };
    ok(deSan('Nf3') === 'Sf3' && deSan('Bxb5+') === 'Lxb5+' && deSan('e8=Q#') === 'e8=D#' && deSan('Rad1') === 'Tad1', 'deSan');
    const c = new C();
    ['e4', 'd5'].forEach((s) => c.move(s));
    const m = c.move('exd5');
    ok(ansage(m) === 'Bauer schlägt d5', 'Ansage Bauernschlag: ' + ansage(m));
    const ms = new C().moves({ verbose: true });
    ok((eingabe(ms, 'Sf3').auto || {}).san === 'Nf3', 'Eingabe Sf3');
    ok(eingabeEnter(ms, 'e5').art === 'illegal' && eingabeEnter(ms, 'S').art === 'unvollstaendig', 'Enter illegal/unvollständig');
    const c3 = aufbauen(['f3', 'e5', 'g4', 'Qh4#']);
    ok(c3 && endeGrund(c3) && endeGrund(c3).erg === '0-1', 'Matt erkannt');
    const d = { am: '2026-11-09T10:00:00Z', elo: 2000, farbe: 'w', sans: ['Qg7#'], start: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', ziel: 'matt', grenze: 15, blicke: 0 };
    const c4 = aufbauen(d.sans, d.start);
    ok(c4 && (endePruefen(c4, d) || {}).ergebnis === 'sieg', 'Matt-Ziel');
    return { ok: fehler.length === 0, fehler };
  }

  return {
    oeffne, zu, offen: () => offen, selftest,
    _intern: { deSan, knopfText, anzeige, ansage, zeichen, normPuffer, anhaengen, schluessel, eingabe, eingabeEnter, zuegeAusFeldern, hatVon, gruppieren,
      fenGueltig, startFarbe, aufbauen, eigeneZuege, zuegeZahl, nummerVonPly, zugpaare, kurzListe, figurenListe, figurenSprechen, endeGrund, ausSicht,
      endePruefen, pgnBauen, herkunft, frageBauen, frageRichtig, fragAbstand, normSpeicher, normLaufend, passt, partieEintrag, rueckgabe,
      bestesErgebnis, vorgabeAus, eloStufe, eloKlemmen, KEY },
    /* nur für Tests im Browser */
    _zustand: () => ({ ansicht, denkt, engFehler, puffer, hinweis, wahl, spickt, laufend: st && st.laufend, ende: P && P.ende, fen: P && P.c && P.c.fen(),
      engine: !!eng, frage: P && P.frage, rueck: !!(P && P.rueck && Date.now() < P.rueck.bis), art: P ? art() : null }),
    _zug: (san) => spielerZug(san),
    _feld: (f) => feldWahl(f),
    _taste: (k) => zeichenRein(k),
    _antwort: (a) => frageBeantworten(a),
    _fragen: () => { if (P) { P.d.naechsteFrage = 0; vielleichtFragen(); } },
    _zurueck: () => zuruecknehmen(),
    _blick: (an) => (an ? blickAn(null) : blickAus())
  };
})();
window.BrettBlindpartie = BrettBlindpartie;
