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

## Blind-Reiter (30.11.2026, eingebaut)
Neuer Reiter «Blind» im Stil der App (dunkel, grüne Karten, Seg-Knöpfe): `app/js/blind-core.js` (reine Logik), `app/js/blind.js` (Oberfläche), Stile am Ende von `css/style.css`, Test `app/tests/blind.test.mjs` (6/6, `node --test tests/blind.test.mjs`). Inhalt: Hell oder dunkel, Feld antippen, Stellung merken, Blindpartie gegen Stockfish (`Engine.setElo`, ab 1320) mit Ansage, Fehlversuchen, Blicken, Kontrollfragen alle 7 Züge und «Hier wurde dein Bild unscharf». Speicher `sc.blind`. Bewusst weniger als im Cockpit: 3 Übungen statt 29 Levels, Umwandlung immer Dame, keine Zug-Tastatur. Vorschau: Eintrag `schach-coach-basis` in `.claude/launch.json` (Port 8751). Nicht eingespielt, nicht committet.
