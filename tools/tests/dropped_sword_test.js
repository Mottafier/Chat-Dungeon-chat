// A sword chat asked for stays a sword, dropped by an enemy or out of a printer, in the browser game as on the PC.
// Runs the real browser-chat.js against a made-up cloud and a made-up game (nothing online, no browser, no window):
//   node tools/tests/dropped_sword_test.js [path to browser-chat.js]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', '..', 'browser-chat.js');

const weapon = (name, melee) => ({ name, melee, parts: [{ shape: 'cube' }], abilities: [{ name: 'A', trigger: melee === 'none' ? 'fire' : 'hit', steps: [{ op: 'damage', damage: 40 }], branches: [] }] });
// what the cloud answers for each line of chat's: [the design, the saved row it reuses (0 = designed now)]
const designs = {
  'dark sword': [weapon('Dark Sword', 'sword'), 0],
  'saved flaming sword': [weapon('Flaming Sword', 'sword'), 77],
  'staff that shoots poison': [weapon('Poison Staff', 'none'), 0],
  'a giant hammer': [weapon('Giant Hammer', 'hammer'), 0],
  'saved axe': [weapon('Saved Axe', 'axe'), 78],
};
const drops = [{ id: 1, kind: 'weapon', text: 'dark sword', user: 'viewer' }, { id: 2, kind: 'weapon', text: 'saved flaming sword', user: 'viewer' },
  { id: 3, kind: 'weapon', text: 'staff that shoots poison', user: 'viewer' }];
const prints = [{ id: 1, text: 'a giant hammer', user: 'viewer', chatId: 5 }, { id: 2, text: 'saved axe', user: 'viewer', chatId: 6 }];
const done = {}, calls = {}, listeners = {};
const store = { 'cdStreamKey:tester': 'cd_test', cdTwTok: 'token' };
const reply = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
function cloud(url, opt) {
  const body = opt && opt.body ? JSON.parse(opt.body) : {}, rpc = (/\/rpc\/(\w+)/.exec(url) || [])[1];
  if (url.includes('oauth2/validate')) return reply({ client_id: 'cid', login: 'tester', scopes: [] });
  if (url.includes('helix/streams')) return reply({ data: [{ id: 1 }] });
  if (rpc === 'browser_room') return reply('TEST');
  if (rpc === 'browser_take_requests') return reply([]);
  if (rpc) return reply(null);
  if (body.action === 'print_read') return reply({ ok: true, kind: 'weapon', power: 5, name: body.text });
  if (body.action === 'design' && designs[body.text]) {
    calls[body.text] = (calls[body.text] || 0) + 1;
    return reply({ ok: true, design: JSON.parse(JSON.stringify(designs[body.text][0])), reused: designs[body.text][1] });
  }
  return reply({}, false);
}
const win = {
  fetch: cloud, setTimeout, clearTimeout, setInterval, clearInterval, AbortController, TextEncoder, URL,
  console: { log: (...a) => { if (process.env.VERBOSE) console.log(...a); }, warn() {}, error: console.error },
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
  unityInstance: { SendMessage(o, f, json) {
    const env = JSON.parse(json), m = JSON.parse(env.line);
    const r = { ok: true, open: true, building: true, runFirstId: 1, drops, prints };  // (building: no roulette in the way)
    if (m.type === 'drop_done' || m.type === 'print_done') done[m.type + m.id] = m;
    setTimeout(() => fire('cdbridge', { id: env.id, reply: JSON.stringify(r) }), 1);
  } },
};
function fire(n, detail) { (listeners[n] || []).forEach((f) => f({ detail })); }
win.window = win; win.globalThis = win;
vm.runInContext(fs.readFileSync(file, 'utf8'), vm.createContext(win), { filename: file });
win.CDChat.setup('https://cloud.test', 'anon');
fire('cdgame', { what: 'bridge' });
win.CDChat.start('tester');

const want = [...drops.map((d) => ['dropped', 'drop_done' + d.id, d.text]), ...prints.map((p) => ['printed', 'print_done' + p.id, p.text])];
const started = Date.now();
const timer = setInterval(() => {
  if (!want.every((w) => done[w[1]]) && Date.now() - started < 20000) return;
  clearInterval(timer);
  let bad = 0;
  for (const [how, key, text] of want) {
    const m = done[key], melee = designs[text][0].melee, why = [];
    if (!m || !m.weapon) why.push('no weapon reached the game');
    else if (m.weapon.melee !== melee) why.push('melee "' + m.weapon.melee + '", the design said "' + melee + '"');
    if (calls[text] !== 1) why.push('designed ' + (calls[text] || 0) + ' times');
    if (why.length) bad++;
    console.log((why.length ? 'FAIL ' : 'ok   ') + how + ' "' + text + '": ' + (why.join('; ') || (melee === 'none' ? 'a gun' : 'a ' + melee)));
  }
  console.log(bad ? 'FAIL ' + bad + ' of ' + want.length : 'PASS ' + want.length + ' of ' + want.length);
  process.exit(bad ? 1 : 0);
}, 50);
