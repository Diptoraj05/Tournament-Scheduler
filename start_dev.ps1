<#
.SYNOPSIS
    Starts both the FastAPI HTTP Bridge (127.0.0.1:8000) and the Vite React Frontend (localhost:5173)
    with health verification and graceful shutdown on exit/Ctrl+C.
#>

param(
    [int]$ApiPort = 8000,
    [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RepoRoot

Write-Host "[start_dev] Repository root: $RepoRoot" -ForegroundColor Cyan

# Check prerequisites
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Error "Python executable not found on PATH."
    exit 1
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "npm executable not found on PATH."
    exit 1
}

$CppCli = Join-Path $RepoRoot "backend\build\TournamentEngineCli.exe"
if (-not (Test-Path $CppCli)) {
    Write-Warning "C++ CLI binary not found at $CppCli. Single Elimination & Round Robin live routing will be unavailable until compiled."
}

$ApiProc = $null
$WebProc = $null

try {
    $env:API_HOST = "127.0.0.1"
    $env:API_PORT = "$ApiPort"

    Write-Host "[start_dev] Launching FastAPI bridge on http://127.0.0.1:$ApiPort ..." -ForegroundColor Cyan
    $ApiProc = Start-Process -FilePath "python" -ArgumentList "-m", "api_bridge.server" -WorkingDirectory $RepoRoot -PassThru

    $Healthy = $false
    for ($i = 0; $i -lt 30; $i++) {
        if ($ApiProc.HasExited) {
            Write-Warning "FastAPI bridge exited early with code $($ApiProc.ExitCode)."
            break
        }
        try {
            $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$ApiPort/api/health" -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -eq 200) {
                $Healthy = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 350
        }
    }

    if ($Healthy) {
        Write-Host "[start_dev] FastAPI bridge is healthy." -ForegroundColor Green
    } else {
        Write-Warning "FastAPI bridge did not answer /api/health yet. Frontend will launch in Preview/Auto-Retry mode."
    }

    Write-Host "[start_dev] Launching Vite frontend on http://localhost:$FrontendPort ..." -ForegroundColor Cyan
    $FrontendDir = Join-Path $RepoRoot "frontend"
    $WebProc = Start-Process -FilePath "npm" -ArgumentList "run", "dev", "--", "--port", "$FrontendPort" -WorkingDirectory $FrontendDir -PassThru

    Write-Host "[start_dev] Both services started. Press Enter (or Ctrl+C) to shut down gracefully." -ForegroundColor Green
    while (-not $WebProc.HasExited) {
        if ($ApiProc.HasExited) {
            Write-Warning "FastAPI bridge process stopped unexpectedly (code $($ApiProc.ExitCode)). Frontend continues with auto-reconnect polling."
            while (-not $WebProc.HasExited) {
                Start-Sleep -Seconds 1
            }
            break
        }
        Start-Sleep -Seconds 1
    }
}
finally {
    Write-Host "`n[start_dev] Shutting down services gracefully..." -ForegroundColor Yellow
    if ($WebProc -and -not $WebProc.HasExited) {
        Stop-Process -Id $WebProc.Id -Force -ErrorAction SilentlyContinue
        Write-Host "[start_dev] Stopped Vite frontend (PID $($WebProc.Id))."
    }
    if ($ApiProc -and -not $ApiProc.HasExited) {
        Stop-Process -Id $ApiProc.Id -Force -ErrorAction SilentlyContinue
        Write-Host "[start_dev] Stopped FastAPI bridge (PID $($ApiProc.Id))."
    }
}
