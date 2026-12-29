// Plays lessons 2-5 with real key presses, following the on-screen instructions literally.
const OUT = require('path').join(__dirname, 'out') + require('path').sep; require('fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 880 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../app/index.html')); await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  const K = page.keyboard, wait = ms => page.waitForTimeout(ms);
  const combo = async (hold, key, n = 1) => { await K.down(hold); for (let i = 0; i < n; i++) await K.press(key); await K.up(hold); };
  const press = async (key, n = 1) => { for (let i = 0; i < n; i++) await K.press(key); };
  const at = n => page.evaluate(() => S.tut.step).then(async () => { for (let i = 0; i < 40; i++) { if (await page.evaluate(() => S.tut.step) === n) return true; await wait(100); } return false; });
  const start = async L => { await page.evaluate(l => Tutorial.start(l), L); await wait(100); };
  const R = '→', D = 'ArrowDown', U = 'ArrowUp', Rt = 'ArrowRight', Lt = 'ArrowLeft';

  await start(1);   // ---- A beat
  await K.press('n'); ok(await at(1), 'L2 intro');
  await press('x', 2); ok(await at(2), 'L2 double-tap X → new chain ' + await page.evaluate(() => S.song.song[0][3]));
  await combo('Shift', Rt); await press('x', 2); await combo('Shift', Rt); ok(await at(3), 'L2 into new phrase ' + await page.evaluate(() => S.phraseIdx));
  await K.press('x'); ok(await at(4), 'L2 place note');
  await K.press(Rt); await combo('x', Rt); await K.press(Lt); await combo('x', D); ok(await at(5), 'L2 kick: ' + await page.evaluate(() => noteName(S.song.phrases[S.phraseIdx][0][0]) + ' ' + S.song.phrases[S.phraseIdx][0][1]));
  await press(D, 8); await K.press('x'); ok(await at(6), 'L2 second kick');
  await press(U, 4); await K.press('x'); await K.press(Rt); await combo('x', Lt); await K.press(Lt); await combo('x', U, 2); ok(await at(7), 'L2 snare: ' + await page.evaluate(() => noteName(S.song.phrases[S.phraseIdx][4][0]) + ' ' + S.song.phrases[S.phraseIdx][4][1]));
  await press(D, 8); await K.press('x'); ok(await at(8), 'L2 second snare');
  await K.press('Space'); ok(await at(9), 'L2 Space plays song'); await wait(400);
  ok(await page.evaluate(() => S.pos.ch[0].on && S.pos.ch[3].on), 'L2 melody and beat both playing');
  await K.press('Space'); ok(await at(10), 'L2 stop');

  await start(2);   // ---- Shape a sound
  await K.press('n'); await combo('Shift', Rt); ok(await at(2), 'L3 open instrument');
  await K.press('x'); await press(D, 3); await K.press(Lt); ok(await at(3), 'L3 width changed to ' + await page.evaluate(() => DUTY_NAMES[S.song.instruments[0].duty]));
  await press(U, 2); await press(Rt, 2); ok(await at(4), 'L3 fade ' + await page.evaluate(() => fadeText(S.song.instruments[0].fade)));
  await K.press('Space'); ok(await at(5), 'L3 play');
  await K.press('Space'); await combo('z', Rt, 2); ok(await at(6), 'L3 Z+Right to INSTR ' + await page.evaluate(() => S.instrIdx));
  const cb = await (await page.$('#lcdCanvas')).boundingBox();
  await page.mouse.move(cb.x + 8, cb.y + 10); await page.mouse.down(); await page.mouse.move(cb.x + cb.width * 0.5, cb.y + cb.height - 8, { steps: 8 }); await page.mouse.up();
  ok(await at(7), 'L3 wave drawn');

  await start(3);   // ---- Commands
  await K.press('n'); await K.press('x'); ok(await at(2), 'L4 X adds ' + await page.evaluate(() => CMDS[S.song.phrases[0][0][2]] + hex2(S.song.phrases[0][0][3])));
  await K.press(Rt); await combo('x', U); ok(await at(3), 'L4 value → ' + await page.evaluate(() => hex2(S.song.phrases[0][0][3])));
  await K.press('Enter'); ok(await at(4), 'L4 loop');
  await press(D, 4); await K.press(Lt); await K.press('x'); await combo('x', Rt, 4); ok(await at(5), 'L4 K command: ' + await page.evaluate(() => CMDS[S.song.phrases[0][4][2]] + hex2(S.song.phrases[0][4][3])));
  await press(D, 4); await page.click('#helper [data-pick-cmd="11"]'); ok(await at(6), 'L4 V from the list: ' + await page.evaluate(() => CMDS[S.song.phrases[0][8][2]] + hex2(S.song.phrases[0][8][3])));
  await K.press('Enter'); ok(await at(7), 'L4 stop');

  await start(4);   // ---- Build a song
  await K.press('n'); await K.press('x'); ok(await at(2), 'L5 phrase repeated');
  await K.press(Rt); await combo('x', Rt, 5); ok(await at(3), 'L5 transpose ' + await page.evaluate(() => hex2(S.song.chains[0].t[1])));
  await K.press('Enter'); ok(await at(4), 'L5 loop chain');
  await K.press('Enter'); await combo('Shift', Lt); ok(await at(5), 'L5 back to song');
  await K.press(D); await K.press('x'); ok(await at(6), 'L5 chain on row 01: ' + await page.evaluate(() => S.song.song[1].join(',')));
  await K.press('Space'); await wait(500); ok(await page.evaluate(() => S.tut.step === 6 && S.playing), 'L5 starting from row 01 does not pass (drums would be silent)');
  await K.press('Space'); await K.press(U); await K.press('Space'); ok(await at(7), 'L5 play from row 00');
  await K.press('Space'); await K.press('5'); ok(await at(8), 'L5 project screen');
  ok(await page.evaluate(() => Object.keys(S.prefs.lessons).length === 4), 'lessons marked done: ' + await page.evaluate(() => Object.keys(S.prefs.lessons).join(',')));
  await page.screenshot({ path: OUT + 'l5_end.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no console errors');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); if (fails) process.exitCode = 1;
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
