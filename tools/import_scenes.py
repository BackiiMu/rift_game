# python3 -I tools/import_scenes.py [원본 폴더]
# pixel_map_drawn의 프롤로그, 납골당, 성당 배치와 그림을 가져온다. 원본은 읽기만 한다.
import json, shutil, sys, os
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "Character_editor", "design", "pixel_map_drawn")
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load = lambda n: json.load(open(os.path.join(src, n), encoding="utf-8"))
maps = {m["id"]: m for m in (load("map.json"), load("map2.json"), load("map3.json"))}
names = {"pro_trans0", "pro_trans1", "pro_trans2", "r3_cover", "r3_hero_sheet", "r3_rock"}
for m in maps.values():
    for layer in m["layers"]:
        if "tile" in layer:
            names.add(layer["tile"])
        names.update(o["s"] for o in layer.get("items", []))
for n in sorted(names):
    shutil.copyfile(os.path.join(src, "assets", n + ".png"), os.path.join(root, "assets", "scenes", n + ".png"))
data = {"maps": maps, "scene3": load("scene3.json"), "flames": {"far_altar": load("flames.json"), "r2_candles": load("flames2.json")}}
json.dump(data, open(os.path.join(root, "data", "scenes.json"), "w", encoding="utf-8"), ensure_ascii=False)
print(len(names), "images")
