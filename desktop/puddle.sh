#!/bin/sh
# Starts Puddle.
#
# Chromium (which draws Puddle's window) normally runs inside a sandbox. On some Linux systems
# the sandbox cannot start for an app that was unpacked from an archive instead of installed
# by a package manager. If the first start fails straight away, Puddle is started again
# without the sandbox. Puddle only ever loads its own files from this folder and never
# touches the network, so that is safe here.
HERE="$(dirname "$(readlink -f "$0")")"
START=$(date +%s)
"$HERE/puddle-bin" "$@" 2>/dev/null
CODE=$?
if [ "$CODE" -ne 0 ] && [ $(( $(date +%s) - START )) -lt 5 ]; then
  exec "$HERE/puddle-bin" --no-sandbox "$@"
fi
exit "$CODE"
