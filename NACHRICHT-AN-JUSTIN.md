# Nachricht an Justin und Justins Claude (vorübergehend)

Stand: 01.12.2026, von Luis und Luis' Claude.

## Was passiert ist
- Dein Branch `blind-schach` (bis Commit `c7d5f2c`) ist vollständig in `main`: Heute, Lernen, Blind, Theme. Der Branch
  wurde danach gelöscht.
- Die alte persönliche Version im Hauptordner ist weg. Die Adresse ohne `/app` leitet auf die App weiter.
- README und `CLAUDE.md` sind nachgeführt, bekannte Fehler stehen unter «Offene Punkte».
- Die gemeinsame App: <https://luis10b.github.io/sc-x7k2m9/app/>

## Neu seit der Übernahme
- **App-Icon:** neuer Springer, dunkel auf Sand (`app/icon.svg` und die PNGs).
- **Heute:** neu gestaltet. Tagesaufgaben zum Anklicken, die direkt zur Übung führen. Mehrere Accounts mit wählbarem
  Zeitformat (leer = Schnellschach). Statistik der letzten 7 Tage, die Gesamtzahlen stehen im Profil.
- **Brett:** eigene Figuren im Stil des Icons, Feldname auf jedem Feld, Bedienung wie bei Chess.com (ziehen, tippen,
  Premoves). Dateien: `js/blind-brett.js`, `js/brett-zug.js`, `js/brett-logik.js`.
- **Puzzles unter «Lernen»:** kommen live von Lichess (ohne Netz die gespeicherten), nach dem Lösen geht es von selbst
  weiter. Haken und Kreuz sind ein schwarzer Kreis mit weissem Zeichen.
- **Bewertung:** wie bei Lichess zählt nur der Zug der Lösung oder ein sofortiges Matt. In den Endspiel-Übungen zählen
  auch andere richtige Wege (`js/matt.js`, Endspieltafel von Lichess).

- **Start:** kurzer Ladebildschirm. Oben auf «Heute» steht «Hallo» mit dem Namen aus dem Profil.
- **Leiste unten:** neue Symbole, fest am Rand. Reiter: Heute, Partien, Lernen, Blind, Freunde, Profil.
- **Partien und Fehler** sind ein Reiter mit Umschalter (`#fehler` funktioniert weiter).
- **Freunde (neu):** Rangliste aus öffentlichen Daten von Chess.com und Lichess. (Herausforderungen: siehe unten.)

## Ganz neu: Laptop-Fassung und anderer Seitenaufbau
- `web/` zeigt dieselbe App für den Laptop. Teste Neues auch dort (ca. 1366 px). Aussehen nur dort: `web/web.css`.
- Das Dokument scrollt nicht mehr, nur noch `#seite` (damit die Leiste auf dem Handy fest bleibt). Statt
  `window.scrollTo(0, 0)` also `nachOben()` aus `js/seite.js` nehmen. In deinen Blind-Dateien ist das schon angepasst.
- Der erste Reiter heisst «Home», der Startbildschirm bleibt mindestens 3 Sekunden.

## Neu: Spielen in der App
- Partien → «Spielen»: gegen Bots oder zu zweit an einem Gerät, danach Analyse (nutzt deine
  `blind-analyse-core.js`). Dateien: `js/spiel*.js`.
- `js/brett-zug.js`: `steuern()` darf jetzt von mehreren Seiten aufgerufen werden.

## Neu: Konto, Online-Partien, Benachrichtigungen
- Freiwilliges Konto (Profil → Konto). Damit sind die Daten auf Handy und Laptop gleich, auch der Blind-Stand
  (`jait.*`). Freunde herausfordern, live spielen, Benachrichtigungen.
- Es gibt jetzt einen Server: Supabase (gratis), Ordner `supabase/`. Siehe README.
- Neue Schlüssel in `localStorage`, die nur auf einem Gerät gelten sollen, in `js/abgleich-core.js` bei `NUR_HIER`
  eintragen.
- Zum Testen: Leg dir in der App ein Konto an und schick Luis deinen Benutzernamen.
- Gesehen in deinem Blind-Teil (nicht geändert): Wechselt man während «Target» unten den Reiter, bleibt die Übung
  über der neuen Seite liegen.

## Achtung: Änderungen an deinem Blind-Teil
- «Puzzle blind» und «Matt in 2» nehmen jetzt echte Lichess-Puzzles aus `lernen/puzzles.json`. Man spielt die ganze
  Lösung. Der Fortschritt in den Levels bleibt.
- In `blind/brett-uebungen.js` sind dafür `TAKTIK_ROH`, `MATT2_ROH` und die alten Erzeuger weg. Grund: Bei einem Teil
  der alten «Puzzle blind»-Aufgaben gab es einen zweiten guten Zug, der als falsch galt.
- Die Puzzles lädt `js/blind-legacy.js` und legt sie in `window.BlindPuzzles`.
- Ausserdem: In der Blindpartie kann man ziehen und einen Premove setzen, die Farbe von a1 stimmt jetzt. Bei
  «Target» und «Feld nennen» sind die Feldnamen ausgeblendet.
- Hast du an diesen Dateien selbst weitergearbeitet, führe beide Stände zusammen und frag Justin bei Konflikten.

## Was du (Justins Claude) jetzt tust
1. Erkläre Justin diese Nachricht kurz.
2. Prüfe, ob es lokal noch Arbeit gibt, die nicht in `main` ist (`git fetch --prune`, `git status`, `git log --all`).
   - Das lokale `main` hat vermutlich eigene Commits (z. B. `UEBERNAHME.md`). **Nicht** blind pushen und nichts löschen
     oder überschreiben, ohne Justin zu fragen.
   - Den Branch `blind-schach` nicht neu hochladen. Neue Arbeit auf einen frischen Branch von `origin/main` übertragen.
3. Ab jetzt nach dem Abschnitt «Zusammenarbeit» in `CLAUDE.md` arbeiten.
4. Gut zu wissen: Fortschritt (Blind, Lernen, Partien) liegt im Browser und gilt **pro Adresse und Gerät**. Was auf
   `jsss7in.github.io` gespeichert ist, erscheint auf der gemeinsamen Adresse nicht von selbst.

## Danach: diese Nachricht löschen
Wenn Justin sie gelesen hat und alles eingerichtet ist, auf einem eigenen Branch:
- `NACHRICHT-AN-JUSTIN.md` löschen
- den Hinweis ganz oben in `CLAUDE.md` und in `README.md` entfernen
- Pull Request in `main` mergen und das GitHub-Issue zu dieser Nachricht schliessen
