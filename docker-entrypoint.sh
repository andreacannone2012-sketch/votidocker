#!/bin/sh
set -eu
mkdir -p /app/data
if [ "$(id -u)" = "0" ]; then
  chown -R voti:voti /app/data
  exec su-exec voti node server-dist/index.js
fi
exec node server-dist/index.js
