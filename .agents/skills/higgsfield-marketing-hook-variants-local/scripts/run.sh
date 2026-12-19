#!/bin/sh
set -eu
exec /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny network*)' python3 -B "$(dirname "$0")/local.py" "$@"
