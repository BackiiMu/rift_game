extends Node2D
## 불타는 마을. 그림은 tools/export_town.py가 시안에서 뽑은 것이다.

const OFFSET_Y := 60.0 # 184px 높이의 시안을 270px 화면 아래쪽에 맞춘다
const FLOOR := 144.0 + OFFSET_Y
const RIFT_X := 868.0

var player: Player
var _hint := Label.new()
var _leaving := false

func _enter_tree() -> void:
	InputSetup.register()
	Story.grant_all()

func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("#140c10"))
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/town/info.json"))
	for layer in ["far", "mid", "near", "land"]:
		var texture: Texture2D = load("res://assets/town/%s.png" % layer)
		var factor: float = info.factor.get(layer, 1.0)
		var holder: Node2D
		if layer == "land":
			holder = Node2D.new()
		else:
			var parallax := Parallax2D.new()
			parallax.scroll_scale = Vector2(factor, 1.0)
			parallax.repeat_size = Vector2(texture.get_width(), 0)
			parallax.repeat_times = 4
			holder = parallax
		add_child(holder)
		var art := Sprite2D.new()
		art.texture = texture
		art.centered = false
		art.position.y = OFFSET_Y
		holder.add_child(art)
		if layer == "far":
			# 하늘을 화면 위까지 늘인다.
			var sky := Sprite2D.new()
			sky.texture = texture
			sky.centered = false
			sky.region_enabled = true
			sky.region_rect = Rect2(0, 0, texture.get_width(), 1)
			sky.scale.y = OFFSET_Y
			sky.visible = OFFSET_Y > 0
			holder.add_child(sky)
		var effects := Node2D.new()
		effects.set_script(preload("res://scripts/town_effects.gd"))
		effects.fires = info.fires[layer]
		effects.position.y = OFFSET_Y
		if layer == "land":
			effects.rift = Vector2(RIFT_X, 144)
		holder.add_child(effects)

	# 지형: 오른쪽에 얕은 구덩이가 하나 있다.
	_solid(Rect2(0, FLOOR, 592, 60))
	_solid(Rect2(592, FLOOR + 16, 56, 44))
	_solid(Rect2(648, FLOOR, 312, 60))
	_solid(Rect2(-16, 0, 16, 270))
	_solid(Rect2(960, 0, 16, 270))

	player = preload("res://scenes/player.tscn").instantiate()
	player.position = Vector2(820 if Story.just_died else 70, FLOOR)
	add_child(player)
	var camera: Camera2D = player.get_node("Camera")
	camera.limit_right = 960
	camera.limit_bottom = 270

	for data: Array in Story.TOWN_RELICS:
		var relic := Relic.new()
		relic.position = Vector2(data[0], FLOOR)
		relic.title = data[1]
		relic.lines = data[2]
		relic.player = player
		add_child(relic)

	var hud := CanvasLayer.new()
	add_child(hud)
	_hint.add_theme_font_size_override("font_size", 10)
	_hint.add_theme_constant_override("outline_size", 3)
	_hint.add_theme_color_override("font_outline_color", Color.BLACK)
	_hint.position = Vector2(0, 12)
	_hint.size = Vector2(480, 16)
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hud.add_child(_hint)

	if Story.just_died:
		Story.just_died = false
		Dialogue.open(self, Story.death_lines())
	elif not Story.intro_seen:
		Story.intro_seen = true
		Dialogue.open(self, Story.INTRO)

func _solid(area: Rect2) -> void:
	var body := StaticBody2D.new()
	var shape := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = area.size
	shape.shape = box
	body.position = area.get_center()
	body.collision_mask = 0
	body.add_child(shape)
	add_child(body)

func _at_rift() -> bool:
	return absf(player.position.x - RIFT_X) < 28.0

func _process(_delta: float) -> void:
	_hint.text = "↑ 균열로 들어간다" if _at_rift() else "← → 이동 · Space 점프 · ↑ 살펴보기"

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("interact") and _at_rift() and not _leaving:
		_leaving = true
		Story.from_town = true
		Run.start()
		get_tree().change_scene_to_file("res://scenes/main.tscn")
