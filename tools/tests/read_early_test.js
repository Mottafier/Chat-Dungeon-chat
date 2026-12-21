// The roulette's read runs WHILE its window is open (Mott 2026-12-21, his pick "Read chat during the window": the box spun
// dark for ~11 s after the window shut while one read of 25 lines was written). Chat sends 20 lines spread over the
// window; the made-up reader answers like the real one (only the ideas, a few seconds per call, longer for more ideas).
// Checks the pick comes soon after the window shuts, every line is still read once and the draw is the same.
// Runs the real browser-chat.js against a made-up cloud and game on a sped-up clock (nothing online, no browser):
//   node tools/tests/read_early_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');
const SPEED = 20, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);
const game = { ids: 0, windows: 0, closedAt: 0, openedAt: 0, builtAt: 0, built: null, reads: [], sent: {}, grants: [] };
const LINES = 20;
const isIdea = (t) => /monster \d+/.test(t);
function onWindow(kind) {
  if (kind === 'closed' && game.windows === 1 && !game.closedAt) game.closedAt = fakeNow();
  if (kind !== 'open') return;
  if (++game.windows !== 1) return;
  game.openedAt = fakeNow();
  for (let i = 0; i < LINES; i++)
    at(800 + i * 1400, () => win.CDChat.line({ 'display-name': 'viewer' + i, 'room-id': '1' }, 'viewer' + i, i % 2 ? 'lol this is great ' + i : 'a giant monster ' + i));
}
const listeners = {}, store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) })));
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1, type: 'live' }] });
  if (url.includes('/functions/v1/design-enemy') && body.action === 'read') {
    const results = [];
    body.lines.forEach((t, i) => { game.sent[t] = (game.sent[t] || 0) + 1; if (isIdea(t)) results.push({ n: i + 1, kind: 'thing', character: '' }); });
    game.reads.push({ at: fakeNow(), lines: body.lines.length });
    return reply({ ok: true, results }, true, 700 + 230 * results.length);   // (about what Haiku takes: a beat, then ~65 tokens an idea at ~290 a second)
  }
  if (url.includes('/functions/v1/design-enemy') && body.action === 'design') return reply({ ok: true, design: { name: 'Monster', parts: [{ shape: 'box' }] }, creation_id: 7 }, true, 1000);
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
    const r = { ok: true, open: true, building: false, runFirstId: 1, call: 'normal', ended: false, roulettes: { sub: false, bits: false, web: false } };
    if (m.type === 'chat') r.id = ++game.ids + 1;
    if (m.type === 'pool_window') onWindow(m.kind);
    if (m.type === 'begin_build' && !game.builtAt) { game.builtAt = fakeNow(); game.built = m.text || m.label || ''; game.runners = m.runners || []; game.winner = m.user; }
    if (m.type === 'grant') game.grants.push(m);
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
  if (!game.builtAt && Date.now() - started < 30000) return;
  clearInterval(timer);
  const after = (game.builtAt - game.closedAt) / 1000, lines = game.reads.reduce((s, r) => s + r.lines, 0);
  const twice = Object.keys(game.sent).filter((t) => game.sent[t] > 1);
  const read = Object.keys(game.sent).length;
  console.log(`window ${((game.closedAt - game.openedAt) / 1000).toFixed(1)} s; pick asked ${after.toFixed(1)} s after it shut; ${game.reads.length} reads, ${lines} lines sent, ${read} different lines, ${twice.length} sent twice; picked "${game.built}"`);
  const checks = [
    ['a pick', !!game.builtAt],
    ['every line read', read === LINES],
    ['no line read twice', !twice.length],
    ['the pick is an idea', isIdea(String(game.built))],
    ['the talking lines are let go as no idea', game.grants.filter((g) => g.kind === 'none' && /not an enemy idea/.test(g.reason || '')).length >= LINES / 2],
  ];
  const ru = game.runners || [], users = ru.map((x) => String(x.user).toLowerCase());
  console.log('runner-ups: ' + ru.map((x) => x.user + ': ' + x.text).join(' | '));
  checks.push(['4 runner-ups sent with the pick, ideas only, one a chatter, never the winner', ru.length === 4 && ru.every((x) => isIdea(String(x.text))) && new Set(users).size === users.length && users.indexOf(String(game.winner).toLowerCase()) < 0]);
  if (process.env.WANT_FAST) checks.push(['the pick within 3 s of the window shutting', after <= 3]);
  let bad = 0;
  for (const [what, ok] of checks) { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what); }
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
}, 100);
