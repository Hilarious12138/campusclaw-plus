#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
DOCKER=${DOCKER_BIN:-docker}
"$DOCKER" run --rm -v "$PWD/frontend:/work" -v "$PWD/scripts/npm-audit.mjs:/npm-audit.mjs:ro" -v campusclaw-plus-audit-node:/work/node_modules -w /work node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 sh -c 'SCARF_ANALYTICS=false npm ci && node /npm-audit.mjs'
"$DOCKER" run --rm -v "$PWD/backend:/work" -w /work -v campusclaw-plus-go-cache:/go/pkg golang:1.27.4-alpine@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280 sh -c 'go run golang.org/x/vuln/cmd/govulncheck@v1.9.0 ./...'
