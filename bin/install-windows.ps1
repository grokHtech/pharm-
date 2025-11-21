Param(
    [string]$TargetDir = "$env:ProgramData\\PharmacyInventory",
    [string]$ServiceName = "PharmacyInventory",
    [string]$NodePath = "C:\\Program Files\\nodejs\\node.exe"
)

Write-Host "Creating target directory $TargetDir"
if (-not (Test-Path $TargetDir)) { New-Item -ItemType Directory -Path $TargetDir | Out-Null }

Write-Host "Copying files to $TargetDir (this will overwrite)"
$src = Split-Path -Parent $MyInvocation.MyCommand.Definition
Get-ChildItem -Path "$src\..\" -Recurse | ForEach-Object {
    $dest = Join-Path $TargetDir ($_.FullName.Substring((Join-Path $src '..').Length))
    if ($_.PSIsContainer) { if (-not (Test-Path $dest)) { New-Item -ItemType Directory -Path $dest | Out-Null } }
    else { Copy-Item -Path $_.FullName -Destination $dest -Force }
}

Write-Host "Installing npm dependencies in target directory"
Push-Location $TargetDir
if (Test-Path package.json) { npm install --production }
Pop-Location

Write-Host "Migration: If you have an existing db.json and want to migrate to SQLite run:`n node bin/migrate.js`

Write-Host "To run the app as a background service you can use NSSM (https://nssm.cc/) or create a scheduled task."
Write-Host "Example NSSM install (run as admin): nssm install $ServiceName '$NodePath' '$(Join-Path $TargetDir "server.js")'"
Write-Host "Installer finished. You may now configure environment variables using system UI or a .env file in $TargetDir."
