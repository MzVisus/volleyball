#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

pause() { read -n 1 -s -r -p "Press any key to close..."; echo; }

if ! command -v npm >/dev/null 2>&1; then
  echo "找不到 npm，請先安裝 Node.js：https://nodejs.org/"
  pause
  exit 1
fi

# 第一次執行（或上次安裝未完成）時安裝套件
if [ ! -x node_modules/.bin/vite ]; then
  echo "Installing dependencies..."
  if ! npm ci; then
    echo "套件安裝失敗，請檢查網路後再試一次。"
    pause
    exit 1
  fi
fi

echo "Starting ACE POINT 3D Volleyball Server... (Ctrl+C to stop)"
# --open：伺服器就緒後才開啟瀏覽器
npm run dev -- --open
pause
