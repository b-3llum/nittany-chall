# Deploys the committed HEAD to the droplet: .\scripts\deploy.ps1
# (Uncommitted changes are NOT deployed. Commit first.)
param([string]$Server = "root@<droplet-ip>", [string]$Key = "$HOME\digit")
$ErrorActionPreference = "Stop"
$tar = Join-Path $env:TEMP "gapcheck-deploy.tar.gz"
git archive --format=tar.gz -o $tar HEAD
scp -i $Key -q $tar "${Server}:/opt/gapcheck/app.tar.gz"
# Source folders are replaced (not merged), so moved/deleted files can't linger. .env, backups/ and data stay.
ssh -i $Key $Server "cd /opt/gapcheck && rm -rf app components lib e2e content drizzle scripts public && tar xzf app.tar.gz && rm app.tar.gz && docker compose up -d --build 2>&1 | tail -n 5 && (docker compose exec -T caddy cat /etc/caddy/Caddyfile | cmp -s - Caddyfile || docker compose up -d --force-recreate caddy 2>&1 | tail -n 1) && docker image prune -f >/dev/null && echo DEPLOYED"
Remove-Item $tar
