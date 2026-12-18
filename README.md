# FoxHaul Intel

Desktop route check for EVE Online haulers. You give it a start and a destination, pick the ship, and it plans the stargate path and looks up recent public kills before you accept the contract.

Highsec only, or the shortest path. You can name systems to avoid, or paste a route you already have (`Jita > Perimeter > Urlen`). Kills come from zKillboard: freighter, jump freighter, DST, blockade runner, and hauler losses, plus fights sitting on a gate. NPC stations are checked for ship size. Faction standings are not. A player structure is only called dockable when it is large enough and EVE says the logged-in character is on the access list. An unknown structure is never treated as dockable.

A jump freighter still gets the stargate path. Cynos are not planned.

Linux and Windows, in the same dark colors as FoxHaul Freight. There is no macOS build.

## Install

Installers are on the [releases page](https://github.com/puppygirlzone/foxhaul-intel/releases). The star map is in the package. You do not download a separate SDE. After it is installed it shows up as FoxHaul Intel.

Fedora, Nobara, and other RPM systems:

```sh
sudo dnf install ./FoxHaul.Intel-*-x86_64.rpm
```

Debian and Ubuntu:

```sh
sudo apt install ./FoxHaul.Intel_*_amd64.deb
```

On other Linux systems, download the AppImage, mark it executable, and run it. On Windows, run the setup. It is unsigned, so SmartScreen may warn before it opens.

The v0.1.2 packages open and then say the star map snapshot is missing. The file is in that package, but the app looks in the wrong place. Install a newer release.

## What stays on this machine

Game logs, the EVE login, and the routes you type are not uploaded on their own. A kill check sends system ids to zKillboard. Logging in sends you to EVE's own login page. The Logs screen can send a report only after you press the button, and only if that build was given a destination. The preview is the exact text that would be sent. Route names and game-log text are left out unless you tick the box.

## Building it

```sh
npm install
npm run import-sde
npm test
npm run dev
```

`npm run tauri dev` needs the WebKit and rsvg development packages. The import writes `public/universe.json` and `src-tauri/resources/universe.sqlite`. Both are committed so a build uses the same snapshot.

Tauri keeps the `resources/` directory when it packs the app. The running app has to open `resources/universe.sqlite` inside its resource folder. On Linux that is `/usr/lib/FoxHaul Intel/resources/universe.sqlite`. Looking up a bare `universe.sqlite` next to that folder is what made 0.1.2 claim the snapshot was missing.

```sh
npm test
npm run typecheck
npm run test:layout
cargo test --manifest-path guard/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

The layout check opens the fixture route at `/?fixture=1` and looks for horizontal overflow at 1280 and 800 pixels.

Tag `v*` on GitHub to publish a Linux deb, rpm, and AppImage, and a Windows installer. Set the repository secrets `DISCORD_WEBHOOK_URL` and `EVE_CLIENT_ID` if those builds should send reports and log in to EVE. Empty secrets leave those features off. Locally, the same two values go in `src-tauri/owner.env` (see `owner.env.example`). They are not shown in the app and they are not committed.
