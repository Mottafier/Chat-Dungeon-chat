// Roulette types (Mott 2026-12-18): sub roulette, bit auction, website roulette. About one roulette in three is special,
// always in the order sub-or-spam (one slot, 50% each), bits, web (Mott: the sub roulette and the bit auction come before the website roulette),
// and a type the channel can't have plays as a chat roulette in its turn. Checks who can enter each, that the auction's biggest SINGLE cheer wins (cheers
// never add up), that a cheer taking the lead puts the clock back to 15 s (a smaller one doesn't), and that a special round nobody enters makes no enemy and the
// next roulette comes sooner. Runs the real browser-chat.js against a made-up cloud and game on a sped-up clock:
//   node tools/tests/roulette_types_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');

const SPEED = 60, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);

const game = { windows: [], ids: 0, builds: [], grants: [], reads: [], auctions: [], draws: [], marks: [], spams: [] };
const lineOf = {}, textOf = {};
// what each window sends: [fake ms into the window, tags, login, text]
const T = (extra) => Object.assign({ 'room-id': '1' }, extra);
const scenes = {
  // siteguy enters on the website: the site sends it as a website line AND as his own Twitch line (the Twitch twin comes
  // first here); the game must get it once, and it counts as a website entry
  9: [[1500, T({}), 'twitchguy', 'a giant robot dragon from twitch'], [2500, T({}), 'siteguy', 'a website goblin with a laptop'], [2600, 'site', 'siteguy', 'a website goblin with a laptop'],
      [3500, 'site', 'webonly', 'a laptop gremlin from the site'], [8000, T({}), 'webonly', 'a laptop gremlin from the site']],   // (website line first, then its Twitch twin)
  3: [[1500, T({}), 'plainguy', 'a plain skeleton that is not a sub'], [2500, T({ badges: 'subscriber/12' }), 'subguy', 'a subscriber slime king']],
  6: [[2000, T({ bits: '100' }), 'alice', 'Cheer100 a toaster that screams'], [4000, T({ bits: '60' }), 'bob', 'Cheer60 a goose with a knife'],
      [6000, T({ bits: '60' }), 'bob', 'Cheer60 a goose with a knife'],                 // bob: 60 + 60 = 120, but cheers never add up
      [8000, T({ bits: '500', 'source-room-id': '2' }), 'carol', 'Cheer500 a shared chat whale'],  // another channel's cheer: not a bid
      [9000, T({}), 'dave', 'a free idea with no bits'],
      [26000, T({ bits: '1' }), 'erin', 'Cheer1 a tiny late mouse'],                     // a late cheer under the top bid: clock untouched
      [28000, T({ bits: '200' }), 'frank', 'Cheer200 a late whale shark']],               // a late NEW TOP bid: clock back to 15 s
  // spam roulette: the same idea in any caps / punctuation is one idea, every line counts (ann twice); a tie (pizza rat,
  // all from eve) goes to the idea that got there first; "lol" never counts
  12: [[1000, T({}), 'ann', 'a GIANT duck!'], [1500, T({}), 'ben', 'a giant duck'], [2000, T({}), 'ann', 'A giant duck.'],
       [2500, T({}), 'cat', 'a tiny frog'], [3000, T({}), 'cat', 'a tiny frog'], [3200, T({}), 'dan', 'lol'],
       [4000, T({}), 'eve', 'pizza rat'], [4500, T({}), 'eve', 'PIZZA RAT'], [5000, T({}), 'eve', 'pizza rat!!'],
       // a whale that WON here a minute ago (cdRecentWins, set as the window opens) is spammed most: it leads the board and
       // wins again (the bit auction's rule; ultradan_ 2026-12-23: a resting idea led on screen, then second place won)
       [1200, T({}), 'zed', 'a resting whale'], [1300, T({}), 'yan', 'a resting whale'], [1400, T({}), 'zed', 'A RESTING WHALE'], [1600, T({}), 'yan', 'a resting whale!']],
  15: [[1500, T({}), 'twitchguy', 'a plain idea in a bit auction']],                   // nobody cheers: no enemy
};
const siteQ = []; let siteId = 0;
function say(n) { (scenes[n] || []).forEach(([ms, tags, login, text]) => at(ms, () => {
  if (tags === 'site') siteQ.push({ id: ++siteId, chatter: login, text, paid_action: '' });
  else win.CDChat.line(Object.assign({ 'display-name': login }, tags), login, text); })); }
// lines sent BETWEEN windows, timed from a window's close (window 9 opens about 50 s after window 8 shuts): a website
// line 15 s before the website round opens counts in it (2026-12-23, ultradan_'s stream); one 40 s before, or a Twitch
// line 15 s before, does not
const afterClose = {
  8: [[10000, 'site', 'tooearly', 'a too early website line'], [35000, 'site', 'earlyweb', 'an early website bird'], [35000, T({}), 'earlytwitch', 'an early twitch line']],
};
function onWindow(kind, round) {
  if (kind === 'closed' && afterClose[game.windows.length] && !game.windows[game.windows.length - 1].closed)
    afterClose[game.windows.length].forEach(([ms, tags, login, text]) => at(ms, () => {
      if (tags === 'site') siteQ.push({ id: ++siteId, chatter: login, text, paid_action: '' });
      else win.CDChat.line(Object.assign({ 'display-name': login }, tags), login, text); }));
  if (kind === 'open') { game.windows.push({ n: game.windows.length + 1, round: round || 'chat', opened: fakeNow() });
    if (game.windows.length === 12) store['cdRecentWins:tester'] = JSON.stringify({ 'a resting whale': fakeNow() - 60000 });
    say(game.windows.length); }
  if (kind === 'closed') { const w = game.windows[game.windows.length - 1]; if (w && !w.closed) w.closed = fakeNow(); }
}

const listeners = {}, store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) })));
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1, type: 'live' }] });
  if (url.includes('helix/users')) return reply({ data: [{ id: '1', broadcaster_type: 'affiliate' }] });
  if (url.includes('/functions/v1/design-enemy') && body.action === 'read') {
    game.reads.push({ window: game.windows.length, lines: body.lines.slice() });
    return reply({ ok: true, results: body.lines.map((_, i) => ({ n: i + 1, kind: 'thing', character: '' })) }, true, 500);
  }
  if (url.includes('/functions/v1/design-enemy') && body.action === 'design') return reply({ ok: true, design: { name: 'Thing', parts: [{ shape: 'box' }] }, creation_id: 1 }, true, 1000);
  if (rpc === 'browser_room') return reply('ROOM');
  if (rpc === 'browser_take_requests') return reply(siteQ.splice(0, 20));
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
    const r = { ok: true, open: true, building: false, runFirstId: 1, call: 'normal', ended: false };
    if (m.type === 'chat') { r.id = ++game.ids + 1; lineOf[r.id] = game.windows.length; textOf[r.id] = m; }
    if (m.type === 'pool_window') onWindow(m.kind, m.round);
    if (m.type === 'web_mark') game.marks.push(m.id);
    if (m.type === 'spam') game.spams.push({ window: game.windows.length, left: m.left, rows: m.rows });
    if (m.type === 'auction') game.auctions.push({ window: game.windows.length, left: m.left, rows: m.rows });
    if (m.type === 'pool_draw') game.draws.push({ window: game.windows.length, round: m.round || 'chat', at: fakeNow() });
    if (m.type === 'begin_build') game.builds.push({ window: lineOf[m.id], text: m.text, user: m.user, round: m.round || 'chat', bits: m.bits || 0, spam: m.spam || 0, plus: m.plus || 0 });
    if (m.type === 'grant') game.grants.push({ window: lineOf[m.id], kind: m.kind, reason: m.reason || '' });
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
const flips = [false, true]; win.CDChat._types.set({ coin: () => !!flips.shift() });   // (window 3 keeps sub, window 12 flips to spam)
fire('cdgame', { what: 'bridge' });
win.CDChat.start('tester');

const started = Date.now();
const timer = setInterval(() => {
  if (game.windows.length < 16 && Date.now() - started < 90000) return;
  clearInterval(timer);
  const checks = [], check = (what, ok) => checks.push({ what, ok: !!ok });
  const W = (n) => game.windows[n - 1] || {}, B = (n) => game.builds.filter((b) => b.window === n), R = (n) => game.reads.filter((r) => r.window === n);
  check('rounds go chat, chat, sub (coin), chat, chat, bits, chat, chat, web, chat, chat, spam (coin), chat, chat, bits',
    game.windows.slice(0, 15).map((w) => w.round).join(',') === 'chat,chat,sub,chat,chat,bits,chat,chat,web,chat,chat,spam,chat,chat,bits');
  const sp = game.spams.filter((x) => x.window === 12), spl = sp[sp.length - 1];
  check('spam: the game gets the live top 3', sp.length >= 3 && spl && spl.rows.length === 3);
  check('spam: an idea keeps its first line and writer, counts every line, +N other people', spl && spl.rows[1].user === 'ann' && spl.rows[1].text === 'a GIANT duck!' && spl.rows[1].count === 3 && spl.rows[1].others === 1);
  check('spam: "lol" never counts', spl && spl.rows.every((r) => r.text !== 'lol'));
  check('spam: a tie goes to the idea that got there first', spl && spl.rows[1].user === 'ann' && spl.rows[2].user === 'eve' && spl.rows[2].count === 3);
  // the bit auction's rule (Mott 2026-12-24): first place is what gets made, even an idea that won here a minute ago
  check('spam: an idea that won in the last 20 minutes still shows, in first place', spl && /resting whale/i.test(spl.rows[0].text) && spl.rows[0].count === 4 && spl.rows[0].user === 'zed');
  check('spam: first place on the board is what gets made', B(12).length === 1 && B(12)[0].user === 'zed' && B(12)[0].text === 'a resting whale' && B(12)[0].round === 'spam' && B(12)[0].spam === 4 && B(12)[0].plus === 1);
  check('spam: only the winner is read, once', R(12).length === 1 && R(12)[0].lines.length === 1 && /resting whale/i.test(R(12)[0].lines[0]));
  check('web round is open 60 s', Math.abs(W(9).closed - W(9).opened - 60000) < 2500);
  const r9 = [].concat(...R(9).map((r) => r.lines));   // (read while it is open: in one call or a few)
  check('web round: only the website entries are read, the one sent 15 s before it opened too', r9.length === 3 && r9.every((l) => /website goblin|laptop gremlin|early website bird/.test(l)) && game.builds.filter((b) => b.round === 'web').length === 1);   // (the early line's build counts under window 8, when it was heard)
  check('web round: a website line 40 s early and a Twitch line 15 s early stay out', !r9.some((l) => /too early website|early twitch/.test(l)));
  const earlyId = Object.keys(textOf).find((id) => textOf[id].text === 'an early website bird');
  check('web round: the early website line goes into the game\'s open window (web_mark)', earlyId && game.marks.includes(+earlyId));
  const inGame = (t) => Object.values(textOf).filter((m) => m.text === t).length;
  check('a website entry sent twice (website + Twitch) reaches the game once, either order', inGame('a website goblin with a laptop') === 1 && inGame('a laptop gremlin from the site') === 1);
  check('the Twitch twin that came first is marked web for the game (' + game.marks.length + ')', game.marks.length === 2);
  check('sub round: only the sub line is read and wins', R(3).length === 1 && R(3)[0].lines.length === 1 && /slime king/.test(R(3)[0].lines[0]) && B(3).length === 1 && B(3)[0].user === 'subguy');
  check('the game is told who is a sub / cheered bits', Object.values(textOf).some((m) => m.sub && m.user === 'subguy') && Object.values(textOf).some((m) => m.bits === 100));
  const a = game.auctions.filter((x) => x.window === 6);
  check('auction: the game gets the top bids as cheers come', a.length >= 4 && a[a.length - 1].rows[0].user === 'frank' && a[a.length - 1].rows[0].bits === 200);
  check('auction: bob\'s two 60s never add up (one 60 bid)', a.every((x) => x.rows.every((r) => r.user !== 'bob' || r.bits === 60)));
  check('auction: another channel\'s Shared Chat cheer is no bid', a.every((x) => x.rows.every((r) => r.user !== 'carol')));
  const small = a.find((x) => x.rows.some((r) => r.user === 'erin')), late = a.find((x) => x.rows.some((r) => r.user === 'frank'));
  check('auction: a cheer under the top bid leaves the clock alone (' + (small && small.left) + ' s)', small && small.left <= 5);
  check('auction: a new top bid with 2 s left puts the clock back to 15 s', late && late.left === 15);
  check('auction: runs 28 s + 15 s, not 26 s + 15 s', Math.abs(W(6).closed - W(6).opened - 43000) < 2500);
  check('auction: cheermotes never reach the reader, and the free line never is read', R(6).length === 1 && R(6)[0].lines.every((l) => !/Cheer\d/.test(l)) && !R(6)[0].lines.some((l) => /free idea/.test(l)));
  check('auction: the biggest single cheer wins, carrying its bits', B(6).length === 1 && B(6)[0].user === 'frank' && B(6)[0].bits === 200 && B(6)[0].round === 'bits');
  const d15 = game.draws.find((x) => x.window === 15);
  check('empty bit auction: no read, no enemy, an empty draw', !R(15).length && !B(15).length && d15 && d15.round === 'bits');
  check('empty bit auction: the next roulette comes soon (no 45 s wait)', d15 && W(16).opened - d15.at < 15000);
  // a channel that can't have subs or bits never gets those rounds
  win.CDChat._types.set({ paid: false });
  const kinds = new Set(); for (let i = 0; i < 30; i++) kinds.add(win.CDChat._types.nextType());
  check('no subs or bits on the channel: only chat, web and spam rounds', !kinds.has('sub') && !kinds.has('bits') && kinds.has('web') && kinds.has('spam'));
  // ...its sub-or-spam slot is always spam, its bits turn plays as a chat roulette: the website roulette still only comes on every 9th
  win.CDChat._types.set({ paid: false, rounds: 0, coin: () => false });
  const seq = []; for (let i = 0; i < 24; i++) seq.push(win.CDChat._types.nextType());
  check('no subs or bits: spam on the 3rd, 12th, 21st, web on the 9th and 18th', seq.map((t, i) => (t !== 'chat' ? t + (i + 1) : '')).filter(Boolean).join(',') === 'spam3,web9,spam12,web18,spam21');
  // a channel with subs: the shared slot is a fair coin between sub and spam
  win.CDChat._types.set({ paid: true, rounds: 0, coin: () => Math.random() < 0.5 });
  let subs = 0, spams = 0; for (let i = 0; i < 900; i++) { const t = win.CDChat._types.nextType(); if (t === 'sub') subs++; if (t === 'spam') spams++; }
  check('sub and spam share one slot, about 50/50 (' + subs + '/' + spams + ')', subs + spams === 100 && subs > 30 && spams > 30);
  // the count is kept for the stream (a page reload carries on where it was)
  check('the roulette count is kept for the channel', /"n":900/.test(store['cdRounds:tester'] || ''));
  check('cheermotes come out', win.CDChat._types.noCheermotes('Cheer100 a big Kappa50 dog') === 'a big dog');
  let bad = 0;
  for (const c of checks) { if (!c.ok) bad++; console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what); }
  if (bad && process.env.VERBOSE !== undefined) console.log(JSON.stringify({ windows: game.windows, builds: game.builds, reads: game.reads, auctions: game.auctions, draws: game.draws }, null, 1));
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
}, 100);
