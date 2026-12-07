/* Chat in the browser game (2026-12-07, Mott: anyone can play with their own chat on chatdungeon.io).
   On Mott's PC, Tools/chat.py hands the game its Twitch chat and runs the roulette. In the browser this page plays that
   part, for the streamer signed in here, from the chat the page already reads (the bar's anonymous Twitch socket):
     - every line goes into the game as a "chat" message (the game shows it, keeps it, may burn it in a draw);
     - the roulette's windows run as chat.py's pool_ticker: when the game's ready pool (poolReady / poolCap on every
       reply) is short, the Chat Dungeon bot posts its heads-up, then GO, and every line sent in those 10 s is the draw;
     - ONLY those window lines are ever read (the CHAT READ RULE), in ONE call to the cloud designer's "read" action;
       one idea per chatter, at random, as many as the pool lacks, go to the game's roulette ("pool_draw"), are designed
       by the cloud designer and handed over as "bank" grants that wait for a fight room.
   The game talks through TerminalModelSpawner.Web.cs: SendMessage BridgeIn {id, line} in, a "cdbridge" event back.
   The cloud calls carry the streamer's stream key, made by access_key from their Twitch sign-in (cdTwTok): a key like
   that is rate limited and can only design and post the bot's two fixed lines (creations.sql "Access requests").
   Nothing here runs unless the game is up, the streamer is signed in and their chat is open. */
(function(){
  'use strict';
  var CD = window.CDChat = {};
  var cfg = { url: '', key: '' };
  var on = false, channel = '', seq = 0, waits = {}, misses = 0, ticking = false;
  var gs = { open: false, roomFights: false, poolReady: 0, poolCap: 0, finale: '', frozen: false, chatOff: false, call: '', run: 0 };
  var pool = [];          /* lines that could be ideas, unread: {id, user, words, shown, at} (newest last) */
  var designing = {};     /* message id -> the run it is designed for */
  var quietUntil = 0, windowBusy = false, offUntil = 0, keyAsked = 0;
  var bridgeUp = false;   /* the game build takes lines from the page (it says "bridge" as it starts: older builds never do) */
  window.addEventListener('cdgame', function(e){ if(e.detail && e.detail.what === 'bridge') bridgeUp = true; });

  var WARN = 15, LISTEN = 10, QUIET = 45, WINDOW_MAX = 60, POOL_MAX = 200, MIN_LETTERS = 3;
  var BOTS = { chatdungeonio: 1, nightbot: 1, streamelements: 1, moobot: 1, fossabot: 1, streamlabs: 1, soundalerts: 1, wizebot: 1, sery_bot: 1, kofistreambot: 1 };
  /* chat.py chatter_only: plainly not a request, never read (keep in step) */
  var REACTION = ('lol lul lel lmao lmfao kek kekw xd haha hahaha ha hah omg omfg wtf rip gg ggs w l bruh bro pog poggers pogchamp lets go letsgo ' +
    'nice nooo no yes yo ayo sheesh wow damn dang oof f monkas pepega omegalul icant dead im ded crying clip it that lmaoo true real fr ong same ' +
    'based yikes ez gz ty hi hello hey o7 wp rofl jk ok okay k hmm huh what why how mott chat').split(' ');
  var REACT = {}; REACTION.forEach(function(w){ REACT[w] = 1; });
  var BOT_COMMANDS = {}; ('lurk unlurk discord socials uptime followage followers commands help so shoutout points watchtime schedule song ' +
    'songrequest sr youtube twitter tiktok instagram prime sub subs rank hug bonk quote title game time clip vote').split(' ').forEach(function(w){ BOT_COMMANDS[w] = 1; });
  var EVENT_VOTES = { '!red': 1, '!gold': 1, '!teal': 1, '!green': 1, '!violet': 1, '!blue': 1, '!yes': 1, '!no': 1 };

  function log(t){ try{ console.log('[chat] ' + t); }catch(e){} }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function load(k){ try{ return localStorage.getItem(k) || ''; }catch(e){ return ''; } }
  function store(k, v){ try{ if(v) localStorage.setItem(k, v); else localStorage.removeItem(k); }catch(e){} }

  function chatterOnly(text){
    var s = String(text || '').trim();
    if(s.charAt(0) === '@') return 'a reply';
    var m = /^\s*!([A-Za-z][\w-]{0,30})/.exec(s);
    if(m && BOT_COMMANDS[m[1].toLowerCase()]) return 'a bot command';
    if(EVENT_VOTES[s.toLowerCase()]) return 'an event vote';
    var words = s.toLowerCase().match(/[a-z]+/g) || [];
    if(words.length && words.every(function(w){ var q = w.replace(/(.)\1+/g, '$1');
      return REACT[w] || REACT[q] || /^((ha)+h?|(he)+|(lo)+l?|l+m+a+o+|x+d+)$/.test(w); })) return 'just reacting';
    return '';
  }
  function letters(t){ var n = 0; String(t || '').replace(/\p{L}/gu, function(){ n++; return ''; }); return n; }
  /* chat.py design_words: what the reader and the designer get (Twitch emotes out by Twitch's own positions, emoji out) */
  function designWords(text, emotes){
    var cps = Array.from(String(text || ''));
    if(emotes){ String(emotes).split('/').forEach(function(e){ var r = e.split(':')[1] || ''; r.split(',').forEach(function(p){
      var a = p.split('-'), s = +a[0], t = +a[1]; if(isFinite(s) && isFinite(t)) for(var i = s; i <= t && i < cps.length; i++) cps[i] = ' '; }); }); }
    return cps.join('').replace(/\u{E0000}/gu, '').replace(/[\p{Extended_Pictographic}‍️⃣\u{E0000}-\u{E007F}]/gu, ' ')
      .split(/\s+/).filter(Boolean).join(' ').slice(0, 300);
  }

  /* ---- the game: one message in, its reply back (null: no answer). A paused game answers {paused}: sent again. ---- */
  window.addEventListener('cdbridge', function(e){ var d = e.detail || {}, w = waits[d.id]; if(!w) return; delete waits[d.id];
    var r = null; try{ r = d.reply ? JSON.parse(d.reply) : null; }catch(x){ r = null; } w(r); });
  function askOnce(msg, ms){
    var u = window.unityInstance; if(!u || !bridgeUp) return Promise.resolve(null);
    var id = ++seq;
    return new Promise(function(res){
      var t = setTimeout(function(){ if(waits[id]){ delete waits[id]; res(null); } }, ms || 6000);
      waits[id] = function(r){ clearTimeout(t); res(r); };
      try{ u.SendMessage('TerminalModelSpawner', 'BridgeIn', JSON.stringify({ id: id, line: JSON.stringify(msg) })); }
      catch(x){ clearTimeout(t); delete waits[id]; res(null); }
    });
  }
  function ask(msg, ms){
    return askOnce(msg, ms).then(function(r){
      if(r && r.paused) return sleep(500).then(function(){ return on ? ask(msg, ms) : null; });
      if(r) note(r);
      return r;
    });
  }
  function note(r){
    if('call' in r) gs.call = r.call === 'event' ? 'curse' : (r.call || '');
    gs.roomFights = !!r.roomFights; gs.poolReady = r.poolReady | 0; gs.poolCap = r.poolCap | 0;
    gs.finale = r.finale || ''; gs.frozen = !!r.frozen; gs.chatOff = !!r.chatOff;
    var first = r.runFirstId | 0;
    if(first > gs.run){ var had = gs.run; gs.run = first; if(had) newRun(); }
  }
  function newRun(){ pool = []; designing = {}; quietUntil = 0; log('new run: everything waiting is dropped'); }
  function designingNow(){ var n = 0; for(var k in designing) if(designing[k] === gs.run) n++; return n; }
  function canCall(){ return on && gs.open && gs.roomFights && !gs.finale && !gs.frozen && !gs.chatOff && gs.call === 'normal' && Date.now() >= offUntil; }

  /* ---- the cloud: stream key, designer, bot ---- */
  function headers(){ var h = { 'Content-Type': 'application/json', apikey: cfg.key }; if(cfg.key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + cfg.key; return h; }
  function cloud(fn, body, ms){
    var c = window.AbortController ? new AbortController() : null, t = c ? setTimeout(function(){ c.abort(); }, ms || 30000) : 0;
    return fetch(cfg.url + '/functions/v1/' + fn, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: c ? c.signal : undefined })
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ clearTimeout(t); j.status = r.status; return j; }); },
            function(e){ clearTimeout(t); return { ok: false, status: 0, error: String(e && e.message || e) }; });
  }
  function keyName(){ return 'cdStreamKey:' + channel; }
  function streamKey(fresh){
    var k = load(keyName()); if(k && !fresh) return Promise.resolve(k);
    var tw = load('cdTwTok'); if(!/^[A-Za-z0-9]+$/.test(tw)) return Promise.resolve('');
    if(Date.now() - keyAsked < 70000) return Promise.resolve(k);  /* (access_key: one new key a minute) */
    keyAsked = Date.now();
    return fetch(cfg.url + '/rest/v1/rpc/access_key', { method: 'POST', headers: headers(), body: JSON.stringify({ q_twitch_token: tw }) })
      .then(function(r){ return r.json().then(function(j){ if(r.ok && typeof j === 'string' && j.indexOf('cd_') === 0){ store(keyName(), j); return j; }
        log('no stream key: ' + ((j && j.message) || r.status)); return ''; }); }, function(){ return ''; });
  }
  /* a cloud call with the key; a refused key gets a new one once (its old one may have been replaced elsewhere) */
  function keyed(fn, body, ms){
    return streamKey(false).then(function(k){ if(!k) return { ok: false, status: 401, error: 'no stream key' };
      return cloud(fn, Object.assign({ stream_key: k }, body), ms).then(function(r){
        if(r.status !== 401 && r.error !== 'bad key') return r;
        return streamKey(true).then(function(k2){ if(!k2 || k2 === k){ offUntil = Date.now() + 10 * 60000; log('the stream key was refused (over its limit, or switched off): roulette paused 10 min'); return r; }
          return cloud(fn, Object.assign({}, body, { stream_key: k2 }), ms); }); }); });
  }
  function bot(line, seconds, until){
    /* the Chat Dungeon bot's fixed line in this channel; waits its turn on the shared budget while until() holds */
    return keyed('twitch-bot', { line: line, seconds: seconds }, 10000).then(function(r){
      if(r.ok) return true;
      if(r.wait > 0 && until()) return sleep(Math.min(10, r.wait) * 1000).then(function(){ return bot(line, seconds, until); });
      if(r.error) log('bot: ' + r.error + (r.error === 'not allowed' ? ' (sign in with Twitch again to allow the bot)' : ''));
      return false;
    });
  }
  function banner(kind, seconds){ ask({ type: 'pool_window', kind: kind, nextSpawn: seconds || 0 }); }
  function rest(ms, run){ var end = Date.now() + ms;
    return (function wait(){ if(gs.run !== run || !on) return Promise.resolve(false); if(Date.now() >= end) return Promise.resolve(true);
      return sleep(250).then(wait); })(); }

  /* ---- one window: heads-up, GO, 10 s of lines, ONE read, the draw, the designs ---- */
  function windowRun(){
    windowBusy = true;
    var run = gs.run, opened = 0;
    return bot('warn', WARN, canCall).then(function(){ banner('warn', WARN); return rest(WARN * 1000, run); })
      .then(function(ok){ if(!ok) return false; return bot('open', LISTEN, canCall).then(function(){ opened = Date.now(); banner('open', LISTEN); return rest(LISTEN * 1000, run); }); })
      .then(function(ok){
        banner('closed');
        if(!ok || gs.run !== run) return;
        var lines = pool.filter(function(x){ return x.at >= opened; }).slice(-WINDOW_MAX);
        pool = pool.filter(function(x){ return x.at < opened; }).slice(-POOL_MAX);
        if(!lines.length){ ask({ type: 'pool_draw', ids: [] }); quietUntil = Date.now() + QUIET * 1000; log('window: nobody sent a line'); return; }
        return keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }) }, 45000).then(function(r){
          if(gs.run !== run) return;
          var ideas = [];
          (r.results || []).forEach(function(x){ var l = lines[(x.n | 0) - 1]; if(l && x.kind === 'thing') ideas.push({ line: l, repeat: !!x.repeat }); });
          /* one entry per chatter: their FIRST idea in the window; at random, repeats only to fill up (chat.py take_ideas) */
          var first = {}, entries = [];
          ideas.forEach(function(i){ var u = i.line.user.toLowerCase(); if(!first[u]){ first[u] = 1; entries.push(i); } });
          for(var a = entries.length - 1; a > 0; a--){ var b = Math.floor(Math.random() * (a + 1)), t = entries[a]; entries[a] = entries[b]; entries[b] = t; }
          entries.sort(function(p, q){ return (p.repeat ? 1 : 0) - (q.repeat ? 1 : 0); });
          var need = Math.max(0, gs.poolCap - gs.poolReady - designingNow());
          var picks = entries.slice(0, need).map(function(i){ return i.line; });
          ask({ type: 'pool_draw', ids: picks.map(function(l){ return l.id; }) });
          log('window: ' + lines.length + ' lines read, ' + ideas.length + ' ideas, ' + picks.length + ' picked' + (r.ok ? '' : ' (read failed: ' + (r.error || r.status) + ')'));
          if(!picks.length) quietUntil = Date.now() + QUIET * 1000;
          picks.forEach(function(l){ design(l, run); });
        });
      })
      .catch(function(e){ log('window failed: ' + e); })
      .then(function(){ windowBusy = false; });
  }
  function design(l, run){
    designing[l.id] = run;
    ask({ type: 'pool_designing', id: l.id, user: l.user, text: l.shown });
    keyed('design-enemy', { action: 'design', text: l.words }, 150000).then(function(r){
      if(gs.run !== run) return;
      var g = { type: 'grant', id: l.id, kind: 'bank', immediate: false, text: l.words };
      if(r.ok && r.design){ g.model = r.design; g.madeBy = r.design.madeBy || ''; log('designed "' + l.words + '": ' + (r.design.name || '')); }
      else { g.kind = 'none'; g.reason = 'the designer could not make it'; log('design failed for "' + l.words + '": ' + (r.error || r.status)); }
      return ask(g);
    }).catch(function(e){ log('design failed: ' + e); })
      .then(function(){ setTimeout(function(){ delete designing[l.id]; }, 2500); });   /* (counted until a poll shows it ready) */
  }

  function tick(){
    if(!on){ ticking = false; return; }
    if(!windowBusy && canCall() && Date.now() >= quietUntil && gs.poolCap - gs.poolReady - designingNow() > 0) windowRun();
    setTimeout(tick, 500);
  }
  function pollLoop(){
    if(!on) return;
    ask({ type: 'poll', nextSpawn: -1, twitch: 1, label: channel }, 3000).then(function(r){
      misses = r ? 0 : misses + 1;
      if(r) gs.open = true; else if(misses >= 4) gs.open = false;
      setTimeout(pollLoop, 1000);
    });
  }

  /* ---- what the page calls ---- */
  CD.setup = function(url, key){ cfg.url = String(url || '').replace(/\/+$/, ''); cfg.key = String(key || ''); };
  /* the signed-in streamer's chat is open (their own channel) */
  CD.start = function(ch){
    ch = String(ch || '').toLowerCase();
    if(!/^[a-z0-9_]{3,25}$/.test(ch) || !cfg.url) return;
    if(on && channel === ch) return;
    channel = ch; on = true; misses = 0; gs.open = false;
    log('chat for #' + ch + ' goes into the game');
    pollLoop();
    if(!ticking){ ticking = true; tick(); }
  };
  CD.stop = function(){ on = false; gs.open = false; for(var k in waits){ var w = waits[k]; delete waits[k]; w(null); } };
  /* one Twitch line from the bar's socket: tags (IRC tags), login, text */
  CD.line = function(tags, login, text){
    if(!on || !window.unityInstance || !bridgeUp) return;
    login = String(login || '').toLowerCase();
    if(BOTS[login]) return;
    tags = tags || {};
    var user = tags['display-name'] || login, color = tags.color || '', badges = String(tags.badges || '').split(',').filter(Boolean);
    var call = gs.call, at = Date.now();
    ask({ type: 'chat', user: user, color: color, badges: badges, text: text }).then(function(r){
      if(!r || !r.ok || !r.id) return;
      if(r.clowned || r.genie || r.spoken) return;                       /* (chat.py's own features: not read here) */
      if(r.ballot && /^#?[123]$/.test(String(text).trim())) return;
      if(!call || chatterOnly(text)) return;                              /* nothing asked for, or plainly just chat */
      var words = designWords(text, tags.emotes);
      if(letters(words) < MIN_LETTERS){ ask({ type: 'grant', id: r.id, kind: 'none', reason: 'too short to be a request' }); return; }
      pool.push({ id: r.id, user: user, words: words, shown: text, at: at });
      if(pool.length > POOL_MAX) pool.splice(0, pool.length - POOL_MAX);
    });
  };
  CD.state = function(){ return { on: on, channel: channel, game: gs, waiting: pool.length, designing: designingNow() }; };
})();
