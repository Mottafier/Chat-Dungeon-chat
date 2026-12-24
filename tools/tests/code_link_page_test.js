// The channel box's code step (Mott 2026-12-24): PLAY no longer links a chat by its name alone. It asks for a code
// (chat_link_start), shows "<Channel>, type !chatdungeon 1234 in your chat", waits for the server to hear it
// (twitch-bot link_wait), and only then keeps the stream key and closes. Runs the real index.html in a headless
// browser against a made-up cloud; the game itself is never loaded (the box is opened by hand).
//   node tools/tests/code_link_page_test.js [folder for screenshots]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', '..'), shots = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || /[\\/]play[\\/]/.test(f) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
const checks = [], check = (what, ok) => checks.push({ what, ok: !!ok });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const calls = []; let heard = false, started = 0;
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const req = route.request(), url = req.url(); let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    const json = (j, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(j) });
    if (url.includes('/functions/v1/twitch-bot')) {
      calls.push(body.action);
      if (body.action === 'peek') return json({ ok: true, login: 'ultradan_', name: 'Ultradan_', live: true, viewers: 42 });
      if (body.action === 'link_wait') {
        if (body.code !== '4921' || body.ticket !== 'tick') return json({ ok: false, error: 'bad code' });
        for (let i = 0; i < 100 && !heard; i++) await new Promise((r) => setTimeout(r, 100));
        return heard ? json({ ok: true, key: 'cd_' + 'ab'.repeat(24), login: 'ultradan_', twitch_id: '77', bot: 'ok' }) : json({ ok: false, wait: true });
      }
      return json({ ok: false, error: 'unexpected ' + body.action });
    }
    if (url.includes('/rpc/chat_link_start')) { started++; calls.push('chat_link_start'); return json({ code: '4921', ticket: 'tick', seconds: 120 }); }
    if (url.includes('supabase.co')) return json(null);
    return route.abort();
  });
  await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.body.classList.add('asking'); document.getElementById('ask').hidden = false; });
  await page.fill('#askCh', 'ultradan_');
  await page.waitForFunction(() => !document.getElementById('askGo').disabled, null, { timeout: 8000 });
  if (shots) await page.screenshot({ path: path.join(shots, '1_channel.png') });
  await page.click('#askGo');
  await page.waitForFunction(() => !document.getElementById('askCode').hidden, null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const seen = await page.evaluate(() => ({ who: document.getElementById('askWho').textContent, cmd: document.getElementById('askCmd').textContent,
    wait: document.getElementById('askWait').textContent, left: document.getElementById('askLeft').textContent,
    firstHidden: getComputedStyle(document.getElementById('askH')).display === 'none' && getComputedStyle(document.querySelector('.ask-row')).display === 'none',
    key: sessionStorage.getItem('cdCodeLink'), fits: document.getElementById('askCode').getBoundingClientRect().bottom < innerHeight }));
  if (shots) await page.screenshot({ path: path.join(shots, '2_code.png') });
  check('PLAY asks for a code, never links by the name alone', started === 1 && !calls.includes('link_name'));
  check('the screen names the channel as Twitch spells it', seen.who === 'Ultradan_,');
  check('it shows the line to type', seen.cmd === '!chatdungeon 4921');
  check('it says whose chat it listens to, with the time left', /Ultradan_/.test(seen.wait) && /^[0-2]:\d\d$/.test(seen.left));
  check('the channel question steps away and the code step fits the screen', seen.firstHidden && seen.fits);
  check('nothing is linked before the code is heard', !seen.key && calls.includes('link_wait'));
  // "Wrong channel?" goes back, and a late answer to the old code links nothing
  await page.click('#askBack');
  const back = await page.evaluate(() => ({ code: document.getElementById('askCode').hidden, row: getComputedStyle(document.querySelector('.ask-row')).display !== 'none' }));
  check('"Wrong channel?" goes back to the channel question', back.code && back.row);
  await page.waitForFunction(() => !document.getElementById('askGo').disabled, null, { timeout: 8000 });
  await page.click('#askGo');
  await page.waitForFunction(() => !document.getElementById('askCode').hidden, null, { timeout: 8000 });
  heard = true;
  await page.waitForFunction(() => document.getElementById('ask').hidden, null, { timeout: 15000 }).catch(() => {});
  const end = await page.evaluate(() => ({ hidden: document.getElementById('ask').hidden, link: JSON.parse(sessionStorage.getItem('cdCodeLink') || 'null'), asking: document.body.classList.contains('asking') }));
  check('once the server hears the code the box closes by itself', end.hidden && !end.asking);
  check('...and this tab keeps the channel and its key', end.link && end.link.login === 'ultradan_' && /^cd_/.test(end.link.key) && end.link.twitch_id === '77');
  // a small window: the code step still fits
  await page.setViewportSize({ width: 900, height: 600 });
  await page.evaluate(() => { sessionStorage.removeItem('cdCodeLink'); document.body.classList.add('asking'); document.getElementById('ask').hidden = false; document.getElementById('askCh').dispatchEvent(new Event('input')); });
  heard = false;
  await page.waitForFunction(() => !document.getElementById('askGo').disabled, null, { timeout: 8000 });
  await page.click('#askGo');
  await page.waitForFunction(() => !document.getElementById('askCode').hidden, null, { timeout: 8000 });
  const small = await page.evaluate(() => { const b = document.getElementById('askBack').getBoundingClientRect(), c = document.querySelector('.ask-cmd').getBoundingClientRect(), k = document.getElementById('askSkip').getBoundingClientRect();
    return b.bottom <= k.top + 1 && c.left >= 0 && c.right <= innerWidth; });
  if (shots) await page.screenshot({ path: path.join(shots, '3_small.png') });
  check('at 900 x 600 the code fits and stays clear of the bottom link', small);
  await browser.close(); srv.close();
  checks.forEach((c) => console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what));
  const bad = checks.filter((c) => !c.ok).length;
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
