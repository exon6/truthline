param(
    [ValidateSet("quick", "daily", "weekly", "test", "sync-ndx", "serve")]
    [string]$Mode = "quick",
    [int]$Limit = 0,
    [int]$Port = 8765
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$env:PYTHONUTF8 = "1"
$env:PYTHONUNBUFFERED = "1"

if ($Mode -eq "serve") {
    $previewDir = Join-Path $PSScriptRoot "_preview"
    if (Test-Path $previewDir) {
        Remove-Item -Recurse -Force $previewDir
    }
    New-Item -ItemType Directory -Path $previewDir | Out-Null
    Copy-Item -Recurse -Force (Join-Path $PSScriptRoot "web\*") $previewDir
    if (Test-Path (Join-Path $PSScriptRoot "data")) {
        New-Item -ItemType Directory -Path (Join-Path $previewDir "data") -Force | Out-Null
        Copy-Item -Recurse -Force (Join-Path $PSScriptRoot "data\*") (Join-Path $previewDir "data")
    }
    Write-Host "[TRUTHLINE] Serving LIVE preview at http://127.0.0.1:$Port (web/ + data/)" -ForegroundColor Green
    if (Test-Path ".venv\Scripts\python.exe") {
        & .\.venv\Scripts\python.exe -m http.server $Port --directory $previewDir --bind 127.0.0.1
    } else {
        python -m http.server $Port --directory $previewDir --bind 127.0.0.1
    }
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
