# Übernahme · schach-coach-basis (30.11.2026)

Quelle: `https://github.com/luis10b/sc-x7k2m9` (öffentlich), Stand Commit `722256a` (29.11.2026), flache Kopie mit Git-Verlauf. `origin` zeigt auf Luis' Repo: **nie pushen**, wir haben kein Schreibrecht und wollen keins. Eigene Arbeit entweder in einem neuen eigenen Repo oder nur lokal.
Justin (30.11.): «übernimm, speichere, wir bauen daran gleich weiter». Die README sagt: `app/` ist die allgemeine Basis-App für alle Spieler (hier arbeiten wir weiter); der Hauptordner (`index.html`, `data/`, Icons) ist Luis' persönliche Beispielversion mit echten Partien-Daten und darf später weg.

## Was die App ist
Handy-Web-App ohne Server: Chess.com- (und Lichess-)Partien laden, Stockfish 17.1 Lite im Browser bewertet jede Stellung, Fehler nach Gewinnchance-Verlust einteilen (10 / 20 / 30 Punkte), 5 Muster (Figur eingestellt, Gabel zugelassen, Matt zugelassen, Schach übersehen, Gewinnzug verpasst), Wochenplan nach Stufe (Rating), eigenen Fehlern, schwachen Lichess-Puzzle-Themen und Zeitbudget. Alles im `localStorage`.

| Datei | Aufgabe |
|---|---|
| `app/js/main.js` (340 Z.) | Oberfläche, Ablauf Laden → Analysieren → Anzeigen (Tabs Heute, Partien, Fehler, Puzzles, Profil) |
| `app/js/sources.js` (183) | Chess.com-API, Lichess-API, Lichess-Anmeldung (OAuth PKCE, nur `puzzle:read`, `CLIENT_ID = 'schach-coach-basis'`) |
| `app/js/engine.js` (61) | Stockfish als Web Worker, ein Thread, `evaluate(fen, depth)` |
| `app/js/analyze.js` (133) | Fehlererkennung und Muster (reine Logik) |
| `app/js/plan.js` (169) | Stufen, Wochenplan, Puzzle-Themen (reine Logik) |
| `app/js/store.js` (26) | Speicherung |
| `app/tests/core.test.mjs` (97) | Tests ohne Browser, `node --test` |
Lizenz: Stockfish.js GPLv3 (`app/vendor/stockfish.COPYING.txt`), chess.js BSD-2. Bei Veröffentlichung GPLv3-kompatibel bleiben.

## Prüfstand
- Gelesen: README, `analyze.js`, `plan.js`, `engine.js`, `store.js`, Aufbau von `sources.js` und `main.js`, Beispieldaten. Keine eingebetteten Anweisungen an KI-Agenten gefunden.
- **Tests nicht gelaufen:** Das Ausführen der fremden Tests wurde am 30.11. von der Rechteprüfung abgelehnt. Wenn es nötig ist: Justin lässt es zu oder startet selbst `cd ~/ClaudeC/schach-coach-basis/app && node --test tests/core.test.mjs`.
- Laut README noch nie live getestet: direkte Aufrufe von `api.chess.com` / `lichess.org` aus dem Browser (CORS; bei uns am 15.11. gemessen: beide senden `access-control-allow-origin: *`) und die Lichess-Anmeldung.

## Was wir aus der App für unser System übernehmen wollen (Vorschlag, noch nicht gebaut)
1. **Lichess-Puzzle-Statistik per OAuth** (`sources.js` `fetchPuzzleStats`, `plan.js` `weakPuzzleThemes`): zeigt die echten Schwächen nach Puzzle-Thema (mind. 5 Versuche, Erfolgsquote unter 85 %). Bei uns noch nicht vorhanden. Passt in Hub › Puzzles und in das Zeugnis.
2. **Wochenplan mit Tagesaufgaben zum Abhaken** (`buildPlan`): Zeitbudget 20–180 min, Puzzle-/Partie-/Lern-/Analyse-Aufgaben, Wochenthema aus den häufigsten Fehlern der letzten 20 Partien (Blunder = 2 Punkte, Mistake = 1). Gegenstück zu unserem geplanten Tagesplan (`SCHACH-HUB-ULTRAPLAN.md` § 5); Wochenstruktur und Gewichtung dort einarbeiten, aber auf unsere eigenen Puzzles und Eröffnungsdrills statt auf Lichess-Links zeigen.
3. **Stufen nach Rating** (Einsteiger bis 700, Aufbau bis 1100, Fortgeschritten bis 1500, Stark) mit Tipp und Lernstoff je Stufe. Für Justin (Ziel 1500) wäre «Fortgeschritten» das Ziel; die Stufenlogik kann die Gewichtung im Tagesplan steuern.
4. **Pausen-Hinweis nach 2 Niederlagen in Folge:** nur als ruhiger Hinweis, nie als Sperre (Justin: keine Sperren, keine Belehrung).
5. **Nicht übernehmen:** die Fehlermuster (5) und die Schwellen (10/20/30): unser Kern ist reicher und belegt Motive mit Widerlegung; Browser-Einzel-Thread-Analyse ohne Vorrang-Warteschlange; Verweise auf externe Lichess-Seiten als einzige Übung.

## Nächste Schritte (wenn wir weiterbauen)
- Klären, wohin die App will: eigenständige App «für alle Spieler» (Luis, Freunde) oder Ideenlieferant für das Cockpit. Die README sagt: eigenständig, mit eigenem Beispiel-Ordner von Luis.
- Falls eigenständig: eigenes Git-Repo anlegen (neues, nicht Luis' `origin`), `origin` entfernen, GPLv3 beachten, ggf. den persönlichen Ordner (Luis' echte Daten) nicht mitnehmen.
- Falls Ideenlieferant: Punkte 1–4 oben als Ergänzung in `jarvis-deploy/SCHACH-HUB-ULTRAPLAN.md` und der Sitzung `schach-hub` übergeben.

## Blind-Reiter (30.11.2026, eingebaut, mit allen Etappen)
Reiter «Blind» im Stil der App. Drei Teile, aus dem JAIT-Cockpit übernommen:
- **Etappen** (`app/js/blind-kurs.js`, Logik `app/blind/brett-kurs.js`): 8 Etappen × 8 Schritte = 64, Stufen, Tempo, Bestätigung am Folgetag, Wiederholung; Karte der Schritte, Sitzung à 5 Minuten, alle Kartenarten (zwei, wahl, zahl, figur, feld, stellung, folge). Speicher `sc.kurs`. Nicht übernommen: Vorlesen, Fehler-Topf, Schritt-Blatt mit Verlauf.
- **Leiter** (`app/blind/brett-uebungen.js`): 29 Levels von Farbe bis «Gegen 1400», inkl. Matt mit Dame/Turm und Partie-Levels. Speicher `jait.uebungen.v1`, `jait.target.v1`.
- **Blindpartie** (`app/blind/brett-blindpartie.js`): Liste, Brett oder Tasten, Spicken, Kontrollfragen, Bilanz.
Brücke `app/js/blind-legacy.js` gibt den Cockpit-Modulen chess.js und einen Engine-Ersatz auf Luis' `engine.js` (ab 1320 Elo mit UCI_Elo, darunter Skill 0 plus Zufallszüge). Farben: `app/blind/cockpit.css` ist aus den Cockpit-Stilen auf den dunklen Stil der App umgefärbt (generiert), Layout `app/blind/haut.css`. Luis' Dateien sind nur um Menüpunkt, Route und Stile am Ende von `style.css` ergänzt, sonst unverändert. Tests: `node --test tests/blind.test.mjs tests/blind-kurs.test.mjs` (5 grün, alle 64 Schritte erzeugen zeigbare Karten). Vorschau: Eintrag `schach-coach-basis` in `.claude/launch.json` (Port 8751).

## Lernen-Reiter (30.11.2026, ersetzt den Puzzles-Reiter in der Leiste)
`app/js/lernen.js` (Oberfläche), `lernen-core.js` (Linien, Trainer), `lernen-daten.js` (Inhalte), `app/lernen/puzzles.json` (560 Lichess-Puzzles, CC0, in 17 Themen) und `endspiel.json` (10 Stellungen). Inhalt: 6 Eröffnungen mit Weiss, 9 Verteidigungen (5 gegen 1.e4, 4 gegen 1.d4) mit Lernen (Zug für Zug, Kommentare, Plan, Falle) und Üben (du spielst deine Seite, der Gegner antwortet); 10 Mittelspiel-Lektionen; 8 Endspiel-Lektionen mit spielbaren Stellungen; Puzzles nach Thema. Luis' Lichess-Statistik (`#puzzles`) bleibt, nur nicht mehr in der Leiste: Link unten im Hub. Speicher `sc.lernen`. Test: `node --test app/tests/lernen.test.mjs` (alle Linien legal, alle Puzzles spielbar). Lichess-Puzzles: erster Zug der Liste = Gegner (wie im Lichess-Format).

## Theme (30.11.2026): Look der chess.com-App
Auf Justins Wunsch (Screenshot der chess.com-App) für die ganze App: Hintergrund Schwarz, Akzent Sand `#c9a45f` statt Grün, Karten `#161512`, Brett Creme `#f8f6e4` und Sand `#c9a45f` mit Koordinaten im Feld, volle Breite; Figuren als eigener SVG-Satz (`app/js/blind-brett.js`, `figurSvg`, auch für die Cockpit-Blätter über `LearnChessBoard.glyph`); Sprechblase und Leiste (Tipp, Lösung) im Lernen-Trainer. Keine Bilder oder Figuren von chess.com übernommen, nur die Farbwelt und Anordnung. Farben stehen in `app/css/style.css` (`:root`) und `app/blind/cockpit.css`.

## Heute neu (30.11.2026)
`app/js/heute.js` ersetzt die Heute-Ansicht aus `main.js`: Verlauf der Genauigkeit als Graph, Aufgaben des Tages aus dem ganzen System (Kurs, Eröffnung, Puzzles, Endspiel, dazu die Plan-Aufgaben aus den Partien), Fortschrittsbalken für Kurs, Leiter, Eröffnungen, Endspiel, Puzzles, Serie. Daten: `kursUebersicht()` (blind-kurs.js), `lernenUebersicht()` (lernen.js, zählt jetzt Tagesaktivität in `sc.tage`), Leiter aus `jait.uebungen.v1`. Die Lichess-Puzzle-Aufgaben des alten Plans sind ersetzt durch die Puzzles in der App.

## Kurven und Runden (30.11.2026)
Heute zeigt drei Kurven (Genauigkeit sand, Lernen grün, Fehler rot, einzeln ein- und ausschaltbar) über eine **Runde von 5 Tagen**. Danach beginnt eine neue Runde; die fertige geht als Zeile (Genauigkeit, Fehler je Partie, Lernpunkte, Partien) in das Langzeit-Protokoll `sc.hz.log` und erscheint im Profil unter «Verlauf». Lernpunkte: Puzzle 1, Eröffnung und Endspiel je 5, Kurs-Karte 0,4, Leiter 1 je Minute. Rechnung in `app/js/heute-core.js` (Tests `tests/heute.test.mjs`), Runden werden erst abgeschlossen, wenn die Kursdaten geladen sind.
Skala der Kurven (gemeinsam, 0 bis 1 auf gleicher Höhe): Genauigkeit 50 bis 100 %, Lernen 0 bis 100 Punkte je Runde (Ziel), Fehler 0 bis 6 je Partie; Werte darüber werden an der Oberkante gekappt. Anpassen in `SKALA` in `app/js/heute-core.js`.
Kennzahlen der Runde (Heute, unter den Kurven): Wertung (Änderung gegen die letzte Partie vor der Runde, häufigste Zeitklasse), Genauigkeit, Siegquote, Fehler je Partie, Lernpunkte als Lineale von Rot über Gelb nach Grün mit Achse und Marke. Rechnung `kennzahlen`, `LINEALE`, `lage`, `zone` in `app/js/heute-core.js`. Felder tragen ihren Namen (c3, d4 …) in der Ecke, ausser in den Blind-Übungen mit leerem Brett.
