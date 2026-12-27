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

static var _art := {}

static func tex(id: String) -> Texture2D:
	if not _art.has(id):
		_art[id] = load("res://assets/ui/%s.png" % id)
	return _art[id]

static func rect(on: CanvasItem, x: float, y: float, w: float, h: float, color: Color) -> void:
	on.draw_rect(Rect2(x, y, w, h), color)

static func icon(on: CanvasItem, id: String, center: Vector2, size: int) -> void:
	on.draw_texture(tex("ic_%s%d" % [id, size]), (center - Vector2(size, size) / 2.0).round())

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
