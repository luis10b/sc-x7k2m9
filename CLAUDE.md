# Schach-Coach: Projektanleitung für Claude Code

## Wer arbeitet daran
- **Luis** (Schweiz, Deutsch) und **Justin** arbeiten gemeinsam an diesem Repo. Beide bauen die Basis-App aus.
- Sprache: Deutsch (Oberfläche, Kommentare, Commit-Texte). Die App gibt es auch auf Französisch: Zu jedem neuen sichtbaren
  Text gehört ein Eintrag in `app/js/sprache-fr.js` (der Test prüft die Lerninhalte). Antworten kurz halten. Beim Erklären lieber ein Beispiel
  Schritt für Schritt als lange Theorie.
- Beide sind Schüler und lernen dabei. Erkläre Änderungen kurz und verständlich.

## Ziel
Eine Handy-Web-App für **alle** Schach-Spieler: Benutzername eingeben (Chess.com), Partien werden im
Browser mit Stockfish analysiert, und die App baut einen Trainingsplan, der zu Rating, eigenen Fehlern, Puzzle-Schwächen
und Zeitbudget des Spielers passt. Ohne Konto bleiben alle Daten im `localStorage` des Geräts. Für das freiwillige Konto
(Abgleich, Freunde, Online-Partien, Benachrichtigungen) gibt es Supabase im Gratis-Plan.

## Aufbau
- `app/` ist die Basis-App (hier wird gearbeitet). Details stehen in `README.md`.
  - `main` ist der gemeinsame Stand und online: <https://luis10b.github.io/sc-x7k2m9/app/>
  - `js/heute*.js` Seite «Heute», `js/lernen*.js` + `lernen/` Reiter «Lernen», `js/blind*.js` + `blind/` Reiter «Blind»
  - `js/spiel*.js` Reiter «Spielen»: gegen Bots oder zu zweit
  - `js/partien*.js` Reiter «Analyse»: alle letzten Partien jedes Zeitformats (Partien, Fehler)
  - `js/doppel*.js` Doppelgänger: Bot, der aus Chess.com-Partien lernt, wie jemand spielt (bleibt auf dem Gerät)
  - `js/modi.js` mit `fehler-core`, `sturm-core`, `raten-core`: «Deine Fehler», «Puzzle-Sturm», «Wertung raten»
  - `js/online*.js` Konto, Freunde, Herausforderungen, Online-Partie; `js/abgleich*.js` Daten zwischen Geräten;
    `js/push.js` + `sw.js` Benachrichtigungen
  - `js/duell*.js` Puzzle-Duell gegen Freunde (Puzzles mit Wertung 1300 bis 1800 in `lernen/duell.json`)
  - Reiter «Freunde» (in `js/online.js`): Freunde der App mit Rangliste (Server-Funktion `rangliste`); `js/bild.js` Profilbild
  - Partie-Analyse: `js/spiel-analyse.js` Ansicht, `js/review-core.js` Zugarten und Erklärungen, `js/eroeffnungen.js` Buch
  - `js/analyse-reihe.js` Warteschlange der Analyse (mehrere Engines, zwei Durchgänge: erst alle Stellungen schnell, dann nur die wichtigen genauer), Stockfish 19 Lite
  - `js/analyze.js` Fehlererkennung und Muster, `js/plan.js` Stufen und Wochenplan (beide reine Logik, mit Tests)
  - `js/sources.js` Chess.com, `js/engine.js` Stockfish-Worker, `js/main.js` Oberfläche, `js/store.js` Speicher
  - `vendor/` chess.js und Stockfish.js lokal, nicht verändern
- `index.html` im Hauptordner leitet nur auf `app/` weiter.
- `web/` ist die Laptop-Fassung (<https://luis10b.github.io/sc-x7k2m9/web/>): kein eigener Code, nur `index.html` und
  `web.css`. Änderungen in `app/` gelten für beide. Leiste und Startbildschirm in beiden `index.html` gleich halten.
- Gescrollt wird in `#seite`, nicht im Dokument: `nachOben()` aus `js/seite.js` statt `window.scrollTo`.
- `supabase/` Datenbank (SQL-Migrationen) und Funktion `benachrichtige`. Änderungen an der Datenbank immer als neue
  Datei in `supabase/migrations/` ablegen. **Eine neue Datei ändert den Server noch nicht:** Sie muss eingespielt werden (Zugang hat Luis),
  sonst funktioniert das Feature online nicht. Beim Mergen kurz Bescheid sagen. Eingespielt: `grundlage`, `blind`, `duell`, `duell_rennen`, `profilbild_rangliste`, `sturm_flamme`, `sturm_flamme_rechte`. Neue Tabellen, die eine Funktion liest, brauchen `grant … to service_role`. Neue Schlüssel unter `sc.*`, die nur auf einem Gerät gelten sollen, in
  `NUR_HIER` (`js/abgleich-core.js`) eintragen, sonst werden sie hochgeladen.
- «Matt setzen» gegen den König allein: Es verteidigt die Lichess-Endspieltafel, ohne Netz eine einfache Verteidigung.
  Neue Mattbilder in `js/lernen-matt-daten.js`; der Test prüft, dass jedes Matt erzwungen ist.
- Puzzles (Lernen und Blind) stammen von Lichess und werden wie dort bewertet: Zug der Lösung oder sofortiges Matt.

## Regeln für die Arbeit
1. Kleine, klare Schritte. Eine Änderung pro Commit mit verständlicher Nachricht.
2. Vor jedem Push: `node --test app/tests/*.test.mjs` muss grün sein. Neue Logik bekommt einen Test.
3. Teamarbeit: immer nach dem Abschnitt «Zusammenarbeit» unten. Nicht direkt auf `main` pushen.
4. UI immer im Handy-Format (Breite ca. 390 px) und auf `web/` (ca. 1366 px) testen, ohne Fehler in der Konsole.
5. Keine Tokens, Passwörter oder persönliche Daten ins Repo. Das Repo ist **öffentlich**.
   Der Supabase-«Publishable Key» ist öffentlich und darf drin sein; `sb_secret_…`-Schlüssel und das
   Datenbank-Passwort nie. Jede neue Tabelle braucht Row Level Security.
6. Nur gratis Dienste (Chess.com-API, Lichess-API, Stockfish im Browser). Nichts hinzufügen, das Geld kostet.
   Keine Lichess-Konten, -Anmeldungen oder -Links in der Oberfläche; Lichess wird nur im Hintergrund gebraucht
   (Puzzle-Nachschub, Endspieltafel, «Wertung raten»).
7. Lizenz: Stockfish.js ist GPLv3. Das Projekt muss GPL-kompatibel bleiben.

## Zusammenarbeit (gilt für beide Claude)
`main` ist der einzige gemeinsame Stand und sofort online. So kommt Neues hinein:

1. Neusten Stand holen: `git switch main`, dann `git pull --prune`
2. Eigener Branch pro Aufgabe: `git switch -c <name>`
3. Kleine Commits mit deutscher Nachricht
4. Tests (`node --test app/tests/*.test.mjs`) und UI bei 390 px prüfen
5. Vor dem Mergen: `git fetch`, `git merge origin/main`, bei Änderungen nochmal testen
6. `git push -u origin <name>`, dann `gh pr create --base main`
7. Wenn der Nutzer zustimmt: `gh pr merge --merge --delete-branch`
8. Webseite kurz prüfen (1 bis 2 Minuten nach dem Mergen): <https://luis10b.github.io/sc-x7k2m9/app/>

Arbeit des anderen nie überschreiben (kein `push --force`). Bei Konflikten beide Seiten erhalten, sonst nachfragen.

## Fehlerstufen (wie Lichess)
Verlust an Gewinnchance: Inaccuracy ab 5, Mistake ab 10, Blunder ab 15 Prozentpunkte. Im Training nur Mistakes und
Blunders besprechen.

Engine-Werte vorher mal `SKALA` (`js/analyze.js`), an Lichess geeicht. Wer Stufen oder `SKALA` ändert, erhöht `BEWERTUNG`.

## Offene Punkte
- Live-Test auf dem Handy fehlt noch.
- Online: Test mit zwei echten Konten und echten Benachrichtigungen fehlt; «Passwort vergessen» gibt es nicht.
- «Alle Daten löschen» meldet ab, löscht aber das Konto auf dem Server nicht.
- Brillante Züge (!!) und gute Züge erkennen und anzeigen.
- Ideen: Eröffnungs-Training, Verlauf über Wochen, Export/Import, Englisch.
