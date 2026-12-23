// One roulette per stream across browsers (tools/roulette_lease.sql, 2026-12-23: ultradan_ had the game page open in two
// browsers, both ran the roulette and split the website's sends). Two pages, each in its own made-up browser (its own
// localStorage, so the old per-browser lock can't see the other), share one made-up cloud that keeps the lease like the
// SQL does. Checks: only one page runs windows and takes the website's sends; when it stops, the other takes over once
// the lease is free; a database without the lease leaves both pages as before. Sped-up clock.
//   node tools/tests/roulette_lease_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');
const SPEED = 40, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);

let leaseOn = true;
const leases = {};   // lease -> {tab, at}
function leaseRpc(b) {
  if (!leaseOn) return { ok: false, status: 404, body: { message: 'no function' } };
  const k = 'tester|' + String(b.q_channel).toLowerCase(), now = fakeNow(), l = leases[k];
  if (b.q_release) { if (l && l.tab === b.q_tab) delete leases[k]; return { ok: true, body: false }; }
  if (!l || l.tab === b.q_tab || now - l.at > 20000) { leases[k] = { tab: b.q_tab, at: now }; return { ok: true, body: true }; }
  return { ok: true, body: false };
}
function page(name) {
  const p = { name, windows: 0, takes: 0, listeners: {} };
  const store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
  const reply = (r, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok: r.ok !== false, status: r.status || 200, json: () => Promise.resolve(r.body), text: () => Promise.resolve(JSON.stringify(r.body)) })));
  function cloud(url, opt) {
    const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
    if (url.includes('oauth2/validate')) return reply({ body: { client_id: 'cid', login: 'tester', scopes: [] } });
    if (url.includes('helix/streams')) return reply({ body: { data: [{ id: 1, type: 'live' }] } });
    if (url.includes('helix/users')) return reply({ body: { data: [{ id: '1', broadcaster_type: '' }] } });
    if (url.includes('/functions/v1/design-enemy')) return reply({ body: { ok: true, results: [] } }, 300);
    if (rpc === 'roulette_lease') return reply(leaseRpc(body), 50);
    if (rpc === 'browser_room') return reply({ body: 'ROOM' });
    if (rpc === 'browser_take_requests') { p.takes++; return reply({ body: [] }); }
    if (rpc) return reply({ body: null });
    return reply({ body: {} });
  }
  const fire = (n, detail) => (p.listeners[n] || []).forEach((f) => f({ detail }));
  const win = {
    fetch: cloud, setTimeout: fastTimeout, clearTimeout, setInterval: fastInterval, clearInterval, AbortController, TextEncoder, URL,
    console: { log: (...a) => { if (process.env.VERBOSE) console.log(name, ...a); }, warn() {}, error: console.error },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    addEventListener: (n, f) => { (p.listeners[n] = p.listeners[n] || []).push(f); },
    removeEventListener() {}, dispatchEvent() {}, CustomEvent: function (n, o) { return { type: n, detail: o && o.detail }; },
    location: { search: '', hostname: 'chatdungeon.io' }, document: { addEventListener() {}, visibilityState: 'visible' }, navigator: { userAgent: 'node' },
    unityInstance: { SendMessage(o, f, json) {
      const env = JSON.parse(json), m = JSON.parse(env.line);
      if (m.type === 'pool_window' && m.kind === 'open') p.windows++;
      const r = { ok: true, open: true, building: false, runFirstId: 1, call: 'normal', ended: false };
      setTimeout(() => fire('cdbridge', { id: env.id, reply: JSON.stringify(r) }), 1);
    } },
  };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  win.__fakeNow = fakeNow;
  vm.runInContext('Date.now = __fakeNow;', ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  win.CDChat.setup('https://cloud.test', 'anon');
  fire('cdgame', { what: 'bridge' });
  p.win = win;
  return p;
}
const A = page('A'), B = page('B');
A.win.CDChat.start('tester');
at(3000, () => B.win.CDChat.start('tester'));
const checks = [], check = (what, ok) => checks.push({ what, ok: !!ok });
let snap1, snap2;
at(240000, () => { snap1 = { aw: A.windows, bw: B.windows, at: A.takes, bt: B.takes }; A.win.CDChat.stop(); B.takes = 0; B.windows = 0; });
at(480000, () => { snap2 = { bw: B.windows, bt: B.takes }; leaseOn = false; B.win.CDChat.stop(); });
// a database without the lease: two pages in two browsers both run, as before (nothing breaks)
let C, D;
at(482000, () => { C = page('C'); D = page('D'); C.win.CDChat.start('tester'); D.win.CDChat.start('tester'); });
at(700000, () => {
  check('two browsers: only the first page runs windows (' + snap1.aw + ' / ' + snap1.bw + ')', snap1.aw >= 2 && snap1.bw === 0);
  check('two browsers: only the first page takes the website\'s sends (' + snap1.at + ' / ' + snap1.bt + ')', snap1.at > 10 && snap1.bt === 0);
  check('the first page stops: the other takes over (' + snap2.bw + ' windows, ' + snap2.bt + ' takes)', snap2.bw >= 2 && snap2.bt > 10);
  check('no lease in the database: each page runs as before', C.windows >= 1 && D.windows >= 1);
  checks.forEach((c) => console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what));
  const bad = checks.filter((c) => !c.ok).length;
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
});
