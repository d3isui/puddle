# Puddle

A small chiptune tracker for getting your feet wet. If you are curious about [LSDJ](https://www.littlesounddj.com/) but find it intimidating, start here: the same way of working, plus undo, a mouse, a tutorial, and a panel that explains whatever the cursor is on.

![Puddle's phrase screen, with a tutorial lesson and the helper panel on the right](docs/screenshot.png)

## Download

Get the latest build from the [Releases page](https://github.com/d3isui/puddle/releases). Nothing is installed; delete the folder to remove it.

- **Windows (64-bit):** unzip `Puddle-windows.zip` and run `Puddle.exe`. The app is unsigned, so Windows may warn you the first time. Choose "More info", then "Run anyway".
- **Linux (x86-64):** `tar -xzf Puddle-linux.tar.gz`, then `./Puddle-linux/puddle`. If Chromium's sandbox cannot start on your system, the launcher retries without it.

This is a beta. The Linux build has been tested; **the Windows build has not yet been run on a Windows machine**. If you try it, please open an issue and say how it went.

## What it does

- Four sound channels in the style of the Game Boy: two pulse, one drawable wave, one noise
- LSDJ's Song, Chain, Phrase and Instrument screens
- Twelve commands that share LSDJ's letters: C, D, E, H, K, L, O, P, R, T, V, W
- An interactive tutorial: five short lessons that check what you actually did
- A searchable in-app guide (F1), including a hex primer, recipes, and notes on moving to LSDJ
- Save and open `.puddle` files, and export WAV

## Keys

| Game Boy | Puddle | Does |
| --- | --- | --- |
| D-pad | Arrow keys | Move |
| A | `X` | Place; hold with arrows to change a value |
| B | `Z` | With `X`: delete |
| Select | `Shift` | With left/right: switch screen |
| Start | `Enter` | Loop the current chain or phrase |
| | `Space` | Play the song |
| | `Ctrl+Z` | Undo |

The mouse wheel, `+`/`-`, `Delete` and an on-screen piano work too. The full list is in the guide.

## Run from source

Needs [Node.js](https://nodejs.org/) 22 or newer.

```sh
npm install
npm start
```

You can also open `app/index.html` directly in Chrome or Edge.

```sh
npx playwright install chromium   # once, for the interface tests
npm test
npm run build                     # Linux: writes both packages to dist/
npm run test:packaged             # tests the packaged Linux build (needs a display, or xvfb-run)
```

| Path | Contents |
| --- | --- |
| `app/engine.js` | Synth and sequencer |
| `app/song.js` | Song format, starter instruments, demo song |
| `app/ui.js` | Screens, input, undo, files |
| `app/help.js` | Helper panel text and command descriptions |
| `app/guide.js` | Tutorial lessons and the guide |
| `desktop/` | Electron shell, icons, launcher |

## License

Copyright (C) 2026 d3isui. Free software under the [GNU General Public License](LICENSE), version 3 or later, with no warranty.

The bundled fonts, Press Start 2P and Atkinson Hyperlegible, have their own licenses in [`app/fonts`](app/fonts).

Puddle is an independent project. It is not affiliated with LSDJ or Nintendo, and its sound is an approximation rather than an emulation.
