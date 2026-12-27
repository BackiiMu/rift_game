# python3 -I tools/export_boss.py
# 보스 시안(Character_editor/game/boss_mock.html)이 굽는 그림을 그대로 assets/boss/에 뽑는다.
import base64, json, os, re, subprocess, tempfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = os.path.join(root, "..", "Character_editor", "game", "boss_mock.html")
s = open(mock, encoding="utf-8").read()

def sub(a, b):
    global s
    assert a in s, a
    s = s.replace(a, b, 1)

# 매 순간 그리는 겹(띠, 천, 손, 뿌리)은 함수 대신 값으로 남긴다.
start, end = s.index("  const sash = (a, b, cc, width, key)"), s.index("  poly([[-58, -205]")
s = s[:start] + '''  const sash = (a, b, c2, width, key) => { flush(); layers.push({ sash: [a, b, c2, width, key] }); };
  const tatter = (pts, lengths, ramp, key, sway, mark) => { flush(); layers.push({ tatter: [pts, lengths, ramp === WINE ? "wine" : "bone", key, sway, mark || null] }); };
''' + s[end:]
start, end = s.index("  const lay = (s, x, y, flip, a, key)"), s.index("  lay(ART.floorHand[0], -104")
s = s[:start] + "  const lay = (spr, x, y, flip, a, key) => { flush(); layers.push({ lay: [ART.floorHand.indexOf(spr), x, y, flip, a, key] }); };\n" + s[end:]
a = s.index("  live((q) => {\n    const m = armShape(arms[1]);")
b = s.index("  pray(0, -41, -171);")
s = s[:a] + "  flush(); layers.push({ root: true });\n" + s[b:]

sub('if (q.has("still")) return draw();', '''if (q.has("export")) {
    const out = { images: {}, layers: [] };
    const put = (name, c) => { out.images[name] = { url: c.toDataURL(), ox: c.ox || 0, oy: c.oy || 0 }; };
    for (const side of ["near", "far"]) { ART[side].open.forEach((c, i) => put(side + "_open" + i, c)); for (const k of ["claw", "slam", "flat"]) put(side + "_" + k, ART[side][k]); }
    put("twist", ART.twist); put("twist_far", ART.twistFar); put("halo", ART.halo); put("erupt", ART.erupt);
    ART.pray.forEach((c, i) => put("pray" + i, c)); ART.floorHand.forEach((c, i) => put("floor" + i, c));
    let n = 0;
    for (const l of ART.body) {
      if (l.image) { put("body" + n, l.image); out.layers.push({ image: "body" + n++ }); }
      else if (l.sprite) out.layers.push({ pray: ART.pray.indexOf(l.sprite), x: l.x, y: l.y, phase: l.phase });
      else out.layers.push(l);
    }
    const pre = document.createElement("pre"); pre.id = "dump"; pre.textContent = btoa(JSON.stringify(out)); document.body.append(pre);
    return;
  }
  if (q.has("still")) return draw();''')

with tempfile.TemporaryDirectory() as tmp:
    page = os.path.join(tmp, "export.html")
    open(page, "w", encoding="utf-8").write(s)
    dom = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
        "--virtual-time-budget=30000", "--dump-dom", "file://" + page + "?export=1"], capture_output=True, text=True, timeout=200).stdout
out = json.loads(base64.b64decode(re.search(r'<pre id="dump">([^<]+)</pre>', dom).group(1)))
folder = os.path.join(root, "assets", "boss")
os.makedirs(folder, exist_ok=True)
offsets = {}
for name, img in out["images"].items():
    open(os.path.join(folder, name + ".png"), "wb").write(base64.b64decode(img["url"].split(",")[1]))
    offsets[name] = [img["ox"], img["oy"]]
json.dump({"offsets": offsets, "layers": out["layers"]}, open(os.path.join(root, "data", "boss_art.json"), "w"))
print(len(offsets), "images,", len(out["layers"]), "layers")
