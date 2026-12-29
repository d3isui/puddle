PUDDLE
A small chiptune tracker for getting your feet wet.

HOW TO START
  1. Unpack the archive:      tar -xzf Puddle-linux.tar.gz
  2. Start it:                ./Puddle-linux/puddle
     (or double-click "puddle" in your file manager)

  Needs a 64-bit Intel/AMD desktop Linux with the libraries every
  Chromium-based app uses (GTK 3, NSS, ALSA or PulseAudio/PipeWire).
  Most desktop distributions already have them.

  Nothing is installed. To remove Puddle, delete this folder.
  puddle.png is an icon you can use for a launcher.

FIRST STEPS
  Puddle offers a tutorial the first time it opens: five short lessons.
  The Guide button (or F1) opens the built-in manual at any time.
  The panel on the right always explains whatever the cursor is on.

YOUR SONGS
  Save Song (Ctrl+S) writes a .puddle file wherever you choose.
  Export WAV (Ctrl+E) writes an audio file.
  Puddle also remembers the song you were working on between sessions
  (stored under ~/.config/Puddle).

ABOUT THE SANDBOX
  The "puddle" launcher first starts the app with Chromium's sandbox. If
  your system refuses that for an unpacked app (some recent distributions do),
  it starts again with --no-sandbox. Puddle loads only its own local files
  and blocks all network access, so this does not expose you to web content.

WHAT IS IN THIS FOLDER
  puddle-bin and the files beside it are the Electron runtime (Chromium).
  Puddle itself is the plain HTML and JavaScript in resources/app, which
  you are welcome to read and change.
  Licenses: LICENSE and LICENSES.chromium.html (Electron, Chromium),
  resources/app/app/fonts (fonts, SIL Open Font License).

LICENSE AND SOURCE
  Puddle is free software under the GNU General Public License, version 3
  or later, and comes with no warranty. See LICENSE-Puddle.txt.
  Source code: https://github.com/d3isui/puddle

Puddle is an independent project inspired by LSDJ (Little Sound Dj). It is
not affiliated with LSDJ or with Nintendo.
