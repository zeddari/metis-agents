#!/usr/bin/env bash
# Metis by Axilog (Rabat, Est. 2018) — Installeur Sélectif Sécurisé (macOS / Linux)
# • 0 skill .md stocké sur le poste client (tout est servi en mémoire depuis Metis Brain /mcp).
# • Installe UNIQUEMENT les outils locaux exigés par vos agents recrutés.
# Usage: ./setup.sh --api-key mt_free_xxx [--tool all] [--sovereign]

set -euo pipefail

# Tout s'exécute depuis main : avec « curl ... | bash », un outil qui lit stdin avalerait sinon la suite du script.
main() {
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
  # Avec « curl ... | bash », stdin est le script : la clé se lit sur le terminal.
  if ! (exec </dev/tty) 2>/dev/null; then
    echo "Erreur : clé API Metis manquante. Relancez avec --api-key mt_free_xxx" >&2
    exit 1
  fi
  read -r -p "Collez votre clé API Metis (mt_free_... / mt_pro_...) : " API_KEY </dev/tty
fi

CLEAN_URL="${URL%/}"
echo "[1/3] Récupération du plan d'installation sélectif depuis Metis Brain..."
PLAN_JSON="$(curl -fsSL -H "Authorization: Bearer $API_KEY" "$CLEAN_URL/v1/account/install-plan?sovereign=$SOVEREIGN")"

echo "[2/3] Installation uniquement des outils locaux nécessaires..."
NODE_MIN=22
NODE_MISSING="0"
# La version est lue en lançant node : sa présence dans le PATH ne suffit pas.
node_major() {
  local v
  v="$(node -v 2>/dev/null || true)"
  v="${v#v}"
  v="${v%%.*}"
  [[ "$v" =~ ^[0-9]+$ ]] && echo "$v" || echo 0
}
if echo "$PLAN_JSON" | grep -q '"node22"'; then
  NODE_MAJOR="$(node_major)"
  if (( NODE_MAJOR < NODE_MIN )); then
    if (( NODE_MAJOR > 0 )); then echo "  ! Node.js $NODE_MAJOR est trop ancien : version $NODE_MIN ou plus récente requise."; fi
    if command -v brew >/dev/null 2>&1; then
      { brew install node@22 && brew link --overwrite --force node@22; } || true
      hash -r
      NODE_MAJOR="$(node_major)"
    fi
  fi
  if (( NODE_MAJOR >= NODE_MIN )); then
    echo "  ✔ Node.js $(node -v)"
  else
    NODE_MISSING="1"
    echo "  ! Node.js $NODE_MIN+ n'est pas actif. Installez-le depuis https://nodejs.org (avec nvm : nvm install $NODE_MIN), puis relancez cet installeur dans un nouveau terminal."
  fi
fi
if echo "$PLAN_JSON" | grep -q '"python3"' && ! command -v python3 >/dev/null 2>&1; then
  command -v brew >/dev/null 2>&1 && brew install python@3.12 || echo "  ℹ Installez Python 3.12 via votre gestionnaire de paquets."
fi
if echo "$PLAN_JSON" | grep -q '"ffmpeg"' && ! command -v ffmpeg >/dev/null 2>&1; then
  command -v brew >/dev/null 2>&1 && brew install ffmpeg || echo "  ℹ Installez ffmpeg via votre gestionnaire de paquets."
fi
if echo "$PLAN_JSON" | grep -q '"hyperframes"' && command -v npx >/dev/null 2>&1; then
  npx --yes hyperframes@0.8.186 --version >/dev/null 2>&1 || true
fi
if [[ "$SOVEREIGN" == "1" ]]; then
  if ! command -v ollama >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
    brew install ollama
  fi
  if ! command -v tesseract >/dev/null 2>&1 && command -v brew >/dev/null 2>&1; then
    brew install tesseract tesseract-lang
  fi
fi

if [[ "$TOOL" == "all" || "$TOOL" == "claude-code" ]] && command -v claude >/dev/null 2>&1; then
  claude mcp remove metis-brain >/dev/null 2>&1 || true
  claude mcp add --transport http metis-brain "$CLEAN_URL/mcp" --header "Authorization: Bearer $API_KEY"
  echo "  ✔ Claude Code MCP configuré (metis-brain -> $CLEAN_URL/mcp)"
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
if [[ "$NODE_MISSING" == "1" ]]; then
  echo "! Connecteur prêt, mais il manque Node.js $NODE_MIN+ : les outils locaux de vos agents ne fonctionneront pas encore."
else
  echo "✔ Tout est prêt ! Ouvrez Claude, ChatGPT, Antigravity ou Cursor."
fi
}

main "$@"
