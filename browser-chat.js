/* Chat in the browser game (2026-12-07, Mott: anyone can play with their own chat on chatdungeon.io).
   On Mott's PC, Tools/chat.py hands the game its Twitch chat and runs the roulette. In the browser this page plays that
   part, for the streamer signed in here, from the chat the page already reads (the bar's anonymous Twitch socket):
     - every line goes into the game as a "chat" message (the game shows it, keeps it, may burn it in a draw);
     - the roulette runs as chat.py's timer_ticker (the game's timer mode: roomFights false): after a few calm seconds
       the Chat Dungeon bot posts its heads-up, then GO, and every line sent in those 10 s is the draw;
     - ONLY those window lines are ever read (the CHAT READ RULE), in ONE call to the cloud designer's "read" action;
       one idea per chatter, one picked at random: the box lands on it ("begin_build"), the cloud designer makes it and
       a "spawn" grant brings it in.
   The game talks through TerminalModelSpawner.Web.cs: SendMessage BridgeIn {id, line} in, a "cdbridge" event back.
   The cloud calls carry the streamer's stream key, made by access_key from their Twitch sign-in (cdTwTok): a key like
   that is rate limited and can only design and post the bot's two fixed lines (creations.sql "Access requests").
   Nothing here runs unless the game is up, the streamer is signed in and their chat is open. */
(function(){
  'use strict';
  var CD = window.CDChat = {};
  var cfg = { url: '', key: '' };
  var on = false, channel = '', seq = 0, waits = {}, misses = 0, looping = false, next = -1;
  var gs = { open: false, roomFights: false, building: false, finale: '', frozen: false, chatOff: false, ended: false, call: '', run: 0, gun: 0 };
  var gunDone = 0;        /* the clown's last gun roulette spin run here (the game asks with gunRoulette: see gunRoulette below) */
  var pool = [];          /* lines that could be ideas, unread: {id, user, words, shown, at} (newest last) */
  var offUntil = 0, keyAsked = 0, botSeenAt = 0, chatAt = 0, pausedAt = 0, gap = Math.max(5, +load('cdRouletteGap') || 5), TAB = Math.random().toString(36).slice(2);
  window.addEventListener('pagehide', function(){ closeRoom(true); letGo(); });
  var bridgeUp = false;   /* the game build takes lines from the page (it says "bridge" as it starts: older builds never do) */
  window.addEventListener('cdgame', function(e){ if(e.detail && e.detail.what === 'bridge') bridgeUp = true; });

  var TIMER = 5, OPEN_WAIT = 30, LOCK_STALE = 6000, WARN = 15, LISTEN = 10, QUIET = 45, BUILD_WAIT = 300, WINDOW_MAX = 60, BOX_SHOWN = 8, POOL_MAX = 200, MIN_LETTERS = 3;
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

  /* chat.py emote_spans: Twitch's emote positions (codepoints, inclusive end) as {id, s, n} in UTF-16 units of the text the
     game gets (7TV mark out, trimmed, 500 max): the game draws an emote only where these say, it never reads the words */
  var MAX_MESSAGE = 500;
  function gameText(text){ return String(text || '').replace(/\u{E0000}/gu, '').trim().slice(0, MAX_MESSAGE); }
  function emoteSpans(text, tag){
    var spans = [];
    String(tag || '').split('/').forEach(function(e){ var k = e.indexOf(':'), id = e.slice(0, k); if(k < 1 || !/^[A-Za-z0-9_]{1,80}$/.test(id)) return;
      e.slice(k + 1).split(',').forEach(function(p){ var m = /^(\d+)-(\d+)$/.exec(p); if(m && +m[2] >= +m[1]) spans.push([+m[1], +m[2] + 1, id]); }); });
    if(!spans.length) return [];
    var cps = Array.from(String(text || '')), keep = [], i;
    for(i = 0; i < cps.length; i++) if(cps[i] !== '\u{E0000}') keep.push(i);
    var cleaned = keep.map(function(j){ return cps[j]; }), str = cleaned.join(''), lead = Array.from(str).length - Array.from(str.replace(/^\s+/, '')).length;
    var fin = Array.from(gameText(text)), moved = {};
    keep.forEach(function(old, nw){ moved[old] = nw - lead; });
    function units(k){ return fin.slice(0, k).join('').length; }
    var out = [];
    spans.sort(function(a, b){ return a[0] - b[0]; }).forEach(function(sp){
      if(!(sp[0] in moved) || !((sp[1] - 1) in moved)) return;
      var st = moved[sp[0]], en = moved[sp[1] - 1] + 1;
      if(st < 0 || en > fin.length || en <= st) return;
      out.push({ id: sp[2], s: units(st), n: units(en) - units(st) }); });
    return out;
  }
  /* chat.py twitch_badges.for_line: "set/version url" (Helix channel badges, then global, 2x picture), plain "set/version"
     without one. Asked with the streamer's own sign-in token; the game keeps a url only from static-cdn badges/v1. */
  var badgeSets = {}, badgeAsked = {};
  function badgeLoad(room){
    if(badgeAsked[room]) return; badgeAsked[room] = 1;
    var tok = load('cdTwTok'); if(!/^[A-Za-z0-9]+$/.test(tok)){ badgeAsked[room] = 0; return; }
    clientId(tok).then(function(cid){ if(!cid){ badgeAsked[room] = 0; return; }
      var url = room === 'global' ? 'https://api.twitch.tv/helix/chat/badges/global' : 'https://api.twitch.tv/helix/chat/badges?broadcaster_id=' + encodeURIComponent(room);
      return fetch(url, { headers: { Authorization: 'Bearer ' + tok, 'Client-Id': cid } }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        if(!j || !j.data){ setTimeout(function(){ badgeAsked[room] = 0; }, 300000); return; }
        var m = badgeSets[room] = {};
        j.data.forEach(function(set){ (set.versions || []).forEach(function(v){ var u = v.image_url_2x || v.image_url_1x || '';
          if(/^https:\/\/static-cdn\.jtvnw\.net\/badges\/v1\/[0-9a-fA-F-]{8,64}\/[1-3]$/.test(u)) m[set.set_id + '/' + v.id] = u; }); });
        log('badges for ' + (room === 'global' ? 'everyone' : 'this channel') + ': ' + Object.keys(m).length); });
    }).catch(function(){ badgeAsked[room] = 0; });
  }
  /* this channel's and everyone's badges before the first line comes in (so it already has its pictures) */
  function badgePrefetch(ch){
    badgeLoad('global');
    var tok = load('cdTwTok'); if(!/^[A-Za-z0-9]+$/.test(tok)) return;
    clientId(tok).then(function(cid){ if(!cid) return;
      return fetch('https://api.twitch.tv/helix/users?login=' + encodeURIComponent(ch), { headers: { Authorization: 'Bearer ' + tok, 'Client-Id': cid } })
        .then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ var id = j && j.data && j.data[0] && j.data[0].id; if(/^\d+$/.test(id || '')) badgeLoad(id); }); }).catch(function(){});
  }
  function badgeList(tag, room){
    room = /^\d+$/.test(room || '') ? room : '';
    if(room) badgeLoad(room); badgeLoad('global');
    var out = [];
    String(tag || '').split(',').forEach(function(item){ var k = item.trim(), p = k.split('/'); if(!p[0] || !p[1] || out.length >= 8 || !/^[\w-]+$/.test(p[0] + p[1])) return;
      var u = (room && badgeSets[room] && badgeSets[room][k]) || (badgeSets.global && badgeSets.global[k]) || '';
      out.push(u ? k + ' ' + u : k); });
    return out;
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
      if(r && r.paused){ pausedAt = Date.now(); return sleep(500).then(function(){ return on ? ask(msg, ms) : null; }); }
      if(r) note(r);
      return r;
    });
  }
  function note(r){
    if('call' in r) gs.call = r.call === 'event' ? 'curse' : (r.call || '');
    gs.roomFights = !!r.roomFights; gs.building = !!r.building;
    gs.finale = r.finale || ''; gs.frozen = !!r.frozen; gs.chatOff = !!r.chatOff;
    gs.gun = r.gunRoulette | 0;   /* (the clown sold a spin of his gun roulette: builds before it never send it) */
    gs.ended = !!r.ended;   /* (dead, game over or won: no run going, so no bot lines and no windows; builds before 12-08 never send it) */
    if((r.teamEvents && r.teamEvents.length) || (r.teamLive && r.teamLive.length)) teamNote(r.teamEvents, r.teamLive);
    var first = r.runFirstId | 0;
    if(first > gs.run){ var had = gs.run; gs.run = first; if(had) newRun(); }
  }
  function newRun(){ pool = []; gunDone = 0; log('new run: everything waiting is dropped'); }
  function stale(id){ return id > 0 && id < gs.run; }   /* (chat.py stale: a line from before this run) */
  /* the timer may count down: the game is in the dungeon on the timer roulette, nothing holds chat, the key works */
  /* the game's pause menu is open (it answers {paused} while it is) */
  function paused(){ return Date.now() - pausedAt < 2000; }
  function canCall(){ return on && gs.open && !paused() && !gs.ended && !gs.roomFights && !gs.finale && !gs.frozen && !gs.chatOff && gs.call === 'normal' && Date.now() >= offUntil; }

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
      if(r.ok){ log('bot posted "' + line + '" in #' + channel); return true; }
      if(r.wait > 0 && until()) return sleep(Math.min(10, r.wait) * 1000).then(function(){ return bot(line, seconds, until); });
      log('bot could not post "' + line + '" in #' + channel + ': ' + (r.error || (r.wait > 0 ? 'no free slot (Twitch\'s shared limit)' : 'status ' + r.status)) +
          (r.reason ? ' (' + r.reason + ')' : '') + (r.error === 'not allowed' ? ': sign in with Twitch again and allow the bot' : ''));
      return false;
    });
  }
  function banner(kind, seconds, gun){ var m = { type: 'pool_window', kind: kind, nextSpawn: seconds || 0 }; if(gun) m.gun = true; return ask(m); }

  /* ---- the timer roulette (chat.py timer_ticker + pool_window, keep in step) ----
     TIMER s of calm (no chat enemy being built, no locked fight: the game's "building"), then the bot's heads-up and the
     game's herald (pool_window warn, 15 s), GO and the box (open, 10 s), closed (the box spins). The window's lines are
     read ONCE; one idea per chatter, new ones before repeats, one picked at random: begin_build lands the box on it, the
     cloud designer makes it and a "spawn" grant brings it in. No idea: pool_draw [] burns the box, next window in 45 s. */
  /* waits ms of game time: the clock holds while the pause menu is open (the game's own banner holds too) */
  function rest(ms, run, stop){ var end = Date.now() + ms, last = Date.now();
    return (function wait(){ if(gs.run !== run || !on || (stop && stop())) return Promise.resolve(false); var now = Date.now(); if(paused()) end += now - last; last = now;
      if(now >= end) return Promise.resolve(true);
      return sleep(250).then(wait); })(); }
  function never(){ return false; }   /* (chat.py's bot never waits its turn in timer mode: pool_can_call needs room fights) */
  /* heads-up, then GO; the window opens when the bot's GO shows up in this chat (chat.py: right after the post lands),
     not on a timer of our own. GO waits its turn on the shared bot budget (Twitch: 20 lines / 30 s for ALL channels,
     public.bot_slot keeps it) for up to OPEN_WAIT s; the heads-up never waits. */
  async function windowOpen(run, gun){
    /* gun: the clown's GUN ROULETTE, the same window with the bot's gun lines and the game's gun skin. An enemy window
       is called off midway (null) the moment the clown sells a spin: the gun roulette goes first. */
    var stop = gun ? null : gunWanted;
    await bot(gun ? 'gun_warn' : 'warn', WARN, never); banner('warn', WARN, gun);
    if(!await rest(WARN * 1000, run, stop)) return null;
    while(on && gs.run === run && paused()) await sleep(250);   /* (no GO into a paused game) */
    if(!on || gs.run !== run || gs.ended){ if(gs.ended) banner('closed', 0, gun); return null; }   /* (died during the heads-up: no GO) */
    var asked = Date.now();
    var posted = await bot(gun ? 'gun_open' : 'open', LISTEN, function(){ return on && gs.run === run && Date.now() - asked < OPEN_WAIT * 1000 && !(stop && stop()); });
    if(!on || gs.run !== run || (stop && stop())) return null;
    if(posted){ var by = Date.now() + 4000; while(botSeenAt < asked && Date.now() < by) await sleep(100); }
    var opened = botSeenAt >= asked ? botSeenAt : Date.now();
    banner('open', LISTEN, gun);
    if(!await rest(Math.max(0, LISTEN * 1000 - (Date.now() - opened)), run, stop)) return null;
    banner('closed', 0, gun);
    return opened;
  }
  /* one roulette per channel: with the game open in two tabs only the tab holding this lock runs windows and posts */
  function lockName(){ return 'cdRoulette:' + channel; }
  function readLock(){ try{ return JSON.parse(load(lockName()) || '{}') || {}; }catch(e){ return {}; } }
  function leader(){
    var v = readLock(), now = Date.now();
    if(v.tab && v.tab !== TAB && now - (v.at || 0) < LOCK_STALE) return false;
    store(lockName(), JSON.stringify({ tab: TAB, at: now }));
    return readLock().tab === TAB;
  }
  function letGo(){ if(channel && readLock().tab === TAB) store(lockName(), ''); }
  /* the window's lines, read in ONE call: -> {pick, others} (pick null: no idea) */
  async function readWindow(opened, run){
    var lines = pool.filter(function(x){ return x.at >= opened && !stale(x.id); }).slice(-WINDOW_MAX);
    pool = pool.filter(function(x){ return x.at < opened; }).slice(-POOL_MAX);
    if(!lines.length){ log('window: nobody sent a line'); return { pick: null, others: [] }; }
    var r = await keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }) }, 45000);
    if(gs.run !== run) return { pick: null, others: [] };
    var ideas = [], seen = {};
    (r.results || []).forEach(function(x){
      var l = lines[(x.n | 0) - 1]; if(!l || seen[l.id]) return; seen[l.id] = 1;
      if(x.kind === 'thing'){ l.hl = Array.isArray(x.highlight) ? x.highlight : []; ideas.push({ line: l, repeat: !!x.repeat }); }
      else if(x.kind === 'none') ask({ type: 'grant', id: l.id, kind: 'none', reason: x.reason || 'not a request' });
    });
    var first = {}, fresh = [];
    ideas.forEach(function(i){ var u = i.line.user.toLowerCase(); if(!first[u]){ first[u] = 1; fresh.push(i); } });
    var news = fresh.filter(function(i){ return !i.repeat; }), from = news.length ? news : fresh;
    var pick = from.length ? from[Math.floor(Math.random() * from.length)].line : null;
    var shown = fresh.slice(-BOX_SHOWN).map(function(i){ return i.line; });
    if(pick && shown.indexOf(pick) < 0) shown = shown.slice(1).concat([pick]);
    log('window: ' + lines.length + ' lines read, ' + fresh.length + ' ideas' + (pick ? ', picked "' + pick.words + '"' : '') + (r.ok ? '' : ' (read failed: ' + (r.error || r.status) + ')'));
    return { pick: pick, others: shown.filter(function(l){ return l !== pick; }).map(function(l){ return { id: l.id, user: l.user, text: l.shown }; }) };
  }
  /* chat.py send_highlights: the reader's key words go orange on the winner card; only words really in the line, 5 at most,
     and only for a line of 20+ words (Mott 2026-11-17) */
  var HIGHLIGHT_MIN_WORDS = 20, HIGHLIGHT_MAX = 5;
  function highlight(line){
    var said = String(line.shown || ''), low = said.toLowerCase();
    if(said.split(/\s+/).filter(Boolean).length < HIGHLIGHT_MIN_WORDS) return;
    var words = [];
    (line.hl || []).forEach(function(w){ w = String(w || '').trim(); var lw = w.toLowerCase();
      if(w.length > 1 && w.length <= 60 && lw !== low.trim() && low.indexOf(lw) >= 0 && words.length < HIGHLIGHT_MAX && words.indexOf(w) < 0) words.push(w); });
    if(words.length) ask({ type: 'highlight', id: line.id, words: words });
  }
  async function spawn(pick, others, run){
    highlight(pick);
    var began = false, giveUp = Date.now() + 60000;
    while(on && Date.now() < giveUp && !stale(pick.id) && gs.run === run){
      var b = await ask({ type: 'begin_build', id: pick.id, user: pick.user, text: pick.shown, tier: 'common', options: others });
      if(b && b.ok){ began = true; break; }
      if(b && b.stale) break;
      await sleep(2000);
    }
    if(!began){ if(!stale(pick.id)) ask({ type: 'grant', id: pick.id, kind: 'none', reason: "the game couldn't spawn it right now" }); return; }
    var r = await keyed('design-enemy', { action: 'design', text: pick.words, chatter: pick.user, source: 'roulette' }, 150000);
    if(stale(pick.id) || gs.run !== run) return;
    var g = { type: 'grant', id: pick.id, kind: 'spawn', immediate: true, text: pick.words };
    if(r.ok && r.design){ g.model = r.design; g.madeBy = r.design.madeBy || ''; log('designed "' + pick.words + '": ' + (r.design.name || '')); }
    else { g.kind = 'none'; g.reason = "Claude couldn't design it"; log('design failed for "' + pick.words + '": ' + (r.error || r.status)); }
    await ask(g, 10000);
  }
  /* ---- the clown's GUN ROULETTE (chat.py gun_roulette, keep in step; the game: World/ClownGuns.cs) ----
     The clown sells spins for lemons. The game asks for one with "gunRoulette" on its replies (the spin's number) and says
     "building" meanwhile, so no enemy window starts; one under way and not yet read is called off ("cancel"). The gun
     window runs as any window (the bot's gun lines, the game's herald and box in their gun skin); ONLY its lines are
     read, in the one "read" call (the CHAT READ RULE); each line gets its kind (gun: true has the reader call only
     GUNS "weapon") and ONLY guns enter the draw (Mott, 2026-12-08: no melee, no enemy ideas made into guns), one per
     chatter, one picked at random. No gun: pool_draw [] with gun (the clown gives the lemons back). A pick: begin_loot roulette + gun; from
     then the enemy roulette goes on, and the gun is designed meanwhile (kind weapon; with clown: true the designer also
     writes what the clown says about it), its card building beside the clown. */
  function gunWanted(){ return on && gs.open && !gs.ended && gs.gun > gunDone; }
  function callOff(){ log('window called off: the clown\'s gun roulette goes first'); return ask({ type: 'pool_window', kind: 'cancel', nextSpawn: 0 }); }
  async function gunRoulette(run){
    var req = gs.gun; gunDone = req; next = -2;
    log('GUN ROULETTE: the clown sold spin ' + req);
    var none = function(){ return ask({ type: 'pool_draw', ids: [], gun: true }); };
    var opened = await windowOpen(run, true);
    if(gs.run !== run) return;
    if(opened === null){ await none(); return; }
    var lines = pool.filter(function(x){ return x.at >= opened && !stale(x.id); }).slice(-WINDOW_MAX);
    pool = pool.filter(function(x){ return x.at < opened; }).slice(-POOL_MAX);
    if(!lines.length){ log('GUN ROULETTE: nobody sent a line'); await none(); return; }
    var r = await keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }), gun: true }, 45000);
    if(gs.run !== run) return;
    var ideas = [], seen = {}, users = {};
    (r.results || []).forEach(function(x){
      var l = lines[(x.n | 0) - 1]; if(!l || seen[l.id]) return; seen[l.id] = 1;
      var u = l.user.toLowerCase();
      if(x.kind === 'weapon' && !users[u]){ users[u] = 1; l.hl = Array.isArray(x.highlight) ? x.highlight : []; ideas.push(l); }
      else ask({ type: 'grant', id: l.id, kind: 'none', reason: x.kind === 'weapon' ? 'another gun idea of theirs is in' : (x.reason || 'not a gun idea') });
    });
    log('GUN ROULETTE: ' + lines.length + ' lines read, ' + ideas.length + ' gun ideas' + (r.ok ? '' : ' (read failed: ' + (r.error || r.status) + ')'));
    if(!ideas.length){ await none(); return; }
    var pick = ideas[Math.floor(Math.random() * ideas.length)];
    var others = ideas.filter(function(l){ return l !== pick; }).slice(-(BOX_SHOWN - 1)).map(function(l){ return { id: l.id, user: l.user, text: l.shown }; });
    highlight(pick);
    var b = await ask({ type: 'begin_loot', roulette: true, gun: true, id: pick.id, kind: 'weapon', user: pick.user, text: pick.shown, label: pick.words, options: others });
    if(!b || !b.ok){   /* (refused once is final: the game gives the lemons back) */
      ask({ type: 'grant', id: pick.id, kind: 'none', reason: "the game couldn't take a gun right now" }); return; }
    log('GUN ROULETTE: "' + pick.words + '" becomes the clown\'s gun');
    /* designed while the enemy roulette goes on (Mott, 2026-12-08): nothing here waits for it */
    keyed('design-enemy', { action: 'design', kind: 'weapon', clown: true, text: pick.words, chatter: pick.user, source: 'roulette' }, 150000).then(function(d){
      if(stale(pick.id) || gs.run !== run) return;
      var g = { type: 'grant', id: pick.id, kind: 'weapon', immediate: true, text: pick.words };
      if(d.ok && d.design){ g.weapon = d.design; g.madeBy = d.design.madeBy || ''; if(d.clownLine) g.clownLine = String(d.clownLine).slice(0, 140);
        log('designed the clown\'s gun "' + pick.words + '": ' + (d.design.name || '')); }
      else { g.kind = 'none'; g.reason = "Claude couldn't design it"; log('gun design failed for "' + pick.words + '": ' + (d.error || d.status)); }
      ask(g, 10000);
    });
  }
  async function timerLoop(){
    while(on){
      if(!gs.open || gs.roomFights){ next = -1; await sleep(500); continue; }
      var run = gs.run, calm = 0, last = Date.now(), go = false;
      while(on){
        var now = Date.now();
        if(gs.frozen && calm) calm += now - last;   /* (time stopped in the game: the countdown holds) */
        last = now;
        if(gs.run !== run){ run = gs.run; calm = 0; }
        if(gunWanted() && !paused() && leader()){ go = true; break; }   /* (the clown's gun roulette goes before anything else) */
        if(gs.building || !canCall() || !leader()){ calm = 0; next = gs.building ? -2 : -1; }
        else { calm = calm || now; var left = Math.max(TIMER, gap) * 1000 - (now - calm); if(left <= 0){ go = true; break; } next = left / 1000; }
        await sleep(250);
      }
      if(!go) break;
      next = -1;
      if(!await streamKey(false)){ offUntil = Date.now() + 60000; log('no stream key yet (sign in with Twitch again): roulette waits a minute'); await sleep(1000); continue; }
      if(gunWanted()){ await gunRoulette(run); continue; }
      var opened = await windowOpen(run);
      if(gs.run !== run) continue;
      if(opened === null){ if(gunWanted()) await callOff(); continue; }
      while(on && gs.building && gs.run === run && !gunWanted()) await sleep(250);
      if(gunWanted()){ await callOff(); continue; }   /* (sold as this window closed: unread, it's called off too) */
      var w = await readWindow(opened, run);
      if(gs.run !== run) continue;
      if(!w.pick){ await ask({ type: 'pool_draw', ids: [] }); await rest(QUIET * 1000, run); continue; }
      next = -2;
      await spawn(w.pick, w.others, run);
      await sleep(2000);
      var giveUp = Date.now() + BUILD_WAIT * 1000;
      while(on && gs.building && Date.now() < giveUp && !gunWanted()) await sleep(500);   /* (the clown's spin doesn't wait for the spawn) */
    }
    looping = false;
  }
  function pollLoop(){
    if(!on) return;
    ask({ type: 'poll', nextSpawn: next, twitch: 1, label: channel }, 3000).then(function(r){
      misses = r ? 0 : misses + 1;
      if(r) gs.open = true; else if(misses >= 4) gs.open = false;
      if(readLock().tab === TAB) store(lockName(), JSON.stringify({ tab: TAB, at: Date.now() }));   /* (keeps the lock while busy) */
      setTimeout(pollLoop, 1000);
    });
  }

  /* one chat line (Twitch, or a website line in the streamer's room) into the game; ideas wait for the next window */
  function heard(user, color, badges, text, emotes){
    var call = gs.call, at = Date.now();
    var msg = { type: 'chat', user: user, color: color, badges: badges || [], text: gameText(text) }, sp = emoteSpans(text, emotes);
    if(sp.length) msg.emotes = sp;
    return ask(msg).then(function(r){
      if(!r || !r.ok || !r.id) return r;
      if(r.clowned || r.genie || r.spoken) return r;                     /* (chat.py's own features: not read here) */
      if(r.ballot && /^#?[123]$/.test(String(text).trim())) return r;
      if(!call || chatterOnly(text)) return r;                            /* nothing asked for, or plainly just chat */
      var words = designWords(text, emotes);
      if(letters(words) < MIN_LETTERS){ ask({ type: 'grant', id: r.id, kind: 'none', reason: 'too short to be a request' }); return r; }
      pool.push({ id: r.id, user: user, words: words, shown: text, at: at });
      if(pool.length > POOL_MAX) pool.splice(0, pool.length - POOL_MAX);
      return r;
    });
  }

  /* ---- the streamer's website room (chat.py online_requests, keep in step) ----
     While the streamer is LIVE on Twitch (Mott: stream pages only while someone streams) the page keeps their own room
     open (browser_room, every 30 s, 90 s expiry), so they show in Fill the Dungeon and their /live/<name> page takes
     sends. Every 2 s it takes the room's website sends (browser_take_requests) and plays chat.py's part: plain lines
     are chat (the roulette may read them in a window), spawn cards are built by the cloud designer, drops and the genie
     go straight in. What the browser can't do yet (team sends, random items without a pick, weapon cards) is answered
     "not yet", which refunds the viewer. Only the tab holding the roulette lock does this. */
  var room = '', roomAt = 0, liveAt = 0, live = false, looping2 = false;
  var SITE_IDS = 1000000000;
  var SITE_ACTIONS = { random: 1, random_enemy: 1, drop_enemy: 1, genie: 1, drop_item: 1, drop_gun: 1, drop_event: 1 };
  function rpc(name, args, keep){
    return fetch(cfg.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: headers(), body: JSON.stringify(args || {}), keepalive: !!keep })
      .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ if(!r.ok) log(name + ': ' + ((j && j.message) || r.status)); return r.ok ? j : null; }); },
            function(){ return null; });
  }
  /* Twitch's own answer: is this channel live? Helix wants the Client-Id the sign-in token was made for, so it comes
     from Twitch's token check (oauth2/validate), never a guess (the site's app id can change: twitch_app). */
  var tokCid = '', tokCidFor = '';
  function clientId(tok){
    if(tokCidFor === tok && tokCid) return Promise.resolve(tokCid);
    return fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + tok } })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(j){ if(j && j.client_id){ tokCid = String(j.client_id); tokCidFor = tok; store('cdTwCid', tokCid); return tokCid; }
        log('Twitch sign-in token was refused (sign in with Twitch again)'); return ''; }, function(){ return ''; });
  }
  function isLive(){
    var tok = load('cdTwTok');
    if(!/^[A-Za-z0-9]+$/.test(tok)) return Promise.resolve(null);   /* (can't ask Twitch: null = unknown) */
    return clientId(tok).then(function(cid){
      if(!cid) return null;
      return fetch('https://api.twitch.tv/helix/streams?user_login=' + encodeURIComponent(channel), { headers: { Authorization: 'Bearer ' + tok, 'Client-Id': cid } })
        .then(function(r){ if(!r.ok){ log('Twitch live check failed: ' + r.status); if(r.status === 401) tokCidFor = ''; return null; } return r.json(); })
        .then(function(j){ return j ? !!(j.data && j.data.length) : null; }, function(e){ log('Twitch live check failed: ' + e); return null; });
    });
  }
  function closeRoom(keep){ var k = load(keyName()); teamCloseAll('game_closed'); teamDropWaiting(k); if(k && teamReports.length) rpc('browser_team_report', { stream_key: k, rows: teamReports.splice(0, 100) }, keep); if(room && k) rpc('browser_room', { stream_key: k, q_open: false }, keep); if(room) log('room ' + room + ' closed'); room = ''; roomAt = 0; }
  function mark(k, id, status, kind, thing){ return rpc('browser_mark_requests', { stream_key: k, rows: [{ id: id, status: status, kind: kind || '', thing: thing || '' }] }); }
  async function roomLoop(){
    while(on){
      await sleep(2000);
      if(!on) break;
      var want = gs.open && !gs.chatOff && leader();
      if(want && Date.now() - liveAt > 60000){ liveAt = Date.now(); var was = live, got = await isLive(), talking = Date.now() - chatAt < 600000;
        /* Twitch's answer alone can't close a room: Helix sometimes says "not live" for a channel that is streaming
           (2026-12-08 it closed licky_t's room mid-stream). The game up + its chat talking in the last 10 min = live. */
        live = got !== false || talking;
        if(live !== was || got !== true) log(got === true ? '#' + channel + ' is live on Twitch' : live ? (got === null ? 'could not ask Twitch if #' + channel + ' is live' : 'Twitch says #' + channel + ' is not live') + (talking ? ', but its chat is talking: counted as live' : ': counted as live') : '#' + channel + ' is not live on Twitch and its chat is quiet: no room'); }
      if(room && (!want || !live)){ closeRoom(); continue; }
      if(!want || !live) continue;
      var k = await streamKey(false);
      if(!k) continue;
      if(Date.now() - roomAt > 30000){
        var c = await rpc('browser_room', { stream_key: k, q_open: true });
        if(typeof c === 'string' && c){ if(room !== c) log('room ' + c + ' is open: #' + channel + ' shows in Fill the Dungeon and the website can send to this game'); room = c; roomAt = Date.now(); }
        else roomAt = Date.now() - 20000;   /* (again in 10 s) */
      }
      if(room){ await takeSends(k); await teamRetry(); await teamFlush(k); }
    }
    closeRoom();
    looping2 = false;
  }
  async function takeSends(k){
    var rows = await rpc('browser_take_requests', { stream_key: k, k: 20 });
    if(!Array.isArray(rows) || !rows.length) return;
    var answers = [];
    for(var i = 0; i < rows.length; i++){
      var r = rows[i] || {}, act = String(r.paid_action || '');
      var text = String(r.text || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 500);
      var user = String(r.chatter || '').replace(/[^\w]/g, '').slice(0, 25) || 'web_viewer';
      if(!r.id || (!text && act !== 'team')) continue;
      if(act === 'spawn' || act === 'boss'){ siteSpawn(k, r, user, text, act); answers.push({ id: r.id, ok: true, message: 'sent' }); continue; }
      if(act === 'team'){ siteTeam(k, r, user, false); answers.push({ id: r.id, ok: true, message: 'sent' }); continue; }
      if(SITE_ACTIONS[act]){ siteAction(k, r, user, act); answers.push({ id: r.id, ok: true, message: 'sent' }); continue; }
      if(act){ answers.push({ id: r.id, ok: false, message: "the browser game can't take this yet (refunded)" }); log('website ' + act + ' from ' + user + ': not in the browser game yet (refunded)'); continue; }
      var said = await heard(user, '', [], text, '');
      answers.push({ id: r.id, ok: !!(said && said.ok), message: (said && said.ok) ? 'sent' : ((said && said.message) || 'the game is busy') });
    }
    if(answers.length) rpc('browser_answer_requests', { stream_key: k, rows: answers });
  }
  function cleanTitle(t){ return String(t || '').replace(/[^A-Za-z0-9 '.!-]/g, '').split(/\s+/).filter(Boolean).join(' ').slice(0, 16); }
  async function siteSpawn(k, r, user, text, act){
    if(String(r.kind || '') === 'weapon'){ mark(k, r.id, 'failed', 'weapon', ''); return; }   /* (weapon cards: not yet) */
    if(gs.finale || gs.call === 'boss'){ mark(k, r.id, 'failed', 'enemy', ''); return; }
    var id = SITE_IDS + (r.id % 100000000);
    var b = await ask({ type: 'site_build', id: id, user: user, text: text });
    if(!(b && b.ok)){ mark(k, r.id, 'failed', 'enemy', ''); return; }
    mark(k, r.id, 'building', 'enemy', '');
    var d = await keyed('design-enemy', { action: 'design', text: text, chatter: user, source: 'site' }, 150000);
    var g = { type: 'grant', id: id, kind: 'spawn', immediate: true, text: text };
    if(d.ok && d.design){ var des = d.design, title = cleanTitle(r.title); if(act === 'boss') des.tier = 'ultimate'; if(title) des.name = title;
      g.model = des; g.madeBy = des.madeBy || ''; }
    else { g.kind = 'none'; g.reason = "Claude couldn't design it"; }
    var a = await ask(g, 10000);
    var ok = g.kind === 'spawn' && a && a.ok;
    log('website spawn from ' + user + ' "' + text + '": ' + (ok ? (g.model.name || 'spawned') : 'failed (refunded)'));
    mark(k, r.id, ok ? 'spawned' : 'failed', 'enemy', ok ? String(g.model.name || '').slice(0, 60) : '');
  }
  async function siteAction(k, r, user, act){
    var pick = (r.pick && typeof r.pick === 'object') ? r.pick : {}, a = null, status = 'failed', kind = '', thing = '';
    try{
      if(act === 'random' || act === 'random_enemy' || act === 'drop_enemy'){
        var m = { type: 'site_enemy', user: user, color: '' };
        if(act === 'drop_enemy' && pick.creation){
          var got = await rpc('creation_by_id', { q_id: +pick.creation }), made = Array.isArray(got) ? got[0] : null;
          if(!made || !made.design){ mark(k, r.id, 'failed', 'enemy', ''); return; }
          if(typeof made.design === 'object' && !made.design.creator) made.design.creator = made.creator || '';
          m.design = made.design; m.danger = made.danger || ''; m.creator = made.creator || '';
        }
        a = await ask(m, 10000);
        if(a && a.ok){ status = 'spawned'; kind = 'enemy'; thing = String(a.message || '').slice(0, 60); }
      } else if(act === 'genie'){
        a = await ask({ type: 'site_genie', user: user, color: '' }, 10000);
        if(a && a.ok){ status = 'spawned'; kind = 'ally'; thing = 'genie'; }
      } else {   /* a drop the viewer picked: pick.cat / pick.preset from the drop catalogue */
        var cat = String(pick.cat || ''), preset = String(pick.preset || ''), name = String(pick.name || preset).slice(0, 48);
        var g = { type: 'site_gift', id: 0, user: user, genie: false, immediate: true, madeBy: '', text: name + ' from ' + user };
        if(act === 'drop_item' && cat === 'run_item' && /^[A-Za-z0-9_]{1,60}$/.test(preset)){ g.kind = 'run_item'; g.runItem = preset; g.site = 'random_item'; }
        else if(act === 'drop_item' && cat === 'limes'){ g.kind = 'limes'; g.runItem = ''; g.site = 'random_item'; name = name || 'Limes'; }
        else if(act === 'drop_gun' && cat === 'weapon' && preset){ g.kind = 'weapon'; g.weapon = { name: name, preset: preset, look: '' }; g.site = 'random_gun'; }
        else if(act === 'drop_event' && cat === 'curse' && preset){ g.kind = 'curse'; g.curse = { name: name, preset: preset }; g.site = 'random_event'; }
        if(g.kind){ a = await ask(g, 10000); if(a && a.ok){ status = 'spawned'; thing = name; kind = (g.kind === 'weapon' || g.kind === 'curse') ? g.kind : ''; } }
      }
    }catch(e){ log('website ' + act + ' failed: ' + e); }
    log('website ' + act + ' from ' + user + ': ' + (status === 'spawned' ? (thing || 'in') : 'failed (refunded)'));
    mark(k, r.id, status, kind, thing);
  }

  /* ---- pet (team) sends: chat.py site_team / team_note / team_flush, keep in step ---- */
  var teamActive = {}, teamReports = [], teamWaiting = [], teamLeft = {}, teamRetryAt = 0;
  var TEAM_WHYS = { killed: 1, floor_end: 1, run_end: 1, game_closed: 1, despawned: 1 };
  function num(v, lo, hi){ v = +v; if(!isFinite(v)) v = 0; if(lo != null && v < lo) v = lo; if(hi != null && v > hi) v = hi; return v; }
  function teamSide(v){ v = String(v || '').trim().toLowerCase(); return v === 'help' || v === 'attack' ? v : ''; }
  async function siteTeam(k, r, user, retry){
    var info = await rpc('browser_team_send_info', { stream_key: k, q_request: +r.id });
    if(Array.isArray(info)) info = info[0];
    var form = info && typeof info.form === 'object' ? info.form : null, design = form && form.design;
    if(!design || typeof design !== 'object' || !design.parts){ mark(k, r.id, 'failed', 'enemy', ''); log('pet send ' + r.id + ': not found'); return 'failed'; }
    var owner = String(info.owner || '').replace(/[^\w]/g, '').slice(0, 25) || user, title = cleanTitle(info.title);
    var nxt = info.next && typeof info.next === 'object' ? info.next : {}, nextDesign = nxt.design && nxt.design.parts ? nxt.design : null;
    var evolve = !!info.evolve && !!nextDesign, egg = !!info.egg;
    var formName = String(form.name || design.name || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 60);
    var name = title || (egg ? 'Egg' : formName) || 'Team Member', side = egg ? '' : (teamSide(info.side) || 'attack');
    if(side === 'help' && !retry && teamWaiting.length){ teamWaiting.push({ r: r, user: user }); return 'wait'; }
    if(gs.finale || gs.call === 'boss'){ mark(k, r.id, 'failed', 'enemy', ''); return 'failed'; }
    mark(k, r.id, 'building', 'enemy', name);
    var a = await ask({ type: 'team_spawn', req: +r.id, card: +info.card || 0, owner: owner, title: title, egg: egg, hue: (info.hue | 0) % 360,
                        evolve: evolve, formN: +form.n || 1, formName: formName, form: design,
                        nextN: evolve ? (+nxt.n || 0) : 0, nextName: evolve ? String(nxt.name || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 60) : '',
                        next: evolve ? nextDesign : null, side: side }, 10000);
    if(a && a.wait){ if(!retry) teamWaiting.push({ r: r, user: user }); return 'wait'; }
    if(a && a.ok){ teamActive[r.id] = { owner: owner, name: name, started: Date.now(), live: {} }; mark(k, r.id, 'spawned', 'enemy', name); log('pet ' + name + ' (' + owner + ') joined, ' + (side || 'egg')); return 'ok'; }
    mark(k, r.id, 'failed', 'enemy', ''); log('pet send ' + r.id + ': ' + ((a && a.message) || 'the game is gone'));
    return 'failed';
  }
  async function teamRetry(){
    if(!teamWaiting.length || Date.now() < teamRetryAt) return;
    teamRetryAt = Date.now() + 5000;
    var k = load(keyName()); if(!k) return;
    while(teamWaiting.length){ var w = teamWaiting[0]; if(await siteTeam(k, w.r, w.user, true) === 'wait') break; teamWaiting.shift(); }
  }
  function teamDropWaiting(k){ var gone = teamWaiting.splice(0); if(k) gone.forEach(function(w){ mark(k, w.r.id, 'failed', 'enemy', ''); }); }
  function teamNote(events, live){
    (live || []).forEach(function(snap){ if(snap && teamActive[snap.id]) teamActive[snap.id].live = snap; });
    (events || []).forEach(function(e){
      if(!e || !e.id) return;
      var rid = +e.id, ev = String(e.event || ''), row;
      if(ev === 'hatch'){ row = { id: rid, event: ev }; if(teamSide(e.side)) row.side = teamSide(e.side); teamReports.push(row); }
      else if(ev === 'evolve') teamReports.push({ id: rid, event: ev });
      else if(ev === 'left' && !teamLeft[rid]){
        teamLeft[rid] = 1; delete teamActive[rid];
        var why = String(e.why || 'despawned');
        row = { id: rid, event: 'left', alive_s: Math.round(num(e.alive_s) * 10) / 10, hearts: Math.round(num(e.hearts) * 2) / 2, ko: !!e.ko,
                soaked: Math.round(num(e.soaked, 0, 1) * 100) / 100, died: !!e.died, why: TEAM_WHYS[why] ? why : 'despawned' };
        var hpMax = Math.round(num(e.hp_max));
        if(hpMax > 0){ row.hp_max = hpMax; row.hp = row.died ? 0 : Math.min(hpMax, Math.round(num(e.hp))); }
        if(teamSide(e.side)) row.side = teamSide(e.side);
        row.dealt = Math.round(num(e.dealt, 0, 10000000)); row.kos = Math.round(num(e.kos, 0, 1000));
        teamReports.push(row);
      }
    });
    if(teamReports.length > 300) teamReports.splice(0, teamReports.length - 300);
  }
  function teamCloseAll(why){
    var rows = [];
    for(var id in teamActive){ var m = teamActive[id], lv = m.live || {};
      rows.push(Object.assign({}, lv, { id: +id, event: 'left', died: false, why: why, alive_s: lv.alive_s != null ? lv.alive_s : (Date.now() - m.started) / 1000 })); }
    if(rows.length) teamNote(rows, null);
  }
  async function teamFlush(k){
    if(!teamReports.length) return;
    var rows = teamReports.splice(0, 100);
    var res = await rpc('browser_team_report', { stream_key: k, rows: rows });
    if(res == null){ teamReports.unshift.apply(teamReports, rows); if(teamReports.length > 300) teamReports.splice(300); }
  }

  /* ---- what the page calls ---- */
  CD.setup = function(url, key){ cfg.url = String(url || '').replace(/\/+$/, ''); cfg.key = String(key || ''); };
  /* the signed-in streamer's chat is open (their own channel) */
  CD.start = function(ch){
    ch = String(ch || '').toLowerCase();
    if(!/^[a-z0-9_]{3,25}$/.test(ch) || !cfg.url) return;
    if(on && channel === ch) return;
    channel = ch; on = true; misses = 0; gs.open = false;
    badgePrefetch(ch);
    log('chat for #' + ch + ' goes into the game');
    pollLoop();
    if(!looping){ looping = true; timerLoop(); }
    if(!looping2){ looping2 = true; roomLoop(); }
  };
  CD.stop = function(){ letGo(); on = false; gs.open = false; for(var k in waits){ var w = waits[k]; delete waits[k]; w(null); } };
  /* one Twitch line from the bar's socket: tags (IRC tags), login, text */
  CD.line = function(tags, login, text){
    if(!on || !window.unityInstance || !bridgeUp) return;
    login = String(login || '').toLowerCase();
    chatAt = Date.now();
    if(login === 'chatdungeonio') botSeenAt = Date.now();   /* (the bot's GO landed: the window opens now) */
    if(BOTS[login]) return;
    tags = tags || {};
    var shared = tags['source-room-id'] && tags['source-room-id'] !== tags['room-id'];   /* (Shared Chat: the sender's own channel badges) */
    heard(tags['display-name'] || login, tags.color || '', badgeList(shared ? tags['source-badges'] : tags.badges, shared ? tags['source-room-id'] : tags['room-id']), text, tags.emotes);
  };
  /* the streamer's slider: calm seconds before the bot asks chat again (never under TIMER; kept in this browser) */
  CD.gap = function(sec){ if(arguments.length){ gap = Math.max(TIMER, Math.min(600, +sec || TIMER)); store('cdRouletteGap', gap > TIMER ? String(gap) : ''); log('time between roulettes: ' + gap + ' s'); } return gap; };
  CD.state = function(){ return { on: on, channel: channel, game: gs, waiting: pool.length, next: next }; };
})();
