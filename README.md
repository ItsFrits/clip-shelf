# Clip Shelf

Browse, tag and organize gameplay clips that are spread over many folders, then drag them straight into your video editor.

- Watches the folders you choose, live. Your files are never changed or moved.
- Plays a clip with **all** its audio tracks at once (game audio, mic, ...), each with its own volume and level meter. Works for tracks inside the mp4 and for a separate mic file with the same name (Radeon ReLive style).
- Tags (many per clip), notes, star ratings, and a status per clip: new, watched (played to the end), tagged, used.
- Search, filter by status, tag, rating, date and folder. Random clip, picked from the current results.
- Drag one or many clips to the video editor of your choice.
- Duplicates (same name and size in several folders) are merged into one clip.
- Every keyboard shortcut can be changed in Settings.
- Updates itself from GitHub Releases.

## Install

Everything is on the [latest release](https://github.com/ItsFrits/clip-shelf/releases/latest).

### Windows

Download `clip-shelf-<version>-setup.exe` and run it. The installer is not code signed yet, so Windows SmartScreen shows "unknown publisher" the first time. Click _More info_, then _Run anyway_.

### Linux

Download `clip-shelf-x86_64.AppImage`, put it in a folder where it can stay (it replaces itself when it updates), make it executable and start it:

```bash
chmod +x clip-shelf-x86_64.AppImage
./clip-shelf-x86_64.AppImage
```

An AppImage needs FUSE 2, which not every distribution installs by itself:

- Arch: `sudo pacman -S fuse2`
- Ubuntu 24.04 and newer: `sudo apt install libfuse2t64`

If you run Wayland and dragging clips into another program does not work, close Clip Shelf and start it like this:

```bash
./clip-shelf-x86_64.AppImage --ozone-platform=x11
```

The Linux version is new and less tested than the Windows one.

## Develop

```bash
npm install
npm run dev
```

Other scripts:

| Command             | What it does                                                                     |
| ------------------- | -------------------------------------------------------------------------------- |
| `npm run typecheck` | Type check main process and interface                                            |
| `npm test`          | Unit and integration tests (they make small test videos with the bundled ffmpeg) |
| `npm run e2e`       | Build the app and click through the main flows on a temporary library            |
| `npm run build:win` | Build the Windows installer into `dist/`                                         |

If `npm run dev` says the Electron binary is missing, run `node node_modules/electron/install.js` once.

## Release a new version

1. Write what changed under `## Unreleased` in `CHANGELOG.md`.
2. On a clean `main`: `npm run release -- X.Y.Z`. This sets the version, runs the checks, commits, pushes and tags `vX.Y.Z`.
3. GitHub Actions builds the Windows installer and the Linux AppImage and publishes them as one release. Installed copies of the app download it by themselves.

## Where the data lives

In `%APPDATA%\Clip Shelf` on Windows and `~/.config/Clip Shelf` on Linux:

- `userdata.json` - your tags, notes, ratings, folders and settings (this is the one that matters, `backups/` has daily copies)
- `index.json` - what the scanner found, can be deleted any time, it is rebuilt
- `clip-cache/` - thumbnails and copies of extra audio tracks, can be deleted any time

## Project layout

```
src/main      Electron main process: folder scanning and watching, thumbnails, audio extraction, drag out, updates
src/preload   The small bridge between main process and interface
src/renderer  The interface (React)
src/shared    Types and logic used by both sides (including the list of keyboard actions)
tests         Vitest tests
```
