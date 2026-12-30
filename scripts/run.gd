class_name Run
## 챕터 한 판. game/rules의 chapter_graph, template_pool, variants를 따라 방 그래프를 만든다.

static var rooms: Array = [] # {type, depth, tpl, mirror, mask, exits, gx, gy, cleared, visited, mod, seed, used}
static var at := 0
static var hp := 100
static var max_hp := 100
static var coins := 0

static func load_json(name: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string("res://data/%s.json" % name))

static func templates() -> Dictionary:
	var result := {}
	for t in load_json("rooms"):
		result[t.id] = t
	return result

static func room() -> Dictionary:
	return rooms[at]

static func start() -> void:
	Story.grand_cooldowns.clear()
	hp = 100
	max_hp = 100
	coins = 0
	at = 0
	rooms = generate(randi())

static func _pick_weighted(table: Dictionary, rng: RandomNumberGenerator) -> String:
	var total := 0.0
	for key in table:
		total += table[key]
	var roll := rng.randf() * total
	for key: String in table:
		roll -= table[key]
		if roll <= 0.0:
			return key
	return table.keys()[-1]

static func generate(seed_value: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	var graph: Dictionary = load_json("chapter_graph")
	var pools: Dictionary = load_json("template_pool").pools
	var tpls := templates()
	# 모양: 입구 - 갈림(C01/C12) - [전투|기억] - 전투 - 갈림 - [함정|정예, 상점|휴식] - 기억 - 전투/휴식 - 보스
	var elite := rng.randf() < 0.5
	var risk: String = "elite" if elite else "hazard"
	var calm: String = "shop" if rng.randf() < 0.5 else "rest"
	var after := "rest" if elite and calm != "rest" and rng.randf() < 0.7 else "combat"
	var plan := [ # [종류, 깊이, 다음 방 번호, 지도 x, 지도 y]
		["start", 0, [1], 0, 1], ["combat", 1, [2, 3], 1, 1],
		["combat", 2, [4], 2, 0], ["memory", 2, [4], 2, 2],
		["combat", 3, [5], 3, 1], ["combat", 4, [6, 7], 4, 1],
		[risk, 5, [8], 5, 0], [calm, 5, [8], 5, 2],
		["memory", 6, [9], 6, 1], [after, 7, [10], 7, 1], ["boss", 8, [], 8, 1],
	]
	var recent: Array[String] = []
	var vertical := 0
	var result: Array = []
	for i in plan.size():
		var type: String = plan[i][0]
		var depth: int = plan[i][1]
		var id: String = graph.entry_template.id
		if type != "start":
			var forks: bool = plan[i][2].size() > 1
			var sizes: Array = ["1x1", "2x1"] if depth <= 2 else (["2x1", "3x1", "1x2", "2x2"] if depth <= 5 else ["3x1", "2x2", "3x2"])
			var table := {}
			for entry in pools[type]:
				var t: Dictionary = tpls[entry.id]
				if depth < entry.min_depth or depth > entry.max_depth:
					continue
				if forks and not graph.layout.fork_templates.has(entry.id):
					continue
				if vertical >= 2 and ["C07", "C11", "H01"].has(entry.id):
					continue
				table[entry.id] = entry.weight * (2.0 if sizes.has("%dx%d" % [t.size[0], t.size[1]]) else 1.0)
			# 최근 3개 방과 겹치지 않게. 후보가 없으면 창을 줄인다.
			var window := 3
			var open := {}
			while open.is_empty():
				for key in table:
					if window == 0 or not recent.slice(-window).has(key):
						open[key] = table[key]
				if open.is_empty():
					window -= 1
				if window < 0 or table.is_empty():
					open = {pools[type][0].id: 1}
			# 갈림길 틀은 깊이 1에서 C01뿐이다(C12는 깊이 4부터).
			id = _pick_weighted(open, rng)
		if ["C07", "C11", "H01"].has(id):
			vertical += 1
		recent.append(id)
		var tpl: Dictionary = tpls[id]
		var mask := 0
		for k in tpl.opt.size():
			if rng.randf() < 0.5:
				mask |= 1 << k
		result.append({
			"type": type, "depth": depth, "tpl": id, "exits": plan[i][2], "gx": plan[i][3], "gy": plan[i][4],
			"mirror": bool(tpl.mirror) and rng.randf() < 0.5, "mask": mask, "mod": _roll_modifier(type, depth, rng),
			"hazard_on": rng.randf() < (0.15 if depth <= 2 else (0.35 if depth <= 5 else 0.5)),
			"hidden": rng.randf() < 0.15, "cleared": false, "visited": false, "used": {}, "seed": rng.randi(),
		})
	return result

## 구현한 방 효과만 뽑는다(낙석, 불안정한 발판, 메아리는 아직 없다).
static func _roll_modifier(type: String, depth: int, rng: RandomNumberGenerator) -> Dictionary:
	var rules: Dictionary = load_json("modifiers")
	var chance: float = 0.15 if depth <= 1 else (0.35 if depth <= 4 else 0.45)
	if rng.randf() >= chance * rules.chance.by_room_type.get(type, 0):
		return {}
	var table := {}
	var by_id := {}
	for mod in rules.modifiers:
		if depth >= mod.min_depth and mod.types.has(type) and not ["hailstorm", "unstable", "echo"].has(mod.id):
			table[mod.id] = mod.weight
			by_id[mod.id] = mod
	return {} if table.is_empty() else by_id[_pick_weighted(table, rng)]
