// node tools/tests/daily_resume_test.js  (the reload resume in daily.js, with a fake page + database)
// Loads daily.js with a fake page + server; checks the reload resume.
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "../../daily.js"), 'utf8');
function run(server){
  const listeners = {}, sent = [], calls = [];
  const win = { addEventListener(t, f){ (listeners[t] = listeners[t] || []).push(f); }, dispatchEvent(){},
    CDChat: { streamKey(){ return Promise.resolve('k'); } } };
  const ctx = { window: win, console: { log(){} }, setTimeout: (f) => 0, clearTimeout(){}, Date, JSON, Promise, Math, String, Object, Error,
    CustomEvent: function(){}, navigator: {}, document: {},
    fetch(url, o){ const name = url.split('/').pop(); calls.push(name); const j = server(name, JSON.parse(o.body));
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(j)) }); } };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const D = win.CDDaily;
  D.game({ SendMessage(a, b, s){ sent.push(JSON.parse(JSON.parse(s).line)); } });
  D.setup('https://x', 'k', () => 'tester');
  const ask = () => listeners.cdgame.forEach(f => f({ detail: { what: 'daily_ask' } }));
  return { D, sent, calls, ask };
}
const tick = () => new Promise(r => setTimeout(r, 20));
const day = { day: 5, seed: 99, guardians: [], seconds_left: 3600, date_et: '2026-12-16' };
(async () => {
  // open run with 1 lost: resumed with 2 lost, game hears nothing before
  let st = { deaths: 1, run_open: true, run_lost: 1, results: '' };
  let r = run((n) => n === 'get_daily' ? day : n === 'daily_resume' ? (st = { ...st, deaths: 2, run_lost: 2 }, { day: 5, ...st }) : { day: 5, ...st });
  r.ask(); await tick(); await tick();
  const first = r.sent[0];
  if (!r.calls.includes('daily_resume')) throw 'resume not called';
  if (r.sent.some(m => !m.runOpen || m.runLost !== 2)) throw 'game heard old numbers: ' + JSON.stringify(r.sent);
  if (r.D.get().run_lost !== 2 || r.D.get().runDay !== 5) throw 'page state wrong';
  console.log('ok: resumed, game told runOpen with 2 lost (' + r.sent.length + ' lines)');
  // last life: run lost, next dungeon
  st = { deaths: 2, run_open: true, run_lost: 2, results: '' };
  r = run((n) => n === 'get_daily' ? day : n === 'daily_resume' ? (st = { deaths: 3, run_open: false, run_lost: 3, results: 'L' }, { day: 5, ...st }) : { day: 5, ...st });
  r.ask(); await tick(); await tick();
  if (r.sent.some(m => m.runOpen || m.results !== 'L')) throw 'last life: ' + JSON.stringify(r.sent);
  console.log('ok: last life -> results L, not open (next dungeon)');
  // no open run: no resume call
  st = { deaths: 0, run_open: false, run_lost: 0, results: 'W' };
  r = run((n) => n === 'get_daily' ? day : { day: 5, ...st });
  r.ask(); await tick(); await tick();
  if (r.calls.includes('daily_resume') || !r.sent.length) throw 'no open run: ' + r.calls;
  console.log('ok: nothing open, no resume, game told');
  // a second ask (R) never resumes again
  st = { deaths: 1, run_open: true, run_lost: 1, results: '' };
  r = run((n) => n === 'get_daily' ? day : n === 'daily_resume' ? (st = { ...st, run_lost: 2 }, { day: 5, ...st }) : { day: 5, ...st });
  r.ask(); await tick(); await tick(); r.ask(); await tick();
  if (r.calls.filter(c => c === 'daily_resume').length !== 1) throw 'resumed twice';
  console.log('ok: one resume per page');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
