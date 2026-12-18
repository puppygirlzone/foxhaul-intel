# FoxHaul Intel

Check a haul before you accept it.

Type a start and a destination, pick the ship, and it plans the stargate path. It then looks up recent public kills on that path. Linux and Windows. There is no macOS build. The window uses the same dark colours as FoxHaul Freight.

## Install

Installers are on the [releases page](https://github.com/puppygirlzone/foxhaul-intel/releases). The star map is in the package. You do not download a separate SDE. After it is installed, it shows up as FoxHaul Intel.

Fedora, Nobara, and other RPM systems: download the `.rpm` from that page, open a terminal in the folder you downloaded it to, then run:

```sh
sudo dnf install ./FoxHaul.Intel-*-x86_64.rpm
```

Debian and Ubuntu, same idea, from the folder that has the `.deb`:

```sh
sudo apt install ./FoxHaul.Intel_*_amd64.deb
```

On other Linux systems, download the AppImage, mark it executable, and run it. On Windows, run the setup. It is unsigned, so SmartScreen may warn before it opens.

The 0.1.2 packages open and then say the star map snapshot is missing. The file is in that package, but the app looks in the wrong place. Install a newer release.

## Using it

**From** and **To** take a system or a station. Caps do not matter. `jita` finds Jita, and the suggestion list stays up until the field matches the real spelling, so you can click it.

**Ship** is Freighter, Jump freighter, DST, Blockade runner, or Hauler. **Path** is Highsec only or Shortest. **Kills from** is the last 1 hour, 6 hours, 24 hours, 72 hours, or 7 days.

**Avoid** is a comma-separated list, like `Uedama, Sivala`. If you already have a route, paste it under **Or paste a route** as `Jita > Perimeter > Urlen`.

Then press **Check route**.

The map is highsec, lowsec, and nullsec. Wormhole space is not on it. Click a system to see the kills used for that system. That list scrolls inside its own box instead of stretching the window.

**Set in EVE** tells the EVE client to set your destination to that system, for the character you logged in as. It does not accept the contract.

## What it checks

Hauler losses count: freighters, jump freighters, DSTs, blockade runners, and haulers. Fights sitting on a gate count too. Three or more player ships on one gate is labelled Camp, and that is treated as danger. One or two is labelled Gate fight, and that is a caution. Pods are not counted as ships.

NPC stations are checked for ship size. It does not look at faction standings. A player structure is only called dockable when it is large enough and EVE says the logged-in character is on the access list. An unknown structure is never dockable.

A jump freighter still gets the stargate path. Cyno jumps are not planned.

If the kill lookup fails, that is not an all-clear. The route was not checked.

## What stays on this machine

Game logs, the EVE login, and the routes you type are not uploaded on their own. A kill check sends system ids to zKillboard. Logging in opens EVE's own login page.

The Logs screen can send a report only after you press the button, and only if this copy of the app was built with a place to send it. A download from the releases page might not have one. The preview is the exact text that would be sent. Route names and game-log text are left out unless you tick the box.

## Building it

This part is for working on the program, not for installing it.

```sh
npm install
npm run import-sde
npm test
npm run dev
```

`npm run tauri dev` needs the WebKit and rsvg development packages. The import writes `public/universe.json` and `src-tauri/resources/universe.sqlite`. Both are committed so a build uses the same snapshot.

The running app has to open `resources/universe.sqlite` inside its resource folder. On Linux that is `/usr/lib/FoxHaul Intel/resources/universe.sqlite`. Looking up a bare `universe.sqlite` next to that folder is what made 0.1.2 claim the snapshot was missing.

```sh
npm test
npm run typecheck
npm run test:layout
cargo test --manifest-path guard/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

The layout check opens the fixture route at `/?fixture=1` and looks for horizontal overflow at 1280 and 800 pixels.

Tag `v*` on GitHub to publish a Linux deb, rpm, and AppImage, and a Windows installer. Set the repository secrets `DISCORD_WEBHOOK_URL` and `EVE_CLIENT_ID` if those builds should send reports and log in to EVE. Empty secrets leave those features off. Locally, the same two values go in `src-tauri/owner.env` (see `owner.env.example`). They are not shown in the app and they are not committed.
