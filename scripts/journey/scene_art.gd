class_name SceneArt
## pixel_map_drawn에서 가져온 그림과 배치. 원본은 836×470 화면 기준이라
## 게임(480×270)에서는 S배로 줄여 그린다. 원본 좌표 = "그림 좌표".

const S := 480.0 / 836.0
const VIEW := Vector2(836, 470)

static var _data := {}
static var _textures := {}

static func data() -> Dictionary:
	if _data.is_empty():
		_data = JSON.parse_string(FileAccess.get_file_as_string("res://data/scenes.json"))
	return _data

static func tex(id: String) -> Texture2D:
	if not _textures.has(id):
		_textures[id] = load("res://assets/scenes/%s.png" % id)
	return _textures[id]

static func rnd(i: float) -> float:
	var v := sin(i * 127.1 + 311.7) * 43758.5453
	return v - floorf(v)

static func seg(t: float, a: float, b: float) -> float:
	return clampf((t - a) / (b - a), 0.0, 1.0)

static func ease_in_out(v: float) -> float:
	return v * v * (3.0 - 2.0 * v)

static func glow(on: CanvasItem, at: Vector2, radius: float, color: Color) -> void:
	for i in 8:
		on.draw_circle(at, radius * (1.0 - i / 8.0), Color(color, color.a / 8.0))
