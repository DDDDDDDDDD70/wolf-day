// v2 balance bot: plays every day headlessly via WD.step, but only knows what the wolf senses
// (seen rabbits = exact, smelled = jittered scent spot, otherwise explores). Also reports stuck rabbits and jukes.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:8765/index.test.html');
const N = +(process.env.N || 10), only = process.env.WOLF;
const res = await page.evaluate(([N, only]) => {
  const out = [];
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const wolfId of only ? [only] : ['scar', 'ahui']) for (let d = 0; d < 5; d++) for (let trial = 0; trial < N; trial++) {
    WD.startDay(wolfId, d);
    const s0 = WD.game.stats.stuck, j0 = WD.game.stats.jukes;
    const G = WD.game, W = WD.wolf, J = WD.joy;
    let smR = null, smT = 0, ex = 0, sm = 0, ch = 0, catches = 0, frames = 0, stuckT = 0, detourT = 0, detourSide = 1, wpx = 0, wpy = 0, wpT = 0;
    J.id = 99; J.ox = 0; J.oy = 0; J.x = 0; J.y = 0;
    const R = 60;
    while (frames < 60 * 400) {
      const st = WD.state;
      if (st === 'catch') {
        const r = G.catchR, ok = !G.day.req || r.type === G.day.req;
        catches++; const choice = ok && (W.hunger > 50 || G.kept + 1 >= G.day.quota) ? 'keep' : 'eat';
        document.querySelector(`[data-act=${choice}]`)?.click();
        continue;
      }
      if (st !== 'play') break;
      let tx, ty, mag, wantDash = false;
      if (G.quotaDone) { tx = 3000; ty = 3080; mag = W.stamina > 20 ? 1 : 0.6; }
      else {
        let best = null, bd = 1e9;
        for (const r of WD.rabbits) {
          if (!r.alive || !r.sense || (r.sense === 1 && (r.state >= 2 || r._ban > G.t)) || (G.day.req && r.type !== G.day.req)) continue;
          const x = r.sense === 2 ? r.x : r.x + r.jx, y = r.sense === 2 ? r.y : r.y + r.jy;
          const dd = Math.hypot(x - W.x, y - W.y) * (r.sense === 2 ? 1 : 1.3);
          if (dd < bd) { bd = dd; best = r; }
        }
        if (best && best.sense === 2) {
          tx = best.x + Math.cos(best.a) * best.v * 0.3; ty = best.y + Math.sin(best.a) * best.v * 0.3;
          const fleeing = best.state >= 2;
          mag = (fleeing || bd < 190 || bd > 900) ? 1 : 0.55; ch++;
          wantDash = bd < 150 && (best.state === 3 || W.stamina > 40);
        } else if (best) { tx = best.x + best.jx; ty = best.y + best.jy; mag = 0.55; sm++; if (best !== smR) { smR = best; smT = 0; } if ((smT += 1 / 60) > 6) best._ban = G.t + 10; } // give up a scent that leads nowhere // follow the scent quietly
        else { // explore: trot to random waypoints around the den area
          wpT -= 1 / 60;
          if (wpT <= 0 || Math.hypot(wpx - W.x, wpy - W.y) < 80) { wpx = 3000 + (rand() - 0.5) * 3000; wpy = 3000 + (rand() - 0.5) * 3000; wpT = 8; }
          tx = wpx; ty = wpy; ex++; mag = W.stamina > 50 ? 1 : 0.55;
        }
      }
      let a = Math.atan2(ty - W.y, tx - W.x);
      if (mag >= 0.5 && W.v < 50 && W.mode !== 'idle') stuckT += 1 / 60; else stuckT = 0;
      if (stuckT > 0.25) { detourT = 0.7; detourSide = rand() < 0.5 ? 1 : -1; stuckT = 0; }
      if (detourT > 0) { detourT -= 1 / 60; a += detourSide * 1.4; }
      J.x = Math.cos(a) * R * mag; J.y = Math.sin(a) * R * mag;
      if (wantDash && W.dashCD <= 0) WD.input.dashPressed = true;
      WD.step(1 / 60, 1); frames++;
    }
    out.push({ wolf: wolfId, day: d + 1, result: WD.state, t: Math.round(G.t), hunger: Math.round(W.hunger), reason: G.failReason || '', stuck: G.stats.stuck - s0, jukes: G.stats.jukes - j0, sec: frames / 60, ex: Math.round(ex/60), sm: Math.round(sm/60), ch: Math.round(ch/60), catches, kept: G.kept, rabbits: WD.rabbits.length });
    J.id = null;
  }
  return out;
}, [N, only]);
const agg = {}; let stuck = 0, jukes = 0, sec = 0, rsec = 0;
for (const r of res) { (agg[r.wolf + ' d' + r.day] ||= []).push(r); stuck += r.stuck; jukes += r.jukes; sec += r.sec; rsec += r.sec * r.rabbits; }
for (const k in agg) { const a = agg[k], c = a.filter((x) => x.result === 'clear'); console.log(k, 'clears', c.length + '/' + a.length, '(' + Math.round(100 * c.length / a.length) + '%)', 'avg t', Math.round(a.reduce((s, x) => s + x.t, 0) / a.length), 'ex/sm/ch', ['ex','sm','ch','catches'].map((f) => (a.reduce((s, x) => s + x[f], 0) / a.length).toFixed(1)).join('/'), 'fails', a.filter((x) => x.result !== 'clear').map((x) => x.reason).join(',')); }
if (process.env.V) for (const r of res) console.log(JSON.stringify(r));
console.log(`simulated ${(sec / 60).toFixed(1)} game-min (${(rsec / 60).toFixed(0)} rabbit-min), stuck rabbits: ${stuck}, jukes: ${jukes}`);
console.log('stuck log:', JSON.stringify(await page.evaluate(() => WD.game.stats.log)));
console.log('pageerrors:', errs.length ? errs : 'none');
await browser.close();
