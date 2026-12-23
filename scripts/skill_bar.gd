extends CanvasLayer
## 화면 아래 기술 칸. 읽어낸 기술만 보인다.

var player: Player
var _row := HBoxContainer.new()
var _shown := ""

func _ready() -> void:
	_row.position = Vector2(6, 250)
	_row.add_theme_constant_override("separation", 3)
	add_child(_row)

func _process(_delta: float) -> void:
	var shown := str(Story.slots)
	if shown != _shown:
		_shown = shown
		for child in _row.get_children():
			child.queue_free()
		for i in Story.slots.size():
			var id: String = Story.slots[i]
			if id == "":
				continue
			var slot := Label.new()
			slot.text = " %s %s " % [Skills.KEY_LABELS[i], Skills.DATA[id].short]
			slot.set_meta("id", id)
			slot.add_theme_font_size_override("font_size", 9)
			var look := StyleBoxFlat.new()
			look.bg_color = Color(0.06, 0.05, 0.11, 0.85)
			look.border_color = Color(0.35, 0.55, 0.85)
			look.set_border_width_all(1)
			slot.add_theme_stylebox_override("normal", look)
			_row.add_child(slot)
		var hint := Label.new()
		hint.text = " K 스킬창"
		hint.add_theme_font_size_override("font_size", 8)
		hint.modulate.a = 0.6
		_row.add_child(hint)
	for slot in _row.get_children():
		slot.modulate.a = 0.4 if slot.has_meta("id") and player.cooldown_of(slot.get_meta("id")) > 0.0 else (1.0 if slot.has_meta("id") else 0.6)
