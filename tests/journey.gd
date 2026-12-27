extends SceneTree
## godot --headless --path . -s tests/journey.gd
## 프롤로그 → 균열 → 납골당 낙하 → 성당 → 문 → 보스전(쓰러짐, 다시 도전, 처치)

var failed := 0
var J: GDScript

func _init() -> void:
	_run.call_deferred()

func check(ok: bool, what: String) -> void:
	print(("OK    " if ok else "FAIL  ") + what)
	if not ok:
		failed += 1

func wait(sec: float) -> void:
	for i in maxi(1, int(sec * 60)):
		await physics_frame

func until(condition: Callable, limit: float) -> bool:
	for i in int(limit * 60):
		if condition.call():
			return true
		await physics_frame
	return false

func press(action: String) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = true
	Input.parse_input_event(event)
	await wait(0.05)
	event = event.duplicate()
	event.pressed = false
	Input.parse_input_event(event)
	await wait(0.05)

func scene_is(area: String) -> bool:
	return current_scene != null and current_scene.name == "Journey" and J.area == area

func _run() -> void:
	J = load("res://scripts/journey/journey.gd")
	change_scene_to_file(ProjectSettings.get_setting("application/run/main_scene"))
	await wait(0.5)
	check(scene_is("prologue") and current_scene.mode == "cutscene", "시작하면 프롤로그 컷씬")
	var j := current_scene
	check(not j.player.visible, "컷씬 동안 조작 캐릭터는 숨김")
	j.scene.t = 30.0
	check(await until(func() -> bool: return j.player.visible, 4.0), "변이 뒤 검은 주인공 등장")
	await press("ui_cancel")
	check(await until(func() -> bool: return j.mode == "walk", 2.0), "컷씬을 건너뛰면 걷기 시작")

	Input.action_press("move_right")
	check(await until(func() -> bool: return j.mode == "warp", 20.0), "오른쪽으로 걸어 균열 도착")
	Input.action_release("move_right")
	check(await until(func() -> bool: return scene_is("ossuary") and current_scene.mode == "fall", 4.0), "납골당으로 떨어짐")
	j = current_scene
	check(await until(func() -> bool: return j.mode == "walk", 8.0), "착지 뒤 조작 가능")

	Input.action_press("move_right")
	var reached := await until(func() -> bool: return j.mode == "leave", 30.0)
	check(reached, "시체 산을 넘어 오른쪽 끝까지 (x=%.0f)" % (j.player.position.x if is_instance_valid(j) else 0.0))
	Input.action_release("move_right")
	check(await until(func() -> bool: return scene_is("cathedral") and current_scene.mode == "walk", 5.0), "폐허 성당 도착")
	j = current_scene
	await press("interact")
	check(j.boss == null, "문 앞이 아니면 아무 일 없음")
	Input.action_press("move_right")
	check(await until(func() -> bool: return j.player.position.x >= J.DOOR_X * SceneArt.S - 6, 25.0), "문까지 걸어감")
	Input.action_release("move_right")
	await press("interact")
	check(j.mode == "intro" and j.boss != null, "문을 열려 하면 보스 등장")
	check(await until(func() -> bool: return j.mode == "fight", 6.0), "보스전 시작")
	var boss: Node2D = j.boss
	check(j.player.position.x < boss.position.x - 150 and j.player.is_on_floor(), "주인공은 뒤로 물러남")

	# 패턴마다 딜 시간이 생긴다.
	boss.auto = false
	for attack in ["slam", "sweep", "thrust"]:
		boss._begin(boss._arms[1], attack)
		j.player._invulnerable = 0.0
		check(await until(func() -> bool: return boss._arms[1].state == "open", 3.0), "%s 뒤 딜 시간" % attack)
		await until(func() -> bool: return boss._arms[1].state == "idle", 4.0)
	check(boss._clap(), "합장 시작")
	check(await until(func() -> bool: return boss._arms[0].state == "open", 3.0), "합장 뒤 딜 시간")
	await until(func() -> bool: return boss._arms[0].state == "idle", 4.0)
	boss._erupt()
	check(await until(func() -> bool: return boss._eruptions.any(func(e: Dictionary) -> bool: return e.part != null), 3.0), "솟은 손은 때릴 수 있음")
	await until(func() -> bool: return boss._eruptions.is_empty(), 8.0)

	# X 기본 공격이 실제로 들어간다.
	var before: int = boss.health
	j.player.position.x = boss.position.x - 72
	j.player.facing = 1
	await wait(0.2)
	await press("attack")
	await wait(1.0)
	check(boss.health < before, "기본 공격이 보스에게 들어감 (%d → %d)" % [before, boss.health])

	# 내려치기에 맞으면 피해를 입는다.
	j.player._invulnerable = 0.0
	j.player.position.x = boss.position.x - 150
	await wait(0.3)
	var hp: int = j.player.health
	boss._begin(boss._arms[1], "slam")
	await wait(1.3)
	check(j.player.health < hp, "내려치기 피해 (%d → %d)" % [hp, j.player.health])

	j.player._invulnerable = 0.0
	j.player.take_hit(999, 0.0)
	check(await until(func() -> bool: return scene_is("cathedral") and current_scene != j and current_scene.mode == "walk", 6.0), "쓰러지면 성당에서 다시")
	j = current_scene
	check(j.player.health == j.player.max_health and j.boss == null, "체력 회복, 프롤로그는 반복하지 않음")
	check(absf(j.player.position.x - J.DOOR_X * SceneArt.S) < 120, "문 앞에서 시작")

	j.player.position.x = J.DOOR_X * SceneArt.S
	await wait(0.2)
	await press("interact")
	await until(func() -> bool: return j.mode == "fight", 6.0)
	boss = j.boss
	boss.take_hit(boss.max_health / 2 + 1, 0.0)
	check(boss.phase_two, "체력 절반에서 2페이즈")
	await wait(12.0)
	check(is_instance_valid(boss) and boss.alive(), "2페이즈 자동 공격 12초 동작")
	await wait(0.1)
	j.player.health = j.player.max_health
	boss.take_hit(99999, 0.0)
	check(not boss.alive(), "보스 처치")
	check(await until(func() -> bool: return j.mode == "after", 6.0), "처치 뒤 마무리")

	print("실패 %d건" % failed)
	quit(1 if failed else 0)
