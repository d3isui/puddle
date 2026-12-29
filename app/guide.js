/* The interactive tutorial and the in-app guide. */
'use strict';

// ------------------------------------------------------------------ tutorial

function tutSong(level) {
  const s = blankSong();
  s.name = 'TUTORIAL'; s.tempo = 110;
  if (level >= 1) { s.phrases[0] = phraseFrom('C-4 . . . E-4 . . . G-4 . . . E-4 . . .', 0); s.chains[0].p[0] = 0; s.song[0][0] = 0; }
  if (level >= 2) { s.phrases[1] = phraseFrom('C-3:06 . C-7:04 . C-5:05 . C-7:04 . C-3:06 . C-7:04 . C-5:05 . C-7:04 .', 4); s.chains[1].p[0] = 1; s.song[0][3] = 1; }
  return s;
}
function tutPlace(o) {
  S.cur.song = { r: 0, c: o.ch || 0 }; S.ch = o.ch || 0;
  if (o.chain !== undefined) { S.chainIdx = o.chain; S.hasChain = true; S.cur.chain = { r: o.chainR || 0, c: 0 }; S.last.chain = o.chain; }
  if (o.phrase !== undefined) { S.phraseIdx = o.phrase; S.hasPhrase = true; S.cur.phrase = { r: 0, c: o.phraseC || 0 }; S.last.phrase = o.phrase; }
  S.cur.instr.r = 2; S.cur.project.r = 1;
  S.last.note = [25, 25, 13, 25]; S.last.instr = [0, 1, 2, 5]; S.last.cmd = 1; S.last.val = {};
  S.screen = o.screen;
}
const tPhrase = () => S.song.phrases[S.phraseIdx];
const tCount = fn => tPhrase().filter(fn).length;
const tEdit = fn => { mutate('', fn); requestRender(); };

const LESSONS = [
  {
    id: 'first', title: 'First notes', blurb: 'Song, chain, phrase: build the three layers and hear a loop.',
    setup() { adoptSong(tutSong(0)); tutPlace({ screen: 'song' }); },
    steps: [
      { html: '<p>Puddle is built like LSDJ, in three layers. A <b>phrase</b> is 16 steps of notes. A <b>chain</b> is a list of phrases. The <b>song</b> is a list of chains for each of the four sound channels.</p><p>You build from the top down. The panel under this card always explains whatever the cursor is on.</p>' },
      { html: '<p>This is the Song screen. Each column is a sound channel, and the cursor is at the top of PU1.</p><p>Press ' + kb('X') + ' to put a chain there.</p>',
        check: () => S.song.song.some(r => r.some(v => v >= 0)),
        auto: () => { S.cur.song = { r: 0, c: 0 }; S.ch = 0; tEdit(() => { S.song.song[0][0] = 0; }); } },
      { html: '<p><code>00</code> appeared: that is chain number 00, and it is empty so far.</p><p>Hold ' + kb('Shift') + ' and press ' + kb('→') + ' to step inside it.</p>',
        check: () => S.screen === 'chain',
        auto: () => { const r = S.song.song.findIndex(x => x.some(v => v >= 0)); S.cur.song = { r, c: S.song.song[r].findIndex(v => v >= 0) }; S.screen = 'song'; gotoScreen('chain'); } },
      { html: '<p>The Chain screen lists up to 16 phrases, played from the top down.</p><p>Press ' + kb('X') + ' to add a phrase.</p>',
        check: () => S.song.chains[S.chainIdx].p.some(v => v >= 0),
        auto: () => { S.cur.chain = { r: 0, c: 0 }; tEdit(() => { S.song.chains[S.chainIdx].p[0] = 0; }); } },
      { html: '<p>Now step inside the phrase the same way: hold ' + kb('Shift') + ' and press ' + kb('→') + '.</p>',
        check: () => S.screen === 'phrase',
        auto: () => { S.screen = 'chain'; S.cur.chain = { r: S.song.chains[S.chainIdx].p.findIndex(v => v >= 0), c: 0 }; gotoScreen('phrase'); } },
      { html: '<p>This is where the music goes: 16 steps, read from the top down.</p><p>Press ' + kb('X') + ' to drop a note on the first step.</p>',
        check: () => S.screen === 'phrase' && tCount(r => r[0] > 0) >= 1,
        auto: () => { S.cur.phrase = { r: 0, c: 0 }; tEdit(() => { tPhrase()[0][0] = 25; tPhrase()[0][1] = 0; }); audition(S.ch, 25, 0); } },
      { html: '<p>That was <code>C-4</code>: the note C in octave 4. The <code>00</code> beside it is the instrument that plays it.</p><p>With the cursor on the note, hold ' + kb('X') + ' and tap ' + kb('→') + ' or ' + kb('←') + ' to move it one key at a time. ' + kb('X', '↑') + ' and ' + kb('X', '↓') + ' jump a whole octave. Try a few.</p>',
        check: (s, f) => (f.noteChange || 0) >= 2,
        auto: () => { const r = tPhrase().find(x => x[0] > 0); tEdit(() => { r[0] = 29; }); audition(S.ch, 29, 0); S.tut.flags.noteChange = 2; } },
      { html: '<p>Press ' + kb('↓') + ' four times to reach step 4 and press ' + kb('X') + ' again. Do the same on steps 8 and C, so there are four notes.</p><p>Steps count 0 to 9 and then A, B, C, D, E, F. That is hexadecimal, and trackers use it everywhere. You get used to it quickly.</p>',
        check: () => tCount(r => r[0] > 0) >= 4,
        auto: () => tEdit(() => { [0, 4, 8, 12].forEach((r, i) => { if (!tPhrase()[r][0]) { tPhrase()[r][0] = [25, 29, 32, 29][i]; tPhrase()[r][1] = 0; } }); }) },
      { html: '<p>Press ' + kb('Enter') + ' to loop this phrase.</p>',
        check: () => S.playing, auto: () => playHere() },
      { html: '<p>The marker runs down the steps as they play. Edits are heard straight away, so change a note or two while it loops.</p><p>Press ' + kb('Enter') + ' again to stop.</p>',
        check: (s, f) => !S.playing && f.stop, auto: () => stopPlay() },
      { html: '<p>That is the whole idea: a song step holds a chain, a chain step holds a phrase, a phrase holds notes. ' + kb('Shift') + ' with ' + kb('←') + ' and ' + kb('→') + ' moves between the layers.</p><p>Next: a drum beat on a second channel.</p>' },
    ],
  },
  {
    id: 'beat', title: 'A beat', blurb: 'Use the noise channel for kick and snare, and play two channels together.',
    setup() { adoptSong(tutSong(1)); tutPlace({ screen: 'song', ch: 3 }); },
    steps: [
      { html: '<p>Four channels play at once. <b>PU1</b> and <b>PU2</b> make bright pulse tones, <b>WAV</b> plays a wave you can draw (good for bass), and <b>NOI</b> makes noise, which is what drums are made of.</p><p>There is already a melody on PU1. Let\'s give it a beat.</p>' },
      { html: '<p>The cursor is in the NOI column. It needs a <b>new</b> chain, not chain 00 again.</p><p>Tap ' + kb('X') + ' twice, quickly. A double tap always gives the next unused number.</p>',
        hint: 'If it says 00, tap X twice quickly on it again and it becomes 01.',
        check: () => S.song.song.some(r => r[3] > 0),
        auto: () => { S.cur.song = { r: 0, c: 3 }; S.ch = 3; const n = nextUnusedChain(); tEdit(() => { S.song.song[0][3] = n; }); S.last.chain = n; } },
      { html: '<p>Now go down the layers: ' + kb('Shift', '→') + ' into the chain, double-tap ' + kb('X') + ' for a new phrase, then ' + kb('Shift', '→') + ' into that phrase.</p>',
        hint: 'The phrase should be 01. If the chain shows 00, that is the melody: double-tap X on it to swap in a fresh one.',
        check: () => S.screen === 'phrase' && S.ch === 3 && S.phraseIdx !== 0,
        auto: () => { S.screen = 'song'; S.cur.song = { r: 0, c: 3 }; gotoScreen('chain'); let p = S.song.chains[S.chainIdx].p[0]; if (p <= 0) { p = nextUnusedPhrase(); tEdit(() => { S.song.chains[S.chainIdx].p[0] = p; }); } S.cur.chain = { r: 0, c: 0 }; gotoScreen('phrase'); } },
      { html: '<p>Press ' + kb('X') + ' to place a note.</p><p>On NOI a note is not a pitch. Low notes rumble, high notes hiss.</p>',
        check: () => S.ch === 3 && tCount(r => r[0] > 0) >= 1,
        auto: () => { S.cur.phrase = { r: 0, c: 0 }; tEdit(() => { tPhrase()[0][0] = 25; tPhrase()[0][1] = 5; }); audition(3, 25, 5); } },
      { html: '<p>Make it a kick drum. Press ' + kb('→') + ' to reach the <code>IN</code> column, hold ' + kb('X') + ' and tap ' + kb('→') + ' until it reads <code>06</code> (KICK).</p><p>Then go back ' + kb('←') + ' to the note, hold ' + kb('X') + ' and tap ' + kb('↓') + ' once: <code>C-3</code>, an octave lower and much thumpier.</p>',
        check: () => tCount(r => r[1] === 6 && r[0] > 0 && r[0] <= 18) >= 1,
        auto: () => { tEdit(() => { tPhrase()[0][0] = 13; tPhrase()[0][1] = 6; }); S.last.note[3] = 13; S.last.instr[3] = 6; S.cur.phrase = { r: 0, c: 0 }; audition(3, 13, 6); } },
      { html: '<p>Move down to step 8 and press ' + kb('X') + '. Puddle remembers the last note and instrument you used, so that is a second kick with one key.</p>',
        check: () => tCount(r => r[1] === 6 && r[0] > 0) >= 2,
        auto: () => { tEdit(() => { tPhrase()[8][0] = 13; tPhrase()[8][1] = 6; }); S.cur.phrase = { r: 8, c: 0 }; } },
      { html: '<p>Now a snare on step 4. Press ' + kb('X') + ' there, change <code>IN</code> to <code>05</code> (SNARE), and raise the note two octaves to <code>C-5</code> with ' + kb('X', '↑') + '.</p>',
        check: () => tCount(r => r[1] === 5 && r[0] >= 25) >= 1,
        auto: () => { tEdit(() => { tPhrase()[4][0] = 37; tPhrase()[4][1] = 5; }); S.last.note[3] = 37; S.last.instr[3] = 5; S.cur.phrase = { r: 4, c: 0 }; audition(3, 37, 5); } },
      { html: '<p>Step C: press ' + kb('X') + ' for the second snare. Kick, snare, kick, snare.</p>',
        check: () => tCount(r => r[1] === 5 && r[0] > 0) >= 2,
        auto: () => { tEdit(() => { tPhrase()[12][0] = 37; tPhrase()[12][1] = 5; }); S.cur.phrase = { r: 12, c: 0 }; } },
      { html: '<p>Press ' + kb('Space') + ' to play the whole song: the melody and your beat together.</p>',
        check: () => S.playing && S.playMode === 'song', auto: () => playSong() },
      { html: '<p>' + kb('Enter') + ' loops only what you are looking at. ' + kb('Space') + ' plays everything.</p><p>Press ' + kb('Space') + ' to stop.</p>',
        check: (s, f) => !S.playing && f.stop, auto: () => stopPlay() },
      { html: '<p>For extra credit, add hi-hats: instrument <code>04</code> on steps 2, 6, A and E, at a high note like <code>C-7</code>.</p><p>Next: changing how an instrument sounds.</p>' },
    ],
  },
  {
    id: 'sound', title: 'Shape a sound', blurb: 'Open an instrument, change its width and fade, and draw a wave.',
    setup() { adoptSong(tutSong(2)); tutPlace({ screen: 'phrase', ch: 0, chain: 0, phrase: 0, phraseC: 1 }); },
    steps: [
      { html: '<p>Every note is played by an <b>instrument</b>, the number in the <code>IN</code> column. An instrument is a recipe for a sound: how loud, what shape, how it fades.</p><p>The cursor is on instrument <code>00</code> in the melody.</p>' },
      { html: '<p>Hold ' + kb('Shift') + ' and press ' + kb('→') + ' to open that instrument.</p>',
        check: () => S.screen === 'instr', auto: () => { S.screen = 'phrase'; gotoScreen('instr'); } },
      { html: '<p>Press ' + kb('X') + ' to hear it. Then move down to <code>WIDTH</code> and press ' + kb('←') + ' and ' + kb('→') + ' to try the four pulse widths. Each change plays the sound.</p>',
        check: (s, f) => f['instr:duty'],
        auto: () => { S.cur.instr.r = 5; tEdit(() => { S.song.instruments[S.instrIdx].duty = 1; }); S.tut.flags['instr:duty'] = 1; auditionInstrument(); } },
      { html: '<p>Move up to <code>FADE</code> and set it to <code>OUT 2</code>. The note now dies away like a plucked string. Watch the picture on the screen change with it.</p>',
        check: () => S.song.instruments[S.instrIdx].fade > 0,
        auto: () => { S.cur.instr.r = 3; tEdit(() => { S.song.instruments[S.instrIdx].fade = 2; }); auditionInstrument(); } },
      { html: '<p>Press ' + kb('Space') + ' to hear the melody with its new sound. Every note that uses instrument 00 changed at once.</p>',
        check: () => S.playing, auto: () => playSong() },
      { html: '<p>Press ' + kb('Space') + ' to stop. Then hold ' + kb('Z') + ' and tap ' + kb('→') + ' until the title reads <code>INSTR 02</code>. That is BASS, a <b>wave</b> instrument.</p>',
        check: () => !S.playing && S.screen === 'instr' && S.song.instruments[S.instrIdx].type === 1,
        auto: () => { stopPlay(); S.screen = 'instr'; S.instrIdx = 2; requestRender(); } },
      { html: '<p>A wave instrument plays a shape you draw. Drag the mouse across the left part of the picture on the screen to redraw it, and listen to how the tone changes.</p>',
        check: (s, f) => (f.waveDraw || 0) >= 3,
        auto: () => { const w = S.song.waves[S.song.instruments[S.instrIdx].wave]; tEdit(() => { for (let i = 0; i < 32; i++) w[i] = i < 8 ? 15 : i < 16 ? 10 : i < 24 ? 4 : 0; }); S.tut.flags.waveDraw = 3; auditionInstrument(); } },
      { html: '<p>Three kinds of instrument, one for each kind of channel: <b>pulse</b> for PU1 and PU2, <b>wave</b> for WAV, <b>noise</b> for NOI. The <code>TYPE</code> row switches between them.</p><p>Next: commands, the effects column.</p>' },
    ],
  },
  {
    id: 'commands', title: 'Commands', blurb: 'Chords from one channel, short notes, vibrato: the CMD column.',
    setup() { adoptSong(tutSong(2)); tutPlace({ screen: 'phrase', ch: 0, chain: 0, phrase: 0, phraseC: 2 }); },
    steps: [
      { html: '<p>The <code>CMD</code> column holds <b>commands</b>: one letter and a two-digit value. They bend, chop or wobble the note on that step. LSDJ works the same way and uses the same letters for these.</p>' },
      { html: '<p>The cursor is on the command column of step 0. Press ' + kb('X') + '.</p>',
        check: () => tCount(r => r[2] === 1) >= 1,
        auto: () => { S.cur.phrase = { r: 0, c: 2 }; tEdit(() => { tPhrase()[0][2] = 1; tPhrase()[0][3] = 0x37; }); } },
      { html: '<p><code>C37</code> is Chord. The channel flips between the note, 3 semitones up and 7 semitones up so fast it sounds like three notes at once. That one is a minor chord.</p><p>Press ' + kb('→') + ' to reach the value, hold ' + kb('X') + ' and tap ' + kb('↑') + ' to make it <code>47</code>: a major chord.</p>',
        check: () => tCount(r => r[2] === 1 && r[3] !== 0x37 && r[3] !== 0) >= 1,
        auto: () => { const r = tPhrase().find(x => x[2] === 1); tEdit(() => { r[3] = 0x47; }); } },
      { html: '<p>Press ' + kb('Enter') + ' to loop the phrase and hear it. Leave it playing.</p>',
        check: () => S.playing, auto: () => playHere() },
      { html: '<p>Move down to step 4 and put a <b>K</b> command on it. Either click <b>K Kill</b> in the list below, or press ' + kb('←') + ' to get onto the command letter, press ' + kb('X') + ', and hold ' + kb('X') + ' while tapping ' + kb('→') + ' until it reads K.</p><p><code>K03</code> cuts the note after half a step. Short and bouncy.</p>',
        check: () => tCount(r => r[2] === 5) >= 1,
        auto: () => { S.cur.phrase = { r: 4, c: 2 }; tEdit(() => { tPhrase()[4][2] = 5; tPhrase()[4][3] = 3; }); } },
      { html: '<p>One more. On step 8, add <b>V</b> for vibrato: <code>V42</code> is a gentle wobble. Raise the second digit for a wider one.</p>',
        check: () => tCount(r => r[2] === 11 && r[3] !== 0) >= 1,
        auto: () => { S.cur.phrase = { r: 8, c: 2 }; tEdit(() => { tPhrase()[8][2] = 11; tPhrase()[8][3] = 0x42; }); } },
      { html: '<p>Press ' + kb('Enter') + ' to stop.</p>',
        check: (s, f) => !S.playing && (f.stop || !f['play:phrase']), auto: () => stopPlay() },
      { html: '<p>There are twelve commands. Whenever the cursor is on the command column, the panel below lists them all, and the Guide has a full table.</p><p>Last lesson: turning loops into a song.</p>' },
    ],
  },
  {
    id: 'arrange', title: 'Build a song', blurb: 'Reuse phrases, transpose them, lay out the song and save it.',
    setup() { adoptSong(tutSong(2)); tutPlace({ screen: 'chain', ch: 0, chain: 0, chainR: 1, phrase: 0 }); },
    steps: [
      { html: '<p>A phrase is only 16 steps, about one bar. Songs get long by <b>reusing</b> phrases, not by writing more of them.</p><p>This is chain 00, the melody on PU1. It has one phrase.</p>' },
      { html: '<p>The cursor is on step 1. Press ' + kb('X') + ': phrase <code>00</code> again. The chain now plays it twice.</p>',
        check: () => chainLength(S.song, S.chainIdx) >= 2,
        auto: () => { S.cur.chain = { r: 1, c: 0 }; tEdit(() => { S.song.chains[S.chainIdx].p[1] = 0; }); } },
      { html: '<p>Press ' + kb('→') + ' to reach <code>TSP</code> (transpose) on that step, hold ' + kb('X') + ' and tap ' + kb('→') + ' until it reads <code>05</code>.</p><p>The second time around, every note plays 5 semitones higher. One phrase, two harmonies.</p>',
        check: () => S.song.chains[S.chainIdx].t.some(t => t !== 0),
        auto: () => { S.cur.chain = { r: 1, c: 1 }; tEdit(() => { S.song.chains[S.chainIdx].t[1] = 5; }); } },
      { html: '<p>Press ' + kb('Enter') + ' to loop the chain and hear both passes.</p>',
        check: () => S.playing && S.playMode === 'chain', auto: () => { S.screen = 'chain'; playHere(); } },
      { html: '<p>Press ' + kb('Enter') + ' to stop, then ' + kb('Shift', '←') + ' to go back out to the Song screen.</p>',
        check: () => !S.playing && S.screen === 'song', auto: () => { stopPlay(); gotoScreen('song'); } },
      { html: '<p>Row 00 has the melody on PU1 and the beat on NOI. Put the cursor on PU1, row 01, and press ' + kb('X') + ' to play chain 00 a second time. Leave NOI empty on row 01.</p>',
        check: () => S.song.song.filter(r => r[0] >= 0).length >= 2,
        auto: () => { S.cur.song = { r: 1, c: 0 }; S.ch = 0; tEdit(() => { S.song.song[1][0] = 0; }); } },
      { html: '<p>Press ' + kb('↑') + ' to go back to row 00, then ' + kb('Space') + '. Watch the highlights: PU1 moves on to row 01, while NOI hits an empty step and loops its own block. Each channel runs down its own column.</p>',
        hint: 'No drums? The song starts from the cursor\'s row, and NOI has nothing on row 01. Stop, go up to row 00 and press Space again.',
        check: () => S.playing && S.playMode === 'song' && S.playRow === 0, auto: () => { stopPlay(); S.screen = 'song'; S.cur.song.r = 0; playSong(); } },
      { html: '<p>Press ' + kb('Space') + ' to stop. Then press ' + kb('5') + ' (or click Project at the top) to see where songs are saved.</p>',
        check: () => !S.playing && S.screen === 'project', auto: () => { stopPlay(); gotoScreen('project'); } },
      { html: '<p><b>Save song</b> writes a .puddle file you can open again later. <b>Export WAV</b> makes an audio file you can share. ' + kb('Ctrl', 'Z') + ' undoes any edit.</p><p>That is everything you need. Open the demo song from this screen to see these ideas in a finished piece, and read "Moving on to LSDJ" in the Guide when you are ready for the real thing.</p>' },
    ],
  },
];

const Tutorial = {
  menu() {
    const done = S.prefs.lessons || {};
    let h = '<div class="dialog" role="dialog" aria-label="Tutorial"><h2>Tutorial</h2><p>Five short lessons. Each one starts from a prepared song, so you can take them in any order. Your own song is set aside and comes back when you leave.</p><div class="choices">';
    LESSONS.forEach((l, i) => { h += '<button data-lesson="' + i + '"><b>' + (i + 1) + '. ' + l.title + (done[l.id] ? '<span class="tick">done ✓</span>' : '') + '</b><span>' + l.blurb + '</span></button>'; });
    h += '</div><p style="margin-top:16px"><button class="btn quiet" data-close>Close</button></p></div>';
    showOverlay(h);
    $('#overlay').onclick = e => {
      const b = e.target.closest('button'); if (!b && e.target.id !== 'overlay') return;
      $('#overlay').onclick = null; closeOverlay();
      if (b && b.dataset.lesson) this.start(+b.dataset.lesson);
    };
  },

  start(i) {
    stopPlay();
    const stash = S.tut ? S.tut.stash : { json: S.json, undo: S.undo, redo: S.redo };
    clearTimeout(S.tut && S.tut.timer);
    S.tut = { lesson: i, step: 0, flags: {}, passed: false, stash, confirm: false, timer: 0 };
    LESSONS[i].setup();
    S.undo = []; S.redo = [];
    this.draw(); requestRender();
  },

  leave(keep) {
    const t = S.tut; if (!t) return;
    clearTimeout(t.timer); stopPlay();
    S.tut = null;
    if (keep) { S.undo = [t.stash.json]; S.redo = []; scheduleSave(); toast('Kept the tutorial song. Ctrl+Z brings your earlier song back.'); }
    else { S.undo = t.stash.undo; S.redo = t.stash.redo; restore(t.stash.json); resetContext(); }
    this.draw(); requestRender();
  },

  step() { const t = S.tut; return LESSONS[t.lesson].steps[t.step]; },

  check() {
    const t = S.tut; if (!t || t.passed) return;
    const st = this.step();
    if (st.check && st.check(S, t.flags)) {
      t.passed = true; this.draw();
      t.timer = setTimeout(() => this.advance(), 1100);
    }
  },

  advance() {
    const t = S.tut; if (!t) return;
    clearTimeout(t.timer);
    const L = LESSONS[t.lesson];
    if (t.step >= L.steps.length - 1) return;
    t.step++; t.flags = {}; t.passed = false;
    if (t.step === L.steps.length - 1) { S.prefs.lessons = Object.assign({}, S.prefs.lessons, { [L.id]: true }); savePrefs(); }
    this.draw(true); requestRender();
  },

  next(fromKey) {
    const t = S.tut; if (!t) return;
    const st = this.step(), L = LESSONS[t.lesson];
    if (st.check && !t.passed) return;                 // task steps advance by doing the task
    if (t.step >= L.steps.length - 1) { if (!fromKey) return; if (t.lesson < LESSONS.length - 1) this.start(t.lesson + 1); return; }
    this.advance();
  },

  auto() { const st = this.step(); if (st.auto) { st.auto(); requestRender(); this.check(); } },

  draw(pulse) {
    const el = $('#tutorial'), t = S.tut;
    if (!t) { el.hidden = true; el.innerHTML = ''; return; }
    const L = LESSONS[t.lesson], st = L.steps[t.step], last = t.step === L.steps.length - 1;
    let h = '<div class="meta"><span>Lesson ' + (t.lesson + 1) + ' of ' + LESSONS.length + ': ' + L.title + '</span><button data-t="leave">Leave tutorial</button></div>';
    h += '<div class="dots">' + L.steps.map((_, i) => '<i class="' + (i < t.step ? 'done' : i === t.step ? 'now' : '') + '"></i>').join('') + '</div>';
    if (t.confirm) {
      h += '<p><b>Leave the tutorial?</b> The song on screen is the tutorial\'s practice song.</p><div class="row"><button class="btn" data-t="restore">Go back to my own song</button><button class="btn" data-t="keep">Keep this practice song</button><button class="link" data-t="stay">Stay in the lesson</button></div>';
    } else {
      h += st.html;
      h += '<div class="row">';
      if (t.passed) h += '<span class="good">✓ Got it</span>';
      else if (st.check) { h += '<button class="link" data-t="auto">Do it for me</button>'; if (st.hint) h += '<span>' + st.hint + '</span>'; }
      else if (!last) h += '<button class="btn" data-t="next">Next <kbd>N</kbd></button>';
      else {
        if (t.lesson < LESSONS.length - 1) h += '<button class="btn" data-t="nextLesson">Next lesson: ' + LESSONS[t.lesson + 1].title + '</button>';
        h += '<button class="' + (t.lesson < LESSONS.length - 1 ? 'link' : 'btn') + '" data-t="leave">Finish</button>';
      }
      h += '</div>';
    }
    el.innerHTML = h; el.hidden = false;
    if (pulse) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
    $('#side').scrollTop = 0;
  },

  bind() {
    $('#tutorial').addEventListener('click', e => {
      const b = e.target.closest('button[data-t]'); if (!b || !S.tut) return;
      const a = b.dataset.t, t = S.tut;
      if (a === 'next') this.next(false);
      else if (a === 'auto') this.auto();
      else if (a === 'nextLesson') this.start(t.lesson + 1);
      else if (a === 'leave') { t.confirm = true; this.draw(); }
      else if (a === 'stay') { t.confirm = false; this.draw(); }
      else if (a === 'restore') this.leave(false);
      else if (a === 'keep') this.leave(true);
    });
  },
};
window.addEventListener('DOMContentLoaded', () => Tutorial.bind());

// ------------------------------------------------------------------ guide

const GUIDE = [
  { id: 'start', title: 'Start here', html:
    '<p>Puddle is a <b>tracker</b>: a way of writing music as a grid of steps instead of a piano roll or sheet music. Time runs down the screen. Each step can start a note. That is most of it.</p>' +
    '<p>It is modelled on LSDJ, the Game Boy tracker, and keeps the parts that matter: four simple sound channels, the same three-layer song structure, and the same way of editing with a handful of buttons. It leaves out the deep end, and adds an undo and a panel that explains things as you go.</p>' +
    '<h2>Sound in one minute</h2><ol>' +
    '<li>On the Song screen, press ' + kb('X') + '. A chain appears: <code>00</code>.</li>' +
    '<li>Hold ' + kb('Shift') + ' and press ' + kb('→') + ' to step inside the chain. Press ' + kb('X') + ' to add a phrase.</li>' +
    '<li>' + kb('Shift', '→') + ' again to step inside the phrase. Press ' + kb('X') + ' to place a note.</li>' +
    '<li>Move down a few steps, press ' + kb('X') + ' again. Hold ' + kb('X') + ' and tap the arrows to change a note.</li>' +
    '<li>Press ' + kb('Enter') + ' to loop it.</li></ol>' +
    '<p>The <b>Tutorial</b> button walks you through this and more, checking each step as you do it.</p>' +
    '<h2>If you get lost</h2><ul><li>The right-hand panel always says what the cursor is on and which keys work there.</li><li>' + kb('Ctrl', 'Z') + ' undoes anything.</li><li>You cannot break the app. The worst case is a strange noise.</li></ul>' },

  { id: 'screens', title: 'The five screens', html:
    '<p>Four screens sit in a row, each one a level deeper than the one before, plus Project off to the side.</p>' +
    '<pre>SONG  >  CHAIN  >  PHRASE  >  INSTRUMENT</pre>' +
    '<table><tr><th>Screen</th><th>What it holds</th></tr>' +
    '<tr><td><b>Song</b></td><td>Four columns, one per channel. Each step holds a chain number. This is the arrangement: what plays when.</td></tr>' +
    '<tr><td><b>Chain</b></td><td>Up to 16 phrase numbers, played in order, each with an optional transpose. Think "verse" or "chorus".</td></tr>' +
    '<tr><td><b>Phrase</b></td><td>16 steps. Each step can hold a note, an instrument number and a command. Think "one bar".</td></tr>' +
    '<tr><td><b>Instrument</b></td><td>The settings for one sound: volume, fade, shape and so on.</td></tr>' +
    '<tr><td><b>Project</b></td><td>Tempo, song name, colors, and saving, opening and exporting.</td></tr></table>' +
    '<p>Move between them with ' + kb('Shift', '← →') + ', the number keys ' + kb('1') + '–' + kb('5') + ', or by clicking the names at the top. ' + kb('Shift', '↑') + ' opens Project and ' + kb('Shift', '↓') + ' comes back.</p>' +
    '<p>Stepping right follows the cursor: from the Song screen you enter the chain under the cursor, from there the phrase under the cursor, from there the instrument on that step. If the step is empty there is nothing to enter yet, and Puddle tells you to add something first.</p>' +
    '<p>The same chain can be used on many song steps and the same phrase in many chains. Editing it changes every place it is used. That is the point: write a bar once, reuse it everywhere.</p>' },

  { id: 'keys', title: 'Keys', html:
    '<p>Puddle has two sets of controls that do the same things. The <b>LSDJ-style</b> keys stand in for the Game Boy\'s buttons, so the habits carry over. The <b>easy</b> keys are there if you would rather not hold one key while pressing another.</p>' +
    '<table><tr><th>Game Boy button</th><th>Puddle key</th></tr>' +
    '<tr><td>D-pad</td><td>' + kb('←') + ' ' + kb('↑') + ' ' + kb('↓') + ' ' + kb('→') + '</td></tr><tr><td>A</td><td>' + kb('X') + '</td></tr><tr><td>B</td><td>' + kb('Z') + '</td></tr><tr><td>Select</td><td>' + kb('Shift') + '</td></tr><tr><td>Start</td><td>' + kb('Enter') + '</td></tr></table>' +
    '<h2>Editing</h2><table><tr><th>To do this</th><th>LSDJ-style</th><th>Easy</th></tr>' +
    '<tr><td>Place a note, chain or phrase</td><td>' + kb('X') + '</td><td>double-click</td></tr>' +
    '<tr><td>A brand-new chain or phrase</td><td>' + kb('X') + ' twice, quickly</td><td></td></tr>' +
    '<tr><td>Change a value a little</td><td>' + kb('X', '← →') + '</td><td>' + kb('+') + ' ' + kb('-') + ' or mouse wheel</td></tr>' +
    '<tr><td>Change a value a lot</td><td>' + kb('X', '↑ ↓') + '</td><td>' + kb('PgUp') + ' ' + kb('PgDn') + '</td></tr>' +
    '<tr><td>Delete</td><td>' + kb('Z', 'X') + '</td><td>' + kb('Delete') + ' or right-click</td></tr>' +
    '<tr><td>Start selecting</td><td>' + kb('Shift', 'Z') + '</td><td>Shift-click</td></tr>' +
    '<tr><td>Copy the selection</td><td>' + kb('Z') + '</td><td>' + kb('Ctrl', 'C') + '</td></tr>' +
    '<tr><td>Cut the selection</td><td>' + kb('Z', 'X') + '</td><td>' + kb('Ctrl', 'X') + '</td></tr>' +
    '<tr><td>Paste</td><td>' + kb('Shift', 'X') + '</td><td>' + kb('Ctrl', 'V') + '</td></tr>' +
    '<tr><td>Undo, redo</td><td></td><td>' + kb('Ctrl', 'Z') + ', ' + kb('Ctrl', 'Y') + '</td></tr></table>' +
    '<h2>Getting around</h2><table><tr><th>To do this</th><th>Keys</th></tr>' +
    '<tr><td>Next or previous screen</td><td>' + kb('Shift', '← →') + '</td></tr>' +
    '<tr><td>Jump to a screen</td><td>' + kb('1') + ' Song, ' + kb('2') + ' Chain, ' + kb('3') + ' Phrase, ' + kb('4') + ' Instrument, ' + kb('5') + ' Project</td></tr>' +
    '<tr><td>Next or previous phrase in the chain (Phrase screen)</td><td>' + kb('Z', '↑ ↓') + '</td></tr>' +
    '<tr><td>Same spot on another channel (Chain, Phrase)</td><td>' + kb('Z', '← →') + '</td></tr>' +
    '<tr><td>Next or previous instrument (Instrument screen)</td><td>' + kb('Z', '← →') + '</td></tr>' +
    '<tr><td>Top or bottom of the list</td><td>' + kb('Home') + ' ' + kb('End') + '</td></tr></table>' +
    '<h2>Playing</h2><table><tr><th>To do this</th><th>Keys</th></tr>' +
    '<tr><td>Play or stop the whole song, from the song cursor\'s row</td><td>' + kb('Space') + '</td></tr>' +
    '<tr><td>Loop just the chain or phrase on screen</td><td>' + kb('Enter') + '</td></tr>' +
    '<tr><td>Mute the current channel</td><td>' + kb('M') + ', or click its name</td></tr></table>' +
    '<h2>Files and help</h2><p>' + kb('Ctrl', 'S') + ' save, ' + kb('Ctrl', 'O') + ' open, ' + kb('Ctrl', 'E') + ' export WAV, ' + kb('F1') + ' this guide, ' + kb('F2') + ' tutorial, ' + kb('F11') + ' full screen.</p>' },

  { id: 'hex', title: 'Counting in hex', html:
    '<p>Trackers count in <b>hexadecimal</b>: sixteen digits instead of ten. After 9 come A, B, C, D, E and F, and only then does the next column tick over.</p>' +
    '<pre>0 1 2 3 4 5 6 7 8 9 A B C D E F 10 11 ... 1F 20</pre>' +
    '<p>It looks odd for a day and then turns out to fit music well. A phrase has 16 steps, numbered <code>0</code> to <code>F</code>: one digit. The beats fall on <code>0</code>, <code>4</code>, <code>8</code> and <code>C</code>. Half a bar is <code>8</code>.</p>' +
    '<p>For two-digit values the first digit is worth 16. So <code>10</code> is sixteen, <code>20</code> is thirty-two, <code>78</code> is 7 × 16 + 8 = 120, and <code>FF</code> is 255, the biggest two-digit value.</p>' +
    '<p>You rarely need to convert. For most commands each digit is its own little dial, like speed and depth, and the helper panel spells out in words what any value means.</p>' +
    '<table><tr><th>Hex</th><th>Decimal</th><th>Where you meet it</th></tr><tr><td><code>0C</code></td><td>12</td><td>one octave in semitones</td></tr><tr><td><code>10</code></td><td>16</td><td>steps in a phrase</td></tr><tr><td><code>40</code></td><td>64</td><td>song rows, chains</td></tr><tr><td><code>78</code></td><td>120</td><td>a common tempo</td></tr><tr><td><code>80</code></td><td>128</td><td>phrases; half of the range</td></tr></table>' },

  { id: 'notes', title: 'Notes and octaves', html:
    '<p>A note reads like <code>C-4</code> or <code>F#3</code>: the letter is the key on a piano, <code>#</code> means sharp (the black key just above), and the number is the octave. Higher octave numbers are higher in pitch. <code>C-4</code> is middle C.</p>' +
    '<p>Going up one key at a time:</p><pre>C- C# D- D# E- F- F# G- G# A- A# B-</pre>' +
    '<p>Puddle\'s range is <code>C-2</code> to <code>B-7</code>. Each step up or down is a <b>semitone</b>; twelve of them make an octave.</p>' +
    '<h2>If you do not read music</h2><ul>' +
    '<li>Stay on the white keys (no <code>#</code>) and almost anything sounds fine together. That is the key of C major, or A minor if you keep coming home to A.</li>' +
    '<li>A simple bass line plays one low note per bar. Try C, then A, then F, then G.</li>' +
    '<li>For a quick chord on one channel, use the <code>C</code> command: <code>C47</code> on a note makes a major chord, <code>C37</code> a minor one.</li>' +
    '<li>Use the piano in the helper panel: click a key and it lands on the current step.</li></ul>' +
    '<p>An empty step does not mean silence. The last note keeps ringing until a new one starts, its instrument fades out, or a <code>K</code> command cuts it.</p>' },

  { id: 'channels', title: 'The four channels', html:
    '<p>Puddle plays four sounds at once and no more, like the Game Boy. Each channel can play one note at a time. That limit is where the style comes from.</p>' +
    '<table><tr><th>Channel</th><th>Sound</th><th>Usual job</th></tr>' +
    '<tr><td><b>PU1</b>, <b>PU2</b></td><td>Pulse waves: bright, buzzy, the classic chip sound. Four widths, from thin to full.</td><td>Melody, harmony, arpeggios, echoes</td></tr>' +
    '<tr><td><b>WAV</b></td><td>A short waveform you draw yourself, 32 points long. Softer and rounder than pulse.</td><td>Bass, soft leads, kick drums</td></tr>' +
    '<tr><td><b>NOI</b></td><td>Noise. The note sets how bright it is, not a pitch.</td><td>Drums, hi-hats, wind and crashes</td></tr></table>' +
    '<p>Click a channel\'s name under the screen (or press ' + kb('M') + ') to mute it. The bars beside the names show how loud each one is right now.</p>' +
    '<p>Each channel wants its own kind of instrument: pulse instruments on PU1 and PU2, wave on WAV, noise on NOI. A mismatched one still plays, using only the settings both kinds share, and the helper panel points it out.</p>' },

  { id: 'instruments', title: 'Instruments', html:
    '<p>An instrument is a saved sound. A song has 32 of them, <code>00</code> to <code>1F</code>. New songs start with eight ready to use: LEAD, PLUCK, BASS, SOFT, HAT, SNARE, KICK and BOOM.</p>' +
    '<p>On the Instrument screen, move with ' + kb('↑') + ' ' + kb('↓') + ' and change a setting with ' + kb('←') + ' ' + kb('→') + '. Every change plays the sound. ' + kb('X') + ' plays it again. ' + kb('Z', '← →') + ' moves to the previous or next instrument.</p>' +
    '<table><tr><th>Setting</th><th>What it does</th></tr>' +
    '<tr><td><b>TYPE</b></td><td>PULSE, WAVE or NOISE. Pick the kind that matches the channel it will play on.</td></tr>' +
    '<tr><td><b>VOLUME</b></td><td>Loudness at the start of the note, <code>0</code> to <code>F</code>.</td></tr>' +
    '<tr><td><b>FADE</b></td><td>OFF holds the volume. OUT 1–7 fades to silence (1 is fastest). IN 1–7 swells up from the starting volume.</td></tr>' +
    '<tr><td><b>LENGTH</b></td><td>HOLD rings until the next note. Otherwise the note stops by itself: each count is 1/64 of a second.</td></tr>' +
    '<tr><td><b>WIDTH</b> (pulse)</td><td>12.5% thin and nasal, 25% bright, 50% full and hollow, 75% same as 25%.</td></tr>' +
    '<tr><td><b>WAVE</b> (wave)</td><td>Which of the song\'s 16 drawn waves to play. Drag on the picture to redraw it.</td></tr>' +
    '<tr><td><b>SHAPE</b> (noise)</td><td>HISS is soft static. BUZZ is metallic and almost pitched.</td></tr>' +
    '<tr><td><b>SWEEP</b></td><td>Slides the pitch as the note starts. Negative falls (drums), positive rises (zaps).</td></tr>' +
    '<tr><td><b>PAN</b></td><td>LR both speakers, L- left, -R right.</td></tr></table>' +
    '<p>The picture on the screen shows the wave shape on the left and the loudness over the first second on the right.</p>' +
    '<p>Changing an instrument changes every note that uses it, everywhere in the song. To try a variation without losing the original, set up a spare instrument instead.</p>' },

  { id: 'commands', title: 'Commands', html:
    '<p>The last column of a phrase holds a command: a letter and a two-digit hex value. A command acts on its own step. Most of them last until the next note starts on that channel.</p>' +
    '<p>Add one with ' + kb('X') + ' on the command column, change the letter with ' + kb('X', '← →') + ', then move right to set the value. Or click one in the helper panel\'s list.</p>' +
    '<table><tr><th></th><th>Name</th><th>What it does</th></tr>' +
    Object.keys(CMD_INFO).map(l => '<tr><td><code>' + l + '</code></td><td><b>' + CMD_INFO[l].name + '</b></td><td>' + CMD_INFO[l].one + '. ' + CMD_INFO[l].more + '</td></tr>').join('') + '</table>' +
    '<p>These twelve use the same letters and broadly the same meanings as LSDJ. LSDJ has several more (tables, grooves, master volume, sweep, randomize, wave frames), and the exact ranges differ, so treat this as a warm-up and its manual as the reference.</p>' },

  { id: 'playback', title: 'How a song plays', html:
    '<p>Each channel reads <b>its own column</b> of the Song screen, top to bottom, independently of the others.</p><ol>' +
    '<li>Take the chain on the current song step.</li><li>Play that chain\'s phrases in order until an empty chain step.</li><li>Move to the next song step and repeat.</li>' +
    '<li>On reaching an <b>empty song step</b>, jump back to the top of that unbroken block of chains and keep going.</li></ol>' +
    '<p>So a column with chains on rows 00 to 03 and nothing on row 04 loops rows 00–03 forever. A channel with only one chain loops that chain. Channels do not have to be the same length: a one-bar drum loop can run under an eight-bar melody.</p>' +
    '<h2>Things that follow from this</h2><ul>' +
    '<li>A channel whose column is empty on the row you start from stays silent. To bring a channel in late, give it a chain of empty phrases first. The demo song does this for its lead.</li>' +
    '<li>A chain with no phrases at all plays as one bar of silence.</li>' +
    '<li>A gap in a chain ends it: phrases after an empty chain step are never reached.</li>' +
    '<li>' + kb('Space') + ' starts every channel from the song cursor\'s row. ' + kb('Enter') + ' on the Chain or Phrase screen loops just that chain or phrase, on its own channel.</li></ul>' +
    '<h2>Timing</h2><p>One step is a sixteenth note. Four steps make a beat, and a 16-step phrase is one bar. Tempo is in beats per minute and lives on the Project screen; the <code>T</code> command can change it mid-song.</p>' +
    '<p>Each step is divided into 6 <b>ticks</b>. Commands like <code>D</code> (delay) and <code>K</code> (kill) count in ticks, which is how you place things between steps.</p>' },

  { id: 'copy', title: 'Copy, paste and undo', html:
    '<p><b>Undo</b> is ' + kb('Ctrl', 'Z') + ' and <b>redo</b> is ' + kb('Ctrl', 'Y') + '. Undo reaches back about 300 edits, including loading a different song.</p>' +
    '<h2>Selecting</h2><ol><li>Put the cursor where the selection should start and press ' + kb('Shift', 'Z') + '.</li><li>Move the cursor. The selection grows as a box.</li><li>Press ' + kb('Z') + ' to copy, or ' + kb('Z', 'X') + ' to cut.</li><li>Move somewhere else and press ' + kb('Shift', 'X') + ' to paste.</li></ol>' +
    '<p>With the mouse: click the first cell, Shift-click the last, then ' + kb('Ctrl', 'C') + ' and ' + kb('Ctrl', 'V') + '. With nothing selected, ' + kb('Ctrl', 'C') + ' copies the whole step the cursor is on.</p>' +
    '<p>On the Phrase and Chain screens a paste keeps its columns: notes land in the note column, commands in the command column. On the Song screen it lands at the cursor\'s column, so you can copy an arrangement from one channel to another.</p>' +
    '<h2>Copying a whole phrase</h2><p>Select all 16 steps (' + kb('Home') + ', ' + kb('Shift', 'Z') + ', ' + kb('End') + ', then ' + kb('→') + ' to the last column), copy, make a new phrase with a double tap of ' + kb('X') + ' on the Chain screen, step inside and paste. Now you can vary the copy without touching the original.</p>' },

  { id: 'files', title: 'Saving and exporting', html:
    '<p>All of this is on the Project screen (' + kb('5') + ').</p>' +
    '<table><tr><th>Action</th><th>Key</th><th>What you get</th></tr>' +
    '<tr><td><b>Save song</b></td><td>' + kb('Ctrl', 'S') + '</td><td>A small <b>.puddle</b> file with everything: notes, instruments, waves, tempo. Puddle asks where to put it.</td></tr>' +
    '<tr><td><b>Open song</b></td><td>' + kb('Ctrl', 'O') + '</td><td>Loads a .puddle file in place of the current song. ' + kb('Ctrl', 'Z') + ' brings the old one back.</td></tr>' +
    '<tr><td><b>Export WAV</b></td><td>' + kb('Ctrl', 'E') + '</td><td>An audio file of one full pass through the song from row 00, ending where the longest channel loops. Plays anywhere.</td></tr></table>' +
    '<p>Puddle also remembers the song you were working on and brings it back the next time you start it. That is a convenience, not a backup: save a file for anything you care about.</p>' +
    '<p>.puddle files are plain text (JSON), so they are safe to email, back up or keep in version control.</p>' },

  { id: 'recipes', title: 'Recipes', html:
    '<h2>Drums on the noise channel</h2><table><tr><th>Sound</th><th>How</th></tr>' +
    '<tr><td>Kick</td><td>KICK (<code>06</code>) at a low note, <code>C-3</code> or below. Its falling sweep gives the thump.</td></tr>' +
    '<tr><td>Snare</td><td>SNARE (<code>05</code>) around <code>C-5</code>. Lower is fatter, higher is snappier.</td></tr>' +
    '<tr><td>Hi-hat</td><td>HAT (<code>04</code>) at <code>C-7</code>. For an open hat, copy the instrument and set LENGTH to HOLD and FADE to OUT 3.</td></tr>' +
    '<tr><td>Drum roll</td><td>A snare with <code>R03</code> hits twice in one step. <code>R02</code> is faster; <code>R93</code> gets louder each hit.</td></tr></table>' +
    '<p>Only one noise sound plays at a time, so a hat on the same step as a kick replaces it. Put them on different steps.</p>' +
    '<h2>A bigger kick</h2><p>Use BOOM (<code>07</code>) on the WAV channel at <code>C-4</code>: a sine wave that drops fast. It leaves NOI free for snares and hats, at the cost of interrupting the bass.</p>' +
    '<h2>Chords from one channel</h2><p>Put <code>C37</code> (minor) or <code>C47</code> (major) on every note of a PU2 phrase with the PLUCK instrument. Because an effect only lasts until the next note, each note needs its own command.</p>' +
    '<h2>Echo</h2><p>Copy the melody phrase from PU1 to a new phrase for PU2. In the copy, change the instrument to SOFT (<code>03</code>) and put <code>D03</code> on each note so it lands half a step late. For a wider sound add <code>O</code> commands: one channel left, one right.</p>' +
    '<h2>Bass that bounces</h2><p>On WAV, alternate a low note and the same note an octave up, with <code>K03</code> on the upper ones to keep them short.</p>' +
    '<h2>Swing</h2><p>Put <code>D02</code> on every note that sits on an odd step (1, 3, 5 ...). The off-beats arrive late and the rhythm starts to lope.</p>' +
    '<h2>Waltz time</h2><p>Put <code>H00</code> on step C of every phrase. Each phrase is now 12 steps: three beats.</p>' +
    '<h2>Laser, drop, riser</h2><p>A high pulse note with <code>PE0</code> falls fast (laser). A low one with <code>P04</code> climbs slowly (riser). Or set SWEEP on the instrument so every note does it.</p>' },

  { id: 'lsdj', title: 'Moving on to LSDJ', html:
    '<p>LSDJ (Little Sound Dj) is the tracker for the Game Boy that Puddle is modelled on. It runs on the real hardware or in an emulator. Puddle is not affiliated with it and is not a copy: it is a smaller sketchpad built on the same ideas, so the first hour with LSDJ feels familiar instead of baffling.</p>' +
    '<h2>What carries straight over</h2><ul>' +
    '<li><b>The structure.</b> Song, chain, phrase, instrument, in that left-to-right order, with 16-step phrases and transposable chains.</li>' +
    '<li><b>The four channels.</b> PU1, PU2, WAV and NOI.</li>' +
    '<li><b>The hands.</b> Tap A (' + kb('X') + ') to place, tap it twice for a new chain or phrase, hold it with the D-pad to change a value, hold Select (' + kb('Shift') + ') with the D-pad to move between screens, Start (' + kb('Enter') + ') to play. If you used the LSDJ-style keys here, your fingers already know it.</li>' +
    '<li><b>Hex</b>, and reading time top to bottom.</li>' +
    '<li><b>The command letters</b> you learned here: C, D, E, H, K, L, O, P, R, T, V, W.</li></ul>' +
    '<h2>What is different there</h2><ul>' +
    '<li><b>No mouse, no helper panel, no ' + kb('Ctrl', 'Z') + '.</b> Everything is done with eight buttons. Save often.</li>' +
    '<li><b>More screens.</b> Tables (tiny per-instrument sequences), grooves (custom timing and swing), a synth and wave editor, and more.</li>' +
    '<li><b>More in the WAV channel.</b> LSDJ can play drum-kit samples and a speech synthesizer there, on top of drawn waves.</li>' +
    '<li><b>More commands and different value ranges.</b> The letters match; the fine print does not always. Keep its manual open.</li>' +
    '<li><b>Hardware quirks.</b> Puddle\'s sound is Game Boy-flavoured, not an emulation. Real instruments there have a few more settings and behave slightly differently, and notes may be labelled an octave apart from Puddle\'s.</li>' +
    '<li><b>Bigger songs.</b> More song rows, chains and phrases than Puddle offers.</li></ul>' +
    '<h2>A good first session</h2><p>Rebuild something you made here: a four-step kick and snare, then a bass line, then a melody. You already know what you want to happen, so all you are learning is where LSDJ keeps it.</p>' },

  { id: 'trouble', title: 'Troubleshooting', html:
    '<h2>No sound</h2><ul><li>Check VOLUME on the Project screen and your computer\'s own volume.</li><li>Check that the channel is not muted: a muted name under the screen is struck through. Click it to unmute.</li><li>Check the instrument\'s VOLUME is above 0.</li><li>Press ' + kb('Space') + ' with the song cursor on a row that has chains in it.</li></ul>' +
    '<h2>A channel is silent when the song plays</h2><p>Its column is probably empty on the row you started from. A channel only plays if it has a chain on the starting row. See "How a song plays".</p>' +
    '<h2>"No chain on this song step yet"</h2><p>You tried to step inside an empty step. Press ' + kb('X') + ' to put something there first, then ' + kb('Shift', '→') + '.</p>' +
    '<h2>I changed a phrase and something else changed too</h2><p>That phrase is used in more than one place. Make a copy to edit instead: see "Copy, paste and undo".</p>' +
    '<h2>The note keeps ringing</h2><p>Notes last until the next note on that channel. Give the instrument a FADE or LENGTH, or put <code>K00</code> on the step where it should stop.</p>' +
    '<h2>Keys do nothing</h2><p>If a text box is active (song or instrument name), press ' + kb('Esc') + ' to leave it. Click the tracker screen once to be sure the window is listening.</p>' +
    '<h2>Starting over</h2><p>Project, then NEW SONG. Your settings and tutorial progress are kept.</p>' },
];

function openGuide(id) {
  let cur = id || openGuide.last || 'start', q = '';
  const text = s => s.html.replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').toLowerCase();
  const draw = keepFocus => {
    const list = GUIDE.filter(s => !q || s.title.toLowerCase().includes(q) || text(s).includes(q));
    if (q && list.length && !list.some(s => s.id === cur)) cur = list[0].id;
    const sec = GUIDE.find(s => s.id === cur) || GUIDE[0];
    openGuide.last = sec.id;
    const nav = list.map(s => '<button data-g="' + s.id + '" aria-current="' + (s.id === sec.id) + '">' + s.title + '</button>').join('') || '<div class="none">No section mentions that.</div>';
    if (!keepFocus) {
      showOverlay('<div class="guide" role="dialog" aria-label="Guide"><nav><input type="search" placeholder="Search the guide" aria-label="Search the guide" value="' + esc(q) + '"><div class="toc">' + nav + '</div></nav><article></article></div>');
      $('#overlay .guide input').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(true); });
    } else $('#overlay .toc').innerHTML = nav;
    const art = $('#overlay article');
    art.innerHTML = '<button class="btn quiet close" data-close>Close <kbd>Esc</kbd></button><h1>' + sec.title + '</h1>' + sec.html;
    art.scrollTop = 0;
  };
  draw(false);
  $('#overlay').onclick = e => {
    const g = e.target.closest('[data-g]');
    if (g) { cur = g.dataset.g; draw(true); return; }
    if (e.target.closest('[data-close]') || e.target.id === 'overlay') { $('#overlay').onclick = null; closeOverlay(); }
  };
}
