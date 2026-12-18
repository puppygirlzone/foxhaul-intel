# FoxHaul Intel

Desktop route check for EVE Online haulers. It plans a stargate path, looks up recent public kills, and says whether a freighter, jump freighter, DST, blockade runner, or hauler can dock.

Linux and Windows only. The window is dark, in the same colors as FoxHaul Freight.

## What stays on this machine

Game logs, the EVE login, and route history are not uploaded by themselves. A kill check sends system ids to zKillboard. Logging in sends you to EVE's own login page. The Logs screen can send a report only after you press the button, and only if that build was given a destination. The report preview is the exact text. Route names and game-log text are left out unless you tick the box.

The report destination and the EVE application id are set at build time in `src-tauri/owner.env` (see `owner.env.example`). They are not shown in the app and they are not committed.

## Access lists

NPC stations are checked for ship size. Faction standings are not checked.

A player structure is checked with the logged-in character. EVE answering 200 means that character is on the access list. 403 means they are not. The app does not say a ship can dock unless the structure is large enough and the character is allowed in. An unknown structure is never treated as dockable.

## Run it

```sh
npm install
npm run import-sde
npm test
npm run dev
```

`npm run tauri dev` needs the WebKit and rsvg development packages installed. The star-map import writes `public/universe.json` and `src-tauri/resources/universe.sqlite`. Both belong with the source so a build uses the same snapshot.

## Checks

```sh
npm test
npm run typecheck
npm run test:layout
cargo test --manifest-path guard/Cargo.toml
```

The layout check opens the fixture route at `/?fixture=1` and looks for horizontal overflow at 1280 and 800 pixels.

## Release

Tag `v*` on GitHub. The release workflow builds a Linux deb, rpm, and AppImage, and a Windows NSIS installer. The Windows build is unsigned, so SmartScreen may warn. macOS is not a target.

Set the repository secrets `DISCORD_WEBHOOK_URL` and `EVE_CLIENT_ID` if those builds should be able to send reports and log in to EVE. Empty secrets leave those features off.
