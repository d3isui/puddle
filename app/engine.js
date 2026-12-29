/* Puddle sound engine.
 *
 * One self-contained class with no outside references, because its source text
 * (PuddleEngine.toString()) is also loaded into the audio thread, and the same
 * class renders WAV exports offline.
 *
 * Four voices, loosely modelled on the Game Boy:
 *   0, 1  pulse   (four duty cycles)
 *   2     wave    (32-step, 16-level drawable waveform)
 *   3     noise   (15-bit "hiss" or 7-bit "buzz" shift register)
 *
 * Timing: 6 ticks per phrase row, 4 rows per beat. Envelopes and note lengths
 * run on a fixed 64 Hz clock, like the hardware.
 */
class PuddleEngine {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.song = null;
    this.playing = false;
    this.mode = 'song';
    this.tempo = 120;
    this.baseTempo = 120;
    this.master = 0.9;
    this.tickPos = 0;
    this.framePos = 0;
    this.frameLen = sampleRate / 64;
    this.slew = 1 - Math.exp(-1 / (0.0012 * sampleRate));
    this.mute = [false, false, false, false];
    this.hp = [0, 0, 0, 0];
    this.ended = false;
    this.stopAtEnd = false;
    this.waveMeans = [];
    this.duties = [0.125, 0.25, 0.5, 0.75];
    this.defIns = { type: 0, vol: 12, fade: 0, len: 0, duty: 2, sweep: 0, pan: 0, wave: 0, shape: 0 };
    this.defWave = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
    this.ch = [];
    for (let i = 0; i < 4; i++) {
      this.ch.push({
        i, kind: i < 2 ? 0 : (i === 2 ? 1 : 2),
        // sequencer
        on: false, songRow: 0, blockStart: 0, chain: -1, chainStep: 0, phrase: -1, row: 0, tick: 0, tsp: 0, loops: 0,
        // voice
        active: false, instr: 0, note: 24, pitchOff: 0, bend: 0, slideTo: -1, slideSpd: 0,
        vibPh: 0, vibSpd: 0, vibDep: 0, arpOn: false, arp1: 0, arp2: 0, arpIdx: 0,
        vol: 0, envDir: 0, envPer: 0, envCnt: 0, len: -1, duty: 2, panL: 1, panR: 1,
        kill: -1, delay: -1, pendNote: 0, rtPer: 0, rtCnt: 0, rtDelta: 0, rtAcc: 0,
        phase: 0, freq: 261.63, gain: 0, waveIdx: 0, lfsr: 0x7fff, short: false, nph: 0, nout: 1,
        preview: -1,
      });
    }
  }

  setSong(song) {
    this.song = song;
    if (song.tempo !== this.baseTempo || !this.playing) {
      this.baseTempo = song.tempo;
      this.tempo = song.tempo;
    }
    this.waveMeans = song.waves.map(w => { let s = 0; for (let i = 0; i < 32; i++) s += w[i]; return s / 32; });
  }

  setMute(m) { this.mute = m.slice(); }

  /* opts: {mode:'song', row} | {mode:'chain', ch, chain} | {mode:'phrase', ch, phrase} */
  play(opts) {
    if (!this.song) return;
    this.stop();
    const song = this.song;
    this.mode = opts.mode;
    this.tempo = this.baseTempo = song.tempo;
    this.tickPos = 0;
    this.ended = false;
    for (const c of this.ch) { c.on = false; c.loops = 0; c.tick = 0; c.row = 0; c.chainStep = 0; c.tsp = 0; c.chain = -1; c.phrase = -1; }
    if (opts.mode === 'song') {
      const row = opts.row | 0;
      let any = false;
      for (const c of this.ch) {
        if (song.song[row][c.i] < 0) continue;
        let b = row;
        while (b > 0 && song.song[b - 1][c.i] >= 0) b--;
        c.blockStart = b;
        c.songRow = row;
        c.on = true;
        any = true;
        this._enterChain(c);
      }
      if (!any) { this.ended = true; return; }
    } else if (opts.mode === 'chain') {
      const c = this.ch[opts.ch];
      c.on = true; c.chain = opts.chain; c.chainStep = 0;
      this._enterPhrase(c);
    } else {
      const c = this.ch[opts.ch];
      c.on = true; c.phrase = opts.phrase; c.row = 0; c.tsp = 0;
    }
    this.playing = true;
  }

  stop() {
    this.playing = false;
    for (const c of this.ch) { c.on = false; c.active = false; c.delay = -1; c.preview = -1; }
  }

  /* Audition a note (0-based note index) without the sequencer. */
  preview(chIdx, note, instr) {
    if (!this.song) return;
    const c = this.ch[chIdx];
    c.instr = instr;
    this._trigger(c, note);
    c.preview = Math.floor(this.sr * 0.45);
  }

  getState() {
    const out = { playing: this.playing, tempo: this.tempo, mode: this.mode, ended: this.ended, ch: [] };
    for (const c of this.ch) {
      out.ch.push({ on: c.on, songRow: c.songRow, chain: c.chain, chainStep: c.chainStep, phrase: c.phrase, row: c.row,
        vol: c.active && !this.mute[c.i] ? c.vol : 0, note: Math.round(c.note) });
    }
    return out;
  }

  // ---- sequencer ---------------------------------------------------------

  _enterChain(c) {
    c.chain = this.song.song[c.songRow][c.i];
    if (c.chain < 0) { c.on = false; c.active = false; return; }
    c.chainStep = 0;
    this._enterPhrase(c);
  }

  _enterPhrase(c) {
    const chn = this.song.chains[c.chain];
    const p = chn ? chn.p[c.chainStep] : -1;
    if (p < 0) { c.phrase = -1; c.tsp = 0; }   // an empty chain plays as one phrase of silence
    else { c.phrase = p; c.tsp = chn.t[c.chainStep]; }
    c.row = 0;
  }

  _nextPhrase(c, row) {
    if (this.mode === 'phrase') { c.row = row; c.loops++; return; }
    c.chainStep++;
    const chn = this.song.chains[c.chain];
    if (c.chainStep >= 16 || !chn || chn.p[c.chainStep] < 0) this._nextChain(c);
    else this._enterPhrase(c);
    c.row = row;
  }

  _nextChain(c) {
    if (this.mode === 'chain') { c.chainStep = 0; c.loops++; this._enterPhrase(c); return; }
    c.songRow++;
    if (c.songRow >= this.song.song.length || this.song.song[c.songRow][c.i] < 0) { c.songRow = c.blockStart; c.loops++; }
    this._enterChain(c);
  }

  _readRow(c) {
    const song = this.song;
    let guard = 0, r;
    for (;;) {
      const ph = c.phrase >= 0 ? song.phrases[c.phrase] : null;
      r = ph ? ph[c.row] : null;
      if (r && r[2] === 4 && guard < 6) {          // H: hop to the next phrase
        guard++;
        this._nextPhrase(c, r[3] & 15);
        if (!c.on) return;
        continue;
      }
      break;
    }
    if (!r) return;
    const note = r[0], ins = r[1], cmd = r[2], val = r[3];
    if (ins >= 0) c.instr = ins;
    let trig = note > 0;
    const n = note - 1 + c.tsp;
    if (trig && cmd === 2 && val > 0) { c.delay = val; c.pendNote = n; trig = false; }                 // D
    else if (trig && cmd === 6 && c.active) { c.slideTo = Math.max(-12, Math.min(83, n)); c.slideSpd = val; trig = false; } // L
    if (trig) this._trigger(c, n);
    switch (cmd) {
      case 1: // C chord
        if (val) { c.arpOn = true; c.arp1 = val >> 4; c.arp2 = val & 15; c.arpIdx = 0; } else c.arpOn = false;
        break;
      case 3: { // E envelope
        c.vol = val >> 4;
        const p = val & 7;
        c.envPer = p; c.envDir = p ? ((val & 8) ? 1 : -1) : 0; c.envCnt = p;
        break;
      }
      case 5: c.kill = val; break;                                                  // K
      case 7: c.panL = (val & 0xf0) ? 1 : 0; c.panR = (val & 0x0f) ? 1 : 0; break;   // O
      case 8: c.bend = (val < 128 ? val : val - 256) / 16; break;                    // P
      case 9: { // R retrigger
        c.rtPer = val & 15; c.rtCnt = 0; c.rtAcc = 0;
        const x = val >> 4;
        c.rtDelta = x < 8 ? -x : x - 8;
        break;
      }
      case 10: if (val >= 32) this.tempo = val; break;                               // T
      case 11: c.vibSpd = val >> 4; c.vibDep = val & 15; break;                      // V
      case 12: // W
        if (c.kind === 0) c.duty = val & 3;
        else if (c.kind === 1) c.waveIdx = val & 15;
        else c.short = !!(val & 1);
        break;
    }
  }

  _trigger(c, n) {
    const ins = this.song.instruments[c.instr] || this.defIns;
    c.active = true;
    c.note = Math.max(-12, Math.min(83, n));
    c.pitchOff = 0;
    c.bend = (ins.sweep | 0) / 16;
    c.slideTo = -1;
    c.vibSpd = 0; c.vibDep = 0; c.vibPh = 0;
    c.arpOn = false; c.arpIdx = 0;
    c.vol = ins.vol & 15;
    const f = ins.fade | 0;
    c.envPer = Math.abs(f); c.envDir = f > 0 ? -1 : (f < 0 ? 1 : 0); c.envCnt = c.envPer;
    c.len = ins.len > 0 ? ins.len : -1;
    c.duty = ins.duty & 3;
    c.panL = ins.pan === 2 ? 0 : 1;
    c.panR = ins.pan === 1 ? 0 : 1;
    c.kill = -1; c.rtPer = 0; c.rtAcc = 0; c.delay = -1; c.preview = -1;
    c.phase = 0;
    if (c.kind === 1) c.waveIdx = ins.wave & 15;
    if (c.kind === 2) { c.lfsr = 0x7fff; c.short = ins.shape === 1; c.nph = 0; c.nout = 1; }
    this._pitch(c, 0);
  }

  _pitch(c, extra) {
    let p = c.note + c.pitchOff + extra;
    if (p < -24) p = -24; else if (p > 96) p = 96;
    c.freq = 65.40639 * Math.pow(2, p / 12);
  }

  _voiceTick(c) {
    if (c.delay >= 0) {
      if (c.delay === 0) { c.delay = -1; this._trigger(c, c.pendNote); }
      else c.delay--;
    }
    if (!c.active) return;
    if (c.kill >= 0) {
      if (c.kill === 0) { c.kill = -1; c.active = false; return; }
      c.kill--;
    }
    if (c.rtPer > 0) {
      c.rtCnt++;
      if (c.rtCnt >= c.rtPer) {
        c.rtCnt = 0;
        c.rtAcc += c.rtDelta;
        const ins = this.song.instruments[c.instr] || this.defIns;
        c.vol = Math.max(0, Math.min(15, (ins.vol & 15) + c.rtAcc));
        c.envCnt = c.envPer;
        c.len = ins.len > 0 ? ins.len : -1;
        c.phase = 0;
        if (c.kind === 2) { c.lfsr = 0x7fff; c.nph = 0; }
      }
    }
    if (c.bend) c.pitchOff += c.bend;
    if (c.slideTo >= 0) {
      const cur = c.note + c.pitchOff;
      const step = c.slideSpd ? c.slideSpd / 16 : 999;
      const d = c.slideTo - cur;
      if (Math.abs(d) <= step) { c.note = c.slideTo; c.pitchOff = 0; c.bend = 0; c.slideTo = -1; }
      else { c.pitchOff += d > 0 ? step : -step; }
    }
    let extra = 0;
    if (c.vibDep) {
      c.vibPh += c.vibSpd / 32;
      extra += Math.sin(6.283185307 * c.vibPh) * c.vibDep / 16;
    }
    if (c.arpOn) {
      extra += c.arpIdx === 1 ? c.arp1 : (c.arpIdx === 2 ? c.arp2 : 0);
      c.arpIdx = (c.arpIdx + 1) % 3;
    }
    this._pitch(c, extra);
  }

  _tick() {
    const playing = this.playing;
    for (const c of this.ch) {
      if (playing && c.on) {
        if (c.tick >= 6) { c.tick = 0; c.row++; if (c.row >= 16) this._nextPhrase(c, 0); }
        if (c.on && c.tick === 0) this._readRow(c);
        c.tick++;
      }
      this._voiceTick(c);
    }
    if (playing && this.mode === 'song') {
      let done = true;
      for (const c of this.ch) if (c.on && c.loops < 1) done = false;
      if (done) { this.ended = true; if (this.stopAtEnd) this.stop(); }
    }
  }

  _frame() {
    for (const c of this.ch) {
      if (!c.active) continue;
      if (c.len > 0) { c.len--; if (c.len === 0) { c.active = false; continue; } }
      if (c.envPer > 0) {
        c.envCnt--;
        if (c.envCnt <= 0) {
          c.envCnt = c.envPer;
          if (c.envDir > 0 && c.vol < 15) c.vol++;
          else if (c.envDir < 0 && c.vol > 0) c.vol--;
        }
      }
    }
  }

  // ---- synthesis ---------------------------------------------------------

  render(L, R, n) {
    const sr = this.sr, slew = this.slew, hp = this.hp, chs = this.ch, mute = this.mute;
    const song = this.song;
    for (let s = 0; s < n; s++) {
      if (song) {
        if (this.tickPos <= 0) { this._tick(); this.tickPos += sr * 2.5 / this.tempo; }
        this.tickPos--;
        if (this.framePos <= 0) { this._frame(); this.framePos += this.frameLen; }
        this.framePos--;
      }
      let l = 0, r = 0;
      for (let k = 0; k < 4; k++) {
        const c = chs[k];
        if (c.preview > 0 && --c.preview === 0) c.active = false;
        const target = c.active && !mute[k] ? c.vol / 15 : 0;
        c.gain += (target - c.gain) * slew;
        if (c.gain < 0.0002 && target === 0) continue;
        let v;
        if (c.kind === 0) {
          let dt = c.freq / sr; if (dt > 0.45) dt = 0.45;
          let ph = c.phase + dt; if (ph >= 1) ph -= 1;
          c.phase = ph;
          const w = this.duties[c.duty];
          v = ph < w ? 1 : -1;
          // polyBLEP at the rising edge (phase 0) and the falling edge (phase w)
          if (ph < dt) { const t = ph / dt; v += t + t - t * t - 1; }
          else if (ph > 1 - dt) { const t = (ph - 1) / dt; v += t * t + t + t + 1; }
          let p2 = ph - w; if (p2 < 0) p2 += 1;
          if (p2 < dt) { const t = p2 / dt; v -= t + t - t * t - 1; }
          else if (p2 > 1 - dt) { const t = (p2 - 1) / dt; v -= t * t + t + t + 1; }
          v = (v - (2 * w - 1)) * 0.8;
        } else if (c.kind === 1) {
          const wv = song.waves[c.waveIdx] || this.defWave;
          const mean = c.waveIdx < this.waveMeans.length ? this.waveMeans[c.waveIdx] : 7.5;
          let d = 32 * c.freq / sr; if (d > 64) d = 64;
          // average the stepped waveform over this sample's span (box filter)
          let x = c.phase, end = x + d, sum = 0;
          while (x < end) {
            const fl = Math.floor(x);
            let nx = fl + 1; if (nx > end) nx = end;
            sum += wv[fl & 31] * (nx - x);
            x = nx;
          }
          c.phase = end >= 32 ? end - 32 * Math.floor(end / 32) : end;
          v = (sum / d - mean) / 7.5;
        } else {
          let d = 32 * c.freq / sr; if (d > 16) d = 16;
          let t = 0, acc = 0;
          while (c.nph + (1 - t) * d >= 1) {
            const dtS = (1 - c.nph) / d;
            acc += c.nout * dtS; t += dtS; c.nph = 0;
            const bit = (c.lfsr ^ (c.lfsr >> 1)) & 1;
            c.lfsr = (c.lfsr >> 1) | (bit << 14);
            if (c.short) c.lfsr = (c.lfsr & ~0x40) | (bit << 6);
            c.nout = (c.lfsr & 1) ? -1 : 1;
          }
          acc += c.nout * (1 - t);
          c.nph += (1 - t) * d;
          v = acc * 0.75;
        }
        v *= c.gain * 0.24;
        if (c.panL) l += v;
        if (c.panR) r += v;
      }
      // DC blocker, like the output capacitor on the real thing
      const yl = l - hp[0] + 0.9985 * hp[1]; hp[0] = l; hp[1] = yl;
      const yr = r - hp[2] + 0.9985 * hp[3]; hp[2] = r; hp[3] = yr;
      let ol = yl * this.master, or = yr * this.master;
      if (ol > 1) ol = 1; else if (ol < -1) ol = -1;
      if (or > 1) or = 1; else if (or < -1) or = -1;
      L[s] = ol; R[s] = or;
    }
  }
}

if (typeof module !== 'undefined') module.exports = { PuddleEngine };
