#!/usr/bin/env sh
# Weekly practice reminders. Installed in the deploy user's crontab by scripts/install-cron.sh.
set -eu
cd "$(dirname "$0")/.."
SECRET=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '\r')
DOMAIN=$(grep '^APP_DOMAIN=' .env | cut -d= -f2- | tr -d '\r')
curl -fsS -H "Host: $DOMAIN" -X POST -H "Authorization: Bearer $SECRET" "http://127.0.0.1:8080/api/cron/reminders"
echo " $(date -u +%FT%TZ)"
