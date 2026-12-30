extends SceneTree
## godot --headless --path . -s tests/smoke.gd
## 챕터 생성 규칙, 모든 방 틀 열기, 파도·문·보상, 기술 피해를 검사한다.

var failed := 0
var run: GDScript
var story: GDScript

func _init() -> void:
	_run.call_deferred()

func check(ok: bool, what: String) -> void:
	print(("OK    " if ok else "FAIL  ") + what)
	if not ok:
		failed += 1

func wait(n: int) -> void:
	for i in n:
		await physics_frame

func mutants() -> Array:
	return get_nodes_in_group("mutants")

func enter(index: int) -> void:
	paused = false
	run.at = index
	change_scene_to_file("res://scenes/main.tscn")
	await wait(4)

func _run() -> void:
	run = load("res://scripts/run.gd")
	story = load("res://scripts/story.gd")
	story.test_all_skills = false

	# 챕터 그래프 규칙을 200번 만들어 확인한다.
	var bad := []
	for s in 200:
		var rooms: Array = run.generate(s)
		var types := rooms.map(func(r: Dictionary) -> String: return r.type)
		if rooms.size() != 11 or types.count("combat") < 4 or types.count("combat") > 5 or types.count("memory") != 2 or types[-1] != "boss":
			bad.append("seed %d %s" % [s, types])
		if not ["C01", "C12"].has(rooms[1].tpl) or not ["C01", "C12"].has(rooms[5].tpl):
			bad.append("seed %d 갈림길 틀 %s %s" % [s, rooms[1].tpl, rooms[5].tpl])
	check(bad.is_empty(), "챕터 200개가 방 수·갈림길 규칙을 지킴 %s" % [bad.slice(0, 3)])

	# 방 틀 20개를 반전/비반전으로 모두 연다.
	run.start()
	var base: Dictionary = run.rooms[2]
	var tpls: Dictionary = run.templates()
	var broken := []
	for id: String in tpls:
		for mirror: bool in ([false, true] if tpls[id].mirror else [false]):
			var room := base.duplicate(true)
			room.tpl = id
			room.mirror = mirror
			room.mask = (1 << tpls[id].opt.size()) - 1
			room.type = tpls[id].type
			room.mod = {}
			room.cleared = false
			run.rooms[2] = room
			run.hp = 100
			await enter(2)
			await wait(40)
			if current_scene.player.position.y > tpls[id].rows * 12:
				broken.append(id + " 추락")
	check(broken.is_empty(), "방 틀 %d개 열기 %s" % [tpls.size(), broken])

	# 전투방: 잠김 → 파도 → 클리어 → 문 통과
	run.start()
	await enter(1)
	await wait(60)
	var scene := current_scene
	check(scene.locked and mutants().size() > 0, "입장하면 잠기고 몹 등장 %d" % mutants().size())
	var total := 0
	for i in 40:
		if not scene.locked:
			break
		for enemy in mutants():
			if enemy.alive():
				total += 1
				enemy.take_hit(9999, 0.0)
		await wait(30)
	check(not scene.locked and run.room().cleared, "모두 잡으면 열림 (처치 %d)" % total)
	var door: Dictionary = scene.doors.filter(func(d: Dictionary) -> bool: return d.to >= 0)[0]
	var rect: Rect2 = door.rect
	story.grand_cooldowns["bloom"] = 20.0
	scene.player.position = Vector2(rect.get_center().x, rect.end.y if door.side in ["L", "R"] else 80.0)
	await wait(10)
	check(run.at == door.to, "문으로 다음 방 %d" % run.at)
	check(current_scene.player.cooldown_of("bloom") > 19.0, "방을 옮겨도 대기술 쿨다운 유지")

	# 읽어낸 기술이 적에게 피해를 주는지
	run.start()
	await enter(0)
	for title: String in story.SKILL_OF:
		story.memories.append(title)
	var floor_y: float = current_scene.tpl.rf * 12.0
	var target: Node = load("res://scripts/mutant.gd").new()
	target.setup("skel", false, "")
	target.max_health = 500
	target.health = 500
	current_scene.add_child(target)
	await wait(60) # 등장 예고가 끝날 때까지
	for id: String in ["punch", "sword", "spear", "great", "glaive", "bow", "rise", "short", "hammer", "axe"]:
		var player: Node = current_scene.player
		target.health = 500
		target.position = Vector2(180, floor_y)
		player.position = Vector2(161, floor_y)
		player.facing = 1
		player.skill = ""
		player._cooldowns.clear()
		player._hurt_time = 0.0
		player.health = 100
		player._invulnerable = 999.0
		await wait(3)
		player.use_skill(id)
		await wait(70)
		check(target.health < 500, "%s 피해 %d" % [id, 500 - target.health])

	# X 연타는 콤보, ↑+X는 띄우기, Shift는 대시다.
	var hero: Node = current_scene.player
	story.slots[10] = "sword"
	var seen := []
	target.health = 500
	target.position = Vector2(200, floor_y)
	hero.position = Vector2(176, floor_y)
	hero.facing = 1
	hero.skill = ""
	hero._cooldowns.clear()
	await wait(30)
	for i in 90:
		if i % 9 == 0:
			Input.action_press("attack")
		elif i % 9 == 3:
			Input.action_release("attack")
		await physics_frame
		if hero.skill != "" and not seen.has(hero.skill):
			seen.append(hero.skill)
		target.position.x = hero.position.x + 24.0
	Input.action_release("attack")
	check(seen.slice(0, 3) == ["sword", "sword2", "sword3"], "3타 콤보 %s 피해 %d" % [seen, 500 - target.health])
	await wait(60)
	hero._cooldowns.clear()
	target.health = 500
	target.position = Vector2(hero.position.x + 22.0, floor_y)
	await wait(20)
	hero.facing = 1
	Input.action_press("interact")
	Input.action_press("attack")
	var top := floor_y
	for i in 30:
		await physics_frame
		top = minf(top, target.position.y)
	Input.action_release("attack")
	Input.action_release("interact")
	check(top < floor_y - 30, "띄우기 높이 %d" % int(floor_y - top))
	await wait(60)
	hero.position = Vector2(80, floor_y)
	hero.velocity = Vector2.ZERO
	await wait(5)
	var from: float = hero.position.x
	hero.facing = 1
	Input.action_press("dash")
	await wait(2)
	Input.action_release("dash")
	await wait(14)
	check(hero.position.x - from > 40.0, "대시 거리 %d" % int(hero.position.x - from))

	# 대검 4타
	await wait(60)
	hero.position = Vector2(80, floor_y)
	hero.velocity = Vector2.ZERO
	hero._cooldowns.clear()
	hero.skill = ""
	story.slots[10] = "great"
	target.health = 500
	seen = []
	await wait(20)
	hero.facing = 1
	for i in 140:
		if i % 9 == 0:
			Input.action_press("attack")
		elif i % 9 == 3:
			Input.action_release("attack")
		await physics_frame
		if hero.skill != "" and not seen.has(hero.skill):
			seen.append(hero.skill)
		target.position = Vector2(hero.position.x + 28.0, minf(target.position.y, floor_y))
	Input.action_release("attack")
	check(seen.slice(0, 4) == Skills.ground_chain("great"), "대검 4타 %s 피해 %d" % [seen, 500 - target.health])

	# 무기마다 3타·띄우기·공중 연타. 무기는 X에만 놓는다.
	var skills: GDScript = load("res://scripts/skills.gd")
	for weapon: String in ["great", "short", "bow", "hammer", "axe", "spear"]:
		for key: String in ["attack"]:
			await wait(70)
			story.slots.fill("")
			story.slots[10] = weapon
			hero.position = Vector2(80, floor_y)
			hero.velocity = Vector2.ZERO
			hero._cooldowns.clear()
			hero.skill = ""
			hero.facing = 1
			target.health = 500
			seen = []
			await wait(10)
			for i in 200:
				if i % 9 == 0:
					Input.action_press(key)
				elif i % 9 == 3:
					Input.action_release(key)
				await physics_frame
				if hero.skill != "" and not seen.has(hero.skill):
					seen.append(hero.skill)
				target.position = Vector2(hero.position.x + 26.0, minf(target.position.y, floor_y))
			Input.action_release(key)
			var chain: Array = skills.ground_chain(weapon)
			check(seen.slice(0, chain.size()) == chain and target.health < 500, "%s(%s) 콤보 %s 피해 %d" % [weapon, key, seen.slice(0, chain.size()), 500 - target.health])
		# 공중
		await wait(70)
		hero.position = Vector2(80, floor_y - 40)
		hero.velocity = Vector2.ZERO
		hero._cooldowns.clear()
		hero.skill = ""
		story.slots[10] = weapon
		await wait(2) # 옮긴 뒤 공중 판정이 반영될 때까지
		Input.action_press("attack")
		await wait(4)
		var air: String = hero.skill
		Input.action_release("attack")
		await wait(70)
		hero._cooldowns.clear()
		hero.position = Vector2(80, floor_y)
		await wait(10)
		Input.action_press("interact")
		Input.action_press("attack")
		await wait(4)
		var up: String = hero.skill
		Input.action_release("attack")
		Input.action_release("interact")
		check(air == weapon + "_air1" and up == weapon + "_up", "%s 공중 %s 띄우기 %s" % [weapon, air, up])
	story.slots.fill("")
	story.slots[10] = "great"

	# 공중에서 ↓+X: 내려찍기
	await wait(40)
	hero.position = Vector2(200, floor_y - 40) # 발판 아래
	hero.velocity = Vector2.ZERO
	hero.skill = ""
	target.health = 500
	target.position = Vector2(232, floor_y)
	await wait(2)
	Input.action_press("move_down")
	Input.action_press("attack")
	await wait(3)
	Input.action_release("attack")
	Input.action_release("move_down")
	var struck_by := []
	for i in 40:
		await physics_frame
		if not struck_by.has(hero.skill):
			struck_by.append(hero.skill)
	check(struck_by.has("plunge") and absf(hero.position.y - floor_y) < 2.0 and target.health < 500, "내려찍기 착지 충격파 피해 %d y=%.0f/%.0f %s" % [500 - target.health, hero.position.y, floor_y, hero.skill])

	Engine.time_scale = 1.0
	print("실패 %d건" % failed)
	quit(1 if failed else 0)
