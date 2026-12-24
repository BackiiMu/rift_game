extends CanvasLayer

var held := {}
var zones := {}
var root := Control.new()

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 20
	if not OS.has_feature("web") or not DisplayServer.is_touchscreen_available():
		return
	InputSetup.register()
	add_child(root)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_button("move_left", "<", Vector2(8, 196))
	_button("move_right", ">", Vector2(66, 196))
	_button("move_down", "v", Vector2(37, 228))
	_button("interact", "^", Vector2(37, 164))
	_button("attack", "ATK", Vector2(368, 210))
	_button("jump", "JUMP", Vector2(424, 210))
	_button("dash", "DASH", Vector2(424, 174))
	_button("restart", "OK", Vector2(424, 8))
	_button("skill_window", "SK", Vector2(8, 8))
	for i in range(9):
		_button("skill%d" % (i + 1), str(i + 1), Vector2(65 + i * 38, 8), Vector2(35, 28))

func _button(action: String, title: String, pos: Vector2, extent := Vector2(52, 32)) -> void:
	var panel := Panel.new()
	panel.position = pos
	panel.size = extent
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.12, 0.12, 0.18, 0.55)
	style.border_color = Color(0.8, 0.8, 0.9, 0.7)
	style.set_border_width_all(1)
	style.set_corner_radius_all(6)
	panel.add_theme_stylebox_override("panel", style)
	root.add_child(panel)
	var label := Label.new()
	label.text = title
	label.size = extent
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.add_theme_font_size_override("font_size", 12)
	panel.add_child(label)
	zones[action] = Rect2(pos, extent)

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			for action: String in zones:
				if zones[action].has_point(event.position):
					held[event.index] = action
					_send(action, true)
					get_viewport().set_input_as_handled()
					break
		elif held.has(event.index):
			var action: String = held[event.index]
			held.erase(event.index)
			if not held.values().has(action):
				_send(action, false)
			get_viewport().set_input_as_handled()

func _send(action: String, pressed: bool) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = pressed
	event.strength = 1.0 if pressed else 0.0
	Input.parse_input_event(event)

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		for action in held.values():
			_send(action, false)
		held.clear()
