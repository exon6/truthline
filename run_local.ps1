param(
    [ValidateSet("quick", "daily", "weekly", "test", "sync-ndx", "serve")]
    [string]$Mode = "quick",
    [int]$Limit = 0,
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
$env:PYTHONUTF8 = "1"
$env:PYTHONUNBUFFERED = "1"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if ($Mode -eq "serve") {
    $previewDir = Join-Path $PSScriptRoot "_preview"
    if (Test-Path $previewDir) {
        Remove-Item -Recurse -Force $previewDir
    }
    New-Item -ItemType Directory -Path (Join-Path $previewDir "data") -Force | Out-Null
    Copy-Item -Path (Join-Path $PSScriptRoot "web\*") -Destination $previewDir -Recurse -Force
    $dataDir = Join-Path $PSScriptRoot "data"
    $hasLive = $false
    if (Test-Path (Join-Path $dataDir "market_snapshot.json")) {
        Copy-Item -Path (Join-Path $dataDir "*") -Destination (Join-Path $previewDir "data") -Recurse -Force
        $hasLive = $true
    }
    $pyExe = if (Test-Path (Join-Path $PSScriptRoot ".venv\Scripts\python.exe")) {
        Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
    } else {
        "python"
    }
    $modeLabel = if ($hasLive) { "LIVE JSON" } else { "DEMO SNAPSHOT (data/market_snapshot.json not found)" }
    Write-Host "[TRUTHLINE] Serving preview ($modeLabel) at http://127.0.0.1:$Port ..." -ForegroundColor Green
    & $pyExe -m http.server $Port --bind 127.0.0.1 --directory $previewDir
    exit $LASTEXITCODE
}

if (-not (Test-Path ".venv")) {
    Write-Host "[TRUTHLINE] Creating Python virtual environment (.venv)..." -ForegroundColor Cyan
    python -m venv .venv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

& .\.venv\Scripts\Activate.ps1
pip install -q -r requirements.txt
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($Mode -eq "sync-ndx") {
    Write-Host "[TRUTHLINE] Syncing live Nasdaq-100 + SEC CIK map..." -ForegroundColor Cyan
    python scripts/sync_universe_ndx.py
    exit $LASTEXITCODE
}

if ($Mode -eq "test") {
    Write-Host "[TRUTHLINE] Running offline unit tests..." -ForegroundColor Green
    python scripts/test_pipeline_offline.py
    exit $LASTEXITCODE
}

$argsList = @("scripts/build_all.py", "--mode", $Mode)
if ($Limit -gt 0) {
    $argsList += @("--limit", $Limit)
}

Write-Host "[TRUTHLINE] Starting pipeline ($Mode)..." -ForegroundColor Cyan
python @argsList
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "[TRUTHLINE] Done! Output files are in .\data" -ForegroundColor Green
