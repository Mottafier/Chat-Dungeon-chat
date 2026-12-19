// Device type, browser and OS by family (track.js cdDevice, 2026-12-19, Mott: "yes, record device type"), from real user
// agents, plus the one call a page load makes to site_device (never from a frame, never with the user agent itself).
//   node tools/tests/device_test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'track.js'), 'utf8');
function load(o) {
  const calls = [], timers = [];
  const win = { innerWidth: 800, innerHeight: 600, addEventListener() {}, frameElement: null };
  win.top = o.frame ? {} : win; win.window = win;
  const ctx = { window: win, location: { hostname: 'chatdungeon.io', pathname: '/live/x', search: '', host: 'chatdungeon.io', href: 'https://chatdungeon.io/live/x' },
    document: { hidden: false, addEventListener() {} }, navigator: { userAgent: o.ua || '', maxTouchPoints: o.touch | 0 },
    localStorage: { getItem: (k) => (o.store || {})[k] || null }, URL, JSON, Math, Date, String, Object,
    fetch: (u, opt) => { calls.push({ u, body: JSON.parse(opt.body) }); return Promise.resolve({}); },
    setTimeout: (f) => timers.push(f), setInterval() {} };
  vm.createContext(ctx); vm.runInContext(src, ctx); timers.forEach((f) => f());
  return { device: win.cdDevice, calls };
}
const d = load({}).device;
const cases = [
  ['iPad Chrome (adrian)', 'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.0.0 Mobile/15E148 Safari/604.1', 5, 'tablet chrome ios'],
  ['iPad desktop-mode Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15', 5, 'tablet safari ios'],
  ['Mac Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Safari/605.1.15', 0, 'pc safari mac'],
  ['iPhone Safari (nexzo)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1', 5, 'phone safari ios'],
  ['Windows Chrome (silv3r)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 0, 'pc chrome windows'],
  ['Windows Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0', 0, 'pc edge windows'],
  ['Windows Opera', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 OPR/120.0.0.0', 0, 'pc opera windows'],
  ['Android phone Chrome', 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36', 5, 'phone chrome android'],
  ['Android tablet Chrome', 'Mozilla/5.0 (Linux; Android 15; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 5, 'tablet chrome android'],
  ['Samsung Internet phone', 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36', 5, 'phone samsung android'],
  ['Firefox Linux', 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 0, 'pc firefox linux'],
  ['Firefox iOS', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15', 5, 'phone firefox ios'],
  ['Chromebook', 'Mozilla/5.0 (X11; CrOS x86_64 16000.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 0, 'pc chrome chromeos'],
  ['Twitch app webview', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitch/22.1', 5, 'phone twitch app ios'],
  ['Kindle Silk', 'Mozilla/5.0 (Linux; Android 11; KFTRWI) AppleWebKit/537.36 (KHTML, like Gecko) Silk/130.0 like Chrome/130.0.0.0 Safari/537.36', 5, 'tablet chrome android'],
];
let bad = 0;
for (const [what, ua, touch, want] of cases) { const r = d(ua, touch); const got = r.device + ' ' + r.browser + ' ' + r.os;
  const ok = got === want; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok ? '' : ': got ' + got + ', want ' + want)); }
const signed = load({ ua: cases[0][1], touch: 5, store: { cdTok: 'abc', cdTokName: 'adrian' } }).calls;
const c1 = signed.filter((c) => /site_device$/.test(c.u));
const ok1 = c1.length === 1 && c1[0].body.q_device === 'tablet' && c1[0].body.q_os === 'ios' && c1[0].body.q_name === 'adrian' && c1[0].body.q_token === 'abc' && !JSON.stringify(c1[0].body).includes('Mozilla');
if (!ok1) bad++; console.log((ok1 ? 'ok   ' : 'FAIL ') + 'one site_device call a page load, signed in: the token, never the user agent');
const frame = load({ ua: cases[0][1], touch: 5, frame: true }).calls.filter((c) => /site_device$/.test(c.u));
const ok2 = frame.length === 0; if (!ok2) bad++; console.log((ok2 ? 'ok   ' : 'FAIL ') + 'a frame (Shop popup, sign-in) sends none');
console.log(bad ? 'FAIL: ' + bad : 'PASS: ' + (cases.length + 2) + ' of ' + (cases.length + 2)); process.exit(bad ? 1 : 0);
