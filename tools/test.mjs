// v2 headless test: mobile 844x390 touch + desktop 1280x720 + release build. Screenshots to game/shots/.
import { chromium } from 'playwright-core';
const BASE = 'http://127.0.0.1:8765/';
const OUT = '/workspace/wolf-day/game/shots/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(name, ctxOpts, file, fn) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${name}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(BASE + file);
  if (file.includes('test')) await page.waitForFunction(() => window.WD && WD.imgLeft === 0); else await sleep(800);
  await sleep(300);
  await fn(page);
  await ctx.close();
}
const fps = (page) => page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(Math.round(n / ((performance.now() - t0) / 1000))); } requestAnimationFrame(f); }));
const shot = (page, n) => page.screenshot({ path: OUT + n + '.png' });
// Park every rabbit far away and calm; returns nothing.
const park = (page) => page.evaluate(() => { const W = WD.wolf; WD.rabbits.forEach((o, i) => { o.alive = true; o.x = W.x + 2600 + i * 40; o.y = W.y + 2600; o.state = WD.REST; o.v = 0; o.vis = 0; o.scent = 0; }); });
// Put rabbit 0 at an offset from the wolf (wolf facing angle a).
const put = (page, o) => page.evaluate((o) => {
  const W = WD.wolf, r = WD.rabbits[0];
  W.a = o.a ?? 0; W.face = Math.cos(W.a) >= 0 ? 1 : -1; W.v = 0;
  if (o.type) { r.type = o.type; r.T = WD.RABBITS[o.type]; }
  Object.assign(r, { alive: true, x: W.x + o.dx, y: W.y + o.dy, state: o.state, v: o.v ?? 0, a: o.ra ?? 0, timer: 3, hole: null, cover: null, jukeCD: 0 });
  r.stamina = o.state === WD.EXHAUST ? 0 : r.maxSt;
  WD.cam.x = W.x; WD.cam.y = W.y; WD.step(1 / 60, o.steps ?? 20);
  const p = WD.toScreen(r.x, r.y);
  return { sense: r.sense, vis: +r.vis.toFixed(2), scent: +r.scent.toFixed(2), sx: Math.round(p.x), sy: Math.round(p.y) };
}, o);
// A clear spot: a rock with no other solid within 260 px, wolf/rabbit lined up to its left.
const rockScene = (page) => page.evaluate(() => {
  const w = WD.world, sol = [...w.rocks, ...w.trees];
  const rock = w.rocks.find((o) => o.r >= 30 && o.x > 800 && o.x < 5200 && o.y > 800 && o.y < 5200 && !sol.some((p) => p !== o && Math.hypot(p.x - o.x, p.y - o.y) < 300 + p.r));
  WD.wolf.x = rock.x - 330; WD.wolf.y = rock.y + 4; WD.wolf.a = 0; WD.wolf.face = 1; WD.wolf.v = 0; WD.cam.x = rock.x - 200; WD.cam.y = rock.y;
  return { x: rock.x, y: rock.y, r: rock.r };
});

await run('mobile', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' }, 'index.test.html', async (page) => {
  await shot(page, '01-title');
  await page.tap('[data-act=day][data-wolf=ahui][data-day="0"]'); await sleep(400);
  await shot(page, '02-intro');
  await page.tap('[data-act=go]'); await sleep(900);
  log('hint at start (steer expected):', await page.evaluate(() => WD.hint));
  const cdp = await page.context().newCDPSession(page);
  const tp = (pts) => pts.map(([x, y, id]) => ({ x, y, id, radiusX: 5, radiusY: 5, force: 1 }));
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: tp(pts) });
  await touch('touchStart', [[150, 300, 1]]);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', [[150 + i * 8, 300 - i * 4, 1]]); await sleep(30); }
  await sleep(1500);
  log('joystick full push: mode', await page.evaluate(() => WD.wolf.mode));
  await shot(page, '03-play-vision-cone');
  await touch('touchEnd', []); await sleep(300);
  // smell: calm rabbit behind the wolf (outside the cone) inside smell range
  await park(page);
  log('rabbit 300 px behind, facing away:', JSON.stringify(await put(page, { a: 0, dx: -300, dy: 40, state: 0, steps: 60 })), '(sense 1 = smelled only, expect vis 0, scent>0)');
  await sleep(100); await shot(page, '04-scent-wisp');
  log('hint now:', await page.evaluate(() => WD.hint));
  log('same rabbit in front of the wolf:', JSON.stringify(await put(page, { a: Math.PI, dx: -300, dy: 40, state: 0, steps: 60 })), '(expect sense 2, vis 1)');
  // rock avoidance: fleeing rabbit heading straight at a rock
  await park(page);
  const rock = await rockScene(page);
  const av = await page.evaluate((rock) => {
    const W = WD.wolf, r = WD.rabbits[0]; r.type = 'normal'; r.T = WD.RABBITS.normal;
    Object.assign(r, { alive: true, x: rock.x - 160, y: rock.y + 4, state: WD.FLEE, v: 280, a: 0, stamina: r.maxSt, hole: null, cover: null, coverT: 99 });
    let minGap = 1e9, passed = false, minV = 1e9;
    for (let i = 0; i < 90; i++) { WD.step(1 / 60, 1); const g = Math.hypot(r.x - rock.x, r.y - rock.y) - rock.r - r.T.r; minGap = Math.min(minGap, g); if (r.x > rock.x + rock.r) passed = true; if (r.state === WD.FLEE) minV = Math.min(minV, r.v); }
    return { minGap: Math.round(minGap), passedRock: passed, minSpeedWhileFleeing: Math.round(minV) };
  }, rock);
  log('rock avoidance (gap>=0 = never touched):', JSON.stringify(av));
  await rockScene(page);
  await page.evaluate((rock) => { const r = WD.rabbits[0]; Object.assign(r, { alive: true, x: rock.x - 160, y: rock.y + 4, state: WD.FLEE, v: 280, a: 0, stamina: r.maxSt, hole: null, cover: null, coverT: 99 }); WD.step(1 / 60, 14); }, rock);
  await shot(page, '05-rabbit-avoids-rock');
  // juke on dash (jumpy rabbit, best juker)
  await park(page);
  const jk = await page.evaluate(() => {
    const W = WD.wolf, r = WD.rabbits[0], j0 = WD.game.stats.jukes; WD.cam.x = W.x + 80; WD.cam.y = W.y;
    for (let k = 0; k < 30 && WD.game.stats.jukes === j0; k++) {
      W.a = 0; W.dashCD = 0; W.dashT = 0; W.stamina = W.D.stamina; r.type = 'jumpy'; r.T = WD.RABBITS.jumpy;
      Object.assign(r, { alive: true, x: W.x + 150, y: W.y, state: WD.FLEE, v: 200, a: 0, jukeCD: 0, stamina: r.maxSt });
      WD.input.dashPressed = true; WD.step(1 / 60, 1);
    }
    WD.step(1 / 60, 8);
    return { jukes: WD.game.stats.jukes - j0, rabbitHeadingDeg: Math.round(r.a * 180 / Math.PI), wolfMode: W.mode };
  });
  log('juke on dash:', JSON.stringify(jk));
  await shot(page, '06-juke');
  if (await page.evaluate(() => WD.state) === 'catch') { log('(the dash caught the juking rabbit anyway -> eat)'); await page.tap('[data-act=eat]'); await sleep(200); }
  // panting (exhausted) rabbit
  await park(page);
  log('exhausted rabbit:', JSON.stringify(await put(page, { a: 0, dx: 190, dy: 10, state: 3, steps: 30 })), 'hint:', await page.evaluate(() => WD.hint));
  await sleep(150); await shot(page, '07-panting-rabbit');
  // catch: snout touches the panting rabbit
  await page.evaluate(() => { const W = WD.wolf, r = WD.rabbits[0]; r.x = W.x + Math.cos(W.a) * W.D.len * 0.42; r.y = W.y + Math.sin(W.a) * W.D.len * 0.42; r.state = WD.EXHAUST; r.timer = 3; });
  await sleep(300);
  log('state after snout touch:', await page.evaluate(() => WD.state));
  await shot(page, '08-catch-dialog');
  await page.tap('[data-act=keep]'); await sleep(200);
  log('kept:', await page.evaluate(() => WD.game.kept));
  // bush / tall grass occlusion
  await page.evaluate(() => { const b = WD.world.bushes.find((o) => o.r > 50 && o.x > 1500 && o.x < 4500 && o.y > 1500 && o.y < 4500) || WD.world.bushes[0]; WD.wolf.x = b.x + 10; WD.wolf.y = b.y - 25; WD.wolf.v = 0; WD.wolf.a = 0; WD.cam.x = b.x; WD.cam.y = b.y; });
  await sleep(400); await shot(page, '09-wolf-behind-bush');
  // water
  await page.evaluate(() => { const s = WD.world.streams[0], i = Math.floor(s.pts.length / 4) * 2; WD.wolf.x = s.pts[i]; WD.wolf.y = s.pts[i + 1]; });
  await touch('touchStart', [[150, 300, 1]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[150 + i * 8, 300 - i * 3, 1]]); await sleep(30); }
  await sleep(120);
  log('in stream:', await page.evaluate(() => WD.wolf.inStream));
  await shot(page, '10-water');
  await touch('touchEnd', []);
  // offscreen sensed markers + sunset warning
  await park(page);
  await page.evaluate(() => { const W = WD.wolf, r = WD.rabbits[1]; W.a = 0; Object.assign(r, { x: W.x + 620, y: W.y + 120, state: WD.REST, alive: true }); const s = WD.rabbits[2]; Object.assign(s, { x: W.x - 500, y: W.y - 40, state: WD.REST, alive: true }); WD.game.t = WD.game.day.len * 0.78; WD.step(1 / 60, 60); });
  await sleep(200); await shot(page, '11-edge-markers-sunset');
  log('mobile fps (play):', await fps(page));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  log('mobile fps (play, CPU x4 throttle):', await fps(page));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  // fail by starvation
  await page.evaluate(() => { WD.wolf.hunger = 0.01; }); await sleep(500);
  log('state after starving:', await page.evaluate(() => WD.state));
  await shot(page, '12-fail');
  // clear with pups
  await page.tap('[data-act=title]'); await sleep(200);
  await page.tap('[data-act=day][data-wolf=ahui][data-day="0"]'); await sleep(300);
  await page.tap('[data-act=go]'); await sleep(300);
  await page.evaluate(() => { WD.game.kept = WD.game.day.quota; WD.game.quotaDone = true; WD.wolf.x = 3000; WD.wolf.y = 3080; });
  await sleep(1800);
  log('after reaching den:', await page.evaluate(() => WD.state));
  await shot(page, '13-clear-pups');
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(400);
  await shot(page, '14-portrait-rotate');
});

await run('desktop', { viewport: { width: 1280, height: 720 }, locale: 'en-US' }, 'index.test.html', async (page) => {
  await shot(page, '20-desktop-title');
  await page.click('[data-act=day][data-wolf=scar][data-day="0"]'); await sleep(300);
  await shot(page, '21-desktop-intro');
  await page.click('[data-act=go]'); await sleep(500);
  await page.keyboard.down('ArrowRight'); await sleep(900);
  await page.keyboard.down('Shift'); await sleep(1200);
  await page.keyboard.press('Space'); await sleep(120);
  await shot(page, '22-desktop-dash');
  log('desktop wolf:', JSON.stringify(await page.evaluate(() => ({ mode: WD.wolf.mode, st: Math.round(WD.wolf.stamina), face: WD.wolf.face }))));
  log('desktop fps (play):', await fps(page));
  await page.keyboard.up('Shift'); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Escape'); await sleep(200);
  await shot(page, '23-desktop-pause-cone-toggle');
  await page.click('[data-act=cone]'); await sleep(100);
  log('cone after toggle:', await page.evaluate(() => JSON.parse(localStorage.getItem('wolfday-v1') || '{}').cone));
  await page.click('[data-act=resume]'); await sleep(300);
  await shot(page, '24-desktop-cone-off');
  await page.evaluate(() => { WD.game.kept = 0; WD.game.t = WD.game.day.len + 1; }); await sleep(300);
  log('after sunset:', await page.evaluate(() => WD.state));
  await page.click('[data-act=title]'); await page.click('[data-act=lang][data-lang=ja]'); await sleep(200);
  await shot(page, '25-desktop-title-ja');
  // soak: 12 s of real-time running around with Ahui
  await page.click('[data-act=day][data-wolf=ahui][data-day="2"]').catch(() => page.click('[data-act=day][data-wolf=ahui][data-day="0"]'));
  await page.click('[data-act=go]');
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowUp');
  for (let i = 0; i < 12; i++) { const k = i % 2 ? 'ArrowLeft' : 'ArrowRight'; await page.keyboard.down(k); await sleep(1000); await page.keyboard.up(k); }
  log('soak state:', await page.evaluate(() => WD.state));
  await shot(page, '26-desktop-soak');
});

await run('release', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, locale: 'ja-JP' }, 'index.html', async (page) => {
  log('release has WD hook:', await page.evaluate(() => typeof window.WD));
  await page.tap('[data-act=day][data-wolf=ahui][data-day="0"]'); await sleep(300);
  await shot(page, '30-release-intro-ja');
  await page.tap('[data-act=go]'); await sleep(300);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 300, id: 1 }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + i * 9, y: 300, id: 1 }] }); await sleep(40); }
  await sleep(2500);
  await shot(page, '31-release-play');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});
await browser.close();
console.log('ERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
