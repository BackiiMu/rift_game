extends Node2D
## 배경 겹 하나. 시차(parallax)만큼 카메라를 따라 움직인다.

var layer: Dictionary
var view: Node # cam_left(카메라 왼쪽 끝, 게임 좌표)를 가진 곳
var hook := Callable() # 바위는 컷씬이 솟는 높이에 맞춰 대신 그린다
var _time := 0.0

func _process(delta: float) -> void:
	_time += delta
	queue_redraw()

func _draw() -> void:
	var f: float = layer.parallax
	var cam: float = view.cam_left / SceneArt.S # 그림 좌표
	var shift := cam * (1.0 - f) # 그림 좌표에서 따라 밀리는 양
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * SceneArt.S)
	if layer.has("tile"):
		var art := SceneArt.tex(layer.tile)
		var w := art.get_width()
		var k := floori(cam * f / w)
		while k * w - cam * f < SceneArt.VIEW.x + 40:
			draw_texture(art, Vector2(k * w + shift, layer.y))
			k += 1
		if layer.id == "floor" and view.area != "prologue":
			draw_rect(Rect2(cam - 40, layer.y + art.get_height(), SceneArt.VIEW.x + 80, 200), Color("#09060a"))
	for o: Dictionary in layer.get("items", []):
		if o.s == "r3_rock" and hook.is_valid():
			hook.call(self)
			continue
		var art := SceneArt.tex(o.s)
		var x: float = o.x + shift
		var y: float = o.y + (sin(_time * 1.3 + o.x) * 3.0 if o.has("bob") else 0.0)
		var flip: bool = o.has("flip")
		draw_texture_rect(art, Rect2(x, y, -art.get_width() if flip else art.get_width(), art.get_height()), false)
		var flames: Array = SceneArt.data().flames.get(o.s, [])
		for n in flames.size():
			var fx: float = art.get_width() - 1 - flames[n][0] if flip else flames[n][0]
			var at := Vector2(x + fx, y + flames[n][1]).round()
			var k := sin(_time * 9.0 + n * 2.4) + sin(_time * 5.3 + n * 7.2)
			draw_rect(Rect2(at.x, at.y - (2 if k > 0.7 else 1), 1, 3 if k > 0.7 else 2), Color("#ffd9a0") if k > 0.0 else Color("#d98a55"))
			draw_rect(Rect2(at.x - 3, at.y - 4, 7, 8), Color(1, 0.63, 0.35, 0.07))
