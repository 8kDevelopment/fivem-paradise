"""Writes the list of files the uninstaller may remove: only what the installer put there."""
import os, sys
stage, out = sys.argv[1:]
top = [f for f in os.listdir(stage) if os.path.isfile(os.path.join(stage, f))]
with open(out, 'w') as o:
    for f in sorted(top): o.write(f'Delete "$INSTDIR\\{f}"\n')
    o.write('RMDir /r "$INSTDIR\\resources\\app"\nRMDir "$INSTDIR\\resources"\nDelete "$INSTDIR\\locales\\en-US.pak"\nRMDir "$INSTDIR\\locales"\n')
