#!/bin/zsh
# Schiebt den Stand von app/ auf die öffentliche Seite https://jsss7in.github.io/schach-coach/ (Repo Jsss7in/schach-coach).
# Aufruf: ./web-aktualisieren.sh "Was hat sich geändert"
set -e
cd "$(dirname "$0")"
T=$(mktemp -d)
git clone -q https://github.com/Jsss7in/schach-coach.git "$T/w"
rsync -a --delete --exclude .git --exclude .nojekyll app/ "$T/w/"
cd "$T/w"
git add -A
if git diff --cached --quiet; then echo "Nichts Neues: die Seite ist schon aktuell."; rm -rf "$T"; exit 0; fi
git commit -q -m "${1:-Aktualisiert}"
git push -q origin main
rm -rf "$T"
echo "Hochgeladen. In 1 bis 2 Minuten ist es online: https://jsss7in.github.io/schach-coach/"
