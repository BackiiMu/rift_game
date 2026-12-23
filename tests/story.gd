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
	check(story.slots[0] == "sword" and current_scene.player.skill == "sword", "검 기술을 얻고 바로 펼침")
	await wait(60)
	await press("skill1")
	check(current_scene.player.skill == "sword", "Q로 다시 사용")

	# 스킬창: K로 열고, 카드를 골라 키를 누르면 옮겨진다.
	await press("skill_window")
	var window: CanvasLayer = player.get_node("SkillWindow")
	check(window.visible and paused, "K로 스킬창 열림")
	window.selected = "sword"
	var key := InputEventKey.new()
	key.physical_keycode = KEY_D
	key.pressed = true
	Input.parse_input_event(key)
	await wait(3)
	check(story.slots[6] == "sword" and story.slots[0] == "", "검을 D로 옮김")
	window.selected = "sword"
	key = key.duplicate()
	key.physical_keycode = KEY_X
	Input.parse_input_event(key)
	await wait(3)
	check(story.slots[9] == "sword" and story.slots[6] == "great", "X와 맞바꿈")
	story.reset_slots()
	check(story.slots[9] == "great" and story.slots[0] == "sword", "기본 배치 복원")
	await press("skill_window")
	check(not window.visible and not paused, "K로 닫힘")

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
