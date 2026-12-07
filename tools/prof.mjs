import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
await p.goto('http://127.0.0.1:8765/index.test.html'); await p.waitForFunction(() => window.WD && WD.imgLeft === 0);
await p.evaluate(() => WD.startDay('ahui', 2)); await p.waitForTimeout(500);
console.log(await p.evaluate(() => {
  const T = (f, n = 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(2); };
  return { renderWorld: T(renderWorld), renderHUD: T(renderHUD), drawGround: T(() => { groundTransform(); drawGround(); }), streams: T(() => { groundTransform(); drawStreams(); }), update: T(() => updatePlay(1 / 60)), dpr, cw: canvas.width, ch: canvas.height };
}));
await b.close();
