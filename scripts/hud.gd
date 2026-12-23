class_name Hud
extends CanvasLayer
## 체력, 조각, 방 이름, 지도, 알림. 게임을 멈추지 않는다.

var player: Player
var boss: Mutant
var _draw := Control.new()
var _title := Label.new()
var _toast := Label.new()
var _toast_time := 0.0

func _ready() -> void:
	add_child(_draw)
	_draw.draw.connect(_on_draw)
	for label: Label in [_title, _toast]:
		label.add_theme_font_size_override("font_size", 10)
		label.add_theme_constant_override("outline_size", 3)
		label.add_theme_color_override("font_outline_color", Color.BLACK)
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.size = Vector2(480, 16)
		add_child(label)
	_title.position = Vector2(0, 6)
	_toast.position = Vector2(0, 40)

func title(text: String) -> void:
	_title.text = text

func toast(text: String) -> void:
	_toast.text = text
	_toast_time = 2.6

func _process(delta: float) -> void:
	_toast_time -= delta
	_toast.modulate.a = clampf(_toast_time, 0.0, 1.0)
	_draw.queue_redraw()

func _on_draw() -> void:
	var font := ThemeDB.fallback_font
	_draw.draw_rect(Rect2(6, 6, 100, 8), Color(0.16, 0.1, 0.14))
	_draw.draw_rect(Rect2(6, 6, 100.0 * player.health / player.max_health, 8), Color(0.85, 0.24, 0.33))
	_draw.draw_string(font, Vector2(8, 24), "%d / %d   조각 %d" % [player.health, player.max_health, Run.coins], HORIZONTAL_ALIGNMENT_LEFT, -1, 8)
	var colors := {"start": Color("#5ab87a"), "combat": Color("#8a8aa8"), "hazard": Color("#d87a3a"), "elite": Color("#e0405a"),
		"memory": Color("#4aa8e8"), "shop": Color("#e8c14a"), "rest": Color("#6ae0c0"), "boss": Color("#ff2a55")}
	for i in Run.rooms.size():
		var r: Dictionary = Run.rooms[i]
		var at := Vector2(372 + r.gx * 12, 8 + r.gy * 9)
		for to: int in r.exits:
			var n: Dictionary = Run.rooms[to]
			_draw.draw_line(at + Vector2(4, 3), Vector2(372 + n.gx * 12 + 4, 8 + n.gy * 9 + 3), Color("#4a4070"), 1.0)
		_draw.draw_rect(Rect2(at, Vector2(8, 6)), colors[r.type] if r.visited or r.type == "boss" else Color("#3a3450"))
		if i == Run.at:
			_draw.draw_rect(Rect2(at - Vector2(1, 1), Vector2(10, 8)), Color.WHITE, false, 1.0)
	if is_instance_valid(boss) and boss.health > 0:
		_draw.draw_rect(Rect2(120, 24, 240, 6), Color(0.1, 0.05, 0.08))
		_draw.draw_rect(Rect2(120, 24, 240.0 * boss.health / boss.max_health, 6), Color("#ff2a55"))
