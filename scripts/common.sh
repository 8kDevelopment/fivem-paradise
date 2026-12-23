# Shared by the build scripts. Everything that is downloaded or built goes into build/ and dist/
set -e
cd "$(dirname "${BASH_SOURCE[0]}")/.."
ROOT=$PWD; ELECTRON=45.8.2;
VERSION=$(node -p "require('./app/package.json').version.replace(/^(\d+\.\d+)\.0$/,'\$1')")
mkdir -p build dist
python3 scripts/build_ui.py
[ -f app/engine/fp-engine.exe ] || { echo "Build the archive engine first: CODEWALKER=/path/to/CodeWalker bash scripts/build_engine.sh"; exit 1; }
electron() { # os
  local f="build/electron-v$ELECTRON-$1-x64.zip"
  [ -f "$f" ] || curl -fL --retry 3 -o "$f" "https://github.com/electron/electron/releases/download/v$ELECTRON/electron-v$ELECTRON-$1-x64.zip"
}
llama() { # npm-os keep...   Exact library versions are in packaging/llama/package-lock.json
  local os=$1 to="build/node-$1" m; shift; m="$to/node_modules"
  [ -f "$to/.done" ] && return
  rm -rf "$to"; mkdir -p "$to"; cp packaging/llama/package*.json "$to/"
  (cd "$to" && npm ci --os="$os" --cpu=x64 --libc=glibc --ignore-scripts --no-audit --no-fund)
  for d in "$m"/@node-llama-cpp/*; do case " $* " in *" $(basename "$d") "*) ;; *) rm -rf "$d" ;; esac; done
  # leave out files that the app never reads: type lists, debug maps, guides and the library's own C++ source
  find "$m" -type f \( -name '*.d.ts' -o -name '*.d.cts' -o -name '*.d.mts' -o -name '*.map' -o -name '*.lib' -o -iname 'readme*.md' -o -iname 'changelog*.md' -o -iname 'history*.md' \) -delete
  rm -rf "$m"/node-llama-cpp/{bins,templates} "$m"/node-llama-cpp/llama/{addon,cmake,grammars,patches,profiles,toolchains,xpack,gpuInfo,gitRelease.bundle,CMakeLists.txt,.clang-format}
  touch "$to/.done"
}
