#!/usr/bin/env bash
# Bringt die App online, sobald jemand GitHub Pages eingeschaltet hat (Settings → Pages → Source „GitHub Actions“), und noch einmal,
# wenn jemand den Code geändert hat (Secret NTFY_THEMA): In der App steht, zu welchem Code sie gehört (konfig.json, „pruefwert“).
# Läuft im Hintergrund neben dem Dauerlauf (und endet mit ihm) und sieht jede Minute nach. Ist die App schon online, ist sofort Schluss.
# Klappt die Veröffentlichung nicht gleich, kommt nach acht Minuten der nächste Versuch (höchstens vier).
# Aufruf: app_online.sh <Adresse der App> [Pause in Sekunden] [so oft nachsehen]
set -u
adresse=$1 pause=${2:-60} runden=${3:-330}   # 330 Minuten: Länger darf auch der Dauerlauf nicht
versuche=0 fruehestens=1
pruefwert=$(python "$(dirname "$0")/app_bauen.py" --pruefwert 2>/dev/null)   # leer (kein Code eingestellt): Dann zählt nur, ob es sie gibt

for ((i = 1; i <= runden; i++)); do
  konfig=$(curl -sf --max-time 20 "${adresse}konfig.json")
  if [[ -n $konfig && $konfig == *"$pruefwert"* ]]; then
    echo "App ist online: $adresse"; exit 0
  fi
  if [ "$(gh api "repos/$GITHUB_REPOSITORY/pages" --jq .build_type 2>/dev/null)" != workflow ]; then
    [ "$i" -eq 1 ] && echo "GitHub Pages ist noch aus"
  elif [ "$versuche" -lt 4 ] && [ "$i" -ge "$fruehestens" ]; then
    versuche=$((versuche + 1)) fruehestens=$((i + 8))
    echo "$(date +%H:%M) $([ -n "$konfig" ] && echo "Der Code ist neu" || echo "GitHub Pages ist an"), die App wird veröffentlicht (Versuch $versuche)"
    gh workflow run app.yml --repo "$GITHUB_REPOSITORY" --ref "$GITHUB_REF_NAME"
  fi
  [ "$i" -lt "$runden" ] && sleep "$pause"
done
[ "$versuche" -eq 0 ] || echo "Die App ist trotz $versuche Versuchen nicht online"
