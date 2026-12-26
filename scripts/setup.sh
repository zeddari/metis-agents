#!/usr/bin/env bash
# Metis by Axilog (Rabat, Est. 2018) — Installeur Sélectif Sécurisé (macOS / Linux)
# • 0 skill .md stocké sur le poste client (tout est servi en mémoire depuis Metis Brain /mcp).
# • Installe UNIQUEMENT les outils locaux exigés par vos agents recrutés.
# Usage: ./setup.sh --api-key mt_free_xxx [--tool all] [--sovereign]

set -euo pipefail

API_KEY=""
TOOL="all"
URL="https://metis.axilog.ai"
SOVEREIGN="0"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --api-key) API_KEY="$2"; shift 2 ;;
    --tool) TOOL="$2"; shift 2 ;;
    --url) URL="$2"; shift 2 ;;
    --sovereign) SOVEREIGN="1"; shift ;;
    *) shift ;;
  esac
done

echo ""
echo "  METIS BY AXILOG — Installeur Sélectif Sécurisé (Rabat · Est. 2018)"
echo "  Cerveau Cloud (/mcp) + Mains Locales · 0 skill stocké sur votre machine"
echo ""

if [[ -z "$API_KEY" ]]; then
  read -r -p "Collez votre clé API Metis (mt_free_... / mt_pro_...) : " API_KEY
fi

CLEAN_URL="${URL%/}"
echo "[1/3] Récupération du plan d'installation sélectif depuis Metis Brain..."
PLAN_JSON="$(curl -fsSL -H "Authorization: Bearer $API_KEY" "$CLEAN_URL/v1/account/install-plan?sovereign=$SOVEREIGN")"

echo "[2/3] Installation uniquement des outils locaux nécessaires..."
if echo "$PLAN_JSON" | grep -q '"ffmpeg"' && ! command -v ffmpeg >/dev/null 2>&1; then
  command -v brew >/dev/null 2>&1 && brew install ffmpeg || echo "  ℹ Installez ffmpeg via votre gestionnaire de paquets."
fi
if [[ "$SOVEREIGN" == "1" ]]; then
  if ! command -v ollama >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
    brew install ollama
  fi
  if ! command -v tesseract >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
    brew install tesseract tesseract-lang
  fi
fi

echo "[3/3] Écriture du connecteur Thin Client MCP (aucun fichier skill .md en local)..."
mkdir -p "$HOME/.metis"
cat > "$HOME/.metis/mcp-thin-client.json" <<EOF
{
  "mcpServers": {
    "metis-brain": {
      "type": "http",
      "url": "$CLEAN_URL/mcp",
      "headers": { "Authorization": "Bearer $API_KEY" }
    }
  }
}
EOF

echo "✔ Connecteur sécurisé prêt : $HOME/.metis/mcp-thin-client.json"
[[ "$SOVEREIGN" == "1" ]] && echo "✔ Mode Souverain : lancez 'ollama pull qwen2.5:7b' pour l'IA 100 % locale FR/AR."
echo "✔ Tout est prêt ! Ouvrez Claude, ChatGPT, Antigravity ou Cursor."
