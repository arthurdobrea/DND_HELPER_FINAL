#!/usr/bin/env bash
# Резервная копия данных: снимок SQLite без остановки сервера + архив папки data → deploy/gcp/backups и (если задано)
# в корзину Cloud Storage. Запуск по расписанию: см. DEPLOY.md (cron, раз в сутки). Хранит 14 последних копий на диске.
set -euo pipefail
cd "$(dirname "$0")"
set -a; [ -f .env ] && . ./.env; set +a
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p backups
# Согласованный снимок базы средствами SQLite (better-sqlite3 уже есть в контейнере)
docker compose exec -T app node -e "require('better-sqlite3')('/data/app.db').backup('/data/app.backup.db').then(()=>console.log('db ok'))"
tar --exclude='./app.db' --exclude='./app.db-wal' --exclude='./app.db-shm' -czf "backups/dnd-data-$stamp.tgz" -C data .
rm -f data/app.backup.db
if [ -n "${BACKUP_BUCKET:-}" ]; then
  gcloud storage cp "backups/dnd-data-$stamp.tgz" "gs://$BACKUP_BUCKET/"
fi
ls -1t backups/dnd-data-*.tgz | tail -n +15 | xargs -r rm -f
echo "Копия: backups/dnd-data-$stamp.tgz"
