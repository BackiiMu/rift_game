extends Node2D
## 게임의 시작: 프롤로그(비 내리는 시체 언덕) → 균열 → 시체 구덩이 납골당 → 폐허 성당 → 보스.
## 지역이 바뀔 때는 static 값을 바꾸고 장면을 다시 연다.

const PLACES := {"prologue": "room3", "ossuary": "room2", "cathedral": "room1"}
const TITLES := {"prologue": "", "ossuary": "시체 구덩이 납골당", "cathedral": "폐허 성당"}
const RIFT_X := 1540.0 # 그림 좌표
const DROP_X := 430.0
const DOOR_X := 1631.0
const TOP := [[0, 275], [60, 281], [130, 300], [200, 312], [330, 312], [420, 314], [480, 328], [560, 323], [700, 341], [780, 360], [836, 367]]
const Backdrop := preload("res://scripts/journey/backdrop.gd")
const Haze := preload("res://scripts/journey/haze.gd")
const Prologue := preload("res://scripts/journey/prologue.gd")
const Overlay := preload("res://scripts/journey/overlay.gd")

static var area := "prologue"
static var retry := false # 보스에게 쓰러져 문 앞에서 다시 시작

var mode := "" # cutscene, walk, warp, fall, land, leave, intro, fight, after
var cam_left := 0.0
var player: Player
var boss: PrayingBoss
var scene: Node2D # 프롤로그 컷씬
var world := 0.0 # 게임 좌표 폭
var _camera := Camera2D.new()
var _overlay := Overlay.new()
var _hud: Hud
var _fx := Node2D.new()
var _glow := Node2D.new() # 주인공 뒤의 빛
var _hint := Label.new()
var _time := 0.0
var _shake := 0.0
var _fade := 1.0
var _fade_color := Color.BLACK
var _ground: PackedVector2Array
var _walls: Array = []
var _start := Vector2.ZERO
var _fall_speed := 0.0

func _enter_tree() -> void:
	InputSetup.register()
	Story.grant_all()

func _ready() -> void:
	var map: Dictionary = SceneArt.data().maps[PLACES[area]]
	world = map.worldWidth * SceneArt.S
	RenderingServer.set_default_clear_color(Color("#0b080d"))
	var depth := {"wall": -20, "far": -19, "mid": -18, "struct": -16, "floor": -12, "front": 6}
	var rock_layer: Node2D
	for layer: Dictionary in map.layers:
		var back := Backdrop.new()
		back.layer = layer
		back.view = self
		back.z_index = depth[layer.id]
		add_child(back)
		if layer.id == "struct":
			rock_layer = back
	var fog := Haze.new()
	fog.view = self
	fog.z_index = -14
	add_child(fog)
	var motes := Haze.new()
	motes.view = self
	motes.motes_only = true
	motes.z_index = 7
	add_child(motes)
	_build_ground(map)

	player = preload("res://scenes/player.tscn").instantiate()
	add_child(player)
	player.floor_snap_length = 8.0
	player.floor_max_angle = deg_to_rad(70)
	player.floor_constant_speed = true
	player.died.connect(_on_died)
	player.hit_landed.connect(_on_hit)

	_hud = Hud.new()
	_hud.player = player
	add_child(_hud)
	_hud.title(TITLES[area])
	_fx.z_index = 1
	_fx.draw.connect(_draw_fx)
	add_child(_fx)
	_glow.z_index = -1
	_glow.draw.connect(_draw_glow)
	add_child(_glow)
	var ui := CanvasLayer.new()
	ui.layer = 5
	add_child(ui)
	_hint.add_theme_font_size_override("font_size", 10)
	_hint.add_theme_constant_override("outline_size", 3)
	_hint.add_theme_color_override("font_outline_color", Color.BLACK)
	_hint.position = Vector2(0, 216)
	_hint.size = Vector2(480, 16)
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(_hint)
	_overlay.view = self
	_overlay.layer = 3 if area != "prologue" else 8
	add_child(_overlay)

	_camera.anchor_mode = Camera2D.ANCHOR_MODE_FIXED_TOP_LEFT
	add_child(_camera)
	_camera.make_current()

	match area:
		"prologue": _begin_prologue(rock_layer)
		"ossuary": _begin_ossuary()
		"cathedral": _begin_cathedral()
	cam_left = _follow_target()
	_camera.position = Vector2(cam_left, 0)

# ── 지형 ───────────────────────────────
## 발이 닿는 높이(그림 좌표)
func ground_at(x: float) -> float:
	var i := clampi(int(x * SceneArt.S / 4.0), 0, _ground.size() - 2)
	return lerpf(_ground[i].y, _ground[i + 1].y, clampf(x * SceneArt.S / 4.0 - i, 0.0, 1.0)) / SceneArt.S

func _build_ground(map: Dictionary) -> void:
	var heights := PackedFloat32Array()
	heights.resize(int(map.worldWidth) + 8)
	if area == "prologue":
		for x in heights.size():
			var v := clampf(x if x < 836 else 1672 - x, 0.0, 836.0)
			var i := 1
			while i < TOP.size() - 1 and TOP[i][0] < v:
				i += 1
			heights[x] = lerpf(TOP[i - 1][1], TOP[i][1], (v - TOP[i - 1][0]) / float(TOP[i][0] - TOP[i - 1][0])) + 6.0
	else:
		heights.fill(354.0)
		if area == "ossuary":
			heights = _corpse_heights(map, heights)
	_ground = PackedVector2Array()
	for i in int(world / 4.0) + 2:
		_ground.append(Vector2(i * 4.0, heights[mini(int(i * 4.0 / SceneArt.S), heights.size() - 1)] * SceneArt.S))
	var outline := _ground.duplicate()
	outline.append(Vector2(_ground[-1].x, 330))
	outline.append(Vector2(0, 330))
	var body := StaticBody2D.new()
	body.collision_mask = 0
	var shape := CollisionPolygon2D.new()
	shape.polygon = outline
	body.add_child(shape)
	add_child(body)
	_wall(30 * SceneArt.S - 8)
	_wall(world - 30 * SceneArt.S + 8)

## 시체 더미 그림의 불투명한 윗선을 읽어 지면 높이를 만든다.
func _corpse_heights(map: Dictionary, flat: PackedFloat32Array) -> PackedFloat32Array:
	for layer: Dictionary in map.layers:
		if layer.id != "struct":
			continue
		for o: Dictionary in layer.items:
			if not (o.s.contains("mountain") or o.s.contains("pile")):
				continue
			var image := SceneArt.tex(o.s).get_image()
			for cx in image.get_width():
				var wx := roundi(o.x + (image.get_width() - 1 - cx if o.has("flip") else cx))
				if wx < 0 or wx >= flat.size():
					continue
				for cy in image.get_height():
					if image.get_pixel(cx, cy).a > 0.0:
						flat[wx] = minf(flat[wx], o.y + cy + 12)
						break
	# 뻗은 팔 때문에 튀는 값을 누르고 걸을 만하게 다듬는다.
	var cut := PackedFloat32Array()
	cut.resize(flat.size())
	for i in flat.size():
		var near := flat.slice(maxi(0, i - 12), i + 13)
		near.sort()
		cut[i] = minf(354.0, near[int(near.size() * 0.6)])
	var smooth := cut.duplicate()
	for i in cut.size():
		var near := cut.slice(maxi(0, i - 20), i + 21)
		var sum := 0.0
		for v in near:
			sum += v
		smooth[i] = sum / near.size()
	return smooth

func _wall(x: float) -> StaticBody2D:
	var body := StaticBody2D.new()
	body.collision_mask = 0
	var shape := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = Vector2(16, 600)
	shape.shape = box
	body.position = Vector2(x, 0)
	body.add_child(shape)
	add_child(body)
	return body

func _place(x: float) -> Vector2: # 그림 x → 지면 위의 게임 좌표
	return Vector2(x * SceneArt.S, ground_at(x) * SceneArt.S)

# ── 시작 ───────────────────────────────
## 연출 중에는 조작과 기술 칸을 끈다.
func _control(on: bool) -> void:
	player.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED
	for child in player.get_children():
		if child is CanvasLayer:
			child.visible = on and child.name != "SkillWindow"
	_hud.visible = on
	if on:
		player.velocity = Vector2.ZERO
		player.sprite.rotation = 0.0
		player.sprite.scale = Vector2.ONE

func _pose(id: String, frame := -1) -> void:
	player.sprite.play(id)
	if frame >= 0:
		player.sprite.pause()
		player.sprite.frame = mini(frame, player.sprite.sprite_frames.get_frame_count(id) - 1)

func _begin_prologue(rock_layer: Node2D) -> void:
	_control(false)
	player.visible = false
	player.position = Vector2(309, 318) * SceneArt.S
	scene = Prologue.new()
	scene.view = self
	scene.z_index = -15
	add_child(scene)
	rock_layer.hook = scene.draw_rock
	scene.dark_appears.connect(func() -> void:
		player.visible = true
		_pose("idle", 0))
	scene.finished.connect(func() -> void:
		_control(true)
		mode = "walk"
		_time = 0.0)
	_overlay.rain = true
	mode = "cutscene"

func _begin_ossuary() -> void:
	_control(false)
	player.position = Vector2(DROP_X, -20) * SceneArt.S
	_pose("fall", 0)
	_fade_color = Color("#18082c")
	mode = "fall"

func _begin_cathedral() -> void:
	_control(true)
	player.position = _place(DOOR_X - 140 if retry else 80.0)
	mode = "walk"

# ── 진행 ───────────────────────────────
func _follow_target() -> float:
	if mode == "fight" or mode == "intro":
		return boss.position.x - PrayingBoss.ARENA
	return clampf(player.position.x - 240.0, 0.0, world - 480.0)

func _process(delta: float) -> void:
	_time += delta
	_shake = maxf(0.0, _shake - delta)
	_fade = maxf(0.0, _fade - delta * 1.6) if mode != "leave" and mode != "warp" else _fade
	_overlay.tint = Color(_fade_color, _fade)
	_overlay.bar = 0.0
	if area == "prologue" and not scene.done:
		_run_cutscene()
		_glow.queue_redraw()
		return
	if area == "prologue":
		scene.position = Vector2.ZERO
	cam_left = lerpf(cam_left, _follow_target(), minf(1.0, delta * 4.0))
	var offset := Vector2.ZERO
	if _shake > 0.0:
		offset = Vector2(randf_range(-1, 1), randf_range(-1, 1)) * minf(4.0, _shake * 10.0)
	_camera.zoom = Vector2.ONE
	_camera.position = Vector2(cam_left, 0).round() + offset.round()
	_hint.text = ""
	match mode:
		"walk": _walk()
		"warp": _warp(delta)
		"fall": _fall(delta)
		"land": _land()
		"leave": _leave(delta)
		"intro": _intro(delta)
		"after":
			if _at_door():
				_hint.text = "↑ 문 너머로"
	_fx.queue_redraw()
	_glow.queue_redraw()

func _run_cutscene() -> void:
	var limit := 1672.0 - SceneArt.VIEW.x
	var from := clampf(309.0 - SceneArt.VIEW.x / 2.0, 0.0, limit)
	var art_left: float = scene.camera_left(limit)
	if scene.t < Prologue.PAN:
		art_left = from * (1.0 - SceneArt.ease_in_out(SceneArt.seg(scene.t, 0.0, 0.8)))
	cam_left = art_left * SceneArt.S
	var z: float = scene.zoom()
	var fixed := Vector2(309, 320) * SceneArt.S
	_camera.zoom = Vector2.ONE * z
	_camera.position = Vector2(cam_left, 0) + fixed * (1.0 - 1.0 / z) + scene.shake() * SceneArt.S / z
	if player.visible:
		player.sprite.position.y = 1.0 if sin(_time * 2.0) > 0.6 else 0.0
	var t: float = scene.t
	var tint := Color(0.16, 0, 0.12, 0.16 * SceneArt.seg(t, 13.6, 15.0)) if t > 11.0 and t < Prologue.REVEAL else Color(0, 0, 0, 0)
	if t > Prologue.IMPACT and t < Prologue.IMPACT + 0.35:
		tint = Color(0.59, 0.08, 0.14, 0.55 * (1.0 - SceneArt.seg(t, Prologue.IMPACT, Prologue.IMPACT + 0.35)))
	var dark := SceneArt.seg(t, Prologue.SWAP - 1.0, Prologue.SWAP) if t < Prologue.REVEAL else 1.0 - SceneArt.seg(t, Prologue.REVEAL, Prologue.REVEAL + 1.6)
	if dark > 0.0:
		tint = Color(0, 0, 0, dark)
	_overlay.tint = tint
	_overlay.bar = 30.0 * minf(SceneArt.seg(t, 0.0, 0.8), 1.0 - SceneArt.seg(t, Prologue.END - 1.0, Prologue.END))
	var alpha := 0.0
	if t >= Prologue.SWAP and t < Prologue.REVEAL:
		alpha = minf(SceneArt.seg(t, Prologue.SWAP, Prologue.SWAP + 0.5), 1.0 - SceneArt.seg(t, Prologue.REVEAL - 0.6, Prologue.REVEAL))
	_overlay.mutation(t - Prologue.SWAP, alpha)
	_hint.text = "Esc · 건너뛰기" if t < 4.0 else ""

func _walk() -> void:
	var x := player.position.x / SceneArt.S
	match area:
		"prologue":
			if _time < 7.0:
				_hint.text = "← → 로 걸어서 균열로 들어가세요"
			if x >= RIFT_X:
				mode = "warp"
				_time = 0.0
				_control(false)
				_pose("fall", 0)
		"ossuary":
			if x >= SceneArt.data().maps.room2.worldWidth - 70:
				mode = "leave"
				_time = 0.0
				_control(false)
				_pose("idle")
		"cathedral":
			if _at_door():
				_hint.text = "↑ 문을 연다"

func _at_door() -> bool:
	return absf(player.position.x - DOOR_X * SceneArt.S) < 28.0

func _warp(delta: float) -> void:
	var k := clampf(_time / 1.1, 0.0, 1.0)
	var to := Vector2(1568, 252) * SceneArt.S
	player.position = player.position.lerp(to, minf(1.0, delta * 4.0))
	player.sprite.scale = Vector2.ONE * (1.0 - k * 0.85)
	player.sprite.rotation = k * k * 9.0
	_fade_color = Color("#18082c")
	_fade = clampf((_time - 0.45) / 0.65, 0.0, 1.0)
	if _time >= 1.2:
		_go("ossuary")

func _fall(delta: float) -> void:
	if _time < 0.7:
		player.position.y = (40.0 + sin(_time * 9.0) * 3.0 - (1.0 - _time / 0.7) * 30.0) * SceneArt.S
		player.sprite.scale = Vector2.ONE * clampf(0.2 + _time * 1.6, 0.0, 1.0)
	else:
		_fall_speed += 620.0 * SceneArt.S * delta
		player.position.y += _fall_speed * delta
		player.sprite.scale = Vector2.ONE
	var floor_y := ground_at(DROP_X) * SceneArt.S
	if player.position.y >= floor_y:
		player.position.y = floor_y
		mode = "land"
		_time = 0.0
		_shake = 0.5
		_pose("plunge_sword", 99)

func _land() -> void:
	if _time > 1.3 and player.sprite.animation != "idle":
		_pose("idle")
	if _time > 2.0:
		_control(true)
		mode = "walk"

func _leave(delta: float) -> void:
	_fade_color = Color.BLACK
	_fade = minf(1.0, _fade + delta * 1.8)
	if _fade >= 1.0:
		_go("cathedral")

func _go(to: String) -> void:
	area = to
	mode = ""
	set_process(false)
	get_tree().reload_current_scene.call_deferred()

# ── 보스 ───────────────────────────────
func start_boss() -> void:
	mode = "intro"
	_time = 0.0
	_control(false)
	_hud.title("")
	boss = PrayingBoss.new()
	boss.position = _place(DOOR_X)
	boss.target = player
	boss.died.connect(_on_boss_died)
	add_child(boss)

## 문이 울리고 보스가 솟는다. 주인공은 뒤로 물러난다.
func _intro(delta: float) -> void:
	var back := boss.position.x - 200.0
	if player.position.x > back:
		player.position.x = maxf(back, player.position.x - 90.0 * delta)
		player.facing = 1
		player.sprite.flip_h = false
		_pose_keep("run")
	else:
		_pose_keep("idle")
	_overlay.bar = 30.0 * minf(SceneArt.seg(_time, 0.0, 0.5), 1.0 - SceneArt.seg(_time, 4.0, 4.5))
	_shake = 0.2 if _time > 0.6 and _time < 3.8 else _shake
	boss.rise = SceneArt.ease_in_out(SceneArt.seg(_time, 1.0, 4.0))
	if _time >= 4.5:
		boss.awaken()
		_hud.boss = boss
		_walls = [_wall(boss.position.x - PrayingBoss.ARENA - 8), _wall(boss.position.x - 30)]
		_control(true)
		_hud.title("기도하는 손")
		mode = "fight"

func _pose_keep(id: String) -> void:
	if player.sprite.animation != id:
		_pose(id)
	# 조작이 꺼진 동안에는 그림을 직접 넘긴다.
	var count := player.sprite.sprite_frames.get_frame_count(id)
	player.sprite.frame = int(_time * 10.0) % count

func _on_boss_died(_enemy: Mutant) -> void:
	retry = false
	for wall: StaticBody2D in _walls:
		wall.queue_free()
	_hud.title("")
	await get_tree().create_timer(3.0).timeout
	mode = "after"
	_hud.toast("손들이 멈췄다")

func _on_died() -> void:
	Story.deaths += 1
	retry = true
	await get_tree().create_timer(1.6).timeout
	_go("cathedral")

func _on_hit() -> void:
	_shake = 0.12 if player.last_heavy else 0.05
	Engine.time_scale = 0.05
	await get_tree().create_timer(0.1 if player.last_heavy else 0.05, true, false, true).timeout
	Engine.time_scale = 1.0

func _unhandled_input(event: InputEvent) -> void:
	if mode == "cutscene" and event.is_action_pressed("ui_cancel"):
		scene.skip()
	elif event.is_action_pressed("interact") and _at_door():
		if mode == "walk" and area == "cathedral":
			start_boss()
		elif mode == "after":
			retry = false
			area = "prologue"
			Story.from_town = false
			get_tree().change_scene_to_file("res://scenes/town.tscn")

# ── 연출 ───────────────────────────────
func _draw_fx() -> void:
	if area != "ossuary":
		return
	if mode == "fall":
		var o := clampf(_time / 0.3, 0.0, 1.0) * (1.0 - clampf((_time - 0.8) / 0.5, 0.0, 1.0))
		_tear(Vector2(DROP_X, 34), o)
	elif mode == "land" and _time < 1.2:
		var at := player.position
		for n in 44:
			var side := 1.0 if n % 2 else -1.0
			var d := SceneArt.rnd(n) * 40.0 * sqrt(_time)
			var r := 1.0 + SceneArt.rnd(n + 5) * 4.0 * (1.0 - _time / 1.2)
			_fx.draw_rect(Rect2(at.x + side * d - r, at.y - SceneArt.rnd(n + 9) * 12.0 * _time - r / 2, r * 2, r), Color(0.59, 0.5, 0.54, 0.3 * (1.0 - _time / 1.2)))

## 검은 주인공이 어두운 배경에 묻히지 않도록 뒤에 은은한 빛
func _draw_glow() -> void:
	if player.visible and player.sprite.scale.x > 0.9:
		SceneArt.glow(_glow, player.position + Vector2(0, -18), 30.0, Color(0.6, 0.52, 0.72, 0.3))

## 빈 곳에 찢어진 작은 균열 (도착 지점)
func _tear(at: Vector2, open: float) -> void:
	if open <= 0.0:
		return
	_fx.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * SceneArt.S)
	for j in range(-26, 27, 2):
		var w := roundf((1.0 - pow(j / 28.0, 2)) * 15.0 * open + (SceneArt.rnd(j + 60) - 0.5) * 5.0 * open)
		if w < 1.0:
			continue
		var x := roundf(at.x + j * 1.4 + (SceneArt.rnd(j + 9) - 0.5) * 4.0)
		var y := at.y + j / 2.0 - w / 2.0
		_fx.draw_rect(Rect2(x - 3, y, 2, w + 4), Color("#8250b8"))
		_fx.draw_rect(Rect2(x - 1, y + 1, 2, w + 2), Color("#e6d2ff"))
		_fx.draw_rect(Rect2(x - 1, y + 3, 2, maxf(0.0, w - 2)), Color("#0a0414"))
	_fx.draw_set_transform(Vector2.ZERO)
