"""Builds chatdungeon.io's text pages from the fragments in this folder (2026-12-08, AdSense content pages).

Each fragment starts with one HTML comment holding JSON: {"out", "title", "desc", "nav", "script"}. The top bar, the
footer and the head are the same on every page and live here, so a link changes in one place.
Run:  python tools/pages/build.py   (from anywhere; it writes the pages into the site's root folder)
"""
import html, json, pathlib, re

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent

NAV = [("how", "/how-to-play.html", "How to play"), ("guides", "/guides.html", "Guides"), ("enemies", "/enemies.html", "Enemies"),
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
<link rel="stylesheet" href="/site.css?v=2">
<link rel="stylesheet" href="/topbar.css?v=8">
{css}<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3675714918619226" crossorigin="anonymous"></script>
</head>
<body>
<header class="tb">
  <a class="logo" href="/" aria-label="Chat Dungeon home"><img class="tb-ico" src="/favicon.svg" width="24" height="24" alt=""><span class="nm">Chat Dungeon</span></a>
  <nav class="gnav" aria-label="Guide">{nav}</nav>
  <span class="sp"></span>
  <span class="tbr" id="tbr"><a class="pill" href="/#shop">Shop</a></span>
</header>
<script src="/nav.js?v=2"></script>
<script src="/topbar.js?v=8"></script>
<main>
"""

FOOT = """</main>
<footer class="ft"><div class="in">
  <div><div class="lg"><img src="/favicon.svg" width="24" height="24" alt="" style="image-rendering:pixelated">Chat Dungeon</div><p>Chat types the enemies. You have to survive them.</p><p style="margin-top:10px">&copy; 2026 Mottafier</p></div>
  <div><b>THE GAME</b><a href="/">Play</a><a href="/how-to-play.html">How to play</a><a href="/guides/daily-dungeon.html">The Daily Dungeon</a><a href="/items.html">Items</a><a href="/enemies.html">Enemies</a><a href="/enemies/field-guide.html">Enemy field guide</a></div>
  <div><b>GUIDES</b><a href="/guides.html">All guides</a><a href="/guides/first-run.html">Your first run</a><a href="/guides/rooms.html">Rooms and events</a><a href="/guides/printers.html">Printers and chats</a><a href="/guides/winning-lines.html">Lines that win</a><a href="/guides/how-enemies-are-made.html">How enemies are made</a></div>
  <div><b>STREAMERS</b><a href="/streamers.html">Streamer FAQ</a><a href="/guides/stream-setup.html">Stream setup</a><a href="/news.html">Patch notes</a></div>
  <div><b>SITE</b><a href="/about.html">About</a><a href="/contact.html">Contact</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></div>
</div></footer>
{script}<script src="/track.js?v=4" defer></script>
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
    sc = meta.get("script") or []
    script = "".join('<script src="/%s"></script>\n' % x for x in ([sc] if isinstance(sc, str) else sc))
    if "<!--FIELDGUIDE-->" in body:   # the enemies page's short list of field guide enemies (gen_pages.py)
        body = body.replace("<!--FIELDGUIDE-->", (HERE / "gen" / "fieldguide_strip.inc").read_text(encoding="utf-8"))
    css = "".join('<link rel="stylesheet" href="/%s">\n' % x for x in meta.get("css", []))
    page = HEAD.format(title=html.escape(meta["title"]), desc=html.escape(meta["desc"]), nav=nav, css=css,
                       canon="" if meta.get("nocanon") else '<link rel="canonical" href="https://chatdungeon.io/%s">\n' % meta["out"]) + body + FOOT.format(script=script)
    out = ROOT / meta["out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8", newline="\n")
    return meta["out"]


SITEMAP_SKIP = {"enemy.html"}   # (one enemy by ?id=: its pages are found through the gallery, not listed)


def sitemap(outs):
    """sitemap.xml: the home page and every text page this script wrote (2026-12-17)."""
    urls = ["https://chatdungeon.io/"] + ["https://chatdungeon.io/" + o for o in sorted(outs) if o not in SITEMAP_SKIP]
    body = "".join("  <url><loc>%s</loc></url>\n" % u for u in urls)
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                                      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % body,
                                      encoding="utf-8", newline="\n")


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(HERE))
    import gen_pages
    gen_pages.run()   # the item encyclopedia and enemy field guide fragments, into gen/
    outs = []
    for f in sorted(HERE.glob("*.html")) + sorted(HERE.glob("guides/*.html")) + sorted(HERE.glob("gen/**/*.html")):
        outs.append(build(f))
        print("wrote", outs[-1])
    sitemap(outs)
    print("wrote sitemap.xml,", len(outs), "pages")
