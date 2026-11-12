# Deploys the committed HEAD to the droplet: .\scripts\deploy.ps1
# (Uncommitted changes are NOT deployed. Commit first.)
param([string]$Server = "root@<droplet-ip>", [string]$Key = "$HOME\digit")
$ErrorActionPreference = "Stop"
$tar = Join-Path $env:TEMP "gapcheck-deploy.tar.gz"
git archive --format=tar.gz -o $tar HEAD
scp -i $Key -q $tar "${Server}:/opt/gapcheck/app.tar.gz"
ssh -i $Key $Server "cd /opt/gapcheck && tar xzf app.tar.gz && rm app.tar.gz && docker compose up -d --build 2>&1 | tail -n 5 && docker image prune -f >/dev/null && echo DEPLOYED"
Remove-Item $tar
