// The roulette round log and the bit auction's top bid (Mott 2026-12-19, after ultradan_'s stream: the reader called the
// top cheer "not an enemy idea" and the second bid won, and nothing kept what had happened). Checks that the top bid wins
// whatever the reader says (a chatty cheer, and a bare "Cheer500" with no words, which the designer gets a line to invent
// from), that every round sends ONE row to roulette_log with its entries, the reader's kinds, the winner and how it won,
// and what came of it, that a printer job sends a row with what the game said, and that a database without roulette_log
// (404) keeps the rows. Runs the real browser-chat.js against a made-up cloud and game on a sped-up clock:
//   node tools/tests/roulette_log_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');

const SPEED = 60, realStart = Date.now();
const fakeNow = () => realStart + (Date.now() - realStart) * SPEED;
const fastTimeout = (f, ms, ...a) => setTimeout(f, Math.max(0, (ms || 0) / SPEED), ...a);
const fastInterval = (f, ms, ...a) => setInterval(f, Math.max(1, (ms || 0) / SPEED), ...a);
const at = (fakeMs, f) => setTimeout(f, fakeMs / SPEED);

const game = { auctions: [], windows: [], ids: 0, builds: [], grants: [], reads: [], designs: [], logs: [], printDone: [], logCalls: 0 };
const lineOf = {}, wonAt = {}, pkey = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const T = (extra) => Object.assign({ 'room-id': '1' }, extra);
const scenes = {
  1: [[2000, T({}), 'plainguy', 'a skeleton with a trumpet'], [3000, T({}), 'other', 'lol']],
  // REST ONLY AFTER A WIN (Mott 2026-12-19): zed and yan each send a prompt in two chat windows; whichever loses the first
  // is drawn again in window 3, the winner rests (windows 4 and 5: 3 is a sub round)
  4: [[2000, T({}), 'zed', 'a goose with a hat'], [2500, T({}), 'yan', 'a big frog']],
  5: [[2000, T({}), 'zed', 'a goose with a hat'], [2500, T({}), 'yan', 'a big frog']],
  // the auction: alice's 100 is chatty (the reader calls it none), bob's 60 is a clean idea: alice must still win
  6: [[2000, T({ bits: '100' }), 'alice', 'Cheer100 lol dio brando go go go'], [4000, T({ bits: '60' }), 'bob', 'Cheer60 a goose with a knife']],
  // the second auction: carol's blank Cheer500 is the top bid and wins with her name as the prompt; frank's blank Cheer20
  // loses to dave's worded 100 like any smaller cheer; erin's 50 too
  18: [[2000, T({ bits: '100' }), 'dave', 'Cheer100 frog'], [4000, T({ bits: '500' }), 'carol', 'Cheer500 !!'], [5000, T({ bits: '50' }), 'erin', 'Cheer50 x'],
       [5500, T({ bits: '20' }), 'frank', 'Cheer20']],
};
function say(n) { (scenes[n] || []).forEach(([ms, tags, login, text]) => at(ms, () => win.CDChat.line(Object.assign({ 'display-name': login }, tags), login, text))); }
function onWindow(kind, round) {
  if (kind === 'open') { game.windows.push({ n: game.windows.length + 1, round: round || 'chat', opened: fakeNow() }); say(game.windows.length); }
}
let logMissing = true;   // the first calls answer 404, as a database before Update Online would
const listeners = {}, store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true, delayMs = 0) => new Promise((res) => at(delayMs, () => res({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) })));
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1, type: 'live' }] });
  if (url.includes('helix/users')) return reply({ data: [{ id: '1', broadcaster_type: 'affiliate' }] });
  if (url.includes('/functions/v1/design-enemy') && body.action === 'read') {
    game.reads.push({ window: game.windows.length, lines: body.lines.slice() });
    return reply({ ok: true, results: body.lines.map((l, i) => ({ n: i + 1, kind: /lol/.test(l) ? 'none' : 'thing', reason: /lol/.test(l) ? 'just chatting' : undefined, character: '' })) }, true, 500);
  }
  if (url.includes('/functions/v1/design-enemy') && body.action === 'design') { game.designs.push({ window: game.windows.length, text: body.text, kind: body.kind || 'enemy' });
    return reply({ ok: true, design: { name: 'Thing', parts: [{ shape: 'box' }] }, creation_id: 77 }, true, 1000); }
  // (an older cloud still says junk: the page makes it an item. No junk since 2026-12-19)
  if (url.includes('/functions/v1/design-enemy') && body.action === 'print_read') return reply({ ok: true, kind: body.text === 'God' ? 'junk' : 'friend', power: 4, name: body.text, emoji: '' }, true, 300);
  if (rpc === 'roulette_log') { game.logCalls++; if (logMissing) return reply({ message: 'Could not find the function' }, false, 0).then((r) => Object.assign(r, { status: 404 }));
    body.rows.forEach((r) => game.logs.push(r)); return reply(body.rows.length); }
  // the database's rest, as creations.sql now has it: only a WIN in this stream rests a prompt (20 min), never a send
  if (rpc === 'prompt_won') { (body.rows || []).forEach((r) => { wonAt[pkey(r.text)] = fakeNow(); }); return reply([]); }
  if (rpc === 'prompt_entries') return reply((body.rows || []).map((r, i) => { const w = wonAt[pkey(r.text)], left = w ? Math.max(0, Math.ceil((w + 1200000 - fakeNow()) / 1000)) : 0;
    return { n: i + 1, resting: left > 0, left }; }));
  if (rpc === 'browser_room') return reply('ROOM');
  if (rpc === 'browser_take_requests') return reply([]);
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
    if (m.type === 'chat') { r.id = ++game.ids + 1; lineOf[r.id] = game.windows.length; }
    if (m.type === 'pool_window') onWindow(m.kind, m.round);
    if (m.type === 'auction') game.auctions.push({ window: game.windows.length, rows: m.rows });
    if (m.type === 'poll' && !game.printAsked) { game.printAsked = true; r.prints = [{ id: 9, text: 'God', user: 'skinnnydih', chatId: 4 }, { id: 10, text: '100 king Vonsss', user: 'seve_fr', chatId: 5 }]; }
    if (m.type === 'print_done' && m.id === 10 && !game.printDone.some((d) => d.id === 10)) { game.printDone.push(m); return; }   // (its first answer is lost on the way)
    if (m.type === 'print_done') { game.printDone.push(m); r.message = m.id === 10 ? 'printing friend: King Vonsss' : 'No printer is waiting on that print.'; r.ok = m.id === 10; }
    if (m.type === 'begin_build') game.builds.push({ window: lineOf[m.id], text: m.text, user: m.user, round: m.round || 'chat', bits: m.bits || 0 });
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
fire('cdgame', { what: 'bridge' });
win.CDChat.start('tester');

const started = Date.now();
at(60000, () => { logMissing = false; });   // Update Online run a minute in
const timer = setInterval(() => {
  if (game.windows.length < 19 && Date.now() - started < 150000) return;
  setTimeout(finish, 30000 / SPEED * 3);
  clearInterval(timer);
}, 100);
function finish() {
  const checks = [], check = (what, ok) => checks.push({ what, ok: !!ok });
  const B = (n) => game.builds.filter((b) => b.window === n), R = (n) => game.reads.filter((r) => r.window === n), D = (n) => game.designs.filter((d) => d.window === n);
  {
    const isChat = (game.windows[3] || {}).round === 'chat' && (game.windows[4] || {}).round === 'chat';
    const w4 = B(4)[0], loser = w4 && (w4.user === 'zed' ? 'yan' : 'zed'), winText = w4 && w4.text, loseText = loser === 'zed' ? 'a goose with a hat' : 'a big frog';
    check('windows 4 and 5 are chat roulettes and window 4 picked zed or yan', isChat && w4 && (w4.user === 'zed' || w4.user === 'yan'));
    check('rest after a win: the prompt that LOST window 4 is drawn in window 5', B(5).length === 1 && B(5)[0].user === loser && B(5)[0].text === loseText);
    check('rest after a win: the prompt that WON window 4 rests in window 5', game.grants.some((g) => g.window === 5 && /resting/.test(g.reason)) && B(5).every((b) => b.text !== winText));
    const r5 = game.logs.filter((r) => r.kind === 'round').map((r) => r.data).find((r) => r.entries.some((e) => e.user === 'zed') && r.entries.some((e) => /resting/.test(e.lost || '')));
    check('rest after a win: the resting drop is in the round log with its reason', !!r5);
  }
  check('window 6 is the bit auction', (game.windows[5] || {}).round === 'bits');
  check('auction: the top cheer wins although the reader called it chatting', B(6).length === 1 && B(6)[0].user === 'alice' && B(6)[0].bits === 100);
  check('auction: only the winning cheer is read', R(6).length === 1 && R(6)[0].lines.length === 1 && /dio brando/.test(R(6)[0].lines[0]));
  check('auction: the top cheer is designed as its words', D(6).some((d) => /dio brando/.test(d.text)));
  check('window 18 is the second bit auction (spam joined the cycle)', (game.windows[17] || {}).round === 'bits');
  check('auction: the blank Cheer500 is the top bid and wins', B(18).length === 1 && B(18)[0].user === 'carol' && B(18)[0].bits === 500);
  check('auction: the blank winner is read and designed as her name', R(18).length === 1 && R(18)[0].lines[0] === 'carol' && D(18).some((d) => d.text === 'carol'));
  check('auction: the blank cheer shows among the bids', game.auctions.some((a) => a.window === 18 && a.rows.some((r) => r.user === 'carol')));
  check('auction: a smaller blank cheer loses to a bigger worded one', game.grants.some((g) => g.window === 18 && g.kind === 'none' && /bigger cheer/.test(g.reason || '')) && B(18).every((b) => b.user !== 'frank'));
  const rounds = game.logs.filter((r) => r.kind === 'round').map((r) => r.data);
  const a6 = rounds.find((r) => r.type === 'bits' && r.entries.some((e) => e.user === 'alice'));
  check('a 404 (no roulette_log yet) keeps the rows and they arrive later', game.logCalls >= 2 && a6);
  check('auction row: both bids, bits, bid order, the reader kind, the winner and how', a6 && a6.entries.length === 2 && a6.entries[0].bits === 100 && a6.entries[0].bid === 1 &&
    a6.entries[0].kind === 'none' && a6.entries[1].lost === 'a bigger cheer won the auction' && a6.winner === a6.entries[0].id && /top bid/.test(a6.how));
  check('auction row: what came of it (spawned, the design, its creation, the game\'s answer)', a6 && a6.outcome === 'spawned' && a6.design === 'Thing' && a6.creation === 77 && /^ok/.test(a6.game || ''));
  const a15 = rounds.find((r) => r.type === 'bits' && r.entries.some((e) => e.user === 'carol'));
  const ce = a15 && a15.entries.find((e) => e.user === 'carol');
  const fe = a15 && a15.entries.find((e) => e.user === 'frank');
  check('blank cheer row: carol bid 1 and wins "blank cheer -> name as prompt", dave bid 2, frank (blank, 20) lost to a bigger cheer', ce && ce.bid === 1 && ce.why === 'blank cheer -> name as prompt' && ce.words === 'carol' &&
    a15.winner === ce.id && /name as prompt/.test(a15.how) && a15.entries.find((e) => e.user === 'dave').bid === 2 && fe && fe.lost === 'a bigger cheer won the auction');
  const c1 = rounds.find((r) => r.type === 'chat' && r.entries.some((e) => e.user === 'plainguy'));
  check('chat round row: its lines, the reader kinds, a weighted pick with odds', c1 && c1.entries.length >= 1 && c1.entries[0].kind === 'thing' && /pick|only/.test(c1.how) && Array.isArray(c1.odds) && c1.opened && c1.closed && c1.ended);
  check('every round is one row (no window logged twice)', new Set(rounds.map((r) => r.opened)).size === rounds.length);
  check('an empty round says so', rounds.some((r) => r.outcome === 'no_entries'));
  const prs = game.logs.filter((r) => r.kind === 'print').map((r) => r.data), pr = prs.find((r) => r.text === 'God'), pv = prs.find((r) => r.id === 10);
  check('a print row: the line, the read, the outcome and what the game said', pr && pr.kind === 'item' && pr.outcome === 'printed' && /No printer is waiting/.test(pr.game || ''));
  check('no junk: an old cloud\'s junk read is designed as an item', game.designs.some((d) => d.text === 'God' && d.kind === 'item') && !game.printDone.some((d) => d.kind === 'junk'));
  check('a print_done the game never answered is sent again, once answered it stops', game.printDone.filter((d) => d.id === 10).length === 2 && pv && pv.tries === 2 && /^ok: printing friend/.test(pv.game || ''));
  check('rows carry the log version', rounds.every((r) => r.v));
  let bad = 0;
  for (const c of checks) { if (!c.ok) bad++; console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what); }
  if (bad && process.env.VERBOSE !== undefined) console.log(JSON.stringify({ windows: game.windows, builds: game.builds, reads: game.reads, designs: game.designs, logs: game.logs }, null, 1));
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
}
