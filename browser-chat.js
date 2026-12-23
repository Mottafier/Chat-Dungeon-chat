/* Chat in the browser game (2026-12-07, Mott: anyone can play with their own chat on chatdungeon.io).
   On Mott's PC, Tools/chat.py hands the game its Twitch chat and runs the roulette. In the browser this page plays that
   part, for the streamer signed in here, from the chat the page already reads (the bar's anonymous Twitch socket):
     - every line goes into the game as a "chat" message (the game shows it, keeps it, may burn it in a draw);
     - the roulette runs as chat.py's timer_ticker (the game's timer mode: roomFights false): after a few calm seconds
       the Chat Dungeon bot posts its heads-up, then GO, and every line sent in those 15 s is the draw;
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
  var game = null;        /* the game, handed over by the page (CD.game): on the live site the page keeps it off window */
  CD.game = function(u){ game = u; };
  var cfg = { url: '', key: '' };
  var on = false, channel = '', seq = 0, waits = {}, misses = 0, looping = false, next = -1;
  var gs = { open: false, gate: false, roomFights: false, building: false, finale: '', frozen: false, chatOff: false, ended: false, call: '', run: 0, gun: 0, friends: 0 };
  /* deaths seen this page (the game's "ended" turning on; with lives, a death is followed by a respawn in the same run).
     Dying drops the roulette's pending pick and its window (Mott 2026-12-17: no spawn after a respawn, chat gets a
     fresh window; a design already made is still saved, so the same words reuse it next time) */
  var downs = 0;
  var gunDone = 0;        /* the clown's last gun roulette spin run here (the game asks with gunRoulette: see gunRoulette below) */
  var pool = [];          /* lines that could be ideas, unread: {id, user, words, shown, at} (a fair sample: poolAdd) */
  /* A FAIR SAMPLE, NEVER MORE THAN POOL_MAX (the 2026-12-17 flood test; then "only the newest" left out everyone who typed
     early in a busy window): reservoir sampling, every idea heard since the last read has the same chance of being kept,
     whenever it came, and a window's read takes a fair WINDOW_MAX of those (windowSample). The game's box samples its
     window the same way (ChatFights.Heard). poolSeen: ideas heard since the last read, kept or not. */
  var poolSeen = 0;
  function poolAdd(x){
    poolSeen++;
    if(pool.length < POOL_MAX){ pool.push(x); return; }
    var j = Math.floor(Math.random() * poolSeen); if(j < POOL_MAX) pool[j] = x;
  }
  /* A WEBSITE line that came just before a window opened is in it (2026-12-23, ultradan_'s stream: 5 of 7 website
     entries were lost, sent a few seconds before the website round opened, while the site's box or chat panel already
     took them; Mott "yes fix"). Up to WEB_EARLY before the open counts, if it wasn't in an earlier window (a window's
     lines leave the pool when it is read). Twitch lines still count only from the open. */
  var WEB_EARLY = 30000;
  function inWin(x, opened){ return x.at >= opened || (!!x.web && x.at >= opened - WEB_EARLY); }
  /* the early website lines of a window that just opened go into the game's window too (its box and draw: ChatFights.MarkWeb
     takes a line it already heard into the open window) */
  function earlyWeb(opened){ pool.forEach(function(x){ if(x.web && x.at < opened && inWin(x, opened) && !stale(x.id)) ask({ type: 'web_mark', id: x.id }); }); }
  /* the window's ideas from the pool: a fair WINDOW_MAX of them, in the order they were said; the rest of the pool (said
     before the window) waits for the next */
  function windowSample(opened){
    var all = pool.filter(function(x){ return inWin(x, opened) && !stale(x.id); }).sort(function(a, b){ return a.at - b.at; });
    var seen = poolSeen, now = Date.now(), lines = all;
    if(all.length > WINDOW_MAX){ var pick = all.slice(); for(var i = pick.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = pick[i]; pick[i] = pick[j]; pick[j] = t; }
      pick = pick.slice(0, WINDOW_MAX); lines = all.filter(function(x){ return pick.indexOf(x) >= 0; }); }
    pool = pool.filter(function(x){ return !inWin(x, opened); }); poolSeen = pool.length;
    if(seen > lines.length){   /* (where in the window the read's lines came, 0 its start, 1 now: they should spread across it) */
      var at = lines.map(function(x){ return Math.max(0, Math.min(1, (x.at - opened) / Math.max(1, now - opened))); }), q = function(p){ return at.length ? at[Math.min(at.length - 1, Math.floor(p * at.length))].toFixed(2) : '-'; };
      log('window: ' + seen + ' ideas heard, a fair ' + lines.length + ' kept; where they came: p10 ' + q(0.1) + ', median ' + q(0.5) + ', p90 ' + q(0.9) +
          ', first half ' + at.filter(function(v){ return v < 0.5; }).length + '/' + at.length); }
    return lines;
  }
  var offUntil = 0, keyAsked = 0, botSeenAt = 0, pausedAt = 0, gap = 5 /* (time between roulettes: fixed, no setting) */, TAB = Math.random().toString(36).slice(2);
  window.addEventListener('pagehide', function(){ reportFlush(true); logFlush(true); closeRoom(true); letGo(); });
  var bridgeUp = false;   /* the game build takes lines from the page (it says "bridge" as it starts: older builds never do) */
  window.addEventListener('cdgame', function(e){ if(e.detail && e.detail.what === 'bridge') bridgeUp = true; });

  var TIMER = 0, OPEN_WAIT = 30, LOCK_STALE = 6000, WARN = 15, LISTEN = 15, ENEMY_LISTEN = 30, QUIET = 45, BUILD_WAIT = 300, WINDOW_MAX = 60, BOX_SHOWN = 12, POOL_MAX = 200, MIN_LETTERS = 3;
  /* (TIMER 0: chat.py's timer_ticker starts the heads-up the moment the last pick is in, the call itself is the wait;
     BOX_SHOWN chat.py BOX_SHOWN_MAX. Keep these in step with chat.py: the PC and the browser roulettes work the same way.
     ENEMY_LISTEN: the ENEMY roulette is called on the game's screen, not by the bot (Mott, 2026-12-15: "we can't
     rely on the bot"). The window is open from the moment the game's "Chat, send your enemies!" call shows (Mott,
     2026-12-16: the countdown and the collecting start at once, so nobody fires early), ENEMY_LISTEN s, long enough
     for viewers behind a stream delay. WARN and LISTEN are the clown's gun roulette, which still waits for the bot.) */
  /* ---- ROULETTE TYPES (Mott 2026-12-18): besides the normal chat roulette, three special rounds.
       sub:  only subscribers' lines enter (Twitch's own subscriber / founder badge, never read for it). SUB_LISTEN s.
       bits: a BIT AUCTION. Only lines that cheer bits enter, and the BIGGEST SINGLE CHEER wins (cheers never add up: to
             lead, one cheer must beat the top bid, even for someone who already cheered). BITS_LISTEN s, and every cheer
             that takes the lead puts the clock back to BITS_BUMP s if less is left (a smaller cheer does not: Mott 2026-12-23) (Mott: 30 s start, then 15 s to answer a bigger bid). No
             random pick: the top bid wins if it is an enemy idea, else the next biggest. Only cheers in this channel
             count (a Shared Chat cheer pays another channel).
       web:  only lines sent on chatdungeon.io (the streamer's room) enter. WEB_LISTEN s (time to open the site and
             link Twitch behind a stream delay).
     A special round nobody enters makes NO enemy and never turns into a normal roulette (Mott: else nobody would
     cheer); the next roulette just comes sooner (no QUIET wait). Every SPECIAL_EVERY-th roulette is special, always
     in the order sub, bits, web (Mott: the sub roulette and the bit auction must come before the website roulette, and
     the chat roulette stays the most common): chat, chat, SUB or SPAM, chat, chat, BITS, chat, chat, WEB, and round again (Mott 2026-12-20: spam "can be
     interchangeable with sub roulette, 50% chance for either"; when one of the two is off or the channel can't have
     subs, the other takes the slot). A
     type that is off or that the channel can't have plays as a chat roulette in its turn (the website roulette still
     comes every 9th), and a special round nobody enters still counts as its turn. The count belongs to the stream, not
     the run: it is kept per channel (cdRounds:<channel>) and starts over after ROUNDS_KEEP_MS with no roulette. The
     game can switch each type off (its replies' "roulettes": {sub, bits, web}). Sub and bit
     rounds only come for a channel that can have subs and bits (Twitch says affiliate or partner, or a sub badge was
     seen in its chat in the last hour). */
  var SUB_LISTEN = 30, WEB_LISTEN = 60, BITS_LISTEN = 30, BITS_BUMP = 15, SPECIAL_EVERY = 3, SPECIALS = ['sub|spam', 'bits', 'web'], SPAM_LISTEN = 30, SPAM_READ = 10, ROUNDS_KEEP_MS = 6 * 3600000, CHEERS_MAX = 500;
  var rounds = -1 /* (-1: not read from the store yet) */, paidChannel = null /* (Twitch's broadcaster_type: true affiliate/partner, false neither, null unknown) */, subSeenAt = 0;
  var cheers = [];   /* this auction's cheers, every one (never sampled): {id, user, login, bits, words, shown, at, test} */
  function monetized(){ return paidChannel === true || (paidChannel !== false && Date.now() - subSeenAt < 3600000); }
  function typeOn(t){ if(gs.types && gs.types[t] === false) return false; return t === 'web' || t === 'spam' || monetized(); }
  function roundsName(){ return 'cdRounds:' + String(channel || '').toLowerCase(); }
  function roundsKept(){ try{ var v = JSON.parse(load(roundsName()) || '{}') || {}; return Date.now() - (+v.at || 0) < ROUNDS_KEEP_MS ? Math.max(0, v.n | 0) : 0; }catch(e){ return 0; } }
  var coin = function(){ return Math.random() < 0.5; };
  function nextType(){
    if(rounds < 0) rounds = roundsKept();
    var n = ++rounds; store(roundsName(), JSON.stringify({ n: n, at: Date.now() }));
    if(n % SPECIAL_EVERY) return 'chat';
    var t = SPECIALS[(n / SPECIAL_EVERY - 1) % SPECIALS.length].split('|');
    if(t.length > 1 && coin()) t.reverse();   /* (a shared slot: 50% each) */
    for(var i = 0; i < t.length; i++) if(typeOn(t[i])) return t[i];
    return 'chat';
  }
  /* ---- AN AUCTION IS NEVER LOST (Mott 2026-12-19: "auction starts. some ppl make bids. then timmy decides to send 10000 bit
     mega donation ... but streamer uses a wish star, goes to wishland ... theres no refunds ... the auction must queue his bid
     and then add it in next chance it gets"). A running auction PAUSES when the game can't run it: the streamer is down
     (a life lost: until the respawn), the clown sold a gun spin (until it's over), Wishland (frozen), a locked room, an event
     room or a boss fight (building), the game holding chat, the game not answering, a new run (R with lives left: it goes
     on in the new run), the page closing (it is kept in localStorage per channel, cdAuction:<channel>, and goes on when the
     page is back). Paused: its clock stops, its box leaves (pool_window "pause"), and every cheer still counts as a bid.
     It COMES BACK at the next chance, before any other roulette, with every bid it had and every cheer sent while it was
     gone, with what was left on its clock but at least BITS_BUMP s. A top bid that won but was dropped before it spawned
     (a death, a new run, the game refusing it) waits the same way and spawns at the next chance. CANCELLED only when the
     run is over for good (out of lives, or won: the game's "over"). Cheers before an auction opened never count. Every
     pause, resume and cancel is in the round log (paused / resumed / cancelled, the bids at the time). */
  var AUC_KEEP_MS = 6 * 3600000, AUC_CHEERS = 100, auc = null, aucFor = '';
  function aucName(){ return 'cdAuction:' + String(channel || '').toLowerCase(); }
  function aucCheers(){ return auc ? cheers.filter(function(c){ return c.at >= auc.opened; }).slice(-AUC_CHEERS) : []; }
  function aucSave(){
    if(!auc){ store(aucName(), ''); return; }
    var keep = { n: auc.n, opened: auc.opened, left: auc.left, state: auc.state, why: auc.why || '', at: Date.now(), cheers: aucCheers() };
    if(auc.winner) keep.winner = auc.winner;
    store(aucName(), JSON.stringify(keep));
  }
  /* what a closed page left (once per channel): its cheers come back with numbers from that page's game, sent again on resume */
  function aucLoad(){
    var ch = String(channel || '').toLowerCase(); if(aucFor === ch) return; aucFor = ch;
    try{ var o = JSON.parse(load(aucName()) || 'null');
      if(!o || Date.now() - (+o.at || 0) > AUC_KEEP_MS || !(+o.opened > 0)){ store(aucName(), ''); return; }
      auc = { n: o.n | 0, opened: +o.opened, left: Math.max(0, +o.left || 0), run: 0, state: o.winner ? 'won' : 'paused', why: o.winner ? o.why : 'the page closed during the auction', winner: o.winner || null };
      (o.cheers || []).forEach(function(c){ if(c && c.bits > 0 && !cheers.some(function(x){ return x.page === c.page && x.id === c.id && x.at === c.at; })) cheers.push(c); });
      log('auction: kept from before the page closed: ' + (auc.winner ? auc.winner.user + '\'s winning bid' : topBids(aucCheers().filter(isBid)).length + ' bids') + ', back at the next chance');
    }catch(e){ store(aucName(), ''); }
  }
  /* what stops a running auction now ('' = nothing), or 'over': the run is over for good (cancel) */
  function aucHold(run){
    if(gs.ended && gs.over) return 'over';
    if(!on) return 'the page let go of the chat';
    if(gs.run !== run) return 'a new run started';
    if(gs.ended) return 'the streamer lost a life';
    if(gunWanted()) return 'the clown sold a gun spin';
    if(gs.frozen) return 'Wishland (time stopped)';
    if(gs.building) return 'a locked room, event room or boss fight';
    if(gs.finale || gs.chatOff || gs.call !== 'normal') return 'the game is holding chat';
    if(!gs.open) return 'the game stopped answering';
    return '';
  }
  /* a line the game has no number for in this run (another page's, or one it didn't take): sent again for a fresh one */
  async function freshLine(c){
    if(c.id > 0 && c.page === TAB && !stale(c.id)) return true;
    var r = await chatIn({ type: 'chat', user: c.user, color: c.color || '', badges: [], text: gameText(c.shown), bits: c.bits | 0 });
    if(!r || !r.ok || !r.id) return false;
    c.id = r.id; c.page = TAB; return true;
  }
  function aucCancel(why){
    if(!auc) return;
    var a = auc, bids = topBids(aucCheers().filter(isBid));
    if(!cur) roundBegin('bits', a.n); bids.forEach(function(c, i){ roundEntry(c, { bid: i + 1, lost: 'the auction was cancelled' }); });
    if(a.winner) roundEntry(a.winner, { bid: 1, lost: 'the auction was cancelled' });
    roundEnd('cancelled', { owed: why });
    log('auction cancelled (' + why + '): ' + (a.winner ? a.winner.user + '\'s winning bid' : bids.length + ' bids') + ' never spawn');
    auc = null; aucSave(); cheers = [];
  }
  function listenFor(t){ return t === 'web' ? WEB_LISTEN : t === 'sub' ? SUB_LISTEN : t === 'bits' ? BITS_LISTEN : t === 'spam' ? SPAM_LISTEN : ENEMY_LISTEN; }
  /* ---- SPAM ROULETTE (Mott 2026-12-20): the most spammed IDEA in the window wins, not a person. EVERY line counts, from
     anyone, as often as they like (fast typers carry an idea). Lines are the same idea when they match with caps,
     spaces and punctuation ignored (winKey: plain text matching, nothing reads chat for it). Each idea keeps its FIRST
     line: its exact words and its writer's name; "+N" is how many other people typed it too. The game is told the live
     top 3 ("spam" {left, rows:[{id, user, text, count, others}]}). At the close the most spammed few are read in the
     roulette's ONE read (so "lol lol lol" can't win); the most spammed enemy idea wins, a tie going to the idea that got
     there first. No random reel. Nobody spamming an idea: no enemy, the next roulette sooner, as every special. */
  var spam = null;   /* {opened, ideas: {key: idea}, dirty, closed} */
  function spamIn(l, color){
    if(!spam || spam.closed || l.at < spam.opened) return;
    var k = winKey(l.words); if(!k) return;
    var i = spam.ideas[k];
    if(!i) i = spam.ideas[k] = { id: l.id, user: l.user, login: l.login, color: color || '', words: l.words, shown: l.shown, test: l.test, count: 0, users: {}, at: l.at };
    i.count++; i.users[l.login || String(l.user).toLowerCase()] = 1; i.reached = l.at; spam.dirty = true;
  }
  function spamOthers(i){ return Math.max(0, Object.keys(i.users).length - 1); }
  function spamTop(n){
    var all = spam ? Object.keys(spam.ideas).map(function(k){ return spam.ideas[k]; }) : [];
    all.sort(function(a, b){ return b.count - a.count || a.reached - b.reached; });
    return n ? all.slice(0, n) : all;
  }
  function spamRow(i){ return { id: i.id, user: i.user, text: i.shown, count: i.count, others: spamOthers(i) }; }
  async function spamBoard(end){
    while(spam && !spam.closed){
      if(spam.dirty){ spam.dirty = false; ask({ type: 'spam', left: Math.max(0, Math.ceil((end() - Date.now()) / 1000)), rows: spamTop(3).map(spamRow) }); }
      await sleep(400);
    }
  }
  async function readSpam(opened, run){
    windowSample(opened);   /* (the window's lines are counted, not sampled: the pool lets them go) */
    var none = { pick: null, others: [], empty: true };
    if(!spam){ return none; }
    spam.closed = true;
    var wins = recentWins(), all = spamTop().filter(function(i){ return i.test || !wins[winKey(i.words)]; }), lines = all.slice(0, SPAM_READ);
    spam = null;
    if(!lines.length){ log('spam roulette: nobody spammed an idea'); return none; }
    lines.forEach(function(l){ roundEntry(l); });
    var r = await keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }), made: made.slice(-MADE_MAX) }, 45000);
    if(gs.run !== run) return { pick: null, others: [] };
    var got = {}, pick = null;
    (r.results || []).forEach(function(x){ var l = lines[(x.n | 0) - 1]; if(l && !got[l.id]) got[l.id] = x; });
    lines.forEach(function(l){ var x = got[l.id], idea = !r.ok || (x && (x.kind === 'thing' || x.kind === 'ally'));
      if(idea && !pick){ pick = l; l.character = String((x && x.character) || ''); l.friendly = !!x && (x.kind === 'ally' || x.friendly === true); l.hl = x && Array.isArray(x.highlight) ? x.highlight : []; highlight(l); }
      else ask({ type: 'grant', id: l.id, kind: 'none', reason: idea ? 'a more spammed idea won' : ((x && x.reason) || 'not an enemy idea') }); });
    if(!r.ok) report('read_failed', 'spam roulette: reading ' + lines.length + ' ideas failed (' + (r.error || 'status ' + r.status) + '): the most spammed wins as it is');
    if(pick){ if(!pick.test) noteWin(pick.words); noteWinner(pick.user); pick.spam = pick.count; pick.plus = spamOthers(pick); }
    log('spam roulette: ' + all.length + ' ideas' + (pick ? ', "' + pick.words + '" wins x' + pick.count + ' (' + pick.user + ' +' + spamOthers(pick) + ')' : ', none an enemy idea'));
    return { pick: pick, others: lines.filter(function(l){ return l !== pick; }).slice(0, BOX_SHOWN - 1).map(spamRow) };
  }
  function entersType(l, t){ return t === 'sub' ? !!l.sub : t === 'web' ? !!l.web : t === 'bits' ? l.bits > 0 : true; }
  /* a cheer's own words: Twitch's cheermotes ("Cheer100", "Kappa50") out, so the designer never gets them */
  function noCheermotes(t){ return String(t || '').split(/\s+/).filter(function(w){ return w && !/^[A-Za-z]+\d+$/.test(w); }).join(' '); }
  CD._types = { nextType: nextType, typeOn: typeOn, noCheermotes: noCheermotes, monetized: monetized, set: function(o){ if('paid' in o) paidChannel = o.paid; if('rounds' in o) rounds = o.rounds; if('coin' in o) coin = o.coin; } };   /* (for the page's own checks) */
  /* other stream bots: never shown or read (chat.py CHAT_BOTS, keep in step) */
  var BOTS = { chatdungeonio: 1, nightbot: 1, streamelements: 1, moobot: 1, fossabot: 1, streamlabs: 1, soundalerts: 1, wizebot: 1, sery_bot: 1, kofistreambot: 1,
               commanderroot: 1, anotherttvviewer: 1, stay_hydrated_bot: 1, lurxx: 1, streamlootsbot: 1 };
  /* a channel's own bots too (boopertv 2026-12-17: Stream Sniper kept picking boopersbot): Twitch's "bot-badge", or a
     login ending in "bot" (boopersbot, feetbot_, streamlootsbot2). Never shown or read, like BOTS. */
  function isBot(login, tags){
    return !!BOTS[login] || /bot[_\d]*$/.test(login) || /(^|,)bot-badge\//.test((tags && (tags['source-badges'] || tags.badges)) || '');
  }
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
  /* ---- roulette failure reports (2026-12-11, Mott: a roulette that failed in a streamer's page was only in its console).
     Each time the roulette fails here (the bot's lines refused, a window nobody sent a line in or with no idea, the read or a
     design failing, the game not taking the pick, the key refused, the game going quiet, or no window for minutes) it is
     noted with a short reason and sent with the stream key every ~10 s (creations.sql roulette_report); the Owner
     Dashboard lists them. Never a chat line. The same kind and reason again within 5 minutes is only counted, and goes
     with the next one sent after that ("x7"). */
  var reports = [], reportAt = 0, reportSeen = {}, REPORT_SAME_MS = 5 * 60000;
  function report(kind, detail){
    detail = String(detail || '').replace(/\s+/g, ' ').slice(0, 280);
    log('roulette report ' + kind + ': ' + detail);
    var key = kind + '|' + detail, now = Date.now(), seen = reportSeen[key];
    if(seen && now - seen.at < REPORT_SAME_MS){ seen.n++; return; }
    if(seen && seen.n) detail += ' (x' + (seen.n + 1) + ' in the last ' + Math.round((now - seen.at) / 60000) + ' min)';
    reportSeen[key] = { at: now, n: 0 };
    reports.push({ kind: kind, detail: detail.slice(0, 300), ms: now });
    if(reports.length > 60) reports.splice(0, reports.length - 60);
  }
  function reportFlush(keep){
    if(!reports.length || (!keep && Date.now() - reportAt < 10000)) return;
    var k = keyNow(); if(!k) return;   /* (no key yet: they wait for one) */
    reportAt = Date.now();
    rpc('roulette_report', { stream_key: k, rows: reports.splice(0, 20) }, keep);
  }
  /* ---- the roulette round log (2026-12-19, Mott after ultradan_'s stream, a bit auction nobody could look into: "can you
     add logging to these new roulettes so you can actually see this stuff?"). ONE row per roulette round (chat, sub, bits,
     web and the clown's gun roulette) and one per printer job, sent with the stream key every ~10 s (creations.sql
     roulette_log -> private.roulette_rounds; the Owner Dashboard's Errors tab lists them under its reports). A round's row:
     its type and number, when it opened, closed and ended, how many lines were heard, every entry that was read or bid
     (chatter, the line as sent, the words the reader got, bits / sub / web), the reader's kind for each and why each one
     lost, the winner and how it won (the auction's top bid, a weighted pick with each idea's odds), and what came of it
     (spawned with its design's name and creation, reused, dropped by a death or a new run, the game refusing it, the design
     failing). Only the round's own entries (ROUND_ENTRIES at most), never the rest of chat. Every row is also printed to
     the console ("[chat] round {...}", "[chat] print {...}"), which the PC host writes to host.log. A database without
     roulette_log (before Update Online) answers 404: the page keeps its rows and tries again 10 minutes later. */
  var ROUND_ENTRIES = 40, ROUND_ROWS_MAX = 60, logRows = [], logSent = 0, logOffUntil = 0, cur = null;
  var LOG_VERSION = '2026-12-19', pageBuild = '';
  try{ fetch('play/play.json', { cache: 'no-store' }).then(function(r){ return r && r.ok ? r.json() : null; })
    .then(function(j){ var m = j && /[?&]v=([0-9a-f]+)/.exec(String(j.codeUrl || '')); if(m) pageBuild = m[1]; }, function(){}); }catch(e){}
  function roundBegin(type, n){
    if(cur) roundEnd('cut_short');
    cur = { type: type, n: n | 0, opened: Date.now(), entries: [], byId: {}, more: 0 };
  }
  function roundEntry(l, o){
    if(!cur || !l) return;
    var e = cur.byId[l.id];
    if(!e){ if(cur.entries.length >= ROUND_ENTRIES){ cur.more++; return; }
      e = { id: l.id | 0, user: String(l.login || l.user || '').slice(0, 25), text: String(l.shown || l.words || '').slice(0, 300) };
      if(l.words !== undefined && l.words !== l.shown) e.words = String(l.words).slice(0, 300);
      if(l.bits) e.bits = l.bits | 0; if(l.sub) e.sub = 1; if(l.web) e.web = 1; if(l.test) e.test = 1;
      cur.byId[l.id] = e; cur.entries.push(e); }
    if(o) Object.keys(o).forEach(function(k){ if(o[k] !== undefined && o[k] !== '') e[k] = typeof o[k] === 'string' ? o[k].slice(0, 200) : o[k]; });
  }
  function roundSet(o){ if(cur) Object.keys(o).forEach(function(k){ if(o[k] !== undefined) cur[k] = o[k]; }); }
  function roundEnd(outcome, o){
    if(!cur) return;
    var c = cur; cur = null;
    if(o) Object.keys(o).forEach(function(k){ if(o[k] !== undefined) c[k] = o[k]; });
    var row = { type: c.type, n: c.n, outcome: c.outcome || outcome, opened: c.opened, ended: Date.now(), entries: c.entries };
    ['closed', 'heard', 'read', 'readError', 'more', 'winner', 'how', 'odds', 'design', 'creation', 'reused', 'error', 'owner', 'game', 'owed', 'resumed', 'left'].forEach(function(k){
      if(c[k] !== undefined && c[k] !== '' && c[k] !== 0) row[k] = c[k]; });
    logRow('round', row);
  }
  function logRow(kind, data){
    data.v = LOG_VERSION; if(pageBuild) data.build = pageBuild;
    try{ log(kind + ' ' + JSON.stringify(data)); }catch(e){}
    logRows.push({ kind: kind, ms: Date.now(), data: data });
    if(logRows.length > ROUND_ROWS_MAX) logRows.splice(0, logRows.length - ROUND_ROWS_MAX);
  }
  function logFlush(keep){
    var now = Date.now();
    if(!logRows.length || now < logOffUntil || (!keep && now - logSent < 10000)) return;
    var k = keyNow(); if(!k) return;
    logSent = now;
    var rows = logRows.splice(0, 10);
    try{
      fetch(cfg.url + '/rest/v1/rpc/roulette_log', { method: 'POST', headers: headers(), body: wire({ stream_key: k, rows: rows }), keepalive: !!keep })
        .then(function(r){ if(r.status === 404){ logOffUntil = Date.now() + 600000; logRows = rows.concat(logRows).slice(-ROUND_ROWS_MAX);
          log('roulette_log: the database has no round log yet (Update Online): kept, trying again in 10 minutes'); }
          else if(!r.ok) log('roulette_log: ' + r.status); }, function(){});
    }catch(e){}
  }
  CD._roundLog = { rows: function(){ return logRows.slice(); } };   /* (for the page's own checks) */
  function load(k){ try{ return localStorage.getItem(k) || ''; }catch(e){ return ''; } }
  function store(k, v){ try{ if(v) localStorage.setItem(k, v); else localStorage.removeItem(k); }catch(e){} }
  /* ---- chat code link (2026-12-16, Mott: link chat with no Twitch sign-in). The page's link popup (index.html) keeps
     {login, key} in this tab's sessionStorage (cdCodeLink) once the server heard "!chatdungeon 1234" from the channel's
     owner (creations.sql "Chat code link", twitch-bot link_wait). Such a link has no Twitch token, so its live check and
     badges come from the twitch-bot function (the app's own token), and its stream key is the link's own (no access_key).
     It ends when its key is refused (12 h, or unlinked elsewhere) or the owner or a mod types "!chatdungeon off". ---- */
  function codeLink(ch){
    try{ var j = JSON.parse(sessionStorage.getItem('cdCodeLink') || 'null');
      if(j && /^[a-z0-9_]{3,25}$/.test(j.login || '') && /^cd_[0-9a-f]{20,80}$/.test(j.key || '') && (!ch || j.login === ch)) return j; }catch(e){}
    return null;
  }
  function codeLinkEnd(why){
    var had = codeLink(); try{ sessionStorage.removeItem('cdCodeLink'); }catch(e){}
    if(!had) return; log('chat code link for #' + had.login + ' ended (' + why + ')');
    if(typeof CD.onLinkEnd === 'function') try{ CD.onLinkEnd(why, had.login); }catch(e){ log('onLinkEnd: ' + e); }
  }
  CD.codeLink = function(){ return codeLink(); };

  function chatterOnly(text, replyTo){
    var s = String(text || '').trim();
    if(replyTo || s.charAt(0) === '@') return 'a reply';   /* (chat.py: Twitch's reply-parent tag too) */
    var m = /^\s*!([A-Za-z][\w-]{0,30})/.exec(s);
    if(m && BOT_COMMANDS[m[1].toLowerCase()]) return 'a bot command';
    if(EVENT_VOTES[s.toLowerCase()]) return 'an event vote';
    var words = s.toLowerCase().match(/[a-z]+/g) || [];
    if(words.length && words.every(function(w){ var q = w.replace(/(.)\1+/g, '$1');
      return REACT[w] || REACT[q] || /^((ha)+h?|(he)+|(lo)+l?|l+m+a+o+|x+d+)$/.test(w); })) return 'just reacting';
    return '';
  }
  var MAX_MESSAGE = 500;   /* (chat.py MAX_MESSAGE) */
  function letters(t){ var n = 0; String(t || '').replace(/\p{L}/gu, function(){ n++; return ''; }); return n; }
  /* chat.py design_words: what the reader and the designer get (Twitch emotes out by Twitch's own positions, emoji out) */
  function designWords(text, emotes){
    var cps = Array.from(String(text || ''));
    if(emotes){ String(emotes).split('/').forEach(function(e){ var r = e.split(':')[1] || ''; r.split(',').forEach(function(p){
      var a = p.split('-'), s = +a[0], t = +a[1]; if(isFinite(s) && isFinite(t)) for(var i = s; i <= t && i < cps.length; i++) cps[i] = ' '; }); }); }
    return cps.join('').replace(/\u{E0000}/gu, '').replace(/[\p{Extended_Pictographic}‍️⃣\u{E0000}-\u{E007F}]/gu, ' ')
      .split(/\s+/).filter(Boolean).join(' ').slice(0, MAX_MESSAGE);
  }

  /* ---- emotes never reach the designer (Mott 2026-12-12: "Rad Jelly Kappa" came from a Kappa in the winning line).
     designWords takes emotes out by Twitch's own positions, but only a Twitch line has those: printed chats, website
     lines and sends, drops and wishes reach the designer with no positions. So every text sent to the designer (keyed,
     design-enemy) also loses each whole word that is a known emote name, exactly as typed (emote names are case-
     sensitive and only work as a whole word, as on Twitch). Known names: every emote Twitch's tags marked in this chat,
     Twitch's global and this channel's emotes (Helix), and BTTV / FFZ / 7TV global and channel emotes. A third-party
     name that looks like a plain word ("cat", "Clap") is left alone; only Twitch's own emotes and odd-shaped names
     (OMEGALUL, monkaS, catJAM) go. Rule-based, nothing reads the chat. */
  var emoteNames = Object.create(null), emoteAsked = {};
  function emoteAdd(name, plainOk){
    name = String(name || ''); if(!name || name.length > 60 || /\s/.test(name)) return;
    if(!plainOk && /^[A-Za-z][a-z]*$/.test(name)) return;   /* (a third-party "cat", "Clap": too likely a real word) */
    emoteNames[name] = 1; return true;
  }
  /* Twitch's best-known global emotes, there from the start (the full list comes from Helix when the sign-in allows) */
  ('Kappa KappaPride Keepo LUL PogChamp PogBones Kreygasm ResidentSleeper BibleThump 4Head DansGame SwiftRage NotLikeThis ' +
   'BabyRage TriHard CoolStoryBob SeemsGood VoHiYo WutFace HeyGuys Jebaited MrDestructoid PJSalt SMOrc cmonBruh FailFish ' +
   'FrankerZ OSFrog BloodTrail CoolCat GivePLZ TakeNRG HSCheers PopCorn KomodoHype EleGiggle MingLee DoritosChip ' +
   'TwitchUnity StinkyCheese BOP CurseLit PunchTrees GlitchCat imGlitch duDudu panicBasket').split(' ').forEach(function(n){ emoteAdd(n, true); });
  /* the exact words Twitch's emotes tag marks in a line ("id:start-end,..." in code points, inclusive end) */
  function emoteLearn(text, tag){
    if(!tag) return; var cps = Array.from(String(text || ''));
    String(tag).split('/').forEach(function(e){ var r = e.split(':')[1] || ''; r.split(',').forEach(function(p){
      var m = /^(\d+)-(\d+)$/.exec(p); if(m && +m[2] >= +m[1] && +m[2] < cps.length) emoteAdd(cps.slice(+m[1], +m[2] + 1).join(''), true); }); });
  }
  function emoteFetch(key, url, pick, headers, plainOk){
    if(emoteAsked[key]) return; emoteAsked[key] = 1;
    fetch(url, headers ? { headers: headers } : undefined).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
      if(!j){ setTimeout(function(){ emoteAsked[key] = 0; }, 600000); return; }
      var names = pick(j) || [], n = 0; names.forEach(function(x){ if(typeof x === 'string' && emoteAdd(x, plainOk)) n++; });
      log('emote names (' + key + '): ' + n); }).catch(function(){ setTimeout(function(){ emoteAsked[key] = 0; }, 600000); });
  }
  function emoteLoad(room){
    var codes = function(a){ return (a || []).map(function(e){ return e && (e.code || e.name); }); };
    emoteFetch('bttv', 'https://api.betterttv.net/3/cached/emotes/global', codes);
    emoteFetch('ffz', 'https://api.betterttv.net/3/cached/frankerfacez/emotes/global', codes);
    emoteFetch('7tv', 'https://7tv.io/v3/emote-sets/global', function(j){ return codes(j.emotes); });
    var tok = load('cdTwTok');
    if(/^[A-Za-z0-9]+$/.test(tok)) clientId(tok).then(function(cid){ if(!cid) return; var h = { Authorization: 'Bearer ' + tok, 'Client-Id': cid };
      emoteFetch('twitch', 'https://api.twitch.tv/helix/chat/emotes/global', function(j){ return (j.data || []).map(function(e){ return e.name; }); }, h, true);
      if(room) emoteFetch('twitch ' + room, 'https://api.twitch.tv/helix/chat/emotes?broadcaster_id=' + room, function(j){ return (j.data || []).map(function(e){ return e.name; }); }, h, true);
    }).catch(function(){});
    if(!room) return;
    emoteFetch('bttv ' + room, 'https://api.betterttv.net/3/cached/users/twitch/' + room, function(j){ return codes((j.channelEmotes || []).concat(j.sharedEmotes || [])); });
    emoteFetch('ffz ' + room, 'https://api.betterttv.net/3/cached/frankerfacez/users/twitch/' + room, codes);
    emoteFetch('7tv ' + room, 'https://7tv.io/v3/users/twitch/' + room, function(j){ return codes(j.emote_set && j.emote_set.emotes); });
  }
  /* a text without its emote words: separators kept (a prompt's lines stay lines), doubled spaces closed up */
  function noEmotes(t){
    if(typeof t !== 'string' || !t) return t;
    var out = t.split(/(\s+)/).map(function(w){ return emoteNames[w] === 1 ? '' : w; }).join('');
    return out === t ? t : out.replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '');
  }
  /* what goes to the designer: its chat words (text, lines, note, an ask's prompt) without emote names */
  function designBody(body){
    if(!body || typeof body !== 'object') return body;
    var b = Object.assign({}, body);
    ['text', 'note', 'prompt'].forEach(function(k){ if(typeof b[k] === 'string') b[k] = noEmotes(b[k]); });
    if(Array.isArray(b.lines)) b.lines = b.lines.map(noEmotes);
    return b;
  }

  /* chat.py emote_spans: Twitch's emote positions (codepoints, inclusive end) as {id, s, n} in UTF-16 units of the text the
     game gets (7TV mark out, trimmed, 500 max): the game draws an emote only where these say, it never reads the words */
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
    if(codeLink(ch)){ emoteLoad('');   /* (a code link has no token: the function asks Twitch for the badges) */
      keyed('twitch-bot', { action: 'badges' }, 15000).then(function(r){ if(!r || !r.ok) return;
        var ok = function(u){ return /^https:\/\/static-cdn\.jtvnw\.net\/badges\/v1\/[0-9a-fA-F-]{8,64}\/[1-3]$/.test(u); }, pick = function(m){ var o = {}; Object.keys(m || {}).forEach(function(k){ if(ok(m[k])) o[k] = m[k]; }); return o; };
        badgeSets.global = pick(r.global); badgeAsked.global = 1;
        if(/^\d+$/.test(r.room_id || '')){ badgeSets[r.room_id] = pick(r.channel); badgeAsked[r.room_id] = 1; emoteLoad(r.room_id); }
        log('badges for this channel (code link): ' + Object.keys(badgeSets[r.room_id] || {}).length); });
      return; }
    badgeLoad('global'); emoteLoad('');
    var tok = load('cdTwTok'); if(!/^[A-Za-z0-9]+$/.test(tok)) return;
    clientId(tok).then(function(cid){ if(!cid) return;
      return fetch('https://api.twitch.tv/helix/users?login=' + encodeURIComponent(ch), { headers: { Authorization: 'Bearer ' + tok, 'Client-Id': cid } })
        .then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ var u = j && j.data && j.data[0], id = u && u.id; if(/^\d+$/.test(id || '')){ badgeLoad(id); emoteLoad(id); }
          if(u && typeof u.broadcaster_type === 'string'){ paidChannel = u.broadcaster_type === 'affiliate' || u.broadcaster_type === 'partner'; log('#' + ch + (paidChannel ? ' can have subs and bits' : ' has no subs or bits: no sub or bit rounds')); } }); }).catch(function(){});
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

  /* ---- half an emoji (2026-12-23): an emoji is two units, and text cut by length can end on the first of them. The game
     and the database both refuse such text, which lost a whole print's answer. cutWhole cuts without splitting one;
     wire is JSON.stringify for everything that leaves the page (the game, the cloud, the database), with any unit that
     has lost its other half swapped for the replacement character, whatever cut made it. ---- */
  function cutWhole(s, n){
    s = String(s); if(s.length <= n) return s;
    var c = s.charCodeAt(n - 1); return s.slice(0, c >= 0xD800 && c <= 0xDBFF ? n - 1 : n);
  }
  function mended(s){
    var i, c, d, out = null;
    for(i = 0; i < s.length; i++){
      c = s.charCodeAt(i);
      if(c < 0xD800 || c > 0xDFFF){ if(out !== null) out += s.charAt(i); continue; }
      d = c <= 0xDBFF && i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if(d >= 0xDC00 && d <= 0xDFFF){ if(out !== null) out += s.charAt(i) + s.charAt(i + 1); i++; continue; }
      if(out === null) out = s.slice(0, i);
      out += '\ufffd';
    }
    return out === null ? s : out;
  }
  function wire(o){ return JSON.stringify(o, function(k, v){ return typeof v === 'string' ? mended(v) : v; }); }

  /* ---- the game: one message in, its reply back (null: no answer). A paused game answers {paused}: sent again. ---- */
  window.addEventListener('cdbridge', function(e){ var d = e.detail || {}, w = waits[d.id]; if(!w) return; delete waits[d.id];
    var r = null; try{ r = d.reply ? JSON.parse(d.reply) : null; }catch(x){ r = null; } w(r); });
  function askOnce(msg, ms){
    var u = game || window.unityInstance; if(!u || !bridgeUp) return Promise.resolve(null);
    var id = ++seq;
    return new Promise(function(res){
      var t = setTimeout(function(){ if(waits[id]){ delete waits[id]; res(null); } }, ms || 6000);
      waits[id] = function(r){ clearTimeout(t); res(r); };
      try{ u.SendMessage('TerminalModelSpawner', 'BridgeIn', JSON.stringify({ id: id, line: wire(msg) })); }
      catch(x){ clearTimeout(t); delete waits[id]; res(null); }
    });
  }
  function ask(msg, ms){
    return askOnce(msg, ms).then(function(r){
      if(r && r.paused){ pausedAt = Date.now(); return sleep(500).then(function(){ return on || ghost ? ask(msg, ms) : null; }); }
      if(r) note(r);
      return r;
    });
  }
  function note(r){
    if('call' in r) gs.call = r.call === 'event' ? 'curse' : (r.call || '');
    gs.roomFights = !!r.roomFights; gs.building = !!r.building;
    gs.finale = r.finale || ''; gs.frozen = !!r.frozen; gs.chatOff = !!r.chatOff;
    if('batch' in r) gs.batch = !!r.batch;   /* (this game takes chat_batch: chat goes in batches, chatBatch) */
    gs.gun = r.gunRoulette | 0;   /* (the clown sold a spin of his gun roulette: builds before it never send it) */
    gs.gate = !!r.gate;   /* (the first door waits for chat's "!open": World/ChatGate.cs) */
    if(r.ended && !gs.ended) downs++;
    gs.ended = !!r.ended;
    gs.over = !!r.over;   /* (the run is over for good: out of lives, or won; not a life lost. A game before 2026-12-19 never says) */   /* (dead, game over or won: no run going, so no bot lines and no windows; builds before 12-08 never send it) */
    if(r.roulettes && typeof r.roulettes === 'object') gs.types = r.roulettes;   /* (the streamer's on/off for each special round) */
    gs.friends = r.friends | 0;   /* (friends fighting for the streamer right now: a friendly idea's odds drop, FRIEND_ODDS) */
    if((r.questEvents && r.questEvents.length) || killsLeft.length) killNote(r.questEvents);
    var first = r.runFirstId | 0;
    if(first > gs.run){ var had = gs.run; gs.run = first; if(had) newRun(); }
    if(r.prints && r.prints.length) printNote(r.prints);
    if(r.drops && r.drops.length) dropNote(r.drops);
    if(r.ward && (r.ward.run | 0) > 0 && (r.ward.run | 0) !== asked.ward){ asked.ward = r.ward.run | 0; wardCast(r.ward); }
    if(r.voidCredits && (r.voidCredits.run | 0) > 0 && (r.voidCredits.run | 0) !== asked.credits){ asked.credits = r.voidCredits.run | 0; voidCredits(r.voidCredits); }
  }

  /* ---- chat.py's one-shot asks (the cloud's action "ask": its own prompt and schema for each, keep the prompts here in
     step with chat.py). Each game run asks once: the reply's "run" says which. */
  var asked = { ward: 0, credits: 0 };
  function askCloud(which, prompt, ms){ return keyed('design-enemy', { action: 'ask', which: which, prompt: prompt }, ms); }
  /* The wizard's spell (chat.py ward_director / ward_prompt): while a wizard casts, every reply says so until it comes;
     too slow and the game casts one of its own */
  async function wardCast(w){
    var made = (w.made || []).map(function(m){
      var line = '- ' + m.kind + ': ' + m.name;
      if((m.count | 0) > 1) line += ' (made ' + m.count + ' times)';
      if(m.kind === 'enemy') line += ' [' + (m.state || 'dead') + ']';
      if((m.damage | 0) > 0) line += ', has taken ' + m.damage + ' HP off ' + (channel || 'the streamer');
      if(m.asked) line += '; chat said: "' + m.asked + '"';
      if(m.tags && m.tags.length) line += '; tags: ' + m.tags.join(', ');
      return line; }).join('\n') || '(nothing yet)';
    var wrong = (w.troubles || []).map(function(t){ return '- ' + t; }).join('\n') || '(nothing)';
    var spells = (w.spells || []).map(function(t){ return '- ' + t; }).join('\n') || '(none)';
    var prompt = 'What chat has made this run, oldest first:\n' + made + '\n\nWrong with ' + (channel || 'the streamer') + ' right now:\n' + wrong +
      '\n\nSpells they already have:\n' + spells + '\n\nCast your spell.';
    log('WIZARD: working out a spell...');
    var r = await askCloud('ward', prompt, 50000);
    if(!(r.ok && r.reply && typeof r.reply === 'object')){ log("WIZARD: no spell (" + (r.error || r.status) + "); the game casts its own"); return; }
    var a = await ask({ type: 'ward', run: w.run | 0, ward: r.reply }, 10000);
    log('WIZARD: "' + (r.reply.name || '') + '": ' + ((a && a.message) || 'the game is gone'));
  }
  /* One Floor's end credits (chat.py credits_director): a funny "went on to..." line for each of the run's creatures */
  async function voidCredits(v){
    var cast = (v.creatures || []).filter(function(c){ return c && c.name; });
    if(!cast.length) return;
    var prompt = 'The creatures:\n' + cast.map(function(c){ return '- ' + c.name + ' (made by ' + (c.by || 'chat') + '; chat asked for: ' + (c.about || c.name) + ')'; }).join('\n');
    log('CREDITS: writing the end credits for ' + cast.length + ' creatures...');
    var r = await askCloud('credits', prompt.slice(0, 19000), 95000);
    if(!(r.ok && r.reply && Array.isArray(r.reply.lines))){ log("CREDITS: failed (" + (r.error || r.status) + "); the game uses its own lines"); return; }
    var lines = r.reply.lines.filter(function(l){ return l && typeof l === 'object'; }).map(function(l){ return { name: String(l.name || ''), line: String(l.line || '') }; });
    var a = await ask({ type: 'void_credits', run: v.run | 0, lines: lines }, 10000);
    log('CREDITS: ' + lines.length + ' lines: ' + ((a && a.message) || 'the game is gone'));
  }

  /* ---- enemies' designed drops (2026-12-08; chat.py drop_maker, keep in step). The game lists each one ("drops") from
     the moment its enemy spawns until "drop_done" comes: chat's own words for a weapon or item it drops, and the enemy's
     model of it. The cloud designs it (drop: true adds the drop note for the designer only, so the same words saved before
     are reused and a new one is saved under them; an item with no look of its own takes the enemy's parts). Not ready when
     the enemy dies: it drops lemons, and this still finishes it (it's saved for next time). */
  var DROP_MAKERS = 3, dropsSeen = {}, dropQueue = [], dropBusy = 0;
  function dropNote(drops){
    drops.forEach(function(d){
      var did = d && (d.id | 0); if(!did || !String(d.text || '').trim() || (d.kind !== 'item' && d.kind !== 'weapon')) return;
      var k = gs.run + ':' + did; if(dropsSeen[k]) return; dropsSeen[k] = 1;
      dropQueue.push(d);
    });
    while(dropBusy < DROP_MAKERS && dropQueue.length){ dropBusy++; dropOne(dropQueue.shift()).catch(function(e){ log('drop: ' + e); }).then(function(){ dropBusy--; dropNote([]); }); }
  }
  async function dropOne(d){
    var did = d.id | 0, kind = d.kind, text = String(d.text || '').split(/\s+/).filter(Boolean).join(' ').slice(0, MAX_MESSAGE);
    var user = cutWhole(String(d.user || '').trim(), 40), started = Date.now();
    var parts = kind === 'item' && Array.isArray(d.parts) && d.parts.length ? d.parts : null;
    log('drop for ' + (d.enemy || 'an enemy') + ': ' + kind + ' "' + text + '"');
    var body = { action: 'design', kind: kind, text: text, drop: true, reuse: true, source: 'twitch' };
    if(parts) body.parts = parts;
    if(user) body.chatter = user; else body.save = false;
    var r = await keyed('design-enemy', body, 150000), des = r.ok && r.design && typeof r.design === 'object' ? r.design : null;
    /* (a dropped sword stays a sword, as it does on the PC; only the clown sells guns only) */
    if(!des){ log('drop "' + text + '": the design failed, it drops lemons (' + (r.error || r.status) + ')');
      return ask({ type: 'drop_done', id: did, kind: 'none', reason: 'the design failed' }, 10000); }
    var done = { type: 'drop_done', id: did };
    if(kind === 'item'){ if(parts && !(des.parts && des.parts.length)) des.parts = parts; var g = itemGrant(des); done.kind = g[0]; done[g[1]] = g[2]; des = g[2]; }
    else { done.kind = 'weapon'; done.weapon = des; }
    done.madeBy = des.madeBy || '';
    var a = await ask(done, 10000);
    log('drop "' + text + '" -> ' + done.kind + ' "' + (des.name || '') + '"' + (r.reused ? ' (reused #' + r.reused + ')' : '') + ' in ' +
      Math.round((Date.now() - started) / 1000) + 's: ' + ((a && a.message) || 'the game is gone'));
  }

  /* ---- item printers (2026-12-08, Mott: "I DIDNT KNOW PRINTERS WERE OFF IN BROWSER. FIX"): chat.py print_maker, keep in step.
     The game lists the chats fed to its printers on every reply ("prints") until "print_done" comes. Each one, once: the
     cloud's print_read reads that ONE line (the chat read rule's one exception), then the kind's designer makes it and
     print_done hands it to the waiting printer; kind "none" jams it (the game gives the chat back). Every tab runs its own
     game, so every tab makes its own game's prints. NO JUNK (Mott 2026-12-19: "lets just remove the printers ability to
     print junk"): every line is a weapon, an item or a creature; an unknown kind is an item. print_done IS SENT AGAIN until
     the game answers (Mott 2026-12-19, King Von waiting at 94% with the design made): PRINT_TRIES at most, waits growing
     from 1 s; the game answers a print it already took "already taken" and does nothing twice (ItemPrinter.OnDone). */
  var PRINT_MAKERS = 5, PRINT_TRIES = 6, printsSeen = {}, printQueue = [], printBusy = 0;
  var PRINT_DESIGN_KIND = { weapon: 'weapon', item: 'item', friend: 'enemy', enemy: 'enemy' };
  var PRINT_FIELD = { weapon: 'weapon', enemy: 'model' };
  var ITEM_USES = { drink: 1, throw: 1, wear: 1 };
  /* WEARABLES (Mott, 2026-12-21; chat.py item_grant, keep in step): an item designed to be worn is armor in its slot, else a
     trinket; each ability keeps a worn trigger, any other is equip. Only the owner's stream gets wear designs until the
     wording is approved (design-enemy index.ts wearTest). */
  var WEAR_TRIGGERS = { equip: 1, timer: 1, hurt: 1, hit: 1, kill: 1, land: 1, shot: 1 };
  var WEAR_ARMOR = { head: 1, chest: 1, legs: 1, feet: 1 };
  function printNote(prints){
    prints.forEach(function(p){
      var pid = p && (p.id | 0); if(!pid || !String(p.text || '').trim()) return;
      var k = gs.run + ':' + pid;   /* (print numbers start again each game) */
      if(printsSeen[k]) return; printsSeen[k] = 1;
      printQueue.push(p);
    });
    while(printBusy < PRINT_MAKERS && printQueue.length){ printBusy++; printOne(printQueue.shift()).catch(function(e){ log('printer: ' + e); }).then(function(){ printBusy--; printNote([]); }); }
  }
  /* chat.py item_grant: a harmful item is a wish that goes off at once (curse), a throw a throwable, the rest a powerup */
  function itemGrant(d){
    var harmful = d.harmful === true, use = ITEM_USES[d.use] ? d.use : 'drink', trigger = harmful || use === 'throw' ? 'now' : 'use';
    if(use === 'wear' && !harmful){
      (d.abilities || []).forEach(function(a){ if(a && typeof a === 'object' && !WEAR_TRIGGERS[a.trigger]) a.trigger = 'equip'; });
      var piece = { name: d.name || '', parts: d.parts || [], preset: '', abilities: d.abilities || [], projectile: d.projectile };
      if(WEAR_ARMOR[d.slot]){ piece.slot = d.slot; piece.defense = typeof d.defense === 'number' && d.defense > 0 ? d.defense : 1; return ['armor', 'armor', piece]; }
      return ['gear', 'gear', piece];
    }
    (d.abilities || []).forEach(function(a){ if(a && typeof a === 'object') a.trigger = trigger; });
    if(harmful) return ['curse', 'curse', { name: d.name || '', preset: '', abilities: d.abilities || [], madeBy: d.madeBy || '' }];
    return use === 'throw' ? ['throwable', 'throwable', d] : ['powerup', 'powerup', d];
  }
  async function printOne(p){
    var pid = p.id | 0, text = cutWhole(String(p.text || '').trim(), MAX_MESSAGE), user = cutWhole(String(p.user || '').trim(), 40), fresh = !!p.fresh;
    var run = gs.run, started = Date.now();
    /* (the round log: one row per print, with what the game said to print_done: "printed", "No printer is waiting on that
       print." (it jammed or was taken away meanwhile), the run gone...) */
    var row = { id: pid, user: user.slice(0, 25), text: text.slice(0, 300) };
    if(fresh) row.test = 1;
    function printLog(outcome, a){ row.outcome = outcome; row.secs = Math.round((Date.now() - started) / 1000);
      if(a !== undefined) row.game = a ? (a.ok ? 'ok' : 'refused') + (a.message ? ': ' + String(a.message).slice(0, 140) : '') : 'no answer';
      logRow('print', row); return a; }
    /* (sent again until the game answers: an answer lost on the way left a finished print waiting for good) */
    async function hand(done){
      for(var t = 1, wait = 1000; ; t++, wait = Math.min(wait * 2, 15000)){
        var a = await ask(done, 10000);
        if(a || t >= PRINT_TRIES || gs.run !== run || !on){ if(t > 1) row.tries = t; return a; }
        log('printer ' + user + ': no answer to print_done #' + pid + ' (try ' + t + '), sending it again');
        await sleep(wait);
      }
    }
    function jam(why){ log('printer ' + user + ': "' + text + '" ' + why); row.jam = why;
      return hand({ type: 'print_done', id: pid, kind: 'none', reason: why }).then(function(a){ return printLog('jammed', a); }); }
    /* (a roulette's runner-up, bought at a market: always a friend of its prompt, so nothing reads it; Mott 2026-12-21) */
    var read = p.friend ? { ok: true, kind: 'friend', power: 5, name: cutWhole(text, 40) } : await keyed('design-enemy', { action: 'print_read', text: text, user: user }, 45000);
    if(p.friend) row.runnerUp = 1;
    if(gs.run !== run){ printLog('new_run'); return; }
    if(!read.ok){ row.error = String(read.error || 'status ' + read.status).slice(0, 160); return jam("it couldn't read the chat"); }
    var kind = PRINT_DESIGN_KIND[read.kind] ? read.kind : 'item';
    row.kind = kind; row.power = read.power | 0; row.name = cutWhole(read.name || '', 40);
    var done = { type: 'print_done', id: pid, kind: kind, power: read.power | 0, name: cutWhole(read.name || text, 40) };
    log('printer ' + user + ': "' + text + '" -> ' + kind + ', power ' + done.power + ': ' + done.name);
    var dkind = PRINT_DESIGN_KIND[kind], friend = kind === 'friend';
    /* (as chat.py run_design: the same words saved before are reused, not for the printer test; a friend reuses a saved
       creature, charmed by the game, and only words never saved get a friend designed (Mott 2026-12-12); a real
       chatter's line is saved online, never a friend, a harmful item, the test's or a made-up one) */
    var body = { action: 'design', kind: dkind, text: text, friend: friend, reuse: !fresh, source: 'twitch' };
    if(user && !fresh && (p.chatId | 0) > 0) body.chatter = user; else body.save = false;
    var d = null;
    for(var tries = 0; tries < 2 && !d; tries++){   /* (print_maker tries the design twice) */
      var r = await keyed('design-enemy', body, 150000);
      if(gs.run !== run){ printLog('new_run'); return; }
      d = r.ok && r.design && typeof r.design === 'object' ? r.design : null;
      if(!d) row.error = String(r.error || 'status ' + r.status).slice(0, 160); else { row.design = String(d.name || '').slice(0, 60); if(+r.reused > 0) row.reused = +r.reused; if(+r.creation_id > 0) row.creation = +r.creation_id; }
      if(!d) log('printer ' + user + ': the design failed' + (tries ? '' : ', trying once more') + ' (' + (r.error || r.status) + ')');
    }
    if(!d) return jam('the design failed');
    if(dkind === 'item'){ var g = itemGrant(d); done.kind = g[0]; done[g[1]] = g[2]; d = g[2]; }
    else done[PRINT_FIELD[dkind]] = d;
    done.madeBy = d.madeBy || '';
    var a = await hand(done);
    printLog('printed', a);
    log('printer ' + user + ': "' + text + '" done in ' + Math.round((Date.now() - started) / 1000) + 's -> ' + ((a && a.message) || 'the game is gone'));
  }
  /* ---- a website genie's wishes (chat.py genie_wish / grant_wish, keep in step): one quick read (the cloud's ask "genie":
     what kind, the nearest preset, a name, a gun's look and paint), then custom made by the cloud designer (wish: true,
     nothing modelled) with the preset as the fallback; armor, gear and charms are the preset. One wish a genie at a time. */
  var GENIE_KINDS = { weapon: 1, throwable: 1, powerup: 1, armor: 1, gear: 1, curse: 1, charm: 1 };
  var WISH_CUSTOM = { weapon: 'weapon', throwable: 'item', powerup: 'item', curse: 'item' };
  var WISH_FIELD = { weapon: 'weapon', powerup: 'powerup', armor: 'armor', gear: 'gear', throwable: 'throwable', curse: 'curse' };
  var GENIE_MIN_MS = 1200;   /* (the bar over the genie flashes up for at least this long) */
  var genieBusy = {};
  async function genieWish(id, user, text){
    if(letters(text) < MIN_LETTERS || genieBusy[user]) return;
    genieBusy[user] = true;
    var run = gs.run, started = Date.now();
    try{
      var q = await askCloud('genie', 'The genie says: ' + String(text).slice(0, MAX_MESSAGE), 45000);
      if(gs.run !== run || stale(id)) return;
      var read = q.ok && q.reply && typeof q.reply === 'object' ? q.reply : {};
      var kind = read.kind === 'happening' || read.kind === 'wish' ? 'curse' : String(read.kind || '');
      if(!GENIE_KINDS[kind]){ log('GENIE ' + user + ': "' + text + '" (just talking)'); ask({ type: 'genie_talk', user: user, id: id }); return; }
      var preset = String(read.preset || ''), name = cutWhole(String(read.name || text).trim(), 40);
      log('GENIE ' + user + ' WISHES: "' + text + '" -> ' + kind + ' ' + preset + ': ' + name);
      ask({ type: 'genie_making', user: user, id: id, kind: kind, label: name });
      var spec = { name: name, preset: preset }, custom = null;
      if(WISH_CUSTOM[kind]){
        var d = await keyed('design-enemy', { action: 'design', kind: WISH_CUSTOM[kind], text: text, wish: true, save: false }, 90000);
        if(gs.run !== run || stale(id)) return;
        custom = d.ok && d.design && typeof d.design === 'object' && (d.design.abilities || []).length ? d.design : null;
        log('GENIE ' + user + ': ' + (custom ? 'custom made in ' + Math.round((Date.now() - started) / 1000) + 's' : "couldn't be custom made, so it's the preset"));
      }
      if(custom){
        if(WISH_CUSTOM[kind] === 'item'){ var g = itemGrant(custom); kind = g[0]; custom = g[2]; if(kind === 'curse') wishSummons(custom, text); }
        else custom.melee = custom.melee || 'none';
        spec = custom; spec.name = String(custom.name || name).trim().slice(0, 48);
        if(Array.isArray(spec.parts)) spec.parts = [];
        if(spec.projectile && typeof spec.projectile === 'object') spec.projectile.parts = [];
      }
      if(kind === 'weapon' && !(spec.parts || []).length){   /* (never modelled: held as the ready-made gun the reader picked, in the wish's colours) */
        spec.look = String(read.look || '') || (spec.preset ? '' : preset);
        var colors = {};
        ['primary', 'secondary', 'trim', 'glow'].forEach(function(role){ if(/^#[0-9A-Fa-f]{6}$/.test(String(read[role] || ''))) colors[role] = read[role]; });
        if(Object.keys(colors).length) spec.colors = colors;
      }
      if(kind === 'armor' && !spec.slot) spec.slot = read.slot || 'head';
      var grant = { type: 'grant', id: id, kind: kind, immediate: true, genie: true, text: text, madeBy: (custom && custom.madeBy) || '' };
      if(WISH_FIELD[kind]) grant[WISH_FIELD[kind]] = spec;
      var wait = GENIE_MIN_MS - (Date.now() - started);
      if(wait > 0) await new Promise(function(res){ setTimeout(res, wait); });
      var a = await ask(grant, 10000);
      log('GENIE ' + user + ': ' + ((a && a.message) || 'the game is gone'));
    }catch(e){ log('GENIE ' + user + ': something went wrong (' + e + ')'); }
    finally{ delete genieBusy[user]; }
  }
  /* The creatures a wish calls in (chat.py start_wish_summons / _model_wish_summon, keep in step): each summon step that
     names a creature the game can't make itself gets a key in its `look`; each KIND (two at most) is designed by the
     cloud while the wish plays and sent as "summon_model" (the game's build orb forms it then; WishSummons). */
  var WISH_SUMMON_KINDS = 2, summonSerial = 0;
  var GAME_SPAWNS = { '': 1, copy: 1, minion: 1, mott: 1, clone: 1, mott_clone: 1, clone_of_mott: 1, player: 1, player_clone: 1, motta: 1, enemy: 1, enemies: 1, past_enemy: 1, chat_enemy: 1 };
  function gameHasModel(spawn){ var w = String(spawn || '').trim().toLowerCase().replace(/[ -]/g, '_'); return !!GAME_SPAWNS[w] || w.indexOf('enemy:') === 0; }
  function wishSummons(design, text){
    var kinds = {}, n = 0;
    (design.abilities || []).forEach(function(a){
      if(!a || typeof a !== 'object') return;
      [a.steps || []].concat((a.branches || []).map(function(b){ return (b && b.steps) || []; })).forEach(function(steps){
        for(var i = 0; i < steps.length; i++){
          var st = steps[i];
          if(!st || typeof st !== 'object' || st.op !== 'summon' || gameHasModel(st.spawn)) continue;
          var what = String(st.spawn).trim().slice(0, 300);
          if(!kinds[what]){
            if(n >= WISH_SUMMON_KINDS){ steps.splice(i--, 1); continue; }
            kinds[what] = 'wish_' + (++summonSerial) + '_' + (Math.floor(Date.now() / 1000) % 100000); n++;
          }
          st.look = kinds[what];
        }
      });
    });
    Object.keys(kinds).forEach(function(what){ modelSummon(kinds[what], what, text); });
  }
  async function modelSummon(key, what, text){
    var started = Date.now();
    var d = await keyed('design-enemy', { action: 'design', kind: 'enemy', text: what, save: false,
      note: "\nChat's whole wish, word for word: " + String(text).slice(0, 1500) + '\nMake ONE of these creatures (the game spawns the copies).' }, 130000);
    var spec = d.ok && d.design && typeof d.design === 'object' ? d.design : null;
    if(spec) spec.count = 1;
    var a = await ask(spec ? { type: 'summon_model', key: key, model: spec } : { type: 'summon_model', key: key, failed: true }, 10000);
    log('WISH: "' + what.slice(0, 60) + '" modelled in ' + Math.round((Date.now() - started) / 1000) + 's: ' + ((a && a.message) || 'the game is gone'));
  }
  function newRun(){ pool = []; poolSeen = 0; made = []; printQueue = []; dropQueue = []; gunDone = 0; log('new run: everything waiting is dropped'); }
  function stale(id){ return id > 0 && id < gs.run; }   /* (chat.py stale: a line from before this run) */
  /* the timer may count down: the game is in the dungeon on the timer roulette, nothing holds chat, the key works */
  /* the game's pause menu is open (it answers {paused} while it is) */
  function paused(){ return Date.now() - pausedAt < 2000; }
  function clear(){ return gs.open && !paused() && !gs.ended && !gs.roomFights && !gs.finale && !gs.frozen && !gs.chatOff && gs.call === 'normal' && Date.now() >= offUntil; }
  function canCall(){ return on && clear(); }

  /* ---- the cloud: stream key, designer, bot ---- */
  function headers(){ var h = { 'Content-Type': 'application/json', apikey: cfg.key }; if(cfg.key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + cfg.key; return h; }
  function cloud(fn, body, ms){
    var c = window.AbortController ? new AbortController() : null, t = c ? setTimeout(function(){ c.abort(); }, ms || 30000) : 0;
    return fetch(cfg.url + '/functions/v1/' + fn, { method: 'POST', headers: headers(), body: wire(body), signal: c ? c.signal : undefined })
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ clearTimeout(t); j.status = r.status; return j; }); },
            function(e){ clearTimeout(t); return { ok: false, status: 0, error: String(e && e.message || e) }; });
  }
  function keyName(ch){ return 'cdStreamKey:' + (ch || channel); }
  /* the stream key in use now: a chat code / channel-name link keeps its key in sessionStorage (cdCodeLink), not under keyName() */
  function keyNow(){ var cl = codeLink(channel); return cl ? cl.key : load(keyName()); }
  function streamKey(fresh, ch){
    var cl = codeLink(ch || channel);
    if(cl){ if(!fresh) return Promise.resolve(cl.key); codeLinkEnd('key refused'); return Promise.resolve(''); }   /* (a code link's key can't be made again here) */
    var k = load(keyName(ch)); if(k && !fresh) return Promise.resolve(k);
    var tw = load('cdTwTok'); if(!/^[A-Za-z0-9]+$/.test(tw)) return Promise.resolve('');
    if(keyWait) return keyWait;   /* (one ask at a time: calls made together, as several printers' reads, share it) */
    if(Date.now() - keyAsked < 70000) return Promise.resolve(k);  /* (access_key: one new key a minute) */
    keyAsked = Date.now();
    return keyWait = fetch(cfg.url + '/rest/v1/rpc/access_key', { method: 'POST', headers: headers(), body: JSON.stringify({ q_twitch_token: tw }) })
      .then(function(r){ return r.json().then(function(j){ if(r.ok && typeof j === 'string' && j.indexOf('cd_') === 0){ store(keyName(ch), j); return j; }
        log('no stream key: ' + ((j && j.message) || r.status)); return ''; }); }, function(){ return ''; })
      .then(function(v){ keyWait = null; return v; });
  }
  var keyWait = null;
  /* a cloud call with the key; a refused key gets a new one once (its old one may have been replaced elsewhere) */
  function keyed(fn, body, ms){
    if(fn === 'design-enemy') body = designBody(body);   /* (emotes never reach the designer, from any path) */
    return streamKey(false).then(function(k){ if(!k) return { ok: false, status: 401, error: 'no stream key' };
      return cloud(fn, Object.assign({ stream_key: k }, body), ms).then(function(r){
        if(r.status !== 401 && r.error !== 'bad key') return r;
        return streamKey(true).then(function(k2){ if(!k2 || k2 === k){ offUntil = Date.now() + 10 * 60000; log('the stream key was refused (over its limit, or switched off): roulette paused 10 min');
            report('key_refused', fn + ' ' + (body.action || '') + ': the stream key was refused (over its design limit, or switched off); roulette paused 10 min'); return r; }
          return cloud(fn, Object.assign({}, body, { stream_key: k2 }), ms); }); }); });
  }
  /* ---- may the bot post here? (2026-12-09: a streamer signed in through the old Twitch app, Twitch refused every bot
     line with "the broadcaster must have authorized the app with the channel:bot scope", and nobody saw it.) Twitch lets
     the bot post in a channel whose streamer granted channel:bot to the BOT'S app, or where it is a mod. CD.start asks
     Twitch's token check which app and permissions this sign-in has (grantOk); the page hears CD.onBot(kind, channel):
     'refused' the first time Twitch turns a bot line away (kind 'grant' too when the sign-in lacks the grant, so the
     page offers to sign in again; else only /mod helps), 'ok' once a line goes through. Once per channel each. ---- */
  var BOT_APP = 'cu4ztzvpizrtunp4lzxpj4iyyautp2';   /* (private.twitch_app's client_id; the database may name a newer one) */
  var grantOk = null, grantFor = '', botSaid = {};
  function botTell(kind){
    var k = channel + ':' + (kind === 'ok' ? 'ok' : 'refused'); if(botSaid[k]) return; botSaid[k] = 1;
    if(typeof CD.onBot === 'function') try{ CD.onBot(kind, channel); }catch(e){ log('onBot: ' + e); }
  }
  function grantCheck(ch){
    var tok = load('cdTwTok'); grantOk = null; grantFor = ch;
    if(!/^[A-Za-z0-9]+$/.test(tok)) return;
    Promise.all([
      fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + tok } }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; }),
      rpc('twitch_app', {}).then(function(c){ return typeof c === 'string' && /^[a-z0-9]{20,40}$/.test(c) ? c : BOT_APP; })
    ]).then(function(a){
      var j = a[0], app = a[1]; if(grantFor !== ch || !j) return;
      if(String(j.login || '').toLowerCase() !== ch) return;   /* (not the streamer's own sign-in: nothing to say) */
      try{ localStorage.setItem('cdStreamer', '1'); }catch(e){}   /* (404.html/topbar.js twScopes: this browser streams, so later sign-ins keep channel:bot) */
      grantOk = String(j.client_id || '') === app && (j.scopes || []).indexOf('channel:bot') >= 0;
      if(!grantOk) botTell('grant');   /* (2026-12-18: sign-ins no longer ask for channel:bot, so a streamer is offered "Allow the bot" at once; a bot that is a mod there posts anyway and 'ok' takes the note away) */
      log(grantOk ? 'this sign-in lets the bot post in #' + ch : 'this sign-in does not let the bot post in #' + ch +
          ' (made for app ' + j.client_id + ', scopes ' + (j.scopes || []).join(' ') + '): it can still post if it is a mod there');
    });
  }
  var BOT_LATEST = 10;   /* (a GO that would say under this many seconds is let go: too late to be any use) */
  function botRefused(r){ return r && (r.error === 'not allowed' || r.error === 'refused' || /channel:bot|authorized the app/i.test(String(r.reason || ''))); }
  function bot(line, seconds, until){
    /* the Chat Dungeon bot's fixed line in this channel; waits its turn on the shared budget while until() holds.
       Never while the channel is not live (Mott 2026-12-15: "the chatbot doesnt work unless live"). */
    if(!liveOk()) return Promise.resolve(false);
    var secs = typeof seconds === 'function' ? seconds() : seconds;   /* (a function: the seconds left when it goes) */
    return keyed('twitch-bot', { line: line, seconds: secs }, 10000).then(function(r){
      if(r.ok){ log('bot posted "' + line + '" in #' + channel); botTell('ok'); return true; }
      if(botRefused(r)) botTell(codeLink(channel) ? 'vip' : grantOk === false ? 'grant' : 'refused');   /* (a code link: only VIP gets the bot past chat modes) */
      if(r.wait > 0 && until()) return sleep(Math.min(10, r.wait) * 1000).then(function(){ return bot(line, seconds, until); });
      report(botRefused(r) ? 'bot_refused' : 'bot_failed', 'bot line "' + line + '": ' + (r.error || (r.wait > 0 ? 'no free slot (Twitch\'s shared limit)' : 'status ' + r.status)) +
             (r.reason ? ' (' + r.reason + ')' : '') + (botRefused(r) ? (grantOk === false ? '; this sign-in lacks channel:bot, sign in again' : '; not allowed in this channel') : ''));
      log('bot could not post "' + line + '" in #' + channel + ': ' + (r.error || (r.wait > 0 ? 'no free slot (Twitch\'s shared limit)' : 'status ' + r.status)) +
          (r.reason ? ' (' + r.reason + ')' : '') + (r.error === 'not allowed' ? ': sign in with Twitch again and allow the bot' : ''));
      return false;
    });
  }
  function banner(kind, seconds, gun, noChat, round){ var m = { type: 'pool_window', kind: kind, nextSpawn: seconds || 0 }; if(noChat) m.noChat = noChat; if(round && round !== 'chat') m.round = round; if(gun) m.gun = true; else phase(kind, seconds, round || 'chat'); return ask(m); }
  /* the enemy roulette's phase in the streamer's website room (creations.sql roulette_window): the Prompts tab says
     "Roulette is open. Tap one to enter." and counts down */
  /* round: a special round's type (the website's "Type your enemy" box shows in a web round). A database from before
     the roulette types has no q_round: then it's told the phase alone. */
  var phaseRound = 'chat';
  function phase(kind, seconds, round){ var k = keyNow(); if(!k || !room) return; if(round) phaseRound = round;
    var a = { stream_key: k, q_phase: kind === 'warn' || kind === 'open' ? kind : 'closed', q_seconds: kind === 'warn' || kind === 'open' ? (seconds | 0) : 0 };
    if(phaseRound === 'chat' || a.q_phase === 'closed'){ rpc('roulette_window', a).catch(function(){}); return; }
    rpc('roulette_window', Object.assign({ q_round: phaseRound }, a)).then(function(r){ if(r === null) return rpc('roulette_window', a); }).catch(function(){}); }

  /* ---- the timer roulette (chat.py timer_ticker + pool_window, keep in step) ----
     TIMER s of calm (no chat enemy being built, no locked fight: the game's "building"), then the bot's heads-up and the
     game's herald (pool_window warn, 15 s), GO and the box (open, 15 s), closed (the box spins). The window's lines are
     read ONCE; one idea per chatter, new ones before repeats before this channel's recent winners, one picked at random (last winners' odds cut: winStreak): begin_build lands the box on it, the
     cloud designer makes it and a "spawn" grant brings it in. No idea: pool_draw [] burns the box, next window in 45 s. */
  /* waits ms of game time: the clock holds while the pause menu is open (the game's own banner holds too) */
  function rest(ms, run, stop){ var end = Date.now() + ms, last = Date.now();
    return (function wait(){ if(gs.run !== run || !(on || ghost) || (stop && stop())) return Promise.resolve(false); var now = Date.now(); if(paused()) end += now - last; last = now;
      if(now >= end) return Promise.resolve(true);
      return sleep(250).then(wait); })(); }
  function never(){ return false; }   /* (chat.py's bot never waits its turn in timer mode: pool_can_call needs room fights) */
  /* heads-up, then GO; the window opens when the bot's GO shows up in this chat (chat.py: right after the post lands),
     not on a timer of our own. GO waits its turn on the shared bot budget (Twitch: 20 lines / 30 s for ALL channels,
     public.bot_slot keeps it) for up to OPEN_WAIT s; the heads-up never waits. */
  var lastGo = '';
  /* The ENEMY roulette runs on the game's own clock. There is no heads-up: the window is open for ENEMY_LISTEN s
     (pool_window open) from the moment the game's call shows, the call's big words being the first seconds of the
     window itself, then closed. Nothing waits for the bot: channels in followers-only or phone-verified mode drop its
     lines, and the game's screen is the cue. The bot's GO is still posted where it can be, once, as an extra (never
     retried: a late "30 seconds!" would be wrong). */
  /* noChat: nobody's chat is read in this window, and the game's box says why instead of showing chats ('unlinked':
     no Twitch chat linked, "No chat linked"; 'offline': linked but not live, "Must be live to read chat"). The call
     and the countdown run all the same (Mott 2026-12-15); the bot stays quiet and the draw is empty. */
  async function enemyWindow(run, noChat, type){
    type = type || 'chat';
    var d = downs, died = function(){ return downs !== d; }, stop = function(){ return gunWanted() || died(); }, up = function(){ return on || ghost; };
    while(up() && gs.run === run && paused()) await sleep(250);   /* (no window into a paused game) */
    if(!up() || gs.run !== run || gs.ended || stop()) return null;
    var called = Date.now(), listen = listenFor(type);
    if(noChat) lastGo = 'nobody\'s chat was read (' + noChat + ')';
    else if(type !== 'chat') lastGo = 'a ' + type + ' round, on the game\'s clock (no bot line yet)';   /* (the bot's fixed lines say "send in chat": wrong for these) */
    else {
      /* (the bot's one line a roulette WAITS ITS TURN on the shared budget while there is still time to send in, saying the
         seconds that are left: before, a busy minute dropped it; Twitch allows the bot 20 lines / 30 s across every
         channel, 1 a second per channel: dev.twitch.tv/docs/chat/#rate-limits, 2026-12-17) */
      var goEnd = Date.now() + ENEMY_LISTEN * 1000;
      bot('open', function(){ return Math.round((goEnd - Date.now()) / 1000); }, function(){ return gs.run === run && goEnd - Date.now() > BOT_LATEST * 1000; }).then(function(ok){ lastGo = ok ? 'the bot\'s GO was posted too' : 'the bot\'s GO was not posted (the game\'s screen is the cue)'; });
      lastGo = 'opened on the game\'s clock';
    }
    if(type === 'bits' && !noChat) return auctionWindow(run, called);
    var spamEnd = called + listen * 1000;
    if(type === 'spam' && !noChat){ spam = { opened: called, ideas: {}, dirty: false, closed: false }; spamBoard(function(){ return spamEnd; }); }
    banner('open', listen, false, noChat, type);
    if(!noChat && type !== 'spam'){ earlyWeb(called); earlyRead(called, type, run); }   /* (the read starts while chat types: see earlyRead) */
    var ran = await rest(listen * 1000, run, stop);
    if(early && early.opened === called) early.closed = true;
    if(!ran){ if(type === 'spam') spam = null; if(died()) diedIn(noChat, type); return null; }
    if(spam) spam.closed = true;   /* (counted to the close: nothing after it) */
    banner('closed', 0, false, noChat, type);
    return called;
  }
  /* a bit auction's window, new or coming back: 'paused' / 'cancelled' (null to the loop) or when it opened (it closed) */
  async function auctionWindow(run, called){
    var back = !!auc;
    if(!back){ cheers = []; auc = { n: rounds, opened: called, left: BITS_LISTEN * 1000, run: run, state: 'running' }; }
    else {
      var queued = aucCheers().filter(function(c){ return c.at >= (auc.pausedAt || 0); }).length;
      roundSet({ resumed: auc.why || 'paused', left: Math.round(auc.left / 1000) });
      log('auction comes back (' + (auc.why || 'paused') + '): ' + topBids(aucCheers().filter(isBid)).length + ' bids, ' + queued + ' cheer(s) sent while it was gone');
      auc.state = 'running'; auc.run = run; auc.left = Math.max(auc.left, BITS_BUMP * 1000);
      for(var i = 0, all = aucCheers(); i < all.length; i++) if(!await freshLine(all[i])) all[i].id = 0;
    }
    aucSave();
    banner('open', Math.ceil(auc.left / 1000), false, '', 'bits');
    var r = await auctionClock(run, auc.opened, Date.now() + auc.left, back);
    if(r === 'over'){ aucCancel('the run is over'); return null; }
    if(r){ auc.state = 'paused'; auc.why = r; auc.pausedAt = Date.now(); aucSave();
      ask({ type: 'pool_window', kind: 'pause', nextSpawn: 0, round: 'bits' }); phase('closed', 0);
      log('auction paused (' + r + ') with ' + Math.ceil(auc.left / 1000) + ' s left: every cheer still counts');
      roundSet({ left: Math.ceil(auc.left / 1000) }); return null; }
    banner('closed', 0, false, '', 'bits');
    return auc.opened;
  }
  /* the bit auction's clock: BITS_LISTEN s, and each cheer that takes the lead (more bits than the top bid) puts it back
     to BITS_BUMP s if less is left; a smaller cheer still enters but leaves the clock alone (Mott 2026-12-23). The game is told
     the top three bids and the seconds left each time a cheer comes ("auction"). Holds while the game is paused. */
  function topBids(list, n){
    var best = {}, out = [];
    list.forEach(function(c){ var u = String(c.login || c.user).toLowerCase(), b = best[u]; if(!b || c.bits > b.bits) best[u] = c; });   /* (one bid each: their biggest single cheer) */
    Object.keys(best).forEach(function(u){ out.push(best[u]); });
    out.sort(function(a, b){ return b.bits - a.bits || a.at - b.at; });   /* (a tie: the one who cheered it first) */
    return n ? out.slice(0, n) : out;
  }
  /* '' when it ran out, else why it stopped ('over': the run is over for good). auc.left keeps what is left */
  async function auctionClock(run, opened, end, back){
    var last = Date.now(), seen = 0, lead = 0;
    while(true){
      var now = Date.now(), hold = aucHold(run);
      if(hold){ auc.left = Math.max(0, end - now); return hold; }
      if(paused()) end += now - last; last = now; auc.left = Math.max(0, end - now);
      var mine = cheers.filter(function(c){ return c.at >= opened && c.id > 0; });   /* (a blank cheer is a bid too: it shows and puts the clock back) */
      if(mine.length > seen){ var first = !seen, top = topBids(mine, 3), was = lead; seen = mine.length; lead = top.length ? top[0].bits : 0;
        if(lead > was && !(back && first)) end = Math.max(end, now + BITS_BUMP * 1000);   /* (only a new top bid puts the clock back: Mott 2026-12-23) */
        var left = Math.ceil((end - now) / 1000);
        log('auction: ' + mine.length + ' cheers, top ' + top.map(function(c){ return c.user + ' ' + c.bits; }).join(', ') + '; ' + left + ' s left');
        ask({ type: 'auction', left: left, rows: top.map(function(c){ return { id: c.id, user: c.user, bits: c.bits, text: c.shown }; }) });
        phase('open', left); }
      if(now >= end){ auc.left = 0; return ''; }
      await sleep(250);
    }
  }
  /* the streamer died while the window was up: it's dropped, its lines never read (the next window is a fresh one) */
  function diedIn(noChat, type){ log('window dropped: the streamer died during it'); banner('closed', 0, false, noChat, type); }
  async function windowOpen(run, gun, noChat, type){
    if(!gun) return enemyWindow(run, noChat, type);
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
    lastGo = posted ? (botSeenAt >= asked ? 'the bot\'s GO was seen in chat' : 'the bot\'s GO was posted but never seen in this chat') : 'the bot\'s GO was NOT posted (chat got no cue)';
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
    return readLock().tab === TAB && leaseHeld();
  }
  function letGo(){ if(channel && readLock().tab === TAB) store(lockName(), ''); leaseGo(); }
  /* ...and one per STREAM across browsers (tools/roulette_lease.sql, 2026-12-23: ultradan_ had the game page open in two
     browsers, both ran roulettes and split the website's sends, so website entries landed in the page whose round
     never had them). The page asks for the lease every LEASE_EVERY ms while it would lead; another page's lease holds
     it off until that one stops renewing it (20 s). No key yet, or a database without the lease: this browser's lock
     alone, as before. */
  var LEASE_EVERY = 5000, lease = { ok: true, at: 0, asking: false, ch: '' };
  function leaseHeld(){
    var k = keyNow(), now = Date.now();
    if(!k || !channel) return true;
    if(lease.ch !== channel){ lease = { ok: true, at: 0, asking: false, ch: channel }; }
    if(!lease.asking && now - lease.at > LEASE_EVERY){ lease.asking = true; var me = lease;
      rpc('roulette_lease', { stream_key: k, q_channel: channel, q_tab: TAB }).then(function(r){
        me.asking = false; me.at = Date.now() + (r === null ? 55000 : 0);   /* (no answer, or no lease in this database: ask again in a minute) */
        if(r === false){ if(me.ok) log('another copy of the game page runs the roulette for #' + channel + ': this one waits'); me.ok = false; }
        else { if(!me.ok && r === true) log('this page runs the roulette for #' + channel + ' again'); me.ok = true; }   /* (null: no lease in the database) */
      }); }
    return lease.ok;
  }
  function leaseGo(){ var k = keyNow(); if(k && channel && lease.ch === channel && lease.ok && lease.at) rpc('roulette_lease', { stream_key: k, q_channel: channel, q_tab: TAB, q_release: true }, true); }
  /* Resting prompts (Mott 2026-12-13, Prompts and Originals; creations.sql "Prompts and Originals"): a prompt rests 20
     minutes for everyone in this stream once it WINS here, and only then (Mott 2026-12-19, "Rest only after a win": it
     used to rest 20 minutes for the person who SENT it too, so a prompt that lost a draw was locked out for its sender).
     A resting entry is never drawn. The stream's rest is kept here too (localStorage per channel, so it outlives deaths,
     new runs and reloads, and holds with no database); the database's prompt_entries says the same from the database. "The same prompt" is creations.sql prompt_key: case, spaces and punctuation ignored. Plain text matching,
     nothing reads chat for it. */
  var RECENT_WIN_MS = 20 * 60 * 1000;
  function winKey(t){ return String(t || '').toLowerCase().replace(/['\u2019`]/g, '').replace(/[!-\/:-@\[-`{-~]|\p{P}/gu, ' ').split(/\s+/).filter(Boolean).join(' '); }
  function recentWins(now){
    now = now || Date.now(); var all = {}, out = {};
    try{ all = JSON.parse(load('cdRecentWins:' + channel.toLowerCase()) || '{}') || {}; }catch(e){}
    Object.keys(all).forEach(function(k){ var t = +all[k]; if(isFinite(t) && now - t < RECENT_WIN_MS) out[k] = t; });
    return out;
  }
  function noteWin(words, now){
    var k = winKey(words); if(!k) return;
    now = now || Date.now(); var wins = recentWins(now); wins[k] = now;
    store('cdRecentWins:' + channel.toLowerCase(), JSON.stringify(wins));
  }
  /* a pick dropped by a death never spawned: its words don't rest, chat can send them again in the next window */
  function forgetWin(words){
    var k = winKey(words); if(!k) return;
    var wins = recentWins(); delete wins[k];
    store('cdRecentWins:' + channel.toLowerCase(), JSON.stringify(wins));
  }
  /* Repeat winners (Mott 2026-12-11): the chatter who won the last roulette has half the odds of any other entry
     to win the next one, a second straight win halves it again (1, 0.5, 0.25, 0.125 ...). The first roulette with a
     winner that isn't them (entered or not) puts them back to normal. A roulette with no winner changes nothing. Kept in
     localStorage per channel ({user, wins}), so it outlives deaths, new runs and reloads (on the PC: storage.json). */
  function streakName(){ return 'cdWinStreak:' + channel.toLowerCase(); }
  function winStreak(){ try{ var v = JSON.parse(load(streakName()) || '{}') || {}; return { user: String(v.user || ''), wins: Math.max(0, v.wins | 0) }; }catch(e){ return { user: '', wins: 0 }; } }
  function noteWinner(user){
    var u = String(user || '').toLowerCase(); if(!u) return;
    var s = winStreak(); store(streakName(), JSON.stringify({ user: u, wins: s.user === u ? s.wins + 1 : 1 }));
  }
  function oddsOf(user, s){ s = s || winStreak(); var u = String(user || '').toLowerCase(); return s.user && s.user === u ? Math.pow(0.5, s.wins) : 1; }
  /* Friendly winners (Mott 2026-12-14): a friendly idea that wins the roulette comes out as a FRIEND, fighting for the
     streamer. While he already has a friend, every friendly idea in the draw has 25% lower odds (x0.75), however many
     friends he has: it never drops further. friendlyOf(x): is x a friendly idea (the roulette's one read says so). */
  var FRIEND_ODDS = 0.75;
  /* one of list, each weighted by its chatter's odds (all 1 = a plain random pick) */
  function weightedPick(list, userOf, friendlyOf){
    if(!list.length) return null;
    var s = winStreak(), cut = gs.friends > 0 && friendlyOf ? FRIEND_ODDS : 1;
    var w = list.map(function(x){ return oddsOf(userOf(x), s) * (cut < 1 && friendlyOf(x) ? cut : 1); }), sum = w.reduce(function(a, b){ return a + b; }, 0), r = Math.random() * sum;
    for(var i = 0; i < list.length; i++){ r -= w[i]; if(r < 0) return list[i]; }
    return list[list.length - 1];
  }
  CD._recent = { winKey: winKey, recentWins: recentWins, noteWin: noteWin, winStreak: winStreak, noteWinner: noteWinner, oddsOf: oddsOf, weightedPick: weightedPick };   /* (for the page's own checks) */
  /* chat.py grant's reasons for a read idea the roulette never takes (the normal roulette is ENEMIES ONLY, Mott 2026-12-08) */
  var LET_GO = { weapon: "the roulette only picks enemies: guns come from the clown's gun roulette",
                 armor: "chat doesn't make weapons, armor or trinkets right now (CHAT_MAKES_GEAR)",
                 gear: "chat doesn't make weapons, armor or trinkets right now (CHAT_MAKES_GEAR)",
                 wish: 'the timer only picks enemy ideas: wishes come from genies and Wish Stars' };
  /* what chat's picks turned into this run, newest last (chat.py recent_made): the reader is told, so laughing about one
     isn't a request and asking for one again as it is is a repeat (drawn after anything new) */
  var made = [], MADE_MAX = 15;
  function noteMade(name){ name = String(name || '').trim(); if(!name) return; var i = made.indexOf(name); if(i >= 0) made.splice(i, 1); made.push(name); if(made.length > MADE_MAX) made.splice(0, made.length - MADE_MAX); }
  /* chat.py real_name: a famous character the designer renamed into a knock-off gets the character's own name back */
  var NAME_FILLER = { the: 1, a: 1, an: 1, of: 1, from: 1, and: 1, 'in': 1, mr: 1, mrs: 1, ms: 1, dr: 1, sir: 1, lord: 1, king: 1, queen: 1, man: 1 };
  function realName(character, design){
    if(!character || !design || typeof design.name !== 'string') return;
    var words = function(t){ return String(t).toLowerCase().match(/[a-z0-9']+/g) || []; };
    var own = words(character).filter(function(w){ return !NAME_FILLER[w]; }); if(!own.length) own = words(character);
    var have = words(design.name); if(own.some(function(w){ return have.indexOf(w) >= 0; })) return;
    var named = character.replace(/[^A-Za-z0-9 '\-]/g, '').split(/\s+/).filter(Boolean).map(function(w){ return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
    if(named) design.name = named.slice(0, 48);
  }
  /* (Mott 2026-12-17, a busy stream: the box spun "sooo long" because every line of the window, up to 60, went to the one
     reader call and its answer grows with each line. The read takes at most READ_MAX lines, fairly: every chatter's first
     line before anyone's second, chatters in a random order, then back in the order they were said, so "a chatter's first
     idea counts" still holds. Lines left out simply aren't in this draw, as lines past WINDOW_MAX never were.) */
  var READ_MAX = 25, READ_PER_CHATTER = 3, RUNNERS = 4;
  function fairFew(lines){
    if(lines.length <= READ_MAX) return lines;
    var by = {}, order = [];
    lines.forEach(function(x){ var u = String(x.user || '').toLowerCase(); if(!by[u]){ by[u] = []; order.push(u); } by[u].push(x); });
    for(var i = order.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    var keep = [];
    for(var r = 0; r < READ_PER_CHATTER && keep.length < READ_MAX; r++)
      order.forEach(function(u){ if(keep.length < READ_MAX && by[u][r]) keep.push(by[u][r]); });
    log('window: ' + lines.length + ' lines from ' + order.length + ' chatters, reading ' + keep.length);
    return lines.filter(function(x){ return keep.indexOf(x) >= 0; });
  }
  /* READ WHILE THE WINDOW IS OPEN (Mott 2026-12-21, his pick "Read chat during the window": the box spun dark for ~11 s
     after the window shut while the one read of 25 lines was written). The same lines, the same caps, the same draw: while
     chat types, every READ_EVERY ms the lines that could enter this window's read (each chatter's first READ_PER_CHATTER,
     at most READ_MAX in all) are read READ_BATCH at a time and their answers kept by line; when it shuts, readWindow picks
     its fair few exactly as before and reads only what is left, in READ_BATCH pieces at once. In a quiet window that is
     every line it would have read anyway; in a flood the fair pick may take lines read early that it then leaves out (at
     most READ_MAX more lines read). Still only the roulette's own window: nothing else reads chat. */
  var READ_BATCH = 8, READ_EVERY = 5000, early = null;
  function earlyRead(opened, type, run){
    var me = early = { opened: opened, type: type, run: run, got: {}, asked: {}, users: {}, count: 0, flights: [], closed: false, calls: 0, lines: 0 };
    var last = 0;
    (async function(){
      while(on && early === me && !me.closed && gs.run === run){
        await sleep(500);
        if(me.closed || early !== me) break;
        var want = pool.filter(function(x){ return inWin(x, opened) && !stale(x.id) && entersType(x, type) && !me.asked[x.id]; })
          .sort(function(a, b){ return a.at - b.at; }).filter(function(x){
            var u = String(x.user || '').toLowerCase(); if((me.users[u] | 0) >= READ_PER_CHATTER || me.count >= READ_MAX) return false;
            me.users[u] = (me.users[u] | 0) + 1; me.count++; me.asked[x.id] = 1; return true; });
        if(!want.length) continue;
        /* (a few at once, unless enough have waited: fewer, bigger reads) */
        for(var i = 0; i < want.length; i += READ_BATCH) me.flights.push(readSome(want.slice(i, i + READ_BATCH), me));
        last = Date.now();
        await sleep(Math.max(0, READ_EVERY - 500));
      }
    })();
  }
  /* reads `lines`, keeping each line's answer in into.got by its id (false: the read failed) */
  function readSome(lines, into){
    into.calls++; into.lines += lines.length;
    return keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }), made: made.slice(-MADE_MAX) }, 45000).then(function(r){
      var by = {};
      (r && r.ok && r.results || []).forEach(function(x){ var l = lines[(x.n | 0) - 1]; if(l && !by[l.id]) by[l.id] = x; });
      /* (an answer only for the ideas: a line it says nothing of is no idea) */
      lines.forEach(function(l){ into.got[l.id] = r && r.ok ? (by[l.id] || { kind: 'none', reason: 'not an enemy idea' }) : false; });
      if(!(r && r.ok)) into.error = String(r && (r.error || 'status ' + r.status) || 'no answer');
    });
  }
  /* the window's lines, read (most of them while it was open: earlyRead) -> {pick, others} (pick null: no idea) */
  async function readWindow(opened, run, type){
    type = type || 'chat';
    if(type === 'bits') return readAuction(opened, run);
    if(type === 'spam') return readSpam(opened, run);
    var heardIn = windowSample(opened), lines = fairFew(heardIn.filter(function(l){ return entersType(l, type); }));
    roundSet({ heard: heardIn.length });   /* (the window's sampled lines; the entries are those that enter this round and were read) */
    lines.forEach(function(l){ roundEntry(l); });
    if(!lines.length){ log('window: nobody sent a line' + (type !== 'chat' ? ' that enters a ' + type + ' round (' + heardIn.length + ' other lines)' : ''));
      if(type === 'chat') report('no_lines', 'nobody sent a line in the window; ' + lastGo); return { pick: null, others: [], empty: true }; }
    var into = early && early.opened === opened && early.type === type ? early : { got: {}, flights: [], calls: 0, lines: 0 };
    early = null;
    var before = into.calls, readEarly = lines.filter(function(l){ return l.id in into.got || into.asked && into.asked[l.id]; }).length;
    await Promise.all(into.flights);
    var rest = lines.filter(function(l){ return !(l.id in into.got); }), shut = [];
    for(var c = 0; c < rest.length; c += READ_BATCH) shut.push(readSome(rest.slice(c, c + READ_BATCH), into));
    await Promise.all(shut);
    var failed = lines.filter(function(l){ return into.got[l.id] === false; });
    var r = { ok: failed.length < lines.length, error: into.error, results: lines.map(function(l, i){ var x = into.got[l.id]; return x ? Object.assign({}, x, { n: i + 1 }) : null; }).filter(Boolean) };
    log('window: ' + lines.length + ' lines read in ' + into.calls + ' calls (' + into.lines + ' lines sent, ' + readEarly + ' read while it was open, ' + rest.length + ' after it shut in ' + (into.calls - before) + ')');
    roundSet({ read: r.ok ? (failed.length ? 'partly' : 'ok') : 'failed', readError: failed.length ? String(into.error || '').slice(0, 160) : undefined, readCalls: into.calls, readLines: into.lines });
    if(gs.run !== run) return { pick: null, others: [] };
    var ideas = [], seen = {}, whys = [], drop = function(l, why){ roundEntry(l, { lost: why }); ask({ type: 'grant', id: l.id, kind: 'none', reason: why }); };
    (r.results || []).forEach(function(x){
      var l = lines[(x.n | 0) - 1]; if(!l || seen[l.id]) return; seen[l.id] = 1;
      roundEntry(l, { kind: String(x.kind || ''), reason: x.reason ? String(x.reason) : undefined, repeat: x.repeat ? 1 : undefined, character: x.character ? String(x.character) : undefined });
      if(x.kind !== 'none'){ l.hl = Array.isArray(x.highlight) ? x.highlight : []; highlight(l); }   /* (chat.py grant: every read idea) */
      l.character = String(x.character || '');
      /* (a friendly thing, or an "ally" (one that fights for him), is a friendly idea: it spawns as a friend) */
      if(x.kind === 'thing' || x.kind === 'ally') ideas.push({ line: l, repeat: !!x.repeat, friendly: x.kind === 'ally' || x.friendly === true });
      else if(x.kind === 'none'){ drop(l, x.reason || 'not a request'); if(whys.indexOf(x.reason || 'not a request') < 0) whys.push(String(x.reason || 'not a request').slice(0, 60)); }
      else drop(l, LET_GO[x.kind] || 'chat only makes enemies: items come from the website\'s Power buttons');
    });
    lines.forEach(function(l){ if(!seen[l.id]) drop(l, into.got[l.id] === false ? "Claude couldn't read it" : 'not an enemy idea'); });
    var first = {}, fresh = [];
    ideas.forEach(function(i){ var u = i.line.user.toLowerCase(); if(!first[u]){ first[u] = 1; fresh.push(i); }
      else drop(i.line, "this chatter's first enemy idea is already in the draw"); });
    /* resting prompts are out (won here in the last 20 minutes; a prompt that only lost a draw never rests).
       Test chat (F3, phone page) never rests and never starts a rest: its few fake viewers repeat a handful of prompts,
       so a rest would soon leave its draws empty. */
    var wins = recentWins();
    fresh = fresh.filter(function(i){ if(i.line.test || !wins[winKey(i.line.words)]) return true; drop(i.line, 'this prompt is resting: it won here in the last 20 minutes'); return false; });
    var live = fresh.filter(function(i){ return !i.line.test; });
    if(live.length){ var k = keyNow();
      var ent = k ? await Promise.race([rpc('prompt_entries', { stream_key: k, rows: live.map(function(i){ return { user: i.line.login || i.line.user, text: i.line.words }; }) }).catch(function(){ return null; }), sleep(5000).then(function(){ return null; })]) : null;
      if(gs.run !== run) return { pick: null, others: [] };
      if(Array.isArray(ent)){ var rest = {}; live.forEach(function(i, n){ var e = ent[n]; if(e && e.resting) rest[i.line.id] = Math.ceil((e.left | 0) / 60); });
        fresh = fresh.filter(function(i){ if(!rest[i.line.id]) return true; drop(i.line, 'this prompt is resting for ' + i.line.user + ' (' + rest[i.line.id] + ' min left)'); return false; }); }
      else log('window: the database did not say which entries rest (taken as none)'); }
    /* new first, then repeats of things in the game */
    var rank = function(i){ return i.repeat ? 1 : 0; };
    var best = fresh.reduce(function(m, i){ return Math.min(m, rank(i)); }, 9);
    var from = fresh.filter(function(i){ return rank(i) === best; });
    var won = weightedPick(from, function(i){ return i.line.user; }, function(i){ return i.friendly; }), pick = won ? won.line : null;
    if(pick){ var st = winStreak(), cutW = gs.friends > 0 ? FRIEND_ODDS : 1;   /* (the log: each idea's odds in the draw, before this win is noted) */
      roundSet({ winner: pick.id | 0, how: from.length > 1 ? 'random pick among ' + from.length + (best ? ' repeats' : ' new ideas') + ' by odds' : 'the only ' + (best ? 'repeat' : 'new idea'),
        odds: from.map(function(i){ return { id: i.line.id | 0, w: +(oddsOf(i.line.user, st) * (cutW < 1 && i.friendly ? cutW : 1)).toFixed(3) }; }) }); }
    if(pick) pick.friendly = !!won.friendly;
    if(pick){ if(!pick.test) noteWin(pick.words); noteWinner(pick.user); if(winStreak().wins > 1) log('window: ' + pick.user + ' won ' + winStreak().wins + ' in a row'); }
    /* RUNNER-UPS (Mott 2026-12-21: "select up to 5 enemies per roulette, but we dont build all. we just build the roulette
       winner. the rest of the enemies show up in markets around the dungeon, in chat form"): up to RUNNERS more draws from the
       same ideas by the same odds, one a chatter, never the winner's; nothing is designed for them. The game sells them as
       chats in its markets (World/RunnerUps.cs) and prints one as a friend (print entry friend: the read is skipped). */
    var runners = [];
    if(pick){ var taken = {}; taken[String(pick.user).toLowerCase()] = 1;
      for(var ru = 0; ru < RUNNERS; ru++){
        var left = fresh.filter(function(i){ return i.line !== pick && !taken[String(i.line.user).toLowerCase()]; });
        var got = weightedPick(left, function(i){ return i.line.user; }, null); if(!got) break;
        taken[String(got.line.user).toLowerCase()] = 1; runners.push(got.line); }
      pick.runners = runners.map(function(l){ return { id: l.id, user: l.user, text: l.shown }; });
      if(runners.length) roundSet({ runners: runners.map(function(l){ return l.id | 0; }) }); }
    fresh.forEach(function(i){ if(i.line !== pick) drop(i.line, runners.indexOf(i.line) >= 0 ? 'a runner-up: it is sold as a chat in the markets' : 'the roulette picked another idea'); });   /* (chat.py shelve_idea) */
    var shown = fresh.slice(-BOX_SHOWN).map(function(i){ return i.line; });
    if(pick && shown.indexOf(pick) < 0) shown = shown.slice(1).concat([pick]);
    if(!r.ok) report('read_failed', 'reading ' + lines.length + ' lines failed: ' + (r.error || 'status ' + r.status));
    else if(!pick) report('no_ideas', lines.length + ' lines read, no idea in them' + (whys.length ? ' (' + whys.slice(0, 4).join('; ') + ')' : ''));
    var friendly = fresh.filter(function(i){ return i.friendly; }).length;
    log('window: ' + lines.length + ' lines read, ' + fresh.length + ' ideas' + (friendly ? ' (' + friendly + ' friendly' + (gs.friends > 0 ? ', odds x' + FRIEND_ODDS : '') + ')' : '') +
      (pick ? ', picked "' + pick.words + '"' + (pick.friendly ? ' (a friend)' : '') : '') + (r.ok ? '' : ' (read failed: ' + (r.error || r.status) + ')'));
    return { pick: pick, others: shown.filter(function(l){ return l !== pick; }).map(function(l){ return { id: l.id, user: l.user, text: l.shown }; }) };
  }
  /* the bit auction's draw: its cheers, one bid per chatter (their biggest single cheer), biggest first. THE TOP BID ALWAYS
     WINS (Mott 2026-12-19, after ultradan_'s stream, where the reader called the top cheer "not an enemy idea" and the second
     bid won: "if you have the top cheer, you deserve your thing made no matter what. it can figure something out"): no
     reader veto, no random pick, no resting prompts and no repeat-winner odds (they paid for it). The one read is of the
     winning cheer only, for who it names, the orange key words and whether it asks for a friend (a cheer asking for one
     to fight FOR the streamer comes out a friend, as in any roulette); whatever it says, the cheer is made. The designer's
     own content rules still apply. A BLANK cheer (only cheermotes: "Cheer500") is a bid like any other, and if it is the
     top one it wins with ITS CHATTER'S NAME as the prompt (Mott, 2026-12-19, replacing the same morning's "skip it": "if
     you do put nothing, and are the top bidder, you can still win. maybe it can just use their name as the prompt"):
     their Twitch display name, else their login, designed the usual way; logged "blank cheer -> name as prompt". */
  function nameAsPrompt(c){ var n = String(c.user || c.login || '').trim(); c.words = n || 'a mystery chatter'; c.named = true; }
  function isBid(c){ return true; }   /* (every cheer bids, a blank one too) */
  function cheerIn(c){
    c.page = TAB; cheers.push(c);
    if(cheers.length > CHEERS_MAX) cheers.splice(0, cheers.length - CHEERS_MAX);
    if(auc && c.at >= auc.opened){ aucSave(); if(auc.state !== 'running') log('auction paused: ' + c.user + '\'s ' + c.bits + ' bits are queued for when it comes back'); }
  }
  async function readAuction(opened, run){
    windowSample(opened);   /* (the window's other lines don't enter: they're let go as lines past WINDOW_MAX are) */
    var mine = cheers.filter(function(c){ return c.at >= opened; }), none = { pick: null, others: [] };
    var all = topBids(mine);
    cheers = [];
    var held = auc; auc = null; aucSave();
    roundSet({ heard: mine.length });
    all.forEach(function(c, i){ roundEntry(c, { bid: i + 1 }); });
    if(!all.length){ log('auction: nobody cheered'); return { pick: null, others: [], empty: true }; }
    var pick = all[0], rest = all.slice(1);
    if(pick.blank){ nameAsPrompt(pick); roundEntry(pick, { words: pick.words, why: 'blank cheer -> name as prompt' }); log('auction: the top bid is a blank cheer: its prompt is ' + pick.user + "'s name"); }
    if(!await freshLine(pick)){ auc = held; auc.state = 'paused'; auc.why = 'the game did not take the winning line'; cheers = mine; aucSave(); return none; }
    rest.forEach(function(l){ roundEntry(l, { lost: 'a bigger cheer won the auction' }); ask({ type: 'grant', id: l.id, kind: 'none', reason: 'a bigger cheer won the auction' }); });
    {
      var r = await keyed('design-enemy', { action: 'read', lines: [pick.words.slice(0, 500)], made: made.slice(-MADE_MAX) }, 45000);
      if(gs.run !== run) return none;
      var x = (r.results || []).filter(function(y){ return (y.n | 0) === 1; })[0];
      roundSet({ read: r.ok ? 'ok' : 'failed', readError: r.ok ? undefined : String(r.error || 'status ' + r.status).slice(0, 160) });
      if(x) roundEntry(pick, { kind: String(x.kind || ''), reason: x.reason ? String(x.reason) : undefined, character: x.character ? String(x.character) : undefined });
      pick.character = String((x && x.character) || '');
      pick.friendly = !!x && (x.kind === 'ally' || ((x.kind === 'thing') && x.friendly === true));
      pick.hl = x && Array.isArray(x.highlight) ? x.highlight : []; highlight(pick);
      if(!r.ok) report('read_failed', 'auction: reading the top bid failed (' + (r.error || 'status ' + r.status) + '): it wins as it is');
      if(x && x.kind !== 'thing' && x.kind !== 'ally') log('auction: the reader called the top bid ' + x.kind + (x.reason ? ' (' + x.reason + ')' : '') + ': it wins all the same');
    }
    roundSet({ winner: pick.id | 0, how: 'the top bid (' + (pick.bits | 0) + ' bits' + ')' + (pick.named ? ', blank cheer -> name as prompt' : '') });
    if(!pick.test) noteWin(pick.words); noteWinner(pick.user);
    log('auction: ' + all.length + ' bids, ' + pick.user + ' wins with ' + pick.bits + ' bits: "' + pick.words + '"');
    return { pick: pick, others: rest.slice(0, BOX_SHOWN - 1).map(function(l){ return { id: l.id, user: l.user, text: l.shown, bits: l.bits }; }) };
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
  /* an auction's winner that never spawned waits for the next chance (never twice for a game that keeps refusing it) */
  function aucKeepWinner(pick, why){
    if((pick.tries | 0) >= 3){ log('auction: ' + pick.user + '\'s winning bid was refused three times: given up'); return; }
    var w = { id: pick.id | 0, page: pick.page || TAB, user: pick.user, login: pick.login, color: pick.color || '', bits: pick.bits | 0, words: pick.words, shown: pick.shown,
      test: !!pick.test, friendly: !!pick.friendly, character: pick.character || '', tries: (pick.tries | 0) + 1, at: pick.at };
    auc = { n: rounds, opened: Date.now(), left: 0, run: gs.run, state: 'won', why: why, winner: w }; aucSave();
    log('auction: ' + pick.user + '\'s winning ' + w.bits + ' bits wait (' + why + '): "' + pick.words + '" spawns at the next chance');
  }
  /* the kept winner spawns now, in place of a window: it lands in a fresh auction box (SOLD) like any winner */
  async function aucPayWinner(run){
    var w = auc.winner, why = auc.why;
    roundBegin('bits', auc.n); roundSet({ resumed: why });
    if(!await freshLine(w)){ roundEnd('owed_not_taken'); log('auction: the kept winner could not be sent to the game: tries again'); await sleep(5000); return; }
    auc = null; aucSave();
    roundEntry(w, { bid: 1 });
    roundSet({ winner: w.id | 0, how: 'the top bid (' + (w.bits | 0) + ' bits), kept after: ' + why });
    if(!w.test) noteWin(w.words); noteWinner(w.user);
    log('auction: ' + w.user + '\'s kept winning bid spawns now: "' + w.words + '"');
    next = -2;
    await spawn(w, [], run, downs, 'bits');
    roundEnd('spawned');
    await sleep(2000);
    var giveUp = Date.now() + BUILD_WAIT * 1000;
    while(on && gs.building && Date.now() < giveUp && !gunWanted()) await sleep(500);
  }
  /* d: downs when the pick's window opened. A death since then drops the pick: before the game took it, it is never
     designed; once it is being designed, the design still finishes and is saved (the same words reuse it), but it
     never spawns, not even after the respawn */
  async function spawn(pick, others, run, d, type){
    var began = false, giveUp = Date.now() + 60000, died = function(){ return downs !== d; };
    while(on && Date.now() < giveUp && !stale(pick.id) && gs.run === run && !died()){
      var bb = { type: 'begin_build', id: pick.id, user: pick.user, text: pick.shown, tier: 'common', options: others, friend: !!pick.friendly };
      if(pick.runners && pick.runners.length) bb.runners = pick.runners;   /* (sold as chats in the game's markets) */
      if(type && type !== 'chat'){ bb.round = type; if(type === 'bits') bb.bits = pick.bits | 0; if(type === 'spam'){ bb.spam = pick.spam | 0; bb.plus = pick.plus | 0; } }
      var b = await ask(bb);
      if(b && b.ok){ began = true; break; }
      if(b && b.stale) break;
      await sleep(2000);
    }
    var keep = function(why){ if(type === 'bits') aucKeepWinner(pick, why); };
    if(!began && died()){ forgetWin(pick.words); log('pick dropped: the streamer died before "' + pick.words + '" could spawn'); roundSet({ outcome: 'died_before_spawn' }); keep('the streamer died before it could spawn');
      if(!stale(pick.id)) ask({ type: 'grant', id: pick.id, kind: 'none', reason: 'the streamer died before it could spawn' }); return; }
    if(!began){ roundSet({ outcome: stale(pick.id) ? 'new_run' : 'game_refused' }); keep(stale(pick.id) ? 'a new run started before it could spawn' : 'the game would not take it'); report('spawn_refused', stale(pick.id) ? 'a new run started before the pick could be built' : 'the game would not start building the pick for 60 s'); if(!stale(pick.id)) ask({ type: 'grant', id: pick.id, kind: 'none', reason: "the game couldn't spawn it right now" }); return; }
    /* (reuse: the same words saved before are that design again, as chat.py's run_design looks them up first; a friend
       is designed as a printer's friend is: the saved creature again, which the game makes a friend, or a new design with
       the friend note, never saved) */
    /* (the body as the designer gets it, emote names out: prompt_won is told those same words, below) */
    var body = designBody({ action: 'design', text: pick.words, chatter: pick.user, source: 'roulette', reuse: true, save: !pick.test, friend: !!pick.friendly });
    var r = await keyed('design-enemy', body, 150000);
    if(stale(pick.id) || gs.run !== run){ roundSet({ outcome: 'new_run', design: r.ok && r.design ? String(r.design.name || '').slice(0, 60) : undefined }); keep('a new run started while it was designed'); return; }
    var g = { type: 'grant', id: pick.id, kind: 'spawn', immediate: true, text: pick.words, friend: !!pick.friendly };
    roundSet({ design: r.ok && r.design ? String(r.design.name || '').slice(0, 60) : undefined, creation: +r.creation_id > 0 ? +r.creation_id : undefined, reused: +r.reused > 0 ? +r.reused : undefined });
    if(died()){ g.kind = 'none'; forgetWin(pick.words); g.reason = 'the streamer died before it could spawn'; roundSet({ outcome: 'died_while_designed' }); keep('the streamer died while it was designed');
      log('pick dropped: the streamer died while "' + pick.words + '" was designed' + (r.ok && r.design ? ' (the design is saved for next time)' : '')); }
    else if(r.ok && r.design){ realName(pick.character, r.design); g.model = r.design; g.madeBy = r.design.madeBy || ''; noteMade(r.design.name); noteSpawn(r.design.name, pick.user);
      var won = pick.test ? null : await promptWon(pick, r.creation_id, body.text);
      if(stale(pick.id) || gs.run !== run){ roundSet({ outcome: 'new_run' }); return; }
      if(won && won.owner) roundSet({ owner: String(won.owner).slice(0, 25) });
      /* (own: the winner owns it. The game knows display names only, so it's told here, and a winner's own card never
         says "made by" themselves) */
      if(won && won.owner) g.prompt = { owner: won.owner, uses: won.uses | 0, look: won.look || null, first: !!won['new'],
        own: String(won.owner).toLowerCase() === String(pick.login || pick.user || '').toLowerCase() };
      log((r.reused ? 'reused #' + r.reused + ' for "' : 'designed "') + pick.words + '": ' + (r.design.name || '')); }
    else { g.kind = 'none'; g.reason = "Claude couldn't design it"; log('design failed for "' + pick.words + '": ' + (r.error || r.status));
      roundSet({ outcome: 'design_failed', error: String(r.error || 'status ' + r.status).slice(0, 160) });
      report('design_failed', 'the pick could not be designed: ' + (r.error || 'status ' + r.status) + (r.reason ? ' (' + String(r.reason).slice(0, 120) + ')' : '')); }
    var a = await ask(g, 10000);
    roundSet({ game: a ? (a.ok ? 'ok' : 'refused') + (a.message ? ': ' + String(a.message).slice(0, 140) : '') : 'no answer' });   /* (what the game said to the grant) */
  }
  /* a roulette winner spawned: one use of its prompt (creations.sql prompt_won; the first win of new words makes the
     winner its owner). -> {owner, uses, look, new} for the winner card, or null (no key, the database didn't answer).
     designed: the words as the designer was sent them (the server counts a win only against a design it answered,
     found by those words; the prompt itself stays under the words as typed) */
  function promptWon(pick, creation, designed){
    var k = keyNow(); if(!k) return Promise.resolve(null);
    var row = { user: pick.login || pick.user, text: pick.words }; if(+creation > 0) row.creation = +creation; if(designed && designed !== row.text) row.designed = String(designed).slice(0, 500);
    return Promise.race([rpc('prompt_won', { stream_key: k, rows: [row] }).then(function(a){ return Array.isArray(a) ? a[0] : null; }).catch(function(){ return null; }), sleep(5000).then(function(){ return null; })]);
  }
  /* a roulette enemy killed the streamer (the game's questEvents "kill_streamer" carries the grant's words when the
     prompt has an owner): one kill for its prompt (creations.sql prompt_kill: First Blood, Slayer) */
  /* (the game sends each event once, so a kill whose call fails is kept and tried again, at most every 30 s and 5 times) */
  var killsLeft = [], killAt = 0;
  function killNote(events){
    var k = keyNow(); if(!k) return;
    (events || []).forEach(function(e){
      if(e && e.what === 'kill_streamer' && String(e.text || '').trim()) killsLeft.push({ text: String(e.text).trim().slice(0, 500), tries: 0 }); });
    var fresh = !!(events && events.length);
    if(killsLeft.length && (fresh || Date.now() >= killAt)){
      var rows = killsLeft.splice(0, 50); killAt = Date.now() + 30000;
      rpc('prompt_kill', { stream_key: k, rows: rows.map(function(r){ return { text: r.text }; }) }).then(function(n){
        if(n == null) killsLeft = rows.filter(function(r){ return ++r.tries < 5; }).concat(killsLeft); }); }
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
  function callOff(){ log('window called off: the clown\'s gun roulette goes first'); phase('closed', 0); return ask({ type: 'pool_window', kind: 'cancel', nextSpawn: 0 }); }
  async function gunRoulette(run){
    var req = gs.gun; gunDone = req; next = -2;
    log('GUN ROULETTE: the clown sold spin ' + req);
    var none = function(){ return ask({ type: 'pool_draw', ids: [], gun: true }); };
    roundBegin('gun', req);
    var opened = await windowOpen(run, true);
    if(gs.run !== run){ roundEnd('new_run'); return; }
    if(opened === null){ roundEnd('called_off'); await none(); return; }
    roundSet({ closed: Date.now() });
    var lines = windowSample(opened);
    roundSet({ heard: lines.length }); lines.forEach(function(l){ roundEntry(l); });
    if(!lines.length){ roundEnd('no_entries'); log('GUN ROULETTE: nobody sent a line'); report('no_lines', 'gun roulette: nobody sent a line; ' + lastGo); await none(); return; }
    var r = await keyed('design-enemy', { action: 'read', lines: lines.map(function(x){ return x.words.slice(0, 500); }), gun: true }, 45000);
    roundSet({ read: r.ok ? 'ok' : 'failed', readError: r.ok ? undefined : String(r.error || 'status ' + r.status).slice(0, 160) });
    if(gs.run !== run){ roundEnd('new_run'); return; }
    var ideas = [], seen = {}, users = {};
    (r.results || []).forEach(function(x){
      var l = lines[(x.n | 0) - 1]; if(!l || seen[l.id]) return; seen[l.id] = 1;
      var u = l.user.toLowerCase();
      roundEntry(l, { kind: String(x.kind || ''), reason: x.reason ? String(x.reason) : undefined });
      if(x.kind === 'weapon' && !users[u]){ users[u] = 1; l.hl = Array.isArray(x.highlight) ? x.highlight : []; ideas.push(l); }
      else { var why = x.kind === 'weapon' ? 'another gun idea of theirs is in' : (x.reason || 'not a gun idea'); roundEntry(l, { lost: why }); ask({ type: 'grant', id: l.id, kind: 'none', reason: why }); }
    });
    /* (the reader writes only the lines that ask for something: one it leaves out is no idea) */
    if(r.ok) lines.forEach(function(l){ if(!seen[l.id]){ roundEntry(l, { kind: 'none', lost: 'not a gun idea' }); ask({ type: 'grant', id: l.id, kind: 'none', reason: 'not a gun idea' }); } });
    log('GUN ROULETTE: ' + lines.length + ' lines read, ' + ideas.length + ' gun ideas' + (r.ok ? '' : ' (read failed: ' + (r.error || r.status) + ')'));
    if(!r.ok) report('read_failed', 'gun roulette: reading ' + lines.length + ' lines failed: ' + (r.error || 'status ' + r.status));
    else if(!ideas.length) report('no_ideas', 'gun roulette: ' + lines.length + ' lines read, no gun idea');
    if(!ideas.length){ roundEnd('no_winner'); await none(); return; }
    var pick = ideas[Math.floor(Math.random() * ideas.length)];
    ideas.forEach(function(l){ if(l !== pick) roundEntry(l, { lost: 'the roulette picked another gun' }); });
    roundSet({ winner: pick.id | 0, how: ideas.length > 1 ? 'random pick among ' + ideas.length + ' gun ideas' : 'the only gun idea' });
    var others = ideas.filter(function(l){ return l !== pick; }).slice(-(BOX_SHOWN - 1)).map(function(l){ return { id: l.id, user: l.user, text: l.shown }; });
    highlight(pick);
    var b = await ask({ type: 'begin_loot', roulette: true, gun: true, id: pick.id, kind: 'weapon', user: pick.user, text: pick.shown, label: pick.words, options: others });
    if(!b || !b.ok){   /* (refused once is final: the game gives the lemons back) */
      roundEnd('game_refused'); report('spawn_refused', 'gun roulette: the game would not take the gun pick');
      ask({ type: 'grant', id: pick.id, kind: 'none', reason: "the game couldn't take a gun right now" }); return; }
    log('GUN ROULETTE: "' + pick.words + '" becomes the clown\'s gun');
    var gunRound = cur; cur = null;   /* (the gun is designed while the enemy roulette goes on: its row is finished when the design lands) */
    /* designed while the enemy roulette goes on (Mott, 2026-12-08): nothing here waits for it */
    keyed('design-enemy', { action: 'design', kind: 'weapon', clown: true, text: pick.words, chatter: pick.user, source: 'roulette' }, 150000).then(function(d){
      var mine = cur; cur = gunRound;
      if(stale(pick.id) || gs.run !== run){ roundEnd('new_run'); cur = mine; return; }
      roundSet({ design: d.ok && d.design ? String(d.design.name || '').slice(0, 60) : undefined, error: d.ok ? undefined : String(d.error || 'status ' + d.status).slice(0, 160) });
      roundEnd(d.ok && d.design ? 'spawned' : 'design_failed'); cur = mine;
      var g = { type: 'grant', id: pick.id, kind: 'weapon', immediate: true, text: pick.words };
      if(d.ok && d.design){ g.weapon = d.design; g.madeBy = d.design.madeBy || ''; if(d.clownLine) g.clownLine = String(d.clownLine).slice(0, 140);
        log('designed the clown\'s gun "' + pick.words + '": ' + (d.design.name || '')); }
      else { g.kind = 'none'; g.reason = "Claude couldn't design it"; log('gun design failed for "' + pick.words + '": ' + (d.error || d.status));
        report('design_failed', 'gun roulette: the gun could not be designed: ' + (d.error || 'status ' + d.status)); }
      ask(g, 10000);
    });
  }
  var STALL_MS = 5 * 60000;
  function holdReason(){
    if(readLock().tab !== TAB) return 'another tab of the game holds the roulette';
    if(gs.building) return 'the game says it is building (a chat enemy on its way, a locked room or the first door still shut)';
    if(gs.ended) return 'the run is over (death, game over or a win)';
    if(paused()) return 'the game is paused';
    if(gs.finale) return 'the finale (' + gs.finale + ') holds chat';
    if(gs.frozen) return 'time is stopped in the game';
    if(gs.chatOff) return 'the game turned chat off';
    if(gs.call !== 'normal') return 'the game is not asking for enemies (call "' + gs.call + '")';
    if(Date.now() < offUntil) return 'paused after the stream key was refused or missing';
    return 'unknown';
  }
  async function timerLoop(){
    while(on){
      if(!gs.open || gs.roomFights){ next = -1; await sleep(500); continue; }
      var run = gs.run, calm = 0, last = Date.now(), go = false, held = Date.now(), heldSaid = 0;
      while(on){
        var now = Date.now();
        /* no window for STALL_MS while the game is up: say what holds it (once, then every 10 min while it lasts) */
        if(!gs.open || gs.roomFights) held = now;
        else if(now - held > STALL_MS && now - heldSaid > 10 * 60000){ heldSaid = now;
          report('stalled', 'no roulette window for ' + Math.round((now - held) / 60000) + ' min: ' + holdReason()); }
        if(gs.frozen && calm) calm += now - last;   /* (time stopped in the game: the countdown holds) */
        last = now;
        if(gs.run !== run){ run = gs.run; calm = 0; }
        if(gunWanted() && !paused() && leader()){ go = true; break; }   /* (the clown's gun roulette goes before anything else) */
        aucLoad();
        if(auc && gs.ended && gs.over) aucCancel('the run is over');
        if(auc && auc.state !== 'running' && canCall() && !gs.building && leader() && liveOk()){ go = true; break; }   /* (a paused auction comes back at once) */
        if(gs.building || !canCall() || !leader()){ calm = 0; next = gs.building ? -2 : -1; }
        else { calm = calm || now; var left = Math.max(TIMER, gap) * 1000 - (now - calm); if(left <= 0){ go = true; break; } next = left / 1000; }
        await sleep(250);
      }
      if(!go) break;
      next = -1;
      /* linked but not live: the window runs with nobody read (no key asked, no bot line, an empty draw) */
      var dead = !gunWanted() && !liveOk() && !testChatting();   /* (the PC's test chat runs real windows off stream) */
      if(!dead && !await streamKey(false)){ offUntil = Date.now() + 60000; report('no_key', 'no stream key (the streamer\'s Twitch sign-in gave none): roulette waits'); log('no stream key yet (sign in with Twitch again): roulette waits a minute'); await sleep(1000); continue; }
      if(gunWanted()){ await gunRoulette(run); continue; }
      if(!dead && auc && auc.state === 'won'){ await aucPayWinner(run); continue; }
      var type = dead ? 'chat' : auc ? 'bits' : nextType();   /* (a paused auction is this turn: nothing goes before it) */
      if(type !== 'chat') log('roulette: a ' + type + ' round');
      if(dead) cur = null; else roundBegin(type, type === 'bits' && auc ? auc.n : rounds);   /* (a window nobody is read in, not live, is not logged) */
      var d = downs, opened = await windowOpen(run, false, dead ? 'offline' : '', type);
      if(opened === null && auc && auc.state === 'paused'){ var pb = topBids(aucCheers().filter(isBid)); pb.forEach(function(c, i){ roundEntry(c, { bid: i + 1 }); }); roundEnd('paused', { owed: auc.why }); continue; }
      if(gs.run !== run){ roundEnd('new_run'); continue; }
      if(opened === null){ roundEnd(downs !== d ? 'died_in_window' : gunWanted() ? 'gun_roulette_first' : 'called_off'); if(gunWanted()) await callOff(); continue; }
      roundSet({ closed: Date.now() });
      while(on && gs.building && gs.run === run && !gunWanted()) await sleep(250);
      if(gunWanted()){ roundEnd('gun_roulette_first'); await callOff(); continue; }   /* (sold as this window closed: unread, it's called off too) */
      var w = dead ? { pick: null } : await readWindow(opened, run, type);
      if(gs.run !== run){ roundEnd('new_run'); continue; }
      if(w.pick && downs !== d){ forgetWin(w.pick.words); log('pick dropped: the streamer died while the window was read'); if(type === 'bits') aucKeepWinner(w.pick, 'the streamer died while the auction was read');
        roundEnd('died_before_spawn');
        ask({ type: 'grant', id: w.pick.id, kind: 'none', reason: 'the streamer died before it could spawn' }); await ask({ type: 'pool_draw', ids: [] }); continue; }
      if(!w.pick){ roundEnd(w.empty ? 'no_entries' : 'no_winner'); var nd = { type: 'pool_draw', ids: [] }; if(type !== 'chat') nd.round = type; await ask(nd);
        if(type === 'chat') await rest(QUIET * 1000, run); continue; }   /* (a special round nobody entered: the next comes sooner) */
      next = -2;
      await spawn(w.pick, w.others, run, d, type);
      roundEnd('spawned');
      await sleep(2000);
      var giveUp = Date.now() + BUILD_WAIT * 1000;
      while(on && gs.building && Date.now() < giveUp && !gunWanted()) await sleep(500);   /* (the clown's spin doesn't wait for the spawn) */
    }
    looping = false;
  }
  function pollLoop(){
    if(!on) return;
    ask({ type: 'poll', nextSpawn: next, twitch: 1, live: liveOk() ? 1 : -1, label: channel }, 3000).then(function(r){
      misses = r ? 0 : misses + 1;
      if(r) gs.open = true; else if(misses >= 4){ if(gs.open && readLock().tab === TAB) report('game_quiet', 'the game stopped answering the page (frozen, crashed, reloading or a tab in the background)'); gs.open = false; }
      if(readLock().tab === TAB) reportFlush();
      logFlush();   /* (every tab sends its own rows: printers run in every tab) */
      if(readLock().tab === TAB) store(lockName(), JSON.stringify({ tab: TAB, at: Date.now() }));   /* (keeps the lock while busy) */
      setTimeout(pollLoop, 1000);
    });
  }

  /* ---- playing with no Twitch chat linked (Mott 2026-12-15: "letting the streamer play the game and open the door
     without twitch... if no chat is linked, it should say like 'No chat linked' and that's IT") ----
     The page turns this on while someone plays signed out (CD.ghost). The game still hears from the page every second
     (poll with twitch -1, live -1: no chat linked), and the roulette's call and countdown run on the same clock as a
     linked game's, but nothing is read, nothing is drawn and no bot posts: each window is an empty one whose box says
     "No chat linked". CD.start (a chat got linked) ends it. */
  var ghost = false, ghostSeq = 0, ghosting = false;
  function ghostPoll(mine){
    if(!ghost || mine !== ghostSeq) return;
    ask({ type: 'poll', nextSpawn: next, twitch: -1, live: -1, label: '' }, 3000).then(function(r){
      if(!ghost || mine !== ghostSeq) return;
      misses = r ? 0 : misses + 1;
      if(r) gs.open = true; else if(misses >= 4) gs.open = false;
      setTimeout(function(){ ghostPoll(mine); }, 1000);
    });
  }
  async function ghostLoop(){
    while(ghost){
      if(!gs.open || gs.roomFights){ next = -1; await sleep(500); continue; }
      var run = gs.run, calm = 0, last = Date.now(), go = false;
      while(ghost){
        var now = Date.now();
        if(gs.frozen && calm) calm += now - last;
        last = now;
        if(gs.run !== run){ run = gs.run; calm = 0; }
        if(gs.building || !clear()){ calm = 0; next = gs.building ? -2 : -1; }
        else { calm = calm || now; var left = Math.max(TIMER, gap) * 1000 - (now - calm); if(left <= 0){ go = true; break; } next = left / 1000; }
        await sleep(250);
      }
      if(!go) break;
      next = -1;
      var opened = await enemyWindow(run, 'unlinked');
      if(gs.run !== run || opened === null) continue;
      await ask({ type: 'pool_draw', ids: [] });   /* (also when a chat got linked mid-window: the box is never left open) */
      if(ghost) await rest(QUIET * 1000, run);
    }
    ghosting = false;
  }
  CD.ghost = function(yes){
    yes = !!yes && !on;
    if(yes === ghost) return;
    ghost = yes; ghostSeq++;
    if(!ghost){ if(!on) gs.open = false; return; }
    misses = 0; gs.open = false;
    log('no Twitch chat linked: the game plays on, the roulette reads nobody');
    ghostPoll(ghostSeq);
    if(!ghosting){ ghosting = true; ghostLoop(); }
  };

  /* ---- chat into the game in BATCHES (the 2026-12-17 flood test: one message a line, and a busy chat's lines queued up
     behind each other's replies; at 100 a second 40% never got in on the PC). A game that says it takes them (reply
     "batch") gets every line heard in the last BATCH_MS as one "chat_batch" message, one at a time, and answers each line
     in order as a "chat" reply would (its id, spoken, genie, starWish, clowned); the reply's own fields (ballot...) go
     with each. Until a game has said so, line by line as before. At most BATCH_MOST lines a message; past BATCH_QUEUE
     waiting (the game can't keep up at all) the oldest are let go unheard, so the page never fills its memory. ---- */
  var BATCH_MS = 100, BATCH_MOST = 400, BATCH_QUEUE = 4000, batchQ = [], batching = false, batchLost = 0;
  function chatIn(msg){
    if(!gs.batch) return ask(msg);
    return new Promise(function(res){
      batchQ.push({ msg: msg, res: res });
      while(batchQ.length > BATCH_QUEUE){ batchQ.shift().res(null); batchLost++; }
      if(!batching){ batching = true; setTimeout(batchSend, BATCH_MS); }
    });
  }
  function batchSend(){
    var take = batchQ.splice(0, BATCH_MOST);
    if(!take.length){ batching = false; return; }
    var lines = take.map(function(x){ var m = x.msg, l = { user: m.user, color: m.color, badges: m.badges, text: m.text }; if(m.emotes) l.emotes = m.emotes; if(m.sub) l.sub = true; if(m.bits) l.bits = m.bits; if(m.web) l.web = true; return l; });
    ask({ type: 'chat_batch', lines: lines }).then(function(r){
      var got = (r && r.ok && r.lines) || [];
      take.forEach(function(x, i){ var l = got[i];
        x.res(l ? { ok: !!l.ok, id: l.id | 0, spoken: !!l.spoken, genie: !!l.genie, starWish: !!l.starWish, clowned: !!l.clowned, ballot: !!(r && r.ballot) } : null); });
    }, function(){ take.forEach(function(x){ x.res(null); }); }).then(function(){
      if(batchQ.length) setTimeout(batchSend, BATCH_MS); else batching = false;
    });
  }
  CD.batchStats = function(){ return { queued: batchQ.length, lost: batchLost, on: !!gs.batch }; };   /* (the flood test) */

  /* one chat line (Twitch, or a website line in the streamer's room) into the game; ideas wait for the next window */
  /* A website entry is sent twice by the site (Mott 2026-12-18): as a website line (send_chat: what makes it count in a
     website round, as it can only come from someone signed in on chatdungeon.io) and as the viewer's own Twitch chat
     line (so chat sees it). The game gets it ONCE: whichever comes first goes in, the other only marks it. A Twitch line
     that came first is marked web when its website twin arrives ("web_mark"); a Twitch twin after the website line is
     dropped. Same sender, same words (winKey), within TWIN_MS. Nothing is read: plain text matching. */
  var TWIN_MS = 90000, twins = { tw: {}, web: {} };
  function twinKey(login, text){ return String(login || '').toLowerCase() + '|' + winKey(text); }
  function twinSeen(side, key){ var t = twins[side][key]; return t && Date.now() - t.at < TWIN_MS ? t : null; }
  function twinNote(side, key, v){ var m = twins[side], now = Date.now(); v.at = now; m[key] = v;
    var ks = Object.keys(m); if(ks.length > 300) ks.forEach(function(k){ if(now - m[k].at >= TWIN_MS) delete m[k]; }); }
  CD._twins = twins;
  /* meta: what kind of line it is for the roulette types, from Twitch's own tags or where it came from, never read:
     {sub: a subscriber, bits: bits cheered in this line, web: sent on chatdungeon.io}. The game gets them too (its box
     shows only the lines that enter the round, a sub star, the bits). */
  function heard(user, color, badges, text, emotes, replyTo, wish, test, login, meta){
    var call = gs.call, at = Date.now(); meta = meta || {};
    var msg = { type: 'chat', user: user, color: color, badges: badges || [], text: gameText(text) }, sp = emoteSpans(text, emotes);
    if(sp.length) msg.emotes = sp;
    if(meta.sub) msg.sub = true; if(meta.bits > 0) msg.bits = meta.bits | 0; if(meta.web) msg.web = true;
    return chatIn(msg).then(function(r){
      /* (a cheer the game didn't take, while an auction is on or paused, is still a bid: number 0, sent again on resume) */
      if((!r || !r.ok || !r.id) && meta.bits > 0 && auc){ var said0 = noCheermotes(text), w0 = noCheermotes(noEmotes(designWords(text, emotes)));
        var blank0 = !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(said0); if(!blank0 && !letters(w0)) w0 = said0.trim();
        cheerIn({ id: 0, user: user, login: String(login || user || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 25), color: color, bits: meta.bits | 0, words: w0, shown: text, at: at, test: !!test, blank: blank0 }); }
      if(!r || !r.ok || !r.id) return r;
      if(r.genie){   /* (a genie's line is read only when it IS a wish, typed on the website's wish box; a Wish Star's never) */
        if(r.starWish) return r;
        if(wish){ genieWish(r.id, user, text); return r; }
        /* anything else a genie (any friend standing for its chatter) says is plain chat: the dots go, and it can go into
           the roulette like anyone's line (Mott 2026-12-15: chatters with an avatar in the game still send ideas) */
        ask({ type: 'genie_talk', user: user, id: r.id });
      }
      if(r.clowned || r.spoken) return r;                                /* (chat.py's own features: not read here) */
      if(r.ballot && /^#?[123]$/.test(String(text).trim())) return r;
      var bits = meta.bits > 0 ? meta.bits | 0 : 0, who = String(login || user || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 25);
      var words = noEmotes(designWords(text, emotes));   /* (an emote-only line is too short: emote names out before counting) */
      if(bits){ words = noCheermotes(words);   /* (any cheer with words is a bid, whatever it says; a reply too) */
        /* A BLANK CHEER, nothing but cheermotes, spaces and punctuation, bids too and wins as its chatter's name
           (readAuction). Anything else bids as its words, an emote-only one as its emotes. */
        var said = noCheermotes(text), blank = !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(said);
        if(!blank && !letters(words)) words = said.trim();
        cheerIn({ id: r.id, user: user, login: who, color: color, bits: bits, words: words, shown: text, at: at, test: !!test, blank: blank }); }
      if(!call || chatterOnly(text, replyTo)) return r;                            /* nothing asked for, or plainly just chat */
      if(letters(words) < MIN_LETTERS){ if(!bits) ask({ type: 'grant', id: r.id, kind: 'none', reason: 'too short to be a request' }); return r; }
      var pl = { id: r.id, user: user, login: who, words: words, shown: text, at: at, test: !!test, sub: !!meta.sub, web: !!meta.web, bits: bits };
      poolAdd(pl); spamIn(pl, color);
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
  var room = '', roomAt = 0, liveAt = 0, live = false, liveNow = false, doorWas = false, looping2 = false, sawLiveAt = 0, peopleAt = 0;
  /* Chat is read only while the channel is LIVE on Twitch (Mott 2026-12-15: "just don't read their chat at all if not
     currently live. they can continue playing game tho"): chatLive is Twitch's OWN answer (or the owner's channel),
     never the room's grace, which only keeps the room listed. It turns on with one "live" answer and off only after
     two answers in a row that aren't "live" (Helix has called a live stream offline before, licky_t 2026-12-08: one
     bad answer mustn't kill a live roulette; while in doubt Twitch is asked again after 15 s). Not live: no line goes
     into the game, the bot posts nothing, and the roulette's windows run empty with "Must be live to read chat". */
  var chatLive = false, offRow = 0;
  function liveOk(){ return chatLive; }
  /* The PC's own test chat (F3, Play Test Chat.cmd: lines tagged cd-test, never from a browser) heard in the last 20 s: the
     roulette runs its windows as if live, so test chat fills them off stream (it used to say "Must be live" there). */
  var testChatAt = 0;
  function testChatting(){ return Date.now() - testChatAt < 20000; }
  var SITE_IDS = 1000000000;
  var SITE_ACTIONS = { random: 1, random_enemy: 1, drop_enemy: 1, genie: 1, drop_item: 1, drop_gun: 1, drop_event: 1 };
  function rpc(name, args, keep){
    return fetch(cfg.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: headers(), body: wire(args || {}), keepalive: !!keep })
      .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ if(!r.ok) log(name + ': ' + ((j && j.message) || r.status)); return r.ok ? j : null; }); },
            function(){ return null; });
  }
  /* Twitch's own answer: is this channel live? Helix wants the Client-Id the sign-in token was made for, so it comes
     from Twitch's token check (oauth2/validate), never a guess (the site's app id can change: twitch_app). */
  var tokCid = '', tokCidFor = '', tokLogin = '';
  function clientId(tok){
    if(tokCidFor === tok && tokCid) return Promise.resolve(tokCid);
    return fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + tok } })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(j){ if(j && j.client_id){ tokCid = String(j.client_id); tokCidFor = tok; tokLogin = String(j.login || '').toLowerCase(); store('cdTwCid', tokCid); return tokCid; }
        log('Twitch sign-in token was refused (sign in with Twitch again)'); return ''; }, function(){ return ''; });
  }
  function isLive(){
    if(codeLink(channel)) return keyed('twitch-bot', { action: 'live' }, 10000).then(function(r){   /* (no token: the app's own) */
      if(r && r.ok) return !!r.live; log('Twitch live check failed: ' + ((r && (r.error || r.status)) || 'no answer')); return null; });
    var tok = load('cdTwTok');
    if(!/^[A-Za-z0-9]+$/.test(tok)) return Promise.resolve(null);   /* (can't ask Twitch: null = unknown) */
    return clientId(tok).then(function(cid){
      if(!cid) return null;
      return fetch('https://api.twitch.tv/helix/streams?user_login=' + encodeURIComponent(channel), { headers: { Authorization: 'Bearer ' + tok, 'Client-Id': cid } })
        .then(function(r){ if(!r.ok){ log('Twitch live check failed: ' + r.status); if(r.status === 401) tokCidFor = ''; return null; } return r.json(); })
        .then(function(j){ return j ? !!(j.data && j.data.length) : null; }, function(e){ log('Twitch live check failed: ' + e); return null; });
    });
  }
  /* Mott's own stream is the one exception (Mott 2026-12-15: "so i can still !open my door without being live but no
     one else can"): his channel, read with a sign-in Twitch itself says is his (the site: signed in as mottafierr) or the
     ChatDungeonio bot's (his PC: Tools/chat_node/host.js asks with the bot's login). Only the door: his room still opens
     only while Twitch says live. */
  var OWNER = 'mottafierr', OWNER_BOT = 'chatdungeonio';
  /* (2026-12-16, Mott: "make it so my channel mottafierr can always bypass the having to be live thing". A chat linked by
     its name has no sign-in to check, so his channel linked that way counts as his too.) */
  function ownerDoor(){ return channel === OWNER && (tokLogin === OWNER || tokLogin === OWNER_BOT || !!codeLink(channel)); }
  function closeRoom(keep){ sawLiveAt = 0; live = false; var k = keyNow(); if(room && k && lease.ok) rpc('browser_room', { stream_key: k, q_open: false }, keep); if(room) log('room ' + room + ' closed'); room = ''; roomAt = 0; }
  function mark(k, id, status, kind, thing){ return rpc('browser_mark_requests', { stream_key: k, rows: [{ id: id, status: status, kind: kind || '', thing: thing || '' }] }); }
  async function roomLoop(){
    while(on){
      await sleep(2000);
      if(!on) break;
      var want = gs.open && !gs.chatOff && leader();
      /* The first door opens on chat's "!open" only while the channel is live (Mott 2026-12-15): liveNow is Twitch's
         LAST answer alone, true only on "live" (an error or "not live" is false; the room's grace below never counts).
         Every tab whose game has the door waiting asks, roulette lock or not, chat switched off or not, every 15 s so a
         stream that just went live isn't kept waiting. */
      var door = gs.open && gs.gate;
      if(door && !doorWas) liveAt = 0;   /* (a door that just locked, a new run's: asks at once, never on an old answer) */
      doorWas = door;
      if(gs.open && Date.now() - liveAt > (!chatLive || offRow ? 15000 : 60000)){ liveAt = Date.now(); var was = live, wasNow = liveNow, got = await isLive(), now = Date.now(), talking = now - peopleAt < 600000;
        liveNow = got === true || ownerDoor();
        if(liveNow){ offRow = 0; if(!chatLive) log('#' + channel + ' is live: chat is read'); chatLive = true; }
        else if(++offRow >= 2){ if(chatLive) log('#' + channel + ' is not live (two answers in a row): chat is not read'); chatLive = false; }
        if(!want){ if(liveNow !== wasNow) log(liveNow ? '#' + channel + (got === true ? ' is live on Twitch' : ' is the owner\'s') + ': the first door listens for !open' : 'Twitch says #' + channel + ' is not live (or could not be asked): the first door waits'); }
        else {
        /* A room OPENS only on Twitch's own "live" answer (Mott 2026-12-08: a friend who never went live was featured,
           because "can't ask Twitch" and the ChatDungeonio bot's own lines counted as live). Once open, one bad answer
           can't close it (2026-12-08 Helix said "not live" mid-stream for licky_t): it stays while Twitch said live in
           the last 10 min, or real people talked in the last 10 min, but never past 30 min without a "live" answer. */
        if(got === true) sawLiveAt = now;
        live = got === true || (!!room && now - sawLiveAt < 1800000 && (now - sawLiveAt < 600000 || talking));
        if(live !== was || got !== true) log(got === true ? '#' + channel + ' is live on Twitch'
          : (got === null ? 'could not ask Twitch if #' + channel + ' is live' : 'Twitch says #' + channel + ' is not live')
            + (live ? ': its open room stays open for now' : room ? ': room closes' : ': no room until Twitch says live')); } }
      if(room && (!want || !live)){ closeRoom(); continue; }
      if(!want || !live) continue;
      var k = await streamKey(false);
      if(!k) continue;
      noteFlush(k);
      boxTick(k);
      if(Date.now() - roomAt > 30000){
        var c = await rpc('browser_room', { stream_key: k, q_open: true });
        if(typeof c === 'string' && c){ if(room !== c) log('room ' + c + ' is open: #' + channel + ' shows in Fill the Dungeon and the website can send to this game'); room = c; roomAt = Date.now(); }
        else roomAt = Date.now() - 20000;   /* (again in 10 s) */
      }
      if(room){ await takeSends(k); }
    }
    closeRoom();
    liveNow = false; doorWas = false; chatLive = false; offRow = 0;
    looping2 = false;
  }
  /* ---- who chatted and what spawned, for the owner's dashboard (chat.py note_chatter / chatters_flush and feed_note /
     feed_flush, keep in step; 2026-12-08, Mott: a stream played in the browser never showed on its Audience page). Every
     real viewer's line (Twitch, and the website's chat lines) and every enemy chat's roulette or a website spawn brings in
     are noted, and sent every 10 s by the tab holding the roulette lock: note_chatters (who, where, how many lines) and
     browser_note_spawns (name, who asked). Only names and counts; nothing is read. */
  var chattersHeard = {}, spawnsMade = [], noteAt = 0;
  function noteChatter(login, source){
    var who = String(login || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 25), key = source + ' ' + who;
    if(!who) return;
    if(!(key in chattersHeard) && Object.keys(chattersHeard).length >= 500) return;
    chattersHeard[key] = (chattersHeard[key] || 0) + 1;
  }
  function noteSpawn(name, creator){
    name = String(name || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 80);
    if(!name) return;
    spawnsMade.push({ name: name, creator: String(creator || '').replace(/[^\w]/g, '').slice(0, 40) });
    if(spawnsMade.length > 20) spawnsMade.splice(0, spawnsMade.length - 20);
  }
  /* ---- item boxes (Mott 2026-12-14): while the stream is live, every few minutes ONE chatter who talked in the last
     ten minutes gets an item box, however many are watching. Only names are kept (who talked, when, their chat colour);
     nothing is read. The database keeps it to one box per stream every 100 s (box_drop) and holds the box under that
     Twitch name until they sign in on the site. The game is told so it can show "<name> just got x1 item box!". ---- */
  var boxHeard = {}, boxAt = 0, boxOff = 0;
  function boxNote(login, tags){
    if(tags && tags['cd-test'] === '1') return;   /* (test chat is made-up people: never a real box) */
    if(!/^[a-z0-9_]{3,25}$/.test(login) || login === channel) return;
    if(!(login in boxHeard) && Object.keys(boxHeard).length >= 2000) return;
    boxHeard[login] = { at: Date.now(), name: String((tags && tags['display-name']) || login).slice(0, 25), color: String((tags && tags.color) || '') };
  }
  function boxTick(k){
    var now = Date.now(), who = [], n;
    if(!boxAt){ boxAt = now + 180000 + Math.random() * 120000; return; }
    if(!k || now < boxAt || now < boxOff) return;
    boxAt = now + 180000 + Math.random() * 120000;   /* (the next one in 3 to 5 minutes) */
    for(n in boxHeard){ if(now - boxHeard[n].at > 600000) delete boxHeard[n]; else who.push(n); }
    if(!who.length) return;
    var pick = who[Math.floor(Math.random() * who.length)], h = boxHeard[pick];
    rpc('box_drop', { stream_key: k, q_who: pick }).then(function(ok){
      if(ok === null){ boxOff = Date.now() + 1800000; return; }   /* (a database without item boxes yet: ask again in half an hour) */
      if(ok !== true) return;
      log('item box: ' + h.name + ' got one');
      askOnce({ type: 'item_box', user: h.name, color: h.color, count: 1 }, 4000);
    });
  }
  function noteFlush(k){
    if(!k || Date.now() - noteAt < 10000) return;
    noteAt = Date.now();
    var rows = Object.keys(chattersHeard).slice(0, 100).map(function(key){ var i = key.indexOf(' '), n = chattersHeard[key]; delete chattersHeard[key];
      return { who: key.slice(i + 1), source: key.slice(0, i), n: n }; });
    if(rows.length) rpc('note_chatters', { stream_key: k, rows: rows });
    if(spawnsMade.length) rpc('browser_note_spawns', { stream_key: k, rows: spawnsMade.splice(0, 20) });
  }
  /* one plain website line into the game (a website entry): its Twitch twin may be in already (then it only marks it) */
  async function webLine(r, user, text){
    noteChatter(user, 'web');
    var tk = twinKey(user, text), tw = twinSeen('tw', tk);
    for(var tw8 = 0; tw && !tw.id && tw8 < 12; tw8++) await sleep(250);   /* (its Twitch twin is still on its way into the game) */
    if(tw && tw.id){ delete twins.tw[tk]; twinNote('web', tk, { id: tw.id });   /* (its Twitch twin is in already: that line is a website entry) */
      pool.forEach(function(x){ if(x.id === tw.id) x.web = true; });
      ask({ type: 'web_mark', id: tw.id });
      return { id: r.id, ok: true, message: 'sent' }; }
    var said = await heard(user, '', [], text, '', undefined, false, false, user, { web: true });
    if(said && said.ok) twinNote('web', tk, { id: said.id | 0 });
    return { id: r.id, ok: !!(said && said.ok), message: (said && said.ok) ? 'sent' : ((said && said.message) || 'the game is busy') };
  }
  async function takeSends(k){
    var rows = await rpc('browser_take_requests', { stream_key: k, k: 50 });   /* (the most one call takes: up to ~25 website lines a second, the room's 1,500 a minute) */
    if(!Array.isArray(rows) || !rows.length) return;
    var answers = [], plain = [];
    for(var i = 0; i < rows.length; i++){
      var r = rows[i] || {}, act = String(r.paid_action || '');
      var text = String(r.text || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 500);
      var user = String(r.chatter || '').replace(/[^\w]/g, '').slice(0, 25) || 'web_viewer';
      if(!r.id || (!text && act !== 'team')) continue;
      /* (pets are gone, 2026-12-13: a pet send still queued is refunded) */
      if(act === 'team'){ mark(k, r.id, 'failed', 'enemy', ''); answers.push({ id: r.id, ok: false, message: 'pets are gone' }); continue; }
      if(act === 'spawn' || act === 'boss'){ siteSpawn(k, r, user, text, act); answers.push({ id: r.id, ok: true, message: 'sent' }); continue; }
      if(SITE_ACTIONS[act]){ siteAction(k, r, user, act); answers.push({ id: r.id, ok: true, message: 'sent' }); continue; }
      if(act === 'genie_wish'){   /* (the website genie's wish box: its line, read as a wish) */
        var w = await heard(user, '', [], text, '', undefined, true);
        answers.push({ id: r.id, ok: !!(w && w.ok), message: (w && w.ok) ? 'sent' : ((w && w.message) || 'the game is busy') }); continue;
      }
      if(act){ answers.push({ id: r.id, ok: false, message: "the browser game can't take this yet (refunded)" }); log('website ' + act + ' from ' + user + ': not in the browser game yet (refunded)'); continue; }
      plain.push(webLine(r, user, text));   /* (plain lines all go in at once, in order: one at a time, a busy room's 50 took seconds) */
    }
    if(plain.length) answers = answers.concat(await Promise.all(plain));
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
    if(ok) noteSpawn(g.model.name, user);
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
        else if(act === 'drop_item' && pick.item_creation){
          /* a saved item chat made, from a printer (about 8% of Gift cards): THAT item in the present, as chat.py's db_item;
             gone from the database or harmful by now: refunded */
          var saved = await rpc('creation_by_id', { q_id: +pick.item_creation }), row = Array.isArray(saved) ? saved[0] : null;
          if(row && row.design && typeof row.design === 'object' && !row.design.harmful){
            var ig = itemGrant(row.design);
            g.kind = ig[0]; g[ig[1]] = ig[2]; g.site = 'random_item'; name = String(row.name || name || 'an item').slice(0, 60); g.text = name + ' from ' + user;
          } else log('website gift: saved item #' + pick.item_creation + ' is gone');
        }
        else if(act === 'drop_item' && pick.hazard_creation){
          /* a hazard card from the viewer's inventory (inv_send): a harmful item chat once printed, saved as a creation
             of type hazard. It goes off in the room at once, as it did when it was printed (itemGrant's curse). */
          var hz = await rpc('creation_by_id', { q_id: +pick.hazard_creation }), hrow = Array.isArray(hz) ? hz[0] : null;
          if(hrow && hrow.design && typeof hrow.design === 'object'){
            var hd = hrow.design; hd.harmful = true; if(!hd.name) hd.name = hrow.name || name; if(!hd.madeBy) hd.madeBy = hrow.creator || '';
            var hg = itemGrant(hd);
            g.kind = hg[0]; g[hg[1]] = hg[2]; g.site = 'random_event'; name = String(hrow.name || name || 'a hazard').slice(0, 60); g.text = name + ' from ' + user;
          } else log('website hazard: saved hazard #' + pick.hazard_creation + ' is gone');
        }
        else if(act === 'drop_gun' && cat === 'weapon' && preset){ g.kind = 'weapon'; g.weapon = { name: name, preset: preset, look: '' }; g.site = 'random_gun'; }
        else if(act === 'drop_event' && cat === 'curse' && preset){ g.kind = 'curse'; g.curse = { name: name, preset: preset }; g.site = 'random_event'; }
        if(!g.kind) log('website ' + act + ': nothing to send for a "' + cat + '" card');
        if(g.kind){ a = await ask(g, 10000); if(a && a.ok){ status = 'spawned'; thing = name; kind = (g.kind === 'weapon' || g.kind === 'curse') ? g.kind : ''; } }
      }
    }catch(e){ log('website ' + act + ' failed: ' + e); }
    log('website ' + act + ' from ' + user + ': ' + (status === 'spawned' ? (thing || 'in') : 'failed (refunded)'));
    mark(k, r.id, status, kind, thing);
  }


  /* ---- what the page calls ---- */
  CD.setup = function(url, key){ cfg.url = String(url || '').replace(/\/+$/, ''); cfg.key = String(key || ''); };
  /* the signed-in streamer's chat is open (their own channel) */
  CD.start = function(ch){
    ch = String(ch || '').toLowerCase();
    if(!/^[a-z0-9_]{3,25}$/.test(ch) || !cfg.url) return;
    if(on && channel === ch) return;
    ghost = false; ghostSeq++;
    if(channel !== ch){ chatLive = false; offRow = 0; liveAt = 0; paidChannel = null; subSeenAt = 0; rounds = -1; }
    channel = ch; on = true; misses = 0; gs.open = false;
    badgePrefetch(ch);
    grantCheck(ch);
    log('chat for #' + ch + ' goes into the game');
    pollLoop();
    if(!looping){ looping = true; timerLoop(); }
    if(!looping2){ looping2 = true; roomLoop(); }
  };
  CD.stop = function(){ letGo(); on = false; gs.open = false; for(var k in waits){ var w = waits[k]; delete waits[k]; w(null); } };
  /* one Twitch line from the bar's socket: tags (IRC tags), login, text */
  CD.line = function(tags, login, text){
    if(!on) return;
    /* "!chatdungeon off" from the channel's owner (user-id = room-id) or one of its mods, not a Shared Chat line from
       another room: a code link ends (the server drops its key; the bot says so). Exact text, never read otherwise. */
    if(tags && String(text || '').replace(/[\u{E0000}\u034F]/gu, '').trim().toLowerCase().replace(/\s+/g, ' ') === '!chatdungeon off' && codeLink(channel)){
      var room = tags['room-id'] || '', src = tags['source-room-id'] || '';
      if(/^\d+$/.test(room) && (!src || src === room) && (tags['user-id'] === room || /(^|,)(moderator|broadcaster)\//.test(tags.badges || ''))){
        log('!chatdungeon off from ' + login);
        keyed('twitch-bot', { action: 'unlink' }, 15000).then(function(r){ if(!r || !r.ok) log('unlink: ' + ((r && (r.error || r.status)) || 'no answer')); codeLinkEnd('off'); });
        return; } }
    if(!(game || window.unityInstance) || !bridgeUp) return;
    login = String(login || '').toLowerCase();
    if(login === 'chatdungeonio') botSeenAt = Date.now();   /* (the bot's GO landed: the window opens now) */
    if(tags && tags['cd-test'] === '1') testChatAt = Date.now();   /* (the PC's F3 / Play Test Chat: its roulettes run as if live) */
    if(!liveOk() && !(tags && tags['cd-test'] === '1')) return;   /* (not live: chat isn't read at all; the PC's own test chat still is) */
    if(isBot(login, tags)) return;
    peopleAt = Date.now();   /* (a real person talked: bots, our own ChatDungeonio included, never keep a room open) */
    noteChatter(login, 'twitch');
    tags = tags || {};
    boxNote(login, tags);
    var shared = tags['source-room-id'] && tags['source-room-id'] !== tags['room-id'];   /* (Shared Chat: the sender's own channel badges) */
    var who = tags['display-name'] || login, said = String(text || '').trim();
    emoteLearn(text, tags.emotes); if(/^\d+$/.test(tags['room-id'] || '')) emoteLoad(tags['room-id']);
    /* (chat.py snipe_command / clip_command, keep in step: the two exact commands, matched as plain text, never read) */
    if(said.toLowerCase().indexOf('!snipe') === 0) ask({ type: 'snipe', user: who, target: said.slice(6).trim().slice(0, 80), label: channel }, 4000);
    if(said.toLowerCase() === '!clip') ask({ type: 'clip', user: who }, 4000).then(function(r){ if(r && r.message === 'Rewound 30 seconds.') log('!clip by ' + who + ': rewound 30 s'); });
    /* (the roulette types: a sub in THIS channel (its badges, not the Shared Chat sender's own), bits cheered in THIS
       channel only; test chat can say it's from the website) */
    var sub = /(^|,)(subscriber|founder)\//.test(tags.badges || '') || (!shared && tags.subscriber === '1');
    if(sub) subSeenAt = Date.now();
    var meta = { sub: sub, bits: shared ? 0 : Math.max(0, parseInt(tags.bits, 10) || 0), web: tags['cd-test'] === '1' && tags['cd-web'] === '1' };
    var tk = shared ? '' : twinKey(login, said);
    if(tk && twinSeen('web', tk)){ delete twins.web[tk]; log('a website entry\'s Twitch twin from ' + who + ': already in'); return; }
    var twIn = tk ? { id: 0 } : null; if(twIn) twinNote('tw', tk, twIn);
    heard(tags['display-name'] || login, tags.color || '', badgeList(shared ? tags['source-badges'] : tags.badges, shared ? tags['source-room-id'] : tags['room-id']), text, tags.emotes, !!tags['reply-parent-msg-id'], false, tags['cd-test'] === '1', login, meta).then(function(r){ if(twIn && r && r.id) twIn.id = r.id | 0; });   /* (cd-test: the PC's F3 test chat and phone page, never saved online) */
  };
  /* Twitch's notices (chat.py twitch_chat, keep in step): a raid (USERNOTICE msg-id=raid) drops the raiding party in
     (World/RaidParty.cs); a viewer leaving (PART) is never picked by the portal. Tags are IRC-escaped. */
  function untag(v){ return String(v || '').replace(/\\(s|:|\\)/g, function(m, c){ return c === 's' ? ' ' : c === ':' ? ';' : '\\'; }); }
  CD.notice = function(tags){
    if(!on || !bridgeUp || !gs.open || !liveOk() || !tags || tags['msg-id'] !== 'raid') return;
    var user = untag(tags['msg-param-displayName'] || tags['display-name'] || tags['msg-param-login'] || tags.login || '');
    var viewers = parseInt(tags['msg-param-viewerCount'], 10) || 1;
    log('RAID: ' + user + ' with ' + viewers + ' viewer(s)');
    ask({ type: 'raid', user: user, color: tags.color || '#E8B04A', viewers: viewers }).then(function(r){ if(!r || !r.ok) log("raid: the game didn't take it (" + ((r && r.message) || 'no reply') + ')'); });
  };
  CD.part = function(login){ if(on && bridgeUp && gs.open && liveOk() && login) ask({ type: 'part', user: String(login).toLowerCase() }, 2000); };
  /* the signed-in streamer's stream key, for daily.js (the Daily Dungeon's lives): the same key and the same one-a-minute
     ask as the roulette's, so the two never take each other's key away. fresh: the old one was refused. */
  CD.streamKey = function(ch, fresh){ ch = String(ch || '').toLowerCase(); if(!/^[a-z0-9_]{3,25}$/.test(ch) || !cfg.url) return Promise.resolve(''); return streamKey(!!fresh, ch); };
  CD.state = function(){ return { on: on, ghost: ghost, live: liveOk(), channel: channel, game: gs, waiting: pool.length, next: next }; };
})();
