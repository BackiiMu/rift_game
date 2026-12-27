# python3 -I tools/export_skill_ui.py
# 스킬창 시안(Character_editor/game/skill_ui_remake.html)의 그림을 assets/ui/에 뽑는다.
import base64, json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(root, "..", "Character_editor", "game", "skill_ui_remake.html"), encoding="utf-8").read()
art = json.loads(re.search(r"const ART = (\{.*?\}), IMG", html).group(1))
folder = os.path.join(root, "assets", "ui")
os.makedirs(folder, exist_ok=True)
for name, url in art.items():
    if name != "scene":  # 배경은 플레이 중인 맵이 비친다
        open(os.path.join(folder, name + ".png"), "wb").write(base64.b64decode(url.split(",")[1]))
print(len(art) - 1, "images")
