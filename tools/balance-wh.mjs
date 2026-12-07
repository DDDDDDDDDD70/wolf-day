// Balance bot for 荒野猎手: plays whole days in the test build using only what the player could perceive
// (hares it sees or smells, predators it sees or that are close enough to hear, the visible map). Usage:
//   node balance-wh.mjs [trialsPerWolf=20] [mode=day1|life]
import { chromium } from 'playwright-core';
const N = +(process.argv[2] || 20), MODE = process.argv[3] || 'day1', SKILL = process.argv[4] || 'decent', DIFF = process.env.DIFF || 'real', YEAR = +(process.argv[5] || 1), SEASON_I = +(process.argv[6] || 0), NOHY = process.argv[7] === 'nohy', EATB = +(process.argv[8] || 55);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await b.newContext({ viewport: { width: 844, height: 390 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://127.0.0.1:8765/index.test.html'); await page.waitForFunction(() => window.WD && WD.imgLeft === 0);

await page.evaluate(() => {
  const TAU = Math.PI * 2, ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  window.seedRandom = (s) => { Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // obstacles the wolf can see on the map (it hops low rocks and logs)
  function blocked(x, y) {
    const w = WD.world; if (WD.waterAt(x, y) === 2) return true;
    for (const o of w.trees) if (Math.hypot(o.x - x, o.y - y) < o.r + 30) return true;
    for (const o of w.termites) if (Math.hypot(o.x - x, o.y - y) < o.r + 30) return true;
    for (const o of w.rocks) if (o.r >= 30 && Math.hypot(o.x - x, o.y - y) < o.r + 30) return true;
    return false;
  }
  function steer(W, a) {
    let best = a, bs = -1e9;
    for (let k = 0; k < 13; k++) {
      const off = ((k + 1) >> 1) * (k & 1 ? 1 : -1) * 0.3, h = a + off; let run = 4;
      for (let i = 1; i <= 4; i++) if (blocked(W.x + Math.cos(h) * i * 40, W.y + Math.sin(h) * i * 40)) { run = i - 1; break; }
      const sc = run * 2 - Math.abs(off); if (run === 4 && k === 0) return h; if (sc > bs) { bs = sc; best = h; }
    }
    return best;
  }
  function acrossDeep(W, r) { for (let k = 1; k < 8; k++) if (WD.waterAt(W.x + (r.x - W.x) * k / 8, W.y + (r.y - W.y) * k / 8) === 2) return true; return false; }
  const CL = { on: false, nz: 0 };
  function stick(a, mag) { if (CL.on) { CL.nz = Math.max(-0.45, Math.min(0.45, CL.nz * 0.96 + (Math.random() - 0.5) * 0.3)); a += CL.nz; } const J = WD.joy; J.id = 77; J.ox = 0; J.oy = 0; J.x = Math.cos(a) * 60 * mag; J.y = Math.sin(a) * 60 * mag; }
  // perception: 2 = seen, 1 = smelled, 0 = unknown
  const perceive = (r) => r.sense; // the game's own perception result (seen 2 / smelled 1)
  window.playDay = function (opts = {}) {
    const W = WD.wolf, DEN = { x: 2400, y: 2400 }, B = { wp: null, tgt: null, lostT: 0, stuckT: 0, lx: W.x, ly: W.y };
    const st = { catches: { pounce: 0, exhaust: 0, dash: 0 }, drops: 0, hits: 0, pounces: 0, swim: 0, drank: 0 };
    CL.on = opts.skill === 'clumsy'; CL.nz = 0; let cap = { id: null, x: 0, y: 0, ctx: false, dash: false }; const queue = []; let firstCatch = null;
    let guard = 0; WD.game.stats = { stuck: 0, jukes: 0, log: [], catches: 0, catchHow: { pounce: 0, exhaust: 0, dash: 0 }, pounces: 0, escaped: 0, drops: 0, hops: 0, lionHunts: 0, hyenaHunts: 0 };
    while ((WD.state === 'play' || WD.state === 'done') && guard++ < 60 * 200) {
      if (WD.state === 'done') { // quota met: a hungry wolf keeps hunting for itself, a fed one rests
        if (W.hunger < 60 && WD.DAY_LEN - WD.game.t > 25) { WD.game.keepHunting = true; WD.setState('play'); } else break;
      }
      const decide = () => {
      const hy = WD.hyenas, preds = [WD.lion, ...(hy ? hy.m.map((h) => ({ x: h.x, y: h.y, state: hy.state })) : [])].filter((p) => Math.hypot(p.x - W.x, p.y - W.y) < 500 || WD.senseAt(p.x, p.y, false) === 2);
      const threat = preds.find((p) => ['stalk', 'charge', 'chase'].includes(p.state) && Math.hypot(p.x - W.x, p.y - W.y) < 320);
      WD.input.ctxPressed = false; WD.input.dashPressed = false;
      const dDen = Math.hypot(DEN.x - W.x, DEN.y - W.y);
      if (W.carry) {
        if (threat) { WD.input.ctxPressed = true; st.drops++; }
        const a = Math.atan2(DEN.y - W.y, DEN.x - W.x);
        stick(steer(W, a), W.stamina > 15 ? 1 : 0.6);
      } else {
        // pick the nearest perceived hare
        let best = null, bd = 1e9, bp = 0; // distance to a smelled hare is only roughly known (the wisp drifts)
        for (const r of WD.rabbits) { if (!r.alive) continue; const p = perceive(r); if (!p) continue; if (acrossDeep(W, r)) continue; /* not worth a swim */ const d = Math.hypot(r.x - W.x, r.y - W.y); if (d < bd) { bd = d; best = r; bp = p; } }
        if (best && best !== B.tgt && B.tgt && B.tgt.alive && perceive(B.tgt)) { best = B.tgt; bd = Math.hypot(best.x - W.x, best.y - W.y); bp = perceive(best); }
        // flee from a nearby predator that is coming at us
        const near = preds.find((p) => ['charge', 'chase', 'stalk'].includes(p.state) && Math.hypot(p.x - W.x, p.y - W.y) < 600);
        if (near) { stick(steer(W, Math.atan2(W.y - near.y, W.x - near.x)), 1); }
        else if (best) {
          B.tgt = best; const tx = bp === 2 ? best.x : best.x + best.jx, ty = bp === 2 ? best.y : best.y + best.jy; const a = Math.atan2(ty - W.y, tx - W.x);
          const s = bp === 2 ? best.state : null; // the hare's behaviour is only known when seen
          if (s === WD.EXHAUST) stick(steer(W, a), 1);
          else if (s === WD.FLEE) {
            if (bd > 700 || (W.stamina < 8 && bd > 200)) { B.tgt = null; stick(a, 0.5); }
            else { stick(steer(W, a), 1); if (bd < 160 && W.stamina > 30 && W.dashCD <= 0) WD.input.dashPressed = true; }
          } else {
            if (WD.ctxMode() === 'pounce' && (s !== WD.REST || bd < 190 || CL.on)) { WD.input.ctxPressed = true; st.pounces++; const pr = WD.game.pounceR; if (opts.log) opts.log.push({ st: pr.state, d: Math.round(Math.hypot(pr.x - W.x, pr.y - W.y)), up: +(((pr.x - W.x) * WD.world.wx + (pr.y - W.y) * WD.world.wy) / Math.hypot(pr.x - W.x, pr.y - W.y)).toFixed(2), bush: !!W.inBush, mode: W.mode, t: +WD.game.t.toFixed(1) }); }
            // stalk from downwind: aim for a point on the hare's downwind side, then close in (wind is shown on the HUD)
            const w = WD.world, P = { x: best.x + w.wx * 200, y: best.y + w.wy * 200 }, dP = Math.hypot(P.x - W.x, P.y - W.y);
            const freeze = opts.skill === 'skilled' && s === WD.REST && best.look > 0 && bd < 420;
            const goP = opts.skill === 'skilled' && s !== WD.ALERT && dP > 60 && bd > 210;
            const aa = goP ? Math.atan2(P.y - W.y, P.x - W.x) : a;
            if (freeze) WD.joy.id = null; else stick(steer(W, aa), CL.on ? (bd > 300 ? 1 : 0.55) : bd > 650 ? 1 : 0.5);
          }
        } else {
          B.tgt = null;
          while (!B.wp || Math.hypot(B.wp.x - W.x, B.wp.y - W.y) < 120 || B.stuckT > 2) {
            const a = Math.random() * TAU, d = 500 + Math.random() * 1300; B.stuckT = 0;
            B.wp = { x: Math.min(4400, Math.max(400, DEN.x + Math.cos(a) * d)), y: Math.min(4400, Math.max(400, DEN.y + Math.sin(a) * d)) };
            if (acrossDeep(W, B.wp) && Math.random() < 0.85) B.wp = null;
          }
          if (W.sniffCD <= 0 && WD.ctxMode() === 'sniff') WD.input.ctxPressed = true;
          const tired = W.stamina < 25;
          stick(steer(W, Math.atan2(B.wp.y - W.y, B.wp.x - W.x)), tired ? 0.5 : 1);
        }
      }
      };
      if (CL.on) { // a clumsy human: decides ~10x/s, acts 300 ms late, noisy aim
        if (guard % 6 === 1) { decide(); cap = { id: WD.joy.id, x: WD.joy.x, y: WD.joy.y, ctx: WD.input.ctxPressed, dash: WD.input.dashPressed }; } else cap = { ...cap, ctx: false, dash: false };
        queue.push(cap); const ap = queue.length > 18 ? queue.shift() : { id: null, x: 0, y: 0, ctx: false, dash: false };
        WD.joy.id = ap.id; WD.joy.x = ap.x; WD.joy.y = ap.y; WD.input.ctxPressed = ap.ctx; WD.input.dashPressed = ap.dash;
      } else decide();
      const hp = W.hp; WD.step(1 / 60, 1); if (W.mode === 'leap') B.lastLeap = +WD.game.t.toFixed(2);
      if (W.hp < hp) st.hits++;
      if (W.mode === 'swim') st.swim++;
      if (W.drinking) st.drank++;
      if (Math.hypot(W.x - B.lx, W.y - B.ly) < 0.3) B.stuckT += 1 / 60; else B.stuckT = 0; B.lx = W.x; B.ly = W.y;
      if (WD.state === 'catch') { const g = WD.game; if (firstCatch === null) firstCatch = +g.t.toFixed(1); if (opts.log) opts.log.push({ catch: W.mode, rs: g.catchR.state, t: +g.t.toFixed(2), lastLeap: B.lastLeap }); WD.resolveCatch(!g.quotaDone && W.hunger > (opts.eatBelow || 35) ? 'carry' : 'eat'); }
    }
    const g = WD.game;
    return { fc: firstCatch, state: WD.state, pass: g.delivered >= g.day.quota, k: g.delivered, q: g.day.quota, t: +g.t.toFixed(1), hunger: Math.round(W.hunger), hp: Math.round(W.hp), cause: WD.state === 'dead' ? WD.life.dead : '', stuckLog: g.stats.log, escaped: g.stats.escaped, jukes: g.stats.jukes, stuck: g.stats.stuck, how: { ...g.stats.catchHow }, ...st };
  };
});

const rows = [];
if (MODE === 'day1') {
  for (const wolf of ['ahui', 'scar']) for (let i = 0; i < N; i++) {
    const r = await page.evaluate(({ wolf, i, skill, year, season, nohy, eatb, DIFF }) => { seedRandom(1000 + i * 7); WD.newLife(wolf); WD.life.diff = DIFF; WD.life.year = year; WD.life.season = season; WD.life.pupsAlive = 0; WD.beginDay(); if (nohy) WD.hyenas && (WD.hyenas.enterT = 1e9); WD.setState('play'); const log = []; const r = playDay({ log, skill, eatBelow: eatb }); r.log = log; return r; }, { wolf, i, skill: SKILL, year: YEAR, season: SEASON_I, nohy: NOHY, eatb: EATB, DIFF });
    rows.push({ wolf, ...r });
  }
} else {
  // whole lives: keep playing days; spend points round-robin, take the first perk offered
  for (const wolf of ['ahui', 'scar']) for (let i = 0; i < N; i++) {
    const r = await page.evaluate(({ wolf, i, skill, EATB, DIFF }) => {
      seedRandom(5000 + i * 13); WD.newLife(wolf); WD.life.diff = DIFF; WD.beginDay(); const days = [];
      for (let n = 0; n < 40; n++) {
        WD.setState('play'); const d = playDay({ skill, eatBelow: EATB });
        days.push({ y: WD.life.year, s: WD.life.season, pass: d.pass, q: d.q, k: d.k, st: d.state, hunger: d.hunger, hp: d.hp, how: d.how, hits: d.hits, drops: d.drops, swim: d.swim, esc: d.escaped, t: d.t, stuck: d.stuck });
        if (WD.state === 'done') WD.endDay();
        if (WD.state === 'dead') break;
        days[days.length - 1].pupsAfter = WD.life.pupsAlive; days[days.length - 1].morningHunger = Math.round(WD.life.hunger);
        WD.nightNext();
        if (WD.state === 'dead') break;
        if (WD.state === 'evo') { const E = WD.game.evo, K = ['spd', 'end', 'agi', 'sml', 'bst']; for (let k = 0; k < E.pts; k++) E.spent[K[(n + k) % 5]]++; if (E.choices.length) E.perk = E.choices[0]; WD.evoGo(); }
      }
      return { days, cause: WD.state === 'dead' ? WD.life.dead : 'alive', year: WD.life.year, tot: WD.life.tot };
    }, { wolf, i, skill: SKILL, EATB, DIFF });
    rows.push({ wolf, ...r });
  }
  // per-year pass rate and how lives end
  const yr = {};
  for (const L of rows) for (const d of L.days) { const y = (yr[d.y] ||= { days: 0, pass: 0, quota: 0, reached: new Set() }); y.days++; y.pass += d.pass ? 1 : 0; y.quota += d.q; }
  for (const y in yr) console.log('year', y, { days: yr[y].days, passRate: Math.round((yr[y].pass / yr[y].days) * 100) + '%', avgQuota: +(yr[y].quota / yr[y].days).toFixed(1) });
  const causes = {}; for (const L of rows) causes[L.cause] = (causes[L.cause] || 0) + 1;
  console.log('lives', rows.length, 'end causes', causes, 'avg years reached', +(rows.reduce((s, L) => s + L.year, 0) / rows.length).toFixed(2), 'pups raised avg', +(rows.reduce((s, L) => s + L.tot.raised, 0) / rows.length).toFixed(1), 'pups lost avg', +(rows.reduce((s, L) => s + L.tot.lost, 0) / rows.length).toFixed(1));
}
import('fs').then((fs) => fs.writeFileSync('/tmp/wh/bal-' + MODE + '-' + SKILL + '.json', JSON.stringify(rows)));
if (MODE === 'day1') {
  const by = (f) => rows.filter(f).length;
  for (const w of ['ahui', 'scar', 'all']) {
    const R = rows.filter((r) => w === 'all' || r.wolf === w), n = R.length, sum = (k) => R.reduce((s, r) => s + (typeof k === 'function' ? k(r) : r[k]), 0);
    const fcs = R.filter((r) => r.fc !== null).map((r) => r.fc).sort((a, b) => a - b); console.log(w, { firstCatchMedian: fcs.length ? fcs[fcs.length >> 1] : null, neverCaught: R.length - fcs.length, n, passRate: Math.round((R.filter((r) => r.pass).length / n) * 100) + '%', avgPassTime: +(sum((r) => (r.pass ? r.t : 0)) / Math.max(1, R.filter((r) => r.pass).length)).toFixed(1),
      dead: R.filter((r) => r.state === 'dead').length, pounce: sum((r) => r.how.pounce), exhaust: sum((r) => r.how.exhaust), dash: sum((r) => r.how.dash), pounceTries: sum('pounces'), hits: sum('hits'), drops: sum('drops'), stuck: sum('stuck'), escaped: sum('escaped'), causes: R.filter((r) => r.state === 'dead').map((r) => r.cause).join(',') });
  }
}
console.log('errors:', errs.length ? errs : 'none');
await b.close();
