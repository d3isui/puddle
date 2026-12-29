/* The plain-language helper: explains whatever the cursor is on. */
'use strict';

const kb = (...keys) => keys.map(k => '<kbd>' + k + '</kbd>').join('&thinsp;+&thinsp;');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const semis = n => plural(Math.abs(n), 'semitone') + (n < 0 ? ' lower' : ' higher');

const CHORDS = { 0x37: 'a minor chord', 0x47: 'a major chord', 0x38: 'a minor chord, flipped', 0x49: 'a major chord, flipped', 0x0c: 'an octave jump', 0x7c: 'a fifth and an octave', 0x57: 'a suspended chord', 0x36: 'a diminished chord', 0x48: 'an augmented chord', 0xc0: 'an octave jump' };

const CMD_INFO = {
  C: { name: 'Chord', one: 'One note becomes a fast three-note chord', def: 0x37,
    more: 'The two digits are how many semitones to add. The channel cycles note, note + first digit, note + second digit, one per tick. Fast enough that the ear hears a chord. <code>37</code> minor, <code>47</code> major, <code>0C</code> octave shimmer.',
    say: v => v === 0 ? 'Chord off.' : 'Cycles the note, +' + (v >> 4) + ' and +' + (v & 15) + ' semitones' + (CHORDS[v] ? ': ' + CHORDS[v] + '.' : '.') },
  D: { name: 'Delay', one: 'Start the note a little late', def: 0x03,
    more: 'A step lasts 6 ticks. <code>D03</code> lands the note halfway to the next step, which is how you get swing and off-beat hits.',
    say: v => v === 0 ? 'No delay.' : 'The note starts ' + plural(v, 'tick') + ' late' + (v === 3 ? ' (half a step).' : v >= 6 ? ' (a step is only 6 ticks, so it lands inside a later step).' : '.') },
  E: { name: 'Envelope', one: 'Set the volume and how it fades', def: 0xa3,
    more: 'First digit: volume <code>0</code>–<code>F</code>. Second digit: <code>0</code> hold steady, <code>1</code>–<code>7</code> fade out (1 is fastest), <code>9</code>–<code>F</code> fade in (9 is fastest). With no note on the step it changes the note that is already ringing.',
    say: v => { const p = v & 7; return 'Volume ' + hex1(v >> 4) + ' of F, ' + (p === 0 ? 'held steady.' : (v & 8 ? 'fading in' : 'fading out') + ' at speed ' + p + ' (1 is fastest).'); } },
  H: { name: 'Hop', one: 'Jump to the next phrase early', def: 0x00,
    more: 'Everything from this step down is skipped. Put <code>H00</code> on step C for a 12-step phrase (waltz time), or on step 8 for a half-length one. The second digit is the step to land on in the next phrase.',
    say: v => 'Skips the rest of this phrase and continues at step ' + hex1(v) + ' of the next one.' },
  K: { name: 'Kill', one: 'Cut the note short', def: 0x03,
    more: '<code>K00</code> silences the channel right now. <code>K03</code> lets the note sound for half a step. Good for tight bass lines and choppy rhythms.',
    say: v => v === 0 ? 'Silences this channel immediately.' : 'Cuts the note after ' + plural(v, 'tick') + (v === 3 ? ' (half a step).' : v === 6 ? ' (exactly one step).' : '.') },
  L: { name: 'Slide', one: 'Glide to this note from the last one', def: 0x08,
    more: 'Instead of starting fresh, the note that is already playing bends to this step\'s note. Bigger values glide faster; <code>00</code> jumps instantly without re-striking.',
    say: v => v === 0 ? 'Jumps to this note without re-striking it.' : 'Glides to this note at speed ' + hex2(v) + ' (bigger is faster).' },
  O: { name: 'Pan', one: 'Send the sound left, right or both', def: 0x11,
    more: 'Game Boy-style panning is all or nothing: a channel is in the left speaker, the right, or both.',
    say: v => (v & 0xf0 ? (v & 0x0f ? 'Both speakers.' : 'Left speaker only.') : (v & 0x0f ? 'Right speaker only.' : 'Neither speaker: silent.')) },
  P: { name: 'Pitch bend', one: 'Make the pitch rise or fall', def: 0xf0,
    more: '<code>01</code>–<code>7F</code> rises, bigger is faster. <code>FF</code> down to <code>80</code> falls: <code>FF</code> is the slowest fall, <code>80</code> the fastest. Classic for laser zaps and falling toms.',
    say: v => v === 0 ? 'Stops bending.' : (v < 128 ? 'Pitch rises ' : 'Pitch falls ') + (Math.abs(v < 128 ? v : v - 256) / 16).toFixed(2).replace(/\.?0+$/, '') + ' semitones every tick.' },
  R: { name: 'Retrigger', one: 'Re-strike the note for rolls and echoes', def: 0x03,
    more: 'Second digit: re-strike every that many ticks. First digit changes the volume each time: <code>0</code> same, <code>1</code>–<code>7</code> quieter (an echo), <code>9</code>–<code>F</code> louder (a build-up). <code>R03</code> on a snare is a quick double hit.',
    say: v => { const y = v & 15, x = v >> 4; return y === 0 ? 'Retrigger off.' : 'Re-strikes every ' + plural(y, 'tick') + (x === 0 || x === 8 ? '.' : x < 8 ? ', ' + x + ' quieter each time.' : ', ' + (x - 8) + ' louder each time.'); } },
  T: { name: 'Tempo', one: 'Change the speed of the song', def: 0x78,
    more: 'The value is beats per minute, written in hex: <code>78</code> = 120, <code>96</code> = 150, <code>50</code> = 80. It stays until another T or until you stop.',
    say: v => v < 32 ? 'Too slow to use; ignored. Try 28 (40 BPM) or more.' : 'Sets the tempo to ' + v + ' beats per minute.' },
  V: { name: 'Vibrato', one: 'Wobble the pitch', def: 0x42,
    more: 'First digit is the speed of the wobble, second is how wide it swings. <code>42</code> is gentle and singing; <code>8F</code> is a siren.',
    say: v => v === 0 ? 'Vibrato off.' : (v & 15) === 0 || (v >> 4) === 0 ? 'Needs both digits above 0 to wobble.' : 'Wobbles at speed ' + hex1(v >> 4) + ', width ' + hex1(v) + '.' },
  W: { name: 'Wave', one: 'Switch the wave shape mid-phrase', def: 0x01,
    more: 'On PU1 and PU2: pulse width <code>00</code> 12.5%, <code>01</code> 25%, <code>02</code> 50%, <code>03</code> 75%. On WAV: jump to drawn wave <code>00</code>–<code>0F</code>. On NOI: <code>00</code> hiss, <code>01</code> buzz.',
    say: (v, ch) => ch < 2 ? 'Pulse width ' + DUTY_NAMES[v & 3] + '.' : ch === 2 ? 'Switches to drawn wave ' + hex2(v & 15) + '.' : (v & 1 ? 'Buzzy, metallic noise.' : 'Hissy noise.') },
};

const FIELD_HELP = {
  name: ['Name', 'Just a label so you can tell instruments apart. Type it in the box below.'],
  type: ['Type', 'What kind of sound this is. PULSE instruments belong on PU1 and PU2, WAVE on WAV, NOISE on NOI. The other settings change to match.'],
  vol: ['Volume', 'How loud the note starts, from 0 (silent) to F (full).'],
  fade: ['Fade', 'What the volume does after the note starts. OFF holds it steady. OUT fades to silence, like a plucked string. IN swells up to full. Lower numbers are faster.'],
  len: ['Length', 'HOLD lets the note ring until the next note. Any other value cuts it off automatically: each count is 1/64 of a second, so 10 (hex) is a quarter second.'],
  duty: ['Pulse width', 'The shape of the pulse wave. 50% is full and hollow like a clarinet; 25% is brighter; 12.5% is thin and nasal. 75% sounds the same as 25% on its own.'],
  wave: ['Drawn wave', 'Which of the 16 drawable waves this instrument plays. Drag across the picture on the screen to redraw the current one.'],
  shape: ['Noise shape', 'HISS is soft static: snares, hats, wind. BUZZ repeats a tiny loop of noise, so it sounds metallic and almost pitched.'],
  sweep: ['Pitch sweep', 'Makes the pitch slide as soon as the note starts. Negative values fall (kick drums, toms), positive values rise (zaps, risers). Bigger numbers are faster.'],
  pan: ['Pan', 'Which speaker: LR both, L- left only, -R right only.'],
};

function fadeText(f) { return f === 0 ? 'OFF' : (f > 0 ? 'OUT ' + f : 'IN ' + (-f)); }
function sweepText(v) { return v === 0 ? 'OFF' : (v > 0 ? '+' : '-') + hex2(Math.abs(v)); }
function lenText(v) { return v === 0 ? 'HOLD' : hex2(v); }

function instrFieldText(ins, f) {
  switch (f) {
    case 'name': return ins.name || '-';
    case 'type': return TYPE_NAMES[ins.type];
    case 'vol': return hex1(ins.vol);
    case 'fade': return fadeText(ins.fade);
    case 'len': return lenText(ins.len);
    case 'duty': return DUTY_NAMES[ins.duty];
    case 'wave': return hex2(ins.wave);
    case 'shape': return ins.shape ? 'BUZZ' : 'HISS';
    case 'sweep': return sweepText(ins.sweep);
    case 'pan': return PAN_NAMES[ins.pan];
  }
  return '';
}

function instrFieldSay(ins, f) {
  switch (f) {
    case 'vol': return ins.vol === 0 ? 'Silent' + (ins.fade < 0 ? ' at first, then swells.' : '. Raise it to hear anything.') : 'Starts at ' + Math.round(ins.vol / 15 * 100) + '% loudness.';
    case 'fade': return ins.fade === 0 ? 'Steady volume.' : ins.fade > 0 ? 'Fades to silence in about ' + (ins.vol * ins.fade / 64).toFixed(2) + ' s.' : 'Swells to full in about ' + ((15 - ins.vol) * -ins.fade / 64).toFixed(2) + ' s.';
    case 'len': return ins.len === 0 ? 'Rings until the next note.' : 'Stops by itself after ' + (ins.len / 64).toFixed(2) + ' s.';
    case 'sweep': return ins.sweep === 0 ? 'Pitch stays put.' : 'Pitch ' + (ins.sweep > 0 ? 'rises' : 'falls') + ' as the note plays.';
    case 'pan': return ['Both speakers.', 'Left speaker only.', 'Right speaker only.'][ins.pan];
    case 'type': return ['For channels PU1 and PU2.', 'For the WAV channel.', 'For the NOI channel.'][ins.type];
    case 'duty': return ['Thin and nasal.', 'Bright.', 'Full and hollow.', 'Bright (25% upside down).'][ins.duty];
    case 'shape': return ins.shape ? 'Metallic, almost pitched.' : 'Soft static.';
    case 'wave': return 'Drag on the picture to redraw it.';
  }
  return '';
}

function instrLabel(song, i) { const n = song.instruments[i].name; return hex2(i) + (n ? ' ' + n : ''); }
function chainLength(song, c) { let n = 0; while (n < 16 && song.chains[c].p[n] >= 0) n++; return n; }
function phraseNoteCount(song, p) { return song.phrases[p].filter(r => r[0] > 0).length; }

/* Returns { title, where, big, say, html, keys, extra } for the current cursor. */
function describe(S) {
  const song = S.song, ch = S.ch;
  const out = { title: '', where: '', big: '', say: '', html: '', keys: [], extra: '' };
  const easy = '<kbd>+</kbd> <kbd>-</kbd>';

  if (S.sel) {
    out.title = 'Selecting';
    out.where = 'Move the cursor to grow the box';
    out.html = '<p>Everything in the lighter box is selected. Copy it, then move somewhere else and paste.</p>';
    out.keys = [[kb('Z'), 'Copy and finish'], [kb('Z', 'X'), 'Cut (copy, then clear)'], [kb('Ctrl', 'C'), 'Copy (same thing)'], [kb('Esc'), 'Cancel'], [kb('Shift', 'X'), 'Paste later, at the cursor']];
    return out;
  }

  if (S.screen === 'song') {
    const { r, c } = S.cur.song, v = song.song[r][c];
    out.where = 'Song · row ' + hex2(r) + ' · ' + CH_LONG[c] + ' channel';
    if (v < 0) {
      out.title = 'Empty song step';
      out.big = '--'; out.say = 'No chain here.';
      const above = r > 0 && song.song[r - 1][c] >= 0;
      out.html = '<p>The song is four columns, one per sound channel. Each channel plays the chains in its column from the top down.</p>' +
        (above ? '<p>An empty step is a turn-around point: when ' + CH_NAMES[c] + ' reaches it, it jumps back up to the top of this block and keeps looping.</p>'
          : '<p>Put a chain here to give ' + CH_NAMES[c] + ' something to play.</p>');
      out.keys = [[kb('X'), 'Add a chain (the last one you used)'], [kb('X') + ' ' + kb('X'), 'Double-tap: a brand-new, unused chain'], [kb('Shift', 'X'), 'Paste']];
    } else {
      const n = chainLength(song, v);
      out.title = 'Chain ' + hex2(v);
      out.big = hex2(v);
      out.say = n ? 'Plays ' + plural(n, 'phrase') + ', about ' + plural(n, 'bar') + '.' : 'Still empty: it plays as one bar of silence.';
      out.html = '<p>A chain is a short list of phrases. The same chain can sit in many song steps, so a verse you wrote once can come back as often as you like.</p>';
      out.keys = [[kb('Shift', '→'), 'Step inside this chain'], [kb('X', '← →'), 'Pick a different chain'], [kb('Z', 'X'), 'Remove it from this step'], [kb('Enter'), 'Play the song from this row']];
    }
    out.keys.push([kb('← ↑ ↓ →'), 'Move'], ['Click ' + CH_NAMES[c] + ' below', 'Mute or unmute this channel']);
    return out;
  }

  if (S.screen === 'chain') {
    const { r, c } = S.cur.chain, chn = song.chains[S.chainIdx], p = chn.p[r];
    out.where = 'Chain ' + hex2(S.chainIdx) + ' · step ' + hex1(r) + ' · on ' + CH_NAMES[ch];
    if (c === 0) {
      if (p < 0) {
        out.title = 'Empty chain step';
        out.big = '--'; out.say = 'The chain ends here.';
        out.html = '<p>A chain plays its phrases from the top and stops at the first empty step. Then the song moves on to the next chain.</p>';
        out.keys = [[kb('X'), 'Add a phrase (the last one you used)'], [kb('X') + ' ' + kb('X'), 'Double-tap: a brand-new, empty phrase'], [kb('Shift', 'X'), 'Paste']];
        if (r > 0 && chn.p[r - 1] < 0) out.html += '<p class="warn">There is a gap above this step, so the chain will never reach it. Fill the steps in order.</p>';
      } else {
        const n = phraseNoteCount(song, p);
        out.title = 'Phrase ' + hex2(p);
        out.big = hex2(p); out.say = n ? 'Holds ' + plural(n, 'note') + '.' : 'No notes in it yet.';
        out.html = '<p>A phrase is 16 steps of notes: usually one bar. This chain plays it at step ' + hex1(r) + '.</p>';
        out.keys = [[kb('Shift', '→'), 'Step inside this phrase'], [kb('X', '← →'), 'Pick a different phrase'], [kb('Z', 'X'), 'Remove it'], [kb('Enter'), 'Loop this chain']];
      }
    } else {
      const t = chn.t[r];
      out.title = 'Transpose';
      out.big = hex2(t & 255);
      out.say = t === 0 ? 'Plays as written.' : 'Every note plays ' + semis(t) + '.';
      out.html = '<p>Shifts the whole phrase on this step up or down, so one phrase can follow a chord change without being rewritten. ' +
        'It counts in semitones: <code>0C</code> is an octave up. Going down wraps around from the top: <code>FF</code> is 1 lower, <code>F4</code> is an octave lower.</p>';
      out.keys = [[kb('X', '← →'), 'One semitone'], [kb('X', '↑ ↓'), 'One octave'], [kb('Z', 'X'), 'Back to 00']];
    }
    out.keys.push([kb('Shift', '←'), 'Back out to the song'], [kb('Z', '↑ ↓'), 'Previous / next chain in the song']);
    return out;
  }

  if (S.screen === 'phrase') {
    const { r, c } = S.cur.phrase, row = song.phrases[S.phraseIdx][r];
    out.where = 'Phrase ' + hex2(S.phraseIdx) + ' · step ' + hex1(r) + ' · on ' + CH_NAMES[ch];
    if (c === 0) {
      if (!row[0]) {
        out.title = 'Empty step';
        out.big = '---'; out.say = 'Nothing new starts here.';
        out.html = '<p>Whatever was playing on ' + CH_NAMES[ch] + ' keeps ringing through an empty step. The 16 steps run top to bottom; the darker row numbers (0, 4, 8, C) are the beats.</p>';
        out.keys = [[kb('X'), 'Place a note'], ['Piano below', 'Click a key to place that note']];
      } else {
        out.title = 'Note ' + noteName(row[0]);
        out.big = noteName(row[0]);
        out.say = ch === 3 ? 'On the noise channel this is brightness, not pitch.' : 'The note ' + noteWords(row[0]) + '.';
        out.html = ch === 3 ? '<p>Low notes rumble (kick drums), middle notes crack (snares), high notes hiss (hi-hats).</p>'
          : '<p>The letter is the key on a piano, <code>#</code> means sharp (a black key), and the number is the octave. C-4 is middle C.</p>';
        out.keys = [[kb('X', '← →'), 'One key down / up'], [kb('X', '↑ ↓'), 'One octave up / down'], [easy, 'Same, without holding X'], [kb('Z', 'X'), 'Delete the note'], [kb('X'), 'Hear it']];
      }
      out.extra = 'piano';
    } else if (c === 1) {
      out.title = 'Instrument';
      if (row[1] < 0) { out.big = '--'; out.say = 'Uses whichever instrument this channel played last.'; }
      else {
        const ins = song.instruments[row[1]];
        out.big = hex2(row[1]); out.say = (ins.name || 'Unnamed') + ', a ' + TYPE_NAMES[ins.type].toLowerCase() + ' sound.';
        const want = ch < 2 ? 0 : ch - 1;
        if (ins.type !== want) out.html += '<p class="warn">This is a ' + TYPE_NAMES[ins.type].toLowerCase() + ' instrument, but ' + CH_NAMES[ch] + ' can only make ' + TYPE_NAMES[want].toLowerCase() + ' sounds. It will still play, using only the settings the two kinds share.</p>';
      }
      out.html += '<p>The instrument is the sound that plays the note: its volume, shape and fade. Pick one here, or step inside to change how it sounds.</p>';
      out.keys = [[kb('X', '← →'), 'Previous / next instrument'], [kb('Shift', '→'), 'Open this instrument'], [kb('Z', 'X'), 'Clear']];
      out.extra = 'instruments';
    } else {
      const letter = CMDS[row[2]];
      if (!row[2]) {
        out.title = 'No command';
        out.big = '---'; out.say = 'The note plays normally.';
        out.html = '<p>Commands are small effects: a letter and a two-digit value. They bend, chop, echo or wobble the note on this step. Pick one from the list to try it.</p>';
        out.keys = [[kb('X'), 'Add the command you used last']];
      } else {
        const info = CMD_INFO[letter];
        out.title = letter + ': ' + info.name;
        out.big = letter + hex2(row[3]);
        out.say = info.say(row[3], ch);
        out.html = '<p>' + info.more + '</p>';
        out.keys = c === 2 ? [[kb('X', '← →'), 'Change the letter'], [kb('→'), 'Move to its value'], [kb('Z', 'X'), 'Remove the command']]
          : [[kb('X', '← →'), 'Change the last digit'], [kb('X', '↑ ↓'), 'Change the first digit'], [easy, 'Same, without holding X'], [kb('Z', 'X'), 'Remove the command']];
      }
      out.extra = 'commands';
    }
    out.keys.push([kb('Enter'), 'Loop this phrase'], [kb('Shift', 'Z'), 'Start selecting, to copy']);
    return out;
  }

  if (S.screen === 'instr') {
    const ins = song.instruments[S.instrIdx], f = instrFields(ins)[S.cur.instr.r];
    out.where = 'Instrument ' + hex2(S.instrIdx) + (ins.name ? ' · ' + esc(ins.name) : '') + ' · ' + TYPE_NAMES[ins.type].toLowerCase();
    out.title = FIELD_HELP[f][0];
    out.big = f === 'name' ? '' : instrFieldText(ins, f);
    out.say = instrFieldSay(ins, f);
    out.html = '<p>' + FIELD_HELP[f][1] + '</p>';
    out.keys = [[kb('← →'), 'Change this setting'], [kb('X'), 'Hear the instrument'], [kb('Z', '← →'), 'Previous / next instrument'], [kb('Shift', '←'), 'Back to the phrase']];
    out.extra = 'instrname';
    return out;
  }

  // project
  const f = PROJECT_ROWS[S.cur.project.r];
  out.where = 'Project · ' + esc(song.name);
  const P = {
    name: ['Song name', '', 'Used as the file name when you save or export. Type it in the box below.'],
    tempo: ['Tempo', song.tempo + '', 'Beats per minute. One beat is four steps of a phrase, so a 16-step phrase is one bar of four beats.'],
    master: ['Volume', S.prefs.master + '', 'Overall loudness of Puddle, 0 to 10. This is saved with the app, not with the song.'],
    palette: ['Screen colors', PALETTES[S.prefs.palette], 'Four-shade color schemes for the screen. Purely for looks.'],
    save: ['Save song', '', 'Writes the song to a <b>.puddle</b> file wherever you choose. Puddle also keeps an automatic copy of your work between sessions, but a file is the only real backup.'],
    open: ['Open song', '', 'Loads a .puddle file. It replaces the song you have open, so save first if you want to keep it.'],
    export: ['Export WAV', '', 'Renders one full pass of the song to a .wav audio file that any music player or video editor can open.'],
    new: ['New song', '', 'Starts an empty song with the starter instruments. You can undo this with ' + kb('Ctrl', 'Z') + '.'],
    demo: ['Load the demo song', '', 'Opens "Rain Boots", a short song that uses all four channels. Pull it apart to see how it works. You can undo this with ' + kb('Ctrl', 'Z') + '.'],
  }[f];
  out.title = P[0]; out.big = P[1]; out.html = '<p>' + P[2] + '</p>';
  if (f === 'tempo') out.say = 'beats per minute';
  out.keys = ['tempo', 'master', 'palette'].includes(f) ? [[kb('← →'), 'Change'], [kb('X', '↑ ↓'), 'Change faster']] : f === 'name' ? [] : [[kb('X'), P[0]]];
  out.keys.push([kb('Shift', '↓'), 'Back to the song'], [kb('Ctrl', 'S'), 'Save song']);
  if (f === 'name') out.extra = 'songname';
  return out;
}
