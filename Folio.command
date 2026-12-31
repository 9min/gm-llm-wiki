#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
  nvm use 24 >/dev/null 2>&1 || true
fi
if ! command -v npm >/dev/null; then
  echo "Node.js 24를 설치한 후 다시 실행하세요. https://nodejs.org/"
  read -r -p "Enter로 종료"
  exit 1
fi
exec npm start -- --open
