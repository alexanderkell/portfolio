#!/bin/bash
# Double-click to open your portfolio editor. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null; then
  echo "Node.js is needed first. Install it from https://nodejs.org, then try again."
  read -r -p "Press Return to close."
  exit 1
fi
[ -d node_modules ] || npm install || exit 1
node src/server.mjs --open
