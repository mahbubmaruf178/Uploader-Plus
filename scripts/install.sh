#!/usr/bin/env bash
set -euo pipefail

REPO="mahbubmaruf178/uploader-plus"
BIN_NAME="uploaderplus"
VERSION="latest"
VARIANT="headless"
INSTALL_DIR=""
PORT=""
ENABLE_PUBLIC=0
ENABLE_AUTOSTART=0
START_DAEMON=0
SKIP_VERIFY=0

usage() {
  cat <<EOF
Uploader Plus automatic installer (Linux)

Usage:
  wget -qO- https://raw.githubusercontent.com/${REPO}/main/scripts/install.sh | bash
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/install.sh | bash
  curl -fsSL https://raw.githubusercontent.com/${REPO}/main/scripts/install.sh | bash -s -- [options]

Options:
  --version <tag>   Install a specific release tag (default: latest)
  --headless        Install headless server binary (default)
  --desktop         Install desktop binary (Linux x64 only)
  --dir <path>      Custom install directory (default: /usr/local/bin or ~/.local/bin)
  --port <port>     Set ServerPort (1-65535)
  --public          Bind to 0.0.0.0 for LAN/VPS access
  --autostart       Enable automatic startup on boot
  --start           Start the background daemon after install
  --no-verify       Skip SHA-256 checksum verification
  -h, --help        Show this help message
EOF
}

die() {
  echo "Error: $*" >&2
  exit 1
}

warn() {
  echo "Warning: $*" >&2
}

info() {
  echo "==> $*"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)
      [[ $# -ge 2 ]] || die "--version requires a release tag"
      VERSION="$2"
      shift 2
      ;;
    --headless)
      VARIANT="headless"
      shift
      ;;
    --desktop)
      VARIANT="desktop"
      shift
      ;;
    --dir)
      [[ $# -ge 2 ]] || die "--dir requires a directory path"
      INSTALL_DIR="$2"
      shift 2
      ;;
    --port)
      [[ $# -ge 2 ]] || die "--port requires a port number"
      PORT="$2"
      shift 2
      ;;
    --public)
      ENABLE_PUBLIC=1
      shift
      ;;
    --autostart)
      ENABLE_AUTOSTART=1
      shift
      ;;
    --start)
      START_DAEMON=1
      shift
      ;;
    --no-verify)
      SKIP_VERIFY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "Unknown option: $1 (use --help for usage)"
      ;;
  esac
done

if [[ -n "$PORT" ]]; then
  if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1 || PORT > 65535 )); then
    die "Invalid port '$PORT' (must be an integer between 1 and 65535)"
  fi
fi

if [[ "$VERSION" != "latest" && "$VERSION" != v* ]]; then
  VERSION="v${VERSION}"
fi

OS="$(uname -s)"
if [[ "$OS" != "Linux" ]]; then
  die "Unsupported OS '$OS'. For Windows binaries, download from: https://github.com/${REPO}/releases/latest"
fi

RAW_ARCH="$(uname -m)"
case "$RAW_ARCH" in
  x86_64|amd64)
    ARCH="x64"
    ;;
  aarch64|arm64)
    ARCH="arm64"
    ;;
  i386|i686|x86)
    ARCH="x86"
    ;;
  *)
    die "Unsupported architecture '$RAW_ARCH' (supported: x86_64, arm64/aarch64, i386/i686)"
    ;;
esac

if [[ "$VARIANT" == "desktop" ]]; then
  if [[ "$ARCH" != "x64" ]]; then
    die "Desktop binary is only available for Linux x64 (detected: ${ARCH}). Use --headless instead."
  fi
  ASSET="UploaderPlus-Linux-x64"
else
  ASSET="UploaderPlus-Linux-${ARCH}-headless"
fi

if [[ "$VERSION" == "latest" ]]; then
  BASE_URL="https://github.com/${REPO}/releases/latest/download"
else
  BASE_URL="https://github.com/${REPO}/releases/download/${VERSION}"
fi

download_file() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 3 --retry-delay 1 -o "$dest" "$url"
  elif command -v wget >/dev/null 2>&1; then
    wget -q --tries=3 -O "$dest" "$url"
  else
    die "Neither curl nor wget is installed. Please install one and retry."
  fi
}

verify_checksum() {
  local file_path="$1"
  local checksums_path="$2"
  local asset_name="$3"

  local expected
  expected="$(awk -v name="$asset_name" '$2 == name || $2 == ("*" name) { print $1; exit }' "$checksums_path")"
  if [[ -z "$expected" ]]; then
    warn "No checksum entry found for ${asset_name}; skipping verification."
    return 0
  fi

  local actual=""
  if command -v sha256sum >/dev/null 2>&1; then
    actual="$(sha256sum "$file_path" | awk '{ print $1 }')"
  elif command -v shasum >/dev/null 2>&1; then
    actual="$(shasum -a 256 "$file_path" | awk '{ print $1 }')"
  else
    warn "Neither sha256sum nor shasum is installed; skipping checksum verification."
    return 0
  fi

  if [[ "$actual" != "$expected" ]]; then
    die "SHA-256 mismatch for ${asset_name} (expected ${expected}, got ${actual})"
  fi
  info "Checksum verified (SHA-256 OK)"
}

resolve_install_dir() {
  USE_SUDO=0
  if [[ -n "$INSTALL_DIR" ]]; then
    if [[ -d "$INSTALL_DIR" && ! -w "$INSTALL_DIR" ]]; then
      if [[ "$(id -u)" -ne 0 ]] && command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
        USE_SUDO=1
      elif [[ "$(id -u)" -ne 0 ]]; then
        die "Directory '${INSTALL_DIR}' is not writable. Re-run with sudo or choose a writable --dir."
      fi
    elif [[ ! -d "$INSTALL_DIR" ]]; then
      local parent
      parent="$(dirname "$INSTALL_DIR")"
      if [[ ! -w "$parent" ]]; then
        if [[ "$(id -u)" -ne 0 ]] && command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
          USE_SUDO=1
        elif [[ "$(id -u)" -ne 0 ]]; then
          die "Cannot create '${INSTALL_DIR}' (parent '${parent}' is not writable). Re-run with sudo or choose another --dir."
        fi
      fi
    fi
    return 0
  fi

  if [[ "$(id -u)" -eq 0 ]] || [[ -w /usr/local/bin ]]; then
    INSTALL_DIR="/usr/local/bin"
  elif command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
    INSTALL_DIR="/usr/local/bin"
    USE_SUDO=1
  else
    INSTALL_DIR="${HOME}/.local/bin"
  fi
}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

info "Downloading ${ASSET} (${VERSION})..."
download_file "${BASE_URL}/${ASSET}" "${TMP_DIR}/${ASSET}"

if [[ "$SKIP_VERIFY" -eq 0 ]]; then
  if download_file "${BASE_URL}/checksums.txt" "${TMP_DIR}/checksums.txt"; then
    verify_checksum "${TMP_DIR}/${ASSET}" "${TMP_DIR}/checksums.txt" "$ASSET"
  else
    warn "Could not download checksums.txt; skipping checksum verification."
  fi
fi

resolve_install_dir
BIN_PATH="${INSTALL_DIR}/${BIN_NAME}"

info "Installing to ${BIN_PATH}..."
if [[ "$USE_SUDO" -eq 1 ]]; then
  sudo mkdir -p "$INSTALL_DIR"
  sudo install -m 0755 "${TMP_DIR}/${ASSET}" "$BIN_PATH"
else
  mkdir -p "$INSTALL_DIR"
  install -m 0755 "${TMP_DIR}/${ASSET}" "$BIN_PATH"
fi

if [[ ":${PATH}:" != *":${INSTALL_DIR}:"* ]]; then
  warn "${INSTALL_DIR} is not in your PATH. Add it with:"
  echo "    export PATH=\"${INSTALL_DIR}:\$PATH\""
fi

if [[ "$ENABLE_PUBLIC" -eq 1 ]]; then
  if [[ -n "$PORT" ]]; then
    info "Enabling public access on port ${PORT}..."
    "$BIN_PATH" public -p "$PORT"
  else
    info "Enabling public access..."
    "$BIN_PATH" public
  fi
elif [[ -n "$PORT" ]]; then
  info "Setting default port to ${PORT}..."
  "$BIN_PATH" config set-port "$PORT"
fi

if [[ "$ENABLE_AUTOSTART" -eq 1 ]]; then
  info "Enabling startup on boot..."
  AS_ARGS=(autostart enable)
  [[ "$ENABLE_PUBLIC" -eq 1 ]] && AS_ARGS+=(--all)
  [[ -n "$PORT" ]] && AS_ARGS+=(-p "$PORT")
  "$BIN_PATH" "${AS_ARGS[@]}"
fi

if [[ "$START_DAEMON" -eq 1 ]]; then
  info "Starting background daemon..."
  DM_ARGS=(daemon start)
  [[ "$ENABLE_PUBLIC" -eq 1 ]] && DM_ARGS+=(--all)
  [[ -n "$PORT" ]] && DM_ARGS+=(-p "$PORT")
  "$BIN_PATH" "${DM_ARGS[@]}"
fi

echo
echo "Uploader Plus installed successfully!"
echo "  Binary: ${BIN_PATH}"
"$BIN_PATH" version || true
echo
echo "Quick start commands:"
echo "  ${BIN_NAME} serve --all -p 8080         # Run web server accessible on your IP"
echo "  ${BIN_NAME} daemon start --all          # Start in the background"
echo "  ${BIN_NAME} autostart enable --all      # Start automatically on boot"
echo "  ${BIN_NAME} public                      # Allow LAN/VPS IP access in config.toml"
echo "  ${BIN_NAME} update                      # Update to the latest release"
