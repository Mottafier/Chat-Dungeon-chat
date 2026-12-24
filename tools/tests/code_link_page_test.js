// The channel box's code step (Mott 2026-12-24): PLAY no longer links a chat by its name alone. It asks for a code
// (chat_link_start), shows "<Channel>, type !chatdungeon in your chat" (with this screen's number only when the server can't tell whose screen it is), waits for the server to hear it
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
  const calls = []; let heard = false, started = 0, plain = true, alone = true, crowd = false, playing = false;
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const req = route.request(), url = req.url(); let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    const json = (j, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(j) });
    if (url.includes('/functions/v1/twitch-bot')) {
      calls.push(body.action);
      if (body.action === 'peek') return json({ ok: true, login: 'ultradan_', name: 'Ultradan_', live: true, viewers: 42, ...(plain ? { plain: true } : {}) });
      if (body.action === 'link_wait') {
        if (body.code !== '4921' || body.ticket !== 'tick') return json({ ok: false, error: 'bad code' });
        if (crowd) { crowd = false; return json({ ok: false, wait: true, crowd: true }); }
        for (let i = 0; i < 100 && !heard; i++) await new Promise((r) => setTimeout(r, 100));
        return heard ? json({ ok: true, key: 'cd_' + 'ab'.repeat(24), login: 'ultradan_', twitch_id: '77', bot: 'ok' }) : json({ ok: false, wait: true });
      }
      return json({ ok: false, error: 'unexpected ' + body.action });
    }
        if (url.includes('/rpc/chat_link_start')) { started++; calls.push('chat_link_start'); return json({ code: '4921', ticket: 'tick', seconds: 120, ...(alone === null ? {} : { alone }), ...(playing ? { playing: true } : {}) }); }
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
    wait: document.getElementById('askWait').textContent, nick: document.getElementById('askNick').textContent, clock: /\d:\d\d/.test(document.getElementById('askCode').textContent),
    firstHidden: getComputedStyle(document.getElementById('askH')).display === 'none' && getComputedStyle(document.querySelector('.ask-row')).display === 'none',
    key: sessionStorage.getItem('cdCodeLink'), fits: document.getElementById('askCode').getBoundingClientRect().bottom < innerHeight }));
  if (shots) await page.screenshot({ path: path.join(shots, '2_code.png') });
  check('PLAY asks for a code, never links by the name alone', started === 1 && !calls.includes('link_name'));
  check('the screen names the channel as Twitch spells it', seen.who === 'Ultradan_,');
  check('it shows the plain line to type, no number', seen.cmd === '!chatdungeon');
  check('it is drawn as their own chat line, with no countdown clock', seen.nick === 'Ultradan_' && /Waiting/.test(seen.wait) && !seen.clock);
  check('the channel question steps away and the code step fits the screen', seen.firstHidden && seen.fits);
  check('nothing is linked before the code is heard', !seen.key && calls.includes('link_wait'));
  // "Wrong channel?" goes back, and a late answer to the old code links nothing
  await page.click('#askBack');
  const back = await page.evaluate(() => ({ code: document.getElementById('askCode').hidden, row: getComputedStyle(document.querySelector('.ask-row')).display !== 'none' }));
  check('"Not Ultradan_?" goes back to the channel question', back.code && back.row);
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
  // when the number comes back: another screen waiting, the bare line heard in a crowd, or a server that can't say
  const again = async (set) => { await page.click('#askBack'); set();
    await page.evaluate(() => document.getElementById('askCh').dispatchEvent(new Event('input')));
    await page.waitForFunction(() => !document.getElementById('askGo').disabled, null, { timeout: 8000 });
    await page.waitForTimeout(700); await page.click('#askGo');
    await page.waitForFunction(() => !document.getElementById('askCode').hidden, null, { timeout: 8000 });
    await page.waitForTimeout(1200);
    return page.evaluate(() => document.getElementById('askCmd').textContent + '|' + document.getElementById('askWait').textContent); };
  check('another screen already waiting on the channel: the number shows', (await again(() => { alone = false; })).startsWith('!chatdungeon 4921|'));
  const cr = await again(() => { alone = true; crowd = true; });
  check('the bare line heard while two wait: this screen switches to its number and says why', /^!chatdungeon 4921\|Someone else/.test(cr));
  check('a database that does not say "alone" yet: the number shows', (await again(() => { alone = null; })).startsWith('!chatdungeon 4921|'));
  check('a function that does not hear the bare line yet: the number shows', (await again(() => { alone = true; plain = false; })).startsWith('!chatdungeon 4921|'));
  // one game per streamer, and the streamer is never locked out: a channel whose game is open elsewhere still gets the
  // link step, which says so; typing the line moves the game here
  await page.click('#askBack'); playing = true; plain = true; alone = true; heard = false;
  await page.evaluate(() => document.getElementById('askCh').dispatchEvent(new Event('input')));
  await page.waitForFunction(() => !document.getElementById('askGo').disabled, null, { timeout: 8000 });
  await page.waitForTimeout(700); await page.click('#askGo');
  await page.waitForFunction(() => !document.getElementById('askCode').hidden, null, { timeout: 8000 }); await page.waitForTimeout(600);
  const busy = await page.evaluate(() => ({ who: document.getElementById('askWho').textContent, say: document.getElementById('askSay').textContent, cmd: document.getElementById('askCmd').textContent }));
  if (shots) await page.screenshot({ path: path.join(shots, '4_playing.png') });
  check('a channel already playing elsewhere: the link step still shows, and says the game will move here', /^Ultradan_ is already playing in another window/.test(busy.who) && /play here instead/.test(busy.say) && busy.cmd === '!chatdungeon', JSON.stringify(busy));
  heard = true;
  await page.waitForFunction(() => document.getElementById('ask').hidden, null, { timeout: 15000 }).catch(() => {});
  check('...and typing the line links this page', await page.evaluate(() => document.getElementById('ask').hidden && !!sessionStorage.getItem('cdCodeLink')));
  // a refresh mid-game: the tab keeps its link (so the page never asks the streamer to link again)
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const kept = await page.evaluate(() => { const j = JSON.parse(sessionStorage.getItem('cdCodeLink') || 'null'); return !!j && j.login === 'ultradan_' && /^cd_/.test(j.key) && document.getElementById('ask').hidden; });
  check('a refresh keeps this tab\'s link, and the channel question does not come up by itself', kept);
  await browser.close(); srv.close();
  checks.forEach((c) => console.log((c.ok ? 'ok   ' : 'FAIL ') + c.what));
  const bad = checks.filter((c) => !c.ok).length;
  console.log(bad ? 'FAIL: ' + bad + ' of ' + checks.length : 'PASS: ' + checks.length + ' of ' + checks.length);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
