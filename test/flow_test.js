const OUT = require('path').join(__dirname, 'out') + require('path').sep; require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 880 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + e.stack));
  await page.goto('file://' + path.resolve(__dirname, '../app/index.html'));
  await page.waitForTimeout(400);
  const K = page.keyboard, ev = f => page.evaluate(f), wait = ms => page.waitForTimeout(ms);
  const combo = async (hold, key, n = 1) => { await K.down(hold); for (let i = 0; i < n; i++) await K.press(key); await K.up(hold); };
  const step = () => ev(() => S.tut && S.tut.step);
  const waitStep = async n => { for (let i = 0; i < 40; i++) { if (await step() === n) return true; await wait(100); } return false; };

  // ---- Lesson 1, by hand with real keys
  await page.click('button[data-w="tutorial"]'); await wait(200);
  ok(await ev(() => !!S.tut && S.screen === 'song'), 'tutorial started on song screen');
  await K.press('n'); ok(await waitStep(1), 'info step advances with N');
  await K.press('x'); ok(await waitStep(2), 'X adds chain');
  await combo('Shift', 'ArrowRight'); ok(await waitStep(3), 'Shift+Right enters chain');
  await K.press('x'); ok(await waitStep(4), 'X adds phrase');
  await combo('Shift', 'ArrowRight'); ok(await waitStep(5), 'Shift+Right enters phrase');
  await K.press('x'); ok(await waitStep(6), 'X places note');
  ok(await ev(() => noteName(S.song.phrases[0][0][0]) === 'C-4' && S.song.phrases[0][0][1] === 0), 'note is C-4 with instrument 00');
  await combo('x', 'ArrowRight', 2); await combo('x', 'ArrowUp');
  ok(await ev(() => noteName(S.song.phrases[0][0][0]) === 'D-5'), 'X+Right x2, X+Up → D-5: ' + await ev(() => noteName(S.song.phrases[0][0][0])));
  ok(await waitStep(7), 'note change detected');
  for (const r of [4, 8, 12]) { for (let i = 0; i < 4; i++) await K.press('ArrowDown'); await K.press('x'); }
  ok(await waitStep(8), 'four notes placed');
  ok(await ev(() => [4, 8, 12].every(r => noteName(S.song.phrases[0][r][0]) === 'D-5')), 'new notes repeat the last note');
  await K.press('Enter'); ok(await waitStep(9), 'Enter loops phrase');
  await wait(700);
  ok(await ev(() => S.pos.playing && S.pos.mode === 'phrase' && S.pos.ch[0].on), 'engine reports phrase loop playing');
  await page.screenshot({ path: OUT + 't1_tutorial.png' });
  await K.press('Enter'); ok(await waitStep(10), 'Enter stops');
  ok(await ev(() => S.prefs.lessons.first === true), 'lesson 1 marked done');

  // ---- Every lesson via "Do it for me"
  for (let L = 0; L < 5; L++) {
    await page.evaluate(L2 => Tutorial.start(L2), L);
    const n = await page.evaluate(L2 => LESSONS[L2].steps.length, L);
    let good = true;
    for (let s = 0; s < n - 1; s++) {
      const hasCheck = await ev(() => !!Tutorial.step().check);
      if (hasCheck) { const b = await page.$('#tutorial [data-t="auto"]'); if (b) await b.click(); else { good = false; console.log('   no auto button at', L, s); } }
      else await page.click('#tutorial [data-t="next"]');
      if (!(await waitStep(s + 1))) { good = false; console.log('   stuck at lesson', L, 'step', s); break; }
      await wait(60);
    }
    ok(good, 'lesson ' + (L + 1) + ' completes with "Do it for me" (' + n + ' steps)');
    if (L === 2) await page.screenshot({ path: OUT + 't3_lesson3_end.png' });
  }
  await ev(() => stopPlay());
  // leave → restores own song (blank, from before tutorial)
  await page.click('#tutorial [data-t="leave"]'); await wait(100);
  await page.screenshot({ path: OUT + 't_leave.png' });
  await page.click('#tutorial [data-t="restore"]'); await wait(200);
  ok(await ev(() => !S.tut && S.song.name === 'UNTITLED' && $('#tutorial').hidden), 'leaving restores the earlier song');

  // ---- editing: undo/redo, delete, selection copy/paste
  await ev(() => { adoptSong(demoSong(), true); });
  await wait(100);
  await combo('Shift', 'ArrowRight'); await combo('Shift', 'ArrowRight'); await wait(100);
  ok(await ev(() => S.screen === 'phrase' && S.phraseIdx === 4), 'navigated to phrase 04 (lead intro)');
  await K.press('x'); await K.press('ArrowDown'); await K.press('x'); await wait(50);
  await K.press('Control+z'); await wait(50);
  ok(await ev(() => S.song.phrases[4][0][0] > 0 && S.song.phrases[4][1][0] === 0), 'undo removes last note only');
  await K.press('Control+y'); await wait(50);
  ok(await ev(() => S.song.phrases[4][1][0] > 0), 'redo restores it');
  await combo('z', 'x'); await wait(50);
  ok(await ev(() => S.song.phrases[4][1][0] === 0 && S.song.phrases[4][1][1] === -1), 'Z+X deletes note and instrument');
  await K.press('Home'); await combo('Shift', 'z'); await K.press('ArrowDown'); await K.press('ArrowRight'); await wait(50);
  ok(await ev(() => !!S.sel), 'Shift+Z starts selection');
  await K.press('z'); await wait(50);
  ok(await ev(() => !S.sel && S.clip && S.clip.rows.length === 2 && S.clip.rows[0].length === 2), 'Z copies 2x2 selection');
  for (let i = 0; i < 7; i++) await K.press('ArrowDown');
  await combo('Shift', 'x'); await wait(50);
  ok(await ev(() => S.song.phrases[4][8][0] === S.song.phrases[4][0][0] && S.song.phrases[4][8][1] === 0), 'Shift+X pastes at cursor row');
  // +/- and wheel
  await K.press('Home'); await K.press('ArrowLeft'); await K.press('ArrowLeft'); await K.press('+'); await wait(30);
  ok(await ev(() => noteName(S.song.phrases[4][0][0]) === 'C#4'), '+ raises note: ' + await ev(() => noteName(S.song.phrases[4][0][0])));
  const cell = await page.$('#lcd .c[data-r="0"][data-c="0"]'); const bb = await cell.boundingBox();
  await page.mouse.move(bb.x + 5, bb.y + 5); await page.mouse.wheel(0, -100); await wait(50);
  ok(await ev(() => noteName(S.song.phrases[4][0][0]) === 'D-4'), 'mouse wheel raises note');
  // command column + list click
  await page.click('#lcd .c[data-r="0"][data-c="2"]'); await wait(80);
  await page.click('#helper [data-pick-cmd="11"]'); await wait(80);
  ok(await ev(() => S.song.phrases[4][0][2] === 11 && S.song.phrases[4][0][3] === 0x42), 'clicking V in the list adds V42');
  await page.screenshot({ path: OUT + 't_cmd.png' });
  // piano click
  await page.click('#lcd .c[data-r="2"][data-c="0"]'); await wait(80);
  await page.click('#helper .piano .w[data-note="29"]'); await wait(80);
  ok(await ev(() => noteName(S.song.phrases[4][2][0]) === 'E-4'), 'piano click places E-4');
  await page.screenshot({ path: OUT + 't_piano.png' });
  // double tap new chain on song screen
  await K.press('1'); for (let i = 0; i < 2; i++) await K.press('ArrowDown'); await K.press('x'); await K.press('x'); await wait(80);
  ok(await ev(() => S.song.song[2][0] === 5), 'double-tap X gives next unused chain: ' + await ev(() => S.song.song[2][0]));
  await combo('Shift', 'ArrowRight'); await wait(50); await combo('Shift', 'ArrowRight'); await wait(80);
  ok(await ev(() => S.screen === 'chain'), 'cannot enter phrase of empty chain step (stays on chain)');
  await K.press('Control+z'); await K.press('Control+z'); await K.press('1'); await wait(50);
  // instrument screen + wave draw
  await ev(() => { S.screen = 'song'; S.cur.song = { r: 0, c: 2 }; S.ch = 2; });
  await K.press('4'); await ev(() => { S.instrIdx = 2; requestRender(); }); await wait(80);
  const cv = await page.$('#lcdCanvas'); const cb = await cv.boundingBox();
  await page.mouse.move(cb.x + 10, cb.y + cb.height * 0.2); await page.mouse.down(); await page.mouse.move(cb.x + cb.width * 0.6, cb.y + cb.height * 0.9, { steps: 12 }); await page.mouse.up(); await wait(80);
  const wv = await ev(() => S.song.waves[0].join(','));
  ok(/^1[0-5],/.test(wv) && wv.split(',')[20] < 6, 'wave drawing writes a falling ramp: ' + wv);
  await page.screenshot({ path: OUT + 't_wave.png' });
  await ev(() => { S.cur.instr.r = 2; requestRender(); }); await K.press('ArrowDown'); await K.press('ArrowRight'); await wait(50);
  ok(await ev(() => S.song.instruments[2].fade === 1), 'Right on FADE row → OUT 1');
  // project: tempo, palette, save, export
  await K.press('5'); await K.press('ArrowRight'); await wait(30);
  ok(await ev(() => S.song.tempo === 127), 'tempo +1');
  await K.press('ArrowDown'); await K.press('ArrowDown'); await K.press('ArrowRight'); await K.press('ArrowRight'); await K.press('ArrowRight'); await wait(50);
  ok(await ev(() => document.body.dataset.palette === 'dusk'), 'palette switches');
  await page.screenshot({ path: OUT + 't_dusk.png' });
  await K.press('ArrowLeft'); await K.press('ArrowLeft'); await K.press('ArrowLeft');
  let [dl] = await Promise.all([page.waitForEvent('download'), K.press('Control+s')]);
  const sp = OUT + 'out.puddle'; await dl.saveAs(sp);
  const saved = JSON.parse(fs.readFileSync(sp, 'utf8'));
  ok(dl.suggestedFilename() === 'rain-boots.puddle' && saved.format === 'puddle' && saved.phrases.length === 128, 'save downloads ' + dl.suggestedFilename());
  [dl] = await Promise.all([page.waitForEvent('download'), K.press('Control+e')]);
  await dl.saveAs(OUT + 'out.wav'); const wav = fs.readFileSync(OUT + 'out.wav');
  const secs = (wav.length - 44) / 4 / 44100;
  ok(wav.toString('ascii', 0, 4) === 'RIFF' && Math.abs(secs - 8 * 16 * 6 * 2.5 / 127) < 0.2, 'export WAV ' + dl.suggestedFilename() + ' ' + secs.toFixed(2) + 's');
  // open file
  await ev(() => adoptSong(blankSong(), true));
  await page.setInputFiles('#fileOpen', sp); await wait(200);
  ok(await ev(() => S.song.name === 'RAIN BOOTS' && S.song.tempo === 127), 'open file loads the song');
  fs.writeFileSync(OUT + 'bad.puddle', '{"nope":1}');
  await page.setInputFiles('#fileOpen', OUT + 'bad.puddle'); await wait(200);
  ok(await ev(() => S.song.name === 'RAIN BOOTS' && /not look like/.test($('#toast').textContent)), 'bad file is rejected with a message');
  // rename via input, keys don't leak
  await K.press('5'); await ev(() => { S.cur.project.r = 0; requestRender(); }); await wait(80);
  await page.fill('#songName', 'xz song'); await K.press('Enter'); await wait(80);
  ok(await ev(() => S.song.name === 'XZ SONG'), 'renaming works and X/Z keys type letters: ' + await ev(() => S.song.name));
  // autosave + reload
  await wait(600); await page.reload(); await wait(400);
  ok(await ev(() => S.song.name === 'XZ SONG' && $('#overlay').hidden), 'song survives a restart; welcome not shown again');
  // mute
  await page.click('#meters [data-mute="1"]'); ok(await ev(() => S.mute[1] === true), 'mute by click');
  // guide search
  await K.press('F1'); await wait(100); await page.fill('.guide input', 'waltz'); await wait(100);
  ok(await ev(() => document.querySelectorAll('.guide .toc button').length >= 1 && /Recipes|Commands/.test($('.guide h1').textContent)), 'guide search finds: ' + await ev(() => [...document.querySelectorAll('.guide .toc button')].map(b => b.textContent).join(', ')));
  await page.screenshot({ path: OUT + 't_guide.png' });
  await K.press('Escape'); await wait(50); ok(await ev(() => $('#overlay').hidden), 'Esc closes guide');
  // small window
  await page.setViewportSize({ width: 960, height: 640 }); await wait(200);
  await page.screenshot({ path: OUT + 't_small.png' });
  ok(await ev(() => { const l = $('#lcdWrap').getBoundingClientRect(), s = $('#stage').getBoundingClientRect(); return l.top >= s.top && l.bottom <= s.bottom && l.right <= s.right; }), 'screen fits a 960x640 window');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); if (fails) process.exitCode = 1;
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
