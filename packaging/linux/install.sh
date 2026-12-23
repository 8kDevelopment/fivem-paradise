#!/bin/sh
# Installs FiveM Paradise for the current user. No password is needed on most systems.
#   sh install.sh               install or update
#   sh install.sh --uninstall   remove the app, but keep settings and AI models
set -e
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
DIR="${FP_DIR:-$DATA/fivem-paradise}"
BIN="$HOME/.local/bin"
APPS="$DATA/applications"
ours() { [ -f "$1/resources/app/version.mjs" ] && [ -x "$1/fivem-paradise" ]; }

if [ "$1" = "--uninstall" ]; then
  if ours "$DIR"; then rm -rf "$DIR"; fi
  rm -f "$APPS/fivem-paradise.desktop"
  if [ -L "$BIN/fivem-paradise" ]; then rm -f "$BIN/fivem-paradise"; fi
  echo "FiveM Paradise was removed. Settings and AI models are still in ${XDG_CONFIG_HOME:-$HOME/.config}/fivem-paradise"
  exit 0
fi

if [ "$(id -u)" = 0 ]; then echo "Run this as your normal user, without sudo."; exit 1; fi
if [ "$(uname -m)" != "x86_64" ]; then echo "FiveM Paradise needs a 64-bit Intel or AMD processor."; exit 1; fi
if ! ours "$HERE"; then echo "Files are missing. Unpack the whole archive first."; exit 1; fi
if [ -e "$DIR" ] && ! ours "$DIR"; then echo "$DIR exists and is not FiveM Paradise. Nothing was changed."; exit 1; fi

# The app keeps its web part in a sandbox. Some systems need one permission for that.
allow() {
  if unshare -Ur true 2>/dev/null || [ -u "$1/chrome-sandbox" ]; then return 0; fi
  echo "Your system needs one permission for the app's safety sandbox. It asks for your password."
  if [ "$MODE" = "--update" ] && command -v pkexec >/dev/null; then ROOT=pkexec; else ROOT=sudo; fi
  if $ROOT sh -c 'chown root:root "$1" && chmod 4755 "$1"' sh "$1/chrome-sandbox"; then return 0; fi
  echo "That did not work, so nothing was installed. On Ubuntu, Debian and Mint, use the .deb file instead." >&2
  return 1
}

MODE="$1"
if [ "$HERE" != "$DIR" ]; then
  mkdir -p "$(dirname -- "$DIR")"
  rm -rf "$DIR.new"
  cp -R "$HERE" "$DIR.new"
  if ! allow "$DIR.new"; then rm -rf "$DIR.new"; exit 1; fi
  if [ -e "$DIR" ]; then rm -rf "$DIR.old"; mv "$DIR" "$DIR.old"; fi
  mv "$DIR.new" "$DIR"
  rm -rf "$DIR.old"
else
  allow "$DIR"
fi

mkdir -p "$BIN" "$APPS"
ln -sf "$DIR/fivem-paradise" "$BIN/fivem-paradise"
sed -e "s|@BIN@|\"$DIR/fivem-paradise\"|" -e "s|@ICON@|$DIR/resources/app/icon.png|" "$DIR/fivem-paradise.desktop" > "$APPS/fivem-paradise.desktop"

if [ "$1" != "--update" ]; then
  command -v mono >/dev/null || echo "Optional: install 'mono-devel' (or 'mono' on Arch) with your package manager for the 3D tools and the Explorer tab."
  echo "Done. Open FiveM Paradise from your app menu, or type: fivem-paradise"
fi
