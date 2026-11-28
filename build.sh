#!/usr/bin/env bash
# 重新生成 content/styles.js 并打包 dist/*.xpi
set -euo pipefail
cd "$(dirname "$0")"
python3 tools/build.py
