#!/usr/bin/env bash
# M0 step 1: private Node 24 runtime + npm-installed DSH base at C:\AI\Gaea.
# Everything lands under C:\AI\Gaea. Never touches C:\AI\dsh / ~\.dsh / V4 tree.
set -x
cd /c/AI/Gaea || exit 1

NODE_VER=v24.24.0
NODE_DIR="/c/AI/Gaea/runtime/node-${NODE_VER}-win-x64"

# --- 1. Node runtime (download from npmmirror; fallback: copy out of C:\AI\dsh read-only) ---
if [ ! -f "$NODE_DIR/node.exe" ]; then
  mkdir -p /c/AI/Gaea/runtime
  ZIP="/c/AI/Gaea/runtime/node-${NODE_VER}-win-x64.zip"
  curl -L --fail -o "$ZIP" "https://registry.npmmirror.com/-/binary/node/${NODE_VER}/node-${NODE_VER}-win-x64.zip" || echo "curl failed, will try fallback"
  if [ -f "$ZIP" ] && [ -s "$ZIP" ]; then
    tar -xf "$ZIP" -C /c/AI/Gaea/runtime || echo "tar extract failed"
    rm -f "$ZIP"
  fi
  if [ ! -f "$NODE_DIR/node.exe" ]; then
    echo "download failed; fallback: copying runtime from C:\AI\dsh (read-only source)"
    cp -r "/c/AI/dsh/runtime/node-${NODE_VER}-win-x64" "$NODE_DIR" || exit 1
  fi
fi
"$NODE_DIR/node.exe" --version || exit 1

# --- 2. DSH base via npm, pinned exact ---
cat > /c/AI/Gaea/package.json <<'EOF'
{
  "name": "gaea-v5-base",
  "private": true,
  "dependencies": {
    "@deepseek-ai/dsh": "0.3.0-alpha.1"
  }
}
EOF
export PATH="/c/AI/Gaea/runtime/node-${NODE_VER}-win-x64:$PATH"
node --version
npm install --registry=https://registry.npmjs.org --no-audit --no-fund --loglevel=warn || exit 1

# --- 3. verify ---
node -e "console.log('dsh version:', require('/c/AI/Gaea/node_modules/@deepseek-ai/dsh/package.json').version)"
ls /c/AI/Gaea/node_modules/@deepseek-ai | head -30
echo "M0-01 DONE"
