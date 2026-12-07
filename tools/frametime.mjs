// Measure frame time during a 20-second chase
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('Measuring frame time during 20s chase...');
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:8765/index.test.html');
await page.waitForFunction(() => window.WD && WD.imgLeft === 0);
await sleep(500);

// Start game and set up chase
await page.evaluate(() => {
  WD.newLife('ahui');
  WD.life.diff = 'easy';
  WD.beginDay();
  WD.setState('play');
  
  // Calm predators
  const L = WD.lion;
  L.x = L.home.x; L.y = L.home.y; L.state = 'rest'; L.timer = 999; L.cd = 999;
  if (WD.hyenas) WD.hyenas.enterT = 1e9;
  
  // Park rabbits far away except one
  let py = 300; while (WD.waterAt(300, py) || WD.waterAt(700, py)) py += 40;
  WD.rabbits.forEach((o, i) => { o.alive = true; o.x = 300 + i * 30; o.y = py; o.state = WD.REST; o.v = 0; });
  
  // Place wolf in open area
  for (let i = 0; i < 6000; i++) {
    const x = 600 + Math.random() * 3600, y = 600 + Math.random() * 3600;
    if (Math.hypot(x - 2400, y - 2400) < 600) continue;
    let ok = true;
    for (let k = -4; k <= 4 && ok; k++) for (let j = -4; j <= 4 && ok; j++) if (WD.waterAt(x + k * 60, y + j * 60)) ok = false;
    if (!ok) continue;
    const W = WD.wolf;
    W.x = x; W.y = y; W.a = 0; W.v = 0;
    WD.cam.x = x; WD.cam.y = y;
    break;
  }
  
  // Set up fleeing rabbit
  const r = WD.rabbits[0];
  r.alive = true; r.x = WD.wolf.x + 400; r.y = WD.wolf.y; r.state = WD.FLEE;
  r.v = 350; r.a = 0; r.stamina = r.maxSt;
});

// Run for 20 seconds while measuring frame times
const result = await page.evaluate(() => new Promise(resolve => {
  const times = [];
  let lastTime = performance.now();
  let elapsed = 0;
  
  function frame(now) {
    const dt = now - lastTime;
    lastTime = now;
    times.push(dt);
    elapsed += dt;
    
    // Keep wolf chasing
    const W = WD.wolf, r = WD.rabbits[0];
    if (r.alive) {
      const a = Math.atan2(r.y - W.y, r.x - W.x);
      const J = WD.joy;
      J.id = 77; J.ox = 0; J.oy = 0;
      J.x = Math.cos(a) * 60; J.y = Math.sin(a) * 60;
    }
    
    if (elapsed >= 20000) {
      times.shift(); // remove first (warmup)
      times.sort((a, b) => a - b);
      const avg = times.reduce((s, t) => s + t, 0) / times.length;
      const p95 = times[Math.floor(times.length * 0.95)];
      const p99 = times[Math.floor(times.length * 0.99)];
      const min = times[0];
      const max = times[times.length - 1];
      resolve({ avg: avg.toFixed(2), p95: p95.toFixed(2), p99: p99.toFixed(2), min: min.toFixed(2), max: max.toFixed(2), samples: times.length });
    } else {
      requestAnimationFrame(frame);
    }
  }
  requestAnimationFrame(frame);
}));

console.log('Frame time results (20s chase):');
console.log('  Average:', result.avg, 'ms');
console.log('  P95:', result.p95, 'ms');
console.log('  P99:', result.p99, 'ms');
console.log('  Min:', result.min, 'ms');
console.log('  Max:', result.max, 'ms');
console.log('  Samples:', result.samples);
console.log('  Target FPS:', Math.round(1000 / parseFloat(result.avg)));

await browser.close();
