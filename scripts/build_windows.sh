#!/bin/bash
# Makes dist/FiveM Paradise Setup <version>.exe on Linux
. "$(dirname "$0")/common.sh"
electron win32; llama win32 win-x64 win-x64-vulkan
if ! ls build/vc/msvc_runtime-*.data >/dev/null 2>&1; then mkdir -p build/vc; python3 -m pip download -q --no-deps --only-binary=:all: --platform win_amd64 --python-version 312 --implementation cp -d build/vc msvc-runtime; (cd build/vc && unzip -qo *.whl); fi
S=build/stage; rm -rf $S; mkdir -p $S; unzip -qo "build/electron-v$ELECTRON-win32-x64.zip" -d $S
mv $S/electron.exe "$S/FiveM Paradise.exe"; find $S/locales -type f ! -name en-US.pak -delete; rm -f $S/resources/default_app.asar $S/version
cp build/vc/msvc_runtime-*.data/data/Scripts/{msvcp140,vcruntime140,vcruntime140_1}.dll $S/
cp -r app $S/resources/app; cp -r build/node-win32/node_modules $S/resources/app/; cp THIRD-PARTY.txt $S/resources/app/
node packaging/windows/brand.mjs "$S/FiveM Paradise.exe" "$VERSION"
python3 scripts/uninstall_list.py $S build/files.nsh
makensis -V2 -NOCD "-DVERSION=$VERSION" "-DSTAGE=$ROOT/$S" "-DLIST=$ROOT/build/files.nsh" "-DOUT=$ROOT/dist/FiveM Paradise Setup $VERSION.exe" "-DICON=$ROOT/packaging/windows/icon.ico" packaging/windows/setup.nsi
ls -la dist
