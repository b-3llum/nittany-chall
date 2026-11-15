#!/usr/bin/env sh
# Nightly question-bank critic. Installed in root's crontab by scripts/install-cron.sh.
set -eu
cd "$(dirname "$0")/.."
SECRET=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '\r')
DOMAIN=$(grep '^APP_DOMAIN=' .env | cut -d= -f2- | tr -d '\r')
curl -fsS -m 900 --resolve "$DOMAIN:443:127.0.0.1" -X POST -H "Authorization: Bearer $SECRET" "https://$DOMAIN/api/cron/critic"
echo " $(date -u +%FT%TZ)"
