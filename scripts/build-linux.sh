#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-auto}"
VERSION="${VERSION:-1.0.0-beta}"
LDFLAGS="-s -w -X uploaderplus/internal/version.Current=${VERSION} -X uploaderplus/internal/cli.Version=${VERSION}"

normalize_arch() {
  case "${1:-$(uname -m)}" in
    x86_64|amd64|x64) echo "amd64" ;;
    aarch64|arm64)    echo "arm64" ;;
    i386|i686|386|x86) echo "386" ;;
    all)              echo "all" ;;
    *)                echo "$1" ;;
  esac
}

ARCH="$(normalize_arch "${ARCH:-$(uname -m)}")"

has_webkit_dev() {
  (pkg-config --exists gtk4 && pkg-config --exists webkitgtk-6.0) || \
  (pkg-config --exists gtk+-3.0 && pkg-config --exists webkit2gtk-4.1)
}

if [[ "$MODE" == "auto" ]]; then
  if command -v pkg-config >/dev/null 2>&1 && has_webkit_dev && [[ "$ARCH" != "all" ]]; then
    MODE="desktop"
  else
    MODE="headless"
  fi
fi

mkdir -p dist

if [[ "${SKIP_FRONTEND:-0}" != "1" ]]; then
  if command -v npm >/dev/null 2>&1; then
    echo "[Frontend] Building SolidJS + Tailwind CSS v4 bundle -> assets/dist..."
    if [[ ! -d node_modules ]]; then
      npm ci
    fi
    npm run build
  elif [[ ! -f assets/dist/index.html ]]; then
    echo "Error: assets/dist/index.html not found and npm is unavailable." >&2
    exit 1
  fi
fi

if [[ "$MODE" == "desktop" ]]; then
  OUT="${OUT:-dist/uploaderplus-linux-${ARCH}}"
  echo "[Uploader Plus] Building Linux NATIVE Wails v3 desktop binary (${ARCH}) -> ${OUT}"
  echo "  (Automatically falls back to HTTP/WS server at runtime if DISPLAY/WebKitGTK is unavailable)"
  TAGS=""
  if ! (pkg-config --exists gtk4 && pkg-config --exists webkitgtk-6.0) && pkg-config --exists gtk+-3.0 && pkg-config --exists webkit2gtk-4.1; then
    TAGS="-tags gtk3"
  fi
  CGO_ENABLED=1 go build -trimpath ${TAGS} -ldflags "${LDFLAGS}" -o "${OUT}" .
  echo "Built successfully: ${OUT}"
elif [[ "$ARCH" == "all" ]]; then
  for a in amd64 arm64 386; do
    OUT="dist/uploaderplus-linux-${a}"
    echo "[Uploader Plus] Building Linux HEADLESS binary (${a}) -> ${OUT}"
    GOOS=linux GOARCH="${a}" CGO_ENABLED=0 go build -trimpath -tags headless -ldflags "${LDFLAGS}" -o "${OUT}" .
  done
  echo "Built all Linux headless targets in dist/."
else
  OUT="${OUT:-dist/uploaderplus-linux-${ARCH}}"
  echo "[Uploader Plus] Building Linux HEADLESS pure-Go server binary (${ARCH}) -> ${OUT}"
  GOOS=linux GOARCH="${ARCH}" CGO_ENABLED=0 go build -trimpath -tags headless -ldflags "${LDFLAGS}" -o "${OUT}" .
  echo "Built successfully: ${OUT}"
fi
