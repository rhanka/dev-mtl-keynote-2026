#!/bin/sh
# Starts a throwaway headless Chrome with the hardware GPU on port 9479, runs the given shots modes
# against it, then stops it. Usage: sh tools/gpu-shell.sh views mid sizes stress fps
# It loads only this folder's local files. Binary: Playwright's chromium headless shell, if installed.
BIN=$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | tail -1)
[ -x "$BIN" ] || { echo "no headless shell found"; exit 1; }
DIR=$(mktemp -d)
"$BIN" --no-sandbox --remote-debugging-port=9479 --user-data-dir="$DIR" --use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist --allow-file-access-from-files about:blank >"$DIR/log.txt" 2>&1 &
PID=$!
sleep 4
HERE=$(dirname "$0")
for m in "$@"; do CDP=http://127.0.0.1:9479 node "$HERE/shots.mjs" "$m"; done
kill $PID; rm -rf "$DIR"
