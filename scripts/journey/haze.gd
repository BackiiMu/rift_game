extends Node2D
## 바닥 안개와 떠다니는 먼지

var view: Node
var motes_only := false
var _time := 0.0

func _process(delta: float) -> void:
	_time += delta
	queue_redraw()

func _draw() -> void:
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * SceneArt.S)
	var cam: float = view.cam_left / SceneArt.S
	if motes_only:
		for i in 90:
			var p := SceneArt.rnd(i + 3) * 7.0
			var y := fposmod(SceneArt.rnd(i) * SceneArt.VIEW.y - _time * (2.0 + SceneArt.rnd(i + 7) * 6.0), SceneArt.VIEW.y)
			var x := fposmod(SceneArt.rnd(i + 11) * SceneArt.VIEW.x + sin(_time + p) * 6.0 - cam * 0.8, SceneArt.VIEW.x)
			draw_rect(Rect2(cam + x, y, 1, 1), Color(0.67, 0.51, 0.9, 0.7) if p > 5.5 else Color(0.75, 0.67, 0.7, 0.35))
		return
	for i in 60:
		var x := roundf(SceneArt.rnd(i + 20) * 2200.0 + sin(_time * 0.4 + i) * 10.0)
		var y := roundf(322.0 + SceneArt.rnd(i + 40) * 28.0)
		var r := roundf(8.0 + SceneArt.rnd(i + 60) * 18.0)
		for j in 3:
			draw_rect(Rect2(x - r + j * 4, y - j * 4, maxf(0.0, 2 * r - j * 8), 8 + j * 2), Color(0.55, 0.47, 0.53, 0.045))
