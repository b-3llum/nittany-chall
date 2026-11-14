# Off-site copy: pulls the server's encrypted nightly backups to this machine (backups/ here is git-ignored).
# They stay encrypted; BACKUP_PASSPHRASE in .env.production decrypts them. Usage: .\scripts\pull-backups.ps1
$ErrorActionPreference = "Stop"
$server = "root@<droplet-ip>"
$dest = Join-Path $PSScriptRoot "..\backups"
New-Item -ItemType Directory -Force $dest | Out-Null
scp -i "$HOME/digit" -q "${server}:/opt/gapcheck/backups/gapcheck-*.gpg" $dest
Get-ChildItem $dest -Filter "gapcheck-*.gpg" | Sort-Object Name | Select-Object -Last 5 Name, Length
