# python3 -I tools/export_town.py — 마을 시안(game/town_mock.html)의 배경 레이어를 PNG로 뽑는다. Chrome 필요.
import base64, json, os, pathlib, re, subprocess, tempfile
here = pathlib.Path(__file__).resolve().parent.parent
game = here.parent / "Character_editor" / "game"
html = (game / "town_mock.html").read_text()
assert "VW=320" in html
html = html.replace("VW=320", "VW=480")  # 게임 화면 너비에 맞춰 레이어를 더 넓게 만든다
html = html.replace('src="../rig.bundle.js', f'src="{(game.parent / "rig.bundle.js").as_uri()}').replace('src="game_data.js', f'src="{(game / "game_data.js").as_uri()}')
# 하늘 레이어는 폭이 고정(384)이라 화면에서 달이 두 번 보인다. 카메라 이동 범위보다 넓게 늘린다.
assert "const w=384," in html
html = html.replace("const w=384,", "const w=560,")
dump = """<script>
(function(){var land=mk(W,VH),x=land.getContext("2d");[backC,tilesC,frontC].forEach(function(c){x.drawImage(c,0,0)});
var out={far:farC.toDataURL(),mid:midC.toDataURL(),near:nearC.toDataURL(),land:land.toDataURL(),
 info:{factor:{far:FAR_F,mid:MID_F,near:NEAR_F},fires:{far:FFIRE,mid:MFIRE,near:NFIRE,land:FIRES}}};
var p=document.createElement("pre");p.id="dump";p.textContent=JSON.stringify(out);document.body.appendChild(p)})();
</script></body>"""
html = html.replace("</body>", dump)
with tempfile.TemporaryDirectory() as tmp:
    page = pathlib.Path(tmp) / "town.html"
    page.write_text(html)
    dom = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
        "--allow-file-access-from-files", f"--user-data-dir={tmp}/profile", "--dump-dom", page.as_uri()],
        capture_output=True, text=True, timeout=90).stdout
data = json.loads(re.search(r'<pre id="dump">(.*?)</pre>', dom, re.S).group(1))
out = here / "assets" / "town"
out.mkdir(exist_ok=True)
for name in ("far", "mid", "near", "land"):
    (out / f"{name}.png").write_bytes(base64.b64decode(data[name].split(",", 1)[1]))
(out / "info.json").write_text(json.dumps(data["info"]))
print(data["info"]["factor"], {k: len(v) for k, v in data["info"]["fires"].items()})
