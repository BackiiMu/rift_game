class_name Station
extends Node2D
## ↑로 쓰는 것: 좌판, 샘, 모닥불, 상자.

var text := ""
var price := 0
var act: Callable
var player: Player
var art: Texture2D
var used := false
var _label := Label.new()

func _ready() -> void:
	_label.add_theme_font_size_override("font_size", 7)
	_label.add_theme_constant_override("outline_size", 2)
	_label.add_theme_color_override("font_outline_color", Color.BLACK)
	_label.position = Vector2(-60, -46)
	_label.size = Vector2(120, 12)
	_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(_label)

func _near() -> bool:
	return not used and absf(player.position.x - position.x) < 13.0 and absf(player.position.y - position.y) < 24.0

func _process(_delta: float) -> void:
	_label.visible = _near()
	_label.text = "↑ %s%s" % [text, "  (조각 %d)" % price if price > 0 else ""]
	queue_redraw()

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("interact") and _near():
		get_viewport().set_input_as_handled()
		if Run.coins < price:
			return
		Run.coins -= price
		used = true
		act.call()

func _draw() -> void:
	if used:
		return
	if art != null:
		draw_texture_rect(art, Rect2(-9, -18, 18, 18), false)
		return
	var glow := 0.5 + 0.2 * sin(Time.get_ticks_msec() * 0.006 + position.x)
	var color := Color(0.4, 0.75, 1.0, glow) if price == 0 else Color(1.0, 0.8, 0.35, glow)
	draw_circle(Vector2(0, -7), 4.0, color)
	draw_rect(Rect2(-6, -3, 12, 3), Color("#4a3c6a"))
