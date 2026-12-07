// Capture screenshots for PR: desktop 1280x720 and mobile portrait 390x844
import { chromium } from 'playwright-core';
const OUT = '/workspace/game/shots-pixel/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Helpers
const HELPERS = () => {
  window.H = {
    park() { const W = WD.wolf; let py = 300; while (WD.waterAt(300, py) || WD.waterAt(700, py)) py += 40; WD.rabbits.forEach((o, i) => { o.alive = true; o.x = 300 + i * 30; o.y = py; o.state = WD.REST; o.v = 0; o.vis = 0; o.scent = 0; o.reactT = 0; }); },
    calmPreds() { const L = WD.lion; L.x = L.home.x; L.y = L.home.y; L.state = 'rest'; L.timer = 999; L.cd = 999; if (WD.hyenas) WD.hyenas.enterT = 1e9; },
    put(dx, dy, state, o = {}) {
      const W = WD.wolf, r = WD.rabbits[0];
      Object.assign(r, { alive: true, x: W.x + dx, y: W.y + dy, state, v: 0, a: o.ra ?? 0, timer: 3, hole: null, cover: null, jukeCD: 9, reactT: 0, alarmed: false });
      r.stamina = state === WD.EXHAUST ? 0 : r.maxSt; return r;
    },
    clearSpot() {
      const w = WD.world, sol = [...w.rocks, ...w.trees, ...w.termites, ...w.logs];
      for (let i = 0; i < 6000; i++) { const x = 600 + Math.random() * 3600, y = 600 + Math.random() * 3600;
        if (Math.hypot(x - 2400, y - 2400) < 600 || Math.hypot(x - w.lionHome.x, y - w.lionHome.y) < 1200) continue;
        let ok = true; for (let k = -4; k <= 4 && ok; k++) for (let j = -4; j <= 4 && ok; j++) if (WD.waterAt(x + k * 60, y + j * 60)) ok = false;
        if (!ok || sol.some((o) => Math.hypot(o.x - x, o.y - y) < 230 + o.r)) continue;
        return { x, y }; }
      return null;
    },
    place(x, y, a = 0) { const W = WD.wolf; Object.assign(W, { x, y, a, v: 0, face: Math.cos(a) >= 0 ? 1 : -1, fs: Math.cos(a) >= 0 ? 1 : -1 }); WD.cam.x = x; WD.cam.y = y; },
    stick(a, mag) { const J = WD.joy; J.id = 77; J.ox = 0; J.oy = 0; J.x = Math.cos(a) * 60 * mag; J.y = Math.sin(a) * 60 * mag; },
    release() { WD.joy.id = null; },
  };
};

console.log('Capturing desktop screenshots (1280x720)...');
const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' });
const page1 = await ctx1.newPage();
await page1.goto('http://127.0.0.1:8765/index.test.html');
await page1.waitForFunction(() => window.WD && WD.imgLeft === 0);
await sleep(500);
await page1.evaluate(HELPERS);

// Title
await page1.screenshot({ path: OUT + 'desktop-01-title.png' });
console.log('  desktop-01-title.png');

// Start game
await page1.click('[data-act=new][data-wolf=ahui]');
await sleep(300);
await page1.click('[data-act=go]');
await sleep(500);
await page1.evaluate(() => { H.calmPreds(); });

// Mid-chase
await page1.evaluate(() => {
  H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0);
  const r = H.put(300, 20, WD.FLEE, { ra: 0 }); r.v = 350;
  WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0;
  H.stick(0, 1); WD.step(1/60, 30);
});
await page1.screenshot({ path: OUT + 'desktop-02-mid-chase.png' });
console.log('  desktop-02-mid-chase.png');

// Pounce moment
await page1.evaluate(() => {
  H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0);
  const r = H.put(180, 0, WD.REST);
  r.wary = 0.5; r.look = 0; r.lookT = 99;
  WD.world.windA = Math.PI; WD.world.wx = -1; WD.world.wy = 0;
  H.stick(0, 0.4); WD.step(1/60, 30);
  WD.input.ctxPressed = true; WD.step(1/60, 5);
  H.release();
});
await page1.screenshot({ path: OUT + 'desktop-03-pounce.png' });
console.log('  desktop-03-pounce.png');

// Catch panel
await page1.evaluate(() => {
  H.park(); const s = H.clearSpot(); H.place(s.x, s.y, 0);
  H.put(100, 0, WD.EXHAUST); WD.rabbits[0].timer = 3;
  H.stick(0, 1); WD.step(1/60, 50);
  H.release();
});
await sleep(100);
await page1.screenshot({ path: OUT + 'desktop-04-catch-panel.png' });
console.log('  desktop-04-catch-panel.png');

// Carrying home
await page1.evaluate(() => WD.resolveCatch('carry'));
await page1.evaluate(() => {
  H.place(2400 + 300, 2400 + 200, Math.PI);
  WD.step(1/60, 30);
});
await page1.screenshot({ path: OUT + 'desktop-05-carrying.png' });
console.log('  desktop-05-carrying.png');

// Den delivery
await page1.evaluate(() => {
  H.place(2400, 2400 + 120, -Math.PI/2);
  H.stick(-Math.PI/2, 0.6); WD.step(1/60, 50);
  H.release();
});
await sleep(100);
await page1.screenshot({ path: OUT + 'desktop-06-den-delivery.png' });
console.log('  desktop-06-den-delivery.png');

await ctx1.close();

// Mobile portrait (390x844)
console.log('\nCapturing mobile portrait screenshots (390x844)...');
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
const page2 = await ctx2.newPage();
await page2.goto('http://127.0.0.1:8765/index.test.html');
await page2.waitForFunction(() => window.WD && WD.imgLeft === 0);
await sleep(500);

// Title (shows rotate prompt in portrait)
await page2.screenshot({ path: OUT + 'mobile-01-title.png' });
console.log('  mobile-01-title.png (shows rotate prompt)');

await browser.close();
console.log('\nDone! Screenshots saved to ' + OUT);
