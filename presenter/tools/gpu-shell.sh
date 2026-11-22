#!/bin/sh
# Runs a presenter tool in a throwaway headless Chrome that uses the hardware GPU (port 9478), then stops it.
#   sh presenter/tools/gpu-shell.sh fps.mjs          sh presenter/tools/gpu-shell.sh verify.mjs run file frame
# Loads local files only. Binary: Playwright's chromium headless shell, if installed (same as tools/build-site.mjs).
BIN=$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | tail -1)
[ -x "$BIN" ] || { echo "no headless shell found"; exit 1; }
DIR=$(mktemp -d "${TMPDIR:-/tmp}/pz-gpu.XXXXXX")
"$BIN" --no-sandbox --remote-debugging-port=9478 --user-data-dir="$DIR" --use-angle=gl-egl --enable-gpu --ignore-gpu-blocklist --autoplay-policy=no-user-gesture-required about:blank >"$DIR/log.txt" 2>&1 &
PID=$!
trap "kill $PID 2>/dev/null" EXIT HUP INT TERM
sleep 3
HERE=$(dirname "$0"); TOOL=$1; shift
CDP=http://127.0.0.1:9478 node "$HERE/$TOOL" "$@"; RC=$?
kill $PID; rm -rf "$DIR"; exit $RC
