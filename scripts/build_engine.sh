#!/bin/bash
# The archive engine reads game files with CodeWalker.Core.dll. Point CODEWALKER to your own CodeWalker folder.
set -e
cd "$(dirname "$0")/../engine"
[ -f "$CODEWALKER/CodeWalker.Core.dll" ] || { echo "Set CODEWALKER to the folder that has CodeWalker.Core.dll"; exit 1; }
FACADE=${NETSTANDARD:-/usr/lib/mono/4.7.2-api/Facades/netstandard.dll}
mkdir -p ../app/engine
mcs -nologo -sdk:4.7.2 -platform:x64 -optimize+ -out:../app/engine/fp-engine.exe -r:"$CODEWALKER/CodeWalker.Core.dll" -r:"$CODEWALKER/SharpDX.Mathematics.dll" -r:"$FACADE" -r:System.Web.Extensions.dll -r:System.IO.Compression.dll -r:System.IO.Compression.FileSystem.dll -r:System.Xml.dll engine.cs oiv.cs
cp engine.config ../app/engine/fp-engine.exe.config; cp engine.cs oiv.cs ../app/engine/
echo "app/engine/fp-engine.exe is ready"
