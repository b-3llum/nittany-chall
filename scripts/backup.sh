#!/usr/bin/env sh
# Nightly MySQL backup, keeps 14 days. Installed by scripts/install-cron.sh.
# With BACKUP_PASSPHRASE in .env, dumps are stored encrypted (AES-256, gpg) and only the .gpg is kept, so copies taken
# off the server (scripts/pull-backups.ps1) are unreadable without the passphrase.
# Restore: gpg -d gapcheck-STAMP.sql.gz.gpg | gunzip | mysql ...
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
MYSQL_ROOT_PASSWORD=$(grep '^MYSQL_ROOT_PASSWORD=' .env | cut -d= -f2- | tr -d '\r')
PASS=$(grep '^BACKUP_PASSPHRASE=' .env | cut -d= -f2- | tr -d '\r' || true)
STAMP=$(date -u +%Y%m%d-%H%M)
OUT="backups/gapcheck-$STAMP.sql.gz"
docker compose exec -T db mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines gapcheck | gzip > "$OUT"
if [ -n "$PASS" ]; then
  printf %s "$PASS" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --symmetric --cipher-algo AES256 -o "$OUT.gpg" "$OUT"
  rm -f "$OUT"
fi
find backups -name 'gapcheck-*.sql.gz*' -mtime +14 -delete
echo "backup ok: $STAMP"
