#!/usr/bin/env sh
# Nightly MySQL backup, keeps 14 days. Install on the droplet with:
#   (crontab -l 2>/dev/null; echo "15 4 * * * cd /opt/gapcheck && sh scripts/backup.sh >> backups/backup.log 2>&1") | crontab -
set -eu
cd "$(dirname "$0")/.."
mkdir -p backups
. ./.env
STAMP=$(date -u +%Y%m%d-%H%M)
docker compose exec -T db mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines gapcheck | gzip > "backups/gapcheck-$STAMP.sql.gz"
find backups -name 'gapcheck-*.sql.gz' -mtime +14 -delete
echo "backup ok: $STAMP"
