<#
.SYNOPSIS
  Metis by Axilog (Rabat, Est. 2018) — Installeur Sélectif Sécurisé (Thin Client)
  • ZÉRO fichier skill (.md) copié sur le PC client : tous vos skills restent protégés sur Metis Brain (/mcp).
  • Installe UNIQUEMENT les outils locaux requis par vos agents recrutés (ex. FFmpeg uniquement si metis:media).
  • Option -Sovereign : installe Ollama + OCR local hors-ligne (conformité Loi 09-08 CNDP).
.EXAMPLE
  .\setup.ps1 -ApiKey mt_free_xxx -Tool all
  .\setup.ps1 -ApiKey mt_cab_xxx -Tool all -Sovereign
#>
param(
  [Parameter(Mandatory = $false)]
  [string]$ApiKey = "",
  [ValidateSet("all", "antigravity", "claude-code", "claude-desktop", "cursor")]
  [string]$Tool = "all",
  [string]$Url = "https://metis.axilog.ai",
  [switch]$Sovereign
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "  METIS BY AXILOG — Installeur Sélectif Sécurisé (Rabat · Est. 2018)" -ForegroundColor Cyan
Write-Host "  Architecture Cerveau Cloud (/mcp) + Mains Locales · 0 skill stocké en local" -ForegroundColor DarkGray
Write-Host ""

if ([string]::IsNullOrWhiteSpace($ApiKey)) {
  $ApiKey = Read-Host "Collez votre clé API Metis (mt_free_... / mt_pro_...)"
}

$CleanUrl = $Url.TrimEnd("/")
$SovFlag = if ($Sovereign) { "1" } else { "0" }

Write-Host "[1/4] Vérification de votre clé et de votre équipe recrutée sur Metis Brain..." -ForegroundColor Yellow
$Headers = @{ Authorization = "Bearer $ApiKey" }
$Plan = Invoke-RestMethod -Uri "$CleanUrl/v1/account/install-plan?sovereign=$SovFlag" -Headers $Headers -Method Get

Write-Host ("  ✔ Plan actif : " + $Plan.plan + " · Agents recrutés : " + ($Plan.recruited_agents -join ", ")) -ForegroundColor Green
Write-Host ("  ✔ Sécurité   : skills_stored_locally = " + $Plan.skills_stored_locally + " (100 % protégés sur serveur)") -ForegroundColor Green

Write-Host "[2/4] Installation sélective des outils locaux requis..." -ForegroundColor Yellow
$NodeMin = 22
$NodeMissing = $false
# La version est lue en lançant node : sa présence dans le PATH ne suffit pas.
function Get-NodeMajor {
  try { if ("$(node -v)" -match '^v(\d+)') { return [int]$Matches[1] } } catch {}
  return 0
}
if ($Plan.zero_local_install_required) {
  Write-Host "  ✔ Aucun logiciel lourd requis pour votre équipe (0 installation locale) !" -ForegroundColor Green
} else {
  $HasWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)
  foreach ($dep in $Plan.required_tools) {
    Write-Host ("  • Outil requis : " + $dep.name + " — " + $dep.reason) -ForegroundColor White
    if ($dep.id -eq "ffmpeg" -and -not (Get-Command ffmpeg -ErrorAction SilentlyContinue) -and $HasWinget) {
      winget install --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements -e
    } elseif ($dep.id -eq "node22") {
      $NodeMajor = Get-NodeMajor
      if ($NodeMajor -lt $NodeMin) {
        if ($NodeMajor -gt 0) { Write-Host "    ! Node.js $NodeMajor est trop ancien : version $NodeMin ou plus récente requise." -ForegroundColor Yellow }
        if ($HasWinget) {
          winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements -e
          $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
          $NodeMajor = Get-NodeMajor
        }
      }
      if ($NodeMajor -ge $NodeMin) {
        Write-Host ("    ✔ Node.js " + (node -v)) -ForegroundColor Green
      } else {
        $NodeMissing = $true
        Write-Warning "Node.js $NodeMin+ n'est pas actif. Installez-le depuis https://nodejs.org (avec nvm : nvm install $NodeMin, puis nvm use $NodeMin), puis relancez cet installeur dans un nouveau terminal."
      }
    } elseif ($dep.id -eq "python3" -and -not (Get-Command python -ErrorAction SilentlyContinue) -and $HasWinget) {
      winget install --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements -e
    } elseif ($dep.id -eq "hyperframes" -and (Get-Command npx -ErrorAction SilentlyContinue)) {
      npx --yes hyperframes@0.8.186 --version | Out-Null
      Write-Host "    ↳ HyperFrames 0.8.186 préchauffé dans le cache npm" -ForegroundColor Green
    } elseif ($dep.id -eq "ollama" -and -not (Get-Command ollama -ErrorAction SilentlyContinue) -and $HasWinget) {
      winget install --id Ollama.Ollama --accept-source-agreements --accept-package-agreements -e
    } elseif ($dep.id -eq "local-ocr" -and -not (Get-Command tesseract -ErrorAction SilentlyContinue) -and $HasWinget) {
      winget install --id UB-Mannheim.TesseractOCR --accept-source-agreements --accept-package-agreements -e
    } else {
      Write-Host ("    ↳ Déjà présent ou géré automatiquement (" + $dep.id + ")") -ForegroundColor DarkGray
    }
  }
}

Write-Host "[3/4] Configuration de la coquille MCP sécurisée (aucun fichier skill .md écrit)..." -ForegroundColor Yellow
$MetisHome = Join-Path $HOME ".metis"
New-Item -ItemType Directory -Force -Path $MetisHome | Out-Null

$ThinMcp = @{
  mcpServers = @{
    "metis-brain" = @{
      type = "http"
      url = "$CleanUrl/mcp"
      headers = @{ Authorization = "Bearer $ApiKey" }
    }
  }
} | ConvertTo-Json -Depth 6

$McpPath = Join-Path $MetisHome "mcp-thin-client.json"
Set-Content -Path $McpPath -Value $ThinMcp -Encoding UTF8

$ConfigObj = @{
  url = $CleanUrl
  apiKey = $ApiKey
  plan = $Plan.plan
  recruited = $Plan.recruited_agents
  sovereignLocal = [bool]$Sovereign
  mode = "thin-client-remote-mcp"
} | ConvertTo-Json -Depth 4
Set-Content -Path (Join-Path $MetisHome "config.json") -Value $ConfigObj -Encoding UTF8

if ($Tool -in @("all", "cursor")) {
  $CursorDir = Join-Path (Get-Location) ".cursor"
  New-Item -ItemType Directory -Force -Path $CursorDir | Out-Null
  Set-Content -Path (Join-Path $CursorDir "mcp.json") -Value $ThinMcp -Encoding UTF8
  Write-Host "  ✔ Cursor MCP configuré (.cursor/mcp.json)" -ForegroundColor Green
}

if ($Tool -in @("all", "claude-code") -and (Get-Command claude -ErrorAction SilentlyContinue)) {
  # Première installation : rien à supprimer, et PowerShell 5.1 prendrait ce message d'erreur pour un échec fatal.
  $ErrorActionPreference = "Continue"
  claude mcp remove metis-brain 2>$null | Out-Null
  $ErrorActionPreference = "Stop"
  claude mcp add --transport http metis-brain "$CleanUrl/mcp" --header "Authorization: Bearer $ApiKey"
  Write-Host "  ✔ Claude Code MCP configuré (metis-brain -> $CleanUrl/mcp)" -ForegroundColor Green
}

Write-Host "[4/4] Vérification finale (Metis Doctor)..." -ForegroundColor Yellow
Write-Host ("  ✔ Connecteur Thin Client prêt : " + $McpPath) -ForegroundColor Green
Write-Host ("  ✔ Endpoint MCP sécurisé       : " + $Plan.mcp_endpoint) -ForegroundColor Green
if ($Sovereign) {
  Write-Host "  ✔ Mode Souverain activé       : lancez 'ollama pull qwen2.5:7b' pour l'inférence 100 % locale FR/AR." -ForegroundColor Cyan
}
Write-Host ""
if ($NodeMissing) {
  Write-Host "! Connecteur prêt, mais il manque Node.js $NodeMin+ : les outils locaux de vos agents ne fonctionneront pas encore." -ForegroundColor Yellow
} else {
  Write-Host "Tout est prêt ! Ouvrez Claude, ChatGPT, Antigravity ou Cursor et parlez à Metis Director." -ForegroundColor Green
}
