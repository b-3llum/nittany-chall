#!/usr/bin/env sh
# Idempotent: installs the nightly backup and the weekly reminder jobs on the droplet.
set -eu
DIR=/opt/gapcheck
mkdir -p "$DIR/backups"
( crontab -l 2>/dev/null | grep -v 'gapcheck' || true
  echo "15 4 * * * cd $DIR && sh scripts/backup.sh >> backups/backup.log 2>&1 # gapcheck backup"
  echo "0 14 * * 1 cd $DIR && sh scripts/remind.sh >> backups/reminders.log 2>&1 # gapcheck reminders (Mon 9am ET)"
  echo "40 6 * * * cd $DIR && sh scripts/critic.sh >> backups/critic.log 2>&1 # gapcheck question-bank critic"
) | crontab -
crontab -l | grep gapcheck
