class_name SkillUi
## 스킬창과 단축키 바가 함께 쓰는 그림. 좌표는 시안(skill_ui_remake.html)의 640×360이다.

const SCALE := 0.75 # 640×360 → 480×270
const BONE := Color("#ded6cc")
const ASH := Color("#8f8794")
const FAINT := Color("#5c5563")
const BLOOD := Color("#a8303c")
const DRIP := Color("#6e1622")
const DARK := Color("#07050a")
const BAR_X := 150.0
const WEAPON_ICONS := ["axe", "bow", "glaive", "great", "hammer", "punch", "rise", "short", "spear", "sword"]

static var _art := {}

static func tex(id: String) -> Texture2D:
	if not _art.has(id):
		_art[id] = load("res://assets/ui/%s.png" % id)
	return _art[id]

static func rect(on: CanvasItem, x: float, y: float, w: float, h: float, color: Color) -> void:
	on.draw_rect(Rect2(x, y, w, h), color)

static func icon(on: CanvasItem, id: String, center: Vector2, size: int) -> void:
	var art: String = id
	if PracticeMoves.DATA.has(id):
		var data: Dictionary = PracticeMoves.DATA[id]
		art = data.get("icon", data.get("weapon", ""))
	if art in WEAPON_ICONS:
		on.draw_texture(tex("ic_%s%d" % [art, size]), (center - Vector2(size, size) / 2.0).round())
		if id != art and not Skills.is_basic(id):
			var mark := center + Vector2(size * 0.28, size * 0.28)
			var style: String = PracticeMoves.DATA[id].get("hold", "")
			var tint := Color("#a7ddff")
			match style:
				"charge":
					on.draw_line(mark - Vector2(4, 0), mark + Vector2(3, 0), tint, 2.0)
					on.draw_line(mark - Vector2(2, 3), mark + Vector2(3, 0), tint, 1.0)
				"repeat":
					on.draw_arc(mark, 3.4, -1.0, 4.8, 9, tint, 1.2)
				_:
					on.draw_colored_polygon(PackedVector2Array([mark + Vector2(0, -4), mark + Vector2(3, 0), mark + Vector2(0, 4), mark - Vector2(3, 0)]), tint)
	else:
		_practice_icon(on, art, center, size * 0.31)

static func _practice_icon(on: CanvasItem, art: String, at: Vector2, r: float) -> void:
	var blue := Color("#9fd4ff")
	var edge := Color("#4d7fd0")
	match art:
		"chain":
			for i in 4:
				var center := at + Vector2(0.51 * i - 0.76, 0.85 - i * 0.36) * r
				on.draw_arc(center, r * 0.29, 0.0, TAU, 9, edge if i % 2 == 0 else blue, 1.5)
			on.draw_arc(at + Vector2(0.37, -0.60) * r, r * 0.63, -2.9, 0.72, 14, blue, 2.3)
		"mixed":
			for i in 3:
				var d := Vector2.from_angle(-1.62 + (i - 1) * 0.63)
				on.draw_line(at - d * r * 0.62, at + d * r * 1.14, edge, 3)
				on.draw_line(at - d * r * 0.21, at + d * r, blue, 1)
			on.draw_circle(at, r * 0.25, Color("#d7f1ff"))
		"hole":
			on.draw_circle(at, r, Color("#191024"))
			for i in 3:
				on.draw_arc(at, r * (0.48 + i * 0.24), i * 2.4, i * 2.4 + 4.5, 16, Color("#b178dc"), 1.5)
		"bloom":
			for i in 5:
				on.draw_circle(at + Vector2.from_angle(i * TAU / 5.0) * r * 0.53, r * 0.38, Color("#e99bc8"))
			on.draw_line(at - Vector2(r, -r * 0.53), at + Vector2(r, -r * 0.53), blue, 1.5)
		"grave":
			on.draw_circle(at - Vector2(0, r * 0.22), r * 0.70, Color("#bf7291"))
			on.draw_rect(Rect2(at - Vector2(r * 0.43, 0), Vector2(r * 0.86, r * 0.83)), Color("#bf7291"))
			for side: float in [-1, 1]:
				on.draw_circle(at + Vector2(side * r * 0.29, -r * 0.18), r * 0.15, DARK)
		"lightning":
			on.draw_polyline(PackedVector2Array([at + Vector2(r * 0.35, -r), at + Vector2(-r * 0.54, 0), at + Vector2(r * 0.35, 0), at + Vector2(-r * 0.42, r)]), blue, 2.5)
		"ice":
			on.draw_colored_polygon(PackedVector2Array([at - Vector2(0, r), at + Vector2(r * 0.52, 0), at + Vector2(0, r), at - Vector2(r * 0.52, 0)]), blue)
			on.draw_line(at - Vector2(0, r), at + Vector2(0, r), edge, 1)
		"fire", "blood":
			var tint := Color("#ec8b45") if art == "fire" else Color("#cb4e66")
			on.draw_colored_polygon(PackedVector2Array([at - Vector2(0, r), at + Vector2(r * 0.62, r * 0.14), at + Vector2(0, r), at + Vector2(-r * 0.62, r * 0.14)]), tint)
			on.draw_circle(at + Vector2(0, r * 0.36), r * 0.29, Color("#ffd6ad"))

static func slot_area(i: int) -> Rect2:
	return Rect2(461, 314, 32, 32) if i == Skills.BASIC_SLOT else Rect2(BAR_X + i * 30, 318, 26, 26)

## 칸: 검은 홈 + 귀퉁이가 깨진 가는 테두리. 고른 칸은 아래로 피가 흐른다.
static func socket(on: CanvasItem, area: Rect2, id: String, size: int, time: float, selected := false, blink := false) -> void:
	var x := area.position.x
	var y := area.position.y
	var s := area.size.x
	rect(on, x + 1, y, s - 2, s, DARK)
	rect(on, x, y + 1, s, s - 2, DARK)
	rect(on, x + 2, y + 2, s - 4, s - 4, Color(0.133, 0.114, 0.165, 0.92))
	rect(on, x + 2, y + 2, s - 4, 1, Color("#050408"))
	rect(on, x + 2, y + 2, 1, s - 4, Color("#050408"))
	var edge := BONE if selected else Color("#4b4453")
	for r: Rect2 in [Rect2(3, 1, s - 6, 1), Rect2(3, s - 2, s - 6, 1), Rect2(1, 3, 1, s - 6), Rect2(s - 2, 3, 1, s - 6),
			Rect2(2, 2, 1, 1), Rect2(s - 3, 2, 1, 1), Rect2(2, s - 3, 1, 1), Rect2(s - 3, s - 3, 1, 1)]:
		rect(on, x + r.position.x, y + r.position.y, r.size.x, r.size.y, edge)
	if id != "":
		icon(on, id, area.get_center(), size)
	if selected:
		for d: Array in [[0.24, 7.0], [0.55, 12.0], [0.8, 5.0]]:
			var px: float = x + roundf(s * d[0])
			var length := roundf(d[1] * (0.7 + 0.3 * sin(time * 2.0 + d[0] * 9.0)))
			rect(on, px, y + s - 2, 2, length, DRIP)
			rect(on, px, y + s - 2 + length - 1, 2, 2, BLOOD)
		var fall := fposmod(time * 0.6, 1.0)
		rect(on, x + roundf(s * 0.55), y + s + 12 + roundf(fall * fall * 14.0), 2, 2, Color(BLOOD, 1.0 - fall))
		rect(on, x + 3, y - 2, s - 6, 1, BLOOD)
	if blink and sin(time * 10.0) > 0.0:
		on.draw_rect(area.grow(-0.5), BONE, false, 1.0)

## 가운데 정렬(align 0.5) 또는 왼쪽 정렬(0) 글자. y는 글자의 가운데 높이.
static func say(on: CanvasItem, text: String, at: Vector2, size: float, color: Color, align := 0.5) -> void:
	var font: Font = preload("res://assets/fonts/NanumMyeongjo-Bold.ttf")
	var px := roundi(size * 4.0)
	var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x
	var origin := Vector2(-width * align, (font.get_ascent(px) - font.get_descent(px)) / 2.0)
	on.draw_set_transform(at * SCALE, 0.0, Vector2.ONE * SCALE / 4.0)
	on.draw_string(font, origin + Vector2(4, 4), text, HORIZONTAL_ALIGNMENT_LEFT, -1, px, Color(DARK, color.a))
	on.draw_string(font, origin, text, HORIZONTAL_ALIGNMENT_LEFT, -1, px, color)
	on.draw_set_transform(Vector2.ZERO)

## 그림(도트, nearest)과 글자(linear) 두 겹을 만든다.
static func layers(parent: Node, art: Callable, words: Callable) -> Array:
	var picture := Node2D.new()
	picture.scale = Vector2.ONE * SCALE
	picture.draw.connect(art.bind(picture))
	parent.add_child(picture)
	var text := Node2D.new()
	text.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	text.draw.connect(words.bind(text))
	parent.add_child(text)
	return [picture, text]
