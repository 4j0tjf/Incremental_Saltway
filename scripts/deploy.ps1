# Deploys the latest code on the server PC (Windows).
# Run it in an Administrator PowerShell, from any folder:
#   .\scripts\deploy.ps1
# The Windows service name can be changed:  .\scripts\deploy.ps1 -Service SaltwayWeb
# Messages are plain ASCII on purpose: Windows PowerShell 5.1 misreads a UTF-8 file without a BOM.
param([string]$Service = 'SaltwayWeb')
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

# Stops at the first failing step, so a failed build never restarts the service on a half-updated folder.
function Step($what, [scriptblock]$cmd) {
  Write-Host "==> $what"
  & $cmd
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" }
}

Step 'git pull'      { git pull --ff-only }
Step 'npm ci'        { npm ci }
Step 'npm run build' { npm run build }

Write-Host "==> restart service $Service"
Restart-Service $Service

Write-Host ''
Write-Host ('Deployed branch : ' + (git rev-parse --abbrev-ref HEAD))
Write-Host ('Deployed commit : ' + (git log -1 --format='%h %s'))
