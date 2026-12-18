// Dying drops the roulette's pending pick (Mott 2026-12-17: after a respawn, an old pick came back and the game spun a
// glitchy old roulette for it). A death drops the open window and any pick not yet spawned; a design already under way
// still finishes and is saved, but never spawns; chat gets a fresh window after the respawn.
// Runs the real browser-chat.js against a made-up cloud and a made-up game on a sped-up clock (nothing online, no
// browser, no window):
//   node tools/tests/roulette_death_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');

// ---- a clock 60 times as fast (the roulette's 5 s calm, 5 s call and 30 s window take well under a second) ----
const SPEED = 60, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);

// ---- the made-up game: each window ("open") runs one scene ----
const game = { ended: false, windows: 0, ids: 0, builds: [], grants: [], designs: [], reads: 0, refuse: false };
const lineOf = {};                    // message id -> which window's line it is
const scenes = {
  1: 'baseline',          // no death: the pick spawns
  2: 'die in window',     // dies while the window is open: dropped, never read
  3: 'die while read',    // dies while the window's lines are being read: the pick is dropped, never built
  4: 'die before taken',  // the game refuses the pick (he's down), he respawns: it's never asked again
  5: 'die while designed',// the game took it, he dies while it's designed: saved, never spawned
  6: 'after',             // a fresh window after all that: spawns as usual
};
function die(forMs) { game.ended = true; at(forMs, () => { game.ended = false; }); }
function say(n) {
  // a viewer's line (the channel is live), sent a beat into the window
  at(1500, () => win.CDChat.line({ 'display-name': 'viewer' + n, 'room-id': '1' }, 'viewer' + n, 'a giant robot dragon number ' + n));
}
function onWindow(kind) {
  if (kind !== 'open') return;
  const n = ++game.windows, scene = scenes[n];
  if (!scene) return;
  say(n);
  if (scene === 'die in window') at(6000, () => die(4000));
}

const listeners = {}, store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) })));
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1, type: 'live' }] });
  if (url.includes('/functions/v1/design-enemy') && body.action === 'read') {
    game.reads++;
    const n = game.windows, scene = scenes[n];
    if (scene === 'die while read') die(3000);                       // (he dies while the read is out, and is back before it answers)
    return reply({ ok: true, results: body.lines.map((_, i) => ({ n: i + 1, kind: 'thing', character: '' })) }, true, scene === 'die while read' ? 5000 : 500);
  }
  if (url.includes('/functions/v1/design-enemy') && body.action === 'design') {
    const n = game.windows, scene = scenes[n];
    game.designs.push({ window: n, save: body.save, text: body.text });
    if (scene === 'die while designed') at(1000, () => die(3000));   // (down at 1 s, back at 4 s, the design answers at 8 s)
    return reply({ ok: true, design: { name: 'Robot Dragon ' + n, parts: [{ shape: 'box' }] }, creation_id: 100 + n }, true, scene === 'die while designed' ? 8000 : 1000);
  }
  if (rpc) return reply(null);
  return reply({});
}
const win = {
  fetch: cloud, setTimeout: fastTimeout, clearTimeout, setInterval: fastInterval, clearInterval, AbortController, TextEncoder, URL,
  console: { log: (...a) => { if (process.env.VERBOSE) console.log(...a); }, warn() {}, error: console.error },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
  unityInstance: { SendMessage(o, f, json) {
    const env = JSON.parse(json), m = JSON.parse(env.line);
    const r = { ok: true, open: true, building: false, runFirstId: 1, call: 'normal', ended: game.ended, roulettes: { sub: false, bits: false, web: false } };   // (normal roulettes only: this test is about deaths)
    if (m.type === 'chat') { r.id = ++game.ids + 1; lineOf[r.id] = game.windows; }
    if (m.type === 'pool_window') onWindow(m.kind);
    if (m.type === 'begin_build') {
      const n = lineOf[m.id];
      game.builds.push({ window: n, id: m.id, ended: game.ended });
      if (scenes[n] === 'die before taken' && !game.refuse) { game.refuse = true; die(4000); }
      r.ok = !game.ended; r.ended = game.ended;
    }
    if (m.type === 'grant') game.grants.push({ window: lineOf[m.id], id: m.id, kind: m.kind, reason: m.reason || '' });
    setTimeout(() => fire('cdbridge', { id: env.id, reply: JSON.stringify(r) }), 1);
  } },
};
function fire(n, detail) { (listeners[n] || []).forEach((f) => f({ detail })); }
win.window = win; win.globalThis = win;
const ctx = vm.createContext(win);
win.__fakeNow = fakeNow;
vm.runInContext('Date.now = __fakeNow;', ctx);
vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
win.CDChat.setup('https://cloud.test', 'anon');
fire('cdgame', { what: 'bridge' });
win.CDChat.start('tester');

const started = Date.now();
const timer = setInterval(() => {
  const spawned6 = game.grants.some((g) => g.window === 6 && g.kind === 'spawn');
  if (!spawned6 && Date.now() - started < 60000) return;
  clearInterval(timer);
  const of = (n) => ({ builds: game.builds.filter((b) => b.window === n), grants: game.grants.filter((g) => g.window === n && g.kind !== 'none' || (g.window === n && /died/.test(g.reason))), designs: game.designs.filter((d) => d.window === n) });
  const checks = [];
  const check = (what, ok) => checks.push({ what, ok: !!ok });
  let w = of(1);
  check('1 baseline: built, designed and spawned', w.builds.length === 1 && w.designs.length === 1 && w.grants.some((g) => g.kind === 'spawn'));
  w = of(2);
  check('2 died in the window: never built, never designed, never spawned', !w.builds.length && !w.designs.length && !w.grants.some((g) => g.kind === 'spawn'));
  w = of(3);
  check('3 died while read: never built or designed, told the game it was dropped', !w.builds.length && !w.designs.length && w.grants.some((g) => g.kind === 'none' && /died/.test(g.reason)));
  w = of(4);
  check('4 died before taken: asked once, never again after the respawn', w.builds.length === 1 && !w.designs.length && w.grants.some((g) => g.kind === 'none' && /died/.test(g.reason)));
  w = of(5);
  check('5 died while designed: the design finished and was saved, but never spawned', w.builds.length === 1 && w.designs.length === 1 && w.designs[0].save === true &&
    !w.grants.some((g) => g.kind === 'spawn') && w.grants.some((g) => g.kind === 'none' && /died/.test(g.reason)));
  w = of(6);
  check('6 a fresh window afterwards spawns as usual', w.builds.length === 1 && w.grants.some((g) => g.kind === 'spawn'));
  let bad = 0;
  for (const c of checks) { if (!c.ok) bad++; console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what); }
  if (bad && process.env.VERBOSE !== undefined) console.log(JSON.stringify(game, null, 1));
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
}, 100);
