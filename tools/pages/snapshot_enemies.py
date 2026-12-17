"""Takes a snapshot of the hand-picked field guide enemies from the public creations table (2026-12-17, AdSense content).

The field guide pages are plain HTML, so search engines read them without running any script. Their data is this
snapshot, not a live query: run this again to refresh it, then run build.py.
Run:  python tools/pages/snapshot_enemies.py
Writes tools/pages/data/field_guide.json and img/enemies/<slug>.png (the enemy's 32 px sprite).
"""
import base64, json, pathlib, re, urllib.request

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DB = "https://qxjrcdkiygobzhjvopvl.supabase.co/rest/v1/"
KEY = ("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJp"
       "YXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA")
FIELDS = ("id,name,request,creator,streamer,danger,danger_reason,sprite,created_at,"
          "abilities:design->abilities,canon:design->>canon")


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "enemy"


def main():
    order = json.loads((HERE / "data" / "field_guide_tips.json").read_text(encoding="utf-8"))["order"]
    q = "creations?select=%s&type=eq.enemy&id=in.(%s)" % (FIELDS, ",".join(str(i) for i in order))
    req = urllib.request.Request(DB + q, headers={"apikey": KEY, "Authorization": "Bearer " + KEY})
    rows = {r["id"]: r for r in json.load(urllib.request.urlopen(req, timeout=30))}
    out, used = [], set()
    (ROOT / "img" / "enemies").mkdir(parents=True, exist_ok=True)
    for i in order:
        r = rows.get(i)
        if not r:
            print("missing (hidden or gone):", i)
            continue
        s = slug(r["name"])
        while s in used:
            s += "-%d" % i
        used.add(s)
        moves, seen = [], set()
        for a in r.get("abilities") or []:
            if isinstance(a, dict) and isinstance(a.get("name"), str) and (a.get("description") or "").strip():
                if a["name"].lower() not in seen:
                    seen.add(a["name"].lower())
                    moves.append({"name": a["name"], "description": a["description"].strip()})
        if r.get("sprite"):
            (ROOT / "img" / "enemies" / (s + ".png")).write_bytes(base64.b64decode(r["sprite"]))
        out.append({"id": i, "slug": s, "name": r["name"], "request": r["request"], "creator": r.get("creator") or "",
                    "streamer": r.get("streamer") or "", "danger": r.get("danger") or "", "why": r.get("danger_reason") or "",
                    "canon": r.get("canon") or "", "created": (r.get("created_at") or "")[:10], "moves": moves[:9],
                    "sprite": bool(r.get("sprite"))})
    (HERE / "data" / "field_guide.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    print("wrote", len(out), "enemies")


if __name__ == "__main__":
    main()
