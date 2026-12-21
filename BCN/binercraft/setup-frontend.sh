#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/binercraft-frontend"
npm install
npm run dev
