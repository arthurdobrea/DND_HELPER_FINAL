#!/usr/bin/env bash
# Свежая веб-сборка приложения игрока (DnD Tracker) в deploy/gcp/data/player — аналог update-player.ps1 для Linux.
# Нужен gh с доступом к репозиторию игрока. Любая ошибка — предупреждение, прежняя сборка остаётся.
set -uo pipefail
cd "$(dirname "$0")"
repo="${1:-Stason1o/dnd-tracker}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if gh release download latest -R "$repo" -p player-web.zip -D "$tmp" --clobber && unzip -q -o "$tmp/player-web.zip" -d "$tmp/x"; then
  mkdir -p data/player && cp -r "$tmp/x/." data/player/ && echo "Веб-сборка игрока обновлена: data/player"
else
  echo "ВНИМАНИЕ: веб-сборку игрока обновить не удалось, остаётся прежняя." >&2
fi
exit 0
