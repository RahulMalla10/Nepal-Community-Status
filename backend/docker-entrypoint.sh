#!/bin/sh
set -e

mkdir -p /app/media
chown appuser:appuser /app/media

exec setpriv --reuid=10001 --regid=10001 --clear-groups "$@"
