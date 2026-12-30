extends CanvasLayer
## 스킬창(K). 모양과 조작은 Character_editor/game/skill_ui_remake.html 시안을 따른다.
## 적이 있으면 열리지 않는다. 안내 창도 띄우지 않는다.

const TABS := [["passive", "패시브", 40.0, 40.0], ["basic", "기본 공격", 98.0, 58.0], ["skill", "스킬 공격", 176.0, 58.0]]
const CELLS := 12
const PREV_PAGE := Rect2(40, 275, 48, 23)
const NEXT_PAGE := Rect2(203, 275, 48, 23)

var player: Player
var tab := 2
var cursor := 0
var page := 0
var registering := false
var _drag := {}
var _mouse := Vector2.ZERO
var _time := 0.0
var _nodes: Array = []

func _ready() -> void:
	layer = 9
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	_nodes = SkillUi.layers(self, _draw_art, _draw_words)

func _process(delta: float) -> void:
	_time += delta
	if visible:
		for node: Node2D in _nodes:
			node.queue_redraw()

func tab_id() -> String:
	return TABS[tab][0]

## 지금 탭에 보이는 기술(읽어낸 것만)
func items() -> Array:
	if tab_id() == "passive":
		return [] # 패시브는 다음에 추가
	return Story.owned().filter(func(id: String) -> bool: return Skills.is_basic(id) == (tab_id() == "basic"))

func page_count() -> int:
	return maxi(1, ceili(items().size() / float(CELLS)))

func page_items() -> Array:
	return items().slice(page * CELLS, (page + 1) * CELLS)

func picked() -> String:
	var list := page_items()
	return list[cursor] if cursor < list.size() else ""

func toggle() -> void:
	if not visible:
		# 연출 중이거나 적이 있거나 다른 창이 게임을 멈춘 동안에는 열지 않는다.
		if get_tree().paused or player.process_mode == Node.PROCESS_MODE_DISABLED \
				or not get_tree().get_nodes_in_group("mutants").is_empty():
			return
	visible = not visible
	page = mini(page, page_count() - 1)
	get_tree().paused = visible
	registering = false
	_drag = {}

func select(i: int) -> void:
	if i != cursor:
		cursor = i
		registering = false

func set_tab(i: int) -> void:
	tab = posmod(i, TABS.size())
	page = 0
	cursor = 0
	registering = false

func _change_page(delta: int, next_cursor := 0) -> void:
	var next := clampi(page + delta, 0, page_count() - 1)
	if next != page:
		page = next
		cursor = clampi(next_cursor, 0, page_items().size() - 1)
		registering = false

func _assign(slot: int, id: String) -> void:
	Story.assign(slot, id)
	registering = false

func _confirm() -> void:
	var id := picked()
	if id == "":
		return
	if tab_id() == "basic":
		_assign(Skills.BASIC_SLOT, id)
	else:
		registering = not registering

# ── 조작 ───────────────────────────────
func _input(event: InputEvent) -> void:
	if event.is_action_pressed("skill_window"):
		var was := visible
		toggle()
		if was != visible:
			get_viewport().set_input_as_handled()
		return
	if not visible:
		return
	get_viewport().set_input_as_handled()
	if event is InputEventMouse:
		_mouse = event.position / SkillUi.SCALE
		if event is InputEventMouseButton:
			if event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
				_change_page(-1 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1)
			else:
				_click(event)
		return
	if not event.is_pressed() or event.is_echo():
		return
	if event.is_action("ui_cancel"):
		if registering:
			registering = false
		else:
			toggle()
		return
	if event is InputEventJoypadButton and event.button_index in [JOY_BUTTON_LEFT_SHOULDER, JOY_BUTTON_RIGHT_SHOULDER]:
		set_tab(tab + (1 if event.button_index == JOY_BUTTON_RIGHT_SHOULDER else -1))
		return
	var code: int = event.physical_keycode if event is InputEventKey else 0
	if code == KEY_TAB:
		set_tab(tab + (-1 if event.shift_pressed else 1))
	elif code == KEY_PAGEUP or code == KEY_PAGEDOWN:
		_change_page(-1 if code == KEY_PAGEUP else 1)
	elif code == KEY_ENTER or (event is InputEventJoypadButton and event.button_index == JOY_BUTTON_A):
		_confirm()
	elif event.is_action("ui_left"):
		select(clampi(cursor - 1, 0, CELLS - 1))
	elif event.is_action("ui_right"):
		select(clampi(cursor + 1, 0, CELLS - 1))
	elif event.is_action("ui_up"):
		if cursor < 4 and page > 0:
			_change_page(-1, cursor + 8)
		else:
			select(clampi(cursor - 4, 0, CELLS - 1))
	elif event.is_action("ui_down"):
		if cursor >= 8 and page < page_count() - 1:
			_change_page(1, cursor - 8)
		else:
			select(clampi(cursor + 4, 0, CELLS - 1))
	elif picked() != "" and Skills.KEYCODES.has(code):
		_assign(Skills.KEYCODES.find(code), picked()) # 종류가 안 맞는 칸이면 아무 일 없다
	elif (code == KEY_DELETE or code == KEY_BACKSPACE) and tab_id() == "skill":
		var at := Story.slots.find(picked())
		if at >= 0:
			Story.slots[at] = ""

func _grid(i: int) -> Rect2:
	return Rect2(40 + (i % 4) * 56, 98 + (i / 4) * 62, 46, 46)

## 마우스가 가리키는 것: {"kind": tab/item/slot/register, "i"}
func _at(point: Vector2) -> Dictionary:
	for i in TABS.size():
		if Rect2(TABS[i][2] - 4, 52, TABS[i][3], 22).has_point(point):
			return {"kind": "tab", "i": i}
	for i in CELLS:
		if _grid(i).has_point(point):
			return {"kind": "item", "i": i}
	if page_count() > 1:
		if PREV_PAGE.has_point(point):
			return {"kind": "page", "i": -1}
		if NEXT_PAGE.has_point(point):
			return {"kind": "page", "i": 1}
	for i in Skills.KEY_LABELS.size():
		if tab_id() != "passive" and SkillUi.slot_area(i).has_point(point):
			return {"kind": "slot", "i": i}
	if Rect2(469, 228, 120, 17).has_point(point):
		return {"kind": "register"}
	return {}

func _click(event: InputEventMouseButton) -> void:
	var hit := _at(_mouse)
	var kind: String = hit.get("kind", "")
	if event.button_index == MOUSE_BUTTON_RIGHT and event.pressed:
		if kind == "slot" and hit.i != Skills.BASIC_SLOT:
			Story.slots[hit.i] = ""
		return
	if event.button_index != MOUSE_BUTTON_LEFT:
		return
	if not event.pressed:
		if not _drag.is_empty() and kind == "slot":
			_assign(hit.i, _drag.id)
		_drag = {}
		return
	match kind:
		"tab":
			set_tab(hit.i)
		"page":
			_change_page(hit.i)
		"item":
			select(hit.i)
			var id := picked()
			if id == "":
				return
			if event.double_click:
				if tab_id() == "basic":
					_assign(Skills.BASIC_SLOT, id)
				else:
					Story.auto_assign(id)
			else:
				_drag = {"id": id, "from": _mouse}
		"slot":
			var id: String = Story.slots[hit.i]
			if registering and picked() != "":
				_assign(hit.i, picked())
			elif id != "":
				_drag = {"id": id, "from": _mouse}
		"register":
			_confirm()

# ── 그리기 ─────────────────────────────
func _draw_art(on: Node2D) -> void:
	# 맵은 그대로 두고 살짝 어둡게. 왼쪽만 글이 읽히도록 더 누른다.
	var shade := Color(0.031, 0.024, 0.047)
	SkillUi.rect(on, 0, 0, 640, 360, Color(shade, 0.5))
	for x in range(0, 340, 4):
		SkillUi.rect(on, x, 0, 4, 360, Color(shade, 0.62 * minf(1.0, (340 - x) / 120.0)))
	for y in range(280, 360, 4):
		SkillUi.rect(on, 0, y, 640, 4, Color(shade, minf(0.6, (y - 280) / 40.0)))
	var on_tab: Array = TABS[tab]
	SkillUi.rect(on, on_tab[2], 71, on_tab[3] - (6 if tab else 8), 2, SkillUi.BLOOD)
	SkillUi.rect(on, on_tab[2] + 6, 73, 2, 4, SkillUi.DRIP)
	on.draw_texture(SkillUi.tex("thorn"), Vector2(32, 75))
	var list := page_items()
	for i in CELLS:
		var id: String = list[i] if i < list.size() else ""
		var area := _grid(i)
		SkillUi.socket(on, area, id, 36, _time, i == cursor)
		if id != "" and Story.slots.has(id):
			SkillUi.rect(on, area.position.x + 33, area.position.y - 4, 16, 13, SkillUi.DARK)
			SkillUi.rect(on, area.position.x + 34, area.position.y - 3, 14, 11, SkillUi.DRIP)
	on.draw_texture(SkillUi.tex("banner"), Vector2(432, 0))
	SkillUi.socket(on, Rect2(495, 36, 68, 68), "", 48, _time)
	if picked() != "":
		SkillUi.icon(on, picked(), Vector2(529 + roundf(sin(_time * 0.9)), 70), 48)
		on.draw_texture(SkillUi.tex("thorn_s"), Vector2(464, 147))
	if not _drag.is_empty() and _mouse.distance_to(_drag.from) > 4.0:
		SkillUi.icon(on, _drag.id, _mouse, 36)

func _draw_words(on: Node2D) -> void:
	SkillUi.say(on, "기술", Vector2(40, 32), 21, SkillUi.BONE, 0.0)
	for i in TABS.size():
		SkillUi.say(on, TABS[i][1], Vector2(TABS[i][2], 62), 10, SkillUi.BONE if i == tab else SkillUi.FAINT, 0.0)
	var list := page_items()
	for i in list.size():
		var at := Story.slots.find(list[i])
		if at >= 0:
			SkillUi.say(on, Skills.KEY_LABELS[at], _grid(i).position + Vector2(41, 3), 7, SkillUi.BONE)
	var pages := page_count()
	if pages > 1:
		SkillUi.say(on, "‹  이전", PREV_PAGE.get_center(), 9, SkillUi.BONE if page > 0 else SkillUi.FAINT)
		SkillUi.say(on, "%d / %d" % [page + 1, pages], Vector2(146, 287), 8, SkillUi.ASH)
		SkillUi.say(on, "다음  ›", NEXT_PAGE.get_center(), 9, SkillUi.BONE if page + 1 < pages else SkillUi.FAINT)
	var cx := 529.0
	var id := picked()
	if id == "":
		SkillUi.say(on, "읽어낸 패시브가 없다" if tab_id() == "passive" else "비어 있다", Vector2(cx, 130), 10, Color("#c4b4b4"))
		if tab_id() == "passive":
			SkillUi.say(on, "세 개까지 지닐 수 있다", Vector2(cx, 150), 8, Color("#94808a"))
		return
	var data := Skills.catalog(id)
	var basic := tab_id() == "basic"
	SkillUi.say(on, data.name, Vector2(cx, 123), 13, Color("#f0e6da"))
	SkillUi.say(on, "기본 공격" if basic else "스킬 공격  ·  %s초" % str(data.cooldown), Vector2(cx, 140), 8, Color("#c89098"))
	if data.has("health_cost_percent"):
		SkillUi.say(on, "현재 체력 %d%% 소모" % data.health_cost_percent, Vector2(cx, 158), 8, Color("#e3919e"))
	var rows: Array[String] = [""]
	for word: String in data.desc.split(" "):
		var longer := (rows[-1] + " " + word).strip_edges()
		if longer.length() > 15:
			rows.append(word)
		else:
			rows[-1] = longer
	for i in mini(3, rows.size()):
		SkillUi.say(on, rows[i], Vector2(cx, 176 + i * 14), 9, SkillUi.BONE)
	var label := "놓을 키를 누르세요" if registering else ("X에 장착 중" if basic and Story.slots[Skills.BASIC_SLOT] == id else ("⏎  X에 장착" if basic else "⏎  단축키에 등록"))
	var color := Color.WHITE if registering and sin(_time * 8.0) > 0.0 else Color("#c4b4b4")
	SkillUi.say(on, label, Vector2(cx, 236), 8.5, color)
