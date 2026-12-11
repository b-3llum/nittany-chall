# Pulls write-up metrics from the production database (read-only). Usage: .\scripts\metrics.ps1
# Excludes the admin account (ADMIN_EMAIL on the server) so numbers reflect real users; -IncludeAdmin counts it too.
param([switch]$IncludeAdmin)
$ErrorActionPreference = "Stop"
$server = if ($env:GAPCHECK_SERVER) { $env:GAPCHECK_SERVER } else { (Get-Content (Join-Path $PSScriptRoot "..\.deploy-target") -ErrorAction SilentlyContinue | Select-Object -First 1) }
if (-not $server) { throw "Set GAPCHECK_SERVER (e.g. sam@<server-ip>) or put it in .deploy-target (git-ignored)" }
$key = if ($env:GAPCHECK_SSH_KEY) { $env:GAPCHECK_SSH_KEY } else { "$HOME/gapcheck" }
$sql = Join-Path $PSScriptRoot "metrics.sql"
$sh = @'
set -e
ADMIN_EMAIL=$(grep '^ADMIN_EMAIL=' /opt/gapcheck/.env | cut -d= -f2- | tr -d '"')
docker exec -i gapcheck-db-1 sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" --table --force' <<EOF 2>&1 | grep -v 'Using a password'
SET @admin = COALESCE((SELECT id FROM user WHERE email = '$ADMIN_EMAIL' LIMIT 1), '-');
SET @admin = IF(__ALL__, '-', @admin);
$(cat /tmp/metrics.sql)
EOF
'@
$sh = $sh.Replace("__ALL__", $(if ($IncludeAdmin) { "TRUE" } else { "FALSE" }))
$tmp = New-TemporaryFile
[IO.File]::WriteAllText($tmp, $sh.Replace("`r`n", "`n"))
scp -i $key -q $sql "${server}:/tmp/metrics.sql"
scp -i $key -q $tmp "${server}:/tmp/metrics.sh"
Remove-Item $tmp
ssh -i $key $server "sh /tmp/metrics.sh; rm -f /tmp/metrics.sh /tmp/metrics.sql"
