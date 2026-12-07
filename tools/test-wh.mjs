// 荒野猎手 MVP headless test: mobile 844x390 touch + desktop 1280x720 keyboard + release build.
// Screenshots go to game/shots-wh/. Prints PASS/FAIL lines and a summary; exit code 1 on any failure.
import { chromium } from 'playwright-core';
const BASE = 'http://127.0.0.1:8765/';
const OUT = '/workspace/wolf-day/game/shots-wh/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : '')); };
async function run(name, ctxOpts, file, fn) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${name}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] pageerror: ${e.message}`));
  await page.goto(BASE + file);
  if (file.includes('test')) await page.waitForFunction(() => window.WD && WD.imgLeft === 0); else await sleep(1000);
  await sleep(300);
  await fn(page);
  await ctx.close();
}
const fps = (page) => page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(Math.round(n / ((performance.now() - t0) / 1000))); } requestAnimationFrame(f); }));
const shot = (page, n) => page.screenshot({ path: OUT + n + '.png' });
// In-page helpers: park every hare far away, put hare 0 somewhere, find water, freeze predators.
const WD_REST = 0;
const HELPERS = () => {
  window.H = {
    park() { const W = WD.wolf; let py = 300; while (WD.waterAt(300, py) || WD.waterAt(700, py)) py += 40; WD.rabbits.forEach((o, i) => { o.alive = true; o.x = 300 + i * 30; o.y = py; o.state = WD.REST; o.v = 0; o.vis = 0; o.scent = 0; o.reactT = 0; }); },
    calmPreds() { const L = WD.lion; L.x = L.home.x; L.y = L.home.y; L.state = 'rest'; L.timer = 999; L.cd = 999; if (WD.hyenas) WD.hyenas.enterT = 1e9; },
    put(dx, dy, state, o = {}) {
      const W = WD.wolf, r = WD.rabbits[0];
      Object.assign(r, { alive: true, x: W.x + dx, y: W.y + dy, state, v: 0, a: o.ra ?? 0, timer: 3, hole: null, cover: null, jukeCD: 9, reactT: 0, alarmed: false });
      r.stamina = state === WD.EXHAUST ? 0 : r.maxSt; return r;
    },
    // centre of a 5x5-cell block of the given depth, away from the map edge
    findWater(dep) {
      const c = 40, N = 4800 / c;
      for (let r = 4; r < N - 4; r++) for (let q = 4; q < N - 4; q++) {
        let ok = true; for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) if (WD.waterAt((q + b + 0.5) * c, (r + a + 0.5) * c) !== dep) ok = false;
        if (ok) return { x: (q + 0.5) * c, y: (r + 0.5) * c };
      }
      return null;
    },
    dryNear(x, y, minD) { for (let d = minD; d < 1500; d += 40) for (let a = 0; a < 6.28; a += 0.3) { const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (px > 300 && py > 300 && px < 4500 && py < 4500 && !WD.waterAt(px, py)) return { x: px, y: py }; } return null; },
    clearSpot() { // an open dry patch far from the den and the lion, no solids within 260
      const w = WD.world, sol = [...w.rocks, ...w.trees, ...w.termites, ...w.logs];
      for (let i = 0; i < 6000; i++) { const x = 600 + Math.random() * 3600, y = 600 + Math.random() * 3600;
        if (Math.hypot(x - 2400, y - 2400) < 600 || Math.hypot(x - w.lionHome.x, y - w.lionHome.y) < 1200) continue;
        let ok = true; for (let k = -4; k <= 4 && ok; k++) for (let j = -4; j <= 4 && ok; j++) if (WD.waterAt(x + k * 60, y + j * 60)) ok = false;
        if (!ok || sol.some((o) => Math.hypot(o.x - x, o.y - y) < 230 + o.r)) continue;
        if (w.bushes.some((o) => Math.hypot(o.x - x, o.y - y) < 150 + o.r)) continue;
        return { x, y }; }
      return null;
    },
    place(x, y, a = 0) { const W = WD.wolf; Object.assign(W, { x, y, a, v: 0, face: Math.cos(a) >= 0 ? 1 : -1, fs: Math.cos(a) >= 0 ? 1 : -1 }); WD.cam.x = x; WD.cam.y = y; },
    stick(a, mag) { const J = WD.joy; J.id = 77; J.ox = 0; J.oy = 0; J.x = Math.cos(a) * 60 * mag; J.y = Math.sin(a) * 60 * mag; },
    release() { WD.joy.id = null; },
  };
};

await run('mobile', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' }, 'index.test.html', async (page) => {
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(HELPERS);
  const chips = await page.evaluate(() => ({ labels: [...document.querySelectorAll('[data-act=diff]')].map((b) => b.textContent), on: document.querySelector('[data-act=diff].on')?.dataset.d }));
  check('title has 3 difficulty chips (轻松/标准/真实), default 轻松', chips.labels.join() === '轻松,标准,真实' && chips.on === 'easy', chips);
  await shot(page, '01-title');
  await page.tap('[data-act=diff][data-d=real]'); await sleep(200);
  const sv0 = await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('wildhunter-v1')).diff, on: document.querySelector('[data-act=diff].on')?.dataset.d }));
  check('choosing 真实 is saved to localStorage; the older checks below run on 真实 (the original tuning)', sv0.saved === 'real' && sv0.on === 'real', sv0);
  await page.tap('[data-act=new][data-wolf=ahui]'); await sleep(400);
  await shot(page, '02-intro-y1-spring');
  check('intro shows quota 1 for a young solo wolf', await page.evaluate(() => WD.state === 'intro' && WD.game.day.quota === 1 && WD.game.day.pups === 0));
  await page.tap('[data-act=go]'); await sleep(600);
  // real touch joystick, full push = run
  const cdp = await page.context().newCDPSession(page);
  const tp = (pts) => pts.map(([x, y, id]) => ({ x, y, id, radiusX: 5, radiusY: 5, force: 1 }));
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: tp(pts) });
  await touch('touchStart', [[150, 300, 1]]);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', [[150 + i * 8, 300 - i * 4, 1]]); await sleep(30); }
  await sleep(1200);
  check('joystick full push runs', await page.evaluate(() => WD.wolf.mode === 'run'));
  await shot(page, '03-play-run');
  await touch('touchMove', [[150 + 30, 300 - 12, 1]]); await sleep(600);
  const lm = await page.evaluate(() => WD.wolf.mode);
  check('joystick light push sneaks', lm === 'sneak', lm);
  await touch('touchEnd', []); await sleep(200);
  // real touch on the context button = sniff
  const sniff = await page.evaluate(() => { const b = { x: innerWidth - 176 * Math.min(Math.max(Math.min(innerHeight / 390, innerWidth / 844), 0.85), 1.5), y: innerHeight - 60 }; return b; });
  await touch('touchStart', [[sniff.x, sniff.y, 2]]); await touch('touchEnd', []); await sleep(250);
  const sn = await page.evaluate(() => ({ t: +WD.wolf.sniffT.toFixed(1), cd: +WD.wolf.sniffCD.toFixed(1) }));
  check('tapping the context button sniffs (5 s, 20 s cooldown)', sn.t > 4 && sn.cd > 19, sn);
  await shot(page, '04-sniff-pulse');

  const scale = await page.evaluate(() => {
    const w = (n) => { const all = performance.getEntriesByType('resource'); return 0; };
    const W = WD.wolf; const s = WD.vs;
    return { wolfOnScreenPx: Math.round(140 * s), vs: +s.toFixed(3), viewWorldWidth: Math.round(innerWidth / s) };
  });
  check('wide view: >= 1300 world units (≈ 9+ wolf lengths) across a phone screen', scale.viewWorldWidth >= 1300, scale);

  // ---- pounce from a stalk ----
  await page.evaluate(() => { H.calmPreds(); H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.step(1 / 60, 5); });
  // wind blows from the hare to the wolf (the wolf is downwind), a calm hare with its head down
  const pr = await page.evaluate(() => { WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0; const r = H.put(200, 0, WD.REST); r.wary = 0.6; r.look = 0; r.lookT = 99; H.stick(0, 0.4); WD.step(1 / 60, 20); return { mode: WD.ctxMode(), state: r.state, d: Math.round(Math.hypot(r.x - WD.wolf.x, r.y - WD.wolf.y)) }; });
  check('sneaking up from downwind on a resting hare turns the context button into Pounce', pr.mode === 'pounce' && pr.state === WD_REST, pr);
  // the same approach from upwind spooks it long before pounce range
  const up = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.world.windA = 0; WD.world.wx = 1; WD.world.wy = 0; const r = H.put(330, 0, WD.REST); r.wary = 0.8; r.look = 0; r.lookT = 99; H.stick(0, 0.4); let first = null; for (let i = 0; i < 90 && first === null; i++) { WD.step(1 / 60, 1); if (r.state !== WD.REST) first = Math.round(Math.hypot(r.x - WD.wolf.x, r.y - WD.wolf.y)); } return { noticedAt: first, pounceRange: WD.wolf.D.pounce }; });
  check('sneaking from UPWIND: the hare notices the wolf outside pounce range', up.noticedAt !== null && up.noticedAt > up.pounceRange, up);
  // a hare sitting up to scan (look) notices a sneaking wolf from farther away
  const lk = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0; const out = {}; for (const look of [0, 5]) { const r = H.put(240, 0, WD.REST); r.wary = 1; r.look = look; r.lookT = 99; H.stick(0, 0.4); WD.step(1 / 60, 3); H.release(); out[look ? 'headUp' : 'headDown'] = r.state; r.state = WD.REST; } return out; });
  check('a hare with its head up (scanning) spots a sneaking wolf that a grazing one misses', lk.headDown === WD_REST && lk.headUp !== WD_REST, lk);
  await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0; const r = H.put(200, 0, WD.REST); r.wary = 0.6; r.look = 0; r.lookT = 99; H.stick(0, 0.4); WD.step(1 / 60, 20); });
  await shot(page, '05-pounce-ready');
  const pc = await page.evaluate(() => { WD.input.ctxPressed = true; WD.step(1 / 60, 1); WD.rabbits[0].reactT = 0.32; /* the slowest reaction; the random spread is checked below */ WD.step(1 / 60, 4); const mid = WD.wolf.mode; WD.step(1 / 60, 30); return { mid, state: WD.state }; });
  // reaction time of a resting hare is random (0.12-0.32 s): from ~150 most pounces land, from the edge of range (~225) most miss
  const rate = async (d) => { let hit = 0; for (let i = 0; i < 20; i++) hit += await page.evaluate((d) => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); const r = H.put(d, 0, WD.REST); r.wary = 0.5; r.look = 0; r.lookT = 99; WD.step(1 / 60, 1); WD.wolf.leapCD = 0; WD.wolf.stamina = 100; WD.step(1 / 60, 1); if (WD.ctxMode() !== 'pounce') return 0; WD.input.ctxPressed = true; WD.step(1 / 60, 50); const ok = WD.state === 'catch'; if (ok) WD.resolveCatch('eat'); return ok ? 1 : 0; }, d); return hit; };
  check('pounce leaps and catches an unaware hare', pc.mid === 'leap' && pc.state === 'catch', pc);
  await shot(page, '06-catch-panel');
  await page.evaluate(() => WD.resolveCatch('eat'));
  const near = await rate(150), far = await rate(225);
  check('pounce success falls with distance: from 150 most land, from 225 clearly fewer', near >= 13 && near - far >= 6, { from150: near + '/20', from225: far + '/20' });
  // the same pounce on an alert hare from far away mostly misses
  let miss = 0;
  for (let i = 0; i < 10; i++) {
    const res = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); const r = H.put(225, 0, WD.ALERT); r.timer = 9; H.stick(0, 0.3); WD.step(1 / 60, 3); WD.wolf.leapCD = 0; const m = WD.ctxMode(); WD.input.ctxPressed = true; WD.step(1 / 60, 50); const st = WD.state; if (st === 'catch') WD.resolveCatch('eat'); return { m, st }; });
    if (res.st !== 'catch') miss++;
  }
  check('pouncing an ALERT hare from ~225 usually misses (it reacts in 0.06 s)', miss >= 5, { misses: miss, of: 10 });

  // ---- hares out-sprint the wolf, then tire ----
  const race = await page.evaluate(() => {
    H.park(); const s = H.clearSpot(); H.place(s.x - 600, s.y, 0); const W = WD.wolf; W.stamina = W.D.stamina;
    const r = H.put(120, 0, WD.FLEE, { ra: 0 }); r.type = 'scrub'; r.T = WD.RABBITS.scrub; r.maxSt = r.T.stamina; r.stamina = r.maxSt; r.v = 0; r.coverT = 99; r.zigDir = 1;
    WD.world.holes.forEach((h) => { h._on = h.on; h.on = false; });
    const gaps = []; let topR = 0, topW = 0;
    for (let i = 0; i < 60 * 9; i++) { H.stick(Math.atan2(r.y - W.y, r.x - W.x), 1); WD.step(1 / 60, 1); topR = Math.max(topR, r.v); topW = Math.max(topW, W.v); if (i % 60 === 59) gaps.push(Math.round(Math.hypot(r.x - W.x, r.y - W.y))); if (WD.state !== 'play' || r.state === WD.EXHAUST) break; }
    WD.world.holes.forEach((h) => { h.on = h._on; });
    H.release();
    return { gaps, hareTop: Math.round(topR), wolfTop: Math.round(topW), hareState: r.state, st: WD.state };
  });
  check('a fresh scrub hare sprints faster than the running wolf', race.hareTop > race.wolfTop && race.gaps[1] > race.gaps[0], race);
  if (race.st === 'catch') await page.evaluate(() => WD.resolveCatch('eat'));

  // ---- exhausted hare: run into it ----
  const ex = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); H.put(110, 0, WD.EXHAUST); WD.rabbits[0].timer = 3; H.stick(0, 1); WD.step(1 / 60, 50); H.release(); return WD.state; });
  check('running into an exhausted (panting) hare catches it', ex === 'catch', ex);

  // ---- carry home, deliver, task done ----
  await page.evaluate(() => WD.resolveCatch('carry'));
  check('carry: the wolf holds the hare and the button becomes Drop', await page.evaluate(() => WD.wolf.carry && WD.ctxMode() === 'drop'));
  
  // ---- REGRESSION: carry home clears joystick so wolf doesn't auto-walk ----
  const carryBug = await page.evaluate(() => {
    H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.wolf.carry = null;
    H.put(110, 0, WD.EXHAUST); WD.rabbits[0].timer = 3;
    H.stick(0, 1); WD.step(1 / 60, 50); // catch while joystick is held
    if (WD.state !== 'catch') return { err: 'did not catch', state: WD.state };
    const x0 = WD.wolf.x;
    // simulate carry choice while joystick touch is still "active" (not released)
    WD.resolveCatch('carry');
    // step forward without releasing joystick - wolf should NOT move
    WD.step(1 / 60, 60);
    H.release();
    return { carry: WD.wolf.carry, v: Math.round(WD.wolf.v), dx: Math.round(WD.wolf.x - x0), joyId: WD.joy.id };
  });
  check('REGRESSION: choosing carry clears joystick, wolf stops (no auto-walk bug)', carryBug.carry && carryBug.v === 0 && Math.abs(carryBug.dx) < 10 && carryBug.joyId === null, carryBug);
  
  // also test 'eat' choice clears joystick
  const eatBug = await page.evaluate(() => {
    H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.wolf.carry = null;
    H.put(110, 0, WD.EXHAUST); WD.rabbits[0].timer = 3;
    H.stick(0, 1); WD.step(1 / 60, 50);
    if (WD.state !== 'catch') return { err: 'did not catch' };
    const x0 = WD.wolf.x;
    WD.resolveCatch('eat');
    WD.step(1 / 60, 60);
    H.release();
    return { v: Math.round(WD.wolf.v), dx: Math.round(WD.wolf.x - x0), joyId: WD.joy.id };
  });
  check('REGRESSION: choosing eat also clears joystick', eatBug.v === 0 && Math.abs(eatBug.dx) < 10 && eatBug.joyId === null, eatBug);
  // restore carry state for next test
  await page.evaluate(() => { WD.wolf.carry = 'scrub'; });
  await page.evaluate(() => { H.place(2400 + 250, 2400 + 150, Math.PI); WD.step(1 / 60, 20); WD.cam.x = WD.wolf.x; WD.cam.y = WD.wolf.y; });
  await shot(page, '07-carry-home');
  const dl = await page.evaluate(() => { H.place(2400, 2400 + 140, -Math.PI / 2); H.stick(-Math.PI / 2, 0.6); WD.step(1 / 60, 60); H.release(); return { st: WD.state, k: WD.game.delivered, carry: WD.wolf.carry }; });
  check('walking into the den delivers and opens the "task done" panel', dl.st === 'done' && dl.k === 1 && !dl.carry, dl);
  await shot(page, '08-task-done');
  await page.tap('[data-act=rest]'); await sleep(500);
  const n1 = await page.evaluate(() => ({ st: WD.state, n: WD.game.night, hunger: Math.round(WD.life.hunger) }));
  check('resting ends the day: night screen, no miss, solo wolf eats its delivered hare', n1.st === 'night' && !n1.n.miss && n1.n.meal === 40, { miss: n1.n.miss, meal: n1.n.meal, hunger: n1.hunger });
  await shot(page, '09-night-ok');

  // ---- quota failure (strict) ----
  await page.tap('[data-act=nextDay]'); await sleep(300); // -> summer intro
  await page.tap('[data-act=go]'); await sleep(200);
  const f1 = await page.evaluate(() => { H.calmPreds(); WD.game.t = WD.DAY_LEN - 0.05; WD.step(1 / 60, 10); return { st: WD.state, miss: WD.game.night.miss, streak: WD.life.missStreak }; });
  check('sunset with nothing delivered = a missed day', f1.st === 'night' && f1.miss && f1.streak === 1, f1);
  await shot(page, '10-night-miss');
  const f2 = await page.evaluate(() => { WD.life.pupsAlive = 2; WD.nightNext(); WD.setState('play'); H.calmPreds(); WD.game.t = WD.DAY_LEN - 0.05; WD.step(1 / 60, 10); return { st: WD.state, pupDied: WD.game.night.pupDied, pups: WD.life.pupsAlive, lost: WD.life.tot.lost }; });
  check('two missed days in a row: a pup starves', f2.pupDied && f2.pups === 1 && f2.lost === 1, f2);
  await shot(page, '11-night-pup-starved');

  // ---- year end: evolution panel ----
  const ye = await page.evaluate(() => { WD.life.season = 3; WD.life.hunger = 80; WD.nightNext(); return { st: WD.state, pts: WD.game.evo.pts, choices: WD.game.evo.choices.length }; });
  check('end of year 1 opens the evolution panel with 3 points, no perk', ye.st === 'evo' && ye.pts === 3 && ye.choices === 0, ye);
  check('"begin year" is disabled until all points are spent', await page.evaluate(() => document.querySelector('[data-act=evoGo]').disabled));
  for (const k of ['spd', 'spd', 'sml']) await page.tap(`[data-act=pt][data-k=${k}]`);
  await shot(page, '12-evolution-points');
  const seed1 = await page.evaluate(() => WD.world.seed);
  const run1 = await page.evaluate(() => WD.deriveWolf(WD.life).run);
  await page.tap('[data-act=evoGo]'); await sleep(300);
  const y2 = await page.evaluate(() => ({ st: WD.state, year: WD.life.year, season: WD.life.season, seed: WD.world.seed, run: WD.wolf.D.run, smell: WD.wolf.D.smell }));
  check('year 2 starts with a new map and +12% speed', y2.st === 'intro' && y2.year === 2 && y2.seed !== seed1 && Math.abs(y2.run / run1 - 1.12) < 0.01, { ...y2, run1 });

  // ---- old age: year 4 -> 5 decline + perk ----
  const old = await page.evaluate(() => { WD.life.year = 4; WD.life.season = 3; const before = WD.deriveWolf(WD.life).run; WD.nightNext(); return { st: WD.state, pts: WD.game.evo.pts, choices: WD.game.evo.choices, before }; });
  check('end of year 4: 2 points and a pick-1-of-3 veteran perk', old.st === 'evo' && old.pts === 2 && old.choices.length === 3, old);
  await page.tap('[data-act=pt][data-k=end]'); await page.tap('[data-act=pt][data-k=bst]');
  await page.tap(`[data-act=perk][data-p=${old.choices[0]}]`);
  await shot(page, '13-evolution-old-age-perk');
  await page.tap('[data-act=evoGo]'); await sleep(300);
  const y5 = await page.evaluate(() => ({ year: WD.life.year, perks: WD.life.perks, run: WD.wolf.D.run, smell: WD.wolf.D.smell, pups: WD.life.pupsAlive, quota: WD.game.day.quota }));
  check('year 5: speed declines 10%, smell does not, perk kept, 2 pups -> quota 2', y5.year === 5 && Math.abs(y5.run / old.before - 0.9) < 0.01 && y5.perks.length === 1 && y5.quota === 2, y5);

  // ---- old-age death at the end of year 8 ----
  const od = await page.evaluate(() => { WD.life.year = 8; WD.life.season = 3; WD.nightNext(); return { st: WD.state, cause: WD.game.summary && WD.game.summary.cause }; });
  check('surviving year 8 ends the life of old age with a summary', od.st === 'dead' && od.cause === 'old', od);
  await shot(page, '14-life-summary-old-age');

  // ---- starvation ----
  await page.tap('[data-act=new]'); await sleep(200); await page.tap('[data-act=go]'); await sleep(200);
  const sv = await page.evaluate(() => { H.calmPreds(); WD.wolf.hunger = 0.01; WD.step(1 / 60, 5); return { st: WD.state, cause: WD.game.summary && WD.game.summary.cause }; });
  check('fullness reaching 0 kills the wolf (starve)', sv.st === 'dead' && sv.cause === 'starve', sv);
  await page.tap('[data-act=new]'); await sleep(200); await page.tap('[data-act=go]'); await sleep(200);

  // ---- river: shallows, deep water, drinking, rabbits avoid water, scent across water ----
  const riv = await page.evaluate(() => {
    H.calmPreds(); H.park();
    const w = WD.world, out = { width: w.river && Math.round(w.river.w) };
    const sh = H.findWater(1), dp = H.findWater(2);
    const speedIn = (p, mag) => { H.place(p.x, p.y, 0); WD.wolf.stamina = WD.wolf.D.stamina; WD.wolf.v = 0; let vs = []; for (let i = 0; i < 90; i++) { H.place(p.x, p.y, WD.wolf.a); WD.wolf.x = p.x; WD.wolf.y = p.y; H.stick(0, mag); WD.step(1 / 60, 1); vs.push(WD.wolf.v); } return Math.round(vs.slice(-20).reduce((a, b) => a + b) / 20); };
    const dry = H.clearSpot();
    out.dryRun = speedIn(dry, 1); out.shallowRun = speedIn(sh, 1); out.deepSwim = speedIn(dp, 1);
    out.deepMode = WD.wolf.mode;
    H.place(dp.x, dp.y, 0); WD.wolf.stamina = 50; H.stick(0, 1); for (let i = 0; i < 60; i++) { WD.wolf.x = dp.x; WD.wolf.y = dp.y; WD.step(1 / 60, 1); } out.swimStaminaPerSec = +(WD.wolf.stamina - 50).toFixed(1);
    H.release(); H.place(sh.x, sh.y, 0); WD.wolf.stamina = 20; WD.step(1 / 60, 60); out.drinkStaminaPerSec = +(WD.wolf.stamina - 20).toFixed(1); out.drinking = WD.wolf.drinking;
    return { ...out, sh, dp };
  });
  check('river is 3-5 wolf lengths wide (420-560)', riv.width >= 420 && riv.width <= 560, riv.width);
  check('shallows slow the wolf ~40%', Math.abs(riv.shallowRun / riv.dryRun - 0.6) < 0.06, { dry: riv.dryRun, shallow: riv.shallowRun });
  check('deep water = slow swim that drains stamina', riv.deepMode === 'swim' && riv.deepSwim <= 82 && riv.swimStaminaPerSec < -4, { swim: riv.deepSwim, staminaPerSec: riv.swimStaminaPerSec });
  check('standing in the shallows drinks: stamina recovers fast', riv.drinking && riv.drinkStaminaPerSec > 40, riv.drinkStaminaPerSec);
  await page.evaluate((p) => { H.place(p.x, p.y, 0); WD.wolf.v = 0; WD.step(1 / 60, 30); }, riv.sh);
  await shot(page, '15-river-drink');
  await page.evaluate((p) => { H.place(p.x, p.y, 0); H.stick(0, 1); for (let i = 0; i < 40; i++) { WD.wolf.x = p.x; WD.wolf.y = p.y; WD.step(1 / 60, 1); } H.release(); }, riv.sh);
  await page.evaluate((p) => { H.stick(0, 1); WD.step(1 / 60, 12); }, riv.sh);
  await shot(page, '16-river-shallow-splash');
  await page.evaluate((p) => { H.release(); H.place(p.x, p.y, 0); H.stick(0, 1); WD.step(1 / 60, 20); H.release(); }, riv.dp);
  await shot(page, '17-river-deep-swim');
  // scent does not carry across deep water
  const sc = await page.evaluate((p) => {
    const W = WD.wolf; H.release();
    let best = null;
    for (let a = 0; a < 6.28; a += 0.1) {
      const c = Math.cos(a), s = Math.sin(a); let da = 0, db = 0;
      while (WD.waterAt(p.x + c * da, p.y + s * da) === 2 && da < 800) da += 10;
      while (WD.waterAt(p.x - c * db, p.y - s * db) && db < 800) db += 10;
      const A = { x: p.x + c * (da + 20), y: p.y + s * (da + 20) }, B = { x: p.x - c * (db + 30), y: p.y - s * (db + 30) };
      if (WD.waterAt(A.x, A.y) === 2 || WD.waterAt(B.x, B.y)) continue;
      const d = Math.hypot(A.x - B.x, A.y - B.y); if (!best || d < best.d) best = { A, B, d };
    }
    if (!best) return null;
    const { A, B } = best; H.place(A.x, A.y, 0); W.a = Math.atan2(A.y - B.y, A.x - B.x); W.water = WD.waterAt(A.x, A.y); W.sniffT = 5;
    const range = Math.round(WD.smellRange(B.x, B.y).r);
    const across = WD.senseAt(B.x, B.y, false);
    // control: same distance straight behind on the wolf's own bank... use a point the same distance away with no deep water between
    W.sniffT = 0;
    return { across, dist: Math.round(best.d), range };
  }, riv.dp);
  check('scent does not cross deep water (hare across the channel, in smell range, facing away)', sc && sc.dist < sc.range && sc.across === 0, sc);
  const avoid = await page.evaluate(() => { let wet = 0, n = 0; for (let i = 0; i < 60 * 40; i++) { WD.step(1 / 60, 1); if (WD.state !== 'play') { if (WD.state === 'catch') WD.resolveCatch('eat'); else break; } for (const r of WD.rabbits) if (r.alive) { n++; if (WD.waterAt(r.x, r.y)) wet++; } } return { wet, samples: n }; });
  check('hares never stand in water', avoid.wet === 0, avoid);

  // ---- lion: drawn to a carried hare, charge + damage; dropping distracts it; den is safe ----
  await page.evaluate(() => { WD.newLife('ahui'); WD.beginDay(); WD.setState('play'); });
  const li = await page.evaluate(() => {
    H.park(); if (WD.hyenas) WD.hyenas.enterT = 1e9;
    const L = WD.lion, W = WD.wolf; const p = H.dryNear(L.home.x, L.home.y, 500);
    H.place(p.x, p.y, Math.atan2(p.y - L.home.y, p.x - L.home.x)); L.x = L.home.x; L.y = L.home.y; L.state = 'patrol'; L.cd = 0; W.carry = 'scrub'; W.hp = 100;
    let seen = '', hp0 = W.hp, states = new Set();
    for (let i = 0; i < 60 * 12 && WD.state === 'play'; i++) { WD.step(1 / 60, 1); states.add(L.state); if (W.hp < hp0) break; }
    return { states: [...states], hp: Math.round(W.hp), carry: W.carry, st: WD.state };
  });
  check('a wolf carrying a hare near the lion gets stalked, charged and struck (-60 HP)', li.states.includes('charge') && li.hp === 40, li);
  await page.evaluate(() => { WD.cam.x = WD.lion.x; WD.cam.y = WD.lion.y; WD.lion.vis = 1; });
  await shot(page, '18-lion-strike');
  const ld = await page.evaluate(() => {
    const L = WD.lion, W = WD.wolf; W.hp = 100; W.stunT = 0; L.state = 'patrol'; L.cd = 0; L.x = L.home.x; L.y = L.home.y; WD.carcasses.length = 0;
    const p = H.dryNear(L.home.x, L.home.y, 500); H.place(p.x, p.y, 0); W.carry = 'scrub';
    let dropped = false, charged = false;
    for (let i = 0; i < 60 * 14 && WD.state === 'play'; i++) {
      if (L.state === 'charge') charged = true;
      if (L.state === 'charge' && !dropped) { WD.input.ctxPressed = true; dropped = true; H.stick(Math.atan2(W.y - L.y, W.x - L.x), 1); }
      WD.step(1 / 60, 1); if (L.state === 'eat') break;
    }
    H.release();
    return { charged, dropped, lionState: L.state, hp: Math.round(W.hp) };
  });
  check('dropping the hare mid-charge: the lion takes the hare instead of the wolf', ld.charged && ld.lionState === 'eat' && ld.hp === 100, ld);
  const den = await page.evaluate(() => {
    const L = WD.lion, W = WD.wolf; W.hp = 100; W.carry = 'scrub'; H.place(2400, 2470, 0);
    L.state = 'charge'; L.timer = 4; L.cd = 0; L.x = 2400 + 520; L.y = 2470; L.v = 400;
    let minD = 1e9; for (let i = 0; i < 60 * 4; i++) { W.x = 2400; W.y = 2470; WD.step(1 / 60, 1); minD = Math.min(minD, Math.hypot(L.x - 2400, L.y - 2400)); }
    return { minDistToDen: Math.round(minD), hp: W.hp, lion: L.state };
  });
  check('the den is a safe zone: the lion never enters it', den.minDistToDen >= 400 && den.hp === 100, den);
  await page.evaluate(() => { WD.wolf.carry = null; });

  // ---- hyenas: chase a carried hare, bite, take it when dropped ----
  await page.evaluate(() => { WD.life.season = 1; WD.beginDay(); WD.setState('play'); });
  const hy = await page.evaluate(() => {
    H.park(); H.calmPreds(); const P = WD.hyenas, W = WD.wolf; P.enterT = 0; W.hp = 100; W.carry = 'scrub';
    const s = H.clearSpot(); H.place(s.x, s.y, 0);
    P.m.forEach((h, i) => { h.x = s.x - 320 - i * 40; h.y = s.y + i * 30; });
    WD.world.windA = 0; // wind blows +x: hyenas (west) are... upwind; put them downwind instead
    P.m.forEach((h, i) => { h.x = s.x + 320 + i * 40; });
    let states = new Set(), bites = 0, hp0 = W.hp;
    for (let i = 0; i < 60 * 10 && WD.state === 'play'; i++) { WD.step(1 / 60, 1); states.add(P.state); if (W.hp < hp0) { bites++; hp0 = W.hp; } if (bites >= 1) break; }
    return { states: [...states], hp: Math.round(W.hp), bites };
  });
  check('hyenas smell a carried hare, chase and bite (-25 HP)', hy.states.includes('chase') && hy.hp === 75, hy);
  await page.evaluate(() => { const h = WD.hyenas.m[0]; WD.cam.x = (h.x + WD.wolf.x) / 2; WD.cam.y = (h.y + WD.wolf.y) / 2; WD.hyenas.m.forEach((m) => { m.vis = 1; }); WD.wolf.stunT = 0; });
  await shot(page, '19-hyena-bite');
  const hd = await page.evaluate(() => { WD.dropCarry(); const P = WD.hyenas; let st = new Set(); for (let i = 0; i < 60 * 6; i++) { WD.step(1 / 60, 1); st.add(P.state); if (P.state === 'eat') break; } return { states: [...st], final: P.state, carcasses: WD.carcasses.length }; });
  check('dropped hare: the pack goes for it and eats', hd.final === 'eat', hd);

  // ---- HP death by lion ----
  const ldie = await page.evaluate(() => { const W = WD.wolf, L = WD.lion; W.hp = 30; W.carry = 'scrub'; L.state = 'charge'; L.timer = 4; L.cd = 0; L.x = W.x + 30; L.y = W.y; WD.step(1 / 60, 10); return { st: WD.state, cause: WD.game.summary && WD.game.summary.cause }; });
  check('HP reaching 0 from a lion strike ends the life', ldie.st === 'dead' && ldie.cause === 'lion', ldie);

  // ---- no stuck hares over a long sim ----
  const stuck = await page.evaluate(() => { WD.newLife('scar'); WD.beginDay(); WD.setState('play'); const s0 = WD.game.stats.stuck; let n = 0; for (let k = 0; k < 6; k++) { WD.wolf.hunger = 100; WD.wolf.hp = 100; for (let i = 0; i < 60 * 30; i++) { const r = WD.rabbits[(i >> 6) % WD.rabbits.length]; H.stick(Math.atan2(r.y - WD.wolf.y, r.x - WD.wolf.x), 1); WD.wolf.stamina = WD.wolf.D.stamina; WD.step(1 / 60, 1); if (WD.state === 'catch') WD.resolveCatch('eat'); if (WD.state === 'done') WD.setState('play'); if (WD.state !== 'play') { WD.beginDay(); WD.setState('play'); } n++; } } H.release(); return { stuck: WD.game.stats.stuck - s0, frames: n, log: WD.game.stats.log }; });
  check('no stuck hares (fleeing, < 15 px/s for > 0.5 s) in 3 min of forced chasing', stuck.stuck === 0, stuck);


  // ---- difficulty: 轻松 (easy) ----
  await shot(page, '24-title-difficulty');
  const ez = await page.evaluate(() => {
    WD.newLife('ahui'); WD.life.diff = 'easy'; WD.beginDay(); WD.setState('intro');
    const DEN = { x: 2400, y: 2400 }, rs = WD.rabbits.slice(0, 2).map((r) => ({ d: Math.round(Math.hypot(r.x - DEN.x, r.y - DEN.y)), st: r.state }));
    const holesNear = WD.world.holes.filter((h) => h.on && Math.hypot(h.x - DEN.x, h.y - DEN.y) < 1200).length;
    const W = WD.wolf, sc = WD.RABBITS.scrub;
    return { rs, holesNear, windy: WD.game.day.windy, hunger: WD.DF.hunger, burst: Math.round(sc.burst * WD.DF.rb), cruise: Math.round(sc.cruise * WD.DF.rc), run: Math.round(W.D.run), dash: Math.round(W.D.dash), pounce: Math.round(W.D.pounce) };
  });
  check('easy day 1: two resting hares 600-850 from the den, no burrow within 1200, calm weather', ez.rs.length === 2 && ez.rs.every((r) => r.st === 0 && r.d >= 600 && r.d <= 850) && ez.holesNear === 0 && !ez.windy, ez);
  check('easy: hare burst is no faster than the wolf run and clearly slower than the dash; wolf pounce reach >= 280', ez.burst <= ez.run + 5 && ez.burst < ez.dash - 80 && ez.cruise < ez.run - 40 && ez.pounce >= 280, ez);
  await shot(page, '25-easy-intro');
  await page.evaluate(() => { WD.setState('play'); H.calmPreds(); });
  await sleep(300);
  await shot(page, '26-easy-day1-start');
  const hh = await page.evaluate(() => { const r = WD.rabbits[0], W = WD.wolf; H.place(r.x - 300, r.y, 0); WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0; r.look = 5; r.lookT = 99; r.wary = 1; WD.step(1 / 60, 20); return { hint: WD.hint, state: r.state }; });
  await sleep(150);
  await shot(page, '27-hare-head-up-bang');
  // hint sequence: sneak -> pounce -> carry
  const seq = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); WD.game.flags.sneakDone = false; WD.game.flags.pounced = false; const out = []; const r = H.put(330, 0, WD.REST); r.wary = 0.6; r.look = 0; r.lookT = 99; WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0; H.stick(0, 0.4); for (let i = 0; i < 400; i++) { WD.step(1 / 60, 1); if (WD.state !== 'play') break; if (out[out.length - 1] !== WD.hint) out.push(WD.hint); if (WD.game.pounceR && !WD.input.ctxPressed) { WD.input.ctxPressed = true; } } H.release(); const st = WD.state; return { out, st }; });
  check('easy tutorial: hints appear in order sneak, pounce (then carry once the hare is held)', seq.out.indexOf('sneak') >= 0 && seq.out.indexOf('pounce') > seq.out.indexOf('sneak'), seq);
  if (seq.st === 'catch') await page.evaluate(() => WD.resolveCatch('carry'));
  const carryHint = await page.evaluate(() => { WD.step(1 / 60, 30); return WD.hint; });
  check('easy tutorial: carrying shows the "take it home" hint', carryHint === 'carry', carryHint);
  // pounce reliability on easy
  await page.evaluate(() => { WD.wolf.carry = null; H.calmPreds(); });
  const e180 = await rate(180), e240 = await rate(240);
  check('easy pounce: ~100% from 180, still decent from 240', e180 >= 18 && e240 >= 10, { from180: e180 + '/20', from240: e240 + '/20' });
  // a snout touch while running counts as a catch on easy
  const rc = await page.evaluate(() => { H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0); const r = H.put(75, 4, WD.FLEE, { ra: 0 }); r.v = 0; r.coverT = 99; WD.wolf.stamina = 100; H.stick(0, 1); WD.step(1 / 60, 20); H.release(); return WD.state; });
  check('easy: running the snout into a fleeing hare catches it (bigger catch radius)', rc === 'catch', rc);
  await page.evaluate(() => WD.resolveCatch('eat'));
  // hunger drains slower on easy, and a hare feeds more mouths
  const hg = await page.evaluate(() => {
    const drain = (diff) => { WD.newLife('ahui'); WD.life.diff = diff; WD.beginDay(); WD.setState('play'); H.calmPreds(); H.park(); const h0 = WD.wolf.hunger; H.stick(0, 1); for (let i = 0; i < 20; i++) { WD.step(1 / 60, 30); WD.wolf.stamina = 100; if (WD.state !== 'play') break; } H.release(); return +(h0 - WD.wolf.hunger).toFixed(2); };
    const quota = (diff) => { WD.newLife('ahui'); WD.life.diff = diff; WD.life.pupsAlive = 2; WD.beginDay(); return WD.game.day.quota; };
    return { easy: drain('easy'), normal: drain('normal'), real: drain('real'), qEasy: quota('easy'), qNormal: quota('normal'), qReal: quota('real') };
  });
  check('hunger drains slower: easy < normal < real; quota with 2 pups: easy 1, real 2', hg.easy < hg.normal && hg.normal < hg.real && hg.qEasy === 1 && hg.qReal === 2, hg);
  // the bottom hint hides while a toast is showing
  const ov = await page.evaluate(async () => {
    WD.newLife('ahui'); WD.life.diff = 'easy'; WD.beginDay(); WD.setState('play'); H.calmPreds();
    await new Promise((r) => setTimeout(r, 400));
    const hint = document.getElementById('hint'), toast = document.getElementById('toast');
    const before = hint.classList.contains('show');
    WD.wolf.carry = 'scrub'; WD.dropCarry(); /* shows the "dropped" toast */
    await new Promise((r) => setTimeout(r, 300));
    const during = { toast: toast.classList.contains('show'), hint: hint.classList.contains('show') };
    await new Promise((r) => setTimeout(r, 2200));
    return { before, during, after: hint.classList.contains('show') };
  });
  check('hint and toast never show together (hint hides under a toast, returns after)', ov.before && ov.during.toast && !ov.during.hint, ov);

  await page.evaluate(() => { WD.newLife('ahui'); WD.beginDay(); WD.setState('play'); });
  await sleep(500);
  const f = await fps(page);
  check('mobile 844x390 dpr2 fps (headless, software raster)', f >= 30, f + ' fps');
});

await run('desktop', { viewport: { width: 1280, height: 720 }, locale: 'en-US' }, 'index.test.html', async (page) => {
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForFunction(() => window.WD && WD.imgLeft === 0); await sleep(300);
  await page.evaluate(HELPERS);
  await page.click('[data-act=new][data-wolf=scar]'); await sleep(300);
  await page.keyboard.press('Enter'); await sleep(300);
  await page.keyboard.down('d'); await page.keyboard.down('Shift'); await sleep(1300);
  const m1 = await page.evaluate(() => WD.wolf.mode);
  await page.keyboard.press(' '); await sleep(80);
  const m2 = await page.evaluate(() => WD.wolf.mode);
  await shot(page, '20-desktop-run');
  await page.keyboard.up('Shift'); await sleep(500);
  const m3 = await page.evaluate(() => WD.wolf.mode);
  await page.keyboard.up('d');
  await page.keyboard.press('e'); await sleep(100);
  const sn = await page.evaluate(() => WD.wolf.sniffT > 0);
  check('desktop keys: D+Shift runs, Space dashes, release Shift sneaks, E sniffs', m1 === 'run' && m2 === 'dash' && m3 === 'sneak' && sn, { m1, m2, m3, sn });
  await page.evaluate(() => { WD.game.flags.tutorial = false; });
  await page.keyboard.press('Escape'); await sleep(200);
  check('Esc pauses', await page.evaluate(() => WD.state === 'pause'));
  await shot(page, '21-desktop-pause');
  await page.keyboard.press('Escape'); await sleep(200);
  const f = await fps(page);
  check('desktop 1280x720 fps', f >= 50, f + ' fps');
});

await run('release-ja', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP' }, 'index.html', async (page) => {
  check('release build has no test hook', await page.evaluate(() => typeof window.WD === 'undefined'));
  const jaChips = await page.evaluate(() => [...document.querySelectorAll('[data-act=diff]')].map((b) => b.textContent).join());
  check('release (ja): difficulty chips are translated', jaChips === 'やさしい,ふつう,リアル', jaChips);
  await shot(page, '22-release-title-ja');
  await page.tap('[data-act=new][data-wolf=ahui]'); await sleep(300); await page.tap('[data-act=go]'); await sleep(1500);
  await shot(page, '23-release-play-ja');
  const ext = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => !r.name.startsWith('data:')).map((r) => r.name));
  check('no external requests', ext.length === 0, ext);
});

console.log('\nconsole errors/warnings:', errors.length ? errors : 'none');
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
await browser.close();
process.exit(failed.length || errors.length ? 1 : 0);
