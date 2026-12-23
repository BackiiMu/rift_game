class_name Dialogue
extends CanvasLayer
## 화면 아래 대사창. 열려 있는 동안 게임이 멈춘다. ↑, Space, X, Enter로 넘긴다.

signal finished

var lines: Array = []
var index := 0
var _name := Label.new()
var _text := Label.new()
var _closing := false

static func open(parent: Node, what: Array) -> Dialogue:
	var box := Dialogue.new()
	box.lines = what
	parent.add_child(box)
	return box

func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	var panel := Panel.new()
	panel.position = Vector2(30, 196)
	panel.size = Vector2(420, 62)
	var look := StyleBoxFlat.new()
	look.bg_color = Color(0.04, 0.03, 0.07, 0.93)
	look.border_color = Color(0.45, 0.38, 0.65)
	look.set_border_width_all(1)
	panel.add_theme_stylebox_override("panel", look)
	add_child(panel)
	for label: Label in [_name, _text]:
		label.add_theme_font_size_override("font_size", 11)
		panel.add_child(label)
	_name.position = Vector2(10, 6)
	_name.add_theme_color_override("font_color", Color(1.0, 0.72, 0.4))
	_text.position = Vector2(10, 22)
	_text.size = Vector2(400, 36)
	_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	get_tree().paused = true
	_show()

func _show() -> void:
	_name.text = lines[index][0]
	_text.text = lines[index][1]

func _unhandled_input(event: InputEvent) -> void:
	if _closing or event.is_echo():
		return
	for action in ["interact", "jump", "attack", "restart"]:
		if event.is_action_pressed(action):
			get_viewport().set_input_as_handled()
			advance()
			return

func advance() -> void:
	index += 1
	if index < lines.size():
		_show()
		return
	_closing = true
	visible = false
	# 마지막에 누른 키가 점프나 공격으로 이어지지 않게 두 프레임 뒤에 푼다.
	await get_tree().physics_frame
	await get_tree().physics_frame
	get_tree().paused = false
	finished.emit()
	queue_free()
