#!/usr/bin/env bash
# Metis Media Studio (metis:media) — Fresh-PC Full Stack Installer (macOS / Linux)
# Installs Node.js 22+, Python 3.12, FFmpeg/FFprobe, warms HyperFrames 0.8.186,
# bootstraps tools/media/.venv (if inside metis-brain), and optionally wires Claude MCP.

set -euo pipefail

# Everything runs from main: with "curl ... | bash", a tool reading stdin would otherwise swallow the rest of the script.
main() {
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

NODE_MIN=22
PYTHON_MIN_MINOR=11

# Versions are read by running the tool: being on PATH is not enough.
node_major() {
  local v
  v="$(node -v 2>/dev/null || true)"
  v="${v#v}"
  v="${v%%.*}"
  [[ "$v" =~ ^[0-9]+$ ]] && echo "$v" || echo 0
}

python_ok() {
  python3 -c "import sys; sys.exit(0 if sys.version_info >= (3, $PYTHON_MIN_MINOR) else 1)" >/dev/null 2>&1
}

# 1. Node.js 22+
NODE_MAJOR="$(node_major)"
if (( NODE_MAJOR < NODE_MIN )); then
  if (( NODE_MAJOR > 0 )); then echo "[1/5] Node.js $NODE_MAJOR is too old: version $NODE_MIN or newer is required."; fi
  echo "[1/5] Installing Node.js 22..."
  if command -v brew >/dev/null 2>&1; then
    { brew install node@22 && brew link --overwrite --force node@22; } || true
  elif command -v apt-get >/dev/null 2>&1; then
    { curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs; } || true
  fi
  hash -r
  NODE_MAJOR="$(node_major)"
fi
if (( NODE_MAJOR >= NODE_MIN )); then
  echo "[1/5] ✔ Node.js present: $(node -v)"
else
  echo "[1/5] ! Node.js $NODE_MIN+ is not active. Install it from https://nodejs.org (with nvm: nvm install $NODE_MIN), open a new terminal and run this installer again."
fi

# 2. Python 3.11+
if ! python_ok; then
  echo "[2/5] Installing Python..."
  install_pkg "python@3.12" "python3 python3-venv python3-pip" || true
  hash -r
fi
if python_ok; then
  echo "[2/5] ✔ Python present: $(python3 --version)"
else
  echo "[2/5] ! Python 3.$PYTHON_MIN_MINOR+ is not active as python3. Install Python 3.12, open a new terminal and run this installer again."
fi

# 3. FFmpeg
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[3/5] Installing FFmpeg..."
  install_pkg "ffmpeg" "ffmpeg" || true
else
  echo "[3/5] ✔ FFmpeg present"
fi

# 4. Warm HyperFrames
HYPERFRAMES_READY="0"
if (( NODE_MAJOR >= NODE_MIN )); then
  echo "[4/5] Warming HyperFrames 0.8.186..."
  if npx --yes hyperframes@0.8.186 --version >/dev/null; then HYPERFRAMES_READY="1"; fi
fi
if [[ "$HYPERFRAMES_READY" == "1" ]]; then
  echo "[4/5] ✔ HyperFrames 0.8.186 ready"
else
  echo "[4/5] ! HyperFrames 0.8.186 is not ready (it needs Node.js $NODE_MIN+ and access to npm)."
fi

# 5. Local Studio Engine Bootstrap (only inside metis-brain). There is no script file with "curl ... | bash".
REPO_ROOT="$PWD"
if [[ -f "${BASH_SOURCE[0]:-}" ]]; then REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; fi
ENGINE_FOUND="0"
ENGINE_READY="0"
if [[ -f "$REPO_ROOT/tools/media/pyproject.toml" ]]; then ENGINE_FOUND="1"; fi
if [[ "$ENGINE_FOUND" == "1" ]] && (( NODE_MAJOR >= NODE_MIN )); then
  echo "[5/5] Metis video engine found (tools/media): installing it..."
  ENGINE_EXTRAS="gemini,reframe,whisper,reference"
  if [[ "$SKIP_OPTIONAL" == "1" ]]; then ENGINE_EXTRAS="gemini"; fi
  if (cd "$REPO_ROOT" && node bin/metis.mjs media setup --yes --extras "$ENGINE_EXTRAS"); then ENGINE_READY="1"; fi
elif [[ "$ENGINE_FOUND" == "0" ]]; then
  echo "[5/5] Metis video engine not found on this computer: it is not part of this installer."
fi

CLEAN_URL="${URL%/}"
if [[ -n "$API_KEY" ]] && command -v claude >/dev/null 2>&1; then
  claude mcp remove metis-brain >/dev/null 2>&1 || true
  claude mcp add --transport http metis-brain "$CLEAN_URL/mcp" --header "Authorization: Bearer $API_KEY"
  echo "  ✔ Claude Code connected to $CLEAN_URL/mcp"
fi

echo ""
MISSING=""
if (( NODE_MAJOR < NODE_MIN )); then MISSING="$MISSING, Node.js $NODE_MIN+"; fi
if ! python_ok; then MISSING="$MISSING, Python 3.$PYTHON_MIN_MINOR+"; fi
if ! command -v ffmpeg >/dev/null 2>&1; then MISSING="$MISSING, FFmpeg"; fi
if [[ "$HYPERFRAMES_READY" != "1" ]]; then MISSING="$MISSING, HyperFrames"; fi

if [[ "$ENGINE_READY" == "1" ]]; then
  echo "✔ Metis video engine installed. Check it with: node bin/metis.mjs media doctor"
elif [[ -n "$MISSING" ]]; then
  echo "✖ Setup incomplete. Missing: ${MISSING#, }"
elif [[ "$ENGINE_FOUND" == "1" ]]; then
  echo "✖ Prerequisites ready, but the Metis video engine setup failed (see the messages above)."
else
  echo "✔ Prerequisites ready."
fi
if [[ "$ENGINE_FOUND" == "0" ]]; then
  echo "! The Metis video engine is NOT installed: this computer cannot render metis:media videos yet."
fi
}

main "$@"
