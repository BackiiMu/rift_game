extends Node2D
## 던전의 방 하나. 틀 + 변주 + 방 효과 + 몹 파도 + 보상 + 문.

const T := 12
const MEMORY_TITLES := ["병사의 투구", "사냥꾼의 활", "수비대원의 창", "문지기의 유해", "어린 종지기의 유해", "대장장이의 유해", "나무꾼의 유해", "좀도둑의 유해"]
const NAMES := {"start": "균열 입구", "combat": "전투", "hazard": "함정", "elite": "정예", "memory": "기억의 방", "shop": "뒤틀린 행상인", "rest": "쉼터", "boss": "보스"}
const DOOR_ICON := {"combat": "sword", "hazard": "skull", "elite": "skull", "memory": "memory", "shop": "coin", "rest": "heart", "boss": "skull"}

var node: Dictionary
var tpl: Dictionary
var cols := 40
var rows := 23
var grid: Array = []
var player: Player
var doors: Array = [] # {side, rect, to}
var locked := false
var _queue: Array = [] # 다음 파도
var _wave_time := 0.0
var _wave_total := 0
var _slots: Array = []
var _air_slots: Array = []
var _boss: Mutant
var _doors_node := Node2D.new()
var _icons := {} # draw에 쓰는 텍스처는 참조를 잡고 있어야 한다
var _overlay := Node2D.new()
var _hud: Hud
var _leaving := false
var _toxic := 0.0
var _rng := RandomNumberGenerator.new()

func _enter_tree() -> void:
	InputSetup.register()
	Story.grant_all()

func _ready() -> void:
	RenderingServer.set_default_clear_color(Color(0.02, 0.015, 0.04))
	if Run.rooms.is_empty():
		Run.start()
	node = Run.room()
	node.visited = true
	_rng.seed = node.seed
	tpl = Run.templates()[node.tpl]
	cols = tpl.cols
	rows = tpl.rows
	_build_grid()
	_build_backdrop()
	_build_solids()
	_build_doors()
	for icon: String in ["sword", "skull", "memory", "coin", "heart", "unknown"]:
		var path := "res://assets/mobs/icon_%s.png" % ("chest" if icon == "heart" else icon)
		_icons[icon] = load(path)
	add_child(_doors_node)
	_doors_node.draw.connect(_draw_doors)
	_build_player()
	_hud = Hud.new()
	_hud.player = player
	add_child(_hud)
	_build_contents()
	_overlay.z_index = 20
	add_child(_overlay)
	_overlay.draw.connect(_draw_overlay)
	var title: String = tpl.name if tpl.name == NAMES[node.type] else "%s · %s" % [NAMES[node.type], tpl.name]
	if not node.mod.is_empty():
		title += "  [%s]" % node.mod.name
	_hud.title(title)

func _build_grid() -> void:
	for line: String in tpl.grid:
		grid.append(line.split(""))
	var groups: Array = tpl.opt.keys()
	groups.sort()
	for k in groups.size():
		if node.mask >> k & 1:
			for op in tpl.opt[groups[k]]:
				_fill(op[0], op[1], op[2], op[3], op[4])

func _fill(c: String, x0: int, y0: int, x1: int, y1: int) -> void:
	for y in range(maxi(0, y0), mini(rows, y1 + 1)):
		for x in range(maxi(0, x0), mini(cols, x1 + 1)):
			grid[y][x] = c

## 반전을 반영한 칸 x
func _mx(x: float) -> float:
	return cols - 1 - x if node.mirror else x

func _tile(x: int, y: int) -> String:
	if x < 0 or x >= cols or y < 0:
		return "#"
	return "." if y >= rows else grid[y][x]

func _build_backdrop() -> void:
	var style: String = {"memory": "memory", "shop": "shop", "rest": "shop", "hazard": "hazard"}.get(node.type, "combat")
	for layer: Array in [["far", 0.12], ["mid", 0.35], ["near", 0.6]]:
		var parallax := Parallax2D.new()
		parallax.scroll_scale = Vector2(layer[1], layer[1])
		var art := Sprite2D.new()
		art.texture = load("res://assets/rooms/%s_%s.png" % [style, layer[0]])
		art.centered = false
		art.scale = Vector2(1.5, 1.5)
		if node.mod.get("id") == "blood_moon" and layer[0] == "far":
			art.modulate = Color(1.6, 0.7, 0.7)
		parallax.add_child(art)
		add_child(parallax)

func _build_solids() -> void:
	# 반전은 문을 뚫은 뒤 한 번에 한다(그림을 뽑는 도구와 같은 순서).
	for d in tpl.doors:
		var y: int = d.get("y", tpl.rf - 5)
		var h: int = d.get("h", 5)
		match d.side:
			"L": _fill(".", 0, y, 1, y + h - 1)
			"R": _fill(".", cols - 2, y, cols - 1, y + h - 1)
			"U": _fill(".", d.x, 0, d.x + d.w - 1, 1)
			"D": _fill(".", d.x, tpl.rf, d.x + d.w - 1, rows - 1)
	if node.mirror:
		for row: Array in grid:
			row.reverse()
	var art := Sprite2D.new()
	art.texture = load("res://assets/rooms/%s_%d_%d.png" % [node.tpl, int(node.mirror), node.mask])
	art.centered = false
	add_child(art)
	for y in rows:
		var x := 0
		while x < cols:
			var c: String = grid[y][x]
			if c != "#" and c != "~" and c != "-":
				x += 1
				continue
			var end := x
			while end + 1 < cols and grid[y][end + 1] == c:
				end += 1
			var one_way := c == "-"
			_solid(Rect2(x * T, y * T, (end - x + 1) * T, 4 if one_way else T), one_way)
			x = end + 1

func _solid(area: Rect2, one_way := false) -> StaticBody2D:
	var body := StaticBody2D.new()
	body.collision_layer = 8 if one_way else 1
	body.collision_mask = 0
	var shape := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = area.size
	shape.shape = box
	shape.one_way_collision = one_way
	body.position = area.get_center()
	body.add_child(shape)
	add_child(body)
	return body

## tpl.doors[0]은 들어오는 문, 나머지가 나가는 문이다.
func _build_doors() -> void:
	for i in tpl.doors.size():
		var d: Dictionary = tpl.doors[i]
		var side: String = d.side
		if node.mirror and side in ["L", "R"]:
			side = "R" if side == "L" else "L"
		var rect: Rect2
		if side in ["L", "R"]:
			var y: int = d.get("y", tpl.rf - 5)
			var h: int = d.get("h", 5)
			rect = Rect2(0 if side == "L" else (cols - 2) * T, y * T, 2 * T, h * T)
		else:
			var x: float = cols - d.x - d.w if node.mirror else d.x
			rect = Rect2(x * T, 0 if side == "U" else tpl.rf * T, d.w * T, 2 * T)
		var to := -1
		if i > 0 and i - 1 < node.exits.size():
			to = node.exits[i - 1]
		doors.append({"side": side, "rect": rect, "to": to, "entry": i == 0})
	# 좌우 문 바깥은 막는다. 나가는 것은 문에 닿는 것으로 판정한다.
	_solid(Rect2(-16, 0, 16, rows * T))
	_solid(Rect2(cols * T, 0, 16, rows * T))

func _build_player() -> void:
	player = preload("res://scenes/player.tscn").instantiate()
	var entry: Dictionary = doors[0]
	var rect: Rect2 = entry.rect
	player.position = Vector2(26 if entry.side == "L" else cols * T - 26, rect.end.y)
	player.max_health = Run.max_hp
	add_child(player)
	player.health = Run.hp
	player.facing = 1 if entry.side == "L" else -1
	if node.mod.get("id") == "low_gravity":
		player.gravity *= node.mod.params.gravity_mult
	var camera: Camera2D = player.get_node("Camera")
	camera.limit_right = cols * T
	camera.limit_bottom = rows * T
	player.health_changed.connect(func(hp: int, _max: int) -> void: Run.hp = hp)
	player.hit_landed.connect(_on_hit_landed)
	player.died.connect(_on_player_died)

func _build_contents() -> void:
	for s in tpl.spawns:
		var at := Vector2(_mx(s.x) * T + 4, s.y * T)
		if s.k == "g":
			_slots.append(at)
		elif s.k == "a":
			_air_slots.append(at + Vector2(0, 4))
	var hazards: Array = tpl.hazards.filter(func(h: Dictionary) -> bool: return not h.has("opt") or node.hazard_on)
	if not hazards.is_empty():
		var traps := Node2D.new()
		traps.set_script(preload("res://scripts/hazards.gd"))
		traps.list = hazards
		traps.target = player
		traps.cols = cols
		traps.mirrored = node.mirror
		add_child(traps)
	if node.cleared:
		return
	match node.type:
		"combat", "elite": _plan_waves()
		"boss": _spawn_boss()
		"memory": _memories()
		"shop": _shop()
		"rest": _rest()
		"hazard": _chest()
	if node.type == "start":
		node.cleared = true
		_hud.toast("문에 닿으면 다음 방으로 간다")

# ---------- 몹 ----------

func _plan_waves() -> void:
	var rules: Dictionary = Run.load_json("encounters")
	var budget: float = rules.budget.base + rules.budget.per_depth * node.depth + rules.budget.per_screen_width * (tpl.size[0] - 1)
	budget = minf(budget, rules.budget.cap)
	if node.type == "elite":
		budget *= rules.budget.elite_room_mult
	var depth: int = node.depth
	var chance := 1.0 if node.type == "elite" else (0.0 if depth <= 1 else (0.1 if depth == 2 else (0.2 if depth <= 4 else 0.3)))
	if not node.mod.is_empty() and node.type != "elite":
		chance *= 0.5
	var elite := ""
	if _rng.randf() < chance:
		budget *= 0.6
		elite = "yes"
	for wave: Dictionary in rules.waves:
		var left: float = budget * wave.share
		var list := []
		var options: Array = wave.mix.filter(func(id: String) -> bool: return depth >= rules.mobs[id].unlock_depth)
		while true:
			var fit: Array = options.filter(func(id: String) -> bool: return rules.mobs[id].cost <= left)
			if fit.is_empty():
				break
			var id: String = fit[_rng.randi() % fit.size()]
			# 공중 몹은 35%까지, 공중 자리가 있을 때만
			if rules.mobs[id].slot == "a" and (_air_slots.is_empty() or list.count("bat") >= ceili((list.size() + 1) * rules.placement.air_max_ratio)):
				options = options.filter(func(o: String) -> bool: return o != id)
				continue
			left -= rules.mobs[id].cost
			list.append(id)
		_queue.append(list)
	if elite != "" and not _queue.is_empty() and not _queue[0].is_empty():
		_queue[0][0] = "*" + _queue[0][0]
	# 입구에서 먼 자리부터 쓴다. 10칸 안쪽은 뺀다.
	var entry: Vector2 = player.position
	_slots = _slots.filter(func(p: Vector2) -> bool: return p.distance_to(entry) >= rules.placement.min_dist_from_entry_door_tiles * T)
	_slots.sort_custom(func(a: Vector2, b: Vector2) -> bool: return a.distance_to(entry) > b.distance_to(entry))
	locked = true
	_next_wave()

func _next_wave() -> void:
	if _queue.is_empty():
		return
	var list: Array = _queue.pop_front()
	var ground := 0
	var air := 0
	_wave_total = list.size()
	_wave_time = 0.0
	for id: String in list:
		if get_tree().get_nodes_in_group("mutants").size() >= 9:
			break
		var elite := id.begins_with("*")
		id = id.trim_prefix("*")
		var at: Vector2
		if id == "bat":
			at = _air_slots[air % _air_slots.size()]
			air += 1
		else:
			at = _slots[(ground * 2 + _queue.size()) % _slots.size()]
			ground += 1
		_spawn(id, at, elite, _affix(id) if elite else "")

func _affix(kind: String) -> String:
	var fit := []
	for a in Run.load_json("elite_affixes").affixes:
		if a.id in ["armored", "swift", "split", "growth", "overclock"] and a.applies_to.has(kind) and node.depth >= a.min_depth:
			fit.append(a.id)
	return "" if fit.is_empty() else fit[_rng.randi() % fit.size()]

func _spawn(id: String, at: Vector2, elite := false, affix := "") -> Mutant:
	var enemy := Mutant.new()
	enemy.setup(id, elite, affix)
	enemy.position = at
	enemy.target = player
	match node.mod.get("id", ""):
		"frenzy":
			enemy.speed *= node.mod.params.speed_mult
			enemy.max_health = int(enemy.max_health * node.mod.params.hp_mult)
			enemy.health = enemy.max_health
		"low_gravity":
			enemy.gravity *= node.mod.params.gravity_mult
	enemy.died.connect(_on_enemy_died)
	add_child(enemy)
	return enemy

func _spawn_boss() -> void:
	var at := Vector2(_mx(87) * T + 4, tpl.rf * T)
	_boss = _spawn("boss", at)
	_boss._time = 1.5
	locked = true
	_hud.boss = _boss

func _on_enemy_died(enemy: Mutant) -> void:
	Run.coins += 1
	var mod: String = node.mod.get("id", "")
	if mod == "volatile":
		var radius: float = node.mod.params.radius_px
		if player.position.distance_to(enemy.position) < radius + 8:
			player.take_hit(node.mod.params.dmg, 90.0 if player.position.x > enemy.position.x else -90.0)
	if enemy.kind == "cell" and enemy.size.x >= 20:
		for dir in [-1, 1]:
			var small := _spawn("cell", enemy.position + Vector2(dir * 10, -2))
			_shrink(small)
	if enemy.affix == "split":
		for dir in [-1, 1]:
			var small := _spawn(enemy.kind, enemy.position + Vector2(dir * 10, -2))
			_shrink(small)

func _shrink(enemy: Mutant) -> void:
	enemy.max_health = maxi(8, enemy.max_health / 3)
	enemy.health = enemy.max_health
	enemy.size = Vector2(12, 12)
	enemy.scale = Vector2(0.65, 0.65)
	enemy._time = 0.25

func _physics_process(delta: float) -> void:
	_wave_time += delta
	if locked:
		var alive := get_tree().get_nodes_in_group("mutants").size()
		if not _queue.is_empty() and (alive <= _wave_total * 0.25 or _wave_time >= 14.0):
			_next_wave()
		elif _queue.is_empty() and alive == 0:
			_clear_room()
	_check_spikes(delta)
	_check_doors()
	_doors_node.queue_redraw()
	_overlay.queue_redraw()

func _check_spikes(delta: float) -> void:
	var feet := player.position
	if _tile(int(feet.x / T), int((feet.y - 2) / T)) == "^":
		player.take_hit(10, -player.facing * 60.0)
	if node.mod.get("id") == "toxic_floor" and locked and player.is_on_floor() and player.position.y >= tpl.rf * T - 1:
		_toxic += delta * node.mod.params.dps
		if _toxic >= 1.0 and player.health > 1:
			player.health -= int(_toxic)
			_toxic = fmod(_toxic, 1.0)
			Run.hp = player.health
			player.health_changed.emit(player.health, player.max_health)

# ---------- 보상 ----------

func _clear_room() -> void:
	locked = false
	node.cleared = true
	if node.type == "boss":
		_hud.toast("1장을 돌파했다. ↑로 빛 속에 들어간다")
		return
	var rules: Dictionary = Run.load_json("rewards")
	var table: Dictionary = rules.by_room[node.type].duplicate()
	if _unowned().is_empty():
		table.erase("memory")
	if Run.hp < Run.max_hp * rules.pity.heal_if_hp_below_pct / 100.0:
		table = {"heal": 1}
	_reward(Run._pick_weighted(table, _rng))

func _reward(id: String) -> void:
	var mult: float = node.mod.get("reward_mult", 1.0)
	match id:
		"coin":
			var amount := int(_rng.randi_range(20, 40) * mult)
			Run.coins += amount
			_hud.toast("조각 +%d" % amount)
		"heal":
			_heal(int(Run.max_hp * 0.3 * mult))
			_hud.toast("치유")
		"max_hp":
			var amount := int(_rng.randi_range(5, 10) * mult)
			Run.max_hp += amount
			player.max_health = Run.max_hp
			_heal(amount)
			_hud.toast("최대 체력 +%d" % amount)
		"memory", "treasure":
			if _unowned().is_empty():
				_reward("coin")
				return
			_pedestal(_unowned()[_rng.randi() % _unowned().size()], Vector2(player.position.x + 24 * player.facing, player.position.y))
			_hud.toast("기억이 남았다")

func _heal(amount: int) -> void:
	player.health = mini(Run.max_hp, player.health + amount)
	Run.hp = player.health
	player.health_changed.emit(player.health, Run.max_hp)

func _unowned() -> Array:
	return MEMORY_TITLES.filter(func(title: String) -> bool: return not Story.memories.has(title))

func _pedestal(title: String, at: Vector2) -> Relic:
	var relic := Relic.new()
	relic.position = at
	relic.title = title
	relic.lines = Story.MEMORY_LINES[title]
	relic.player = player
	add_child(relic)
	return relic

func _prop_pos(p: Dictionary) -> Vector2:
	return Vector2(_mx(p.x) * T + 4, p.y * T)

## 기억의 방: 둘(셋) 중 하나만 읽을 수 있다.
func _memories() -> void:
	var pool := _unowned()
	var made: Array[Relic] = []
	for p in tpl.props:
		if p.k != "memory" or pool.is_empty():
			continue
		var title: String = pool.pop_at(_rng.randi() % pool.size())
		var relic := _pedestal(title, _prop_pos(p))
		relic.named = true
		relic.label_lift = 14.0 * (made.size() % 2)
		made.append(relic)
	for relic in made:
		relic.taken.connect(func() -> void:
			node.cleared = true
			for other in made:
				if other != relic and is_instance_valid(other):
					other.queue_free())
	if made.is_empty():
		_hud.toast("읽어낼 기억이 더 없다")
	else:
		_hud.toast("하나만 읽을 수 있다")

func _station(at: Vector2, text: String, price: int, act: Callable, art: Texture2D = null) -> void:
	var station := Station.new()
	station.position = at
	station.text = text
	station.price = price
	station.act = act
	station.player = player
	station.art = art
	add_child(station)

func _shop() -> void:
	var goods := [["치유 약병", 25, func() -> void: _heal(int(Run.max_hp * 0.4))],
		["최대 체력 +10", 40, func() -> void:
			Run.max_hp += 10
			player.max_health = Run.max_hp
			_heal(10)],
		["기억 조각", 60, func() -> void: _reward("memory")]]
	var n := 0
	for p in tpl.props:
		if p.k == "merchant":
			var art := AtlasTexture.new()
			art.atlas = load("res://assets/mobs/merchant.png")
			art.region = Rect2(0, 0, 64, 64)
			var sprite := Sprite2D.new()
			sprite.texture = art
			sprite.centered = false
			sprite.position = _prop_pos(p) - Vector2(32, 60)
			add_child(sprite)
		elif p.k == "ware" and n < goods.size():
			_station(_prop_pos(p), goods[n][0], goods[n][1], goods[n][2])
			n += 1

func _rest() -> void:
	for p in tpl.props:
		if p.k in ["campfire", "fountain"]:
			var full: bool = p.k == "fountain"
			_station(_prop_pos(p), "샘: 모두 회복" if full else "모닥불: 절반 회복", 0,
				func() -> void:
					_heal(Run.max_hp if full else Run.max_hp / 2)
					node.cleared = true)

func _chest() -> void:
	for p in tpl.props:
		if p.k == "chest":
			_station(_prop_pos(p), "보물 상자", 0, func() -> void:
				node.cleared = true
				_reward("treasure"), load("res://assets/mobs/icon_chest.png"))

# ---------- 문 ----------

func _check_doors() -> void:
	if _leaving or locked or player.health <= 0:
		return
	var body := player.body_rect()
	for door: Dictionary in doors:
		if door.to < 0:
			continue
		var rect: Rect2 = door.rect
		var reached := false
		match door.side:
			"L": reached = body.position.x <= rect.end.x - 10 and absf(player.position.y - rect.end.y) < rect.size.y
			"R": reached = body.end.x >= rect.position.x + 10 and absf(player.position.y - rect.end.y) < rect.size.y
			"U": reached = body.position.y <= 11 * T and absf(player.position.x - rect.get_center().x) < rect.size.x / 2 + 8
			"D": reached = player.position.y > rect.position.y + 10
		if reached:
			_leaving = true
			Run.at = door.to
			get_tree().reload_current_scene.call_deferred()
			return

func _draw_doors() -> void:
	for door: Dictionary in doors:
		var rect: Rect2 = door.rect
		var open: bool = door.to >= 0 and not locked
		if door.side in ["L", "R"]:
			_doors_node.draw_rect(rect, Color(0.02, 0.01, 0.05, 0.85))
			_doors_node.draw_rect(Rect2(rect.position, Vector2(rect.size.x, 2)), Color("#5a5690"))
			if open:
				_doors_node.draw_rect(Rect2(rect.position, rect.size), Color(1.0, 0.8, 0.4, 0.18))
			else:
				for k in 4:
					_doors_node.draw_rect(Rect2(rect.position.x + 2 + k * 4, rect.position.y, 1, rect.size.y), Color("#8a7ab8"))
		else:
			_doors_node.draw_rect(rect, Color(1.0, 0.8, 0.4, 0.25) if open else Color(0.4, 0.35, 0.6, 0.8))
		if door.to >= 0:
			var next: Dictionary = Run.rooms[door.to]
			var icon: String = "unknown" if next.hidden and next.type != "boss" else DOOR_ICON[next.type]
			var x := clampf(rect.get_center().x, 12, cols * T - 12)
			var y := rect.position.y - 14 if door.side != "U" else 40.0
			var bob := sin(Time.get_ticks_msec() * 0.003 + x) * 1.5
			_doors_node.draw_rect(Rect2(x - 6, y - 6 + bob, 12, 12), Color(0, 0, 0, 0.6))
			_doors_node.draw_texture(_icons[icon], Vector2(x - 4.5, y - 4.5 + bob))

## 어둠, 안개, 독 바닥
func _draw_overlay() -> void:
	match node.mod.get("id", ""):
		"dark":
			var centre := player.position + Vector2(0, -18)
			var radius: float = node.mod.params.light_radius_px * 1.5
			_overlay.draw_arc(centre, radius + 600.0, 0, TAU, 64, Color(0, 0, 0.02, 0.94), 1200.0)
			_overlay.draw_arc(centre, radius - 8.0, 0, TAU, 48, Color(0, 0, 0.02, 0.5), 16.0)
		"fog":
			for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
				enemy.modulate.a = clampf(1.0 - (enemy.position.distance_to(player.position) - 60.0) / node.mod.params.hide_distance_px, 0.12, 1.0)
		"toxic_floor":
			if locked:
				_overlay.draw_rect(Rect2(16, tpl.rf * T - 2, cols * T - 32, 3), Color(0.3, 0.9, 0.3, 0.55))

# ---------- 기타 ----------

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("interact") and node.type == "boss" and node.cleared and not _leaving:
		_leaving = true
		get_tree().change_scene_to_file("res://scenes/town.tscn")

func _on_hit_landed() -> void:
	var camera: Camera2D = player.get_node("Camera")
	var heavy := player.last_heavy
	camera.offset = Vector2((6.0 if heavy else 2.0) * player.facing, 0)
	create_tween().tween_property(camera, "offset", Vector2.ZERO, 0.1)
	Engine.time_scale = 0.05
	await get_tree().create_timer(0.1 if heavy else 0.05, true, false, true).timeout
	Engine.time_scale = 1.0

func _on_player_died() -> void:
	Story.deaths += 1
	Story.just_died = true
	await get_tree().create_timer(1.2).timeout
	get_tree().change_scene_to_file("res://scenes/town.tscn")
