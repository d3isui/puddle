/* Puddle: screens, input, editing, files. */
'use strict';

const $ = s => document.querySelector(s);
const PALETTES = { puddle: 'PUDDLE', pea: 'PEA SOUP', paper: 'PAPER', dusk: 'DUSK' };
const PROJECT_ROWS = ['name', 'tempo', 'master', 'palette', 'save', 'open', 'export', 'new', 'demo'];
const PROJECT_LABELS = { name: 'NAME', tempo: 'TEMPO', master: 'VOLUME', palette: 'COLORS', save: 'SAVE SONG', open: 'OPEN SONG', export: 'EXPORT WAV', new: 'NEW SONG', demo: 'DEMO SONG' };
const INSTR_LABELS = { name: 'NAME', type: 'TYPE', vol: 'VOLUME', fade: 'FADE', len: 'LENGTH', duty: 'WIDTH', wave: 'WAVE', shape: 'SHAPE', sweep: 'SWEEP', pan: 'PAN' };
const SCREEN_ORDER = ['song', 'chain', 'phrase', 'instr'];
const LS_SONG = 'puddle.song.v1', LS_PREFS = 'puddle.prefs.v1';

function instrFields(ins) { return ['name', 'type', 'vol', 'fade', 'len', ['duty', 'wave', 'shape'][ins.type], 'sweep', 'pan']; }

const S = {
  song: null, json: '',
  screen: 'song', prevScreen: 'song', ch: 0,
  cur: { song: { r: 0, c: 0 }, chain: { r: 0, c: 0 }, phrase: { r: 0, c: 0 }, instr: { r: 2 }, project: { r: 1 } },
  songTop: 0, chainIdx: 0, phraseIdx: 0, instrIdx: 0, hasChain: false, hasPhrase: false,
  last: { chain: 0, phrase: 0, note: [25, 25, 13, 25], instr: [0, 1, 2, 5], cmd: 1, val: {} },
  sel: null, clip: null,
  held: { a: false, b: false }, bUsed: false, tap: { id: '', t: 0, fresh: false },
  playing: false, playMode: '', pos: null, posKey: '',
  mute: [false, false, false, false],
  undo: [], redo: [], mutKey: '', mutT: 0,
  prefs: { palette: 'puddle', master: 8, seenWelcome: false, lessons: {} },
  tut: null, pianoOct: null,
};

// ---------------------------------------------------------------- audio

const WORKLET_SRC = `
class PuddleProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.e = new PuddleEngine(sampleRate); this.n = 0;
    this.port.onmessage = ev => {
      const m = ev.data, e = this.e;
      if (m.t === 'song') e.setSong(m.song);
      else if (m.t === 'play') e.play(m.o);
      else if (m.t === 'stop') e.stop();
      else if (m.t === 'preview') e.preview(m.ch, m.note, m.instr);
      else if (m.t === 'mute') e.setMute(m.m);
      else if (m.t === 'master') e.master = m.v;
    };
  }
  process(inputs, outputs) {
    const o = outputs[0];
    this.e.render(o[0], o[1] || o[0], o[0].length);
    if (++this.n >= 4) { this.n = 0; this.port.postMessage(this.e.getState()); }
    return true;
  }
}
registerProcessor('puddle', PuddleProcessor);`;

const Sound = {
  ctx: null, ready: false, starting: false, queue: [], send: null, mode: '',
  async start() {
    if (this.ctx || this.starting) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    this.starting = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { toast('This computer has no audio output Puddle can use.'); return; }
    const ctx = new AC({ latencyHint: 'interactive' });
    try {
      // A page opened straight from disk cannot load a worklet from a blob: URL, so fall through to a data: URL.
      const src = 'const PuddleEngine = ' + PuddleEngine.toString() + ';\n' + WORKLET_SRC;
      try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' }))); }
      catch (e1) { await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(src)); }
      const node = new AudioWorkletNode(ctx, 'puddle', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      node.port.onmessage = e => onEngineState(e.data);
      node.connect(ctx.destination);
      this.send = m => node.port.postMessage(m);
      this.mode = 'worklet';
    } catch (err) {
      // Older or locked-down browsers: run the same engine on the main thread.
      const eng = new PuddleEngine(ctx.sampleRate);
      const node = ctx.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = ev => {
        const b = ev.outputBuffer;
        eng.render(b.getChannelData(0), b.getChannelData(1), b.length);
        onEngineState(eng.getState());
      };
      node.connect(ctx.destination);
      this.send = m => {
        if (m.t === 'song') eng.setSong(m.song); else if (m.t === 'play') eng.play(m.o); else if (m.t === 'stop') eng.stop();
        else if (m.t === 'preview') eng.preview(m.ch, m.note, m.instr); else if (m.t === 'mute') eng.setMute(m.m); else if (m.t === 'master') eng.master = m.v;
      };
      this.mode = 'fallback';
    }
    this.ctx = ctx;
    this.ready = true;
    this.send({ t: 'song', song: S.song });
    this.send({ t: 'mute', m: S.mute });
    this.send({ t: 'master', v: masterGain() });
    for (const m of this.queue) this.send(m);
    this.queue = [];
    if (ctx.state === 'suspended') ctx.resume();
  },
  post(m) {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); this.send(m); }
    else if (m.t !== 'song') { this.queue = this.queue.filter(q => q.t !== m.t).concat([m]); this.start(); }
  },
};

function masterGain() { const v = S.prefs.master / 10; return v * v * 1.25; }
function syncSong() { if (Sound.ready) Sound.send({ t: 'song', song: S.song }); }

function onEngineState(st) {
  S.pos = st;
  const bars = document.querySelectorAll('#meters .bar i');
  for (let i = 0; i < 4; i++) if (bars[i]) bars[i].style.width = (st.ch[i].vol / 15 * 100) + '%';
  let key = st.playing ? st.mode + st.tempo : '-';
  if (st.playing) for (const c of st.ch) key += c.on ? '|' + c.songRow + ',' + c.chain + ',' + c.chainStep + ',' + c.phrase + ',' + c.row : '|x';
  if (key !== S.posKey) { S.posKey = key; requestRender(); }
}

function audition(ch, note, instr) { Sound.post({ t: 'preview', ch, note: note - 1, instr }); emit('audition'); }

// ---------------------------------------------------------------- editing core

function mutate(key, fn) {
  const before = S.json;
  fn();
  const after = JSON.stringify(S.song);
  if (after === before) return false;
  const now = performance.now();
  if (!(key && key === S.mutKey && now - S.mutT < 900)) { S.undo.push(before); if (S.undo.length > 300) S.undo.shift(); }
  S.redo.length = 0; S.mutKey = key || ''; S.mutT = now; S.json = after;
  syncSong(); scheduleSave(); requestRender();
  return true;
}

function restore(json) {
  S.json = json; S.song = JSON.parse(json); S.mutKey = '';
  S.sel = null;
  syncSong(); scheduleSave(); requestRender();
}
function undo() { if (!S.undo.length) return toast('Nothing to undo.'); S.redo.push(S.json); restore(S.undo.pop()); toast('Undone.'); emit('undo'); }
function redo() { if (!S.redo.length) return toast('Nothing to redo.'); S.undo.push(S.json); restore(S.redo.pop()); toast('Redone.'); }

let saveTimer = 0;
function scheduleSave() {
  if (S.tut) return;                    // tutorial songs are throwaway; the user's own song stays in storage
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(LS_SONG, S.json); } catch (e) { /* storage unavailable */ } }, 400);
}
function savePrefs() { try { localStorage.setItem(LS_PREFS, JSON.stringify(S.prefs)); } catch (e) { /* ignore */ } }

function adoptSong(song, keepHistory) {
  if (keepHistory) mutate('', () => { S.song = song; });
  else { S.song = song; S.json = JSON.stringify(song); S.undo = []; S.redo = []; syncSong(); scheduleSave(); }
  resetContext();
}
function resetContext() {
  S.screen = 'song'; S.ch = 0; S.sel = null; S.songTop = 0;
  S.cur.song = { r: 0, c: 0 }; S.cur.chain = { r: 0, c: 0 }; S.cur.phrase = { r: 0, c: 0 };
  S.chainIdx = 0; S.phraseIdx = 0; S.instrIdx = 0; S.hasChain = false; S.hasPhrase = false;
  S.last.chain = 0; S.last.phrase = 0;
  requestRender();
}

function getCell(scr, r, c) {
  if (scr === 'song') return S.song.song[r][c];
  if (scr === 'chain') return c === 0 ? S.song.chains[S.chainIdx].p[r] : S.song.chains[S.chainIdx].t[r];
  return S.song.phrases[S.phraseIdx][r][c];
}
function setCell(scr, r, c, v) {
  if (scr === 'song') S.song.song[r][c] = v;
  else if (scr === 'chain') { if (c === 0) S.song.chains[S.chainIdx].p[r] = v; else S.song.chains[S.chainIdx].t[r] = v; }
  else S.song.phrases[S.phraseIdx][r][c] = v;
}
function emptyVal(scr, c) { return scr === 'song' ? -1 : scr === 'chain' ? (c === 0 ? -1 : 0) : [0, -1, 0, 0][c]; }
function gridSize(scr) { return scr === 'song' ? [N_ROWS, 4] : scr === 'chain' ? [16, 2] : [16, 4]; }
function isGrid() { return S.screen === 'song' || S.screen === 'chain' || S.screen === 'phrase'; }

function nextUnusedChain() {
  const used = new Set(); S.song.song.forEach(r => r.forEach(v => { if (v >= 0) used.add(v); }));
  for (let i = 0; i < N_CHAINS; i++) if (!used.has(i) && S.song.chains[i].p.every(p => p < 0)) return i;
  return -1;
}
function nextUnusedPhrase() {
  const used = new Set(); S.song.chains.forEach(c => c.p.forEach(v => { if (v >= 0) used.add(v); }));
  for (let i = 0; i < N_PHRASES; i++) if (!used.has(i) && S.song.phrases[i].every(r => !r[0] && r[1] < 0 && !r[2])) return i;
  return -1;
}

function cmdDefault(cmd) { const l = CMDS[cmd]; return S.last.val[l] !== undefined ? S.last.val[l] : CMD_INFO[l].def; }

/* What pressing X (the "A button") does with no arrow: insert on empty cells, audition or pick up on full ones. */
function tapA() {
  const scr = S.screen, now = performance.now();
  if (scr === 'instr') { auditionInstrument(); return; }
  if (scr === 'project') { projectAction(PROJECT_ROWS[S.cur.project.r]); return; }
  const { r, c } = S.cur[scr];
  const id = scr + ':' + (scr === 'chain' ? S.chainIdx : scr === 'phrase' ? S.phraseIdx : '') + ':' + r + ':' + c;
  const dbl = S.tap.id === id && S.tap.fresh && now - S.tap.t < 420;
  S.tap = { id, t: now, fresh: false };
  const v = getCell(scr, r, c);

  if (scr === 'song' || (scr === 'chain' && c === 0)) {
    const isSong = scr === 'song', key = isSong ? 'chain' : 'phrase';
    if (v < 0) { mutate('', () => setCell(scr, r, c, S.last[key])); S.tap.fresh = true; emit('insert'); }
    else if (dbl) {
      const n = isSong ? nextUnusedChain() : nextUnusedPhrase();
      if (n < 0) return toast('Every ' + key + ' is already in use.');
      mutate('', () => setCell(scr, r, c, n)); S.last[key] = n;
      toast('New ' + key + ' ' + hex2(n) + '.'); emit('insertNew');
    } else S.last[key] = v;
    return;
  }
  if (scr === 'chain') return;                                   // transpose column: nothing to insert
  const row = S.song.phrases[S.phraseIdx][r];
  if (c === 0) {
    if (!row[0]) {
      mutate('', () => { row[0] = S.last.note[S.ch]; if (row[1] < 0) row[1] = S.last.instr[S.ch]; });
      emit('insert');
    } else { S.last.note[S.ch] = row[0]; if (row[1] >= 0) S.last.instr[S.ch] = row[1]; }
    audition(S.ch, row[0], row[1] >= 0 ? row[1] : S.last.instr[S.ch]);
  } else if (c === 1) {
    if (row[1] < 0) mutate('', () => { row[1] = S.last.instr[S.ch]; });
    else S.last.instr[S.ch] = row[1];
    if (row[0]) audition(S.ch, row[0], row[1]);
  } else {
    if (!row[2]) { mutate('', () => { row[2] = S.last.cmd; row[3] = cmdDefault(S.last.cmd); }); emit('insert'); }
    else { S.last.cmd = row[2]; S.last.val[CMDS[row[2]]] = row[3]; }
  }
}

function stepCmdValue(cmd, v, d, big) {
  const l = CMDS[cmd];
  if (l === 'O') { const o = [0x11, 0x10, 0x01]; return o[(o.indexOf(v) + (d > 0 ? 1 : 2) + 3) % 3]; }
  if (l === 'W') { const max = S.ch < 2 ? 3 : S.ch === 2 ? 15 : 1; return clamp((v > max ? max : v) + d, 0, max); }
  const n = v + d * (big ? 16 : 1);
  if (l === 'T') return clamp(n, 0x28, 0xff);
  return clamp(n, 0, 255);
}

/* Change the value under the cursor. d is +1 / -1, big means the coarse step (octave, first hex digit). */
function changeValue(d, big) {
  const scr = S.screen;
  if (scr === 'instr') return changeInstrField(d, big);
  if (scr === 'project') return changeProjectField(d, big);
  const { r, c } = S.cur[scr], v = getCell(scr, r, c);
  const key = 'v:' + scr + r + ':' + c;
  if (scr === 'song') {
    if (v < 0) return tapA();
    mutate(key, () => setCell(scr, r, c, clamp(v + d * (big ? 16 : 1), 0, N_CHAINS - 1))); S.last.chain = getCell(scr, r, c);
  } else if (scr === 'chain') {
    if (c === 0) {
      if (v < 0) return tapA();
      mutate(key, () => setCell(scr, r, c, clamp(v + d * (big ? 16 : 1), 0, N_PHRASES - 1))); S.last.phrase = getCell(scr, r, c);
    } else mutate(key, () => setCell(scr, r, c, clamp(v + d * (big ? 12 : 1), -48, 48)));
  } else {
    const row = S.song.phrases[S.phraseIdx][r];
    if (c === 0) {
      if (!row[0]) return tapA();
      mutate(key, () => { row[0] = clamp(row[0] + d * (big ? 12 : 1), 1, MAX_NOTE); });
      S.last.note[S.ch] = row[0];
      audition(S.ch, row[0], row[1] >= 0 ? row[1] : S.last.instr[S.ch]);
      emit('noteChange');
    } else if (c === 1) {
      if (row[1] < 0) return tapA();
      mutate(key, () => { row[1] = clamp(row[1] + d * (big ? 16 : 1), 0, N_INSTR - 1); });
      S.last.instr[S.ch] = row[1];
      if (row[0]) audition(S.ch, row[0], row[1]);
    } else {
      if (!row[2]) return tapA();
      if (c === 2) mutate(key, () => { row[2] = ((row[2] - 1 + d + 12) % 12) + 1; row[3] = cmdDefault(row[2]); });
      else mutate(key, () => { row[3] = stepCmdValue(row[2], row[3], d, big); });
      S.last.cmd = row[2]; S.last.val[CMDS[row[2]]] = row[3];
    }
  }
}

function changeInstrField(d, big) {
  const ins = S.song.instruments[S.instrIdx], f = instrFields(ins)[S.cur.instr.r];
  if (f === 'name') return focusName();
  const step = d * (big ? 16 : 1);
  mutate('i:' + S.instrIdx + f, () => {
    if (f === 'type') ins.type = (ins.type + d + 3) % 3;
    else if (f === 'vol') ins.vol = clamp(ins.vol + d * (big ? 4 : 1), 0, 15);
    else if (f === 'fade') ins.fade = clamp(ins.fade + d, -7, 7);
    else if (f === 'len') ins.len = clamp(ins.len + step, 0, 63);
    else if (f === 'duty') ins.duty = clamp(ins.duty + d, 0, 3);
    else if (f === 'wave') ins.wave = clamp(ins.wave + d, 0, N_WAVES - 1);
    else if (f === 'shape') ins.shape = ins.shape ? 0 : 1;
    else if (f === 'sweep') ins.sweep = clamp(ins.sweep + step, -127, 127);
    else if (f === 'pan') ins.pan = (ins.pan + d + 3) % 3;
  });
  emit('instr:' + f);
  auditionInstrument();
}

function changeProjectField(d, big) {
  const f = PROJECT_ROWS[S.cur.project.r];
  if (f === 'tempo') mutate('p:tempo', () => { S.song.tempo = clamp(S.song.tempo + d * (big ? 10 : 1), 40, 255); });
  else if (f === 'master') { S.prefs.master = clamp(S.prefs.master + d, 0, 10); Sound.post({ t: 'master', v: masterGain() }); savePrefs(); requestRender(); }
  else if (f === 'palette') { const k = Object.keys(PALETTES); S.prefs.palette = k[(k.indexOf(S.prefs.palette) + d + k.length) % k.length]; applyPalette(); savePrefs(); requestRender(); }
  else if (f === 'name') focusName();
}

function projectAction(f) {
  if (f === 'save') saveFile();
  else if (f === 'open') $('#fileOpen').click();
  else if (f === 'export') exportWav();
  else if (f === 'new') { if (S.tut) return toast('Leave the tutorial first.'); stopPlay(); adoptSong(blankSong(), true); toast('New song. Ctrl+Z brings the old one back.'); }
  else if (f === 'demo') { if (S.tut) return toast('Leave the tutorial first.'); stopPlay(); adoptSong(demoSong(), true); toast('Demo song loaded. Press Space to play.'); }
  else if (f === 'name') focusName();
}

function focusName() { const el = $('#helper input[type="text"]'); if (el) { el.focus(); el.select(); } }

function instrChannel(ins) { return ins.type === 0 ? (S.ch < 2 ? S.ch : 0) : ins.type === 1 ? 2 : 3; }
function auditionInstrument() {
  const ins = S.song.instruments[S.instrIdx], ch = instrChannel(ins);
  audition(ch, S.last.note[ch], S.instrIdx);
}

function deleteCell() {
  if (S.sel) return copySel(true);
  const scr = S.screen;
  if (!isGrid()) return;
  const { r, c } = S.cur[scr];
  mutate('', () => {
    if (scr === 'phrase') {
      const row = S.song.phrases[S.phraseIdx][r];
      if (c === 0) { row[0] = 0; row[1] = -1; } else if (c === 1) row[1] = -1; else { row[2] = 0; row[3] = 0; }
    } else setCell(scr, r, c, emptyVal(scr, c));
  });
}

// ---------------------------------------------------------------- selection, copy, paste

function selRect() {
  const cur = S.cur[S.screen], a = S.sel || cur;
  return { r0: Math.min(a.r, cur.r), r1: Math.max(a.r, cur.r), c0: Math.min(a.c, cur.c), c1: Math.max(a.c, cur.c) };
}
function startSel() { if (!isGrid()) return; const cur = S.cur[S.screen]; S.sel = { r: cur.r, c: cur.c }; requestRender(); }
function copySel(cut) {
  const scr = S.screen;
  if (!isGrid()) return toast('Nothing to copy on this screen.');
  const R = selRect();
  if (!S.sel && scr !== 'song') { R.c0 = 0; R.c1 = gridSize(scr)[1] - 1; }       // no selection: the whole step
  if (scr === 'phrase' && R.c1 >= 2) R.c1 = 3;                                  // a command and its value travel together
  if (scr === 'phrase' && R.c0 === 3) R.c0 = 2;
  const rows = [];
  for (let r = R.r0; r <= R.r1; r++) { const row = []; for (let c = R.c0; c <= R.c1; c++) row.push(getCell(scr, r, c)); rows.push(row); }
  S.clip = { scr, c0: R.c0, rows };
  if (cut) mutate('', () => { for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) setCell(scr, r, c, emptyVal(scr, c)); });
  S.sel = null;
  toast((cut ? 'Cut ' : 'Copied ') + plural(rows.length, 'step') + '. Paste with Shift+X or Ctrl+V.');
  emit(cut ? 'cut' : 'copy');
  requestRender();
}
function paste() {
  const scr = S.screen, clip = S.clip;
  if (!clip) return toast('Nothing copied yet. Select with Shift+Z, then press Z to copy.');
  if (clip.scr !== scr) return toast('That was copied from the ' + clip.scr + ' screen, so it can only be pasted there.');
  const [nr, nc] = gridSize(scr), cur = S.cur[scr];
  const c0 = scr === 'song' ? cur.c : clip.c0;
  mutate('', () => {
    clip.rows.forEach((row, i) => { const r = cur.r + i; if (r >= nr) return; row.forEach((v, k) => { if (c0 + k < nc) setCell(scr, r, c0 + k, v); }); });
  });
  cur.r = Math.min(nr - 1, cur.r + clip.rows.length);
  emit('paste'); requestRender();
}

// ---------------------------------------------------------------- navigation

function moveCursor(dx, dy) {
  const scr = S.screen, cur = S.cur[scr];
  if (scr === 'instr') { cur.r = clamp(cur.r + dy, 0, 7); if (dx) changeValue(dx, false); }
  else if (scr === 'project') { cur.r = clamp(cur.r + dy, 0, PROJECT_ROWS.length - 1); if (dx) changeValue(dx, false); }
  else {
    const [nr, nc] = gridSize(scr);
    cur.r = clamp(cur.r + dy, 0, nr - 1); cur.c = clamp(cur.c + dx, 0, nc - 1);
    if (scr === 'song') S.ch = cur.c;
  }
  requestRender();
}

function fail(msg) { toast(msg); return false; }
function resolveChain() {
  const { r, c } = S.cur.song, v = S.song.song[r][c];
  if (v < 0) return fail('No chain on this song step yet. Press X to add one, then step inside.');
  if (v !== S.chainIdx || !S.hasChain) S.cur.chain = { r: 0, c: 0 };
  S.chainIdx = v; S.ch = c; S.hasChain = true; S.last.chain = v;
  return true;
}
function resolvePhrase() {
  const p = S.song.chains[S.chainIdx].p[S.cur.chain.r];
  if (p < 0) return fail('No phrase on this chain step yet. Press X to add one, then step inside.');
  S.phraseIdx = p; S.hasPhrase = true; S.last.phrase = p;
  return true;
}

function gotoScreen(name) {
  const from = S.screen;
  if (name === from) return true;
  S.sel = null;
  if (name === 'chain') {
    if ((from === 'song' || !S.hasChain) && !resolveChain()) return false;
  } else if (name === 'phrase') {
    if ((from === 'song' || !S.hasChain) && !resolveChain()) return false;
    if ((from === 'song' || from === 'chain' || !S.hasPhrase) && !resolvePhrase()) { if (from === 'song') { S.screen = 'chain'; requestRender(); } return false; }
  } else if (name === 'instr') {
    if (from === 'phrase') { const i = S.song.phrases[S.phraseIdx][S.cur.phrase.r][1]; S.instrIdx = i >= 0 ? i : S.last.instr[S.ch]; }
  }
  if (name === 'project') S.prevScreen = from;
  S.screen = name;
  emit('screen');
  requestRender();
  return true;
}

function screenNav(dx, dy) {
  if (dy < 0) return gotoScreen('project');
  if (dy > 0) { if (S.screen === 'project') gotoScreen(S.prevScreen === 'project' ? 'song' : S.prevScreen); return; }
  if (S.screen === 'project') return gotoScreen('song');
  const i = SCREEN_ORDER.indexOf(S.screen) + dx;
  if (i >= 0 && i < SCREEN_ORDER.length) gotoScreen(SCREEN_ORDER[i]);
}

/* Z + arrows: hop sideways through the song without leaving the screen you are on. */
function bNav(dx, dy) {
  const scr = S.screen;
  if (scr === 'instr') { S.instrIdx = clamp(S.instrIdx + (dx || -dy), 0, N_INSTR - 1); requestRender(); return; }
  if (scr === 'song') { S.cur.song.r = clamp(S.cur.song.r + dy * 16, 0, N_ROWS - 1); requestRender(); return; }
  if (scr !== 'chain' && scr !== 'phrase') return;
  if (dx) {
    const c = S.cur.song.c + dx;
    if (c < 0 || c > 3) return;
    const v = S.song.song[S.cur.song.r][c];
    if (v < 0) return toast(CH_NAMES[c] + ' has no chain on this song row.');
    S.cur.song.c = c; S.ch = c; S.chainIdx = v;
    if (scr === 'phrase') {
      let p = S.song.chains[v].p[S.cur.chain.r];
      if (p < 0) { S.cur.chain.r = 0; p = S.song.chains[v].p[0]; }
      if (p < 0) { S.screen = 'chain'; toast('That chain has no phrases yet.'); } else S.phraseIdx = p;
    }
  } else if (scr === 'phrase') {
    const r = S.cur.chain.r + dy;
    if (r < 0 || r > 15 || S.song.chains[S.chainIdx].p[r] < 0) return toast(dy > 0 ? 'This is the last phrase in the chain.' : 'This is the first phrase in the chain.');
    S.cur.chain.r = r; S.phraseIdx = S.song.chains[S.chainIdx].p[r];
  } else {
    const r = S.cur.song.r + dy;
    if (r < 0 || r >= N_ROWS || S.song.song[r][S.cur.song.c] < 0) return toast(dy > 0 ? 'No chain below this one in the song.' : 'No chain above this one in the song.');
    S.cur.song.r = r; S.chainIdx = S.song.song[r][S.cur.song.c]; S.cur.chain.r = 0;
  }
  requestRender();
}

// ---------------------------------------------------------------- transport

function songStartRow() {
  let r = S.cur.song.r;
  const has = row => S.song.song[row].some(v => v >= 0);
  while (r > 0 && !has(r)) r--;
  return has(r) ? r : -1;
}
function playSong() {
  const row = songStartRow();
  if (row < 0) return toast('Nothing to play yet. On the Song screen, press X to add a chain.');
  Sound.post({ t: 'play', o: { mode: 'song', row } });
  S.playing = true; S.playMode = 'song'; S.playRow = row; emit('play:song'); requestRender();
}
function playHere() {
  if (S.screen === 'chain' && S.hasChain) { Sound.post({ t: 'play', o: { mode: 'chain', ch: S.ch, chain: S.chainIdx } }); S.playMode = 'chain'; }
  else if (S.screen === 'phrase' && S.hasPhrase) { Sound.post({ t: 'play', o: { mode: 'phrase', ch: S.ch, phrase: S.phraseIdx } }); S.playMode = 'phrase'; }
  else return playSong();
  S.playing = true; emit('play:' + S.playMode); requestRender();
}
function stopPlay() {
  if (!S.playing) return;
  Sound.post({ t: 'stop' });
  S.playing = false; S.playMode = ''; emit('stop'); requestRender();
}
function toggleMute(ch) {
  S.mute[ch] = !S.mute[ch];
  Sound.post({ t: 'mute', m: S.mute });
  requestRender();
}

// ---------------------------------------------------------------- files

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function fileBase() { return (S.song.name || 'song').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song'; }
function saveFile() { download(fileBase() + '.puddle', new Blob([JSON.stringify(S.song)], { type: 'application/json' })); toast('Saving ' + fileBase() + '.puddle'); emit('save'); }

function openFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const song = sanitizeSong(JSON.parse(rd.result));
      if (S.tut) Tutorial.leave(false);
      stopPlay(); adoptSong(song, true);
      toast('Opened "' + song.name + '". Ctrl+Z brings the previous song back.');
    } catch (e) { toast('Could not open that file. It does not look like a Puddle song.'); }
  };
  rd.readAsText(file);
}

function renderWav() {
  const sr = 44100, eng = new PuddleEngine(sr);
  eng.setSong(JSON.parse(S.json));
  eng.stopAtEnd = true;
  eng.play({ mode: 'song', row: 0 });
  if (!eng.playing) return null;
  const chunks = []; let total = 0; const N = 4096, max = sr * 600;
  while (eng.playing && total < max) { const L = new Float32Array(N), R = new Float32Array(N); eng.render(L, R, N); chunks.push([L, R]); total += N; }
  const tail = new Float32Array(2048), tailR = new Float32Array(2048); eng.render(tail, tailR, 2048); chunks.push([tail, tailR]); total += 2048;
  const buf = new ArrayBuffer(44 + total * 4), dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + total * 4, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, total * 4, true);
  let o = 44;
  for (const [L, R] of chunks) for (let i = 0; i < L.length; i++) { dv.setInt16(o, Math.round(L[i] * 32767), true); dv.setInt16(o + 2, Math.round(R[i] * 32767), true); o += 4; }
  return { blob: new Blob([buf], { type: 'audio/wav' }), seconds: total / sr };
}
function exportWav() {
  if (!S.song.song[0].some(v => v >= 0)) return toast('Nothing to export yet. The song needs a chain on row 00.');
  toast('Rendering audio…');
  setTimeout(() => {
    const out = renderWav();
    if (!out) return toast('Nothing to export yet.');
    download(fileBase() + '.wav', out.blob);
    toast('Exported ' + Math.round(out.seconds) + ' seconds of audio as ' + fileBase() + '.wav');
    emit('export');
  }, 40);
}

// ---------------------------------------------------------------- rendering

let renderQueued = false;
function requestRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), Math.max(2200, msg.length * 55));
}

function cellHtml(scr, r, c, txt, empty, extra) {
  const cur = S.cur[scr];
  let cls = 'c' + (empty ? ' empty' : '') + (extra ? ' ' + extra : '');
  if (S.sel) { const R = selRect(); if (r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1) cls += ' sel'; }
  if (cur.r === r && cur.c === c) cls += ' cur';
  return '<span class="' + cls + '" data-r="' + r + '" data-c="' + c + '">' + txt + '</span>';
}
function titleLine(left, right) { return '<div class="title"><span>' + left + '</span><span class="hd">' + right + '</span></div>'; }
function line(html) { return '<span class="ln">' + html + '</span>'; }
function renderSong() {
  const cur = S.cur.song;
  if (cur.r < S.songTop) S.songTop = cur.r; else if (cur.r > S.songTop + 15) S.songTop = cur.r - 15;
  const pos = S.playing && S.pos && S.pos.playing && S.pos.mode === 'song' ? S.pos : null;
  let h = titleLine('SONG', esc(S.song.name.slice(0, 14)));
  let hd = '      ';
  for (let c = 0; c < 4; c++) hd += '<span class="c chhead' + (S.mute[c] ? ' muted' : '') + '" data-mute="' + c + '">' + CH_NAMES[c] + '</span> ';
  h += line('<span class="hd">' + hd + '</span>');
  for (let i = 0; i < 16; i++) {
    const r = S.songTop + i;
    let l = '  <span class="' + (r % 4 === 0 ? 'beat' : 'lab') + '">' + hex2(r) + '</span>  ';
    for (let c = 0; c < 4; c++) {
      const v = S.song.song[r][c];
      const ph = pos && pos.ch[c].on && pos.ch[c].songRow === r;
      l += cellHtml('song', r, c, v < 0 ? '--' : hex2(v), v < 0, ph ? 'play' : '') + '  ';
    }
    h += line(l);
  }
  return h;
}

function renderChain() {
  const chn = S.song.chains[S.chainIdx];
  const p = S.playing && S.pos && S.pos.playing ? S.pos.ch[S.ch] : null;
  const at = p && p.on && p.chain === S.chainIdx && S.pos.mode !== 'phrase' ? p.chainStep : -1;
  let h = titleLine('CHAIN ' + hex2(S.chainIdx), CH_NAMES[S.ch]);
  h += line('<span class="hd">     PHR  TSP</span>');
  for (let r = 0; r < 16; r++) {
    const v = chn.p[r], t = chn.t[r];
    h += line((at === r ? '&gt; ' : '  ') + '<span class="' + (at === r ? 'play' : 'lab') + '">' + hex1(r) + '</span>  ' +
      cellHtml('chain', r, 0, v < 0 ? '--' : hex2(v), v < 0) + '   ' + cellHtml('chain', r, 1, hex2(t & 255), t === 0));
  }
  return h;
}

function renderPhrase() {
  const ph = S.song.phrases[S.phraseIdx];
  const p = S.playing && S.pos && S.pos.playing ? S.pos.ch[S.ch] : null;
  const at = p && p.on && p.phrase === S.phraseIdx ? p.row : -1;
  let h = titleLine('PHRASE ' + hex2(S.phraseIdx), CH_NAMES[S.ch]);
  h += line('<span class="hd">     NOTE IN CMD</span>');
  for (let r = 0; r < 16; r++) {
    const [n, i, c, v] = ph[r];
    h += line((at === r ? '&gt; ' : '  ') + '<span class="' + (at === r ? 'play' : r % 4 === 0 ? 'beat' : 'lab') + '">' + hex1(r) + '</span>  ' +
      cellHtml('phrase', r, 0, noteName(n), !n) + '  ' + cellHtml('phrase', r, 1, i < 0 ? '--' : hex2(i), i < 0) + ' ' +
      cellHtml('phrase', r, 2, c ? CMDS[c] : '-', !c) + cellHtml('phrase', r, 3, c ? hex2(v) : '--', !c));
  }
  return h;
}

function renderInstr() {
  const ins = S.song.instruments[S.instrIdx], fields = instrFields(ins);
  let h = titleLine('INSTR ' + hex2(S.instrIdx), TYPE_NAMES[ins.type]) + line('');
  fields.forEach((f, r) => {
    const cur = S.cur.instr.r === r;
    h += line('  <span class="lab">' + INSTR_LABELS[f].padEnd(8) + '</span>' + '<span class="c' + (cur ? ' cur' : '') + '" data-r="' + r + '" data-c="0">' + esc(instrFieldText(ins, f)) + '</span>');
  });
  return h;
}

function renderProject() {
  let h = titleLine('PROJECT', '') + line('');
  PROJECT_ROWS.forEach((f, r) => {
    const cur = S.cur.project.r === r, lab = PROJECT_LABELS[f];
    const val = f === 'name' ? esc(S.song.name) : f === 'tempo' ? String(S.song.tempo) : f === 'master' ? String(S.prefs.master) : f === 'palette' ? PALETTES[S.prefs.palette] : null;
    if (r === 4) h += line('');
    if (val !== null) h += line('  <span class="lab">' + lab.padEnd(8) + '</span><span class="c' + (cur ? ' cur' : '') + '" data-r="' + r + '" data-c="0">' + val + '</span>');
    else h += line('  <span class="c' + (cur ? ' cur' : '') + '" data-r="' + r + '" data-c="0">' + lab + '</span>');
  });
  return h;
}

function lcdColors() { const cs = getComputedStyle(document.body); return [0, 1, 2, 3].map(i => cs.getPropertyValue('--l' + i).trim()); }

/* Picture of the current instrument: wave shape on the left, loudness over the first second on the right. */
function drawInstrCanvas() {
  const cv = $('#lcdCanvas'), g = cv.getContext('2d'), col = lcdColors();
  const ins = S.song.instruments[S.instrIdx];
  g.fillStyle = col[0]; g.fillRect(0, 0, 192, 56);
  g.fillStyle = col[1]; g.fillRect(0, 54, 128, 1); g.fillRect(136, 54, 56, 1);
  if (ins.type === 1) {
    const w = S.song.waves[ins.wave];
    for (let i = 0; i < 32; i++) {
      g.fillStyle = col[1]; g.fillRect(i * 4, 51 - w[i] * 3, 4, w[i] * 3 + 3);
      g.fillStyle = col[3]; g.fillRect(i * 4, 48 - w[i] * 3, 4, 3);
    }
  } else if (ins.type === 0) {
    const d = [0.125, 0.25, 0.5, 0.75][ins.duty];
    g.fillStyle = col[3];
    for (let cyc = 0; cyc < 2; cyc++) {
      const x0 = cyc * 64, hi = Math.round(64 * d);
      g.fillRect(x0, 8, 2, 40); g.fillRect(x0, 8, hi, 2); g.fillRect(x0 + hi - 2, 8, 2, 40); g.fillRect(x0 + hi - 2, 46, 64 - hi + 2, 2);
    }
  } else {
    let l = 0x7fff; g.fillStyle = col[3];
    for (let i = 0; i < 64; i++) {
      const bit = (l ^ (l >> 1)) & 1; l = (l >> 1) | (bit << 14); if (ins.shape) l = (l & ~0x40) | (bit << 6);
      g.fillRect(i * 2, (l & 1) ? 12 : 40, 2, 4);
      if (i && ((l & 1) !== (l >> 1 & 1))) g.fillRect(i * 2, 12, 1, 32);
    }
  }
  // loudness: 56 columns = 56 frames of the 64 Hz envelope clock
  let vol = ins.vol, cnt = Math.abs(ins.fade), len = ins.len > 0 ? ins.len : -1;
  for (let x = 0; x < 56; x++) {
    if (len === 0) break;
    g.fillStyle = col[2]; g.fillRect(136 + x, 54 - vol * 3, 1, vol * 3);
    if (len > 0) len--;
    if (ins.fade !== 0 && --cnt <= 0) { cnt = Math.abs(ins.fade); if (ins.fade > 0 && vol > 0) vol--; else if (ins.fade < 0 && vol < 15) vol++; }
  }
}

function pianoHtml(current) {
  if (S.pianoOct === null) S.pianoOct = 2;
  const base = S.pianoOct * 12;                      // 0-based note index of the left-most C
  const whites = [0, 2, 4, 5, 7, 9, 11], blacks = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
  let h = '<div class="piano-nav"><button data-oct="-1" aria-label="Lower octaves">◂</button><span>Click a key to place it on this step</span><button data-oct="1" aria-label="Higher octaves">▸</button></div><div class="piano">';
  for (let o = 0; o < 2; o++) for (const w of whites) {
    const n = base + o * 12 + w + 1;
    h += '<button class="w' + (n === current ? ' on' : '') + '" data-note="' + n + '">' + (w === 0 ? 'C' + (S.pianoOct + o + 2) : '') + '</button>';
  }
  for (let o = 0; o < 2; o++) for (const [semi, wi] of blacks) {
    const n = base + o * 12 + semi + 1;
    h += '<button class="b' + (n === current ? ' on' : '') + '" data-note="' + n + '" style="left:' + ((o * 7 + wi) / 14 * 100 - 2.3) + '%"></button>';
  }
  return h + '</div>';
}

let lastHelper = '';
function renderHelper() {
  const el = $('#helper');
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const d = describe(S);
  let h = '<h2>' + d.title + '</h2><p class="where">' + d.where + '</p>';
  if (d.big || d.say) h += '<div class="readout">' + (d.big ? '<b>' + d.big + '</b>' : '') + '<span>' + d.say + '</span></div>';
  h += d.html;
  if (d.extra === 'piano') {
    const n = S.song.phrases[S.phraseIdx][S.cur.phrase.r][0];
    if (n && S.pianoFor !== S.phraseIdx + ':' + S.cur.phrase.r) { S.pianoOct = clamp(Math.floor((n - 1) / 12), 0, 4); S.pianoFor = S.phraseIdx + ':' + S.cur.phrase.r; }
    h += pianoHtml(n);
  } else if (d.extra === 'instruments') {
    const curI = S.song.phrases[S.phraseIdx][S.cur.phrase.r][1];
    h += '<h3>Instruments in this song</h3><ul class="picklist">';
    S.song.instruments.forEach((ins, i) => { if (ins.name || i === curI) h += '<li><button data-pick-instr="' + i + '" aria-pressed="' + (i === curI) + '"><b>' + hex2(i) + '</b><span>' + esc(ins.name || 'unnamed') + ' <small>' + TYPE_NAMES[ins.type].toLowerCase() + '</small></span></button></li>'; });
    h += '</ul>';
  } else if (d.extra === 'commands') {
    const curC = S.song.phrases[S.phraseIdx][S.cur.phrase.r][2];
    h += '<h3>All commands</h3><ul class="picklist">';
    for (let i = 1; i < CMDS.length; i++) { const info = CMD_INFO[CMDS[i]]; h += '<li><button data-pick-cmd="' + i + '" aria-pressed="' + (i === curC) + '"><b>' + CMDS[i] + '</b><span>' + info.name + ' <small>' + info.one + '</small></span></button></li>'; }
    h += '</ul>';
  } else if (d.extra === 'instrname') {
    h += '<p>On the screen: the wave shape on the left, loudness over the first second on the right.</p>';
    h += '<label class="field">Instrument name<input type="text" id="instrName" maxlength="8" value="' + esc(S.song.instruments[S.instrIdx].name) + '" spellcheck="false"></label>';
  } else if (d.extra === 'songname') {
    h += '<label class="field">Song name<input type="text" id="songName" maxlength="24" value="' + esc(S.song.name) + '" spellcheck="false"></label>';
  }
  if (d.keys.length) h += '<h3>Keys that work here</h3><ul class="keylist">' + d.keys.map(k => '<li><span class="k">' + k[0] + '</span><span>' + k[1] + '</span></li>').join('') + '</ul>';
  if (h !== lastHelper) { lastHelper = h; el.innerHTML = h; }
}

function renderChrome() {
  document.querySelectorAll('#map button').forEach(b => {
    const n = b.dataset.screen;
    b.setAttribute('aria-current', n === S.screen ? 'true' : 'false');
  });
  const play = $('#btnPlay');
  play.textContent = S.playing ? 'Stop' : 'Play song';
  const tempo = S.playing && S.pos && S.pos.playing ? S.pos.tempo : S.song.tempo;
  $('#tempoOut').textContent = (S.playing ? (S.playMode === 'song' ? 'Playing song at ' : S.playMode === 'chain' ? 'Looping chain at ' : 'Looping phrase at ') : '') + tempo + ' BPM';
  const m = $('#meters');
  if (!m.children.length) m.innerHTML = CH_NAMES.map((n, i) => '<button data-mute="' + i + '" title="Click to mute or unmute ' + CH_LONG[i] + '"><span class="lbl">' + n + '</span><span class="bar"><i></i></span></button>').join('');
  [...m.children].forEach((b, i) => { b.classList.toggle('mute', S.mute[i]); b.classList.toggle('here', i === S.ch && S.screen !== 'project' && S.screen !== 'instr'); });
  const keys = $('#keys');
  if (!keys.children.length) keys.innerHTML =
    '<span class="chip" data-k="arrows"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> Move</span>' +
    '<span class="chip" data-k="a"><kbd>X</kbd> Place · hold with arrows to change</span>' +
    '<span class="chip" data-k="b"><kbd>Z</kbd>+<kbd>X</kbd> Delete</span>' +
    '<span class="chip" data-k="shift"><kbd>Shift</kbd>+<kbd>←</kbd><kbd>→</kbd> Switch screen</span>' +
    '<span class="chip"><kbd>Enter</kbd> Loop this</span>' +
    '<span class="chip"><kbd>Space</kbd> Play song</span>' +
    '<span class="chip"><kbd>Ctrl</kbd>+<kbd>Z</kbd> Undo</span>';
  keys.querySelector('[data-k="a"]').classList.toggle('on', S.held.a);
  keys.querySelector('[data-k="b"]').classList.toggle('on', S.held.b);
}

function render() {
  const scr = S.screen;
  const html = scr === 'song' ? renderSong() : scr === 'chain' ? renderChain() : scr === 'phrase' ? renderPhrase() : scr === 'instr' ? renderInstr() : renderProject();
  const txt = $('#lcdText');
  if (txt.innerHTML !== html) txt.innerHTML = html;
  const cv = $('#lcdCanvas');
  cv.hidden = scr !== 'instr';
  if (scr === 'instr') drawInstrCanvas();
  $('#lcd').classList.toggle('editing', S.held.a);
  renderChrome();
  renderHelper();
  if (S.tut) Tutorial.check();
}

function applyPalette() { document.body.dataset.palette = S.prefs.palette; }

function fitScreen() {
  const st = $('#stage'), w = st.clientWidth - 32, h = st.clientHeight - 32 - 60;
  let px = 16;
  for (const p of [32, 24]) if (p * 27.7 <= w && p * 26.2 <= h) { px = p; break; }
  document.documentElement.style.setProperty('--px', px + 'px');
}

// ---------------------------------------------------------------- tutorial hooks

function emit(name) { if (S.tut) { S.tut.flags[name] = (S.tut.flags[name] || 0) + 1; Tutorial.check(); } }

// ---------------------------------------------------------------- input

function isTyping(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
function overlayOpen() { return !$('#overlay').hidden; }

function pressA(shift) {
  S.held.a = true;
  if (S.held.b) { S.bUsed = true; deleteCell(); }
  else if (shift) paste();
  else tapA();
  requestRender();
}
function pressB(shift) {
  S.held.b = true; S.bUsed = false;
  if (shift) { startSel(); S.bUsed = true; }
  requestRender();
}

function onKeyDown(e) {
  if (overlayOpen()) { if (e.key === 'Escape') { $('#overlay').onclick = null; closeOverlay(); } return; }
  if (isTyping(e.target)) { if (e.key === 'Escape' || e.key === 'Enter') { e.target.blur(); e.preventDefault(); } return; }
  Sound.start();
  const k = e.key, low = k.length === 1 ? k.toLowerCase() : k;
  const onButton = e.target && e.target.tagName === 'BUTTON';
  if (e.ctrlKey || e.metaKey) {
    const map = { z: () => (e.shiftKey ? redo() : undo()), y: redo, s: saveFile, o: () => $('#fileOpen').click(), e: exportWav, c: () => copySel(false), x: () => copySel(true), v: paste };
    if (map[low]) { e.preventDefault(); map[low](); }
    return;
  }
  if (e.altKey) return;
  if (onButton && (k === 'Enter' || k === ' ')) return;          // let a focused button do its own thing
  let handled = true;
  switch (low) {
    case 'x': if (!e.repeat) pressA(e.shiftKey); break;
    case 'z': if (!e.repeat) pressB(e.shiftKey); break;
    case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
      const dx = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, dy = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      if (S.held.a && !S.held.b) { changeValue(dx || -dy, dy !== 0); }
      else if (S.held.b) { S.bUsed = true; bNav(dx, dy); }
      else if (e.shiftKey) screenNav(dx, dy);
      else moveCursor(dx, dy);
      break;
    }
    case 'Enter': S.playing ? stopPlay() : playHere(); break;
    case ' ': S.playing ? stopPlay() : playSong(); break;
    case 'Delete': case 'Backspace': deleteCell(); break;
    case '+': case '=': changeValue(1, false); break;
    case '-': case '_': changeValue(-1, false); break;
    case 'PageUp': changeValue(1, true); break;
    case 'PageDown': changeValue(-1, true); break;
    case 'Home': if (isGrid()) { S.cur[S.screen].r = 0; requestRender(); } break;
    case 'End': if (isGrid()) { S.cur[S.screen].r = gridSize(S.screen)[0] - 1; requestRender(); } break;
    case '1': case '2': case '3': case '4': case '5': gotoScreen(['song', 'chain', 'phrase', 'instr', 'project'][+k - 1]); break;
    case 'm': toggleMute(S.ch); break;
    case 'n': if (S.tut) Tutorial.next(true); break;
    case 'F1': openGuide(); break;
    case 'F2': Tutorial.menu(); break;
    case 'Escape': if (S.sel) { S.sel = null; requestRender(); } else if (onButton) e.target.blur(); break;
    default: handled = false;
  }
  if (handled) e.preventDefault();
}

function onKeyUp(e) {
  const low = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (low === 'x') { S.held.a = false; requestRender(); }
  else if (low === 'z') {
    const was = S.held.b; S.held.b = false;
    if (was && !S.bUsed && S.sel) copySel(false);
    requestRender();
  }
}

function cellFromEvent(e) {
  const t = e.target.closest('.c[data-r]');
  return t ? { r: +t.dataset.r, c: +t.dataset.c } : null;
}
function setCursor(pos, extend) {
  const cur = S.cur[S.screen];
  if (extend && isGrid() && !S.sel) S.sel = { r: cur.r, c: cur.c };
  else if (!extend) S.sel = null;
  cur.r = pos.r; if ('c' in cur) cur.c = pos.c;
  if (S.screen === 'song') S.ch = cur.c;
  requestRender();
}

function setNoteAtCursor(n) {
  const row = S.song.phrases[S.phraseIdx][S.cur.phrase.r];
  mutate('', () => { row[0] = n; if (row[1] < 0) row[1] = S.last.instr[S.ch]; });
  S.last.note[S.ch] = n;
  audition(S.ch, n, row[1]);
  emit('insert');
}

function drawWave(e) {
  const ins = S.song.instruments[S.instrIdx];
  if (ins.type !== 1) return;
  const cv = $('#lcdCanvas'), b = cv.getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width * 192, y = (e.clientY - b.top) / b.height * 56;
  if (x >= 130) return;
  const i = clamp(Math.floor(x / 4), 0, 31), v = clamp(Math.round((51 - y) / 3), 0, 15);
  mutate('wave' + ins.wave, () => {
    const w = S.song.waves[ins.wave];
    if (drawWave.last !== undefined && Math.abs(drawWave.last - i) > 1) {            // fill gaps on fast drags
      const a = Math.min(drawWave.last, i), z = Math.max(drawWave.last, i), va = w[drawWave.last];
      for (let k = a; k <= z; k++) w[k] = Math.round(va + (v - va) * (drawWave.last < i ? (k - a) / (z - a) : (z - k) / (z - a)));
    }
    w[i] = v;
  });
  drawWave.last = i;
  emit('waveDraw');
}

function bindEvents() {
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { S.held.a = false; S.held.b = false; requestRender(); });
  window.addEventListener('resize', () => { fitScreen(); requestRender(); });
  document.addEventListener('pointerdown', () => Sound.start(), { capture: true });
  // a clicked button should not keep keyboard focus, or Space/Enter would press it again
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !overlayOpen()) b.blur(); });

  const lcd = $('#lcd');
  lcd.addEventListener('mousedown', e => {
    const mute = e.target.closest('[data-mute]');
    if (mute) { toggleMute(+mute.dataset.mute); return; }
    const pos = cellFromEvent(e); if (pos) setCursor(pos, e.shiftKey);
  });
  lcd.addEventListener('dblclick', e => { if (cellFromEvent(e)) { tapA(); requestRender(); } });
  lcd.addEventListener('contextmenu', e => { e.preventDefault(); const pos = cellFromEvent(e); if (pos) { setCursor(pos, false); deleteCell(); } });
  lcd.addEventListener('wheel', e => {
    const pos = cellFromEvent(e); if (!pos) return;
    e.preventDefault();
    const cur = S.cur[S.screen];
    if (cur.r !== pos.r || ('c' in cur && cur.c !== pos.c)) setCursor(pos, false);
    changeValue(e.deltaY < 0 ? 1 : -1, e.shiftKey);
  }, { passive: false });

  const cv = $('#lcdCanvas');
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drawWave.last = undefined; drawWave.on = true; drawWave(e); });
  cv.addEventListener('pointermove', e => { if (drawWave.on) drawWave(e); });
  const endDraw = () => { if (drawWave.on) { drawWave.on = false; auditionInstrument(); } };
  cv.addEventListener('pointerup', endDraw); cv.addEventListener('pointercancel', endDraw);

  $('#map').addEventListener('click', e => { const b = e.target.closest('button[data-screen]'); if (b) gotoScreen(b.dataset.screen); });
  $('#meters').addEventListener('click', e => { const b = e.target.closest('[data-mute]'); if (b) toggleMute(+b.dataset.mute); });
  $('#btnPlay').addEventListener('click', () => (S.playing ? stopPlay() : playSong()));
  $('#btnGuide').addEventListener('click', () => openGuide());
  $('#btnTutorial').addEventListener('click', () => Tutorial.menu());
  $('#fileOpen').addEventListener('change', e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; });

  const helper = $('#helper');
  helper.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.note) setNoteAtCursor(+b.dataset.note);
    else if (b.dataset.oct) { S.pianoOct = clamp(S.pianoOct + (+b.dataset.oct), 0, 4); lastHelper = ''; requestRender(); }
    else if (b.dataset.pickInstr) { const i = +b.dataset.pickInstr, row = S.song.phrases[S.phraseIdx][S.cur.phrase.r]; mutate('', () => { row[1] = i; }); S.last.instr[S.ch] = i; if (row[0]) audition(S.ch, row[0], i); }
    else if (b.dataset.pickCmd) { const c = +b.dataset.pickCmd, row = S.song.phrases[S.phraseIdx][S.cur.phrase.r]; mutate('', () => { if (row[2] !== c) { row[2] = c; row[3] = cmdDefault(c); } }); S.last.cmd = c; }
  });
  helper.addEventListener('input', e => {
    if (e.target.id === 'instrName') mutate('iname' + S.instrIdx, () => { S.song.instruments[S.instrIdx].name = e.target.value.toUpperCase().slice(0, 8); });
    else if (e.target.id === 'songName') mutate('sname', () => { S.song.name = e.target.value.toUpperCase().slice(0, 24) || 'UNTITLED'; });
  });
  helper.addEventListener('focusout', () => { lastHelper = ''; requestRender(); });
}

// ---------------------------------------------------------------- overlays

function showOverlay(html) { const o = $('#overlay'); o.innerHTML = html; o.hidden = false; const f = o.querySelector('[autofocus], button, input'); if (f) f.focus(); }
function closeOverlay() { const o = $('#overlay'); o.hidden = true; o.innerHTML = ''; requestRender(); }

function welcome() {
  showOverlay('<div class="dialog" role="dialog" aria-label="Welcome"><h1>Puddle</h1>' +
    '<p>A small chiptune tracker for getting your feet wet. Four Game Boy-style sound channels, and the same Song → Chain → Phrase way of working as LSDJ, with a panel that explains everything the cursor touches.</p>' +
    '<div class="choices">' +
    '<button data-w="tutorial"><b>Start the tutorial</b><span>Five short lessons, about 5 minutes each. You make sound in the first minute.</span></button>' +
    '<button data-w="demo"><b>Open the demo song</b><span>Press Space to hear it, then poke around.</span></button>' +
    '<button data-w="blank"><b>Start with an empty song</b><span>The Guide button (or F1) is there when you want it.</span></button>' +
    '</div></div>');
  $('#overlay').onclick = e => {
    const b = e.target.closest('button[data-w]'); if (!b) return;
    S.prefs.seenWelcome = true; savePrefs();
    $('#overlay').onclick = null; closeOverlay();
    if (b.dataset.w === 'tutorial') Tutorial.start(0);
    else if (b.dataset.w === 'demo') { adoptSong(demoSong(), true); toast('Press Space to play the demo.'); }
  };
}

// ---------------------------------------------------------------- boot

function boot() {
  try { Object.assign(S.prefs, JSON.parse(localStorage.getItem(LS_PREFS) || '{}')); } catch (e) { /* defaults */ }
  let song = null;
  try { const raw = localStorage.getItem(LS_SONG); if (raw) song = sanitizeSong(JSON.parse(raw)); } catch (e) { song = null; }
  S.song = song || blankSong();
  S.json = JSON.stringify(S.song);
  $('#lcd').innerHTML = '<div id="lcdText"></div><canvas id="lcdCanvas" width="192" height="56" hidden></canvas>';
  applyPalette();
  bindEvents();
  fitScreen();
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitScreen(); requestRender(); });
  if (!S.prefs.seenWelcome) welcome();
  Sound.start();        // works straight away in the desktop app; in a browser it waits for the first key or click
}

window.addEventListener('DOMContentLoaded', boot);
