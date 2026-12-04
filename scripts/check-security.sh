#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
DOCKER=${DOCKER_BIN:-docker}
python3 scripts/security_scan.py --history
python3 -m unittest discover -s scripts -p test_security_scan.py
sh scripts/audit.sh
"$DOCKER" run --rm -v "$PWD/backend:/work" -w /work -v campusclaw-plus-go-cache:/go/pkg golang:1.27.4-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280 go test ./...
