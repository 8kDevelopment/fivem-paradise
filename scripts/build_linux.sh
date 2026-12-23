#!/bin/bash
# Makes the .deb and the portable .tar.gz in dist/
. "$(dirname "$0")/common.sh"
V=$VERSION; electron linux; llama linux linux-x64 linux-x64-vulkan
rm -rf build/lstage; mkdir -p build/lstage/fivem-paradise; A=$ROOT/build/lstage/fivem-paradise; unzip -qo "build/electron-v$ELECTRON-linux-x64.zip" -d "$A"
mv "$A/electron" "$A/fivem-paradise"; find "$A/locales" -type f ! -name en-US.pak -delete; rm -f "$A/resources/default_app.asar" "$A/version"
cp -r app "$A/resources/app"; cp -r build/node-linux/node_modules "$A/resources/app/"
sed 's/, Microsoft Visual C++ Runtime//' THIRD-PARTY.txt > "$A/resources/app/THIRD-PARTY.txt"
cp packaging/linux/fivem-paradise.desktop packaging/linux/install.sh "$A/"; chmod -R u+rwX,go+rX,go-w "$A"; chmod 755 "$A/chrome-sandbox" "$A/install.sh"
T="dist/fivem-paradise-$V-linux-x64.tar.gz"; tar czf "$T" --owner=0 --group=0 -C build/lstage fivem-paradise
D=build/lstage/deb; mkdir -p $D/DEBIAN $D/opt $D/usr/bin $D/usr/share/applications $D/usr/share/doc/fivem-paradise; cp -al "$A" $D/opt/fivem-paradise 2>/dev/null || cp -r "$A" $D/opt/fivem-paradise
rm $D/opt/fivem-paradise/install.sh $D/opt/fivem-paradise/fivem-paradise.desktop; rm $D/opt/fivem-paradise/chrome-sandbox; cp "$A/chrome-sandbox" $D/opt/fivem-paradise/; chmod 4755 $D/opt/fivem-paradise/chrome-sandbox
ln -s ../../opt/fivem-paradise/fivem-paradise $D/usr/bin/fivem-paradise
sed -e 's|@BIN@|/usr/bin/fivem-paradise|' -e 's|@ICON@|fivem-paradise|' packaging/linux/fivem-paradise.desktop > $D/usr/share/applications/fivem-paradise.desktop
for s in 48 128 256; do mkdir -p $D/usr/share/icons/hicolor/${s}x$s/apps; ffmpeg -v error -y -i app/icon.png -vf scale=$s:$s:flags=lanczos $D/usr/share/icons/hicolor/${s}x$s/apps/fivem-paradise.png; done
cp "$A/resources/app/THIRD-PARTY.txt" $D/usr/share/doc/fivem-paradise/copyright
cat > $D/DEBIAN/control <<C
Package: fivem-paradise
Version: $V
Architecture: amd64
Maintainer: FiveM Paradise <fivem-paradise@localhost>
Installed-Size: $(du -sk $D/opt | cut -f1)
Section: devel
Priority: optional
Depends: libc6 (>= 2.34), libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libgbm1, libatspi2.0-0t64 | libatspi2.0-0, libxkbcommon0, libdrm2, libnotify4, xdg-utils, tar
Recommends: mono-devel, libvulkan1, pkexec | policykit-1, libsecret-1-0
Description: Tools for making FiveM servers and GTA V mods
 Converts mods, builds cars, clothing, props, maps, scripts and frameworks,
 and explains code with an AI that runs on your own computer.
C
find $D -type d -exec chmod 755 {} +; dpkg-deb --root-owner-group -Zxz -z6 --build $D "dist/fivem-paradise_${V}_amd64.deb"; ls -la dist
