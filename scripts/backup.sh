#!/usr/bin/env sh
# Nightly MySQL backup, keeps 14 days. Installed by scripts/install-cron.sh.
set -eu
cd "$(dirname "$0")/.."
mkdir -p backups
MYSQL_ROOT_PASSWORD=$(grep '^MYSQL_ROOT_PASSWORD=' .env | cut -d= -f2- | tr -d '\r')
STAMP=$(date -u +%Y%m%d-%H%M)
docker compose exec -T db mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines gapcheck | gzip > "backups/gapcheck-$STAMP.sql.gz"
find backups -name 'gapcheck-*.sql.gz' -mtime +14 -delete
echo "backup ok: $STAMP"
