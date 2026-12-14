// Gifts of chat-made items in the browser game (bug of 2026-12-14: every one was refunded).
// Runs the real browser-chat.js against a made-up cloud and a made-up game (nothing online, no browser, no window):
//   node tools/tests/item_gift_test.js [path to browser-chat.js] [--items saved_items.json]
// --items: rows as creation_by_id answers them, to put real saved items through as well.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const args = process.argv.slice(2), at = args.indexOf('--items');
const extra = at >= 0 ? JSON.parse(fs.readFileSync(args.splice(at, 2)[1], 'utf8')) : [];
const file = args[0] || path.join(__dirname, '..', '..', 'browser-chat.js');

const ability = (trigger) => ({ name: 'A', trigger, steps: [{ op: 'heal', at: 'self', amount: 999 }], branches: [] });
const saved = {
  1: { id: 1, name: 'Healing Lime', creator: 'maker', design: { name: 'Healing Lime', use: 'drink', harmful: false, parts: [{ shape: 'sphere' }], abilities: [ability('now')] } },
  2: { id: 2, name: 'Bee Grenade', creator: 'maker', design: { name: 'Bee Grenade', use: 'throw', harmful: false, fuse: 2, parts: [{ shape: 'sphere' }], abilities: [ability('use')] } },
  3: { id: 3, name: 'No Look', creator: '', design: { name: 'No Look', use: 'drink', abilities: [ability('use')] } },
  4: { id: 4, name: 'Cursed Cup', creator: 'maker', design: { name: 'Cursed Cup', use: 'drink', harmful: true, abilities: [ability('use')] } },
  // (5 is gone from the database; 6 is one the game turns down)
  6: { id: 6, name: 'Refused', creator: 'maker', design: { name: 'Refused', use: 'drink', abilities: [ability('use')] } },
};
const item = (n) => ({ cat: 'db_item', kind: 'item', name: (saved[n] || { name: 'Gone' }).name, preset: 'db_' + n, item_creation: n });
const cases = [
  { id: 11, what: 'a saved drink', pick: item(1), want: 'spawned', kind: 'powerup', field: 'powerup', trigger: 'use' },
  { id: 12, what: 'a saved throwable', pick: item(2), want: 'spawned', kind: 'throwable', field: 'throwable', trigger: 'now' },
  { id: 13, what: 'a saved item with no model', pick: item(3), want: 'spawned', kind: 'powerup', field: 'powerup', trigger: 'use' },
  { id: 14, what: 'a harmful item: refunded', pick: item(4), want: 'failed' },
  { id: 15, what: 'an item no longer saved: refunded', pick: item(5), want: 'failed' },
  { id: 16, what: 'the game says no: refunded', pick: item(6), want: 'failed', kind: 'powerup', field: 'powerup', trigger: 'use' },
  { id: 17, what: 'a run item (as before)', pick: { cat: 'run_item', kind: 'item', name: 'Wish Star', preset: 'wish_star' }, want: 'spawned', kind: 'run_item', runItem: 'wish_star' },
  { id: 18, what: 'limes (as before)', pick: { cat: 'limes', kind: 'item', name: '3 Limes', preset: 'limes' }, want: 'spawned', kind: 'limes' },
];
extra.forEach((row, i) => { saved[row.id] = row; const t = row.design.use === 'throw';
  cases.push({ id: 100 + i, what: 'real item #' + row.id + ' ' + row.name, pick: item(row.id), want: 'spawned', kind: t ? 'throwable' : 'powerup', field: t ? 'throwable' : 'powerup', trigger: t ? 'now' : 'use' }); });

const marks = {}, sent = {}, unknown = {}, listeners = {};
let handed = false;
const store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1 }] });
  if (rpc === 'browser_room') return reply('TEST');
  if (rpc === 'browser_take_requests') { if (handed) return reply([]); handed = true;
    return reply(cases.map((c) => ({ id: c.id, text: c.pick.name, chatter: 'viewer', paid_action: 'drop_item', pick: c.pick }))); }
  if (rpc === 'creation_by_id') return reply(saved[body.q_id] ? [JSON.parse(JSON.stringify(saved[body.q_id]))] : []);
  if (rpc === 'browser_mark_requests') { body.rows.forEach((r) => { marks[r.id] = r; }); return reply(null); }
  if (rpc) return reply(null);
  unknown[url.split('?')[0]] = 1;
  return reply({}, false);
}
const win = {
  fetch: cloud, setTimeout, clearTimeout, setInterval, clearInterval, AbortController, TextEncoder, URL,
  console: { log: (...a) => { if (process.env.VERBOSE) console.log(...a); }, warn() {}, error: console.error },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
  unityInstance: { SendMessage(o, f, json) {
    const env = JSON.parse(json), m = JSON.parse(env.line);
    let r = { ok: true, open: true, building: true, runFirstId: 1 };  // (building: no roulette in the way)
    if (m.type === 'site_gift') {
      const name = m.kind === 'run_item' ? m.runItem : m.kind === 'limes' ? 'limes' : (m[m.kind] || {}).name;
      sent[name] = m; r.ok = name !== 'Refused'; r.message = r.ok ? 'falling' : "Couldn't grant it right now.";
    }
    setTimeout(() => fire('cdbridge', { id: env.id, reply: JSON.stringify(r) }), 1);
  } },
};
function fire(n, detail) { (listeners[n] || []).forEach((f) => f({ detail })); }
win.window = win; win.globalThis = win;
vm.runInContext(fs.readFileSync(file, 'utf8'), vm.createContext(win), { filename: file });
win.CDChat.setup('https://cloud.test', 'anon');
fire('cdgame', { what: 'bridge' });
win.CDChat.start('tester');

const started = Date.now();
const timer = setInterval(() => {
  if (!cases.every((c) => marks[c.id]) && Date.now() - started < 30000) return;
  clearInterval(timer);
  let bad = 0;
  for (const c of cases) {
    const m = marks[c.id] || { status: 'never answered' }, key = c.kind === 'run_item' ? c.runItem : c.kind === 'limes' ? 'limes' : ((saved[c.pick.item_creation] || {}).design || {}).name;
    const g = sent[key], why = [];
    if (m.status !== c.want) why.push('status ' + m.status + ', wanted ' + c.want);
    if (c.want === 'spawned' && c.kind !== 'limes' && m.thing !== c.pick.name.slice(0, 60)) why.push('the website is told "' + m.thing + '"');
    if (!c.kind && g) why.push('it was sent to the game');
    if (c.kind && !g) why.push('nothing reached the game');
    if (c.kind && g) {
      if (g.kind !== c.kind || g.site !== 'random_item' || g.user !== 'viewer') why.push('sent as ' + g.kind + ' / ' + g.site);
      if (c.field && !(g[c.field] && g[c.field].abilities.every((a) => a.trigger === c.trigger))) why.push('wrong design or trigger');
      if (c.runItem && g.runItem !== c.runItem) why.push('wrong run item');
    }
    if (why.length) bad++;
    console.log((why.length ? 'FAIL ' : 'ok   ') + c.what + (why.length ? ': ' + why.join('; ') : ''));
  }
  console.log(bad ? 'FAIL: ' + bad + ' of ' + cases.length : 'PASS: ' + cases.length + ' of ' + cases.length);
  process.exit(bad ? 1 : 0);
}, 100);
