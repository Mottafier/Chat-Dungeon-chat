// A bit auction is never lost (Mott 2026-12-19: "auction starts. some ppl make bids. then timmy decides to send 10000 bit mega
// donation ... but streamer uses a wish star, goes to wishland ... the auction must queue his bid and then add it in next chance
// it gets"). An auction PAUSES while the game can't run it, keeps every bid and takes cheers meanwhile, and comes back at the next
// chance with at least 15 s; a winner dropped by a death spawns after the respawn; a closed page keeps it; only the run being
// over for good cancels it; cheers from before it opened never count. Runs the real browser-chat.js against a made-up cloud and
// game on a sped-up clock (nothing online, no browser):
//   node tools/tests/auction_pause_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');

const SPEED = 60, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);

// the made-up game
const game = { ended: false, over: false, frozen: false, building: false, runFirst: 1, ids: 0, opens: [], pauses: 0, auctions: [], builds: [], grants: [], designs: [], refusedOnce: false, logs: [] };
const textOf = {};
const store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token', 'cdRounds:tester': JSON.stringify({ n: 5, at: Date.now() }) };   // (the next roulette is the 6th: a bit auction)
let page = null, pages = [];
function cheer(login, bits, words) { page.CDChat.line({ 'display-name': login, 'room-id': '1', bits: String(bits) }, login, 'Cheer' + bits + ' ' + words); }
function die(forMs) { game.ended = true; at(forMs, () => { game.ended = false; }); }
let bits = 0;
function onOpen(round, seconds) {
  game.opens.push({ round, seconds, auctionsBefore: game.auctions.length });
  if (round !== 'bits') return;
  const n = ++bits;
  if (n === 1) { at(2000, () => cheer('alice', 100, 'a toaster that screams'));
    at(5000, () => { game.frozen = true; });                                   // Wishland
    at(9000, () => cheer('timmy', 10000, 'a mega dragon made of money'));    // ...sent while it's away
    at(20000, () => { game.frozen = false; }); }
  if (n === 2) { at(3000, () => die(8000)); at(6000, () => cheer('bob', 50, 'a goose with a knife')); }   // a life lost, a cheer while down
  if (n === 3) { at(2000, () => { game.building = true; }); at(6000, () => { game.building = false; }); }   // an event room's locked doors
  if (n === 4) { at(2000, () => { game.runFirst = game.ids + 10; }); }      // R with lives left: a new run
  // 5: it runs out; its winner's spawn is refused by a death (below) and spawns after the respawn
  if (n === 6) { at(2000, () => cheer('carol', 300, 'a cat in a tank'));
    at(5000, () => { const old = page; old.CDChat.stop(); page = makePage(); }); }   // the page reloads mid-auction
  if (n === 7) { at(2000, () => { game.ended = true; game.over = true; }); }   // out of lives: cancelled
}

const reply = (body, ok = true, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) })));
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1, type: 'live' }] });
  if (url.includes('helix/users')) return reply({ data: [{ id: '1', broadcaster_type: 'affiliate' }] });
  if (url.includes('/functions/v1/design-enemy') && body.action === 'read') return reply({ ok: true, results: body.lines.map((_, i) => ({ n: i + 1, kind: 'thing', character: '' })) }, true, 500);
  if (url.includes('/functions/v1/design-enemy') && body.action === 'design') { game.designs.push(body.text); return reply({ ok: true, design: { name: 'Thing', parts: [{ shape: 'box' }] }, creation_id: 1 }, true, 1000); }
  if (rpc === 'roulette_log') { body.rows.forEach((r) => game.logs.push(r)); return reply(body.rows.length); }
  if (rpc === 'browser_room') return reply('ROOM');
  if (rpc === 'browser_take_requests') return reply([]);
  if (rpc) return reply(null);
  return reply({});
}
function makePage() {
  const listeners = {};
  const win = {
    fetch: cloud, setTimeout: fastTimeout, clearTimeout, setInterval: fastInterval, clearInterval, AbortController, TextEncoder, URL,
    console: { log: (...a) => { if (process.env.VERBOSE) console.log(...a); }, warn() {}, error: console.error },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
    unityInstance: { SendMessage(o, f, json) {
      const env = JSON.parse(json), m = JSON.parse(env.line);
      const r = { ok: true, open: true, building: game.building, frozen: game.frozen, runFirstId: game.runFirst, call: game.frozen ? '' : 'normal', ended: game.ended, over: game.over,
        roulettes: { sub: false, bits: true, web: false } };
      if (m.type === 'chat') { r.id = Math.max(++game.ids, game.runFirst); game.ids = r.id; textOf[r.id] = m; }
      if (m.type === 'pool_window' && m.kind === 'open') onOpen(m.round || 'chat', m.nextSpawn);
      if (m.type === 'pool_window' && m.kind === 'pause') game.pauses++;
      if (m.type === 'auction') game.auctions.push({ bits, left: m.left, rows: m.rows.map((x) => x.user + ':' + x.bits) });
      if (m.type === 'begin_build') {
        game.builds.push({ user: m.user, bits: m.bits || 0, round: m.round || 'chat', ok: !game.ended && !(m.user === 'timmy' && !game.refusedOnce) });
        if (m.user === 'timmy' && !game.refusedOnce) { game.refusedOnce = true; die(5000); r.ok = false; r.ended = true; }   // (he dies as the winner lands)
        else r.ok = !game.ended;
      }
      if (m.type === 'grant') game.grants.push({ user: (textOf[m.id] || {}).user, kind: m.kind, reason: m.reason || '' });
      setTimeout(() => (listeners.cdbridge || []).forEach((f) => f({ detail: { id: env.id, reply: JSON.stringify(r) } })), 1);
    } },
  };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  win.__fakeNow = fakeNow;
  vm.runInContext('Date.now = __fakeNow;', ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  win.CDChat.setup('https://cloud.test', 'anon');
  (listeners.cdgame || []).forEach((f) => f({ detail: { what: 'bridge' } }));
  win.CDChat.start('tester');
  pages.push(win);
  return win;
}
page = makePage();
at(300, () => cheer('zed', 5000, 'a cheer before any auction'));   // (no auction yet: never a bid)

const started = Date.now();
let rounded = false;
const timer = setInterval(() => {
  // once timmy's kept win has spawned, the next roulette is made a bit auction again (for the reload and the cancel)
  if (!rounded && game.grants.some((g) => g.user === 'timmy' && g.kind === 'spawn')) { rounded = true; page.CDChat._types.set({ rounds: 5 }); store['cdRounds:tester'] = JSON.stringify({ n: 5, at: fakeNow() }); }
  const done = bits >= 7 && game.logs.some((r) => r.kind === 'round' && r.data.outcome === 'cancelled');
  if (!done && Date.now() - started < 120000) return;
  clearInterval(timer);
  const checks = [], check = (what, ok) => checks.push({ what, ok: !!ok });
  const bitOpens = game.opens.filter((o) => o.round === 'bits');
  const rowsAfter = (i) => game.auctions.slice(bitOpens[i] ? bitOpens[i].auctionsBefore : 0).find(() => true);
  check('Wishland, a life lost, a locked room and a new run each paused the auction (box told "pause")', game.pauses >= 4);
  check('it came back each time with at least 15 s', bitOpens.length >= 5 && bitOpens.slice(1, 5).every((o) => o.seconds >= 15));
  const r2 = rowsAfter(1);
  check('back from Wishland: timmy\'s 10000 sent while it was away is in at once, on top', r2 && r2.rows[0] === 'timmy:10000' && r2.rows.includes('alice:100'));
  const r3 = rowsAfter(2);
  check('back from the respawn: bob\'s cheer sent while down is in', r3 && r3.rows.includes('bob:50') && r3.rows[0] === 'timmy:10000');
  check('a cheer before the auction opened never counts', game.auctions.every((a) => a.rows.every((x) => !x.startsWith('zed:'))) && !game.builds.some((b) => b.user === 'zed'));
  const tb = game.builds.filter((b) => b.user === 'timmy');
  check('the winner refused by a death is asked again after the respawn, and spawns', tb.length === 2 && tb[1].ok && tb[1].round === 'bits' && tb[1].bits === 10000 &&
    game.grants.some((g) => g.user === 'timmy' && g.kind === 'spawn') && game.designs.filter((t) => /mega dragon/.test(t)).length === 1);
  check('across the new run the winner got a fresh number (not dropped as stale)', tb.length === 2);
  const r7 = rowsAfter(6);
  check('the page reloaded mid-auction: the new page brings it back with carol\'s bid', bitOpens.length >= 7 && r7 && r7.rows.includes('carol:300'));
  const rounds = game.logs.filter((r) => r.kind === 'round').map((r) => r.data);
  check('out of lives cancels it: carol never spawns, a cancelled row', !game.builds.some((b) => b.user === 'carol') && rounds.some((r) => r.outcome === 'cancelled' && r.entries.some((e) => e.user === 'carol')));
  check('the round log has paused and resumed rows with the bids', rounds.some((r) => r.outcome === 'paused' && r.owed && r.entries.length) && rounds.some((r) => r.resumed));
  check('nothing is left kept after the cancel', !store['cdAuction:tester']);
  let bad = 0;
  for (const c of checks) { if (!c.ok) bad++; console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what); }
  if (bad && process.env.VERBOSE !== undefined) console.log(JSON.stringify({ opens: game.opens, auctions: game.auctions, builds: game.builds, grants: game.grants, rounds }, null, 1));
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
}, 100);
