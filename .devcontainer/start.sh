#!/usr/bin/env bash
# Runs every time the Codespace starts.
set -eo pipefail
cd "$(dirname "$0")/.."

source "${NVM_DIR:-/usr/local/share/nvm}/nvm.sh" --no-use
nvm use

# Docker can take a few seconds to become available.
timeout 60 bash -c 'until docker info >/dev/null 2>&1; do sleep 1; done'

npm run db:start
npm run db:apply
