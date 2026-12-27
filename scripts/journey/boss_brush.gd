class_name BossBrush
## 매 순간 다시 그리는 천, 띠, 팔 다발. 보스 시안의 drape, band, rope를 옮긴 것.

const INK := Color("#160a10")
const WINE := [Color("#1d0810"), Color("#33101a"), Color("#4a1622"), Color("#621f2d"), Color("#7a2d3b")]
const BONE := [Color("#4f3f3c"), Color("#77655a"), Color("#9c8774"), Color("#bda791"), Color("#d8c6ac")]

## 세로줄로 짠 천 조각. 아랫단은 찢어지고 바람에 흔들린다.
static func drape(on: CanvasItem, pts: Array, lengths: Array, ramp: Array, t: float, sway: float, key: float) -> void:
	var x0: float = pts[0].x
	var x1: float = pts[pts.size() - 1].x
	var x := floorf(x0)
	while x <= x1:
		var i := 0
		while i < pts.size() - 2 and x > pts[i + 1].x:
			i += 1
		var span: float = pts[i + 1].x - pts[i].x
		var top := lerpf(pts[i].y, pts[i + 1].y, clampf((x - pts[i].x) / (span if span != 0.0 else 1.0), 0.0, 1.0))
		var li := (x - x0) / maxf(1.0, x1 - x0) * (lengths.size() - 1)
		var j := clampi(floori(li), 0, lengths.size() - 2)
		var strip := floorf((x - x0 + key * 3.0) / 5.0)
		var edge := absf(fmod(x - x0 + key * 3.0, 5.0) - 2.0)
		var tear := pow(sin(strip * 2.3 + key) * 0.5 + 0.5, 2.0)
		var length := lerpf(lengths[j], lengths[j + 1], li - j) * (0.82 + tear * 0.34) - edge * 2.2
		var fold := sin((x - x0) * 0.62 + key + sin((x - x0) * 0.21) * 2.0)
		for part in 4:
			var a := length * part / 4.0
			var b := length * (part + 1) / 4.0
			var off := roundf(sin(t * 1.7 + x * 0.08 + part * 0.7 + key) * sway * (part / 3.0))
			var v := clampi(roundi(2.0 + fold * 1.6 - (0.7 if part == 3 else 0.0)), 0, 4)
			on.draw_rect(Rect2(x + off, roundf(top + a), 1, ceilf(b - a) + 1), ramp[v])
		on.draw_rect(Rect2(x, roundf(top) - 1, 1, 1), INK)
		on.draw_rect(Rect2(x, roundf(top), 1, 2), ramp[4])
		x += 1.0

static func curve(a: Vector2, b: Vector2, c: Vector2, t: float) -> Vector2:
	return a.lerp(b, t).lerp(b.lerp(c, t), t)

## 몸을 휘감는 띠: 곡선을 따라 결이 다른 가닥을 겹친다.
static func band(on: CanvasItem, a: Vector2, b: Vector2, c: Vector2, width: float, ramp: Array, key: float) -> void:
	var points := PackedVector2Array()
	for i in 15:
		points.append(curve(a, b, c, i / 14.0))
	var half := width / 2.0
	var shades := [-1, 4, 3, 2, 3, 1]
	var step := width / shades.size()
	for k in shades.size():
		var line := points.duplicate()
		for i in line.size():
			var t := i / 14.0
			var swell := 0.8 + 0.3 * sin(t * 9.0 + key)
			line[i].y += (-half + step * (k + 0.5)) * swell + sin(t * 14.0 + key + k) * 0.8
		on.draw_polyline(line, INK if shades[k] < 0 else ramp[shades[k]], step + 0.8)

static func emblem(on: CanvasItem, at: Vector2, s: float, color: Color) -> void:
	on.draw_rect(Rect2(at.x, at.y - s * 2, 2, s * 5), color)
	on.draw_rect(Rect2(at.x - roundf(s * 1.5), at.y, s * 3 + 2, 2), color)
	on.draw_arc(at + Vector2(1, 1), s, 0.0, TAU, 24, color, 1.0)

## 다발을 곡선을 따라 2px씩 이어 그린다.
static func rope(on: CanvasItem, tile: Texture2D, a: Vector2, b: Vector2, c: Vector2, w0: float, w1: float) -> void:
	var travelled := 0.0
	var prev := a
	var n := ceili((a.distance_to(b) + b.distance_to(c)) / 2.0)
	var h := tile.get_height()
	for i in range(1, n + 1):
		var p := curve(a, b, c, i / float(n))
		var d := p - prev
		var thick := lerpf(w0, w1, i / float(n))
		on.draw_set_transform(prev, d.angle())
		on.draw_texture_rect_region(tile, Rect2(0, -h * thick / 2.0, d.length() + 1, h * thick),
			Rect2(floorf(fmod(travelled, tile.get_width() - 3.0)), 0, 3, h))
		travelled += d.length()
		prev = p
	on.draw_set_transform(Vector2.ZERO)
