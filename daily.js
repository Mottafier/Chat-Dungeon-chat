/* The Daily Dungeon on the page (2026-12-11, Mott: one dungeon a day for everyone, share your score; since 2026-12-15
   every run has LIVES lives, and every run is the next of the day's dungeons (Mott 2026-12-15: a set of lives won or lost
   moves you on to dungeon 2, 3..., the same line for everyone; the score is the first dungeon beaten and the tally).
   Contract: project file daily-dungeon/CONTRACT.md. The server is creations.sql "DAILY DUNGEON":
     get_daily()                        today's {day, seed, guardians, weapons, seconds_left...}, the same for everyone
     daily_start_run / daily_life / daily_death / daily_win (stream_key, q_day)   one run of the signed-in streamer
                                        (daily_life: a life lost mid-run, counted, the run stays open; daily_death: its last)
     my_daily(stream_key, q_day)        their {deaths, won, won_on_death, first_try, run_open, results ('W'/'L' a dungeon), dungeon, won_dungeon}
   Who: the streamer's stream key (browser-chat.js CDChat.streamKey, made from their Twitch sign-in): never a name sent bare.
   The game (TerminalModelSpawner BridgeIn, as browser-chat.js) gets {"t":"daily",...} before its floor builds and again
   after every answer; it tells this page daily_run_start / daily_death / daily_win / copy_share (WebPage.Tell: a
   "cdgame" event whose what is that JSON line, or the bare name). The page owns the share text and the clipboard.
   Midnight mid-run (Mott): the run going on finishes for the old day; the game hears the new day only once it ends.
   Quitting mid-run costs a life: the server counts a run left open as a death when the next one starts.
   RELOADED MID-RUN (2026-12-16, Mott: "resume same dungeon, keep hearts"; "just if you lost life 3, it needs to go next
   dungeon"): when the game first asks, an open run of today is resumed (daily_resume: one life for leaving; the last one
   ends the run, lost). Until that answer the game hears nothing, so it can't build its floor from the old numbers; then it
   hears runOpen/runLost and builds the same dungeon with those hearts (DailyState.ChooseFloor).
   For the home/title screen: CDDaily.get() (the state below), CDDaily.on(fn) (called on every change),
   CDDaily.secondsLeft(), CDDaily.shareText(), CDDaily.copy(). Nothing here reads chat. */
(function(){
  'use strict';
  var D = window.CDDaily = {};
  var LIVES = D.LIVES = 3;   /* the day's lives (creations.sql daily_json, the game's DailyState.MaxLives: keep in step) */
  var chat = null, game = null;   /* browser-chat.js's CDChat and the game, handed over by the page: on the live site neither is on window */
  D.chat = function(c){ chat = c; }; D.game = function(u){ game = u; };
  var cfg = { url: '', key: '', who: function(){ return ''; } };
  var today = null;        /* get_daily's answer: {day, date_et, seed, guardians, weapons, seconds_left, ...} */
  var resetAt = 0;         /* Date.now() when the day turns over (from the server's seconds_left, not this computer's clock) */
  var runLost = 0;         /* lives lost in the run being played (or just ended), as this page saw it: every run has its own (2026-12-15) */
  var me = {};             /* day -> my_daily's answer for the signed-in streamer */
  var runDay = 0;          /* the day of the run going on (0: none): the game stays on it past midnight until it ends */
  var runSeed = 0, runGuardians = null;   /* (that run's day's seed and guardians, kept past midnight) */
  var queue = [], busy = false, fns = [], bridgeUp = false, seq = 1e9, lastKiller = null;
  var meTried = {};        /* day -> my_daily has answered (or failed) at least once */
  var gameAsked = false, resumeDone = false, resuming = false;   /* the reload resume: once a page, when the game first asks */

  function log(t){ try{ console.log('[daily] ' + t); }catch(e){} }
  function rpc(name, args){
    var h = { 'Content-Type': 'application/json', apikey: cfg.key }; if(cfg.key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + cfg.key;
    return fetch(cfg.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: h, body: JSON.stringify(args || {}) }).then(function(r){
      return r.text().then(function(t){ var j = null; try{ j = t ? JSON.parse(t) : null; }catch(e){}
        if(!r.ok){ var e2 = new Error((j && j.message) || ('error ' + r.status)); e2.status = r.status; throw e2; } return j; }); });
  }
  function login(){ var n = ''; try{ n = String(cfg.who() || '').toLowerCase(); }catch(e){} return /^[a-z0-9_]{3,25}$/.test(n) ? n : ''; }
  function key(fresh){ var n = login(); var c = chat || window.CDChat; return n && c && c.streamKey ? c.streamKey(n, fresh) : Promise.resolve(''); }
  /* a call with the stream key; a refused key gets a new one once */
  function keyed(name, args){
    return key(false).then(function(k){ if(!k) throw new Error('no stream key');
      return rpc(name, Object.assign({ stream_key: k }, args)).catch(function(e){
        if(!/bad key/.test(e.message)) throw e;
        return key(true).then(function(k2){ if(!k2 || k2 === k) throw e; return rpc(name, Object.assign({ stream_key: k2 }, args)); }); }); });
  }
  function changed(){ tell(); fns.forEach(function(f){ try{ f(D.get()); }catch(e){ log('listener: ' + e); } }); }

  /* ---- today, from the server ---- */
  var dayWait = null, dayTimer = 0;
  function loadDay(){
    if(dayWait) return dayWait;
    return dayWait = rpc('get_daily').then(function(j){
      if(!j || !j.day) throw new Error('no day');
      today = j; resetAt = Date.now() + Math.max(0, j.seconds_left | 0) * 1000;
      clearTimeout(dayTimer); dayTimer = setTimeout(newDay, Math.max(1000, resetAt - Date.now() + 1500));
      log('day #' + j.day + ' (' + j.date_et + '), next in ' + Math.round((j.seconds_left | 0) / 60) + ' min');
    }).catch(function(e){ log('get_daily: ' + e.message); setTimeout(function(){ loadDay(); }, 30000); })
      .then(function(){ dayWait = null; return loadMe(today && today.day); }).then(changed);
  }
  function newDay(){ log('midnight: a new dungeon'); loadDay(); }
  function loadMe(day){
    if(!day || !login()) return Promise.resolve();
    return keyed('my_daily', { q_day: day }).then(function(j){ if(j && j.day) me[j.day] = j; }).catch(function(e){ log('my_daily: ' + e.message); })
      .then(function(){ meTried[day] = true; resume(); });
  }

  /* ---- reloaded mid-run: the same dungeon again with the hearts left, minus one (daily_resume) ---- */
  function resume(){
    if(!gameAsked || resumeDone || resuming) return;
    if(!login()){ resumeDone = true; changed(); return; }
    if(!today || !meTried[today.day]) return;   /* (loadDay / loadMe call again when they answer) */
    var d = today.day, m = me[d];
    if(!m || !m.run_open){ resumeDone = true; changed(); return; }
    resuming = true;
    keyed('daily_resume', { q_day: d }).then(function(j){
      if(j && j.day) me[j.day] = j;
      if(j && j.run_open){ runDay = d; runSeed = today.seed; runGuardians = today.guardians; runLost = j.run_lost | 0;
        log('run of day #' + d + ' resumed: ' + runLost + ' lives lost'); }
      else log('run of day #' + d + ' was on its last life: lost');
    }, function(e){ log('daily_resume: ' + e.message); }).then(function(){ resuming = false; resumeDone = true; changed(); });
  }

  /* ---- the game's run: its calls go one at a time, in order; a failed one is tried again until it goes through or is refused ---- */
  function send(name, day){ if(!login()){ log(name + ': not signed in, not counted'); return; } queue.push({ name: name, day: day, tries: 0 }); pump(); }
  function pump(){
    if(busy || !queue.length) return;
    var c = queue[0]; busy = true;
    keyed(name4(c.name), { q_day: c.day }).then(function(j){
      queue.shift(); busy = false;
      if(j && j.day) me[j.day] = j;
      changed(); pump();
    }, function(e){
      var refused = e.status >= 400 && e.status < 500 && !/no stream key/.test(e.message);
      if(refused || ++c.tries > 8){
        queue.shift(); busy = false;
        log(c.name + ' for day #' + c.day + ' not counted: ' + e.message);
        if(/not today/.test(e.message)){ runDay = 0; loadDay(); }   /* (a run began on a day that is over: the game gets the new one) */
        pump(); return;
      }
      busy = false; setTimeout(pump, Math.min(60000, 2000 * Math.pow(2, c.tries)));
    });
  }
  function name4(n){ return n === 'start' ? 'daily_start_run' : n === 'life' ? 'daily_life' : n === 'death' ? 'daily_death' : 'daily_win'; }

  /* what the game hears: the day it is playing (the run's day while one is going, else today) and the lives on it */
  function playDay(){ return runDay || (today && today.day) || 0; }
  function msg(){
    var d = playDay(); if(!d || !today) return null;
    if(gameAsked && !resumeDone && login()) return null;   /* (the reload resume is being asked: the game waits for it) */
    var m = me[d] || {}, old = d !== today.day;
    return { t: 'daily', day: d, seed: old ? runSeed : today.seed, guardians: old ? runGuardians : today.guardians,
             secondsLeft: old ? 0 : D.secondsLeft(), deaths: m.deaths | 0, won: !!m.won, wonOnDeath: m.won_on_death == null ? null : m.won_on_death | 0,
             firstTry: !!m.first_try, results: String(m.results || ''), runOpen: !!m.run_open, runLost: m.run_lost | 0 };
  }
  function tell(){
    var u = game || window.unityInstance, m = msg(); if(!u || !bridgeUp || !m) return;
    try{ u.SendMessage('TerminalModelSpawner', 'BridgeIn', JSON.stringify({ id: ++seq, line: JSON.stringify(m) })); }catch(e){ log('tell: ' + e); }
  }

  window.addEventListener('cdgame', function(e){
    var w = e.detail && e.detail.what, j = null;
    if(w === 'bridge'){ bridgeUp = true; gameAsked = true; resume(); tell(); return; }
    if(typeof w !== 'string') return;
    if(w.charAt(0) === '{'){ try{ j = JSON.parse(w); }catch(x){ return; } } else j = { t: w };
    var t = j.t || j.what, day = (j.day | 0) || playDay();
    if(t === 'daily_ask'){ bridgeUp = true; gameAsked = true; resume(); tell(); return; }
    if(t === 'daily_run_start'){
      if(today && day !== today.day && !runDay){ log('a run began on day #' + day + ', which is over: day #' + today.day + ' sent'); tell(); return; }
      runSeed = today ? today.seed : 0; runGuardians = today ? today.guardians : [];
      runDay = day; lastKiller = null; runLost = 0; send('start', day); changed(); return; }
    /* (the run is over in the game: from now it hears today's day, the new one if midnight passed; the lives follow the answer) */
    /* (a life lost mid-run: counted, the run goes on, so runDay stays) */
    if(t === 'daily_life'){ lastKiller = { killer: String(j.killer || ''), chatter: String(j.chatter || '') }; runLost++; send('life', day); changed(); return; }
    if(t === 'daily_death'){ lastKiller = { killer: String(j.killer || ''), chatter: String(j.chatter || '') }; runDay = 0; runLost = LIVES; send('death', day); changed(); return; }
    if(t === 'daily_win'){ runDay = 0; send('win', day); changed(); return; }  /* (runLost stays: the won run's lives until the next starts) */
    if(t === 'copy_share'){ D.copy(day); return; }
  });

  /* ---- the share text (Mott, 2026-12-15: the day's score, the streamer vs THE DUNGEON; the game's DailyState.ShareText
       says the same; tally-mockups BUILD_SPEC "Copied score")
       Chat Dungeon · Dec 15
       mottafier 2, The Dungeon 1     a dungeon beaten is the streamer's point, a dungeon lost The Dungeon's
       💀🏆🏆                         a mark per dungeon today, in order ("🏆 DUNGEY ONE-GEY! 🏆" after it for dungeon 1 on the first lives)
       https://chatdungeon.io
       (results: creations.sql daily_runs.results, 'W' / 'L' a dungeon) */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  D.shareText = function(day){
    day = day || playDay(); var m = me[day] || {}, r = String(m.results || '').replace(/[^WL]/g, ''), row = '', w = 0, l = 0, i, date = '';
    for(i = 0; i < r.length; i++){ if(r.charAt(i) === 'W'){ row += '🏆'; w++; } else { row += '💀'; l++; } }
    var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((today && today.day === day && today.date_et) || ''));
    if(d) date = MONTHS[(+d[2]) - 1] + ' ' + (+d[3]);
    else { try{ date = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }); }catch(e){ date = '#' + day; } }
    var who = login() || 'The streamer';
    return 'Chat Dungeon · ' + date + '\n' + who + ' ' + w + ', The Dungeon ' + l + '\n' + row +
      (r.charAt(0) === 'W' && m.first_try ? '\n🏆 DUNGEY ONE-GEY! 🏆' : '') + '\nhttps://chatdungeon.io';
  };
  /* to the clipboard (the game's Copy button, or the page's own): the page hears a "cddaily" event {what:'copied', ok} */
  D.copy = function(day){
    var text = D.shareText(day);
    function done(ok){ log(ok ? 'score copied' : 'copy failed'); try{ window.dispatchEvent(new CustomEvent('cddaily', { detail: { what: 'copied', ok: ok, text: text } })); }catch(e){} }
    function old(){ var a = document.createElement('textarea'), ok = false; a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(a); a.select(); try{ ok = document.execCommand('copy'); }catch(e){} a.remove(); done(ok); }
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function(){ done(true); }, old); else old();
    return text;
  };

  /* ---- what the page calls ---- */
  /* url, key: the database (as the page's other calls). who: a function giving the signed-in Twitch login ('' if none). */
  D.setup = function(url, key, who){
    cfg.url = String(url || '').replace(/\/+$/, ''); cfg.key = String(key || ''); if(typeof who === 'function') cfg.who = who;
    if(cfg.url) loadDay();
  };
  /* signed in or out: their lives are asked for again */
  D.refresh = function(){ return today ? loadMe(today.day).then(changed) : loadDay(); };
  D.secondsLeft = function(){ return resetAt ? Math.max(0, Math.round((resetAt - Date.now()) / 1000)) : 0; };
  /* {day, date_et, seed, signedIn, deaths, lives_left, won, won_on_death, first_try, out, escaped_anyway, secondsLeft, runDay, killer} */
  D.get = function(){
    var d = playDay(), m = me[d] || {};
    return { day: d, today: today ? today.day : 0, date_et: today ? today.date_et : '', seed: today ? today.seed : 0, signedIn: !!login(),
             run_lost: runLost, attempt: String(m.results || '').length + 1,   /* (the title's "Attempt n": today's finished runs, and this one) */
             deaths: m.deaths | 0, lives_left: m.lives_left == null ? LIVES : m.lives_left | 0, won: !!m.won, won_on_death: m.won_on_death == null ? null : m.won_on_death | 0,
             first_try: !!m.first_try, out: !!m.out, escaped_anyway: !!m.escaped_anyway, run_open: !!m.run_open, secondsLeft: D.secondsLeft(), runDay: runDay, killer: lastKiller };
  };
  /* signing in or out (here or in the Shop's frame): their lives again */
  window.addEventListener('storage', function(e){ if(cfg.url && /^(cdTok|cdTokName|cdGuest|cdTwTok)$/.test(e.key || '')) setTimeout(D.refresh, 300); });
  D.on = function(fn){ if(typeof fn === 'function') fns.push(fn); };
})();
