<#
.SYNOPSIS
  Metis Media Studio (metis:media) — Fresh-PC Full Stack Installer (Windows PowerShell)
  Installs Node.js 22 LTS, Python 3.12, FFmpeg/FFprobe, warms HyperFrames 0.8.186,
  bootstraps tools/media/.venv (if inside metis-brain), and optionally wires Claude MCP.
.EXAMPLE
  .\scripts\media-setup.ps1
  .\scripts\media-setup.ps1 -ApiKey mt_ent_xxx -ConfigureClaude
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

function Refresh-SessionPath {
  $MachinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$MachinePath;$UserPath"
}

# 1. Node.js 22 LTS
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  if ($HasWinget) {
    Write-Host "[1/5] Installing Node.js 22 LTS via winget..." -ForegroundColor Yellow
    winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements -e
    Refresh-SessionPath
  } else {
    Write-Warning "Node.js not found and winget is unavailable. Install Node 22 LTS from https://nodejs.org"
  }
} else {
  Write-Host ("[1/5] ✔ Node.js present: " + (node -v)) -ForegroundColor Green
}

# 2. Python 3.12
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  if ($HasWinget) {
    Write-Host "[2/5] Installing Python 3.12 via winget..." -ForegroundColor Yellow
    winget install --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements -e
    Refresh-SessionPath
  } else {
    Write-Warning "Python not found and winget is unavailable. Install Python 3.12 from https://www.python.org"
  }
} else {
  Write-Host ("[2/5] ✔ Python present: " + (python --version)) -ForegroundColor Green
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
if (Get-Command npx -ErrorAction SilentlyContinue) {
  Write-Host "[4/5] Warming HyperFrames 0.8.186 in npm cache..." -ForegroundColor Yellow
  npx --yes hyperframes@0.8.186 --version | Out-Null
  Write-Host "[4/5] ✔ HyperFrames 0.8.186 ready" -ForegroundColor Green
}

# 5. Local Studio Engine Bootstrap (when inside metis-brain repo)
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..") -ErrorAction SilentlyContinue
$MediaPyProject = if ($RepoRoot) { Join-Path $RepoRoot "tools\media\pyproject.toml" } else { "tools\media\pyproject.toml" }
if (Test-Path $MediaPyProject) {
  Push-Location $RepoRoot
  try {
    Write-Host "[5/5] Detected local Metis Media Studio engine (tools/media) — bootstrapping venv & extras..." -ForegroundColor Yellow
    if ($SkipOptional) {
      node bin/metis.mjs media setup --yes --extras gemini
    } else {
      node bin/metis.mjs media setup --yes --extras "gemini,reframe,whisper,reference"
    }
  } finally {
    Pop-Location
  }
} else {
  Write-Host "[5/5] ✔ Thin-Client media runtime ready (Node 22 + Python 3.12 + FFmpeg + HyperFrames)" -ForegroundColor Green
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
Write-Host "✔ Metis Media (metis:media) fresh-PC setup complete!" -ForegroundColor Green
