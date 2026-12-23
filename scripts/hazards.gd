extends Node2D
## 진자 도끼, 톱날, 낙석 (방 틀의 hazards).

var list: Array = []
var target: Player
var cols := 40
var mirrored := false
var _time := 0.0

const T := 12.0

const SAW := preload("res://assets/mobs/saw.png")
const BLADE := preload("res://assets/mobs/blade.png")
const ROCK := preload("res://assets/mobs/rock.png")

func _x(tile: float) -> float:
	return (cols - 1 - tile if mirrored else tile) * T + 4.0

## 지금 위험한 지점들 [위치, 반지름, 피해]
func _points() -> Array:
	var result := []
	for i in list.size():
		var h: Dictionary = list[i]
		match h.k:
			"pendulum":
				var anchor := Vector2(_x(h.x), h.y * T)
				var angle := sin(_time * 1.7 + i * 1.7) * 1.05
				result.append([anchor + Vector2(sin(angle), cos(angle)) * h.len * T, 11.0, 15, anchor])
			"saw_wall":
				var left: bool = (h.side == "L") != mirrored
				var mid: float = (h.y0 + h.y1) * T / 2.0
				var y: float = mid + sin(_time * 0.9 + i) * (h.y1 - h.y0) * T / 2.0
				result.append([Vector2(2.0 * T + 4.0 if left else (cols - 2) * T - 4.0, y), 10.0, 12, null])
			"saw_floor":
				var u := 0.5 + 0.5 * sin(_time * 1.1 + i * 2.0)
				result.append([Vector2(lerpf(_x(h.x0), _x(h.x1), u), h.y * T), 10.0, 12, null])
			"rocks":
				for k in h.x.size():
					var phase := fmod(_time + k * 1.2, 3.6) / 3.6
					var x := _x(h.x[k])
					if phase > 0.6:
						result.append([Vector2(x, lerpf(20.0, 40.0 * T, pow((phase - 0.6) / 0.4, 2))), 6.0, 10, null])
					elif phase > 0.35:
						result.append([Vector2(x, 20.0), 3.0, 0, null])
	return result

func _physics_process(delta: float) -> void:
	_time += delta
	for p: Array in _points():
		if p[2] > 0 and target.body_rect().grow(p[1] - 3.0).has_point(p[0]):
			target.take_hit(p[2], 90.0 if target.position.x > p[0].x else -90.0)
	queue_redraw()

func _draw() -> void:
	for p: Array in _points():
		var at: Vector2 = p[0]
		if p[3] != null: # 진자
			draw_line(p[3], at, Color("#2a2a40"), 3.0)
			draw_line(p[3], at, Color("#7a7c98"), 1.0)
			draw_set_transform(at, -(at - p[3]).angle() + PI / 2)
			draw_texture(BLADE, Vector2(-24, -24))
			draw_set_transform(Vector2.ZERO)
		elif p[2] == 0: # 낙석 예고
			draw_rect(Rect2(at.x - 7, at.y - 3, 15, 2), Color(1, 0.3, 0.3, 0.6))
		elif p[1] < 8.0:
			draw_texture(ROCK, at - Vector2(7.5, 7.5))
		else:
			draw_texture_rect_region(SAW, Rect2(at - Vector2(15, 15), Vector2(30, 30)), Rect2(30 * (int(_time * 18.0) % 8), 0, 30, 30))
