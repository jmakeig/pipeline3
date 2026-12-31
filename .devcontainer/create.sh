#!/usr/bin/env bash
# Runs once, when the Codespace is created.
set -eo pipefail
cd "$(dirname "$0")/.."

# nvm returns a non-zero status when the version in .nvmrc isn't installed yet.
source "${NVM_DIR:-/usr/local/share/nvm}/nvm.sh" --no-use
nvm install
nvm alias default "$(cat .nvmrc)"

npm ci
npx playwright install --with-deps chromium webkit
[ -f .env ] || cp .env.example .env
