# Schach-Coach

Eine Handy-App (Web-App), die Schach-Partien analysiert und jedem Spieler einen **eigenen Trainingsplan** baut.
Training und Analyse laufen im Browser. Nur für das **freiwillige Konto** (gleiche Daten auf Handy und Laptop, Freunde,
Online-Partien, Benachrichtigungen) gibt es einen gratis Server bei Supabase.

## Aufbau dieses Repos

| Ordner | Inhalt |
| --- | --- |
| `app/` | **Die allgemeine Basis-App für alle Spieler** (hier arbeiten wir weiter) |
| `web/` | Dieselbe App für den Laptop |
| `supabase/` | Datenbank und Server-Funktion für Konto, Freunde, Online-Partien |
| `index.html` im Hauptordner | Leitet nur auf `app/` weiter |

## Was die Basis-App macht

1. **Start:** «Konto erstellen» (Konto und Schach-Accounts in einem Formular), «Anmelden» oder «Ohne Konto starten».
   Man gibt einen oder mehrere Chess.com-Benutzernamen ein (öffentliche API, kein Passwort) und wählt das
   Zeitformat (ohne Auswahl Schnellschach). Optional Lichess-Name und
   Lichess-Anmeldung (nur Lesezugriff auf Puzzle-Statistik, `puzzle:read`) oder ein eigener Token.
2. **Partien laden:** neueste Partien von Chess.com (und Lichess), mehrere Accounts möglich.
3. **Analyse im Browser:** Stockfish 17.1 (WASM, Lite) bewertet jede Stellung. Fehler werden nach Verlust an Gewinnchance
   eingeteilt (Inaccuracy ab 10, Mistake ab 20, Blunder ab 30 Prozentpunkte) und in Muster eingeordnet
   (Figur eingestellt, Gabel zugelassen, Matt zugelassen, Schach übersehen, Gewinnzug verpasst).
4. **Plan nach Mass:** Wochenplan mit Tagesaufgaben, angepasst an
   - die **Stufe** (Rating: Einsteiger, Aufbau, Fortgeschritten, Stark),
   - die **eigenen häufigsten Fehler** (Wochenthema + passende Lichess-Puzzle-Themen),
   - die **schwächsten Puzzle-Themen** (wenn Lichess verbunden),
   - das **Zeitbudget pro Tag** (30 bis 120 Minuten),
   - die Regel «nach 2 Niederlagen in Folge Pause».
5. Anzeige in diesen Reitern (am Handy über den Bogen am Strich unten, am Laptop im Dock unten):
   - **Home:** Aufgaben des Tages (direkt anklickbar, die meisten haken sich selbst ab) mit Wochenübersicht, Rating
     (Durchschnitt aller Accounts) und Kennzahlen der letzten 7 Tage, Trainingsstand
   - **Spielen:** gegen sechs Bots, einen Doppelgänger (spielt wie ein bestimmter Chess.com-Spieler) oder zu
     zweit; dazu «Puzzle-Sturm», «Deine Fehler», «Wertung raten»
   - **Analyse:** deine letzten Partien in jedem Zeitformat, antippen für die Partie-Analyse; daneben deine Fehler
   - **Lernen:** sechs Bereiche: Matt setzen (gegen den König allein und Mattbilder), Taktik, Eröffnungen, Mittelspiel,
     Endspiel und Puzzles nach Thema
   - **Blind** (unter «Lernen»): Schach ohne Brett (Kurs mit 64 Schritten, Leiter mit 29 Levels, freie Blindpartie)
   - **Freunde:** mit Konto Freunde hinzufügen, herausfordern und in der App gegeneinander spielen (mit Uhr, Remis,
     Aufgeben, danach Analyse), Puzzle-Duell und Rangliste
   - **Profil:** drei Zeilen: «Konto» (Anmeldung, Name, Schach-Accounts), «Statistik» und «Einstellungen»

Ohne Konto liegen alle Daten nur im `localStorage` des Geräts. Mit Konto werden sie zusätzlich auf dem Server
gespeichert und zwischen den Geräten abgeglichen. Der Lichess-Token wird **nie** hochgeladen.

## Konto, Freunde und Benachrichtigungen

- **Konto** (Profil → Konto): E-Mail, Passwort und ein Benutzername, unter dem Freunde dich finden. «Passwort vergessen»
  gibt es noch nicht. Nicht für Kinder unter 13 Jahren gedacht.
- **Benachrichtigungen** (Reiter Freunde, pro Gerät einmal erlauben): bei Freundschaftsanfrage, Herausforderung,
  Annahme und wenn du am Zug bist. Auf dem iPhone nur in der App vom Home-Bildschirm (ab iOS 16.4).
- **Server:** Supabase, Gratis-Plan. Er pausiert nach einer Woche ohne Nutzung und lässt sich auf supabase.com wieder
  starten. Der «Publishable Key» in `app/js/online-api.js` ist absichtlich öffentlich: Wer was sehen und ändern darf,
  regelt die Datenbank (Row Level Security). Geheime Schlüssel und das Datenbank-Passwort gehören **nie** ins Repo.
- Neu aufsetzen: SQL aus `supabase/migrations/` ausführen, `supabase/functions/benachrichtige` veröffentlichen
  (JWT-Prüfung aus, die Funktion prüft selbst) und unter Authentication «Confirm email» ausschalten.

## Lokal starten

```bash
cd app
python3 -m http.server 8000      # dann http://localhost:8000 öffnen
node --test tests/*.test.mjs     # alle Tests (Node 22+)
```

Es braucht keinen Build-Schritt. Die Seite besteht aus ES-Modulen.
Online (GitHub Pages, Stand von `main`):

- Handy: <https://luis10b.github.io/sc-x7k2m9/app/>
- Laptop: <https://luis10b.github.io/sc-x7k2m9/web/> (gleiche App, für breite Bildschirme angeordnet; ohne Konto bleiben
  die Daten je Gerät). Als installierte App lässt sich die Titelleiste oben mit dem kleinen Pfeil ausblenden.

## Dateien in `app/`

| Datei | Aufgabe |
| --- | --- |
| `index.html`, `css/style.css` | Gerüst und Design |
| `js/main.js` | Oberfläche, Ablauf (Laden → Analysieren → Anzeigen) |
| `js/sources.js` | Chess.com- und Lichess-Anbindung, Lichess-Anmeldung (OAuth mit PKCE) |
| `js/engine.js` | Stockfish als Web Worker |
| `js/analyze.js` | Fehlererkennung und Muster (reine Logik) |
| `js/plan.js` | Stufen, Wochenplan, Puzzle-Themen (reine Logik) |
| `js/store.js` | Speicherung im Browser |
| `js/heute.js`, `js/heute-plan.js`, `js/heute-core.js` | Seite «Heute»: Anzeige; Aufgaben und Statistik, 5-Tage-Runden (reine Logik) |
| `js/lernen*.js`, `lernen/` | Reiter «Lernen» und seine Daten |
| `js/mattuebung*.js` | Üben gegen den König allein: Oberfläche; Stellungen und Regeln (getestet) |
| `js/blind*.js`, `blind/` | Reiter «Blind» (Schach ohne Brett); «Puzzle blind» und «Matt in 2» nutzen `lernen/puzzles.json` |
| `js/blind-brett.js` | Brett und Figuren für alle Übungen |
| `js/brett-zug.js`, `js/brett-logik.js` | Bedienung wie bei Chess.com: Ziehen, Premoves, Umwandlung (Logik getestet) |
| `js/spiel-analyse.js`, `js/review-core.js` | Partie-Analyse: Ansicht; Zugarten, Genauigkeit und Erklärungen (getestet) |
| `js/online.js`, `js/online-spiel-core.js` | Konto, Freunde, Herausforderungen, Online-Partie: Oberfläche; Regeln und Uhr (getestet) |
| `js/online-api.js` | Verbindung zu Supabase (getestet) |
| `js/sprache*.js` | Deutsch/Französisch: Wörterbuch, Übersetzen beim Anzeigen (getestet), Umschalter «DE \| FR» |
| `js/online-blind.js` | Blind gegen Freunde: Ansage und Eingaben «Liste», «Brett», «Tasten» |
| `js/abgleich.js`, `js/abgleich-core.js` | Daten zwischen den Geräten abgleichen (Regeln getestet) |
| `js/push.js`, `sw.js` | Benachrichtigungen anmelden; Service Worker, der sie anzeigt |
| `js/lichess-puzzle.js` | Puzzles live von Lichess (ohne Netz die gespeicherten) und Endspieltafel |
| `js/spiel*.js` | Spielen: Regeln, Bots, Uhr und Wertung (`spiel-core.js`, getestet), Oberfläche, Analyse danach |
| `js/seite.js` | Seitenaufbau: gescrollt wird in `#seite`; Dauer des Startbildschirms |
| `../web/` | Laptop-Fassung: eigene Seite und `web.css`, der ganze Code kommt aus `app/` |
| `js/matt.js` | Mattsuche für die Endspiel-Übungen: auch andere richtige Wege zum Matt zählen |
| `icon.svg`, `icon-*.png` | App-Icon (Vorlage als SVG, PNGs in 180, 192 und 512 px) |
| `vendor/` | chess.js (BSD) und Stockfish.js 17.1 (GPLv3), lokal eingebunden |
| `tests/` | Tests ohne Browser |
| `../supabase/` | Datenbank (SQL) und Funktion `benachrichtige` |

## Bekannte Grenzen (ehrlich)

- Chess.com ist am PC im Browser live getestet. **Noch nicht live getestet:** die Lichess-Anmeldung (OAuth), die
  Puzzle-Statistik, die App auf einem echten Handy, Partien zwischen zwei echten Konten und echte Benachrichtigungen.
- Der Server prüft, wer am Zug ist und die Uhr, aber nicht die Schachregeln. Die prüft die App beider Spieler.
- Bekannte Fehler stehen in `CLAUDE.md` unter «Offene Punkte».
- Die Analyse läuft mit einem Thread (GitHub Pages erlaubt keine Spezial-Header). 10 Partien dauern etwa eine Minute.
- Nur Standard-Schach. Partien ohne Zug-Daten werden übersprungen.
- Der Plan ist regelbasiert. Die Texte zu den Stufen sind ein Anfang und sollten mit echten Spielern verbessert werden.

## Ideen für die nächsten Schritte

- Eröffnungs-Training aus den eigenen Partien (welche Eröffnung läuft schlecht?).
- Fortschritt über Wochen (Rating-Verlauf, Fehler pro Partie als Kurve).
- Tägliche Trainings-Erinnerung per Benachrichtigung; Widget (braucht eine Native-App).
- «Passwort vergessen» (braucht einen eigenen E-Mail-Versand).
- Mehrsprachig (Deutsch/Englisch), mehr Stufen, Zeitmodus-Auswahl (Blitz/Rapid).
- Daten-Export und Import als Datei, damit man das Gerät wechseln kann.

## Lizenz

Stockfish.js steht unter **GPLv3**. Darum muss dieses Projekt, wenn es veröffentlicht wird, ebenfalls GPLv3-kompatibel
sein. Siehe `app/vendor/stockfish.COPYING.txt`. chess.js steht unter BSD-2.
