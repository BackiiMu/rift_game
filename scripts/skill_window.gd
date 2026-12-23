extends CanvasLayer
## 스킬창(K). HTML 프로토타입(game/game.js)의 동작을 옮겼다.
## 카드를 고르고 슬롯을 누르거나 키를 누른다. 끌어 놓기, 더블클릭 자동 배치, 우클릭 해제도 된다.

const ROWS := [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]
const TABS := [["all", "전체"], ["basic", "기본공격"], ["skill", "스킬"]]
const KEYCODES := [KEY_Q, KEY_W, KEY_E, KEY_R, KEY_A, KEY_S, KEY_D, KEY_F, KEY_Z, KEY_X]
const GOLD := Color(1.0, 0.72, 0.3)
const LINE := Color(0.29, 0.25, 0.44)

var player: Player
var tab := "all"
var selected := ""
var hovered := ""
var _root := Control.new()
var _content: Control
var _preview := AnimatedSprite2D.new()
var _info: Label
var _time := 0.0
var _shown := ""

func _ready() -> void:
	layer = 9
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	_root.size = Vector2(480, 270)
	add_child(_root)

func _input(event: InputEvent) -> void:
	if event.is_action_pressed("skill_window") and (visible or not get_tree().paused):
		toggle()
		get_viewport().set_input_as_handled()
		return
	if not visible:
		return
	if event.is_action_pressed("ui_cancel"):
		toggle()
		get_viewport().set_input_as_handled()
	elif event is InputEventKey and event.pressed and not event.echo and selected != "":
		var slot := KEYCODES.find(event.physical_keycode)
		if slot >= 0:
			Story.assign(slot, selected)
			selected = ""
			_rebuild.call_deferred()
			get_viewport().set_input_as_handled()

func toggle() -> void:
	visible = not visible
	get_tree().paused = visible
	selected = ""
	hovered = ""
	if visible:
		_rebuild()

func _box(color: Color, border: Color, width := 1) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = color
	box.border_color = border
	box.set_border_width_all(width)
	box.set_corner_radius_all(3)
	return box

func _label(text: String, at: Vector2, size := 9, color := Color.WHITE) -> Label:
	var label := Label.new()
	label.text = text
	label.position = at
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", color)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_content.add_child(label)
	return label

func _button(text: String, area: Rect2, border := LINE, fill := Color(0.1, 0.08, 0.16)) -> Button:
	var button := Button.new()
	button.position = area.position
	button.size = area.size
	button.focus_mode = Control.FOCUS_NONE
	button.add_theme_stylebox_override("normal", _box(fill, border))
	button.add_theme_stylebox_override("pressed", _box(fill, GOLD))
	button.add_theme_stylebox_override("hover", _box(fill.lightened(0.08), GOLD))
	_content.add_child(button)
	# 글자를 버튼 text로 넣으면 최소 크기가 늘어나 칸이 겹친다. 라벨을 얹는다.
	var label := Label.new()
	label.text = text
	label.add_theme_font_size_override("font_size", 8)
	label.add_theme_constant_override("line_spacing", -3)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	button.add_child(label)
	label.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return button

func _rebuild() -> void:
	if _content != null:
		_content.queue_free()
	_content = Control.new()
	_content.size = _root.size
	_root.add_child(_content)

	var back := Panel.new()
	back.position = Vector2(6, 6)
	back.size = Vector2(468, 258)
	back.add_theme_stylebox_override("panel", _box(Color(0.07, 0.055, 0.12, 0.97), LINE, 2))
	_content.add_child(back)
	_label("스킬창 · 읽어낸 기술 %d/%d" % [Story.owned().size(), Skills.DATA.size()], Vector2(16, 12), 12)
	_button("기본 배치", Rect2(352, 12, 58, 17)).pressed.connect(func() -> void:
		Story.reset_slots()
		selected = ""
		_rebuild.call_deferred())
	_button("닫기 (K)", Rect2(414, 12, 52, 17)).pressed.connect(toggle)
	_build_cards()
	_build_right()

func _build_cards() -> void:
	for i in TABS.size():
		var id: String = TABS[i][0]
		var button := _button(TABS[i][1], Rect2(16 + i * 58, 34, 55, 16), GOLD if tab == id else LINE)
		button.pressed.connect(func() -> void:
			tab = id
			_rebuild.call_deferred())
	var n := 0
	for id: String in Skills.DATA:
		if tab != "all" and (tab == "basic") != Skills.DATA[id].has("basic"):
			continue
		_card(id, Rect2(16 + (n % 2) * 114, 54 + (n / 2) * 34, 110, 32))
		n += 1
	_label("고른 뒤 슬롯 클릭 또는 키 입력\n더블클릭: 자동 배치 · 우클릭: 비우기", Vector2(16, 228), 8, Color(0.6, 0.56, 0.72))

func _card(id: String, area: Rect2) -> void:
	var data: Dictionary = Skills.DATA[id]
	if not Story.owned().has(id):
		var locked := _button("???\n잠김", area)
		locked.disabled = true
		locked.add_theme_stylebox_override("disabled", _box(Color(0.08, 0.07, 0.11), Color(0.2, 0.18, 0.28)))
		return
	var slot := Story.slots.find(id)
	var card := _button("%s\n%s" % [data.name, data.tag], area, GOLD if selected == id else LINE,
		Color(0.17, 0.13, 0.25) if selected == id else Color(0.1, 0.08, 0.16))
	if slot >= 0:
		_label(Skills.KEY_LABELS[slot], area.position + Vector2(area.size.x - 12, 1), 9, GOLD)
	card.mouse_entered.connect(func() -> void: hovered = id)
	card.mouse_exited.connect(func() -> void: hovered = "")
	card.pressed.connect(func() -> void:
		selected = "" if selected == id else id
		_rebuild.call_deferred())
	card.gui_input.connect(func(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.pressed and event.double_click:
			Story.auto_assign(id)
			selected = ""
			_rebuild.call_deferred())
	card.set_drag_forwarding(_drag.bind({"skill": id}, data.name), Callable(), Callable())

func _build_right() -> void:
	var stage := ColorRect.new()
	stage.position = Vector2(250, 34)
	stage.size = Vector2(216, 84)
	stage.color = Color(0.16, 0.13, 0.25)
	stage.clip_contents = true
	stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_content.add_child(stage)
	var ground := ColorRect.new()
	ground.position = Vector2(0, 72)
	ground.size = Vector2(216, 12)
	ground.color = Color(0.1, 0.08, 0.17)
	stage.add_child(ground)
	_preview = AnimatedSprite2D.new()
	_preview.sprite_frames = player.sprite.sprite_frames
	_preview.centered = false
	_preview.offset = player.sprite.offset
	_preview.position = Vector2(100, 72)
	stage.add_child(_preview)
	_shown = ""

	_info = _label("", Vector2(250, 121), 9)
	_info.size = Vector2(216, 30)

	_label("X 키의 기술", Vector2(250, 153), 9, GOLD)
	var basics := Story.owned()
	var current: String = Story.slots[9]
	_label(Skills.DATA[current].name if current != "" else "(비어 있음)", Vector2(354, 153), 9)
	for step: Array in [[-1, "◀", 328], [1, "▶", 440]]:
		_button(step[1], Rect2(step[2], 153, 20, 15)).pressed.connect(func() -> void:
			var at := basics.find(current)
			var next: int = 0 if at < 0 else posmod(at + step[0], basics.size())
			Story.assign(9, basics[next])
			_rebuild.call_deferred())

	for r in ROWS.size():
		for c in ROWS[r].size():
			_slot(ROWS[r][c], Rect2(250 + r * 9 + c * 49, 172 + r * 29, 46, 27))

func _slot(i: int, area: Rect2) -> void:
	var id: String = Story.slots[i]
	var border := Color(0.75, 0.48, 0.16) if i == 9 else (Color(0.54, 0.47, 0.85) if selected != "" else LINE)
	var button := _button("\n" + (Skills.DATA[id].short if id != "" else "—"), area, border)
	_label(Skills.KEY_LABELS[i], area.position + Vector2(3, -1), 9, GOLD)
	button.mouse_entered.connect(func() -> void: hovered = id)
	button.mouse_exited.connect(func() -> void: hovered = "")
	button.pressed.connect(func() -> void:
		if selected != "":
			Story.assign(i, selected)
			selected = ""
		else:
			selected = id
		_rebuild.call_deferred())
	button.gui_input.connect(func(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_RIGHT:
			Story.slots[i] = ""
			_rebuild.call_deferred())
	button.set_drag_forwarding(
		_drag.bind({"slot": i}, Skills.DATA[id].name) if id != "" else Callable(),
		func(_at: Vector2, data: Variant) -> bool: return data is Dictionary,
		func(_at: Vector2, data: Variant) -> void:
			if data.has("skill"):
				Story.assign(i, data.skill)
			else:
				Story.swap(i, data.slot)
			selected = ""
			_rebuild.call_deferred())

func _drag(_at: Vector2, data: Dictionary, text: String) -> Dictionary:
	var ghost := Label.new()
	ghost.text = text
	ghost.add_theme_font_size_override("font_size", 9)
	_root.set_drag_preview(ghost)
	return data

## 가리키는 것, 고른 것, 기본공격 순으로 미리보기를 고른다.
func _process(delta: float) -> void:
	if not visible or _info == null:
		return
	var id := hovered if hovered != "" else (selected if selected != "" else Story.slots[9])
	if id == "":
		id = "punch"
	var data: Dictionary = Skills.DATA[id]
	if id != _shown:
		_shown = id
		_time = 0.0
		_preview.animation = id
		var slot := Story.slots.find(id)
		_info.text = "%s · %s\n쿨타임 %s초%s" % [data.name, data.desc, str(data.cooldown), "  ·  배치 " + Skills.KEY_LABELS[slot] if slot >= 0 else ""]
		_info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_time += delta
	var count := _preview.sprite_frames.get_frame_count(id)
	var length: float = count / data.fps + 0.6
	_preview.frame = mini(int(fmod(_time, length) * data.fps), count - 1)
