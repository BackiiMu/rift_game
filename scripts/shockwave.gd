class_name Shockwave
extends Node2D
## 내려찍기가 땅에 닿을 때의 충격파.

var _time := 0.0

func _process(delta: float) -> void:
	_time += delta
	if _time > 0.28:
		queue_free()
	queue_redraw()

func _draw() -> void:
	var u := _time / 0.28
	var reach := 8.0 + 44.0 * sqrt(u)
	var fade := 1.0 - u
	for side in [-1.0, 1.0]:
		draw_rect(Rect2(side * reach - 3, -3, 6, 3), Color(0.95, 0.98, 1.0, fade))
		draw_rect(Rect2(side * reach * 0.8 - 1, -14 * fade - 2, 2, 14 * fade), Color(0.6, 0.83, 1.0, fade))
		for i in 4:
			draw_rect(Rect2(side * reach * (0.3 + i * 0.18), -4 - 16 * u * (i % 2 + 1), 2, 2), Color(0.75, 0.75, 0.9, fade))
	draw_rect(Rect2(-reach, -1, reach * 2, 1), Color(0.6, 0.83, 1.0, fade))
