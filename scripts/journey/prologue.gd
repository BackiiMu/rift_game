extends Node2D
## 프롤로그 컷씬: 빗속 시체 언덕에서 깨어남 → 기도 → 바위 → 검은 촉수 → 관통 → 변이 → 균열.
## 연출 값은 원본(cs3.js)을 그대로 옮겼다. 좌표는 모두 그림 좌표(836×470 화면).

signal dark_appears # 변이가 끝나 검은 주인공이 서는 순간
signal finished

const SWAP := 21.4
const REVEAL := SWAP + 10.3
const END := REVEAL + 10.5
const PAN := REVEAL + 4.0
const RIFT := REVEAL + 6.0
const IMPACT := 16.2
const HX := 309.0
const GY := 318.0
const ORIGIN := Vector2(550, 262)
const ROCK := Vector2(455, 232)
const AIM := [[Vector2(-24, -70), Vector2(-100, -64)], [Vector2(-20, -42), Vector2(-113, -35)], [Vector2(-40, 19), Vector2(-113, -13)]]

var view: Node
var t := 0.0
var done := false
var _now := 0.0
var _revealed := false
var _meta: Dictionary

func _ready() -> void:
	_meta = SceneArt.data().scene3

func _process(delta: float) -> void:
	_now += delta
	t = minf(END, t + delta)
	if t >= REVEAL and not _revealed:
		_revealed = true
		dark_appears.emit()
	if t >= END and not done:
		done = true
		finished.emit()
	queue_redraw()

func skip() -> void:
	t = maxf(t, END)

# ── 카메라 ─────────────────────────────
func camera_left(limit: float) -> float: # 그림 좌표
	return 0.0 if t < PAN or done else SceneArt.ease_in_out(SceneArt.seg(t, PAN, RIFT)) * limit

func zoom() -> float:
	if done:
		return 1.0
	var k := SceneArt.ease_in_out(SceneArt.seg(t, 0.2, 2.0)) * (1.0 - SceneArt.ease_in_out(SceneArt.seg(t, 9.8, 11.4))) if t < REVEAL \
		else 1.0 - SceneArt.ease_in_out(SceneArt.seg(t, REVEAL + 2.2, PAN))
	return 1.0 + 0.55 * k

func shake() -> Vector2:
	if done:
		return Vector2.ZERO
	var s := 2.0 * SceneArt.seg(t, RIFT + 0.5, RIFT + 0.7) * (1.0 - SceneArt.seg(t, RIFT + 1.8, RIFT + 2.6)) \
		+ SceneArt.seg(t, 10.2, 11.0) * (1.0 - SceneArt.seg(t, 13.4, 14.0)) * 3.0 \
		+ (7.0 * (1.0 - SceneArt.seg(t, IMPACT, IMPACT + 0.6)) if t > IMPACT else 0.0)
	return Vector2(sin(t * 53.0), cos(t * 71.0)) * s

# ── 그리기 ─────────────────────────────
func _box(x: float, y: float, w: float, h: float, color: Color) -> void:
	draw_rect(Rect2(x, y, w, h), color)

func _draw() -> void:
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * SceneArt.S)
	if t >= REVEAL:
		_stains()
		_rift()
		return
	_clods()
	if t > 13.6:
		_writhing()
		_spears()
	_actor()
	_exits()
	_blood()

func _hero_pos() -> Vector2:
	var k: float = _meta.k
	var u := SceneArt.ease_in_out(SceneArt.seg(t, IMPACT, 18.2))
	var bob := sin(t * 1.7) * 3.0 if t > 18.2 else 0.0
	var jolt := sin(t * 70.0) * 3.0 * (1.0 - SceneArt.seg(t, IMPACT, 16.9)) if t > IMPACT and t < 16.9 else 0.0
	var from := Vector2(HX - 40.0 * k, GY - 68.0 * k)
	var to := Vector2(318.0 - _meta.wounds[0][0], 232.0 - _meta.wounds[0][1])
	return from.lerp(to, u) + Vector2(jolt, bob)

func _hero_frame() -> int:
	var at: Dictionary = _meta.at
	if t >= IMPACT:
		return int(at.hit) if t < 16.6 else int(at.float)
	var f := int(at.lie)
	for s: Array in [[2.2, 3.3, at.lie, at.push], [3.9, 4.9, at.push, at.crawl], [5.3, 6.6, at.crawl, at.kneel], [7.2, 8.2, at.kneel, at.pray]]:
		if t >= s[0]:
			f = roundi(lerpf(s[2], s[3], SceneArt.seg(t, s[0], s[1])))
	return f

func _wound(i: int) -> Vector2:
	var w: Array = _meta.wounds[i] if t >= IMPACT else _meta.pray[i]
	return _hero_pos() + Vector2(w[0], w[1])

func _actor() -> void:
	var w: float = _meta.w
	var h: float = _meta.h
	var twitch := roundf(sin(t * 40.0)) if t > 1.0 and t < 2.2 else 0.0
	draw_texture_rect_region(SceneArt.tex("r3_hero_sheet"), Rect2(_hero_pos().round() + Vector2(twitch, 0), Vector2(w, h)),
		Rect2(_hero_frame() * w, 0, w, h))
	var cover := SceneArt.tex("r3_cover")
	var off := SceneArt.ease_in_out(SceneArt.seg(t, 2.3, 3.8))
	if off < 1.0:
		draw_texture(cover, Vector2(HX - 57 - off * 40 + twitch, GY + 10 - cover.get_height() + off * 16).round(), Color(1, 1, 1, 1.0 - SceneArt.seg(t, 3.2, 3.8)))

func _clods() -> void:
	for n in 40:
		var u := t - (10.6 + SceneArt.rnd(n) * 3.6)
		if u < 0.0 or u > 1.5:
			continue
		var side := -1.0 if SceneArt.rnd(n + 7) < 0.5 else 1.0
		var x := roundf(ORIGIN.x + side * (16.0 + SceneArt.rnd(n + 2) * 56.0) + side * u * (20.0 + SceneArt.rnd(n + 3) * 80.0))
		var y := roundf(350.0 - u * (100.0 + SceneArt.rnd(n + 4) * 130.0) + u * u * 190.0)
		var d := 2.0 + roundf(SceneArt.rnd(n + 5) * 5.0)
		if y >= 368.0:
			continue
		_box(x - 1, y - 1, d + 2, d + 2, Color("#0b080a"))
		_box(x, y, d, d, Color("#333337"))
		_box(x, y, d, ceilf(d * 0.4), Color("#616064"))

func _bez(p: Array, k: float) -> Vector2:
	var u := 1.0 - k
	return p[0] * u * u * u + p[1] * 3.0 * u * u * k + p[2] * 3.0 * u * k * k + p[3] * k * k * k

func _dot(x: float, y: float, d: float, color: Color) -> void:
	d = maxf(1.0, roundf(d))
	_box(roundf(x - d / 2.0), roundf(y - d / 2.0), d, d, color)

## 픽셀 촉수: 곡선을 따라 정수 좌표의 네모를 찍는다.
func _tentacle(p: Array, grow: float, w0: float, seed_value: float, wave: float) -> void:
	if grow <= 0.0:
		return
	var points := []
	var i := 0
	while i <= 130.0 * grow:
		var k := i / 130.0
		var q := _bez(p, k)
		var tangent := _bez(p, minf(1.0, k + 0.01)) - _bez(p, maxf(0.0, k - 0.01))
		var n := Vector2(-tangent.y, tangent.x).normalized()
		var s := sin(k * 9.0 - _now * 4.0 + seed_value) * wave * sin(k * PI)
		var w := maxf(1.0, w0 * minf(1.0, 0.2 + grow * 2.0) * pow(maxf(0.0, 1.0 - k / maxf(grow, 0.35) * 0.82), 0.9))
		points.append([q + n * s, w, n, i])
		i += 1
	for e: Array in points:
		_dot(e[0].x, e[0].y - 1, e[1] + 2, Color("#4a2f57"))
		_dot(e[0].x, e[0].y + 1, e[1] + 2, Color("#05020a"))
	for e: Array in points:
		var at: Vector2 = e[0]
		var w: float = e[1]
		var n: Vector2 = e[2]
		var index: int = e[3]
		_dot(at.x, at.y, w, Color("#140a18"))
		if w > 3.0:
			_dot(at.x - absf(n.x) * w * 0.22, at.y - absf(n.y) * w * 0.3, w * 0.3, Color("#35213c"))
		if index % 11 == 5 and w > 2.0:
			var side := 1.0 if index % 22 < 11 else -1.0
			for k in int(w * 0.9 + 3):
				_dot(at.x + side * n.x * (w * 0.4 + k) - k * 0.7, at.y + side * n.y * (w * 0.4 + k) - k * 0.2, maxf(1.0, 3.0 - k * 0.4), Color("#160b19"))
		if index % 17 < 3 and w > 5.0:
			_dot(at.x, at.y, 1.0, Color("#8250b8"))

func _writhing() -> void:
	var g0 := SceneArt.ease_in_out(SceneArt.seg(t, 13.6, 15.0))
	var o := ORIGIN
	var s := func(k: float) -> float: return sin(_now * 2.0 + k) * 16.0
	var list := [
		[[o + Vector2(-20, 0), o + Vector2(-60, -90 + s.call(1)), o + Vector2(-150, -150 + s.call(2)), o + Vector2(-250 + s.call(3), -132 + s.call(4))], 9.0],
		[[o + Vector2(6, 0), o + Vector2(-10, -80), o + Vector2(-20 + s.call(5), -120), o + Vector2(-92 + s.call(6), -126 + s.call(7))], 8.0],
		[[o + Vector2(22, 0), o + Vector2(52, -50), o + Vector2(20 + s.call(8), -96), o + Vector2(28 + s.call(9), -124)], 6.0],
		[[o + Vector2(40, -2), o + Vector2(70, -20), o + Vector2(92 + s.call(2), -40), o + Vector2(108 + s.call(5), -70 + s.call(1))], 5.0],
		[[o + Vector2(-46, 4), o + Vector2(-110, -20 + s.call(3)), o + Vector2(-170, 44), o + Vector2(-215 + s.call(8), 66 + s.call(6))], 6.0]]
	for i in list.size():
		var p: Array = list[i][0].map(func(q: Vector2) -> Vector2: return o + (q - o) * 0.7)
		_tentacle(p, SceneArt.ease_in_out(clampf(g0 * 1.3 - i * 0.07, 0.0, 1.0)), list[i][1] * 0.95, i * 2.3, 6.0)

func _spears() -> void:
	var reach := SceneArt.ease_in_out(SceneArt.seg(t, 15.2, IMPACT))
	for i in 3:
		var a: Vector2 = AIM[i][0]
		var b: Vector2 = AIM[i][1]
		var from := ORIGIN + Vector2([-10, 0, -20][i], [0, 2, 4][i])
		var to := _wound(i)
		var grow := SceneArt.ease_in_out(SceneArt.seg(t, 13.9 + i * 0.15, 15.2)) * 0.45 + reach * 0.55
		var sway := (1.0 - reach) * sin(_now * 3.0 + i * 2) * 17.0
		_tentacle([from, from + a + Vector2(0, sway), Vector2(to.x + (from.x - to.x) * 0.34, to.y + (b.y + a.y) * 0.12 - sway), to],
			grow, 12.0 - i * 1.4, i * 4.0, 7.0 * (1.0 - reach * 0.5))

func _exits() -> void:
	if t < IMPACT:
		return
	var u := SceneArt.ease_in_out(SceneArt.seg(t, IMPACT, IMPACT + 0.18))
	var list := [Vector2(-55, -35), Vector2(-52, -4), Vector2(-42, 30)]
	for i in 3:
		var at := _wound(i)
		var d: Vector2 = list[i]
		_tentacle([at, at + Vector2(d.x * 0.35, d.y * 0.2), at + Vector2(d.x * 0.7, d.y * 0.6), at + d], u, 6.0 - i * 0.7, i * 5.0, 2.0)

func _blood() -> void:
	if t < IMPACT:
		return
	var cols := [Color("#560f1c"), Color("#7e1626"), Color("#a52030"), Color("#c8323c")]
	for i in 3:
		var at := _wound(i)
		for n in 130:
			var u := t - IMPACT - SceneArt.rnd(n + i * 100) * 0.12
			if u < 0.0 or u > 1.5:
				continue
			var a := PI + (SceneArt.rnd(n * 3 + i) - 0.5) * (2.2 if n % 3 else 5.6)
			var v := 30.0 + SceneArt.rnd(n * 7 + i) * 130.0
			var p := at + Vector2(cos(a) * v * u, sin(a) * v * u + 170.0 * u * u)
			var d := 3.0 if n % 9 == 0 else (2.0 if n % 3 == 0 else 1.0)
			_box(roundf(p.x), roundf(p.y), d, d, cols[(n + i) % 4])
		if t > IMPACT + 0.5:
			for n in 14:
				var drop := fposmod(_now * (0.7 + SceneArt.rnd(n + i * 9) * 0.6) + SceneArt.rnd(n * 5 + i), 1.0)
				_box(roundf(at.x - 4 + (SceneArt.rnd(n + i * 31) - 0.5) * 18.0), roundf(at.y + 4 + drop * drop * 88.0), 1, 2 if n % 3 else 4, cols[1 + n % 3])
		var s := SceneArt.ease_in_out(SceneArt.seg(t, IMPACT, IMPACT + 0.3))
		for n in 13:
			var a := PI + (SceneArt.rnd(n + i * 17) - 0.5) * 3.6
			var l := (5.0 + SceneArt.rnd(n * 2 + i) * 20.0) * s
			var d := 4.0
			while d < l:
				_box(roundf(at.x + cos(a) * d), roundf(at.y + sin(a) * d + d * d * 0.006), 2 if d < l * 0.5 else 1, 1, cols[1 + n % 2])
				d += 1.5
	_stains()

func _stains() -> void:
	var st := SceneArt.seg(t, IMPACT + 0.5, IMPACT + 3.0)
	for n in int(90 * st):
		_box(roundf(HX - 40 + SceneArt.rnd(n) * 90.0), roundf(314 + SceneArt.rnd(n + 50) * 34.0), 1 + n % 4, 1 + n % 2, Color(0.36, 0.08, 0.13, 0.85))

## 다른 차원으로 가는 균열: 가느다란 금이 그어진 뒤 벌어진다.
func _rift() -> void:
	var line := SceneArt.ease_in_out(SceneArt.seg(t, RIFT, RIFT + 0.6))
	if line <= 0.0:
		return
	var open := SceneArt.ease_in_out(SceneArt.seg(t, RIFT + 0.6, RIFT + 2.2))
	draw_rift(self, Vector2(1568, 128), _now, line, open)
	var flash := SceneArt.seg(t, RIFT + 0.6, RIFT + 0.72) * (1.0 - SceneArt.seg(t, RIFT + 0.72, RIFT + 1.3))
	if flash > 0.0:
		_box(0, -20, 1672, 520, Color(0.77, 0.61, 0.94, 0.4 * flash))

static func draw_rift(on: CanvasItem, top_at: Vector2, now: float, line: float, open: float) -> void:
	var cx := top_at.x
	var top := top_at.y
	var height := 184.0
	var mid := top + height / 2.0
	var half := func(y: float) -> float:
		var v := clampf((y - top) / height, 0.0, 1.0)
		return pow(sin(PI * v), 0.8) * (2.0 + 30.0 * open) + (SceneArt.rnd(floorf(y / 6.0)) - 0.5) * 11.0 * open + sin(now * 5.0 + y * 0.11) * 1.6 * open
	var shift := func(y: float) -> float: return (SceneArt.rnd(floorf(y / 14.0) + 40.0) - 0.5) * 16.0 + sin(y * 0.05) * 5.0
	var px := func(x: float, y: float, w: float, h: float, color: Color) -> void:
		on.draw_rect(Rect2(roundf(x / 2.0) * 2.0, roundf(y / 2.0) * 2.0, w, h), color)
	SceneArt.glow(on, Vector2(cx, mid), 70.0 + 40.0 * open, Color(0.67, 0.43, 0.94, 0.38 * open))
	var y := top
	while y < top + height * line:
		var w := maxf(1.0, half.call(y))
		var x: float = cx + shift.call(y)
		px.call(x - w - 6, y, roundf(w * 2 + 12), 2, Color(0.31, 0.16, 0.47, 0.75))
		px.call(x - w - 3, y, roundf(w * 2 + 6), 2, Color("#8250b8"))
		px.call(x - w - 1, y, roundf(w * 2 + 2), 2, Color("#e6d2ff"))
		if w > 2.0:
			px.call(x - w + 1, y, roundf(w * 2 - 2), 2, Color("#1a0b2e"))
			if w > 6.0:
				px.call(x - w * 0.6, y, roundf(w * 1.2), 2, Color("#07030f"))
		y += 2.0
	for n in int(46 * open):
		var a := SceneArt.rnd(n) * 6.28 + now * (0.6 + SceneArt.rnd(n + 5))
		var r := fposmod(SceneArt.rnd(n + 9) + 1.0 - fposmod(now * 0.18, 1.0), 1.0)
		var sy := mid + sin(a) * r * height * 0.42
		var sx: float = cx + shift.call(sy) + cos(a) * r * maxf(0.0, half.call(sy) - 4.0)
		if sy > top + 6 and sy < top + height - 6:
			px.call(sx, sy, 2, 2, Color("#8250b8") if n % 5 else Color("#f2e8ff"))
	for n in 9:
		var side := 1.0 if n % 2 else -1.0
		var sy := top + 14 + SceneArt.rnd(n + 70) * (height - 28)
		var sx: float = cx + shift.call(sy) + side * half.call(sy)
		for k in int((6 + SceneArt.rnd(n + 80) * 14) * open):
			sx += side * 2
			sy += (SceneArt.rnd(n * 31 + k) - 0.5) * 7
			px.call(sx, sy, 2, 2, Color("#e6d2ff") if k < 5 else Color("#8250b8"))
	for n in int(34 * open):
		var p := fposmod(now * (0.35 + SceneArt.rnd(n + 200) * 0.45) + SceneArt.rnd(n + 210), 1.0)
		var a := SceneArt.rnd(n + 220) * 6.28
		var d := (1.0 - p) * (46.0 + SceneArt.rnd(n + 230) * 46.0)
		px.call(cx + cos(a) * d, mid + sin(a) * d * 1.5, 2, 2, Color(0.77, 0.61, 0.94, p))

## 바위는 언덕 앞뒤 사이에서 솟으므로 구조물 겹이 그릴 때 끼워 넣는다.
func draw_rock(on: CanvasItem) -> void:
	var k := SceneArt.ease_in_out(SceneArt.seg(t, 10.6, 13.6))
	if k <= 0.0:
		return
	var sh := roundf(sin(t * 60.0) * 2.0) if k < 1.0 else 0.0
	on.draw_texture(SceneArt.tex("r3_rock"), Vector2(ROCK.x + sh, ROCK.y + (1.0 - k) * 150.0).round())
