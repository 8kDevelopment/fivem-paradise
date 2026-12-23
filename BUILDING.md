# Build FiveM Paradise from source

The scripts were made for Ubuntu 24.04. They make the Windows and the Linux version on the same computer.

## What you need

```
sudo apt install nodejs npm python3 python3-pip mono-devel nsis ffmpeg unzip curl
npm install
```

You also need your own copy of [CodeWalker](https://www.gta5-mods.com/tools/codewalker-gtav-interactive-3d-map). It is not in this repository.

## Build

```
CODEWALKER=/path/to/CodeWalker npm run engine
npm start            # try the app
npm run windows      # dist/FiveM Paradise Setup <version>.exe
npm run linux        # dist/*.deb and dist/*.tar.gz
```

The version number is in `app/package.json`.

## Folders

| Folder | What is in it |
|---|---|
| `ui` | Every tab and tool. `ui/fw` has the framework templates and `ui/ls` the loading screen |
| `app` | The desktop part: window, saving, connections, AI, updates, and the offline lists in `app/data` |
| `engine` | The program that reads and writes game archives, in C# |
| `packaging` | Installers for Windows and Linux |
| `scripts` | The build scripts |
| `vendor-src` | Entry file for the 3D library. `npm run three` makes `app/models.js` |

`scripts/build_ui.py` joins the files in `ui` into `app/index.html`. That file is made new each time, so change the files in `ui` instead.
