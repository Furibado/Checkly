param(
    [switch]$Demo,
    [ValidateRange(1, 65535)]
    [int]$Port = 8000
)

$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv/Scripts/python.exe'

function Assert-ExitCode($step) {
    if ($LASTEXITCODE -ne 0) { throw "Checkly: $step failed with exit code $LASTEXITCODE." }
}

if (!(Test-Path -LiteralPath (Join-Path $backend '.env')) -and (!$env:DATABASE_URL -or !$env:JWT_SECRET)) {
    throw 'Configure backend/.env from backend/.env.example, and start PostgreSQL.'
}

if (!(Test-Path -LiteralPath $python)) {
    & python -m venv (Join-Path $backend '.venv')
    Assert-ExitCode 'creating the Python environment'
    & $python -m pip install -r (Join-Path $backend 'requirements.txt')
    Assert-ExitCode 'installing Python dependencies'
}

Push-Location -LiteralPath $frontend
try {
    if (!(Test-Path -LiteralPath 'node_modules/.bin/vite.cmd')) {
        & npm.cmd ci
        Assert-ExitCode 'installing frontend dependencies'
    }
    & npm.cmd run build
    Assert-ExitCode 'building the frontend'
} finally {
    Pop-Location
}

Push-Location -LiteralPath $backend
try {
    & $python -m app.init_db
    Assert-ExitCode 'initializing PostgreSQL (is it running?)'
    if ($Demo) {
        & $python -m app.seed_demo
        Assert-ExitCode 'loading the demo accounts and data'
    }
    Write-Host "Checkly: http://127.0.0.1:$Port"
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port $Port
    Assert-ExitCode 'starting the web server'
} finally {
    Pop-Location
}
