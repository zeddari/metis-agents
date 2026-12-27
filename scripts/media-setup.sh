#!/usr/bin/env bash
# Metis Media Studio (metis:media) — Fresh-PC Full Stack Installer (macOS / Linux)
# Installs Node.js 22 LTS, Python 3.12, FFmpeg/FFprobe, warms HyperFrames 0.8.186,
# bootstraps tools/media/.venv (if inside metis-brain), and optionally wires Claude MCP.

set -euo pipefail

API_KEY=""
URL="https://metis.axilog.ai"
SKIP_OPTIONAL="0"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --api-key) API_KEY="$2"; shift 2 ;;
    --url) URL="$2"; shift 2 ;;
    --skip-optional) SKIP_OPTIONAL="1"; shift ;;
    *) shift ;;
  esac
done

echo ""
echo "  METIS MEDIA STUDIO (metis:media) — Fresh-PC Installer (macOS / Linux)"
echo "  Node.js 22 + Python 3.12 + FFmpeg + HyperFrames 0.8.186 + Whisper"
echo ""

install_pkg() {
  local pkg_brew="$1"
  local pkg_apt="$2"
  if command -v brew >/dev/null 2>&1; then
    brew install $pkg_brew
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y $pkg_apt
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y $pkg_apt
  else
    echo "  ! Package manager not detected for $pkg_brew — install manually or run 'node bin/metis.mjs media setup --yes'."
  fi
}

# 1. Node.js 22+
if ! command -v node >/dev/null 2>&1; then
  echo "[1/5] Installing Node.js 22..."
  if command -v brew >/dev/null 2>&1; then
    brew install node@22 && brew link --overwrite --force node@22 || true
  elif command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
  fi
else
  echo "[1/5] ✔ Node.js present: $(node -v)"
fi

# 2. Python 3.11+
if ! command -v python3 >/dev/null 2>&1; then
  echo "[2/5] Installing Python 3.12..."
  install_pkg "python@3.12" "python3 python3-venv python3-pip"
else
  echo "[2/5] ✔ Python present: $(python3 --version)"
fi

# 3. FFmpeg
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[3/5] Installing FFmpeg..."
  install_pkg "ffmpeg" "ffmpeg"
else
  echo "[3/5] ✔ FFmpeg present"
fi

# 4. Warm HyperFrames
if command -v npx >/dev/null 2>&1; then
  echo "[4/5] Warming HyperFrames 0.8.186..."
  npx --yes hyperframes@0.8.186 --version >/dev/null
  echo "[4/5] ✔ HyperFrames 0.8.186 ready"
fi

# 5. Local Studio Engine Bootstrap (if inside metis-brain)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." 2>/dev/null && pwd || pwd)"
if [[ -f "$REPO_ROOT/tools/media/pyproject.toml" ]]; then
  echo "[5/5] Bootstrapping local Metis Media Studio engine (tools/media)..."
  (
    cd "$REPO_ROOT"
    if [[ "$SKIP_OPTIONAL" == "1" ]]; then
      node bin/metis.mjs media setup --yes --extras gemini
    else
      node bin/metis.mjs media setup --yes --extras "gemini,reframe,whisper,reference"
    fi
  )
elif [[ -f "tools/media/pyproject.toml" ]]; then
  echo "[5/5] Bootstrapping local Metis Media Studio engine (tools/media)..."
  if [[ "$SKIP_OPTIONAL" == "1" ]]; then
    node bin/metis.mjs media setup --yes --extras gemini
  else
    node bin/metis.mjs media setup --yes --extras "gemini,reframe,whisper,reference"
  fi
else
  echo "[5/5] ✔ Thin-Client media runtime ready"
fi

CLEAN_URL="${URL%/}"
if [[ -n "$API_KEY" ]] && command -v claude >/dev/null 2>&1; then
  claude mcp remove metis-brain >/dev/null 2>&1 || true
  claude mcp add --transport http metis-brain "$CLEAN_URL/mcp" --header "Authorization: Bearer $API_KEY"
  echo "  ✔ Claude Code connected to $CLEAN_URL/mcp"
fi

echo ""
echo "✔ Metis Media (metis:media) fresh-PC setup complete!"
