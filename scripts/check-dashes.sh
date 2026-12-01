#!/usr/bin/env bash
# Fail if any Markdown, TypeScript, JSON, YAML or shell file contains an em dash.
set -euo pipefail
cd "$(dirname "$0")/.."
if grep -rIl --include='*.md' --include='*.ts' --include='*.json' --include='*.yml' --include='*.mjs' --include='*.sh' $'\xe2\x80\x94' . --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist --exclude=package-lock.json; then
  echo "em dash found in the files above" >&2
  exit 1
fi
echo "no em dashes"
