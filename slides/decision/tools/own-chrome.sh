#!/bin/sh
# Runs the given shots modes in a throwaway headless Chrome of our own (port 9481), then stops it.
# Usage: sh tools/own-chrome.sh [gpu|sw] views live mid ...   (gpu: hardware GPU through ANGLE/EGL, for fps)
BIN=$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | tail -1)
[ -x "$BIN" ] || { echo "no headless shell found"; exit 1; }
KIND=$1; shift
DIR=$(mktemp -d)
if [ "$KIND" = gpu ]; then FLAGS="--use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist"; else FLAGS=""; fi
"$BIN" --no-sandbox --remote-debugging-port=9481 --user-data-dir="$DIR" $FLAGS --autoplay-policy=no-user-gesture-required --allow-file-access-from-files about:blank >"$DIR/log.txt" 2>&1 &
PID=$!
sleep 3
HERE=$(dirname "$0")
for m in "$@"; do CDP=http://127.0.0.1:9481 node "$HERE/shots.mjs" $m; done
kill $PID; sleep 0.5; rm -rf "$DIR"
