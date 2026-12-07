import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
await p.goto('http://127.0.0.1:8765/index.test.html'); await p.waitForFunction(() => window.WD && WD.imgLeft === 0);
await p.evaluate(() => WD.startDay('ahui', 2)); await p.waitForTimeout(500);
console.log(await p.evaluate(() => {
  const T = (f, n = 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(2); };
  const out = { full: T(renderWorld), items: drawList.length };
  const P = CanvasRenderingContext2D.prototype, di = P.drawImage, fl = P.fill, st = P.stroke;
  P.drawImage = function () {}; out.noDrawImage = T(renderWorld);
  P.fill = function () {}; P.stroke = function () {}; out.noPaintAtAll = T(renderWorld);
  P.drawImage = di; P.fill = fl; P.stroke = st;
  return out;
}));
await b.close();
