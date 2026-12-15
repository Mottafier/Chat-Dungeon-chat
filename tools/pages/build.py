"""Builds chatdungeon.io's text pages from the fragments in this folder (2026-12-08, AdSense content pages).

Each fragment starts with one HTML comment holding JSON: {"out", "title", "desc", "nav", "script"}. The top bar, the
footer and the head are the same on every page and live here, so a link changes in one place.
Run:  python tools/pages/build.py   (from anywhere; it writes the pages into the site's root folder)
"""
import html, json, pathlib, re

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent

NAV = [("how", "/how-to-play.html", "How to play"), ("enemies", "/enemies.html", "Enemies"),
       ("streamers", "/streamers.html", "Streamers"), ("news", "/news.html", "News")]

HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
{canon}<meta property="og:type" content="website">
<meta property="og:site_name" content="Chat Dungeon">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="https://chatdungeon.io/preview.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="alternate icon" href="/favicon.ico">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jersey+15&family=Pixelify+Sans:wght@500;600;700&family=Inter:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/topbar.css?v=6">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3675714918619226" crossorigin="anonymous"></script>
</head>
<body>
<header class="tb">
  <a class="logo" href="/" aria-label="Chat Dungeon home"><img class="tb-ico" src="/favicon.svg" width="24" height="24" alt=""><span class="nm">Chat Dungeon</span></a>
  <nav class="gnav" aria-label="Guide">{nav}</nav>
  <span class="sp"></span>
  <span class="tbr" id="tbr"><a class="pill" href="/#shop">Shop</a></span>
</header>
<script src="/nav.js?v=1"></script>
<script src="/topbar.js?v=5"></script>
<main>
"""

FOOT = """</main>
<footer class="ft"><div class="in">
  <div><div class="lg"><img src="/favicon.svg" width="24" height="24" alt="" style="image-rendering:pixelated">Chat Dungeon</div><p>Chat types the enemies. You have to survive them.</p><p style="margin-top:10px">&copy; 2026 Mottafier</p></div>
  <div><b>THE GAME</b><a href="/">Play</a><a href="/how-to-play.html">How to play</a><a href="/enemies.html">Enemies</a></div>
  <div><b>STREAMERS</b><a href="/streamers.html">Streamer FAQ</a><a href="/news.html">Patch notes</a></div>
  <div><b>SITE</b><a href="/about.html">About</a><a href="/contact.html">Contact</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></div>
</div></footer>
{script}<script src="/track.js?v=1" defer></script>
<script>/* one count per page view for the site's own visitor numbers (creations.sql page_view: only counts are kept) */
(function(){{ try{{ var k='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA'; var h={{'Content-Type':'application/json','apikey':k}}; if(k.indexOf('eyJ')===0) h.Authorization='Bearer '+k;
  fetch('https://qxjrcdkiygobzhjvopvl.supabase.co/rest/v1/rpc/page_view',{{method:'POST',keepalive:true,headers:h,body:JSON.stringify({{q_path:location.pathname}})}}).catch(function(){{}}); }}catch(e){{}} }})();
</script>
</body>
</html>
"""

LEGAL = [("about", "/about.html", "About"), ("contact", "/contact.html", "Contact"),
         ("privacy", "/privacy.html", "Privacy"), ("terms", "/terms.html", "Terms")]


def build(src):
    text = src.read_text(encoding="utf-8")
    m = re.match(r"\s*<!--(.*?)-->\s*", text, re.S)
    meta = json.loads(m.group(1))
    body = text[m.end():]
    nav = "".join('<a href="%s"%s>%s</a>' % (h, ' class="on" aria-current="page"' if k == meta.get("nav") else "", t)
                  for k, h, t in NAV)
    if meta.get("legal"):   # the four site pages share a side list
        side = "".join('<a href="%s"%s>%s</a>' % (h, ' class="on" aria-current="page"' if k == meta["legal"] else "", t)
                       for k, h, t in LEGAL)
        body = ('<div class="dw"><div class="legal"><nav class="lnav" aria-label="Site pages">%s</nav><article>\n%s</article></div></div>\n'
                % (side, body))
    script = '<script src="/%s"></script>\n' % meta["script"] if meta.get("script") else ""
    page = HEAD.format(title=html.escape(meta["title"]), desc=html.escape(meta["desc"]), nav=nav,
                       canon="" if meta.get("nocanon") else '<link rel="canonical" href="https://chatdungeon.io/%s">\n' % meta["out"]) + body + FOOT.format(script=script)
    (ROOT / meta["out"]).write_text(page, encoding="utf-8", newline="\n")
    return meta["out"]


if __name__ == "__main__":
    for f in sorted(HERE.glob("*.html")):
        print("wrote", build(f))
