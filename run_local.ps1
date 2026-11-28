param(
    [ValidateSet("quick", "daily", "weekly", "test", "sync-ndx")]
    [string]$Mode = "quick",
    [int]$Limit = 0
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path ".venv")) {
    Write-Host "[TRUTHLINE] Creating Python virtual environment (.venv)..." -ForegroundColor Cyan
    python -m venv .venv
}

& .\.venv\Scripts\Activate.ps1
pip install -q -r requirements.txt

if ($Mode -eq "sync-ndx") {
    Write-Host "[TRUTHLINE] Syncing live Nasdaq-100 + SEC CIK map..." -ForegroundColor Cyan
    python scripts/sync_universe_ndx.py
    exit 0
}

if ($Mode -eq "test") {
    Write-Host "[TRUTHLINE] Running offline unit tests..." -ForegroundColor Green
    python scripts/test_pipeline_offline.py
    exit 0
}

$argsList = @("scripts/build_all.py", "--mode", $Mode)
if ($Limit -gt 0) {
    $argsList += @("--limit", $Limit)
}

Write-Host "[TRUTHLINE] Starting pipeline ($Mode)..." -ForegroundColor Cyan
python @argsList
Write-Host "[TRUTHLINE] Done! Output files are in .\data" -ForegroundColor Green
