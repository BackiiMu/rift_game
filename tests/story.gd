extends SceneTree
## godot --headless --path . -s tests/story.gd
## 마을 도입 → 유품 읽기 → 균열 진입 → 던전 대사 → 죽음 → 마을 귀환

var failed := 0
# 클래스 이름을 직접 쓰면 -s 실행 때 먼저 컴파일되어 입력 등록 전에 걸릴 수 있어 늦게 불러온다.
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

func press(action: String) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = true
	Input.parse_input_event(event)
	await wait(2)
	event = event.duplicate()
	event.pressed = false
	Input.parse_input_event(event)
	await wait(3)

func press_key(code: Key) -> void:
	var event := InputEventKey.new()
	event.physical_keycode = code
	event.keycode = code
	event.pressed = true
	Input.parse_input_event(event)
	await wait(2)
	event = event.duplicate()
	event.pressed = false
	Input.parse_input_event(event)
	await wait(3)

func dialogue() -> Node:
	for child in current_scene.get_children():
		if child.has_method("advance") and child.visible:
			return child
	return null

func close_dialogue() -> int:
	var count := 0
	while dialogue() != null and count < 20:
		await press("interact")
		count += 1
	await wait(5)
	return count

func _run() -> void:
	story = load("res://scripts/story.gd")
	story.test_all_skills = false
	change_scene_to_file("res://scenes/town.tscn")
	await wait(10)
	check(dialogue() != null and paused, "도입 대사가 열리고 게임이 멈춤")
	var n := await close_dialogue()
	check(n == story.INTRO.size() and not paused, "도입 %d줄 넘김" % n)

	await wait(20)
	var player: Node2D = current_scene.player
	check(player.is_on_floor(), "마을 착지 y=%.0f" % player.position.y)
	player.position.x = story.TOWN_RELICS[0][0]
	await wait(5)
	await press("interact")
	check(dialogue() != null, "유품의 기억이 열림")
	await close_dialogue()
	check(story.memories.size() == 1, "읽은 기억 1")
	check(story.slots[10] == "sword" and current_scene.player.skill == "sword", "검의 기억을 읽으면 X에 쥐고 바로 펼침")
	await wait(60)

	# 스킬창: K로 열고, 기본 공격은 X에만, 스킬은 Q~C에만 놓인다.
	await press("skill_window")
	var window: CanvasLayer = player.get_node("SkillWindow")
	check(window.visible and paused, "K로 스킬창 열림")
	window.set_tab(1)
	check(window.items() == ["great", "sword", "punch"], "기본 공격 탭 %s" % [window.items()])
	await press_key(KEY_D)
	check(story.slots[6] == "", "기본 공격은 스킬 칸에 안 놓임")
	await press_key(KEY_X)
	check(story.slots[10] == "great", "X를 눌러 대검 장착")
	story.memories.append("문지기의 유해")
	window.set_tab(2)
	await press_key(KEY_C)
	check(story.slots[9] == "glaive", "양날창을 C에 놓음")
	await press_key(KEY_X)
	check(story.slots[10] == "great", "스킬은 X에 안 놓임")
	await press_key(KEY_ENTER)
	check(window.registering, "Enter로 등록 대기")
	await press_key(KEY_Q)
	check(story.slots[0] == "glaive" and story.slots[9] == "", "Q로 옮김")
	await press_key(KEY_DELETE)
	check(story.slots[0] == "", "Delete로 비움")
	window.set_tab(0)
	check(window.items().is_empty(), "패시브는 아직 없음")
	await press("skill_window")
	check(not window.visible and not paused, "K로 닫힘")
	var foe := Node2D.new()
	foe.add_to_group("mutants")
	current_scene.add_child(foe)
	await press("skill_window")
	check(not window.visible and not paused, "적이 있으면 안 열림")
	foe.free()

	player.position.x = 868
	await wait(5)
	await press("interact")
	await wait(30)
	check(current_scene.name == "Main", "균열로 던전 진입")
	check(not paused, "던전에서는 대사가 전투를 막지 않음")

	current_scene.player.take_hit(999, 0.0)
	await wait(150)
	check(current_scene.name == "Town" and story.deaths == 1, "쓰러지면 마을로 귀환")
	check(dialogue() != null, "되살린 목소리")
	await close_dialogue()
	check(not paused, "다시 조작 가능")

	print("실패 %d건" % failed)
	quit(1 if failed else 0)
