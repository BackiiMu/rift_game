class_name Relic
extends Node2D
## 만질 수 있는 유품. 가까이 가면 이름이 뜨고 ↑로 기억을 읽는다.

var title := ""
var lines: Array = []
var player: Player
var read := false
var label_lift := 0.0
var named := false # 기억의 방에서는 고를 수 있게 이름이 늘 보인다
signal taken
var _label := Label.new()

func _ready() -> void:
	_label.add_theme_font_size_override("font_size", 9)
	_label.add_theme_constant_override("outline_size", 3)
	_label.add_theme_color_override("font_outline_color", Color.BLACK)
	_label.position = Vector2(-90, -52)
	_label.size = Vector2(180, 14)
	_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_label.z_index = 5
	add_child(_label)
	read = Story.memories.has(title)

func near() -> bool:
	return player != null and absf(player.position.x - position.x) < 20.0 and absf(player.position.y - position.y) < 24.0

func _process(_delta: float) -> void:
	_label.position.y = -52.0 - label_lift
	_label.visible = near() or named
	_label.text = title if read or not near() else "↑ %s · 기술 읽어내기" % title
	queue_redraw()

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("interact") and near() and player.health > 0:
		get_viewport().set_input_as_handled()
		if read:
			return
		read = true
		Story.memories.append(title)
		taken.emit()
		var id: String = Story.SKILL_OF[title]
		Story.auto_assign(id)
		var key: String = Skills.KEY_LABELS[Story.slots.find(id)]
		var gained := ["", "「%s」 기술을 읽어냈다.  [%s]" % [Skills.DATA[id].name, key]]
		var box := Dialogue.open(get_tree().current_scene, lines + [gained])
		# 대사를 넘기면 읽어낸 기술이 곧바로 몸에서 펼쳐진다.
		box.finished.connect(player.use_skill.bind(id))

func _draw() -> void:
	if read:
		return
	# 아직 읽지 않은 기억은 빛이 떠오른다.
	var t := Time.get_ticks_msec() * 0.001 + position.x
	draw_circle(Vector2(0, -10), 9.0 + sin(t * 3.0), Color(0.55, 0.75, 1.0, 0.14))
	for i in 5:
		var up := fmod(t * 0.5 + i * 0.2, 1.0)
		draw_rect(Rect2(sin(t + i * 2.1) * 6.0, -4.0 - up * 24.0, 1, 2), Color(0.75, 0.88, 1.0, 1.0 - up))
