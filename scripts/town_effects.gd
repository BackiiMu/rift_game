extends Node2D
## 불길과 차원 균열.

var fires: Array = []
var rift := Vector2.ZERO

func _process(_delta: float) -> void:
	queue_redraw()

func _draw() -> void:
	var t := Time.get_ticks_msec() * 0.001
	for i in fires.size():
		var f: Dictionary = fires[i]
		var w: float = f.w
		var h: float = f.h * (0.85 + 0.25 * sin(t * 11.0 + i * 2.7))
		var at := Vector2(f.x, f.y)
		draw_circle(at + Vector2(0, -h * 0.4), h * 1.4, Color(1.0, 0.45, 0.15, 0.06))
		for layer in [[1.0, Color("#c0381c")], [0.66, Color("#ff8a2c")], [0.36, Color("#ffd86a")]]:
			var s: float = layer[0]
			var lean := sin(t * 7.0 + i) * w * 0.4
			draw_colored_polygon(PackedVector2Array([at + Vector2(-w * s, 0), at + Vector2(lean, -h * s), at + Vector2(w * s, 0)]), layer[1])
	if rift == Vector2.ZERO:
		return
	for layer in [[20.0, Color(0.55, 0.3, 1.0, 0.18)], [12.0, Color(0.5, 0.2, 0.85)], [8.0, Color(0.78, 0.55, 1.0)], [4.0, Color(0.03, 0.01, 0.06)]]:
		var left := PackedVector2Array()
		var right := PackedVector2Array()
		for i in 17:
			var u := i / 16.0
			var half: float = layer[0] * pow(sin(PI * u), 0.7) * (0.85 + 0.15 * sin(t * 3.0 + i)) + 0.3
			var mid := sin(i * 1.7) * 3.0 + sin(i * 0.5 + t * 0.6) * 3.0
			var y := rift.y - 100.0 + u * 100.0
			left.append(Vector2(rift.x + mid - half, y))
			right.append(Vector2(rift.x + mid + half, y))
		right.reverse()
		draw_colored_polygon(left + right, layer[1])
