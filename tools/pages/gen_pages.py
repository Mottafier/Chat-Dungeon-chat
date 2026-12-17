"""Writes the generated page fragments (2026-12-17, AdSense content): the item encyclopedia and the enemy field guide.

build.py runs this first, then builds every fragment, these included, into finished pages. Inputs:
  data/items.json             copy of the game's Assets/Resources/RunItemText.json (names, kinds, descriptions)
  data/item_tips.json         hand-written tips per item
  data/field_guide.json       snapshot of the picked enemies (snapshot_enemies.py)
  data/field_guide_tips.json  which enemies, in what order, and a hand-written "how to beat it" for each
Outputs go to tools/pages/gen/ (fragments) and are rebuilt each time, so never edit them by hand.
"""
import html, json, pathlib, shutil

HERE = pathlib.Path(__file__).resolve().parent
GEN = HERE / "gen"
E = html.escape
STARS = {"harmless": 0, "weak": 1, "minor": 1, "normal": 2, "tough": 3, "deadly": 4, "god": 5}
KIND = {"passive": ("Passive", "Works the moment you pick it up."),
        "holdable": ("Holdable", "Goes in your hotbar. Pick its slot and click to use it."),
        "active": ("Active", "Sits in the active slot. Press F to use it; it recharges by itself.")}


def load(name):
    return json.loads((HERE / "data" / name).read_text(encoding="utf-8"))


def frag(out, meta, body):
    meta = dict(meta, out=out)
    p = GEN / out
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text("<!--%s-->\n%s" % (json.dumps(meta, ensure_ascii=False), body), encoding="utf-8")


def stars(d):
    k = STARS.get(str(d).lower())
    if k is None:
        return ""
    return '<span class="stars" role="img" aria-label="%d of 5 stars">%s%s</span>' % (k, "★" * k, "<i>★</i>" * (5 - k))


def items():
    data, tips = load("items.json")["items"], load("item_tips.json")
    groups = {"passive": [], "holdable": [], "active": []}
    for it in data:
        groups.setdefault(it.get("type") or "passive", []).append(it)
    toc, body = [], []
    for kind in ("passive", "holdable", "active"):
        label, how = KIND[kind]
        lst = sorted(groups.get(kind, []), key=lambda i: i["name"].lower())
        if not lst:
            continue
        toc.append('<a href="#%s">%s items</a>' % (kind, label))
        body.append('<h2 id="%s">%s items</h2>\n<p class="dim">%s</p>\n<div class="items">' % (kind, label, how))
        for it in lst:
            desc = it["description"].replace("[sender]", "a viewer")
            rows = ['<p class="said">%s</p>' % E(desc)]
            if (it.get("stacking") or "").strip():
                rows.append('<p><b>More copies:</b> %s</p>' % E(it["stacking"].strip()))
            rc = it.get("recharge")
            if kind == "active" and isinstance(rc, (int, float)):
                rows.append('<p><b>Recharge:</b> %s</p>' % ("one use" if rc < 0 else "%g seconds" % rc))
            if tips.get(it["id"]):
                rows.append('<p><b>Tip:</b> %s</p>' % E(tips[it["id"]]))
            body.append('<div class="item"><img src="/img/items/%s.png" width="64" height="64" alt="%s, pixel art" loading="lazy">'
                        '<div><h3 id="%s">%s</h3><p class="kind">%s ITEM</p>%s</div></div>'
                        % (E(it["id"]), E(it["name"]), E(it["id"]), E(it["name"]), label.upper(), "".join(rows)))
        body.append("</div>")
    n = len(data)
    page = ('<div class="dw"><div class="cols"><article>\n<div class="crumb"><a href="/guides.html">Guides</a> &rsaquo; Items</div>\n'
            '<h1>Item encyclopedia</h1>\n<p class="byline">By Mottafier · Updated December 17, 2026</p>\n'
            '<p class="lede">Every one of the %d items you can find, buy or print in Chat Dungeon, what it does, what happens when '
            'you stack it and how to get the most out of it.</p>\n'
            '<p>Items come from chests, shops, corner markets and printers, and a few are sent in by viewers from the stream\'s page. '
            'They only last for the run you find them in. Most passive items stack, so a second copy makes the effect stronger. '
            'Weapons that chat makes are not listed here, because every one of them is different: see '
            '<a href="/guides/printers.html">item printers</a> and <a href="/guides/rooms.html#clown">the clown\'s booth</a>.</p>\n'
            '%s\n</article>\n<aside class="side"><nav class="toc" aria-label="On this page"><b>ON THIS PAGE</b>%s</nav></aside>\n</div></div>\n'
            % (n, "\n".join(body), "".join(toc)))
    frag("items.html", {"title": "Item encyclopedia: every item · Chat Dungeon",
                        "desc": "Every item in Chat Dungeon: passive, holdable and active items, what each one does, how they stack, and tips for using them.",
                        "nav": "guides"}, page)


def enemies():
    snap, tips = load("field_guide.json"), load("field_guide_tips.json")["tips"]
    cards = []
    for e in snap:
        tip = tips.get(str(e["id"]), "")
        made = 'in %s’s dungeon' % E(e["streamer"]) if e["streamer"] else "on stream"
        pic = '<img src="/img/enemies/%s.png" width="96" height="96" alt="" loading="lazy">' % e["slug"] if e["sprite"] else "<span></span>"
        cards.append('<a class="fge" href="/enemies/%s.html">%s<div><div class="nm"><span>%s</span>%s</div>'
                     '<div class="say"><b>%s:</b> %s</div><div class="why">%s</div></div></a>'
                     % (e["slug"], pic, E(e["name"]), stars(e["danger"]), E(e["creator"] or "chat"), E(e["request"]),
                        E(tip.split(". ")[0].rstrip(".") + ".") if tip else E(e["why"])))
        moves = "".join('<div class="step"><h3>%s</h3><p>%s</p></div>' % (E(m["name"]), E(m["description"])) for m in e["moves"])
        k = STARS.get(e["danger"].lower(), 2)
        body = ('<div class="dw">\n<div class="crumb"><a href="/enemies.html">Enemies</a> &rsaquo; <a href="/enemies/field-guide.html">Field guide</a> &rsaquo; %s</div>\n'
                '<div class="one"><div class="big">%s</div><div>\n<h1><span>%s</span>%s</h1>\n'
                '<div class="bubble"><b>%s:</b> %s</div>\n<p class="dim" style="font-size:14px">Typed %s%s</p>\n'
                % (E(e["name"]),
                   '<img src="/img/enemies/%s.png" width="256" height="256" alt="%s, as drawn in Chat Dungeon">' % (e["slug"], E(e["name"])) if e["sprite"] else "",
                   E(e["name"]), stars(e["danger"]), E(e["creator"] or "chat"), E(e["request"]), made,
                   " on " + e["created"] if e["created"] else ""))
        if e["canon"]:
            body += "<h2>What it is</h2>\n<p>%s</p>\n" % E(e["canon"])
        if e["why"]:
            body += "<h2>How dangerous it is</h2>\n<p>%s</p>\n" % E(e["why"])
        if moves:
            body += '<h2>Moves</h2>\n<div class="moves">%s</div>\n' % moves
        if tip:
            body += '<div class="beat"><p><b>HOW TO BEAT IT</b><br>%s</p></div>\n' % E(tip)
        body += ('<p class="dim" style="font-size:14px;margin-top:18px"><a href="/enemy.html?id=%d">See %s in 3D</a> · '
                 'Should this enemy not be here? <a href="mailto:mottafier@gmail.com?subject=Report%%20enemy%%20%d">Report it</a>.</p>\n'
                 '</div></div>\n</div>\n' % (e["id"], E(e["name"]), e["id"]))
        frag("enemies/%s.html" % e["slug"],
             {"title": "%s · Chat Dungeon enemy" % e["name"],
              "desc": ("%s typed “%s” in Chat Dungeon. This is the enemy it made: %d of 5 stars, its moves and how to beat it."
                       % (e["creator"] or "Chat", e["request"][:110].rstrip(), k)),
              "nav": "enemies"}, body)
    page = ('<div class="dw narrow">\n<div class="crumb"><a href="/enemies.html">Enemies</a> &rsaquo; Field guide</div>\n'
            '<h1>Enemy field guide</h1>\n<p class="byline">By Mottafier · Updated December 17, 2026</p>\n'
            '<p class="lede">Every enemy in Chat Dungeon started as one line in a Twitch chat. These are some of our favourites from real '
            'streams, with what chat typed, what the dungeon made of it and how to beat it.</p>\n'
            '<p>Stars show how dangerous an enemy is, from zero (harmless) to five (good luck). Enemies like these come back as guardians in '
            'fight rooms, so you might meet one in your own run. The full, always-growing list is on the <a href="/enemies.html">enemies page</a>, '
            'and <a href="/guides/how-enemies-are-made.html">how enemies are made</a> explains where they come from.</p>\n'
            '<div class="fg">%s</div>\n</div>\n' % "".join(cards))
    strip = "".join('<a href="/enemies/%s.html">%s</a>' % (e["slug"], E(e["name"])) for e in snap[:16])
    (GEN / "fieldguide_strip.inc").write_text(
        '<section class="fgs"><h2>Field guide</h2><p>Hand-picked enemies from real streams, with every move and how to beat each one: '
        '%s <a class="all" href="/enemies/field-guide.html">See all %d &rsaquo;</a></p></section>' % (strip, len(snap)), encoding="utf-8")
    frag("enemies/field-guide.html", {"title": "Enemy field guide · Chat Dungeon",
                                      "desc": "Hand-picked Chat Dungeon enemies from real Twitch streams: what chat typed, what the dungeon made of it, every move and how to beat each one.",
                                      "nav": "enemies"}, page)
    return snap


def run():
    if GEN.exists():
        shutil.rmtree(GEN)
    items()
    return enemies()


if __name__ == "__main__":
    run()
