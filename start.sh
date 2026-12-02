#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

export PYTHONDONTWRITEBYTECODE=1
if [ ! -x .venv/bin/python ]; then
    python3 -m venv .venv
fi
.venv/bin/python -m pip install -r backend/requirements.txt
if [ ! -f .realkyc/identity-models/face-landmarker.task ]; then
    .venv/bin/python setup_identity_models.py --camera-only
fi
if [ ! -x frontend/node_modules/.bin/vite ] ||
   [ ! -f frontend/node_modules/@clerk/react/package.json ] ||
   [ ! -f frontend/node_modules/@clerk/ui/package.json ]; then
    npm --prefix frontend ci
fi
npm --prefix frontend run build
exec .venv/bin/python backend/main.py
