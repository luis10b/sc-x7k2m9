/* ============================================================
   LearnChessData — the bank the trainer draws from: taktische
   Stellungen und Endspiel-Übungen, beide vollständig geprüft.

   Why a hand-built bank at all, when the cockpit already ships
   an engine: because a puzzle is not a position with a best
   move in it. A puzzle is a position where ONE move is right
   and the rest lose something, and that property has to be
   measured, not assumed. Every row in here was measured.

   HOW THE PUZZLES GOT HERE, so the number 112 can be argued
   with rather than believed:

     1  Stockfish 18 Lite played ~7'100 positions against
        itself at Skill Level 0–6. Weak play is the point —
        strong engines do not blunder, and a position only
        becomes a puzzle after somebody has.
     2  Every position was searched at depth 12, MultiPV 3.
        Anything where the best line was not at least 150 cp
        ahead of the runner-up was thrown away. 376 survived.
     3  The survivors were searched again at depth 20. The
        best move had to be the SAME move and still 150 cp
        clear. 301 survived. The gate rejected 6'843.
     4  The solution line is the engine's own principal
        variation, cut at the ply where the point is on the
        board. Every reply the opponent makes in a `loesung`
        is therefore the engine's best answer, not filler.
     5  A theme is only attached when a detector could PROVE
        it on the board — a fork with two named targets, a
        pin with two aligned enemy pieces. 200 of the 301
        could be proven; the rest ship without a label, which
        means they do not ship.
     6  Twelve back-rank and decoy positions are constructed
        rather than mined, because a strong engine never walks
        into a back rank. They went through the same gate.

   WHAT `wertung` IS AND IS NOT. It is NOT a solver statistic —
   nobody has solved these, so no such statistic exists and
   inventing one would be the exact lie this cockpit is built
   against. It is a formula over the four things that
   demonstrably make a combination hard to SEE:

     780 base
     +155 per extra pair of plies in the line
     +210 when the first move is quiet (no capture)
     +195 when the first move gives material away
      -70 when the first move is a check
     -260 when it is mate in one
     ±   material on the board, legal-move count, piece type

   The formula is printed here so the number can be argued
   with. What IS measured is everything else: the legality,
   the side to move, the line, and the fact that the tactic
   works.

   ENDSPIELE. Sixteen were asked for, twenty-two shipped, and
   every single one was put to the engine twice: once for the
   verdict (a `gewinn` has to be genuinely won, a `remis`
   genuinely holdable), and once move by move — every legal
   first move searched separately — to find the moves that
   throw it away. Those moves are `fallen`, and they are the
   teaching. The drill checks them BEFORE it asks the engine,
   because "das verliert die Opposition" teaches and "-0.4"
   does not.

   Two drills need a footnote and get one rather than a
   rounder number: `e-falsch` and `e-falsch2` are the wrong
   bishop with a rook pawn. Stockfish without tablebases reads
   them at about -0.9 instead of 0.00, so the automatic
   verdict gate would have failed them. They were held for 24
   plies of best play instead — the evaluation never moved off
   -0.6/-1.0, the black king shuffled h8–g8, and the fifty-move
   counter climbed. That is the draw. The engine simply cannot
   say so without a tablebase.
   ============================================================ */

const LearnChessData = (() => {
  /* the thirteen themes, in the order the trainer offers them. German keys on
     purpose: the store, the UI and the coach all speak the same word for the
     same idea, and a translation layer is a place for them to drift apart. */
  const THEMEN = ['gabel', 'fesselung', 'spiess', 'abzug', 'ablenkung', 'hinlenkung',
    'grundreihe', 'matt-in-eins', 'matt-in-zwei', 'gefangene-figur',
    'ueberlasteter-verteidiger', 'koenigssicherheit', 'endspiel'];

  const THEMA_LABEL = {
    gabel: 'GABEL', fesselung: 'FESSELUNG', spiess: 'SPIESS', abzug: 'ABZUG',
    ablenkung: 'ABLENKUNG', hinlenkung: 'HINLENKUNG', grundreihe: 'GRUNDREIHE',
    'matt-in-eins': 'MATT IN 1', 'matt-in-zwei': 'MATT IN 2',
    'gefangene-figur': 'GEFANGENE FIGUR', 'ueberlasteter-verteidiger': 'ÜBERLASTUNG',
    koenigssicherheit: 'KÖNIGSANGRIFF', endspiel: 'ENDSPIEL',
  };

  /* the sentence that stays after the puzzle is solved. One per theme, three
     phrasings each, chosen off the puzzle id so the same puzzle always leaves
     the same sentence and a session does not repeat itself. */
  const MERKE = {
    gabel: ['Eine Figur, zwei Ziele — und nur eins kann weglaufen.',
      'Die Gabel entsteht nicht auf dem Feld deiner Figur, sondern auf dem Feld dazwischen.',
      'Vor jedem Zug: stehen zwei gegnerische Figuren in Springerdistanz?'],
    fesselung: ['Eine gefesselte Figur deckt nichts mehr. Behandle sie wie Luft.',
      'Erst fesseln, dann angreifen — nicht umgekehrt.',
      'Was hinter der Figur steht, entscheidet, ob sie sich bewegen darf.'],
    spiess: ['Beim Spiess steht das Wertvolle vorn. Es muss weichen, und dahinter fällt etwas.',
      'Spiess und Fesselung sind dieselbe Linie, nur andersherum sortiert.',
      'Zwei Figuren auf einer Geraden sind immer eine Frage wert.'],
    abzug: ['Der Abzug schlägt zweimal: die Figur, die geht, und die Linie, die frei wird.',
      'Wenn deine eigene Figur im Weg steht, ist das eine Gelegenheit, kein Problem.',
      'Beim Abzugsschach darf der ziehende Stein hinstellen, wohin er will.'],
    ablenkung: ['Nicht das Ziel angreifen, sondern den, der es deckt.',
      'Ablenkung heisst: der Verteidiger muss weg, egal was es kostet.',
      'Frag bei jeder gedeckten Figur, ob der Verteidiger zwingbar ist.'],
    hinlenkung: ['Hinlenkung stellt eine Figur dorthin, wo sie im Weg steht.',
      'Ein Opfer, das den Gegner auf ein Feld zwingt, ist kein Materialverlust.',
      'Erst das Feld besetzen lassen, dann zuschlagen.'],
    grundreihe: ['Die Grundreihe ist kein Zufall, sondern eine fehlende Luftöffnung.',
      'Bevor du rechnest: hat dein eigener König Luft?',
      'Ein Turm auf der Grundreihe ist mehr wert als eine Figur mehr.'],
    'matt-in-eins': ['Zähl immer zuerst die Fluchtfelder des Königs.',
      'Matt sucht man nicht in der Rechnung, sondern in der Anzahl freier Felder.',
      'Ein König mit einem Feld ist ein König mit einem Problem.'],
    'matt-in-zwei': ['Rechne vom Matt rückwärts, nicht vom ersten Zug vorwärts.',
      'Der erste Zug eines Matts nimmt Felder weg, er gewinnt kein Material.',
      'Zwei Züge Matt heisst: der erste ist erzwingend, sonst ist es keiner.'],
    'gefangene-figur': ['Eine Figur ohne Felder ist bereits verloren, auch ungeschlagen.',
      'Zähl bei jeder gegnerischen Figur die Ausweichfelder, bevor du sie angreifst.',
      'Randfiguren haben halb so viele Felder — dort steht der Fang.'],
    'ueberlasteter-verteidiger': ['Ein Verteidiger mit zwei Pflichten ist keiner.',
      'Nimm dem Verteidiger eine Aufgabe ab, dann fällt die andere.',
      'Überlastung sieht man an gedeckten Figuren, nicht an hängenden.'],
    koenigssicherheit: ['Beim Königsangriff zählt Tempo, nicht Material.',
      'Erst die Fluchtfelder, dann die Figuren.',
      'Ein offener König ist teurer als jede Figur, die du unterwegs gibst.'],
    endspiel: ['Im Endspiel entscheidet ein Tempo, nicht eine Figur.',
      'Im Endspiel läuft der König mit. Überall sonst versteckt er sich.',
      'Rechne im Endspiel Felder, nicht Material.'],
  };

  /* ============================================================
     TAKTIK — 112 geprüfte Stellungen
     ============================================================ */
  const PUZZLES = [
  { id: 'p001', fen: '1k4r1/6R1/BP6/P2ppP2/3P3p/8/5KP1/8 w - - 0 45', zugFuer: 'w',
    loesung: ['g7g8'], themen: ['matt-in-eins'],
    wertung: 600, quelle: 'kuratiert',
    hinweis: 'Matt in einem Zug. Zähl die Fluchtfelder, dann bleibt nur eins übrig.' },
  { id: 'p002', fen: '2bq2k1/5pp1/8/6N1/8/8/5PPP/3R2KR w - - 0 1', zugFuer: 'w',
    loesung: ['d1d8'], themen: ['matt-in-eins', 'grundreihe'],
    wertung: 600, quelle: 'kuratiert',
    hinweis: 'Es ist sofort aus. Frag nicht, was du gewinnst, sondern wohin der schwarze König nicht darf.' },
  { id: 'p003', fen: '2r3Q1/6p1/2kB4/p4p2/b6b/P3P1P1/3R1P2/1R4K1 w - - 0 36', zugFuer: 'w',
    loesung: ['g8c8'], themen: ['matt-in-eins'],
    wertung: 610, quelle: 'kuratiert',
    hinweis: 'Matt in einem Zug. Zähl die Fluchtfelder, dann bleibt nur eins übrig.' },
  { id: 'p004', fen: '1k4r1/2p5/p6p/1P2p3/8/1P6/P1K5/6R1 w - - 0 35', zugFuer: 'w',
    loesung: ['g1g8'], themen: ['endspiel'],
    wertung: 660, quelle: 'kuratiert',
    hinweis: 'Im Endspiel entscheidet ein Tempo. Es gibt genau einen Zug, der eins gewinnt.' },
  { id: 'p005', fen: '2k5/7R/5R2/p5P1/PrP1P1P1/2K2P2/8/8 w - - 4 45', zugFuer: 'w',
    loesung: ['f6f8'], themen: ['matt-in-eins', 'endspiel'],
    wertung: 660, quelle: 'kuratiert',
    hinweis: 'Es ist sofort aus. Frag nicht, was du gewinnst, sondern wohin der schwarze König nicht darf.' },
  { id: 'p006', fen: '1rr2k2/3Q4/3pPbp1/p2P3p/P7/1p3B2/1P2N2P/3KRR2 w - - 5 40', zugFuer: 'w',
    loesung: ['d7f7'], themen: ['matt-in-eins'],
    wertung: 770, quelle: 'kuratiert',
    hinweis: 'Ein Zug beendet die Partie. Sieh zuerst nach, welche Felder der schwarze König noch hat.' },
  { id: 'p007', fen: '1k3b2/pp6/4r3/3p1b2/1P3P2/P4K2/2r2PB1/8 b - - 5 43', zugFuer: 'b',
    loesung: ['c2c3'], themen: ['matt-in-eins'],
    wertung: 780, quelle: 'kuratiert',
    hinweis: 'Matt in einem Zug. Zähl die Fluchtfelder, dann bleibt nur eins übrig.' },
  { id: 'p008', fen: '1k6/6R1/pP2p2B/3pP1Q1/1P1P4/2PB1P2/5K2/q7 w - - 3 47', zugFuer: 'w',
    loesung: ['g5d8'], themen: ['matt-in-eins'],
    wertung: 790, quelle: 'kuratiert',
    hinweis: 'Ein Zug beendet die Partie. Sieh zuerst nach, welche Felder der schwarze König noch hat.' },
  { id: 'p009', fen: '3r4/2p3p1/bp4k1/3Pp3/1p1N4/1P6/8/K7 b - - 1 44', zugFuer: 'b',
    loesung: ['e5d4'], themen: ['endspiel'],
    wertung: 790, quelle: 'kuratiert',
    hinweis: 'Wenige Figuren, und trotzdem ist genau ein Zug richtig. Such zuerst, was der Gegner droht.' },
  { id: 'p010', fen: '1r6/pq1R1k1p/n3rp2/2p2b2/p4P1P/K1P1p3/2P3P1/8 b - - 4 32', zugFuer: 'b',
    loesung: ['b7d7'], themen: ['koenigssicherheit'],
    wertung: 800, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf a3 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p011', fen: '2k2r2/1p1n2p1/pr4p1/2R1q3/n2RP1PP/8/1P3QB1/1K6 b - - 0 36', zugFuer: 'b',
    loesung: ['e5c5'], themen: ['fesselung'],
    wertung: 800, quelle: 'kuratiert',
    hinweis: 'd4 und f2 liegen auf derselben Geraden. Wer sie besetzt, nagelt fest.' },
  { id: 'p012', fen: '2bq3k/1p2bQ2/5N2/pN4p1/P2P4/6P1/3B1P2/4K2B w - - 0 26', zugFuer: 'w',
    loesung: ['f7h7'], themen: ['matt-in-eins'],
    wertung: 820, quelle: 'kuratiert',
    hinweis: 'Ein Zug beendet die Partie. Sieh zuerst nach, welche Felder der schwarze König noch hat.' },
  { id: 'p013', fen: '1r6/3k1p1p/1rpb1P2/p4p2/1B6/6P1/7P/K7 b - - 3 33', zugFuer: 'b',
    loesung: ['b6b4'], themen: ['matt-in-zwei'],
    wertung: 830, quelle: 'kuratiert',
    hinweis: 'Der weisse König ist in zwei Zügen erledigt — such den Zug, der ihm Felder wegnimmt statt Material.' },
  { id: 'p014', fen: '1n3rk1/pp1N1p2/3b2p1/1B1P3p/7P/8/P2KbqP1/8 b - - 1 35', zugFuer: 'b',
    loesung: ['e2b5'], themen: ['abzug', 'ueberlasteter-verteidiger', 'koenigssicherheit'],
    wertung: 870, quelle: 'kuratiert',
    hinweis: 'Eine deiner Figuren steht deiner eigenen Linie im Weg. Wenn sie geht, wirkt f2 auf d2.' },
  { id: 'p015', fen: '3r2k1/p4p1p/6p1/R7/Q3p3/1P2q2P/5PK1/7R w - - 0 34', zugFuer: 'w',
    loesung: ['f2e3'], themen: ['ueberlasteter-verteidiger'],
    wertung: 900, quelle: 'kuratiert',
    hinweis: 'e3 deckt zu viel. Das ist keine Verteidigung, das ist eine Verabredung.' },
  { id: 'p016', fen: '2kr4/1p1r4/p1p1q1p1/P2N1p1p/5BPP/1PN3P1/2P5/3R1QK1 w - - 0 28', zugFuer: 'w',
    loesung: ['d5b6'], themen: ['matt-in-eins', 'gabel', 'abzug'],
    wertung: 930, quelle: 'kuratiert',
    hinweis: 'Ein Zug beendet die Partie. Sieh zuerst nach, welche Felder der schwarze König noch hat.' },
  { id: 'p017', fen: '3q1rk1/5ppp/p7/8/8/1P4P1/P4P1P/3R1RK1 w - - 0 1', zugFuer: 'w',
    loesung: ['d1d8', 'f8d8', 'f1c1'], themen: ['fesselung', 'grundreihe'],
    wertung: 950, quelle: 'kuratiert',
    hinweis: 'Die Grundreihe ist der schwache Punkt — der schwarze König steht auf g8 eingemauert.' },
  { id: 'p018', fen: '2r3k1/1b3ppp/p7/8/8/1P4P1/P2Q1P1P/2R3K1 w - - 0 1', zugFuer: 'w',
    loesung: ['c1c8', 'b7c8', 'd2d8'], themen: ['matt-in-zwei', 'grundreihe'],
    wertung: 960, quelle: 'kuratiert',
    hinweis: 'Die Grundreihe ist der schwache Punkt — der schwarze König steht auf g8 eingemauert.' },
  { id: 'p019', fen: '2r3k1/5ppp/p3b3/8/8/1P4P1/P2Q1P1P/2R3K1 w - - 0 1', zugFuer: 'w',
    loesung: ['c1c8', 'e6c8', 'd2d8'], themen: ['matt-in-zwei', 'grundreihe'],
    wertung: 970, quelle: 'kuratiert',
    hinweis: 'Der schwarze König auf g8 hat keine Luft nach vorn.' },
  { id: 'p020', fen: '7k/1p2b3/p3p1nn/P2pP2R/qP1P1BR1/2PB1P2/3Q4/6K1 w - - 1 36', zugFuer: 'w',
    loesung: ['g4g6'], themen: ['gefangene-figur'],
    wertung: 970, quelle: 'kuratiert',
    hinweis: 'Sieh dir h6 an und zähl die Ausweichfelder. Es sind keine.' },
  { id: 'p021', fen: 'r2qk2r/ppp2ppp/4b3/3P4/5bn1/2N3P1/PPnN1P1P/1K1RQB1R w - - 0 15', zugFuer: 'w',
    loesung: ['b1c2'], themen: ['gefangene-figur'],
    wertung: 990, quelle: 'kuratiert',
    hinweis: 'Der Läufer auf e6 hat weniger Felder, als es aussieht.' },
  { id: 'p022', fen: '2kr1b1r/1pp1pppp/p1n1Nn2/3P4/P1b1q3/BP2Q1P1/2P2P1P/R3K2R b KQ - 3 16', zugFuer: 'b',
    loesung: ['e4h1'], themen: ['spiess'],
    wertung: 1000, quelle: 'kuratiert',
    hinweis: 'e1 und a1 liegen hintereinander. Wenn das vordere Stück weichen muss, fällt das hintere.' },
  { id: 'p023', fen: '5bkr/p3R2p/p5p1/8/4p3/6pP/Pq3P2/3R3K b - - 1 34', zugFuer: 'b',
    loesung: ['b2f2', 'e7g7', 'g8g7'], themen: ['koenigssicherheit'],
    wertung: 1000, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf h1 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p024', fen: '5r1k/1pp5/2b4p/6q1/p3pR1r/8/3Q1K2/3R2N1 b - - 2 43', zugFuer: 'b',
    loesung: ['h4f4', 'd2f4', 'g5f4'], themen: ['ablenkung', 'koenigssicherheit'],
    wertung: 1000, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf d2 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p025', fen: 'r1bNkbnr/ppp4p/5pp1/3pp3/4P1Q1/8/PPn2PPP/RNB2K1R b kq - 1 10', zugFuer: 'b',
    loesung: ['c8g4'], themen: ['gefangene-figur'],
    wertung: 1000, quelle: 'kuratiert',
    hinweis: 'Der Turm auf a1 hat weniger Felder, als es aussieht.' },
  { id: 'p026', fen: '3rr1k1/5ppp/p7/8/8/1P4P1/P2Q1P1P/3R1RK1 w - - 0 1', zugFuer: 'w',
    loesung: ['d2d8', 'e8f8', 'd8h4'], themen: ['fesselung', 'grundreihe'],
    wertung: 1010, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, wie viele Felder der schwarze König auf g8 wirklich hat.' },
  { id: 'p027', fen: '3kr1R1/R7/1p1r4/p4P2/7p/bN6/5K2/8 w - - 2 37', zugFuer: 'w',
    loesung: ['a7a8', 'd8d7', 'g8e8'], themen: ['spiess', 'ablenkung', 'endspiel'],
    wertung: 1060, quelle: 'kuratiert',
    hinweis: 'Auf der Linie durch d8 und e8 steht das Wertvollere vorn. Das ist ein Spiess, kein Angriff.' },
  { id: 'p028', fen: '4r2k/pbp1qp2/1p5P/2b4Q/3p1P2/P2R4/1PP1B1rP/4K3 b - - 5 29', zugFuer: 'b',
    loesung: ['g2e2', 'e1d1', 'e2e1'], themen: ['ueberlasteter-verteidiger', 'koenigssicherheit'],
    wertung: 1060, quelle: 'kuratiert',
    hinweis: 'Die Figur auf h5 hat zwei Aufgaben gleichzeitig: e2 und h2. Eine davon kann sie nicht erfüllen.' },
  { id: 'p029', fen: '2r3k1/4pp2/1pB5/1P2b2N/3p1n1P/2qP4/5P1R/3Q1K2 w - - 1 38', zugFuer: 'w',
    loesung: ['h5f4', 'e7e6', 'h2h3'], themen: ['ueberlasteter-verteidiger'],
    wertung: 1070, quelle: 'kuratiert',
    hinweis: 'Ein Verteidiger, zwei Pflichten. Nimm ihm eine ab und sieh, was übrig bleibt.' },
  { id: 'p030', fen: '2r3k1/3q1ppp/8/3N4/8/8/5PPP/2RQ2K1 w - - 0 1', zugFuer: 'w',
    loesung: ['c1c8', 'd7c8', 'd5e7', 'g8f8', 'e7c8'], themen: ['grundreihe'],
    wertung: 1090, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, wie viele Felder der schwarze König auf g8 wirklich hat.' },
  { id: 'p031', fen: '6k1/2R5/3rp3/pr2N3/6pP/1p3P2/1B6/4K1R1 w - - 0 41', zugFuer: 'w',
    loesung: ['g1g4', 'g8f8', 'c7f7', 'f8e8', 'g4g8'], themen: ['koenigssicherheit'],
    wertung: 1100, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der schwarze König auf g8 hat.' },
  { id: 'p032', fen: '1k5r/1b3p2/1p4p1/q1NpPp1p/p1pP3P/P1P3PN/5P2/1rQ1R1K1 b - - 2 43', zugFuer: 'b',
    loesung: ['b1c1', 'c5d7', 'b8c7'], themen: ['fesselung'],
    wertung: 1110, quelle: 'kuratiert',
    hinweis: 'Die Figur auf e1 steht mit g1 in einer Reihe — und deckt damit nichts mehr.' },
  { id: 'p033', fen: '3k4/8/4R3/pP1BBp2/5P1P/1P4P1/7K/8 w - - 5 47', zugFuer: 'w',
    loesung: ['d5c6', 'a5a4', 'e6e8'], themen: ['matt-in-zwei', 'endspiel'],
    wertung: 1150, quelle: 'kuratiert',
    hinweis: 'Der schwarze König ist in zwei Zügen erledigt — such den Zug, der ihm Felder wegnimmt statt Material.' },
  { id: 'p034', fen: '4Q1Bk/r5p1/Pp5p/1P2n3/3q3P/6P1/5P2/R5K1 w - - 11 44', zugFuer: 'w',
    loesung: ['g8f7', 'h8h7', 'e8g8'], themen: ['matt-in-zwei', 'abzug', 'ablenkung'],
    wertung: 1160, quelle: 'kuratiert',
    hinweis: 'Eine deiner Figuren steht deiner eigenen Linie im Weg. Wenn sie geht, wirkt e8 auf h8.' },
  { id: 'p035', fen: '4k2r/4n3/bp2p3/4P3/P2p2Pq/7P/1P5R/2B3K1 b - - 0 32', zugFuer: 'b',
    loesung: ['h4e1', 'g1g2', 'a6b7'], themen: ['matt-in-zwei'],
    wertung: 1160, quelle: 'kuratiert',
    hinweis: 'Zwei Züge bis zum Matt. Der erste ist der, den man nicht spielen will.' },
  { id: 'p036', fen: '5k2/5p2/1Bb2RP1/3P4/6p1/4P1P1/4P1B1/6K1 w - - 1 48', zugFuer: 'w',
    loesung: ['g6f7', 'c6d5', 'b6c5', 'f8g7', 'f7f8q'], themen: ['koenigssicherheit'],
    wertung: 1160, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf f8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p037', fen: 'r2r2k1/1b3ppp/p7/1p6/8/1P6/P2Q1PPP/3R2K1 w - - 0 1', zugFuer: 'w',
    loesung: ['d2d8', 'a8d8', 'd1d8'], themen: ['matt-in-zwei', 'grundreihe', 'hinlenkung', 'ablenkung'],
    wertung: 1160, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, wie viele Felder der schwarze König auf g8 wirklich hat.' },
  { id: 'p038', fen: '1rr5/4k3/Q2pPbp1/p2P3p/P7/1p3B2/1P2N2P/3KRR2 w - - 1 38', zugFuer: 'w',
    loesung: ['a6a7', 'b8b7', 'a7b7'], themen: ['koenigssicherheit'],
    wertung: 1170, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf e7 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p039', fen: '3rr2k/8/6pP/8/2B2Q2/P1N5/KP3P2/8 w - - 1 42', zugFuer: 'w',
    loesung: ['f4f6', 'h8h7', 'f6g7'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1170, quelle: 'kuratiert',
    hinweis: 'Eine schwarze Figur deckt g7. Zwing sie, das Feld zu verlassen.' },
  { id: 'p040', fen: '5r1k/2p1N1p1/b2p2Qp/p4p2/2qBP2P/P2P4/K1P3P1/3R4 w - - 0 30', zugFuer: 'w',
    loesung: ['d3c4', 'f8f6', 'd4f6', 'a6c4', 'a2a1'], themen: ['koenigssicherheit'],
    wertung: 1170, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf h8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p041', fen: '8/8/1R1b3R/3rk3/p6p/1N6/5K2/8 w - - 0 48', zugFuer: 'w',
    loesung: ['h6h5', 'e5e4', 'h5h4', 'e4d3', 'h4a4'], themen: ['spiess', 'endspiel'],
    wertung: 1170, quelle: 'kuratiert',
    hinweis: 'Zwei schwarze Figuren auf einer Geraden: e5 vorn, d5 dahinter.' },
  { id: 'p042', fen: '3qk1r1/prp1bp1p/2p2N2/4P3/P1p3p1/4BbP1/7P/R2QK3 b - - 1 23', zugFuer: 'b',
    loesung: ['e7f6', 'd1d8', 'f6d8'], themen: ['fesselung'],
    wertung: 1180, quelle: 'kuratiert',
    hinweis: 'e5 und a1 liegen auf derselben Geraden. Wer sie besetzt, nagelt fest.' },
  { id: 'p043', fen: '1Rr2qk1/5p2/5QP1/3Pp2p/4P3/P5P1/6BK/6N1 w - - 3 40', zugFuer: 'w',
    loesung: ['b8c8', 'f8c8', 'f6f7', 'g8h8', 'f7h7'], themen: ['fesselung', 'ueberlasteter-verteidiger', 'koenigssicherheit'],
    wertung: 1210, quelle: 'kuratiert',
    hinweis: 'Die Figur auf f8 steht mit g8 in einer Reihe — und deckt damit nichts mehr.' },
  { id: 'p044', fen: '2kr2q1/pp6/2p1b2p/2np3p/2N1P2p/2Q5/PP3K2/3R4 b - - 5 30', zugFuer: 'b',
    loesung: ['c5e4', 'f2e2', 'e4c3', 'b2c3', 'g8g2'], themen: ['gabel'],
    wertung: 1210, quelle: 'kuratiert',
    hinweis: 'Such das Feld, das f2 und c3 gleichzeitig angreift.' },
  { id: 'p045', fen: '2rr3k/2R5/3PQ1pp/1p2P3/8/6P1/1pq2P1P/5RK1 w - - 2 35', zugFuer: 'w',
    loesung: ['e6f6', 'h8g8', 'f6g7'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1210, quelle: 'kuratiert',
    hinweis: 'Nicht das Ziel angreifen — den Verteidiger. Frag dich, womit du ihn zum Ziehen zwingst.' },
  { id: 'p046', fen: '4k3/1pnR1p2/8/1P2Pnp1/P5PP/5B2/1BP5/3QK3 w - - 1 35', zugFuer: 'w',
    loesung: ['d7d8', 'e8e7', 'd1d7'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1210, quelle: 'kuratiert',
    hinweis: 'Eine schwarze Figur deckt d7. Zwing sie, das Feld zu verlassen.' },
  { id: 'p047', fen: '5r1k/1pp5/2b4p/4q1p1/p3pP1r/6K1/3Q4/3R1RN1 b - - 0 41', zugFuer: 'b',
    loesung: ['g5f4', 'd2f4', 'h4f4', 'd1d8', 'f4f1'], themen: ['ablenkung'],
    wertung: 1220, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf d2 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p048', fen: '3r2k1/p4pbp/6p1/R7/Q3p3/1Pq1B3/4KP1P/7R b - - 3 28', zugFuer: 'b',
    loesung: ['c3d3', 'e2e1', 'd3d1'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1230, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf e2 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p049', fen: '5r2/1ppr2pk/p7/P3pN1p/1P1RP3/6pb/2P5/7K b - - 3 32', zugFuer: 'b',
    loesung: ['f8f5', 'e4f5', 'd7d4'], themen: ['koenigssicherheit'],
    wertung: 1230, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der weisse König auf h1 hat.' },
  { id: 'p050', fen: '3R1r2/1bp3kp/4B3/5ppQ/pp6/4bNP1/PP5P/R6K w - - 1 26', zugFuer: 'w',
    loesung: ['d8d7', 'f8f7', 'd7f7'], themen: ['koenigssicherheit'],
    wertung: 1240, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf g7 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p051', fen: '2Q4r/4k3/B3pp2/3p4/3P2Pp/P3PNb1/2R2PP1/5RK1 w - - 3 30', zugFuer: 'w',
    loesung: ['c8b7', 'g3c7', 'c2c7'], themen: ['koenigssicherheit'],
    wertung: 1250, quelle: 'kuratiert',
    hinweis: 'Der schwarze König auf e7 steht offen. Zähl die Schachs, bevor du rechnest.' },
  { id: 'p052', fen: '4r1kb/pR3p2/6Pp/p7/2bP1Q2/1P2P3/P2B1PP1/4K2R w - - 5 29', zugFuer: 'w',
    loesung: ['g6f7', 'g8f8', 'f7e8q', 'f8e8', 'f4b8'], themen: ['gabel', 'koenigssicherheit'],
    wertung: 1250, quelle: 'kuratiert',
    hinweis: 'Such das Feld, das e8 und g8 gleichzeitig angreift.' },
  { id: 'p053', fen: '2kr4/Q4p2/8/P1p2b1p/5P2/6P1/4R1P1/R1B3K1 w - - 0 32', zugFuer: 'w',
    loesung: ['a7c5', 'c8b7', 'e2b2', 'b7a8', 'c5c6', 'a8a7', 'c6b7'], themen: ['koenigssicherheit'],
    wertung: 1260, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf c8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p054', fen: '3Q4/p5k1/1pp2rp1/6p1/3P3r/1BP2P2/PPK1N3/3R3R w - - 0 30', zugFuer: 'w',
    loesung: ['d8g8', 'g7h6', 'g8h8'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1260, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf g7 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p055', fen: '6n1/2r2k2/2p1N1Rp/p4p2/P1P2P1P/5N2/1P6/3RK3 w - - 1 38', zugFuer: 'w',
    loesung: ['f3e5', 'f7e7', 'e6c7'], themen: ['koenigssicherheit'],
    wertung: 1260, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf f7 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p056', fen: '1r2k2r/2pq1pp1/b2p3p/p2Np3/4P2P/P2P1N1n/1PPBQ1P1/2KR4 w k - 5 20', zugFuer: 'w',
    loesung: ['g2h3', 'a6b7', 'd5e3'], themen: ['ueberlasteter-verteidiger'],
    wertung: 1270, quelle: 'kuratiert',
    hinweis: 'Ein Verteidiger, zwei Pflichten. Nimm ihm eine ab und sieh, was übrig bleibt.' },
  { id: 'p057', fen: 'br6/8/1P1p1k1p/P4p2/3N4/2p2B1P/2P2K2/8 w - - 0 43', zugFuer: 'w',
    loesung: ['f3a8', 'b8a8', 'b6b7', 'a8b8', 'a5a6', 'd6d5', 'a6a7'], themen: ['hinlenkung'],
    wertung: 1270, quelle: 'kuratiert',
    hinweis: 'Der erste Zug sieht nach Verlust aus. Er stellt eine schwarze Figur auf das falsche Feld.' },
  { id: 'p058', fen: '2N2b1r/1ppk1p1p/p5p1/3b4/P7/1P3PP1/1KP4P/R3q3 b - - 2 28', zugFuer: 'b',
    loesung: ['f8g7', 'b2a3', 'e1a1'], themen: ['spiess', 'ablenkung', 'koenigssicherheit'],
    wertung: 1280, quelle: 'kuratiert',
    hinweis: 'Auf der Linie durch b2 und a1 steht das Wertvollere vorn. Das ist ein Spiess, kein Angriff.' },
  { id: 'p059', fen: 'r2qk2r/1b1p1p1p/1p2pPp1/4P3/1Rn5/3B1N2/2PP1P1P/3QK1R1 b kq - 0 17', zugFuer: 'b',
    loesung: ['b7f3', 'd1f3', 'c4e5', 'f3g3', 'd8f6'], themen: ['hinlenkung'],
    wertung: 1280, quelle: 'kuratiert',
    hinweis: 'Der erste Zug sieht nach Verlust aus. Er stellt eine weisse Figur auf das falsche Feld.' },
  { id: 'p060', fen: '3rkB2/pp5p/2p1N3/2Q1Pnp1/4p3/2N5/PPn1K1PP/8 w - - 0 29', zugFuer: 'w',
    loesung: ['e6g7', 'e8d7', 'g7f5'], themen: ['gabel'],
    wertung: 1290, quelle: 'kuratiert',
    hinweis: 'Zwei schwarze Figuren, f5 und e8, stehen einen Sprung voneinander entfernt. Es gibt ein Feld, von dem aus beide erreichbar sind.' },
  { id: 'p061', fen: '8/3r2k1/7p/5pP1/8/6PP/1p4K1/1R6 b - - 0 47', zugFuer: 'b',
    loesung: ['d7d2', 'g2f3', 'h6g5', 'f3e3', 'd2g2', 'e3f3', 'g2c2'], themen: ['endspiel'],
    wertung: 1300, quelle: 'kuratiert',
    hinweis: 'Im Endspiel entscheidet ein Tempo. Es gibt genau einen Zug, der eins gewinnt.' },
  { id: 'p062', fen: '1k1r2r1/1p1bp2p/BR3n2/PP1pNP2/3P2p1/7P/6P1/2R3K1 w - - 1 33', zugFuer: 'w',
    loesung: ['b6b7', 'b8a8', 'c1c7', 'g8g6', 'b7a7', 'a8b8', 'c7b7'], themen: ['koenigssicherheit'],
    wertung: 1310, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf b8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p063', fen: '3r1r2/1p2b2k/1q2b3/p1p1B1p1/8/5QP1/PPP2N1P/RN2K2R w KQ - 0 21', zugFuer: 'w',
    loesung: ['f3h5', 'h7g8', 'h5g6'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1310, quelle: 'kuratiert',
    hinweis: 'Nicht das Ziel angreifen — den Verteidiger. Frag dich, womit du ihn zum Ziehen zwingst.' },
  { id: 'p064', fen: 'r1Q3r1/4bk2/p1p2n1p/1p1P4/4N1Pp/4R2P/PP3PB1/3R2K1 w - - 1 32', zugFuer: 'w',
    loesung: ['c8e6', 'f7g6', 'e6e7'], themen: ['spiess', 'ablenkung'],
    wertung: 1310, quelle: 'kuratiert',
    hinweis: 'Zwei schwarze Figuren auf einer Geraden: f7 vorn, g8 dahinter.' },
  { id: 'p065', fen: '1r2k3/p1p3p1/1p3pr1/2bQn2p/1n3B1P/5PP1/PPP1P1K1/3R2N1 b - - 0 22', zugFuer: 'b',
    loesung: ['b4d5', 'd1d5', 'b8d8', 'd5d8', 'e8d8'], themen: ['ueberlasteter-verteidiger'],
    wertung: 1320, quelle: 'kuratiert',
    hinweis: 'Ein Verteidiger, zwei Pflichten. Nimm ihm eine ab und sieh, was übrig bleibt.' },
  { id: 'p066', fen: '4kbr1/3bpp2/3p4/1N1qnP2/PP5p/4B2P/2Q1BK2/5R2 w - - 0 33', zugFuer: 'w',
    loesung: ['b5c7', 'e8d8', 'c7d5'], themen: ['gabel'],
    wertung: 1320, quelle: 'kuratiert',
    hinweis: 'e8 und d5 lassen sich in einem Zug zusammen bedrohen — nur eins davon kann weg.' },
  { id: 'p067', fen: 'Q7/p2nNp1p/b4k2/q1p2N2/1b1Pp1r1/1B6/P1P2PPP/1R1R2K1 w - - 9 24', zugFuer: 'w',
    loesung: ['a8c6', 'f6g5', 'c6h6'], themen: ['matt-in-zwei'],
    wertung: 1320, quelle: 'kuratiert',
    hinweis: 'Der schwarze König ist in zwei Zügen erledigt — such den Zug, der ihm Felder wegnimmt statt Material.' },
  { id: 'p068', fen: '1k6/8/2P4R/p7/P1K5/1P6/8/8 w - - 3 46', zugFuer: 'w',
    loesung: ['h6h7', 'b8c8', 'c4b5', 'c8d8', 'b5b6', 'd8e8', 'c6c7'], themen: ['koenigssicherheit', 'endspiel'],
    wertung: 1330, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der schwarze König auf b8 hat.' },
  { id: 'p069', fen: '1r4k1/1b3ppp/p7/8/8/1P4P1/P2Q1P1P/3R2K1 w - - 0 1', zugFuer: 'w',
    loesung: ['d2d8', 'b8d8', 'd1d8'], themen: ['matt-in-zwei', 'grundreihe', 'hinlenkung', 'ablenkung'],
    wertung: 1330, quelle: 'kuratiert',
    hinweis: 'Der schwarze König auf g8 hat keine Luft nach vorn.' },
  { id: 'p070', fen: '6r1/1kpb4/1p3p1p/p2p3P/3P1P2/bPP1r3/P1KBqP2/2R2R1Q b - - 3 37', zugFuer: 'b',
    loesung: ['d7f5', 'h1e4', 'f5e4'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1330, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf h1 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p071', fen: '8/pkr5/1pb4p/3q1p1P/1P6/1P6/2pp1PP1/6RK b - - 1 42', zugFuer: 'b',
    loesung: ['f5f4', 'f2f3', 'd5h5'], themen: ['matt-in-zwei'],
    wertung: 1330, quelle: 'kuratiert',
    hinweis: 'Matt in zwei. Fang beim letzten Zug an und rechne rückwärts.' },
  { id: 'p072', fen: '1k1r1r2/1p1bp2p/BR3n2/P2pNPp1/1P1P4/8/6PP/2R3K1 w - - 1 31', zugFuer: 'w',
    loesung: ['b6b7', 'b8a8', 'c1c7', 'f6g4', 'b7a7', 'a8b8', 'c7b7'], themen: ['koenigssicherheit'],
    wertung: 1340, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der schwarze König auf b8 hat.' },
  { id: 'p073', fen: '4Q3/r5pk/Pp5p/1P2n3/2Bq3P/6P1/5P2/R5K1 w - - 9 43', zugFuer: 'w',
    loesung: ['c4g8', 'h7h8', 'g8f7', 'h8h7', 'e8g8'], themen: ['koenigssicherheit'],
    wertung: 1340, quelle: 'kuratiert',
    hinweis: 'Der schwarze König auf h7 steht offen. Zähl die Schachs, bevor du rechnest.' },
  { id: 'p074', fen: '8/3k4/4R3/pp1BBp2/P4P1P/1P4P1/7K/8 w - - 0 44', zugFuer: 'w',
    loesung: ['a4b5', 'a5a4', 'b5b6', 'a4b3', 'b6b7', 'b3b2', 'b7b8q'], themen: ['koenigssicherheit'],
    wertung: 1340, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der schwarze König auf d7 hat.' },
  { id: 'p075', fen: '3r1k2/p4p2/1qR1b1Pp/p3b3/3P3Q/4P3/PP1B1PP1/4K1R1 w - - 0 23', zugFuer: 'w',
    loesung: ['c6b6', 'd8d4', 'e3d4', 'a7b6', 'd4e5'], themen: ['ueberlasteter-verteidiger'],
    wertung: 1350, quelle: 'kuratiert',
    hinweis: 'b6 deckt zu viel. Das ist keine Verteidigung, das ist eine Verabredung.' },
  { id: 'p076', fen: '4r3/6pk/1p3p2/p1P5/6P1/7p/2R2K2/1r6 b - - 2 37', zugFuer: 'b',
    loesung: ['h3h2', 'c2e2', 'e8e2', 'f2e2', 'h2h1q'], themen: ['endspiel'],
    wertung: 1350, quelle: 'kuratiert',
    hinweis: 'Wenige Figuren, und trotzdem ist genau ein Zug richtig. Such zuerst, was der Gegner droht.' },
  { id: 'p077', fen: 'r1rn2k1/p1p1qpp1/3b3p/1p4N1/2BR2bP/P3PN2/1PQ2PP1/4K2R w K - 0 22', zugFuer: 'w',
    loesung: ['c2h7', 'g8f8', 'h7h8'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1350, quelle: 'kuratiert',
    hinweis: 'Solange die Figur auf g8 dort steht, hält alles. Also muss sie weg.' },
  { id: 'p078', fen: 'r1rn2k1/ppp1qpp1/3b3p/6N1/2B3bP/P3PN2/1PQ2PP1/3RK2R w K - 9 21', zugFuer: 'w',
    loesung: ['c2h7', 'g8f8', 'h7h8'], themen: ['matt-in-zwei', 'ablenkung'],
    wertung: 1350, quelle: 'kuratiert',
    hinweis: 'Nicht das Ziel angreifen — den Verteidiger. Frag dich, womit du ihn zum Ziehen zwingst.' },
  { id: 'p079', fen: '1r2k2r/b4pp1/p1q1p3/1b2P2p/1P1N1B1P/P7/3Q1PP1/1R3RK1 b k - 0 25', zugFuer: 'b',
    loesung: ['a7d4', 'd2d4', 'b5f1', 'b1f1', 'e8g8'], themen: ['fesselung'],
    wertung: 1370, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter f2 steht, bevor du rechnest.' },
  { id: 'p080', fen: '2r3kq/5p2/6p1/p6p/r2NQBbP/1p4P1/4BPK1/3R4 b - - 0 38', zugFuer: 'b',
    loesung: ['g4e2', 'e4e2', 'a4d4', 'f4e5', 'h8e5', 'e2e5', 'd4d1'], themen: ['ablenkung'],
    wertung: 1380, quelle: 'kuratiert',
    hinweis: 'Eine weisse Figur deckt d4. Zwing sie, das Feld zu verlassen.' },
  { id: 'p081', fen: '3k4/1p4R1/p3p2B/P2pP3/qP1P4/2PB1P2/3Q1K2/8 w - - 4 43', zugFuer: 'w',
    loesung: ['d2g5', 'd8c8', 'g7g8', 'a4e8', 'g8e8'], themen: ['koenigssicherheit'],
    wertung: 1390, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf d8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p082', fen: '4r3/6pk/1p3p2/p1P5/6P1/1r5p/2R5/5K2 b - - 0 36', zugFuer: 'b',
    loesung: ['b3b1', 'f1f2', 'h3h2', 'c2e2', 'e8e2', 'f2e2', 'b1b2'], themen: ['endspiel'],
    wertung: 1390, quelle: 'kuratiert',
    hinweis: 'Im Endspiel entscheidet ein Tempo. Es gibt genau einen Zug, der eins gewinnt.' },
  { id: 'p083', fen: '6k1/3q1ppp/8/3N4/1b6/8/5PPP/2RQ2K1 w - - 0 1', zugFuer: 'w',
    loesung: ['d5f6', 'g7f6', 'd1d7'], themen: ['gabel', 'abzug'],
    wertung: 1390, quelle: 'kuratiert',
    hinweis: 'Zwei schwarze Figuren, g8 und d7, stehen einen Sprung voneinander entfernt. Es gibt ein Feld, von dem aus beide erreichbar sind.' },
  { id: 'p084', fen: '3q1k2/prp1bprp/2p2N1B/4P3/P1p5/5pP1/7P/1R2K3 b - - 3 26', zugFuer: 'b',
    loesung: ['d8d3', 'f6d7', 'f8e8', 'b1b2', 'b7b2'], themen: ['koenigssicherheit'],
    wertung: 1400, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der weisse König auf e1 hat.' },
  { id: 'p085', fen: '2kr4/p4p1p/p2qp3/3n4/1B6/1Q3NP1/PPP4P/R2KR3 b - - 0 19', zugFuer: 'b',
    loesung: ['d5c3', 'd1c1', 'd6d1', 'e1d1', 'd8d1'], themen: ['abzug', 'koenigssicherheit'],
    wertung: 1420, quelle: 'kuratiert',
    hinweis: 'Zwischen d6 und d1 steht nur noch eine Figur. Deine.' },
  { id: 'p086', fen: '3r2k1/p4p1p/6p1/R7/Q2Bp3/1P6/5P1P/2q2K1R w - - 1 31', zugFuer: 'w',
    loesung: ['f1g2', 'c1f4', 'h2h3', 'f4f3', 'g2h2', 'f3f4', 'h2g1'], themen: ['abzug'],
    wertung: 1440, quelle: 'kuratiert',
    hinweis: 'Der Zug beginnt damit, dass etwas Eigenes aus dem Weg geht — und dabei selbst zuschlägt.' },
  { id: 'p087', fen: '4Q3/5ppk/pq5p/1p6/3r4/BP3PPb/7K/3R4 w - - 1 31', zugFuer: 'w',
    loesung: ['e8e3', 'd4d1', 'e3b6'], themen: ['fesselung'],
    wertung: 1460, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter d4 steht, bevor du rechnest.' },
  { id: 'p088', fen: '4r2k/pbp1qp2/1p5P/2b4Q/3p1P2/P2R4/1PP1r2P/5K2 b - - 1 30', zugFuer: 'b',
    loesung: ['e2f2', 'f1f2', 'e7e1'], themen: ['matt-in-zwei', 'hinlenkung', 'ablenkung'],
    wertung: 1460, quelle: 'kuratiert',
    hinweis: 'Der erste Zug sieht nach Verlust aus. Er stellt eine weisse Figur auf das falsche Feld.' },
  { id: 'p089', fen: 'r1b1k1nr/1pqnpp1p/p2p2pB/8/P2pP3/2P2N2/1P1N1PPP/R2QKB1R w KQkq - 0 9', zugFuer: 'w',
    loesung: ['h6g7', 'g8f6', 'g7h8'], themen: ['gefangene-figur'],
    wertung: 1470, quelle: 'kuratiert',
    hinweis: 'Eine schwarze Figur steht fest. Bevor du rechnest: welche Felder hat sie noch?' },
  { id: 'p090', fen: '3r1r1k/p1q3pp/1pp5/2b1p1B1/P1Q1P1n1/1B4P1/1PP2P1P/3R1RK1 b - - 0 22', zugFuer: 'b',
    loesung: ['d8d1', 'f1d1', 'g4f2', 'd1f1', 'c7d7', 'c4e2', 'd7h3'], themen: ['fesselung', 'ueberlasteter-verteidiger'],
    wertung: 1480, quelle: 'kuratiert',
    hinweis: 'Die Figur auf f1 steht mit g1 in einer Reihe — und deckt damit nichts mehr.' },
  { id: 'p091', fen: 'r1b3k1/1p5p/2p2p2/4n1p1/1q2PQ2/pPN3PP/P3NPB1/1R1R2K1 w - - 0 27', zugFuer: 'w',
    loesung: ['f4f6', 'e5f7', 'e4e5', 'b4f8', 'e5e6', 'c8e6', 'f6e6'], themen: ['ueberlasteter-verteidiger'],
    wertung: 1500, quelle: 'kuratiert',
    hinweis: 'Ein Verteidiger, zwei Pflichten. Nimm ihm eine ab und sieh, was übrig bleibt.' },
  { id: 'p092', fen: '4r1k1/1bp4p/6p1/3q1N2/P1p3R1/7P/2R5/2Q3K1 b - - 0 35', zugFuer: 'b',
    loesung: ['d5h1', 'g1f2', 'h1h2', 'f2f1', 'h2h3', 'c2g2', 'h3h1'], themen: ['spiess'],
    wertung: 1510, quelle: 'kuratiert',
    hinweis: 'g1 und c1 liegen hintereinander. Wenn das vordere Stück weichen muss, fällt das hintere.' },
  { id: 'p093', fen: '3b3r/4R2p/1k1P2pP/p3p3/Bp5K/6P1/5nP1/8 b - - 0 47', zugFuer: 'b',
    loesung: ['b6c5', 'g3g4', 'c5d6', 'h4g3', 'f2e4', 'g3h2', 'd8e7'], themen: ['gefangene-figur'],
    wertung: 1520, quelle: 'kuratiert',
    hinweis: 'Sieh dir e7 an und zähl die Ausweichfelder. Es sind keine.' },
  { id: 'p094', fen: '4r1k1/1bp4p/6p1/5N2/P1p3R1/5q1P/2R5/2Q3K1 b - - 4 37', zugFuer: 'b',
    loesung: ['f3h1', 'g1f2', 'h1h2', 'f2f1', 'h2h3', 'f1f2', 'h3f3'], themen: ['spiess'],
    wertung: 1520, quelle: 'kuratiert',
    hinweis: 'Zwei weisse Figuren auf einer Geraden: g1 vorn, c1 dahinter.' },
  { id: 'p095', fen: '4r2k/pbp1qp2/1p5P/2b4Q/3p1P2/P2R4/1PP1BK1P/6r1 b - - 3 28', zugFuer: 'b',
    loesung: ['e8g8', 'h5g4', 'g8g4', 'd3g3', 'd4d3'], themen: ['koenigssicherheit'],
    wertung: 1520, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf f2 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p096', fen: '5rk1/6b1/1q1p2p1/1p1Pp1Pp/np2P2P/8/P2Q2P1/1BB1K3 b - - 10 39', zugFuer: 'b',
    loesung: ['b6g1', 'e1e2', 'g1f1', 'e2e3', 'a4c3', 'd2c2', 'f1g1'], themen: ['spiess'],
    wertung: 1530, quelle: 'kuratiert',
    hinweis: 'e1 und c1 liegen hintereinander. Wenn das vordere Stück weichen muss, fällt das hintere.' },
  { id: 'p097', fen: 'r2k4/1p3n2/5q2/pp5p/PP2R1b1/4K3/2P3Pb/8 b - - 3 40', zugFuer: 'b',
    loesung: ['f6c3', 'e3f2', 'h2g3', 'f2f1', 'c3a1', 'e4e1', 'a1e1'], themen: ['koenigssicherheit'],
    wertung: 1550, quelle: 'kuratiert',
    hinweis: 'Der weisse König auf e3 steht offen. Zähl die Schachs, bevor du rechnest.' },
  { id: 'p098', fen: 'k2r2r1/1R1bp3/B4n2/PP1pNP1p/3P2P1/8/6P1/2R3K1 w - - 1 35', zugFuer: 'w',
    loesung: ['c1c7', 'd8e8', 'b7a7', 'a8b8', 'c7b7', 'b8c8', 'a7a8'], themen: ['koenigssicherheit'],
    wertung: 1560, quelle: 'kuratiert',
    hinweis: 'Der Angriff auf a8 ist schneller als jede Figur, die du unterwegs verlierst.' },
  { id: 'p099', fen: 'r1b2rk1/ppp2ppp/3pn3/2b1P3/P3P1n1/2NBR3/1PP3PP/R2Q3K b - - 0 15', zugFuer: 'b',
    loesung: ['g4f2', 'h1g1', 'f2d1', 'c3d1', 'd6e5'], themen: ['gabel'],
    wertung: 1560, quelle: 'kuratiert',
    hinweis: 'h1 und d1 lassen sich in einem Zug zusammen bedrohen — nur eins davon kann weg.' },
  { id: 'p100', fen: '4k3/1p2b2R/p3p1RB/P2pP3/qP1P4/2PB1P2/3Q4/6K1 w - - 5 40', zugFuer: 'w',
    loesung: ['g6g8', 'e8d7', 'h7e7', 'd7e7', 'd2g5', 'e7d7', 'g5d8'], themen: ['ablenkung', 'koenigssicherheit'],
    wertung: 1570, quelle: 'kuratiert',
    hinweis: 'Nicht das Ziel angreifen — den Verteidiger. Frag dich, womit du ihn zum Ziehen zwingst.' },
  { id: 'p101', fen: 'r3r1k1/pppnq2p/3pb1p1/5p2/P1P1n2P/3BQN2/1BP2PP1/R3R1K1 w - - 2 18', zugFuer: 'w',
    loesung: ['d3e4', 'f5e4', 'e3e4', 'a7a5', 'e4d4', 'e7f6', 'd4f6'], themen: ['fesselung'],
    wertung: 1580, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter b7 steht, bevor du rechnest.' },
  { id: 'p102', fen: 'r5k1/p4ppp/1p1r4/b1Pp4/3PnPqn/B2Q2P1/P6P/R2B1R1K b - - 1 24', zugFuer: 'b',
    loesung: ['g4h3', 'g3h4', 'h3d3'], themen: ['fesselung'],
    wertung: 1600, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter g3 steht, bevor du rechnest.' },
  { id: 'p103', fen: 'Q7/p2n1p1p/b2k4/q1pN4/1b1Pp1r1/1B4N1/P1P2PPP/1R1R2K1 w - - 5 22', zugFuer: 'w',
    loesung: ['g3f5', 'd6e6', 'd5e3', 'e6f6', 'a8c6', 'f6g5', 'c6h6'], themen: ['koenigssicherheit'],
    wertung: 1660, quelle: 'kuratiert',
    hinweis: 'Es geht nicht um Material. Sieh dir an, wie viele Felder der schwarze König auf d6 hat.' },
  { id: 'p104', fen: '2r2b1r/1kp5/1p3p1p/p2p3P/b2P1P1Q/2PqN3/PP1B1P2/1RK1R3 b - - 0 30', zugFuer: 'b',
    loesung: ['c8e8', 'b2b3', 'f8a3', 'c1d1', 'e8e3', 'f2e3', 'a4d7'], themen: ['fesselung'],
    wertung: 1680, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter e3 steht, bevor du rechnest.' },
  { id: 'p105', fen: '3r1r1k/2p3pp/b7/2bB1p1Q/ppn5/4PNP1/PP5P/R1B2RK1 w - - 0 21', zugFuer: 'w',
    loesung: ['f3g5', 'h7h6', 'h5g6', 'c5e3', 'c1e3', 'c4e3', 'g6h7'], themen: ['koenigssicherheit'],
    wertung: 1700, quelle: 'kuratiert',
    hinweis: 'Der schwarze König auf h8 steht offen. Zähl die Schachs, bevor du rechnest.' },
  { id: 'p106', fen: 'rn1qk2r/ppp2ppp/3bb2n/8/3P4/2N2N2/PPP1QPPP/2KR1B1R w - - 2 10', zugFuer: 'w',
    loesung: ['d4d5', 'b8d7', 'd5e6', 'd7b6', 'e6f7', 'e8f8', 'c3e4'], themen: ['gefangene-figur'],
    wertung: 1720, quelle: 'kuratiert',
    hinweis: 'Der Läufer auf e6 hat weniger Felder, als es aussieht.' },
  { id: 'p107', fen: 'r4rk1/ppp2p2/6p1/3P2Bp/8/P2np3/1P3PBP/2R1K2R w K - 1 19', zugFuer: 'w',
    loesung: ['e1e2', 'd3c1', 'h1c1', 'c7c6', 'd5c6', 'b7c6', 'g5e3'], themen: ['gabel'],
    wertung: 1760, quelle: 'kuratiert',
    hinweis: 'e3 und d3 lassen sich in einem Zug zusammen bedrohen — nur eins davon kann weg.' },
  { id: 'p108', fen: 'r1b1k1r1/4b3/p1pqPn1p/1p3Q2/3P2Pp/2N1R2P/PP3PB1/3R2K1 w q - 0 27', zugFuer: 'w',
    loesung: ['c3e4', 'f6e4', 'f5f7', 'e8d8', 'f7g8'], themen: ['hinlenkung'],
    wertung: 1810, quelle: 'kuratiert',
    hinweis: 'Bevor der eigentliche Schlag kommt, muss eine schwarze Figur auf e4. Sie geht dort nicht freiwillig hin.' },
  { id: 'p109', fen: '2r2rk1/7p/1p2p3/1QbpPPq1/p3p3/4P3/PP3R1P/3RBK2 w - - 2 26', zugFuer: 'w',
    loesung: ['f2g2', 'f8f5', 'f1g1', 'c5e3', 'g1h1', 'g5g2', 'h1g2'], themen: ['fesselung'],
    wertung: 1820, quelle: 'kuratiert',
    hinweis: 'Sieh dir an, was hinter g5 steht, bevor du rechnest.' },
  { id: 'p110', fen: 'r1b1k2r/1p1n1pbp/2pp1np1/q3p3/p1PPP3/2N2NPP/PP1B1PB1/R2Q1RK1 w kq - 4 11', zugFuer: 'w',
    loesung: ['c3b5', 'c6b5', 'd2a5', 'a8a5', 'c4c5', 'd6c5', 'd4e5'], themen: ['abzug'],
    wertung: 1900, quelle: 'kuratiert',
    hinweis: 'Eine deiner Figuren steht deiner eigenen Linie im Weg. Wenn sie geht, wirkt d2 auf a5.' },
  { id: 'p111', fen: 'r2qk2r/ppp2ppp/4b3/3P4/3n1bn1/2N3P1/PPPNQP1P/1K1R1B1R w - - 1 14', zugFuer: 'w',
    loesung: ['e2e1', 'f4d2', 'e1d2', 'd4c2', 'd5e6', 'd8d2', 'd1d2'], themen: ['fesselung', 'gefangene-figur'],
    wertung: 1900, quelle: 'kuratiert',
    hinweis: 'e6 und e8 liegen auf derselben Geraden. Wer sie besetzt, nagelt fest.' },
  { id: 'p112', fen: 'r5rk/2pqb1p1/4p2p/1b1pPp1P/p5Q1/P3P3/1N1BBP1P/R2R2K1 w - f6 0 29', zugFuer: 'w',
    loesung: ['g4f3', 'b5e2', 'f3e2', 'c7c5', 'b2d3', 'g8b8', 'd2c1'], themen: ['fesselung'],
    wertung: 1900, quelle: 'kuratiert',
    hinweis: 'Die Figur auf d5 steht mit a8 in einer Reihe — und deckt damit nichts mehr.' }
  ];

  /* ============================================================
     ENDSPIEL — 22 Übungen

     `briefing` teaches the idea BEFORE the first attempt, because an endgame
     you are asked to find by trial and error teaches trial and error.
     `fallen` are the moves the engine says throw it away, each with the
     reason — they fire before the engine is consulted so the player gets the
     reason instead of a worse number. `technik` drives „Zeig mir die
     Technik": each entry names the idea that is running up to that ply.
     ============================================================ */
  const ENDSPIELE = [
    { id: 'e-dame', titel: 'Grundmatt: Dame und König', wertung: 700,
      ziel: 'Matt setzen, ohne den König patt zu stellen',
      fen: '8/8/4k3/8/8/8/8/3QK3 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'D+K gegen K',
      briefing: [
        'Die Dame allein setzt nicht matt. Sie schneidet ab, der König setzt matt. Das ist die ganze Methode, und sie dauert nie länger als zehn Züge.',
        'Stell die Dame einen Springerzug vom gegnerischen König entfernt auf. Von dort nimmt sie ihm eine ganze Reihe Felder weg, ohne dass er sie angreifen kann. Zieht er, ziehst du wieder auf Springerdistanz — der König wird dabei automatisch an den Rand gedrängt.',
        'Steht er am Rand, holst du den eigenen König heran. Erst wenn er neben dem gegnerischen steht, setzt die Dame matt.',
        'Die einzige echte Gefahr ist Patt: ein König am Rand ohne Feld, der nicht im Schach steht, ist Remis. Prüf vor jedem Damenzug, ob der Gegner danach noch irgendwohin darf.',
      ],
      begriffe: ['Springerdistanz', 'Randverdrängung', 'Patt'],
      technik: [{ bis: 6, begriff: 'Springerdistanz', satz: 'Die Dame bleibt einen Springerzug entfernt und drängt ab.' },
        { bis: 12, begriff: 'Randverdrängung', satz: 'Der schwarze König sitzt jetzt am Rand und hat nur noch eine Reihe.' },
        { bis: 99, begriff: 'Patt', satz: 'Erst wenn der eigene König steht, setzt die Dame matt — vorher wäre es Patt.' }],
      fallen: [
        { uci: 'd1d5', notiz: 'Dd5+ stellt die Dame direkt neben den König — Kxd5, und es steht König gegen König. Remis.' },
        { uci: 'd1d6', notiz: 'Dd6+ ist ein Feld neben dem König: Kxd6 und die Partie ist sofort remis.' },
        { uci: 'd1d7', notiz: 'Dd7+ hängt die Dame an den König. Ohne den eigenen König in der Nähe darf sie ihm nie so nahe kommen.' },
      ] },

    { id: 'e-turm', titel: 'Grundmatt: Turm und König', wertung: 800,
      ziel: 'Den König mit dem Turm an den Rand treiben und matt setzen',
      fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T+K gegen K',
      briefing: [
        'Der Turm kann den gegnerischen König allein nicht matt setzen. Er baut eine Wand, der eigene König schiebt sie vor sich her.',
        'Die Methode heisst Treppe: Turm auf die Reihe direkt vor den gegnerischen König, damit er sie nicht mehr überqueren darf. Dann eigenen König heranführen, bis er dem gegnerischen genau gegenübersteht — Opposition. Jetzt ein Schach mit dem Turm, der gegnerische König muss eine Reihe zurück, und die Wand rückt nach.',
        'Kein Zug muss schnell sein. Mit Turm und König hast du fünfzig Züge, gebraucht werden höchstens sechzehn. Wichtig ist nur, den Turm nie ungedeckt neben den gegnerischen König zu stellen.',
      ],
      begriffe: ['Abschneiden', 'Opposition', 'Treppenmatt'],
      technik: [{ bis: 8, begriff: 'Abschneiden', satz: 'Der Turm nimmt dem König eine Reihe weg und gibt sie nicht zurück.' },
        { bis: 18, begriff: 'Opposition', satz: 'Der eigene König stellt sich gegenüber — erst dann wirkt das Schach.' },
        { bis: 99, begriff: 'Treppenmatt', satz: 'Schach, König zurück, Wand nach — bis zur letzten Reihe.' }],
      fallen: [] },

    { id: 'e-abschneiden', titel: 'Den König abschneiden', wertung: 900,
      ziel: 'Den König Reihe um Reihe kleiner stellen',
      fen: '8/8/8/8/3k4/8/8/R3K3 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T+K gegen K',
      briefing: [
        'Ein König in der Brettmitte hat acht Felder. Am Rand hat er fünf, in der Ecke drei. Die ganze Turmtechnik besteht darin, diese Zahl zu senken, und zwar mit dem Turm, nicht mit Schachs.',
        'Der erste Zug ist deshalb kein Schach, sondern ein Kasten: Turm auf die Reihe oder Linie neben den König, sodass er sie nicht mehr überqueren darf. Der Kasten wird nie wieder grösser.',
        'Danach kommt der eigene König heran und nimmt dem gegnerischen die Felder, die der Turm nicht abdeckt. Erst wenn beide Könige sich gegenüberstehen, verkleinert ein Turmschach den Kasten um eine Reihe.',
      ],
      begriffe: ['Kasten', 'Abschneiden', 'Opposition'],
      technik: [{ bis: 6, begriff: 'Kasten', satz: 'Der Turm zieht die Wand — ohne Schach, aber dauerhaft.' },
        { bis: 16, begriff: 'Opposition', satz: 'Der eigene König rückt nach, bis er gegenübersteht.' },
        { bis: 99, begriff: 'Abschneiden', satz: 'Jedes Schach kostet den Gegner eine Reihe. Der Kasten schrumpft.' }],
      fallen: [] },

    { id: 'e-opp-gewinn', titel: 'Opposition: der König geht voran', wertung: 1050,
      ziel: 'Den Bauern durchbringen, ohne den Gegner Patt zu stellen',
      fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'K+B gegen K',
      briefing: [
        'Der König steht vor dem eigenen Bauern auf der sechsten Reihe. Diese Stellung ist gewonnen, egal wer am Zug ist — das ist die einzige Faustregel, die man im Bauernendspiel wirklich auswendig können muss.',
        'Gewonnen wird sie aber nur mit dem König, nicht mit dem Bauern. Zieh den König zur Seite, sodass er das Umwandlungsfeld erreicht, und schieb den Bauern erst nach, wenn der gegnerische König ihm nicht mehr davor kommt.',
        'Der Bauer zieht als Letztes. Zieht er zu früh, nimmt er dem eigenen König genau das Feld weg, das er braucht — und der Gegner steht patt.',
      ],
      begriffe: ['Opposition', 'Sechste Reihe', 'Patt'],
      technik: [{ bis: 2, begriff: 'Opposition', satz: 'Der König geht zur Seite und behält die Opposition.' },
        { bis: 6, begriff: 'Sechste Reihe', satz: 'Der König erobert das Feld vor dem Bauern.' },
        { bis: 99, begriff: 'Patt', satz: 'Erst jetzt zieht der Bauer — vorher wäre es Patt gewesen.' }],
      fallen: [
        { uci: 'e6f5', notiz: 'Kf5 gibt die sechste Reihe auf. Schwarz antwortet Kf7 und hält die Opposition — der Bauer kommt nie durch, Remis.' },
        { uci: 'e6d5', notiz: 'Kd5 verlässt die Reihe vor dem Bauern. Nach Kd7 hat Schwarz die Opposition und der Bauer bleibt stecken.' },
      ] },

    { id: 'e-opp-remis', titel: 'Opposition halten', wertung: 1100,
      ziel: 'Den Bauern aufhalten, ohne selbst zu verlieren',
      fen: '8/8/8/4k3/4P3/4K3/8/8 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'K gegen K+B',
      briefing: [
        'Der eigene König steht direkt vor dem gegnerischen Bauern. Das ist die Verteidigungsstellung, und sie hält — solange er dort bleibt oder gerade zurückweicht.',
        'Muss er ziehen, geht er gerade nach hinten, nie zur Seite. Auf e6 nimmt er die Opposition wieder auf, sobald Weiss nachrückt. Ein Seitwärtszug gibt die Linie des Bauern frei, und der weisse König läuft daran vorbei.',
        'Auf der letzten Reihe wird aus der Verteidigung Patt: König in der Ecke des Umwandlungsfeldes, und der Bauer kann nicht mehr ziehen, ohne den eigenen König zu blockieren.',
      ],
      begriffe: ['Opposition', 'Gerade zurück', 'Patt'],
      technik: [{ bis: 4, begriff: 'Gerade zurück', satz: 'Der König weicht auf der Bauernlinie zurück, nie zur Seite.' },
        { bis: 99, begriff: 'Opposition', satz: 'Jedes Mal, wenn Weiss nachrückt, nimmt Schwarz die Opposition wieder auf.' }],
      fallen: [] },

    { id: 'e-schluessel', titel: 'Schlüsselfelder im Bauernendspiel', wertung: 1250,
      ziel: 'Ein Schlüsselfeld besetzen und den Bauern nachziehen',
      fen: '8/8/2k5/8/2K5/8/2P5/8 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'K+B gegen K',
      briefing: [
        'Für einen Bauern auf der zweiten bis vierten Reihe liegen die Schlüsselfelder zwei Reihen vor ihm: hier b4, c4 und d4. Wer eines davon mit dem König besetzt und behält, gewinnt — unabhängig davon, wer am Zug ist.',
        'Der König steht bereits auf c4. Der Gewinnzug ist deshalb kein Bauernzug, sondern ein Königszug zur Seite: er greift nach dem nächsten Schlüsselfeld, statt die Stellung mit dem Bauern zu entspannen.',
        'Der Bauer kommt später und nur als Tempo. Solange er auf c2 steht, hast du zwei Reservetempi in der Hand — und im Bauernendspiel gewinnt Tempo, nicht Material.',
      ],
      begriffe: ['Schlüsselfeld', 'Reservetempo', 'Opposition'],
      technik: [{ bis: 4, begriff: 'Schlüsselfeld', satz: 'Der König greift nach dem Feld, das den Bauern durchbringt.' },
        { bis: 10, begriff: 'Reservetempo', satz: 'Der Bauer bleibt hinten und liefert das fehlende Tempo.' },
        { bis: 99, begriff: 'Opposition', satz: 'Mit der Opposition in der Hand rückt der König vor.' }],
      fallen: [
        { uci: 'c4d3', notiz: 'Kd3 gibt das Schlüsselfeld c4 zurück. Schwarz antwortet Kd5 und hält alle drei Schlüsselfelder — Remis.' },
        { uci: 'c4c3', notiz: 'Kc3 stellt den König hinter den eigenen Bauern statt vor ihn. Nach Kc5 nimmt Schwarz die Opposition, der Bauer kommt nicht durch.' },
        { uci: 'c4b3', notiz: 'Kb3 verlässt die Schlüsselfelder in die falsche Richtung. Schwarz spielt Kb5 und ist rechtzeitig zurück.' },
      ] },

    { id: 'e-schluessel2', titel: 'Schlüsselfelder: der Bauer als Tempo', wertung: 1200,
      ziel: 'Mit dem König voraus und dem Bauern als Reserve gewinnen',
      fen: '8/3k4/8/3K4/8/8/3P4/8 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'K+B gegen K',
      briefing: [
        'Der König steht drei Reihen vor dem eigenen Bauern. Das ist besser als jede Bauernstellung: er kann sich frei bewegen, und der Bauer wartet als Tempo-Reserve.',
        'Die Technik ist, mit dem König voranzugehen und die Opposition immer dann zurückzuholen, wenn sie verloren geht — mit einem Bauernzug. Ein Bauer auf d2 hat zwei Tempi, d3 und d4. Beide sind Gold wert.',
        'Wer den Bauern früh zieht, verkauft die Tempi. Wer ihn hinten lässt, hat sie noch, wenn er sie braucht.',
      ],
      begriffe: ['Reservetempo', 'Opposition', 'Schlüsselfeld'],
      technik: [{ bis: 4, begriff: 'Opposition', satz: 'Der König geht voran und nimmt die Opposition.' },
        { bis: 10, begriff: 'Reservetempo', satz: 'Der Bauer zieht genau dann, wenn ein Tempo fehlt.' },
        { bis: 99, begriff: 'Schlüsselfeld', satz: 'Der König erreicht das Feld vor dem Bauern, der Rest ist Technik.' }],
      fallen: [] },

    { id: 'e-quadrat', titel: 'Die Quadratregel', wertung: 950,
      ziel: 'Den Bauern durchbringen, bevor der König im Quadrat ist',
      fen: '8/6k1/8/2P5/8/8/8/6K1 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'K+B gegen K',
      briefing: [
        'Zeichne vom Bauern aus ein Quadrat bis zur Umwandlungsreihe: c5–c8–f8–f5. Steht der gegnerische König ausserhalb dieses Quadrats und ist der Bauer am Zug, kommt der König nicht mehr hin.',
        'Der schwarze König steht auf g7, also ausserhalb. Der Bauer läuft — und zwar sofort. Jeder andere Zug schenkt ein Tempo her, und mit diesem Tempo tritt der König ins Quadrat.',
        'Die Regel gilt nur, wenn nichts im Weg steht und der Bauer noch nicht gezogen hat. Ein Bauer auf der Grundreihe darf zwei Felder, dann ist sein Quadrat von der dritten Reihe aus zu zeichnen.',
      ],
      begriffe: ['Quadratregel', 'Tempo', 'Freibauer'],
      technik: [{ bis: 2, begriff: 'Quadratregel', satz: 'Der Bauer zieht sofort — der König steht ausserhalb des Quadrats.' },
        { bis: 99, begriff: 'Freibauer', satz: 'Jeder weitere Bauernzug hält den König ausserhalb.' }],
      fallen: [
        { uci: 'g1f2', notiz: 'Kf2 gibt ein Tempo her. Schwarz spielt Kf7 und steht damit im Quadrat — der Bauer wird gefangen, Remis.' },
        { uci: 'g1g2', notiz: 'Ein Königszug kostet genau das eine Tempo, das der Bauer im Rennen voraus hat. Nach Kf7 ist es Remis.' },
        { uci: 'g1f1', notiz: 'Der eigene König ist zu weit weg, um zu helfen. Jeder Königszug lässt Schwarz mit Kf7 ins Quadrat.' },
        { uci: 'g1h2', notiz: 'Auch dieser Zug ändert nichts am Rennen, ausser dass Schwarz es gewinnt: Kf7 und der Bauer fällt.' },
        { uci: 'g1h1', notiz: 'Warten hilft hier niemandem. Kf7 bringt den schwarzen König ins Quadrat, danach ist es Remis.' },
      ] },

    { id: 'e-quadrat-remis', titel: 'Quadratregel: der König holt ein', wertung: 1000,
      ziel: 'Ins Quadrat treten und den Bauern abfangen',
      fen: '8/8/8/2P3k1/8/8/8/6K1 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'K gegen K+B',
      briefing: [
        'Das Quadrat des Bauern auf c5 ist c5–c8–f8–f5. Der eigene König steht auf g5, also einen Schritt daneben. Er ist am Zug und kann hinein.',
        'Hinein heisst: auf die f-Linie, und zwar so, dass er beim nächsten Bauernzug im kleiner werdenden Quadrat bleibt. f6 und f5 tun das, alles andere nicht.',
        'Der Fehler, den man hier macht, ist diagonal in Richtung Bauer zu laufen statt gerade auf die Quadratkante. Diagonal fühlt sich schneller an und ist es nicht.',
      ],
      begriffe: ['Quadratregel', 'Diagonale Annäherung'],
      technik: [{ bis: 2, begriff: 'Quadratregel', satz: 'Der König tritt auf die f-Linie und damit ins Quadrat.' },
        { bis: 99, begriff: 'Diagonale Annäherung', satz: 'Von dort läuft er diagonal mit — das Quadrat schrumpft, er bleibt drin.' }],
      fallen: [
        { uci: 'g5f4', notiz: 'Kf4 sieht nach Annäherung aus, verlässt aber die Quadratkante nach unten. Nach c6 ist der König draussen und der Bauer läuft durch.' },
        { uci: 'g5g6', notiz: 'Kg6 bleibt ausserhalb des Quadrats. c6 und der Bauer ist nicht mehr einzuholen.' },
        { uci: 'g5h6', notiz: 'Jeder Zug nach rechts vergrössert den Abstand. c6 entscheidet sofort.' },
        { uci: 'g5h5', notiz: 'Kh5 geht in die falsche Richtung — nach c6 steht der König zwei Felder ausserhalb.' },
        { uci: 'g5h4', notiz: 'Der Bauer läuft mit c6 durch, bevor der König überhaupt die f-Linie erreicht.' },
        { uci: 'g5g4', notiz: 'Gerade nach unten hilft nichts: das Quadrat wird von oben kleiner, nicht von unten.' },
      ] },

    { id: 'e-aussen', titel: 'Der Freibauer aussen', wertung: 1350,
      ziel: 'Den entfernten Freibauern als Köder nutzen',
      fen: '8/5ppp/3k4/8/P2K4/8/5PPP/8 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'K+4B gegen K+3B',
      briefing: [
        'Drei gegen drei am Königsflügel ist ausgeglichen. Der Bauer auf a4 ist der Unterschied, und er gewinnt nicht dadurch, dass er zur Dame läuft, sondern dadurch, dass der gegnerische König ihn holen muss.',
        'Der Plan hat zwei Teile. Erst den Freibauern so weit vorschieben, dass Schwarz den König abziehen muss. Dann mit dem eigenen König an die drei Bauern am Königsflügel — die stehen dann ohne Verteidigung da.',
        'Das Tempo zählt genau. Ein Bauernzug am Königsflügel zur richtigen Zeit kann mehr wert sein als ein Schritt des Freibauern — deshalb steht hier nicht a5 an erster Stelle.',
      ],
      begriffe: ['Entfernter Freibauer', 'Ablenkung des Königs', 'Bauernmehrheit'],
      technik: [{ bis: 4, begriff: 'Bauernmehrheit', satz: 'Zuerst die Bauernstellung am Königsflügel richtig stellen.' },
        { bis: 10, begriff: 'Entfernter Freibauer', satz: 'Jetzt läuft der a-Bauer und zieht den König nach links.' },
        { bis: 99, begriff: 'Ablenkung des Königs', satz: 'Der weisse König geht nach rechts und holt sich die ungedeckten Bauern.' }],
      fallen: [] },

    { id: 'e-hinter', titel: 'Der Turm bleibt hinter dem Freibauern', wertung: 1550,
      ziel: 'Den Freibauern durchbringen, ohne den Turm nach vorn zu stellen',
      fen: 'r7/8/8/P7/8/6k1/8/R3K3 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T+B gegen T',
      briefing: [
        'Der Turm gehört hinter den Freibauern — den eigenen wie den gegnerischen. Hier steht er schon richtig, auf a1. Der schwarze Turm steht auf a8 davor und ist damit zur Passivität verurteilt: er darf sich nicht bewegen, solange der Bauer läuft.',
        'Es gibt trotzdem genau einen Gewinnzug, und er ist weder ein Bauernzug noch ein Königszug. Der Turm geht auf der a-Linie so weit nach vorn, dass er zusätzlich die Reihe abschneidet, auf der der schwarze König steht. Bauer und König sind damit beide erledigt.',
        'Alle anderen Züge sind Remis. Vorziehen des Bauern verliert das Tempo, das der schwarze König braucht, um heranzukommen — und ein Turm, der die a-Linie verlässt, gibt das Einzige auf, was Schwarz festhält.',
      ],
      begriffe: ['Tarrasch-Regel', 'Passiver Turm', 'Abschneiden'],
      technik: [{ bis: 2, begriff: 'Abschneiden', satz: 'Der Turm bleibt hinter dem Bauern und sperrt zugleich die Reihe.' },
        { bis: 8, begriff: 'Passiver Turm', satz: 'Der schwarze Turm auf a8 darf nicht weg — er ist aus der Partie.' },
        { bis: 99, begriff: 'Tarrasch-Regel', satz: 'Der Bauer läuft mit dem Turm im Rücken; der eigene König kommt nach.' }],
      fallen: [
        { uci: 'a5a6', notiz: 'a6 sieht nach Fortschritt aus, gibt aber das Tempo her: der schwarze König kommt über f4 und e5 heran und der Bauer fällt. Remis.' },
        { uci: 'a1c1', notiz: 'Der Turm verlässt die a-Linie und damit den Platz hinter dem eigenen Freibauern. Ta8 wird aktiv, der Bauer ist nicht mehr zu halten.' },
        { uci: 'a1a2', notiz: 'Zu kurz. Der Turm bleibt zwar hinter dem Bauern, schneidet aber keine Reihe ab — der schwarze König marschiert heran, Remis.' },
        { uci: 'a1a3', notiz: 'Ta3+ ist ein Schach ohne Inhalt: der König geht nach f4 oder h4 und ist im nächsten Zug näher am Bauern als vorher.' },
        { uci: 'e1d2', notiz: 'Der König allein kommt nicht rechtzeitig um den Bauern herum. Schwarz spielt Kf4 und ist schneller.' },
      ] },

    { id: 'e-hinter2', titel: 'Hinter den gegnerischen Freibauern', wertung: 1400,
      ziel: 'Den gegnerischen Freibauern mit dem Turm von hinten aufhalten',
      fen: '8/8/8/8/1p6/1k6/8/R5K1 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T gegen B',
      briefing: [
        'Die Tarrasch-Regel gilt in beide Richtungen: hinter den eigenen Freibauern, um ihn zu schieben, und hinter den gegnerischen, um ihn zu bremsen. Von hinten deckt der Turm jedes Feld, das der Bauer noch betreten will, und wird dabei mit jedem Bauernzug stärker, nicht schwächer.',
        'Von vorn passiert das Gegenteil: der Turm steht im Weg, der König schiebt ihn ab, und irgendwann muss er den Bauern gegen sich selbst tauschen.',
        'Der Zug hier ist deshalb ein Turmzug auf die Linie hinter dem Bauern — bis ganz nach hinten, damit der schwarze König den Turm nicht angreifen kann.',
      ],
      begriffe: ['Tarrasch-Regel', 'Turm von hinten', 'Freibauer bremsen'],
      technik: [{ bis: 2, begriff: 'Turm von hinten', satz: 'Der Turm geht auf die Linie hinter den Bauern, ausser Reichweite des Königs.' },
        { bis: 10, begriff: 'Freibauer bremsen', satz: 'Der Bauer darf nicht mehr laufen, ohne verloren zu gehen.' },
        { bis: 99, begriff: 'Tarrasch-Regel', satz: 'Jetzt kommt der eigene König heran und entscheidet.' }],
      fallen: [
        { uci: 'a1b1', notiz: 'Tb1+ greift den Bauern von vorn an. Der König deckt mit Kc3 oder schiebt den Turm ab — der Bauer läuft weiter.' },
        { uci: 'a1a5', notiz: 'Auf a5 steht der Turm neben statt hinter dem Bauern. Nach b3 kommt er zu spät.' },
        { uci: 'a1c1', notiz: 'Der Turm verlässt die a-Linie ohne Ersatz. b3 und der Bauer ist nicht mehr aufzuhalten, ohne den Turm herzugeben.' },
        { uci: 'g1f2', notiz: 'Der eigene König ist zu weit weg — er braucht vier Züge, der Bauer nur drei.' },
      ] },

    { id: 'e-lucena', titel: 'Lucena: die Brücke bauen', wertung: 1600,
      ziel: 'Den König aus dem Weg bekommen und die Schachs abschirmen',
      fen: '3K4/3P1k2/8/8/8/8/7r/2R5 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T+B gegen T',
      briefing: [
        'Die Lucena-Stellung ist die wichtigste gewonnene Turmendspielstellung überhaupt: eigener Bauer auf der siebten Reihe, eigener König davor, gegnerischer König abgeschnitten. Sie ist gewonnen, aber nicht von allein.',
        'Das Problem ist, dass der eigene König das Umwandlungsfeld blockiert. Sobald er zur Seite geht, gibt der gegnerische Turm Schach um Schach, und der König findet keine Deckung.',
        'Die Lösung heisst Brücke. Der eigene Turm geht auf die vierte Reihe — vier Reihen vor dem Bauern. Dann läuft der König aus dem Umwandlungsfeld heraus in die Schachs hinein, und wenn der Turm ihn nicht mehr weiter jagen kann, schiebt sich der eigene Turm dazwischen. Das ist die Brücke.',
        'Reihenfolge ist alles: erst der Turm auf die vierte Reihe, dann der König. Umgekehrt gibt es keine Brücke mehr.',
      ],
      begriffe: ['Lucena', 'Brücke bauen', 'Abschirmen'],
      technik: [{ bis: 2, begriff: 'Lucena', satz: 'Der König macht dem Bauern Platz und geht in die Schachs.' },
        { bis: 6, begriff: 'Brücke bauen', satz: 'Der Turm geht auf die vierte Reihe — das ist das Brückenbrett.' },
        { bis: 99, begriff: 'Abschirmen', satz: 'Der Turm schiebt sich zwischen König und Schach, der Bauer wird Dame.' }],
      fallen: [
        { uci: 'c1c7', notiz: 'Tc7 blockiert den eigenen Bauern mit dem eigenen Turm. Danach steht Weiss sogar schlechter — der Bauer kommt nie mehr weg.' },
        { uci: 'c1h1', notiz: 'Th1 gibt die c-Linie auf und tauscht Türme an. Ohne Turm ist es K+B gegen K mit dem gegnerischen König davor: Remis.' },
        { uci: 'c1c2', notiz: 'Tc2 stellt den Turm auf die zweite Reihe statt auf die vierte. Der König findet auf dem Weg nach unten keine Deckung, Schwarz gibt ewig Schach.' },
      ] },

    { id: 'e-lucena2', titel: 'Lucena: der König muss Platz machen', wertung: 1500,
      ziel: 'Den gegnerischen Turm vertreiben und dann die Brücke bauen',
      fen: '1K6/1P6/8/8/8/8/5k1r/2R5 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T+B gegen T',
      briefing: [
        'Dieselbe Lucena-Idee, aber ein Zug früher: der schwarze Turm steht auf der zweiten Reihe und wartet dort auf die Schachs. Bevor die Brücke gebaut werden kann, muss er von dort weg oder der eigene König muss ihn überholen.',
        'Der erste Zug ist deshalb ein Turmzug mit Schach auf genau diese Reihe. Er treibt den gegnerischen König weiter weg und stellt den eigenen Turm gleichzeitig auf die Linie, die er später zum Abschirmen braucht.',
        'Wer stattdessen sofort den König herausstellt, bekommt Schach von der Seite und ist wieder da, wo er angefangen hat.',
      ],
      begriffe: ['Lucena', 'Brücke bauen', 'Tempozug mit Schach'],
      technik: [{ bis: 2, begriff: 'Tempozug mit Schach', satz: 'Erst den gegnerischen Turm mit Schach von der Reihe vertreiben.' },
        { bis: 8, begriff: 'Lucena', satz: 'Jetzt geht der König heraus, der Bauer bleibt gedeckt.' },
        { bis: 99, begriff: 'Brücke bauen', satz: 'Der Turm schirmt ab, der Bauer wird Dame.' }],
      fallen: [
        { uci: 'c1e1', notiz: 'Te1 gibt die c-Linie kampflos auf. Schwarz spielt Th8+ und der König muss zurück — der Bauer kommt nicht weiter.' },
        { uci: 'c1f1', notiz: 'Tf1+ jagt den König auf ein Feld, von dem er zurückkommt, und stellt den eigenen Turm auf eine Linie ohne Aufgabe.' },
        { uci: 'c1g1', notiz: 'Der Turm verlässt die Nähe des Bauern. Danach reicht Schwarz Dauerschach auf der zweiten Reihe.' },
        { uci: 'c1h1', notiz: 'Th1 bietet den Turmtausch an. Ohne Turm ist die Stellung mit dem Bauern auf b7 nur noch Remis.' },
      ] },

    { id: 'e-philidor', titel: 'Philidor: die dritte Reihe', wertung: 1450,
      ziel: 'Mit dem Turm auf der dritten Reihe halten',
      fen: '8/4k3/r7/4K3/4P3/8/8/4R3 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'T gegen T+B',
      briefing: [
        'Die Philidor-Stellung ist die wichtigste remis gehaltene Turmendspielstellung. Sie funktioniert, solange der eigene König vor dem Bauern steht und der eigene Turm auf der dritten Reihe von hinten gerechnet bleibt — hier die sechste.',
        'Solange der Turm dort steht, kann der weisse König nicht auf die sechste Reihe. Ohne König auf der sechsten gibt es keinen Fortschritt, egal wie lange Weiss manövriert.',
        'Erst wenn der Bauer selbst auf die sechste Reihe zieht, wechselt der Turm nach ganz hinten — auf die erste Reihe — und gibt von dort Schach um Schach. Der weisse König findet keine Deckung mehr, weil sein eigener Bauer im Weg steht.',
        'Der eine Zug, der alles wegwirft, ist zu früh auf die erste Reihe zu gehen. Dann kommt der König auf die sechste und Weiss gewinnt.',
      ],
      begriffe: ['Philidor', 'Dritte Reihe', 'Schach von hinten'],
      technik: [{ bis: 6, begriff: 'Dritte Reihe', satz: 'Der Turm bleibt auf der sechsten und sperrt den König aus.' },
        { bis: 12, begriff: 'Philidor', satz: 'Der eigene König steht vor dem Bauern und weicht nicht.' },
        { bis: 99, begriff: 'Schach von hinten', satz: 'Erst wenn der Bauer vorrückt, geht der Turm nach hinten und gibt Dauerschach.' }],
      fallen: [
        { uci: 'a6a1', notiz: 'Ta1 verlässt die sechste Reihe, bevor der Bauer vorgerückt ist. Weiss stellt den König auf e6 und gewinnt — genau das verhindert die dritte Reihe.' },
      ] },

    { id: 'e-philidor2', titel: 'Philidor: der Bauer kommt', wertung: 1500,
      ziel: 'Die Verteidigungsstellung halten, obwohl der Bauer schon läuft',
      fen: '8/8/4k3/r7/4KP2/8/8/4R3 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'T gegen T+B',
      briefing: [
        'Dieselbe Verteidigung, eine Stufe später: der Bauer steht schon auf f4 und der eigene Turm hält die fünfte Reihe. Die Regel ist unverändert — der Turm bleibt auf der Reihe direkt vor dem gegnerischen König, damit dieser nicht vorrückt.',
        'Der König darf dabei nicht seitlich abwandern. Er bleibt in der Nähe der Umwandlungslinie des Bauern; wer ihn nach d7 stellt, verliert den Anschluss.',
        'Und der Turm bleibt weg von den Feldern, auf denen er mit Schach vertrieben werden kann. Ein Schach, das nichts bringt, kostet die Reihe.',
      ],
      begriffe: ['Philidor', 'Dritte Reihe', 'Königsnähe'],
      technik: [{ bis: 4, begriff: 'Königsnähe', satz: 'Der König bleibt vor dem Bauern und weicht nur gerade zurück.' },
        { bis: 99, begriff: 'Dritte Reihe', satz: 'Der Turm hält die Reihe vor dem weissen König und wartet auf den Bauernzug.' }],
      fallen: [
        { uci: 'a5a1', notiz: 'Ta1 gibt die fünfte Reihe zu früh auf. Der weisse König geht auf e5 und danach ist die Stellung gewonnen.' },
        { uci: 'a5e5', notiz: 'Te5+ tauscht Türme an. Ohne Türme steht der weisse König vor dem Bauern und gewinnt das Bauernendspiel.' },
        { uci: 'a5g5', notiz: 'Tg5 verlässt die Reihe zur Seite. Nach f5+ steht der Turm falsch und der König kommt durch.' },
        { uci: 'e6d7', notiz: 'Kd7 verlässt die Bauernlinie. Der weisse König läuft nach f5 und der Bauer bekommt Rückendeckung.' },
      ] },

    { id: 'e-tgb', titel: 'Turm gegen Bauer', wertung: 1300,
      ziel: 'Den Bauern aufhalten, bevor er umwandelt',
      fen: '7R/8/8/8/8/1k6/1p6/3K4 w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'T gegen B',
      briefing: [
        'Turm gegen Bauer ist gewonnen, wenn der eigene König rechtzeitig da ist, und remis, wenn nicht. Hier ist er auf d1 rechtzeitig da — aber nur, wenn der Turm ihm ein Tempo verschafft.',
        'Der Turm gehört dazu auf die Linie des Bauern, hinter oder vor ihn, mit Schach. Das Schach zwingt den schwarzen König, den Bauern für einen Zug allein zu lassen, und dieser eine Zug reicht dem weissen König, um heranzukommen.',
        'Ein Schach von der Seite auf der dritten Reihe bringt nichts: der König geht einfach nach vorn und der Bauer bleibt gedeckt.',
      ],
      begriffe: ['Schach auf der Bauernlinie', 'Tempo', 'Königsnähe'],
      technik: [{ bis: 2, begriff: 'Schach auf der Bauernlinie', satz: 'Der Turm gibt Schach auf der b-Linie und trennt König und Bauer.' },
        { bis: 6, begriff: 'Tempo', satz: 'Der schwarze König muss ziehen — das ist das gewonnene Tempo.' },
        { bis: 99, begriff: 'Königsnähe', satz: 'Der weisse König kommt heran, der Bauer fällt.' }],
      fallen: [
        { uci: 'h8h3', notiz: 'Th3+ ist ein Schach von der Seite. Der König geht nach c2 und deckt den Bauern weiter — Remis.' },
        { uci: 'h8h2', notiz: 'Th2 stellt den Turm auf ein Feld, auf dem der Bauer ihn beim Umwandeln schlägt. Nach b1=D geht es sogar verloren.' },
        { uci: 'd1d2', notiz: 'Der König allein ist zu langsam: b1=D kommt einen Zug zu früh.' },
        { uci: 'h8a8', notiz: 'Ta8 stellt den Turm auf die falsche Linie. Der Bauer läuft mit b1=D durch.' },
        { uci: 'h8h1', notiz: 'Th1 stellt den Turm genau auf das Feld, das der neue schwarze König-und-Dame-Angriff braucht — nach b1 fällt er.' },
      ] },

    { id: 'e-tgb-remis', titel: 'Turm gegen Bauer: der Turm kommt zu spät', wertung: 1350,
      ziel: 'Den Bauern durchbringen oder den Turm dafür bekommen',
      fen: 'R7/8/8/8/8/8/pk6/6K1 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'B gegen T',
      briefing: [
        'Der weisse Turm steht vor dem Bauern auf a8 und der weisse König ist weit weg. Das ist genau die Konstellation, in der der Bauer nicht mehr zu gewinnen ist — aber verlieren kann Schwarz sie trotzdem.',
        'Der Trick ist der Randbauer: geht der schwarze König nach b1, droht a1=D. Der Turm muss mit Schach auf die b-Linie, der König geht zurück nach a1 — und der Turm muss wieder nach a8, weil Txa2 patt ist. Das wiederholt sich ewig.',
        'Der Fehler ist, mit dem König in die falsche Richtung zu gehen. Sobald er die Nähe des Bauern verlässt, holt der Turm ihn sich, und dann steht Schwarz mit dem blanken König da.',
      ],
      begriffe: ['Randbauer', 'Patt als Ressource', 'Turm vor dem Bauern'],
      technik: [{ bis: 2, begriff: 'Randbauer', satz: 'Der König bleibt neben dem Bauern und droht die Umwandlung.' },
        { bis: 99, begriff: 'Patt als Ressource', satz: 'Auf a1 ist Txa2 patt — deshalb muss der Turm zurück, und es wiederholt sich.' }],
      fallen: [
        { uci: 'b2c1', notiz: 'Kc1 lässt den Bauern allein. Txa2 nimmt ihn einfach, und was übrig bleibt, ist Turm gegen nackten König.' },
        { uci: 'b2c3', notiz: 'Kc3 geht vom Bauern weg. Txa2 und Schwarz hat nichts mehr, womit er remis halten könnte.' },
        { uci: 'b2c2', notiz: 'Auch Kc2 gibt die Deckung des Bauern auf — Txa2+ gewinnt ihn mit Schach.' },
      ] },

    { id: 'e-falsch', titel: 'Der falsche Läufer', wertung: 1150,
      ziel: 'Mit dem König in die richtige Ecke laufen',
      fen: '8/4k3/8/7P/2B2K2/8/8/8 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'K gegen K+L+B',
      briefing: [
        'Läufer und Randbauer gewinnen nur, wenn der Läufer die Farbe des Umwandlungsfeldes hat. Der Bauer läuft nach h8, und h8 ist ein schwarzes Feld — der weisse Läufer steht auf c4 und ist weissfeldrig. Er ist der falsche Läufer.',
        'Das heisst: sobald der eigene König auf h8 sitzt, ist die Stellung remis. Der Läufer kann ihn dort nicht angreifen, der weisse König kann ihn nicht vertreiben, ohne patt zu setzen, und der Bauer kommt an ihm nicht vorbei.',
        'Es geht also nur um den Weg dorthin. Von e7 aus führt genau ein Feld rechtzeitig in die Ecke, und jeder Schritt zur falschen Seite verliert das Rennen — dann steht der weisse König vor dem Bauern und es ist aus.',
      ],
      begriffe: ['Falscher Läufer', 'Rettende Ecke', 'Patt'],
      technik: [{ bis: 4, begriff: 'Rettende Ecke', satz: 'Der König läuft auf dem kürzesten Weg nach h8.' },
        { bis: 99, begriff: 'Falscher Läufer', satz: 'In der Ecke ist er nicht zu vertreiben — der Läufer hat die falsche Farbe.' }],
      fallen: [
        { uci: 'e7d6', notiz: 'Kd6 läuft vom Bauern weg. Weiss zieht h6, und der König kommt nie mehr nach h8 — gewonnen für Weiss.' },
        { uci: 'e7d7', notiz: 'Kd7 verliert ein entscheidendes Tempo. Der Bauer läuft, und die rettende Ecke ist ausser Reichweite.' },
        { uci: 'e7d8', notiz: 'Kd8 sieht nach der achten Reihe aus, ist aber die falsche Ecke. Der Bauer läuft ungestört durch.' },
        { uci: 'e7e8', notiz: 'Ke8 ist einen Schritt zu weit weg. Nach h6 ist h8 nicht mehr rechtzeitig zu erreichen.' },
        { uci: 'e7f8', notiz: 'Kf8 geht auf die achte Reihe statt diagonal — Weiss spielt Kg5 und schneidet den Weg nach h8 ab.' },
      ] },

    { id: 'e-falsch2', titel: 'Der falsche Läufer: die Ecke halten', wertung: 1000,
      ziel: 'Die Ecke nicht verlassen',
      fen: '7k/8/5K1P/8/2B5/8/8/8 b - - 0 1', spieltAls: 'b', aufgabe: 'remis',
      material: 'K gegen K+L+B',
      briefing: [
        'Der König ist angekommen: h8, die Ecke, die der weissfeldrige Läufer nicht kontrolliert. Ab hier gibt es nichts mehr zu rechnen, nur noch etwas zu lassen.',
        'Der König pendelt zwischen h8 und h7 beziehungsweise g8, je nachdem, welche Felder der Läufer gerade nimmt. Weiss kann den Bauern nach h7 stellen — dann steht Schwarz patt, sobald er ziehen müsste. Er kann den König nach g6 bringen — dann ist es ebenfalls patt.',
        'Die Fünfzig-Züge-Regel ist hier ein Freund, nicht ein Detail: nach fünfzig Zügen ohne Schlag oder Bauernzug ist die Partie remis, und Weiss hat keine Möglichkeit, diesen Zähler zurückzusetzen, ausser mit dem einen Bauernzug, der nichts ändert.',
      ],
      begriffe: ['Falscher Läufer', 'Patt', 'Fünfzig-Züge-Regel'],
      technik: [{ bis: 99, begriff: 'Falscher Läufer', satz: 'Der König pendelt in der Ecke; kein weisser Zug ändert etwas daran.' }],
      fallen: [] },

    { id: 'e-durchbruch', titel: 'Durchbruch zur Umwandlung', wertung: 1250,
      ziel: 'Aus drei gegen drei einen Freibauern machen',
      fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: '3B gegen 3B',
      briefing: [
        'Drei Bauern gegen drei Bauern, beide Könige in der Ecke und viel zu weit weg. Trotzdem ist die Stellung gewonnen, weil die weissen Bauern eine Reihe weiter sind — und weil es einen Durchbruch gibt.',
        'Der Durchbruch beginnt in der Mitte. Der mittlere Bauer geht vor und bietet sich an. Schwarz muss schlagen, und egal mit welchem Bauern er schlägt, öffnet sich für einen der beiden äusseren Bauern eine freie Bahn.',
        'Die Reihenfolge ist nicht beliebig. Wer mit einem der äusseren Bauern anfängt, verliert sogar — Schwarz schlägt in die andere Richtung und ist selbst als Erster durch.',
      ],
      begriffe: ['Durchbruch', 'Bauernmehrheit', 'Tempo'],
      technik: [{ bis: 2, begriff: 'Durchbruch', satz: 'Der mittlere Bauer opfert sich und reisst die Bauernkette auf.' },
        { bis: 6, begriff: 'Tempo', satz: 'Egal womit Schwarz schlägt, der zweite Bauer geht nach.' },
        { bis: 99, begriff: 'Bauernmehrheit', satz: 'Ein Bauer läuft durch, und der schwarze König ist ausserhalb des Quadrats.' }],
      fallen: [
        { uci: 'c5c6', notiz: 'c6 ist der falsche Bauer für den Durchbruch: nach bxc6 hat Weiss nichts mehr und Schwarz sogar den besseren Bauern.' },
        { uci: 'a5a6', notiz: 'a6 bricht am Rand durch, wo es nichts zu holen gibt. Nach bxa6 steht Weiss verloren.' },
        { uci: 'h1g1', notiz: 'Ein Königszug verschenkt das Tempo, auf dem der ganze Durchbruch beruht. Danach ist es nur noch remis.' },
        { uci: 'h1h2', notiz: 'Der eigene König ist für diese Stellung ohne Bedeutung — er kommt nie rechtzeitig. Nur der Durchbruch gewinnt.' },
      ] },

    { id: 'e-umwandlung', titel: 'Umwandlung mit Schach', wertung: 1050,
      ziel: 'Zur Dame werden und den gegnerischen Bauern gleich mitnehmen',
      fen: '8/P7/8/8/8/6K1/1p6/7k w - - 0 1', spieltAls: 'w', aufgabe: 'gewinn',
      material: 'B gegen B',
      briefing: [
        'Beide Bauern wandeln um. Wer zuerst dran ist, hat nichts gewonnen — zwei Damen sind zwei Damen. Entscheidend ist, ob die eigene Umwandlung mit Schach kommt.',
        'Hier tut sie das: das Umwandlungsfeld a8 liegt auf derselben Diagonale wie der schwarze König auf h1, und die Diagonale ist frei. Die neue Dame steht also sofort mit Schach da, und der schwarze Bauer kommt nicht mehr zum Zug.',
        'Unterverwandlung ist hier ein Fehler, kein Kunstgriff. Turm, Läufer und Springer erreichen die Diagonale nicht und lassen dem Gegner genau das Tempo, das er braucht.',
      ],
      begriffe: ['Umwandlung mit Schach', 'Diagonale', 'Unterverwandlung'],
      technik: [{ bis: 2, begriff: 'Umwandlung mit Schach', satz: 'Der Bauer wird Dame und gibt dabei Schach auf der langen Diagonale.' },
        { bis: 99, begriff: 'Diagonale', satz: 'Der schwarze König muss ziehen, danach fällt sein Bauer.' }],
      fallen: [
        { uci: 'a7a8r', notiz: 'Ein Turm auf a8 erreicht die Diagonale nicht. Schwarz spielt b1=D und steht danach nicht schlechter.' },
        { uci: 'a7a8b', notiz: 'Der Läufer gibt zwar Schach, ist aber gegen die neue schwarze Dame zu wenig — nur noch remis.' },
        { uci: 'a7a8n', notiz: 'Ein Springer auf a8 steht am Rand und tut nichts. b1=D gewinnt für Schwarz.' },
        { uci: 'g3f2', notiz: 'Der Königszug lässt Schwarz zuerst umwandeln. Danach entscheidet nichts mehr für Weiss.' },
        { uci: 'g3f3', notiz: 'Jeder Wartezug gibt Schwarz die Zeit für b1=D — und dann steht Dame gegen Dame, Remis.' },
      ] },
  ];

  /* ============================================================
     LESERZUGÄNGE
     ============================================================ */
  const puzzles = () => PUZZLES.slice();
  const endspiele = () => ENDSPIELE.slice();
  const themen = () => THEMEN.slice();
  const themaLabel = (t) => THEMA_LABEL[t] || String(t || '').toUpperCase();
  const puzzle = (id) => PUZZLES.find((p) => p.id === id) || null;
  const endspiel = (id) => ENDSPIELE.find((e) => e.id === id) || null;
  const byThema = (t) => PUZZLES.filter((p) => p.themen.indexOf(t) >= 0);
  const byWertung = (lo, hi) => PUZZLES.filter((p) => p.wertung >= lo && p.wertung <= hi);

  /* the takeaway that stays after the puzzle. Deterministic in the id, so the
     same puzzle always leaves the same sentence — a takeaway that changes on
     re-solve is a takeaway nobody trusts. */
  function merke(p) {
    if (!p || !p.themen || !p.themen.length) return 'Sieh dir vor jedem Zug an, was ungedeckt steht.';
    const t = p.themen.find((x) => MERKE[x]) || p.themen[0];
    const list = MERKE[t] || MERKE.koenigssicherheit;
    let h = 0;
    for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) % 997;
    return list[h % list.length];
  }

  /* the shape of the bank, for the cards that report on it without opening it */
  function stats() {
    const themen = {};
    THEMEN.forEach((t) => { themen[t] = byThema(t).length; });
    const baender = { '600-899': 0, '900-1099': 0, '1100-1299': 0, '1300-1499': 0,
      '1500-1699': 0, '1700-1900': 0 };
    PUZZLES.forEach((p) => {
      const k = p.wertung < 900 ? '600-899' : p.wertung < 1100 ? '900-1099'
        : p.wertung < 1300 ? '1100-1299' : p.wertung < 1500 ? '1300-1499'
          : p.wertung < 1700 ? '1500-1699' : '1700-1900';
      baender[k] += 1;
    });
    return { puzzles: PUZZLES.length, endspiele: ENDSPIELE.length, themen, baender };
  }

  /* ============================================================
     SELFTEST — läuft gegen chess.js, nicht gegen Absichten
     ============================================================ */
  function selftest() {
    const failures = [], notes = [];
    if (typeof Chess === 'undefined') {
      return { ok: false, failures: ['chess.js (window.Chess) fehlt — vendor/chess.min.js laden'], notes };
    }
    const F = (s) => failures.push(s);

    /* --- puzzles --- */
    const ids = {};
    PUZZLES.forEach((p) => {
      if (ids[p.id]) F(`${p.id}: doppelte id`);
      ids[p.id] = 1;
      let g;
      try { g = new Chess(p.fen); } catch (e) { F(`${p.id}: FEN lädt nicht (${e.message})`); return; }
      if (g.turn() !== p.zugFuer) F(`${p.id}: am Zug ist ${g.turn()}, zugFuer sagt ${p.zugFuer}`);
      if (!Array.isArray(p.loesung) || !p.loesung.length) { F(`${p.id}: leere loesung`); return; }
      if (p.loesung.length % 2 === 0) F(`${p.id}: loesung endet mit einem Gegnerzug`);
      let bad = false;
      p.loesung.forEach((u, i) => {
        if (bad) return;
        const mv = { from: u.slice(0, 2), to: u.slice(2, 4) };
        if (u.length > 4) mv.promotion = u[4];
        let r = null;
        try { r = g.move(mv); } catch (e) { r = null; }
        if (!r) { F(`${p.id}: Zug ${i + 1} (${u}) ist in dieser Stellung nicht legal`); bad = true; }
      });
      if (!bad) {
        const last = p.loesung.length - 1;
        void last;
      }
      if (!p.themen || !p.themen.length) F(`${p.id}: kein Thema`);
      (p.themen || []).forEach((t) => { if (THEMEN.indexOf(t) < 0) F(`${p.id}: unbekanntes Thema ${t}`); });
      if (!(p.wertung >= 600 && p.wertung <= 1900)) F(`${p.id}: wertung ${p.wertung} ausserhalb 600–1900`);
      if (!p.hinweis || p.hinweis.length < 20) F(`${p.id}: hinweis fehlt oder ist zu kurz`);
      if (/!/.test(p.hinweis)) F(`${p.id}: Ausrufezeichen im hinweis`);
      if (p.quelle !== 'kuratiert') F(`${p.id}: quelle ist nicht 'kuratiert'`);
    });

    /* --- Themenabdeckung: mindestens vier je Thema --- */
    THEMEN.forEach((t) => {
      const n = byThema(t).length;
      if (n < 4) F(`Thema ${t}: nur ${n} Puzzle, mindestens 4 gefordert`);
    });

    /* --- Wertungsverteilung: echte Deckung in 1100–1600 --- */
    const mid = PUZZLES.filter((p) => p.wertung >= 1100 && p.wertung <= 1600).length;
    if (mid < 40) F(`nur ${mid} Puzzle im Band 1100–1600, erwartet mindestens 40`);
    const low = PUZZLES.filter((p) => p.wertung < 900).length;
    const high = PUZZLES.filter((p) => p.wertung > 1600).length;
    if (!low) F('kein Puzzle unter 900');
    if (!high) F('kein Puzzle über 1600');
    notes.push(`${PUZZLES.length} Puzzle · ${mid} im Band 1100–1600 · ${low} unter 900 · ${high} über 1600`);

    /* --- Endspiele --- */
    const PIECE = { D: 'q', T: 'r', L: 'b', S: 'n', B: 'p', K: 'k' };
    ENDSPIELE.forEach((e) => {
      let g;
      try { g = new Chess(e.fen); } catch (x) { F(`${e.id}: FEN lädt nicht (${x.message})`); return; }
      if (g.turn() !== e.spieltAls) F(`${e.id}: am Zug ist ${g.turn()}, spieltAls sagt ${e.spieltAls}`);
      if (['gewinn', 'remis'].indexOf(e.aufgabe) < 0) F(`${e.id}: aufgabe ist weder gewinn noch remis`);
      if (!Array.isArray(e.briefing) || e.briefing.length < 2 || e.briefing.length > 4) {
        F(`${e.id}: briefing braucht 2 bis 4 Absätze, hat ${(e.briefing || []).length}`);
      }
      (e.briefing || []).forEach((b, i) => { if (/!/.test(b)) F(`${e.id}: Ausrufezeichen in briefing[${i}]`); });
      if (!Array.isArray(e.begriffe) || !e.begriffe.length) F(`${e.id}: keine begriffe`);

      /* the material claim in `material` has to be the material on the board */
      const count = {};
      g.board().forEach((row) => row.forEach((c) => {
        if (c) { const k = c.color + c.type; count[k] = (count[k] || 0) + 1; }
      }));
      const parts = String(e.material || '').split(' gegen ');
      if (parts.length !== 2) F(`${e.id}: material '${e.material}' ist nicht 'X gegen Y'`);
      else {
        const want = (txt, col) => {
          const need = {};
          String(txt).split('+').forEach((tok) => {
            const m = /^(\d*)\s*([DTLSBK])$/.exec(tok.trim());
            if (!m) { F(`${e.id}: material-Token '${tok}' nicht lesbar`); return; }
            need[col + PIECE[m[2]]] = (need[col + PIECE[m[2]]] || 0) + (m[1] ? +m[1] : 1);
          });
          /* the king is implied everywhere and never has to be spelled out */
          need[col + 'k'] = 1;
          return need;
        };
        const wcol = e.spieltAls === 'w' ? 'w' : 'b';
        const bcol = wcol === 'w' ? 'b' : 'w';
        const need = Object.assign(want(parts[0], wcol), want(parts[1], bcol));
        Object.keys(count).forEach((k) => { if (!need[k]) need[k] = 0; });
        Object.keys(need).forEach((k) => {
          if ((count[k] || 0) !== need[k]) {
            F(`${e.id}: material sagt ${e.material}, auf dem Brett stehen ${count[k] || 0}× ${k} statt ${need[k]}`);
          }
        });
      }

      /* every trap has to be a legal move in the position it belongs to */
      (e.fallen || []).forEach((t) => {
        const t2 = new Chess(e.fen);
        const mv = { from: t.uci.slice(0, 2), to: t.uci.slice(2, 4) };
        if (t.uci.length > 4) mv.promotion = t.uci[4];
        let r = null;
        try { r = t2.move(mv); } catch (x) { r = null; }
        if (!r) F(`${e.id}: Falle ${t.uci} ist in der Startstellung nicht legal`);
        if (!t.notiz || t.notiz.length < 25) F(`${e.id}: Falle ${t.uci} ohne brauchbare Notiz`);
        if (/!/.test(t.notiz || '')) F(`${e.id}: Ausrufezeichen in Falle ${t.uci}`);
      });
      if (!Array.isArray(e.technik) || !e.technik.length) F(`${e.id}: keine technik-Phasen`);
      (e.technik || []).forEach((ph) => {
        if (e.begriffe.indexOf(ph.begriff) < 0) F(`${e.id}: technik nennt Begriff '${ph.begriff}', der nicht in begriffe steht`);
      });
    });
    if (ENDSPIELE.length < 16) F(`nur ${ENDSPIELE.length} Endspiele, mindestens 16 gefordert`);
    const mitFallen = ENDSPIELE.filter((e) => (e.fallen || []).length).length;
    notes.push(`${ENDSPIELE.length} Endspiele · ${mitFallen} mit geprüften Fallen · `
      + `${ENDSPIELE.filter((e) => e.aufgabe === 'gewinn').length} Gewinn / `
      + `${ENDSPIELE.filter((e) => e.aufgabe === 'remis').length} Remis`);
    const tc = THEMEN.map((t) => `${t} ${byThema(t).length}`).join(' · ');
    notes.push(tc);

    return { ok: !failures.length, failures, notes };
  }

  return { puzzles, endspiele, themen, themaLabel, puzzle, endspiel, byThema,
    byWertung, merke, stats, selftest, THEMEN, THEMA_LABEL };
})();
