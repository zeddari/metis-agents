<#
.SYNOPSIS
  Metis Media Studio (metis:media) — Fresh-PC Full Stack Installer (Windows PowerShell)
  Installs Node.js 22+, Python 3.12, FFmpeg/FFprobe, warms HyperFrames 0.8.186,
  bootstraps tools/media/.venv (if inside metis-brain), and optionally wires Claude MCP.
#>
param(
  [string]$ApiKey = "",
  [string]$Url = "https://metis.axilog.ai",
  [switch]$SkipOptional,
  [switch]$ConfigureClaude
)

$ErrorActionPreference = "Stop"
Write-Host ""
Write-Host "  METIS MEDIA STUDIO (metis:media) — Fresh-PC Installer (Windows)" -ForegroundColor Cyan
Write-Host "  Node.js 22 + Python 3.12 + FFmpeg + HyperFrames 0.8.186 + Whisper" -ForegroundColor DarkGray
Write-Host ""

$HasWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)
$NodeMin = 22
$PythonMinMinor = 11

# Versions are read by running the tool: being on PATH is not enough (old Node, Microsoft Store python alias).
function Get-NodeMajor {
  try { if ("$(node -v)" -match '^v(\d+)') { return [int]$Matches[1] } } catch {}
  return 0
}

function Test-PythonVersion {
  try { if ("$(python --version)" -match '^Python 3\.(\d+)') { return ([int]$Matches[1] -ge $PythonMinMinor) } } catch {}
  return $false
}

function Refresh-SessionPath {
  $MachinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$MachinePath;$UserPath"
}

# 1. Node.js 22+
$NodeMajor = Get-NodeMajor
if ($NodeMajor -lt $NodeMin) {
  if ($NodeMajor -gt 0) { Write-Host "[1/5] Node.js $NodeMajor is too old: version $NodeMin or newer is required." -ForegroundColor Yellow }
  if ($HasWinget) {
    Write-Host "[1/5] Installing Node.js LTS via winget..." -ForegroundColor Yellow
    winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements -e
    Refresh-SessionPath
    $NodeMajor = Get-NodeMajor
  }
}
if ($NodeMajor -ge $NodeMin) {
  Write-Host ("[1/5] ✔ Node.js present: " + (node -v)) -ForegroundColor Green
} else {
  Write-Warning "Node.js $NodeMin+ is not active. Install it from https://nodejs.org (with nvm: nvm install $NodeMin, then nvm use $NodeMin), open a new terminal and run this installer again."
}

# 2. Python 3.11+
if (-not (Test-PythonVersion)) {
  if ($HasWinget) {
    Write-Host "[2/5] Installing Python 3.12 via winget..." -ForegroundColor Yellow
    winget install --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements -e
    Refresh-SessionPath
  }
}
if (Test-PythonVersion) {
  Write-Host ("[2/5] ✔ Python present: " + (python --version)) -ForegroundColor Green
} else {
  Write-Warning "Python 3.$PythonMinMinor+ is not active. Install Python 3.12 from https://www.python.org, open a new terminal and run this installer again."
}

# 3. FFmpeg & FFprobe
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  if ($HasWinget) {
    Write-Host "[3/5] Installing FFmpeg via winget..." -ForegroundColor Yellow
    winget install --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements -e
    Refresh-SessionPath
  } else {
    Write-Warning "FFmpeg not found. If inside metis-brain, 'node bin/metis.mjs media setup' will download a SHA-256 verified FFmpeg build."
  }
} else {
  Write-Host "[3/5] ✔ FFmpeg present" -ForegroundColor Green
}

# 4. Warm HyperFrames Motion Engine
$HyperFramesReady = $false
if ($NodeMajor -ge $NodeMin) {
  Write-Host "[4/5] Warming HyperFrames 0.8.186 in npm cache..." -ForegroundColor Yellow
  npx --yes hyperframes@0.8.186 --version | Out-Null
  $HyperFramesReady = ($LASTEXITCODE -eq 0)
}
if ($HyperFramesReady) {
  Write-Host "[4/5] ✔ HyperFrames 0.8.186 ready" -ForegroundColor Green
} else {
  Write-Warning "HyperFrames 0.8.186 is not ready (it needs Node.js $NodeMin+ and access to npm)."
}

# 5. Local Studio Engine Bootstrap (only inside metis-brain). $PSScriptRoot is empty with "irm ... | iex".
$RepoRoot = if ($PSScriptRoot) { Split-Path -Parent $PSScriptRoot } else { (Get-Location).Path }
$EngineFound = Test-Path (Join-Path $RepoRoot "tools\media\pyproject.toml")
$EngineReady = $false
if ($EngineFound -and $NodeMajor -ge $NodeMin) {
  Push-Location $RepoRoot
  try {
    Write-Host "[5/5] Metis video engine found (tools/media): installing it..." -ForegroundColor Yellow
    $EngineExtras = if ($SkipOptional) { "gemini" } else { "gemini,reframe,whisper,reference" }
    node bin/metis.mjs media setup --yes --extras $EngineExtras
    $EngineReady = ($LASTEXITCODE -eq 0)
  } finally {
    Pop-Location
  }
} elseif (-not $EngineFound) {
  Write-Host "[5/5] Metis video engine not found on this PC: it is not part of this installer." -ForegroundColor Yellow
}

if ($ConfigureClaude -or -not [string]::IsNullOrWhiteSpace($ApiKey)) {
  $CleanUrl = $Url.TrimEnd("/")
  if ([string]::IsNullOrWhiteSpace($ApiKey) -and (Test-Path "$HOME\.metis\config.json")) {
    try { $ApiKey = (Get-Content "$HOME\.metis\config.json" -Raw | ConvertFrom-Json).apiKey } catch {}
  }
  if (-not [string]::IsNullOrWhiteSpace($ApiKey) -and (Get-Command claude -ErrorAction SilentlyContinue)) {
    claude mcp remove metis-brain 2>$null | Out-Null
    claude mcp add --transport http metis-brain "$CleanUrl/mcp" --header "Authorization: Bearer $ApiKey"
    Write-Host "  ✔ Claude Code connected to $CleanUrl/mcp" -ForegroundColor Green
  }
}

Write-Host ""
$Missing = @()
if ($NodeMajor -lt $NodeMin) { $Missing += "Node.js $NodeMin+" }
if (-not (Test-PythonVersion)) { $Missing += "Python 3.$PythonMinMinor+" }
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { $Missing += "FFmpeg" }
if (-not $HyperFramesReady) { $Missing += "HyperFrames" }

if ($EngineReady) {
  Write-Host "✔ Metis video engine installed. Check it with: node bin/metis.mjs media doctor" -ForegroundColor Green
} elseif ($Missing.Count -gt 0) {
  Write-Host ("✖ Setup incomplete. Missing: " + ($Missing -join ", ")) -ForegroundColor Red
} elseif ($EngineFound) {
  Write-Host "✖ Prerequisites ready, but the Metis video engine setup failed (see the messages above)." -ForegroundColor Red
} else {
  Write-Host "✔ Prerequisites ready." -ForegroundColor Green
}
if (-not $EngineFound) {
  Write-Host "! The Metis video engine is NOT installed: this PC cannot render metis:media videos yet." -ForegroundColor Yellow
}
