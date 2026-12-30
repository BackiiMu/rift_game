extends CanvasLayer
## 화면 아래 단축키 바. 스킬창을 열어도 그대로 보인다(스킬창보다 위 겹).

var player: Player
var _nodes: Array = []
var _time := 0.0

func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	_nodes = SkillUi.layers(self, _draw_art, _draw_words)

func _process(delta: float) -> void:
	_time += delta
	for node: Node2D in _nodes:
		node.queue_redraw()

func _window() -> CanvasLayer:
	return player.get_node_or_null("SkillWindow")

func _draw_art(on: Node2D) -> void:
	var window := _window()
	var registering: String = window.tab_id() if window and window.visible and window.registering else ""
	SkillUi.rect(on, 453, 318, 1, 26, Color("#4b4453"))
	for i in Skills.KEY_LABELS.size():
		var basic := i == Skills.BASIC_SLOT
		var id: String = Story.slots[i]
		var area := SkillUi.slot_area(i)
		SkillUi.socket(on, area, id, 22, _time, false, registering == ("basic" if basic else "skill"))
		# 쿨타임은 위에서부터 걷히는 어둠으로
		if id != "" and not basic and player.cooldown_of(id) > 0.0 and not player.arts.recast_ready(id):
			var left: float = player.cooldown_of(id) / Skills.catalog(id).cooldown
			SkillUi.rect(on, area.position.x + 2, area.position.y + 2, area.size.x - 4, ceilf((area.size.y - 4) * left), Color(0, 0, 0, 0.7))

func _draw_words(on: Node2D) -> void:
	for i in Skills.KEY_LABELS.size():
		var area := SkillUi.slot_area(i)
		var basic := i == Skills.BASIC_SLOT
		var color := Color("#e8a8a8") if basic else (SkillUi.BONE if Story.slots[i] != "" else SkillUi.FAINT)
		SkillUi.say(on, Skills.KEY_LABELS[i], Vector2(area.get_center().x, 353 if basic else 352), 8.5 if basic else 7.5, color)
	var window := _window()
	# 적이 있으면 스킬창이 안 열리므로 안내도 숨긴다. 던전 방에서는 지도 자리라 뺀다.
	if window and not window.visible and Run.rooms.is_empty() and get_tree().get_nodes_in_group("mutants").is_empty():
		SkillUi.say(on, "K  기술", Vector2(610, 18), 9, SkillUi.ASH)
