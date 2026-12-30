extends SceneTree
## godot --headless --fixed-fps 60 --path . -s tests/practice.gd

const FLOOR := 224.0
const ORIGIN := Vector2(140, FLOOR)
const HP := 3000

var failed := 0
var arena := Node2D.new()
var player: Player
var foe: Mutant

func _init() -> void:
	_run.call_deferred()

func _check(ok: bool, label: String) -> void:
	print(("OK    " if ok else "FAIL  ") + label)
	if not ok:
		failed += 1

func _wait(frames: int) -> void:
	for i in frames:
		await physics_frame

func _wait_for_skill(id: String, frames: int) -> bool:
	for i in frames:
		if player.skill == id:
			return true
		await physics_frame
	return player.skill == id

func _wait_for_art(id: String, frames: int) -> bool:
	for i in frames:
		if player.arts.casting() and player.arts._art == id:
			return true
		await physics_frame
	return false

func _key(action: String) -> void:
	var event := InputEventAction.new()
	event.action = action
	event.pressed = true
	Input.parse_input_event(event)
	await _wait(2)
	event = event.duplicate()
	event.pressed = false
	Input.parse_input_event(event)
	await _wait(2)

func _physical_key(key: Key) -> void:
	var event := InputEventKey.new()
	event.physical_keycode = key
	event.pressed = true
	Input.parse_input_event(event)
	await _wait(2)
	event = event.duplicate()
	event.pressed = false
	Input.parse_input_event(event)
	await _wait(2)

func _floor_box(at: Vector2, size: Vector2) -> void:
	var terrain := StaticBody2D.new()
	terrain.position = at
	terrain.collision_layer = 1
	var collider := CollisionShape2D.new()
	var shape := RectangleShape2D.new()
	shape.size = size
	collider.shape = shape
	terrain.add_child(collider)
	arena.add_child(terrain)

func _spawn_hero() -> void:
	player = load("res://scenes/player.tscn").instantiate()
	player.position = ORIGIN
	arena.add_child(player)

func _place(offset := 23.0) -> void:
	player.position = ORIGIN
	player.velocity = Vector2.ZERO
	player.facing = 1
	player.skill = ""
	player._queued = ""
	player.arts.cancel()
	player._cooldowns.clear()
	Story.grand_cooldowns.clear()
	foe.position = ORIGIN + Vector2(offset, 0)
	foe.velocity = Vector2.ZERO
	foe.health = HP
	foe.state = Mutant.State.CHASE
	await _wait(5)

func _combo(id: String) -> void:
	await _place()
	Story.assign(Skills.BASIC_SLOT, id)
	var chain := Skills.ground_chain(id)
	var seen: Array[String] = []
	for frame in 174:
		if frame % 8 == 0:
			Input.action_press("attack")
		elif frame % 8 == 3:
			Input.action_release("attack")
		await physics_frame
		if player.skill != "" and (seen.is_empty() or seen[-1] != player.skill):
			seen.append(player.skill)
	Input.action_release("attack")
	_check(seen.slice(0, chain.size()) == chain, "%s 콤보 %s" % [id, seen.slice(0, chain.size())])

func _run() -> void:
	InputSetup.register()
	Story.grant_all()
	root.add_child(arena)
	_floor_box(Vector2(350, FLOOR + 16), Vector2(700, 32))
	_floor_box(Vector2(540, FLOOR - 65), Vector2(10, 130))
	_spawn_hero()
	await _wait(5)

	var film := Vector2i(480, 270)
	var origin := Vector2(158, 204)
	for id: String in ["hole", "bloom"]:
		var tint := PracticeArt.sample(id, 2.1, "screen_back")
		_check(tint.size() == 7 and Vector2i(tint[3], tint[4]) == film, "%s 화면 전체 오버레이" % id)
	for size: Vector2 in [Vector2(480, 270), Vector2(390, 736), Vector2(1280, 720)]:
		var screen := Rect2(Vector2(6, 13), size)
		for face: float in [-1.0, 1.0]:
			var placement := PracticeArt.screen_placement(screen, face)
			var a := placement * -origin
			var b := placement * (Vector2(film) - origin)
			_check(Rect2(a, b - a).abs().is_equal_approx(screen), "화면 여백·배율·좌우 %s / %s" % [size, face])

	await _key("skill_window")
	var window := player.get_node("SkillWindow")
	_check(window.visible and window.page_count() >= 4, "K 기술창 페이지")
	await _physical_key(KEY_PAGEDOWN)
	_check(window.page == 1 and window.picked() != "", "다음 페이지 기술 선택")
	var chosen: String = window.picked()
	await _physical_key(KEY_R)
	_check(Story.slots[3] == chosen, "다음 페이지 기술을 R에 장착")
	await _key("skill_window")

	foe = Mutant.new()
	foe.setup("skel", false, "")
	foe.max_health = HP
	foe.health = HP
	foe.position = ORIGIN + Vector2(23, 0)
	arena.add_child(foe)
	await _wait(53)

	for id: String in ["twin", "chain", "punch"]:
		await _combo(id)

	await _place()
	Story.assign(Skills.BASIC_SLOT, "great")
	Story.assign(0, "twin_disc")
	await _key("skill1")
	await _wait(11)
	_check(is_instance_valid(player.arts._disc) and Story.slots[Skills.BASIC_SLOT] == "great", "개별 단축키로 양날창을 투척하고 X에는 대검 유지")
	await _key("skill1")
	_check(player.arts._disc.returning, "투척에 등록한 같은 키로 양날창 회수")
	await _wait(75)

	await _place()
	Story.assign(0, "great_heavy")
	Input.action_press("attack")
	await _wait(74)
	_check(player.skill != "great_heavy" and player.cooldown_of("great_heavy") == 0.0, "X 길게 누르기는 등록 기술을 발동하지 않음")
	Input.action_release("attack")
	await _place()
	Input.action_press("skill1")
	await _wait(48)
	_check(player.skill == "great_heavy" and player.arts._charge >= 0.6, "등록한 키를 길게 눌러 대검 충전")
	Input.action_release("skill1")
	await _wait(58)
	_check(foe.health < HP, "충전 공격 피해")

	await _place()
	Story.assign(0, "fist_dragon")
	Story.assign(1, "sword_rapid")
	Story.assign(2, "great_leap")
	await _key("skill1")
	await _key("skill2")
	_check(player.skill == "fist_dragon" and player._queued == "sword_rapid", "띄우기 명중 전에 입력한 다음 기술을 예약")
	var air_slash := await _wait_for_skill("sword_rapid", 16)
	_check(air_slash and not player.is_on_floor(), "어퍼컷 뒤 연속 베기가 공중에서 이어짐")
	await _key("skill3")
	_check(await _wait_for_skill("great_leap", 28) and player.arts._air, "연속 베기 뒤 직접 누른 도약 강타가 공중에서 이어짐")
	_check(player.arts.effects._active.any(func(effect: Dictionary) -> bool: return effect.id == "sword_rapid_tap"), "연계해도 앞선 연속 베기의 잔상이 이어짐")
	var landed := await _wait_for_art("land_great", 90)
	await _wait(14)
	_check(landed and player.is_on_floor() and player.skill == "great_leap", "도약 강타가 실제 착지 뒤에도 충격파와 자세를 재생")

	await _place()
	await _key("skill2")
	_check(player.skill == "sword_rapid" and player.cooldown_of("fist_dragon") == 0.0, "먼저 누른 연속 베기가 독립 실행")
	await _key("skill1")
	_check(await _wait_for_skill("fist_dragon", 28), "반대 순서에서도 누른 순서대로 연결")
	_check(not Story.owned().has("mixed_rush") and not Story.owned().has("mixed"), "시연용 혼합 콤보는 등록 목록에서 제외")

	await _place(26)
	player._invulnerable = 10.0
	Story.assign(0, "fist_barrage")
	await _key("skill1")
	_check(player.arts._art == "fist_barrage_tap", "짧게 누르면 원본의 짧은 연타 영상을 재생")
	await _wait(ceili(PracticeArt.event("fist_barrage_tap", "finish", 0.0) * 60.0))
	_check(player.skill == "fist_barrage" and player.arts._last_hit > 0.0, "연타 마무리 타격 뒤에도 회복 동작을 재생")

	await _place(39)
	Story.assign(0, "great_drag")
	await _key("skill1")
	var drag_finish := await _wait_for_art("great_drag_finish", 48)
	await _wait(12)
	_check(drag_finish and player.skill == "great_drag" and player.arts._beat == 1, "끌며 돌진한 뒤 올려베기와 후속 효과를 재생")

	await _place(72)
	Story.assign(0, "sword_moon")
	await _key("skill1")
	await _wait(80)
	await _key("skill2")
	_check(player.skill == "sword_moon" and not player.arts._storm.is_empty(), "대발도 첫 베기에서 후속 베기 전까지 시전 유지")
	await _wait(32)
	_check(player.skill == "sword_moon" and player.arts._storm.is_empty(), "대발도 납도 후속 베기 뒤에도 원본 잔상 재생")

	await _place(80)
	player.health = 80
	Story.assign(0, "grave")
	await _key("skill1")
	_check(player.health == 56 and player.cooldown_of("grave") > 29.8, "망자 소환 80 → 56, 쿨다운 30초")
	await _wait(ceili(PracticeArt.duration("grave") * 60.0))
	_check(player.arts._legion.size() == 5, "망자 다섯 소환")
	await _wait(60)
	_check(foe.health < HP, "망자가 독립적으로 공격")
	var before := foe.health
	var remaining := player.cooldown_of("grave")
	await _key("skill1")
	await _wait(80)
	_check(player.arts._legion.is_empty() and foe.health < before, "재입력으로 망자 폭발")
	_check(player.health == 56 and player.cooldown_of("grave") < remaining, "망자 폭발은 체력을 다시 쓰거나 쿨다운을 초기화하지 않음")
	await _key("skill1")
	_check(player.skill == "" and player.health == 56 and player.arts._legion.is_empty(), "쿨다운 동안 망자 재소환 차단")

	await _place(93)
	player.health = 53
	Story.assign(1, "hole")
	var from := foe.position.x
	await _key("skill2")
	_check(player.health == 47 and player.cooldown_of("hole") > 29.8, "블랙홀 53 → 47, 쿨다운 30초")
	await _wait(ceili((PracticeArt.event("hole", "open", 2.0) + 0.85) * 60))
	_check(not player.arts._hole.is_empty() and foe.position.x > from + 7.0 and foe.health < HP, "블랙홀이 적을 끌어당기고 피해")
	player._invulnerable = 0.0
	player.take_hit(1, 0.0)
	_check(player.skill == "" and player.arts.effects._active.any(func(effect: Dictionary) -> bool: return effect.id == "hole"), "시전자 피격 후에도 열린 블랙홀의 원본 효과가 유지")
	player.health = 47
	await _wait(200)
	_check(player.arts._hole.is_empty() and foe.health < HP - 56, "블랙홀 폭발 후 종료")
	await _key("skill2")
	_check(player.skill == "" and player.health == 47, "쿨다운 중 블랙홀은 비용을 차감하지 않음")

	await _place(70)
	Story.assign(2, "bloom")
	await _key("skill3")
	_check(player.health == 47 and player.cooldown_of("bloom") > 29.8, "벚꽃 발도 쿨다운 30초")
	await _wait(ceili((PracticeArt.event("bloom", "cut", 2.65) + 0.15) * 60.0))
	_check(not player.arts._storm.is_empty() and foe.health <= HP - 62, "벚꽃 발도 피해와 꽃보라")
	await _wait(190)
	_check(player.arts._storm.is_empty(), "꽃보라 종료")

	await _place()
	player.health = 1
	await _key("skill1")
	await _key("skill2")
	_check(player.skill == "" and player.health == 1 and player.cooldown_of("grave") == 0.0 and player.cooldown_of("hole") == 0.0, "비용을 낼 수 없으면 시전과 쿨다운 시작을 차단")

	await _place(60)
	Story.assign(0, "bow_still")
	await _key("skill1")
	for i in 3:
		await _key("skill1")
	_check(player.arts._shots.size() == 4 and foe._slow_scale == 0.0, "시간 정지 화살 방향·연사 입력")
	await _wait(173)
	_check(player.skill == "bow_still" and not player.arts._shots.is_empty(), "시간 정지 연사가 화살을 놓는 동작까지 이어짐")
	await _wait(20)
	_check(player.skill == "bow_still" and player.arts._shots.is_empty(), "시간 정지 화살이 움직인 뒤에도 마무리 자세와 화면 효과 재생")
	await _wait(ceili(PracticeArt.duration("bow_still") * 60.0 + 24.0))
	_check(player.arts._shots.is_empty() and foe.health < HP, "시간 정지 해제 후 화살 피해")

	var missed: Array[String] = []
	for id: String in PracticeMoves.DATA:
		if Skills.is_basic(id):
			continue
		await _place()
		player.health = player.max_health
		player._invulnerable = 10.0
		player.arts._sequence.clear()
		Story.assign(0, id)
		await _key("skill1")
		if player.skill != id:
			missed.append(id)
		await _wait(maxi(225, ceili(PracticeArt.duration(id) * 60) + 5))
	_check(missed.is_empty(), "스킬 전체를 장착해 단축키로 발동 %s" % [missed])

	quit(1 if failed else 0)
