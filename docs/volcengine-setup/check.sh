#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
python3 "$DIR/make.py" && pdftoppm -scale-to 880 -png "$DIR/NeoTalkie-火山引擎开通指南.pdf" "$DIR/page" && python3 "$DIR/proof.py" "$DIR/page-*.png" 304 441
