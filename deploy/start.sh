#!/usr/bin/env bash
# Container entrypoint: virtual display, VNC, Caddy, bb server, and a Chromium that is restarted if it ever exits.
set -euo pipefail
: "${BB_TOKEN:?set BB_TOKEN}" "${GUI_PASSWORD:?set GUI_PASSWORD}"
export PORT="${PORT:-8080}"
APP_DIR="${BB_APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
DATA_DIR="${BB_DATA_DIR:-/data}"
CHROME_DIR="$DATA_DIR/chrome"
GRACE="${BB_SHUTDOWN_GRACE:-10}" # seconds Chromium gets to flush the save (IndexedDB) after SIGTERM before SIGKILL
mkdir -p "$CHROME_DIR" "$DATA_DIR/backups"
rm -f "$CHROME_DIR"/Singleton* # stale locks from the previous container

Xvfb :99 -screen 0 1600x900x24 -nolisten tcp &
sleep 1
x11vnc -display :99 -forever -shared -nopw -localhost -rfbport 5900 -quiet &
websockify --web /usr/share/novnc 127.0.0.1:6080 127.0.0.1:5900 &

GUI_HASH="$(caddy hash-password --plaintext "$GUI_PASSWORD")"
export GUI_HASH
caddy run --config "$APP_DIR/deploy/Caddyfile" --adapter caddyfile &

node "$APP_DIR/server/index.js" &

(
  while true; do
    # Background throttling off: the game must run at full speed while nobody is watching.
    # Local-network-access checks off: the https game page talks to ws://localhost (Remote API + rpc.js).
    chromium --no-sandbox --no-first-run --no-default-browser-check --disable-dev-shm-usage \
      --user-data-dir="$CHROME_DIR" --remote-debugging-address=127.0.0.1 --remote-debugging-port="$BB_CDP_PORT" \
      --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
      --disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,CalculateNativeWinOcclusion \
      --hide-crash-restore-bubble --disable-session-crashed-bubble --password-store=basic \
      --window-position=0,0 --window-size=1600,900 --app=https://bitburner-official.github.io/ || true
    echo "chromium exited; restarting in 3s"
    sleep 3
  done
) &
LOOP_PID=$!

# This script is PID 1, which ignores SIGTERM unless it has a handler. Without one, Railway's stop (deploy, restart,
# resize) ends in SIGKILL and Chromium dies mid-write. Stop the restart loop, give Chromium a SIGTERM and up to
# $GRACE seconds to flush the game save, then kill whatever is left.
STOPPING=0
shutdown() {
  [ "$STOPPING" = 1 ] && return
  STOPPING=1
  echo "stop signal received; stopping Chromium (up to ${GRACE}s)"
  kill "$LOOP_PID" 2>/dev/null || true
  pkill -TERM -f -- "--user-data-dir=$CHROME_DIR" 2>/dev/null || true
  for ((i = 0; i < GRACE * 2; i++)); do
    pgrep -f -- "--user-data-dir=$CHROME_DIR" >/dev/null 2>&1 || break
    sleep 0.5
  done
  pkill -KILL -f -- "--user-data-dir=$CHROME_DIR" 2>/dev/null || true
  exit 0
}
trap shutdown TERM INT
# Whatever way this script ends (stop signal, or a core process dying), take the other children down with it.
# shellcheck disable=SC2046
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT

wait -n
echo "a core process exited; stopping container so Railway restarts it"
exit 1
