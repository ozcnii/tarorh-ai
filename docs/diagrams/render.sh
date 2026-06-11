#!/usr/bin/env bash
# Перегенерация SVG-схем из исходников Mermaid (docs/diagrams/src/*.mmd).
# Запускать после любой правки .mmd: ./docs/diagrams/render.sh
set -euo pipefail
cd "$(dirname "$0")"
for f in src/*.mmd; do
  out="$(basename "${f%.mmd}").svg"
  npx -y @mermaid-js/mermaid-cli -i "$f" -o "$out" -b white >/dev/null
  echo "rendered $out"
done
