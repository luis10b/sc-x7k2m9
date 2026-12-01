// Inhalte zu «Matt setzen»: Figuren gegen den König allein und benannte Mattbilder.
// tests/matt-lernen.test.mjs prüft jede Stellung: Die Lösung endet mit Matt und die Zugzahl stimmt.

/** figuren = weisse Figuren neben dem König, grenze = so viele eigene Züge hat man für das Matt. */
export const ARTEN = [
  { id: 'dame', titel: 'Dame', name: 'Matt mit der Dame', figuren: ['q'], grenze: 20, stufe: 'Leicht', kurz: 'Einsperren, König holen, Matt.',
    schritte: ['Stelle die Dame im Abstand eines Springerzugs vor den König. So wird sein Platz kleiner.',
      'Mache ihm nach, bis er am Rand steht. Lass ihm dort immer noch ein Feld, sonst ist es Patt.',
      'Bringe deinen König heran, bis er zwei Felder vor dem gegnerischen König steht.',
      'Setze die Dame direkt vor den König, gedeckt von deinem König. Oder gib Schach auf der Randreihe.'],
    merke: 'Steht der König in der Ecke, zieh nicht näher mit der Dame, sondern mit dem König.' },
  { id: 'zweituerme', titel: 'Zwei Türme', name: 'Matt mit zwei Türmen', figuren: ['r', 'r'], grenze: 20, stufe: 'Leicht', kurz: 'Die Treppe: abwechselnd Reihe um Reihe.',
    schritte: ['Ein Turm sperrt eine Reihe ab. Der König kommt nicht mehr darüber.',
      'Der andere Turm gibt Schach auf der nächsten Reihe. Der König muss zurückweichen.',
      'Wechsle ab, bis der König am Rand steht. Dort ist das nächste Schach Matt.',
      'Greift der König einen Turm an, ziehe diesen weit weg auf derselben Reihe.'],
    merke: 'Dein König braucht dafür gar nicht zu helfen.' },
  { id: 'turm', titel: 'Turm', name: 'Matt mit dem Turm', figuren: ['r'], grenze: 30, stufe: 'Mittel', kurz: 'Den Kasten immer kleiner machen.',
    schritte: ['Der Turm schneidet den König mit einer Reihe oder Linie ab. So entsteht ein Kasten.',
      'Bringe deinen König näher. Er deckt den Turm und nimmt dem Gegner Felder.',
      'Verkleinere den Kasten, sobald der Turm dabei sicher steht.',
      'Stehen sich die Könige gegenüber und ist der Gegner am Rand, setzt das Turmschach matt. Bist du am Zug, mache zuerst einen Wartezug mit dem Turm.'],
    merke: 'Der Turm allein setzt nie matt. Dein König muss mitspielen.' },
  { id: 'zweilaeufer', titel: 'Zwei Läufer', name: 'Matt mit zwei Läufern', figuren: ['b', 'b'], grenze: 40, stufe: 'Schwer', kurz: 'Eine Wand aus zwei Diagonalen.',
    schritte: ['Stelle die Läufer nebeneinander ins Zentrum. Zusammen bilden sie eine Wand.',
      'Bringe deinen König nach vorn und dränge den König Richtung Ecke.',
      'Enge die Wand Schritt für Schritt ein, ohne ein Patt zu bauen.',
      'In der Ecke deckt dein König zwei Fluchtfelder. Dann geben die Läufer nacheinander Schach.'],
    merke: 'Ohne Ecke geht es nicht: Am Rand allein reicht es meist nicht.' },
  { id: 'laeuferspringer', titel: 'Läufer und Springer', name: 'Matt mit Läufer und Springer', figuren: ['b', 'n'], grenze: 50, stufe: 'Sehr schwer', kurz: 'Matt nur in der Ecke in Läuferfarbe.',
    schritte: ['Dränge den König mit allen drei Figuren an den Rand.',
      'Er flieht in die falsche Ecke. Matt geht nur in einer Ecke, die dieselbe Farbe hat wie dein Läufer.',
      'Treibe ihn am Rand entlang zur richtigen Ecke. Der Springer geht dabei in einer W-Form.',
      'In der richtigen Ecke gibt zuerst der Springer oder Läufer Schach, dann folgt das Matt.'],
    merke: 'Selbst starke Spieler üben dieses Matt. Mit dem Tipp-Knopf lernst du den Weg.' },
];

/** Warum manche Figuren nicht reichen. */
export const NICHT_MOEGLICH = 'Ein einzelner Läufer oder Springer kann nicht matt setzen. Auch zwei Springer können das Matt gegen den König allein nicht erzwingen. Solche Stellungen sind Remis.';

/** thema: Gruppe für weitere Aufgaben (lernen/puzzles.json oder live von Lichess). zuege: Lösung als UCI. */
export const MATTBILDER = [
  { id: 'grundreihe', titel: 'Grundreihenmatt', kurz: 'Der König ist hinter den eigenen Bauern gefangen.', thema: 'grundreihe',
    text: 'Die Bauern vor der Rochade nehmen dem König die Fluchtfelder. Ein Turm oder eine Dame auf der letzten Reihe setzt matt.',
    stellungen: [
      { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', zuege: ['d1d8'] },
      { fen: '3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', zuege: ['e2e8', 'd8e8', 'e1e8'] }] },
  { id: 'treppe', titel: 'Treppenmatt', kurz: 'Zwei Türme nehmen zwei Reihen.', thema: null,
    text: 'Ein Turm sperrt die vorletzte Reihe, der andere gibt auf der letzten Reihe Schach.',
    stellungen: [
      { fen: '6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1', zuege: ['b1b8'] },
      { fen: '4k3/8/8/8/8/8/R7/1R4K1 w - - 0 1', zuege: ['a2a7', 'e8d8', 'b1b8'] }] },
  { id: 'ersticktes', titel: 'Ersticktes Matt', kurz: 'Der Springer setzt den eingemauerten König matt.', thema: 'ersticktes',
    text: 'Der König ist von eigenen Figuren umringt. Nur ein Springer kann darüber springen und Schach geben.',
    stellungen: [
      { fen: '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1', zuege: ['h6f7'] },
      { fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1', zuege: ['c4g8', 'f8g8', 'h6f7'] }] },
  { id: 'arabisch', titel: 'Arabisches Matt', kurz: 'Turm und Springer in der Ecke.', thema: 'arabisch',
    text: 'Der Turm steht neben dem König in der Ecke. Der Springer deckt den Turm und das letzte Fluchtfeld.',
    stellungen: [{ fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', zuege: ['a7h7'] }] },
  { id: 'anastasia', titel: 'Anastasias Matt', kurz: 'Springer nimmt die Felder, Turm schlägt die Linie zu.', thema: 'anastasia',
    text: 'Der Springer deckt zwei Fluchtfelder neben dem König, ein Turm gibt auf der Randlinie Schach.',
    stellungen: [
      { fen: '5r2/4Nppk/8/8/8/3R4/5PPP/6K1 w - - 0 1', zuege: ['d3h3'] },
      { fen: '5rk1/5ppp/8/3N3Q/8/3R4/5PPP/6K1 w - - 0 1', zuege: ['d5e7', 'g8h8', 'h5h7', 'h8h7', 'd3h3'] }] },
  { id: 'boden', titel: 'Bodens Matt', kurz: 'Zwei Läufer kreuzen sich.', thema: 'boden',
    text: 'Der König steht zwischen eigenen Figuren. Zwei Läufer auf gekreuzten Diagonalen nehmen alle Felder.',
    stellungen: [{ fen: '2kr4/3p4/8/8/5B2/8/8/5BK1 w - - 0 1', zuege: ['f1a6'] }] },
  { id: 'laeuferpaar', titel: 'Läuferpaar-Matt', kurz: 'Zwei Läufer nebeneinander.', thema: 'laeuferpaar',
    text: 'Die Läufer sperren zwei Diagonalen direkt nebeneinander. Der König in der Ecke hat keinen Ausweg.',
    stellungen: [{ fen: '7k/7p/8/8/2B5/8/8/2B3K1 w - - 0 1', zuege: ['c1b2'] }] },
  { id: 'taubenschwanz', titel: 'Taubenschwanzmatt', kurz: 'Die Dame schräg vor dem König.', thema: 'taubenschwanz',
    text: 'Die gedeckte Dame steht schräg neben dem König. Die zwei Felder, die sie nicht erreicht, sind von eigenen Figuren besetzt.',
    stellungen: [{ fen: '8/5r2/5kp1/8/3P4/8/4Q3/6K1 w - - 0 1', zuege: ['e2e5'] }] },
  { id: 'epauletten', titel: 'Epaulettenmatt', kurz: 'Zwei eigene Figuren wie Schulterklappen.', thema: null,
    text: 'Links und rechts vom König stehen eigene Figuren. Die Dame setzt zwei Felder davor matt.',
    stellungen: [{ fen: '3rkr2/8/8/8/6Q1/8/8/6K1 w - - 0 1', zuege: ['g4e6'] }] },
  { id: 'damiano', titel: 'Damianos Matt', kurz: 'Dame, gedeckt von einem Bauern.', thema: null,
    text: 'Ein weit vorgerückter Bauer deckt die Dame direkt vor dem König.',
    stellungen: [{ fen: '5rk1/5pp1/6P1/7Q/8/8/8/6K1 w - - 0 1', zuege: ['h5h7'] }] },
  { id: 'oper', titel: 'Opernmatt', kurz: 'Turm auf der Grundreihe, gedeckt vom Läufer.', thema: null,
    text: 'Paul Morphy gewann so eine berühmte Partie in der Pariser Oper: Der Läufer deckt den Turm auf der letzten Reihe.',
    stellungen: [{ fen: '4k3/5p2/8/6B1/8/8/8/3R2K1 w - - 0 1', zuege: ['d1d8'] }] },
  { id: 'haken', titel: 'Hakenmatt', kurz: 'Turm, Springer und Bauer greifen ineinander.', thema: 'haken', text: 'Der Bauer deckt den Springer, der Springer deckt den Turm. Zusammen nehmen sie dem König jedes Feld.',
    stellungen: [{ fen: '5k2/5pp1/5N2/6P1/8/8/8/4R1K1 w - - 0 1', zuege: ['e1e8'] }] },
  { id: 'schaefer', titel: 'Schäfermatt', kurz: 'Matt in vier Zügen auf f7.', thema: null,
    text: 'Dame und Läufer zielen auf f7. Als Schwarz wehrst du es mit g6 oder De7 ab, bevor der Springer nach f6 geht.',
    stellungen: [{ fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', zuege: ['h5f7'] }] },
  { id: 'narren', titel: 'Narrenmatt', kurz: 'Das kürzeste Matt der Welt.', thema: null,
    text: 'Zieht Weiss f3 und g4, steht der König offen. Schwarz setzt im zweiten Zug matt.',
    stellungen: [{ fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', zuege: ['d8h4'] }] },
];

/** Alle Mattbild-Aufgaben als flache Liste mit Id «<bild>-<nummer>» und Zugzahl. */
export const mattAufgaben = () => MATTBILDER.flatMap(b => b.stellungen.map((s, i) => ({
  id: `${b.id}-${i + 1}`, bild: b.id, nr: i + 1, titel: b.titel, fen: s.fen, zuege: s.zuege, n: Math.ceil(s.zuege.length / 2), ziel: `Matt in ${Math.ceil(s.zuege.length / 2)}`,
})));
