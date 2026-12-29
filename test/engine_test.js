const OUT = require('path').join(__dirname, 'out') + require('path').sep; require('fs').mkdirSync(OUT, { recursive: true });
const { PuddleEngine } = require('../app/engine.js');
const S = require('../app/song.js');
const fs = require('fs');
const sr = 44100;
function assert(c, m) { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); }
function domFreq(buf) { // autocorrelation-free: count rising zero crossings
  let z = 0; for (let i = 1; i < buf.length; i++) if (buf[i - 1] <= 0 && buf[i] > 0) z++;
  return z * sr / buf.length;
}
function rms(b) { let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); }

// 1. pitch: A-4 on pulse and wave
for (const [ch, ins] of [[0, 0], [1, 0], [2, 2]]) {
  const e = new PuddleEngine(sr); const song = S.blankSong(); e.setSong(song);
  const L = new Float32Array(sr), R = new Float32Array(sr);
  e.preview(ch, S.noteFromName('A-4') - 1, ins); e.ch[ch].preview = -1;
  e.render(L, R, sr);
  const f = domFreq(L.subarray(2000)) ;
  assert(Math.abs(f - 440) < 3, `ch${ch} A-4 = ${f.toFixed(1)} Hz`);
  assert(!L.some(Number.isNaN), 'no NaN');
  assert(rms(L) > 0.03 && Math.max(...L) <= 1, `ch${ch} level rms ${rms(L).toFixed(3)} peak ${Math.max(...L).toFixed(3)}`);
}
// 2. noise makes sound, fades out
{ const e = new PuddleEngine(sr); e.setSong(S.blankSong()); const L = new Float32Array(sr), R = new Float32Array(sr);
  e.preview(3, 36, 5); e.render(L, R, sr);
  assert(rms(L.subarray(0, 4000)) > 0.02, 'snare audible ' + rms(L.subarray(0, 4000)).toFixed(3));
  assert(rms(L.subarray(30000)) < 1e-3, 'snare fades to silence'); }
// 3. demo song renders, loops, right length
{ const e = new PuddleEngine(sr); const song = S.demoSong(); e.setSong(song); e.stopAtEnd = true; e.play({ mode: 'song', row: 0 });
  const chunks = []; let total = 0;
  while (e.playing && total < sr * 600) { const L = new Float32Array(1024), R = new Float32Array(1024); e.render(L, R, 1024); chunks.push([L, R]); total += 1024; }
  const expect = 8 * 16 * 6 * (sr * 2.5 / song.tempo);   // 8 bars
  assert(Math.abs(total - expect) < 2048, `demo length ${(total / sr).toFixed(2)}s, expected ${(expect / sr).toFixed(2)}s`);
  let peak = 0, sq = 0; const pcm = Buffer.alloc(44 + total * 4);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + total * 4, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(sr, 24); pcm.writeUInt32LE(sr * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(total * 4, 40);
  let o = 44; for (const [L, R] of chunks) for (let i = 0; i < 1024; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sq += L[i] * L[i]; pcm.writeInt16LE(Math.round(L[i] * 32767), o); pcm.writeInt16LE(Math.round(R[i] * 32767), o + 2); o += 4; }
  fs.writeFileSync(OUT + 'demo.wav', pcm);
  assert(peak < 0.99 && peak > 0.2, `demo peak ${peak.toFixed(3)}, rms ${Math.sqrt(sq / total).toFixed(3)}`); }
// 4. commands: K kills, D delays, H hops, T sets tempo, chain transpose
{ const e = new PuddleEngine(sr); const song = S.blankSong();
  song.phrases[0] = S.phraseFrom('A-4:00:K03 . . . A-4:00:D03 . . . A-4:00:T50 . . . _::H00 . . .', 0);
  song.chains[0].p[0] = 0; song.chains[0].t[0] = 12; song.song[0][0] = 0; e.setSong(song); e.play({ mode: 'song', row: 0 });
  const tick = sr * 2.5 / 120; const L = new Float32Array(sr * 4), R = new Float32Array(sr * 4);
  const seg = (a, b) => L.subarray(Math.round(a * tick), Math.round(b * tick));
  e.render(L, R, Math.round(tick * 60));
  assert(Math.abs(domFreq(seg(0.5, 2.5)) - 880) < 25, 'transpose +12 → ' + domFreq(seg(0.5, 2.5)).toFixed(0) + ' Hz');
  assert(rms(seg(4, 23)) < 1e-3, 'K03 silences after 3 ticks');
  assert(rms(seg(24, 26.8)) < 1e-3 && rms(seg(27.2, 30)) > 0.02, 'D03 delays the note 3 ticks');
  assert(e.tempo === 0x50, 'T50 sets tempo 80');
  const e2 = new PuddleEngine(sr); e2.setSong(song); e2.play({ mode: 'phrase', ch: 0, phrase: 0 });
  const rows = []; for (let i = 0; i < 6 * 14; i++) { e2._tick(); if (e2.ch[0].tick === 1) rows.push(e2.ch[0].row); }
  assert(rows.join(',') === '0,1,2,3,4,5,6,7,8,9,10,11,0,1', 'H00 hops at row C: ' + rows.join(',')); }
// 5. song looping: channel column loops to block start; empty chain rests
{ const e = new PuddleEngine(sr); const song = S.blankSong(); song.phrases[0] = S.phraseFrom('C-4', 0);
  song.chains[0].p[0] = 0; song.chains[1].p[0] = 0; song.chains[1].p[1] = 0;
  song.song[2][0] = 0; song.song[3][0] = 1; song.song[2][1] = 5; /* chain 5 is empty */ e.setSong(song); e.play({ mode: 'song', row: 3 });
  const seq = []; for (let i = 0; i < 6 * 16 * 5; i++) { e._tick(); if (i % 96 === 0) seq.push(e.ch[0].songRow + ':' + e.ch[0].chainStep); }
  assert(seq.join(' ') === '3:0 3:1 2:0 3:0 3:1', 'loop to block start: ' + seq.join(' '));
  assert(e.ch[1].on === false, 'channel starting on empty cell stays off');
  const e3 = new PuddleEngine(sr); e3.setSong(song); e3.play({ mode: 'song', row: 2 }); for (let i = 0; i < 97; i++) e3._tick();
  assert(e3.ch[1].on && e3.ch[1].loops === 1, 'empty chain = one phrase of rest then loops'); }
