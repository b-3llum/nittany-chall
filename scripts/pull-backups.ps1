# Off-site copy: pulls the server's encrypted nightly backups to this machine (backups/ here is git-ignored).
# They stay encrypted; BACKUP_PASSPHRASE in .env.production decrypts them. Usage: .\scripts\pull-backups.ps1
$ErrorActionPreference = "Stop"
$server = if ($env:GAPCHECK_SERVER) { $env:GAPCHECK_SERVER } else { (Get-Content (Join-Path $PSScriptRoot "..\.deploy-target") -ErrorAction SilentlyContinue | Select-Object -First 1) }
if (-not $server) { throw "Set GAPCHECK_SERVER (e.g. sam@<server-ip>) or put it in .deploy-target (git-ignored)" }
$dest = Join-Path $PSScriptRoot "..\backups"
New-Item -ItemType Directory -Force $dest | Out-Null
$key = if ($env:GAPCHECK_SSH_KEY) { $env:GAPCHECK_SSH_KEY } else { "$HOME/gapcheck" }
scp -i $key -q "${server}:/opt/gapcheck/backups/gapcheck-*.gpg" $dest
Get-ChildItem $dest -Filter "gapcheck-*.gpg" | Sort-Object Name | Select-Object -Last 5 Name, Length
