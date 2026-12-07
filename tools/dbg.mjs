import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await b.newPage({ viewport: { width: 844, height: 390 } });
await page.goto('http://127.0.0.1:8765/index.html');
console.log(await page.evaluate(() => {
  WD.startDay('ahui', 0);
  const W = WD.wolf, r = WD.rabbits[0], log = [];
  for (const o of WD.rabbits) if (o !== r) o.alive = false, o.respawnT = 999;
  r.x = W.x + 600; r.y = W.y; r.state = 0; r.v = 0; r.stamina = r.maxSt;
  WD.joy.id = 7; WD.joy.ox = 0; WD.joy.oy = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const a = Math.atan2(r.y - W.y, r.x - W.x), d = Math.hypot(r.x - W.x, r.y - W.y);
    const m = d > 260 && r.state === 0 ? 0.5 : 1; WD.joy.x = Math.cos(a) * 60 * m; WD.joy.y = Math.sin(a) * 60 * m;
    if (i % 30 === 0) log.push(`${(i/60).toFixed(1)} W(${W.x|0},${W.y|0}) v${W.v|0} ${W.mode} st${W.stamina|0} bush${!!W.inBush} str${W.inStream} | R(${r.x|0},${r.y|0}) v${r.v|0} s${r.state} st${r.stamina|0} d${d|0}`);
    WD.step(1 / 60, 1);
  }
  return log.join('\n');
}));
await b.close();
