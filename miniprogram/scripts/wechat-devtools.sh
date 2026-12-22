#!/bin/sh
set -eu
cli="${NEOTALKIE_WECHAT_CLI:-/Applications/wechatwebdevtools.app/Contents/MacOS/cli}"
if [ ! -x "$cli" ]; then
  echo "请先安装微信开发者工具，或设置 NEOTALKIE_WECHAT_CLI。" >&2
  exit 1
fi
exec "$cli" "$@"
