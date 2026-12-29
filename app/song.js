/* Song data model, defaults and the demo song. */
'use strict';

const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
const NOTE_WORDS = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const CMDS = ' CDEHKLOPRTVW';          // index 0 = no command
const N_ROWS = 64, N_CHAINS = 64, N_PHRASES = 128, N_INSTR = 32, N_WAVES = 16;
const MAX_NOTE = 72;                    // stored notes are 1..72 (C-2 .. B-7); 0 = empty
const CH_NAMES = ['PU1', 'PU2', 'WAV', 'NOI'];
const CH_LONG = ['Pulse 1', 'Pulse 2', 'Wave', 'Noise'];
const TYPE_NAMES = ['PULSE', 'WAVE', 'NOISE'];
const DUTY_NAMES = ['12.5%', '25%', '50%', '75%'];
const PAN_NAMES = ['LR', 'L-', '-R'];

function hex1(v) { return (v & 15).toString(16).toUpperCase(); }
function hex2(v) { return (v & 255).toString(16).toUpperCase().padStart(2, '0'); }
function noteName(n) { if (!n) return '---'; const i = n - 1; return NOTE_NAMES[i % 12] + (2 + Math.floor(i / 12)); }
function noteWords(n) { const i = n - 1; return NOTE_WORDS[i % 12] + ' in octave ' + (2 + Math.floor(i / 12)); }
function noteFromName(s) {            // "C-4" / "F#3" -> stored note
  const i = NOTE_NAMES.indexOf(s.slice(0, 2));
  return (parseInt(s[2], 10) - 2) * 12 + i + 1;
}
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

function newInstrument(type, name, o) {
  return Object.assign({ name: name || '', type: type || 0, vol: 12, fade: 0, len: 0, duty: 2, sweep: 0, pan: 0, wave: 0, shape: 0 }, o || {});
}

function makeWave(fn) { const w = []; for (let i = 0; i < 32; i++) w.push(clamp(Math.round(fn(i / 32, i)), 0, 15)); return w; }

function defaultWaves() {
  const S = Math.sin, P = Math.PI * 2;
  const w = [
    makeWave(t => t < 0.5 ? t * 2 * 15 + 0.5 : (1 - t) * 2 * 15 + 0.5),            // 0 triangle
    makeWave(t => t * 15.99),                                                      // 1 saw
    makeWave(t => 7.5 + 7.5 * S(P * (t + 1 / 64))),                                // 2 sine
    makeWave(t => t < 0.5 ? 15 : 0),                                               // 3 square
    makeWave(t => 7.5 + 5 * S(P * t) + 2.5 * S(P * 2 * t)),                        // 4 round bass
    makeWave(t => 7.5 + 4.5 * S(P * t) + 3 * S(P * 3 * t)),                        // 5 hollow / organ
    makeWave(t => t < 0.25 ? 15 : (t < 0.5 ? 9 : (t < 0.75 ? 4 : 0))),             // 6 stairs
    makeWave(t => 7.5 + 7.5 * S(P * t) * S(P * 3.5 * t)),                          // 7 metallic
  ];
  while (w.length < N_WAVES) w.push(w[0].slice());
  return w;
}

function starterInstruments() {
  const ins = [
    newInstrument(0, 'LEAD', { vol: 11, duty: 2 }),
    newInstrument(0, 'PLUCK', { vol: 12, duty: 1, fade: 2 }),
    newInstrument(1, 'BASS', { vol: 15, wave: 0 }),
    newInstrument(0, 'SOFT', { vol: 7, duty: 0, fade: 4 }),
    newInstrument(2, 'HAT', { vol: 8, fade: 1, len: 4 }),
    newInstrument(2, 'SNARE', { vol: 13, fade: 1 }),
    newInstrument(2, 'KICK', { vol: 15, fade: 1, sweep: -40, len: 9 }),
    newInstrument(1, 'BOOM', { vol: 15, wave: 2, sweep: -56, len: 10 }),
  ];
  while (ins.length < N_INSTR) ins.push(newInstrument(0, ''));
  return ins;
}

function blankSong() {
  const s = { format: 'puddle', version: 1, name: 'UNTITLED', tempo: 120, song: [], chains: [], phrases: [], instruments: starterInstruments(), waves: defaultWaves() };
  for (let i = 0; i < N_ROWS; i++) s.song.push([-1, -1, -1, -1]);
  for (let i = 0; i < N_CHAINS; i++) s.chains.push({ p: new Array(16).fill(-1), t: new Array(16).fill(0) });
  for (let i = 0; i < N_PHRASES; i++) { const ph = []; for (let r = 0; r < 16; r++) ph.push([0, -1, 0, 0]); s.phrases.push(ph); }
  return s;
}

/* Accepts anything that claims to be a Puddle song and returns a safe, complete one (or throws). */
function sanitizeSong(raw) {
  if (!raw || raw.format !== 'puddle') throw new Error('This file is not a Puddle song.');
  const s = blankSong();
  const int = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : d);
  s.name = String(raw.name || 'UNTITLED').slice(0, 24);
  s.tempo = int(raw.tempo, 40, 255, 120);
  if (Array.isArray(raw.song)) raw.song.slice(0, N_ROWS).forEach((r, i) => { if (Array.isArray(r)) for (let c = 0; c < 4; c++) s.song[i][c] = int(r[c], -1, N_CHAINS - 1, -1); });
  if (Array.isArray(raw.chains)) raw.chains.slice(0, N_CHAINS).forEach((ch, i) => {
    if (!ch || !Array.isArray(ch.p) || !Array.isArray(ch.t)) return;
    for (let k = 0; k < 16; k++) { s.chains[i].p[k] = int(ch.p[k], -1, N_PHRASES - 1, -1); s.chains[i].t[k] = int(ch.t[k], -128, 127, 0); }
  });
  if (Array.isArray(raw.phrases)) raw.phrases.slice(0, N_PHRASES).forEach((ph, i) => {
    if (!Array.isArray(ph)) return;
    for (let k = 0; k < 16; k++) { const r = ph[k]; if (!Array.isArray(r)) continue; s.phrases[i][k] = [int(r[0], 0, MAX_NOTE, 0), int(r[1], -1, N_INSTR - 1, -1), int(r[2], 0, CMDS.length - 1, 0), int(r[3], 0, 255, 0)]; }
  });
  if (Array.isArray(raw.instruments)) raw.instruments.slice(0, N_INSTR).forEach((x, i) => {
    if (!x) return;
    s.instruments[i] = { name: String(x.name || '').slice(0, 8).toUpperCase(), type: int(x.type, 0, 2, 0), vol: int(x.vol, 0, 15, 12), fade: int(x.fade, -7, 7, 0), len: int(x.len, 0, 63, 0),
      duty: int(x.duty, 0, 3, 2), sweep: int(x.sweep, -127, 127, 0), pan: int(x.pan, 0, 2, 0), wave: int(x.wave, 0, N_WAVES - 1, 0), shape: int(x.shape, 0, 1, 0) };
  });
  if (Array.isArray(raw.waves)) raw.waves.slice(0, N_WAVES).forEach((w, i) => { if (Array.isArray(w)) for (let k = 0; k < 32; k++) s.waves[i][k] = int(w[k], 0, 15, 8); });
  return s;
}

/* Tiny notation for writing phrases in code: "A-4 . C-5:01 E-5:01:C37 ." */
function phraseFrom(str, defInstr) {
  const toks = str.trim().split(/\s+/);
  const ph = [];
  for (let r = 0; r < 16; r++) {
    const t = toks[r] || '.';
    if (t === '.') { ph.push([0, -1, 0, 0]); continue; }
    const parts = t.split(':');
    const note = parts[0] === '_' ? 0 : noteFromName(parts[0]);
    const ins = parts[1] !== undefined && parts[1] !== '' ? parseInt(parts[1], 16) : (note ? defInstr : -1);
    let cmd = 0, val = 0;
    if (parts[2]) { cmd = CMDS.indexOf(parts[2][0]); val = parseInt(parts[2].slice(1), 16); }
    ph.push([note, ins, cmd, val]);
  }
  return ph;
}

function demoSong() {
  const s = blankSong();
  s.name = 'RAIN BOOTS';
  s.tempo = 126;
  const P = (i, str, ins) => { s.phrases[i] = phraseFrom(str, ins); };
  const C = (i, list) => { list.forEach((x, k) => { s.chains[i].p[k] = x[0]; s.chains[i].t[k] = x[1] || 0; }); };

  // Lead (PU1), four bars over Am - F - C - G
  P(0x00, 'A-4 . C-5 . E-5 . . . D-5 . . . C-5 . B-4 .', 0);
  P(0x01, 'A-4 . . . C-5 . A-4 . F-4 . . . A-4 . . .', 0);
  P(0x02, 'G-4 . C-5 . E-5 . . . G-5 . E-5 . D-5 . C-5 .', 0);
  P(0x03, 'D-5::V42 . . . . . . . B-4 . . . G-4 . B-4:00:K04 .', 0);
  P(0x04, '. . . . . . . . . . . . . . . .', 0);                 // a silent phrase, for the intro

  // Chord stabs (PU2). One minor and one major shape, moved around with the chain's transpose column.
  P(0x10, 'A-3::C37 . . A-3::C37 . . A-3::C37 . . . A-3::C37 . A-3::C37 . . .', 1);
  P(0x11, 'A-3::C47 . . A-3::C47 . . A-3::C47 . . . A-3::C47 . A-3::C47 . . .', 1);

  // Bass (WAV). One phrase, transposed per bar.
  P(0x20, 'A-2 . . A-2 . . A-3 . A-2 . . A-2 . . A-3:02:K03 .', 2);

  // Drums (NOI)
  P(0x30, 'C-3:06 . C-7:04 . C-5:05 . C-7:04 . C-3:06 . C-7:04 C-3:06 C-5:05 . C-7:04 .', 4);
  P(0x31, 'C-3:06 . C-7:04 . C-5:05 . C-7:04 . C-3:06 . C-5:05 . C-5:05 C-5:05:R03 C-4:05 C-4:05', 4);

  C(0x00, [[0x04], [0x04], [0x04], [0x04]]);                        // lead rests
  C(0x01, [[0x00], [0x01], [0x02], [0x03]]);                        // lead plays
  C(0x02, [[0x10, 0], [0x11, -4], [0x11, 3], [0x11, -2]]);          // Am F C G
  C(0x03, [[0x20, 0], [0x20, -4], [0x20, 3], [0x20, -2]]);
  C(0x04, [[0x30], [0x30], [0x30], [0x31]]);

  s.song[0] = [0x00, 0x02, 0x03, 0x04];
  s.song[1] = [0x01, 0x02, 0x03, 0x04];
  return s;
}

if (typeof module !== 'undefined') module.exports = { blankSong, demoSong, sanitizeSong, phraseFrom, noteName, noteFromName, hex2, CMDS };
