class_name PracticeEffects
extends Node2D
## 무기 잔상과 큰 기술의 세계 좌표 효과. 무기는 기존 푸른 기억 팔레트를 사용한다.

const EDGE := Color("#4d7fd0")
const BLUE := Color("#9fd4ff")
const WHITE := Color("#f2fbff")
const PETAL := Color("#f5a9cd")
const PINK := Color("#bf5b9b")
const DARK := Color("#100a1e")
const VIOLET := Color("#8c58c6")
const GRAVE := Color("#c34565")

var charge_at := Vector2.ZERO
var charge_level := 0
var rope := PackedVector2Array()
var _flashes: Array[Dictionary] = []
var _clock := 0.0

@onready var combat: PracticeCombat = get_parent()

func flash(kind: String, at: Vector2, span: Vector2, time: float) -> void:
	_flashes.append({"kind": kind, "at": at, "span": span, "time": time, "age": 0.0})
	queue_redraw()

func _process(delta: float) -> void:
	_clock += delta
	for i in range(_flashes.size() - 1, -1, -1):
		_flashes[i].age += delta
		if _flashes[i].age >= _flashes[i].time:
			_flashes.remove_at(i)
	queue_redraw()

func _draw() -> void:
	# 부모가 움직여도 지속 효과는 시전 위치에 남는다.
	draw_set_transform(-combat.player.position)
	for f: Dictionary in _flashes:
		_draw_flash(f)
	if not combat._hole.is_empty():
		_draw_hole(combat._hole)
	for spirit: Dictionary in combat._legion:
		if spirit.age >= 0.0:
			_draw_spirit(spirit)
	if charge_level > 0:
		for i in charge_level:
			draw_arc(charge_at, 9.0 + i * 5.0, _clock * 8.0 + i, _clock * 8.0 + i + 3.5, 14, Color(BLUE, 0.78), 1.5)
	if rope.size() == 2:
		_draw_chain(rope[0], rope[1], 1.0)
	for i in combat._shots.size():
		var at := combat._held_arrow(i)
		var aim := combat._shots[i]
		draw_line(at - aim * 12.0, at + aim * 5.0, Color(EDGE, 0.65), 3.0)
		draw_line(at - aim * 9.0, at + aim * 6.0, WHITE, 1.0)
	if combat.pact_time > 0.0:
		var base := combat.player.position - Vector2(0, 42)
		for i in 7:
			var a := i * TAU / 7.0 + _clock * 2.9
			draw_rect(Rect2((base + Vector2(cos(a) * 12.0, sin(a) * 4.0)).round(), Vector2(2, 2)), GRAVE)

func _draw_flash(f: Dictionary) -> void:
	var u: float = f.age / f.time
	var a := 1.0 - u
	var at: Vector2 = f.at
	var span: Vector2 = f.span
	match f.kind:
		"arc", "rise", "cross", "thrust", "screen_cut":
			_draw_cut(f.kind, at, span, u)
		"petals":
			for i in 34:
				var angle := _noise(i + 12) * TAU
				var travel := (0.16 + _noise(i + 60) * 0.86) * sin(u * 1.55)
				var point := at + Vector2(span.x * travel + cos(angle + u * 5) * (18 + 28 * travel), sin(angle + u * 5) * (15 + 30 * travel))
				var color := PETAL if i % 3 else PINK
				_diamond(point.round(), 2.0 + float(i % 2), angle + u * 6, Color(color, a))
		"grave_ring":
			_ring(at, absf(span.x) * (0.48 + u * 0.62), 0.25, GRAVE, a, _clock)
		"ground", "fire", "grave_burst", "burst", "blood":
			var color: Color = {"fire": Color("#ed763b"), "grave_burst": GRAVE, "burst": VIOLET, "blood": GRAVE}.get(f.kind, BLUE)
			var radius := absf(span.x) * (0.18 + sqrt(u) * 0.82)
			var flat := 0.27 if f.kind == "ground" else 0.8
			_ring(at, radius, flat, color, a, 0)
			for i in 20:
				var angle := i * TAU / 20.0
				var point := at + Vector2(cos(angle), sin(angle) * flat) * radius * (0.62 + 0.55 * _noise(i + 102))
				draw_rect(Rect2(point.round(), Vector2(2, 2 + i % 3)), Color(color, a))
		"chain":
			_draw_chain(at, at + span * minf(1.0, u * 4.0), a)
		"lightning":
			var points := PackedVector2Array([at])
			for i in range(1, 8):
				points.append(at + span * (i / 8.0) + span.normalized().orthogonal() * (_noise(i + int(u * 6.0)) - 0.5) * 14.0)
			points.append(at + span)
			draw_polyline(points, Color(EDGE, a), 4)
			draw_polyline(points, Color(WHITE, a), 1)
		"rift":
			for i in 4:
				draw_arc(at + span * u * 0.36, 8.0 + i * 5.0 + u * 18.0, _clock * 8.0 + i * 0.9, _clock * 8.0 + i * 0.9 + 2.9, 16, Color(VIOLET, a * 0.6), 2)
		"spark":
			draw_line(at - Vector2(8, 0), at + Vector2(8, 0), Color(BLUE, a), 1)

func _draw_cut(kind: String, at: Vector2, span: Vector2, u: float) -> void:
	var opacity := 1.0 - u
	var reach := span.length()
	var direction := span.normalized()
	var side := direction.orthogonal()
	if kind == "thrust" or kind == "screen_cut":
		var tip := at + span * (0.43 + sqrt(u) * 0.57)
		var back := at - span * (0.10 if kind == "screen_cut" else 0.0)
		draw_colored_polygon(PackedVector2Array([back, at + span * 0.2 + side * (3 + opacity * 5), tip, at + span * 0.4 - side * (3 + opacity * 3)]), Color(EDGE, opacity * 0.65))
		draw_line(back, tip, Color(BLUE, opacity), 3.0)
		draw_line(back + direction * 4, tip - direction * 4, Color(WHITE, opacity), 1.0)
		if kind == "screen_cut":
			draw_line(back - side * 7, tip + side * 4, Color(BLUE, opacity * 0.48), 1.0)
	else:
		var radius := reach * (0.48 + u * 0.28)
		var angle := direction.angle() + (0.9 if kind == "rise" else 0.0)
		for offset: float in ([0.0, PI * 0.8] if kind == "cross" else [0.0]):
			var points := PackedVector2Array()
			for i in 17:
				var t := angle + offset - 1.5 + i * 2.8 / 16.0 - u * 0.85
				var p := Vector2(cos(t) * radius, sin(t) * radius * (0.95 if kind == "rise" else 0.63))
				points.append((at + p).round())
			draw_polyline(points, Color(EDGE, opacity * 0.72), 5.0)
			draw_polyline(points, Color(BLUE, opacity), 2.0)
			draw_polyline(points.slice(4, 14), Color(WHITE, opacity), 1.0)
	for i in 9:
		var point := at + span * ((i + 1) / 10.0) * sqrt(u) + side * (_noise(i + 32) - 0.5) * u * 31.0
		draw_rect(Rect2(point.round(), Vector2(2, 1)), Color(WHITE if i % 3 == 0 else BLUE, opacity))

func _draw_hole(hole: Dictionary) -> void:
	var at: Vector2 = hole.at
	var age: float = hole.age
	var radius := 12.0 + minf(age * 55.0, 32.0) - maxf(0.0, age - 1.91) * 36.0
	var from: Vector2 = hole.from
	var palm := from.lerp(at, 0.75) + Vector2(0, radius * 0.58)
	var wrist := from + Vector2(-12 * hole.face, 6)
	var across := Vector2(0.0, 1.0)
	draw_polyline(PackedVector2Array([wrist, (wrist + palm) * 0.5 + Vector2(0, 17), palm]), Color("#3d265a"), 21)
	draw_polyline(PackedVector2Array([wrist, (wrist + palm) * 0.5 + Vector2(0, 17), palm]), DARK, 16)
	draw_circle(palm, 13, DARK)
	for i in 5:
		var angle := -2.65 + i * 1.2 + age * 0.19
		var curl := Vector2(cos(angle) * hole.face, sin(angle))
		var end := at + curl * radius * (1.16 + float(i % 2) * 0.22)
		var joint := (palm + end) * 0.5 + curl * 21.0
		var tip := end - curl * (7.0 + maxf(0.0, age - 1.78) * 42.0)
		var points := PackedVector2Array([palm + across * (i - 2) * 3.0, joint, end, tip])
		draw_polyline(points, Color("#503176"), 8)
		draw_polyline(points, DARK, 5)
		draw_circle(tip, 2.1, Color("#ae79dd"))
	draw_circle(at, radius * 0.84, Color("#080611"))
	for i in 6:
		var angle := age * (3.0 + i * 0.31) + i * 1.22
		draw_arc(at, radius * (0.69 + 0.103 * i), angle, angle + 1.1 + i * 0.16, 22, Color(VIOLET if i % 2 == 0 else Color("#c98af0"), 0.72), 2)
	for i in 27:
		var f := fposmod(_noise(i) + age * (0.36 + _noise(i + 19) * 0.32), 1.0)
		var theta := i * 0.74 + age * 4.0 + f * 5.0
		var point := at + Vector2.from_angle(theta) * (radius + (1.0 - f) * (36.0 + _noise(i + 82) * 51.0))
		_diamond(point.round(), 1.0 + float(i % 3 == 0), theta, Color(BLUE if i % 5 == 0 else VIOLET, f))

func _draw_spirit(spirit: Dictionary) -> void:
	var rise := minf(1.0, spirit.age * 3.2)
	var gait := sin(spirit.age * 8.0)
	var at: Vector2 = spirit.at + Vector2(0, (1.0 - rise) * 18.0 - absf(gait) * 2.0)
	var face: float = spirit.face
	var ink := Color("#211223")
	var bone := Color("#a37f9b")
	var skull := at + Vector2(face * 2.0, -25.0)
	draw_line(at + Vector2(-1, -10), at + Vector2(-3 + gait * 4, -1), bone, 2)
	draw_line(at + Vector2(2, -10), at + Vector2(3 - gait * 4, -1), bone, 2)
	draw_colored_polygon(PackedVector2Array([skull, at + Vector2(6, -18), at + Vector2(4, -7), at + Vector2(-7, -9), at + Vector2(-5, -21)]), ink)
	draw_line(at + Vector2(-3, -16), at + Vector2(4, -15), bone, 1)
	draw_line(at + Vector2(-3, -13), at + Vector2(4, -12), bone, 1)
	draw_circle(skull, 4.5, bone)
	draw_rect(Rect2(skull + Vector2(-2, -1), Vector2(3, 1)), Color("#ff547d"))
	draw_line(at + Vector2(face * 4, -17), at + Vector2(face * 10, -13 + gait), bone, 2)
	draw_line(at + Vector2(face * 8, -12 + gait), at + Vector2(face * 18, -21 + gait), BLUE, 2)

func _draw_chain(from: Vector2, to: Vector2, alpha: float) -> void:
	var dir := (to - from).normalized()
	var length := from.distance_to(to)
	for i in int(length / 4.0) + 1:
		var at := from + dir * minf(i * 4.0, length)
		_diamond(at.round(), 1.6, dir.angle(), Color(BLUE if i % 2 == 0 else EDGE, alpha))
	_diamond(to.round(), 4.0, dir.angle(), Color(WHITE, alpha))

func _ring(at: Vector2, radius: float, flat: float, color: Color, alpha: float, phase: float) -> void:
	for i in 32:
		var angle := phase + i * TAU / 32.0
		var p := at + Vector2(cos(angle), sin(angle) * flat) * radius
		draw_rect(Rect2(p.round(), Vector2(2 if i % 4 else 4, 1)), Color(color, alpha))

func _diamond(at: Vector2, radius: float, angle: float, color: Color) -> void:
	var axis := Vector2.from_angle(angle) * radius
	var other := axis.orthogonal() * 0.57
	draw_colored_polygon(PackedVector2Array([at + axis, at + other, at - axis, at - other]), color)

func _noise(seed: int) -> float:
	return fposmod(sin(seed * 31.73 + 0.62) * 18321.553, 1.0)
