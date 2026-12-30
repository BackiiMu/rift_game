class_name PracticeCombat
extends Node2D
## 단축키 기술의 타이밍과 방 안에 남는 공격을 처리한다.

# 연타의 타수, 간격, 타격별 피해, 범위. 마지막 타격은 별도로 처리한다.
const REPEATS := {
	"spear_flurry": [5, 0.12, 6, Rect2(3, -39, 65, 32)],
	"spear_spin": [6, 0.17, 8, Rect2(-43, -47, 86, 44)],
	"twin_both": [3, 0.16, 13, Rect2(0, -39, 69, 34)],
	"twin_wheel": [6, 0.16, 9, Rect2(-44, -46, 88, 43)],
	"twin_split": [7, 0.062, 7, Rect2(-31, -49, 83, 48)],
	"great_whirl": [6, 0.16, 10, Rect2(-49, -52, 98, 48)],
	"sword_rapid": [7, 0.13, 8, Rect2(-6, -53, 64, 50)],
	"chain_whirl": [6, 0.16, 8, Rect2(-61, -47, 122, 46)],
	"fist_barrage": [7, 0.125, 6, Rect2(0, -37, 42, 33)],
	"fist_cyclone": [6, 0.16, 9, Rect2(-36, -42, 72, 39)],
}
const FINISHERS := {
	"spear_flurry": [22, Rect2(0, -43, 93, 37)],
	"twin_wheel": [21, Rect2(-65, -44, 130, 42)],
	"twin_split": [26, Rect2(-38, -57, 105, 55)],
	"great_whirl": [30, Rect2(-62, -47, 124, 47)],
	"fist_barrage": [20, Rect2(-4, -43, 58, 38)],
	"fist_cyclone": [22, Rect2(-40, -48, 80, 46)],
}
const CHAINED := ["sword_iaido", "bow_backstep"]
const ASCENTS := ["spear_lift", "twin_helix", "fist_dragon"]
const LEAPS := ["spear_vault", "great_leap"]
const SOURCE_TIMING := ["sword_moon", "bow_still", "bow_rain", "great_leap", "spear_vault", "great_drag"]

var player: Player
var effects := PracticeEffects.new()
var pact_time := 0.0

var _id := ""
var _action := ""
var _elapsed := 0.0
var _duration := 0.0
var _cue := 0.0
var _beat := 0
var _art := ""
var _art_start := 0.0
var _last_hit := 0.0
var _charge := 0.0
var _charging := false
var _aim := Vector2.RIGHT
var _motion := Vector2.ZERO
var _motion_until := 0.0
var _falling := false
var _air := false
var _sequence := {}
var _shots: Array[Vector2] = []
var _rain := {}
var _cast_at := Vector2.ZERO
var _plunge_style := "sword"
var _spear: Arrow
var _disc: Arrow
var _bound: Mutant
var _bound_time := 0.0
var _bound_kind := ""
var _hole := {}
var _storm := {}
var _legion: Array[Dictionary] = []

func _ready() -> void:
	player = get_parent()
	add_child(effects)
	effects.z_index = 20

func casting() -> bool:
	return _id != "" and player.skill == _id

func locks_caster() -> bool:
	return casting() and _id in PracticeMoves.GRAND

func can_chain() -> bool:
	# 연타의 마지막 타격, 차지 발동, 도약의 착지까지 처리한 뒤 이어간다.
	if _id == "sword_rapid":
		return _elapsed >= PracticeArt.event(_art, "recover", _duration) + 0.08
	if locks_caster() or _id in SOURCE_TIMING or REPEATS.has(_id) or _charging:
		return false
	return _beat > 0 and _elapsed >= _cue + 0.06 and _elapsed >= _motion_until

func follow_up(id: String) -> bool:
	match id:
		"grave":
			if _legion.is_empty():
				return false
			for i in _legion.size():
				if not _legion[i].has("detonate"):
					_legion[i].detonate = maxf(0.0, _legion[i].age) + i * 0.13
			return true
		"bow_still":
			if casting() and _id == id and _elapsed < PracticeArt.event(id, "lower", _duration):
				if _shots.size() < 10:
					_set_still_arrow(player.attack_direction())
				return true
		"spear_throw":
			if _live(_spear):
				if player.attack_direction(false).y > 0.0:
					_spear.recall()
				elif player._cancellable():
					var to := _spear.position - _hand()
					_spear.recall()
					_start_motion_skill(id, "rise", to.limit_length(138.0) / 0.29, 0.29)
				else:
					return false
				return true
		"twin_disc":
			if _live(_disc):
				_disc.recall()
				return true
		"fist_grab":
			if _bound_kind == id and _bound_time > 0.0 and player._cancellable():
				_finish_grab(player.attack_direction(false).y)
				return true
	return false

func continuation(id: String) -> bool:
	return _sequence.has(id) and _sequence[id].left > 0.0

func recast_ready(id: String) -> bool:
	match id:
		"grave":
			return not _legion.is_empty()
		"spear_throw":
			return _live(_spear)
		"twin_disc":
			return _live(_disc)
		"bow_still":
			return casting() and _id == id and _elapsed < PracticeArt.event(id, "lower", _duration) and _shots.size() < 10
		"fist_grab":
			return _bound_kind == id and _bound_time > 0.0
	return continuation(id)

func start(id: String, action: String) -> void:
	var data: Dictionary = PracticeMoves.DATA[id]
	cancel()
	_id = id
	_action = action
	_elapsed = 0.0
	_cue = data.cue
	_duration = data.time
	_beat = 0
	_art = ""
	_art_start = 0.0
	_last_hit = 0.0
	_charge = 0.0
	_charging = data.get("hold", "") == "charge"
	_aim = player.attack_direction()
	if not is_zero_approx(_aim.x):
		player.facing = int(signf(_aim.x))
	_cast_at = player.position
	effects.cast_at(_cast_at, player.facing)
	if id in PracticeMoves.GRAND:
		_duration = PracticeArt.duration(id)
		match id:
			"grave":
				_cue = PracticeArt.clip(id).cue
			"hole":
				_cue = PracticeArt.event(id, "open", _cue)
			"bloom":
				_cue = PracticeArt.event(id, "cut", _cue)
	elif id in SOURCE_TIMING or REPEATS.has(id):
		_use_recording(id)
		if id == "bow_rain":
			_cue = PracticeArt.event(id, "signal", _cue)
	_air = not player.is_on_floor()
	if _air and id in ASCENTS:
		_sequence.erase(id)
	_falling = false
	_motion = Vector2.ZERO
	_motion_until = 0.0
	player.skill = id
	player.velocity.x = 0.0
	_play("bow_air3" if id == "bow_slide" and _air else data.anim, _duration)
	if _air and id in LEAPS:
		_begin_leap_dive()
	if id in CHAINED:
		var remaining: int = _sequence[id].count if continuation(id) else 3
		_open_chain(id, remaining - 1, 0.88)
	elif id == "bow_still":
		_shots.clear()
		_set_still_arrow(_aim)

func _use_recording(id: String, reset_cue := true) -> void:
	_art = id
	_art_start = _elapsed
	var clip := PracticeArt.clip(id)
	_duration = _art_start + float(clip.seconds)
	if reset_cue:
		_cue = _art_start + float(clip.cue)

func cancel() -> void:
	if casting() and _beat > 0:
		effects.keep_tail()
	_id = ""
	_shots.clear()

func update(delta: float) -> void:
	for id: String in _sequence.keys():
		_sequence[id].left -= delta
		if _sequence[id].left <= 0.0:
			_sequence.erase(id)
	pact_time = maxf(0.0, pact_time - delta)
	effects.rope.clear()
	_update_bound(delta)
	_update_lingering(delta)
	if not casting():
		cancel()
		return
	_update_cast(delta)

func _update_cast(delta: float) -> void:
	var held := _action != "" and Input.is_action_pressed(_action)
	if REPEATS.has(_id) and _art == _id and not held and PracticeMoves.DATA[_id].has("hold"):
		for suffix: String in ["_tap", "_short", "_medium"]:
			var clip := _id + suffix
			if PracticeArt.event(clip, "release", -1.0) >= _elapsed:
				# 두 원본 녹화본은 키를 놓는 지점까지 같은 프레임을 갖는다.
				_art = clip
				_duration = PracticeArt.duration(clip)
				break
	if _charging:
		_charge = minf(_charge + delta, 1.05)
		_aim = player.attack_direction()
		player.sprite.pause()
		player.sprite.frame = mini(1 + int(_charge * 3.0), player.sprite.sprite_frames.get_frame_count(player.sprite.animation) - 1)
		if held and _charge < 1.05:
			return
		_charging = false
		_play(PracticeMoves.DATA[_id].anim, _duration)
	_elapsed += delta
	if _id == "bow_still" and _elapsed < PracticeArt.event(_id, "loose", _duration):
		for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
			enemy.slow_for(delta * 2.0, 0.0)
	elif _id == "bow_still" and not _shots.is_empty():
		_release_still()
	elif _id == "bloom" and _elapsed < _cue:
		for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
			enemy.slow_for(0.14, 0.24)

	if _elapsed < _motion_until:
		player.velocity = _motion
	if _id == "great_drag" and _art != "great_drag_finish":
		if _elapsed >= 0.62 or (_elapsed > 0.20 and (player.is_on_wall() or _target(_hand(), Vector2(player.facing, 0), 37.0, 19.0) != null)):
			_motion_until = 0.0
			player.velocity.x = 0.0
			_beat = 0
			_use_recording("great_drag_finish")
			_cue = _art_start + PracticeArt.event(_art, "hit", 0.10)
	elif _falling:
		_update_leap()

	if REPEATS.has(_id):
		_repeat()
	elif _beat == 0 and _elapsed >= _cue:
		_beat = 1
		_act()
	if casting() and _elapsed >= _duration and not _falling:
		_finish()

func _repeat() -> void:
	var spec: Array = REPEATS[_id]
	var free: bool = not PracticeMoves.DATA[_id].has("hold")
	var end := PracticeArt.event(_art, "finish", PracticeArt.event(_art, "recover", _duration))
	var repeating := _elapsed < end
	var spacing: float = spec[1]
	if _id == "great_whirl":
		spacing = lerpf(0.16, 0.11, clampf(_elapsed, 0.0, 1.0))
	if _beat < spec[0] and _elapsed >= _cue + _beat * spacing and repeating:
		var box: Rect2 = spec[3]
		if _id == "twin_both":
			if _beat == 1:
				box.position.x = -box.size.x
			elif _beat == 2:
				box = Rect2(-69, -39, 138, 36)
			_play(["twin1", "twin2", "twin5"][_beat], 0.23)
		elif _id == "twin_split":
			_play("twin_split", 0.21)
		elif _beat % 2 == 0 and not free:
			_play(PracticeMoves.DATA[_id].anim, 0.33)
		var pull := -80.0 if _id == "chain_whirl" else 35.0
		var lift := -95.0 if _id == "sword_rapid" and not player.is_on_floor() else 0.0
		if absf(box.get_center().x) < 1.0:
			_burst(player.position + Vector2(0, -23), box.size.x * 0.5, spec[2], pull, 0)
		else:
			_strike(box, spec[2], pull, lift)
		_beat += 1
	if not free and repeating:
		var axis := player.attack_direction(false).x
		player.velocity.x = axis * 92.0
		if _id == "twin_wheel":
			player.velocity.x = player.facing * 123.0
	if _id == "sword_rapid" and _air and not player.is_on_floor():
		player.velocity.y = minf(player.velocity.y, 14.0)
	if _last_hit == 0.0 and not repeating and FINISHERS.has(_id):
		var last: Array = FINISHERS[_id]
		_strike(last[1], last[0], 145.0, -80.0, true)
		_last_hit = _elapsed

func _act() -> void:
	match _id:
		"grave":
			_summon()
		"hole":
			var center := _cast_at + Vector2(146 * player.facing, -76)
			var snap := PracticeArt.event("hole", "snap", _elapsed + 2.83)
			_hole = {"at": center, "age": 0.0, "tick": 0.0, "snap": snap - _elapsed}
		"bloom", "sword_moon":
			var grand := _id == "bloom"
			var reach := 420.0 if grand else 200.0
			if grand:
				_hit_screen(_view_in_room(), 62, 80, -145)
			else:
				_strike(Rect2(-39, -123, reach + 39, 160), 32, 80, -145, true)
			var delay := PracticeArt.event("bloom", "storm", _elapsed + 0.37) - _elapsed if grand else PracticeArt.event(_id, "echo", _elapsed + 0.60) - _elapsed
			_storm = {"at": _cast_at, "face": player.facing, "reach": reach, "age": 0.0, "tick": delay, "delay": delay, "grand": grand}
		"spear_throw", "twin_disc":
			var spear := _id == "spear_throw"
			var shot := _projectile("spear" if spear else "disc", _hand(), _aim, 375 if spear else 265, 24 if spear else 13, not spear, 2.8)
			if spear:
				_spear = shot
			else:
				shot.steer = true
				_disc = shot
		"spear_lift", "twin_helix", "sword_rise", "fist_dragon":
			if _air and _id in ASCENTS:
				player.start_plunge(str(PracticeMoves.DATA[_id].weapon))
			else:
				_strike(Rect2(-24, -75, 78, 77), 20, 20, -310, true)
				player.velocity.y = -270
				if _id in ASCENTS:
					_open_chain(_id, 1, 0.9)
		"spear_vault", "great_leap":
			_falling = true
			_strike(_line_box(49), 12, 30, -190)
			player.velocity.y = -268
		"great_heavy", "fist_palm":
			var level := _level()
			var great := _id == "great_heavy"
			var reach := (68 if great else 44) + level * 26
			_strike(_line_box(reach, 66 if great else 38), (24 if great else 17) + level * 12, 100 + level * 65, -95, true)
			if level == 2 and great:
				_projectile("wave", _hand(), Vector2(player.facing, 0), 345, 20, true)
		"great_drag":
			if _art == "great_drag_finish":
				_strike(_line_box(62, 46), 25, 70, -315, true)
			else:
				_motion = Vector2(290 * player.facing, player.velocity.y)
				_motion_until = 0.62
		"great_wave":
			_projectile("wave", _hand() + Vector2(0, 7), Vector2(player.facing, 0), 335, 27, true)
		"sword_iaido":
			_strike_path(_hand(), _hand() + _aim * 86.0, 11.0, 21, 70.0)
			_motion = _aim * 550.0
			_motion_until = _elapsed + 0.14
			player._invulnerable = maxf(player._invulnerable, 0.20)
		"bow_slide":
			if _air:
				for i in range(-2, 3):
					var direction := Vector2(0.32 * player.facing, 1).normalized().rotated(i * 0.12)
					_projectile("arrow", _hand(), direction, 410, 9, false)
				player.velocity.y = -116.0
			else:
				_projectile("arrow", _hand() + Vector2(0, 7), Vector2(player.facing, 0), 395, 19, false)
				_motion = Vector2(188 * player.facing, player.velocity.y)
				_motion_until = _elapsed + 0.17
		"bow_charge", "bow_ricochet", "bow_backstep":
			var level := _level() if _id == "bow_charge" else 0
			var ricochet := _id == "bow_ricochet"
			var shot := _projectile("ricochet" if ricochet else "arrow", _hand(), _aim, 390 + level * 100, 17 + level * 10, level == 2)
			shot.bounces = 4 if ricochet else 0
			shot.charged_art = level == 2
			if _id == "bow_backstep":
				_motion = Vector2(-225 * player.facing, -75)
				_motion_until = _elapsed + 0.17
		"bow_rain":
			var delay := PracticeArt.event(_id, "rain", _elapsed + 0.85) - _elapsed
			_rain = {"at": _hand() + Vector2(85 * player.facing, 0), "face": player.facing, "until": delay, "count": 0}
			_projectile("rain_signal", _hand(), Vector2(0.2 * player.facing, -1).normalized(), 390, 0, false, 0.46)
		"chain_hook", "chain_reel", "chain_fling", "fist_grab":
			_catch()
		"chain_sweep", "fist_sweep":
			var chain := _id == "chain_sweep"
			_strike(Rect2(0, -25, 92 if chain else 52, 25), 16, -130 if chain else 32, -185, true)
		"fire":
			var spark := _projectile("fire", _hand(), _aim, 280, 0, false, 0.7)
			spark.impact.connect(func(at: Vector2) -> void:
				if player.health > 0:
					_burst(at, 32, 27, 110, -85)
					effects.play("fire_burst", at, 1.0))
		"lightning":
			_lightning()
		"ice":
			effects.play("ice", player.position, player.facing)
			var cast_origin := player.position
			for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
				var offset := enemy.body_rect().get_center() - cast_origin
				if enemy.alive() and offset.x * player.facing >= 9.0 and offset.x * player.facing < 120.0 and absf(offset.y) < 45.0:
					player.deal_damage(enemy, 20, 28.0 * player.facing, -60.0, true)
					enemy.slow_for(1.1, 0.18)
		"blood_pact":
			player.health = maxi(1, roundi(player.health * 0.2))
			player.health_changed.emit(player.health, player.max_health)
			pact_time = 10.0
			effects.play("blood_pact", player.position, player.facing)

func _catch() -> void:
	var start_at := _hand()
	var destination := start_at + _aim * (43.0 if _id == "fist_grab" else 130.0)
	var follow_chain := _id in ["chain_reel", "chain_fling"] and _bound_kind == "chain_hook" and _bound_time > 0.0
	var enemy := _bound if follow_chain and is_instance_valid(_bound) and _bound.alive() else null
	if enemy == null:
		enemy = _target(start_at, _aim, 48 if _id == "fist_grab" else 130, 19)
	if enemy != null:
		destination = enemy.body_rect().get_center()
	if _id == "chain_reel":
		var span := destination - start_at
		effects.play("chain_link", start_at, 1.0, span.angle(), span.length() / 120.0, 0.26)
	match _id:
		"chain_reel":
			_motion = (destination - start_at).limit_length(122) / 0.24
			_motion_until = _elapsed + 0.24
			_strike_path(start_at, destination, 12.0, 22, 72)
			_bound_time = 0.0
		"chain_fling":
			if enemy != null:
				player.deal_damage(enemy, 28, -192.0 * player.facing, -160.0, true)
			_bound_time = 0.0
		_:
			if enemy != null:
				_bound = enemy
				_bound_kind = _id
				_bound_time = 0.56
				player.deal_damage(enemy, 8, 0.0, 0.0, true)

func _update_bound(delta: float) -> void:
	if _bound_time <= 0.0:
		return
	_bound_time -= delta
	if not is_instance_valid(_bound) or not _bound.alive() or player.health <= 0:
		_bound_time = 0.0
		return
	_bound.slow_for(0.08, 0.16)
	if _bound_time <= 0.0:
		if _bound_kind == "fist_grab":
			_finish_grab(1.0)
		else:
			var toward := signf(player.position.x - _bound.body_rect().get_center().x)
			player.deal_damage(_bound, 10, toward * 215.0, -96.0, true)
		return
	effects.rope = PackedVector2Array([_hand(), _bound.body_rect().get_center()]) if _bound_kind == "chain_hook" else PackedVector2Array()

func _finish_grab(vertical: float) -> void:
	if is_instance_valid(_bound) and _bound.alive():
		var throw_up := vertical < 0.0
		var slam := vertical > 0.0
		var push := player.facing * (-185 if slam else 66)
		player.deal_damage(_bound, 23 if slam else 16, push, -330.0 if throw_up else (-124.0 if slam else -60.0), true)
	_bound_time = 0.0

func _begin_leap_dive() -> void:
	var style := "great" if _id == "great_leap" else "spear"
	_use_recording("dive_" + style)
	_beat = 1
	_falling = true

func _update_leap() -> void:
	if _art == _id:
		var dive := PracticeArt.event(_id, "dive", 0.34)
		if _elapsed >= dive or player.is_on_ceiling():
			_begin_leap_dive()
		else:
			player.velocity.x = player.facing * 105.0 + player.attack_direction(false).x * 65.0
		return
	if _elapsed < _cue:
		player.velocity.y = -20.0
		return
	if not player.is_on_floor():
		player.velocity = Vector2(player.attack_direction(false).x * 120.0, 440.0)
		return
	_burst(player.position + Vector2(0, -12), 55, 34, 180.0, -165.0)
	_falling = false
	player.velocity.x = 0.0
	_use_recording("land_" + ("great" if _id == "great_leap" else "spear"), false)

func _summon() -> void:
	var offsets: Array[float] = [-58.0, 34.0, 78.0, -26.0, 104.0]
	for i in 5:
		var at := _cast_at + Vector2(offsets[i] * player.facing, 0)
		_legion.append({"at": at, "home": at, "index": i, "age": -0.25 - i * 0.14, "beat": 0.75 + i * 0.13, "face": player.facing})

func _update_lingering(delta: float) -> void:
	if player.health <= 0:
		_legion.clear()
		_hole.clear()
		_storm.clear()
		_rain.clear()
		return
	for i in range(_legion.size() - 1, -1, -1):
		var spirit := _legion[i]
		spirit.age += delta
		if spirit.age < 0.0:
			continue
		if spirit.age >= spirit.get("detonate", 7.2 + spirit.index * 0.45):
			spirit.dying = spirit.get("dying", 0.0) + delta
			if spirit.dying < 0.62:
				continue
			_burst_spirit(spirit)
			_legion.remove_at(i)
			continue
		var enemy := _target(spirit.at + Vector2(0, -18), Vector2.ZERO, 155.0, 155.0)
		var goal: Vector2 = enemy.body_rect().get_center() if enemy != null else spirit.home.lerp(player.position, 0.28)
		if enemy == null or absf(goal.x - spirit.at.x) > 21.0:
			spirit.at.x = move_toward(spirit.at.x, goal.x, 55.0 * delta)
		if enemy != null:
			spirit.at.y = move_toward(spirit.at.y, goal.y + 14.0, 42.0 * delta)
			spirit.face = signf(goal.x - spirit.at.x)
		if spirit.age >= spirit.beat:
			spirit.beat += 0.76
			if enemy != null and goal.distance_to(spirit.at + Vector2(0, -18)) <= 35.0:
				_burst(spirit.at + Vector2(13 * spirit.face, -18), 22, 8, 43.0, 0.0)
	_update_hole(delta)
	_update_storm(delta)
	_update_rain(delta)

func _update_rain(delta: float) -> void:
	if _rain.is_empty():
		return
	_rain.until -= delta
	if _rain.count == 0 and _rain.until > 0.0:
		_rain.at.x = clampf(_rain.at.x + player.attack_direction(false).x * delta * 140.0, player.position.x - 150.0, player.position.x + 150.0)
	if _rain.until <= 0.0:
		var i: int = _rain.count
		var offset := Vector2(((i * 7) % 11 - 5) * 13.0, -142.0 - (i % 3) * 28.0)
		var direction := Vector2(0.14 * _rain.face, 1).normalized()
		var shot := _projectile("arrow", _rain.at + offset, direction, 380, 9, true, 0.58)
		shot.lift = 80
		_rain.until += 0.12
		_rain.count += 1
		if _rain.count == 11:
			_rain.clear()

func _update_hole(delta: float) -> void:
	if _hole.is_empty():
		return
	_hole.age += delta
	var center: Vector2 = _hole.at
	if _hole.age >= _hole.snap:
		_burst(center, 81, 56, 190.0, -185.0)
		_hole.clear()
		return
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if not enemy.alive():
			continue
		var offset := center - enemy.body_rect().get_center()
		if offset.length() < 146.0:
			enemy.pull_to(offset, minf(248.0, offset.length() * 5.0))
	if _hole.age >= _hole.tick:
		_hole.tick += 0.28
		_burst(center, 45, 7, 0.0, 0.0)

func _update_storm(delta: float) -> void:
	if _storm.is_empty():
		return
	_storm.age += delta
	if _storm.grand:
		if _storm.age >= 1.54:
			_storm.clear()
		elif _storm.age >= _storm.tick:
			_storm.tick = _storm.age + 0.19
			var view := _view_in_room()
			var progress := clampf((_storm.age - _storm.delay) / 0.85, 0.0, 1.0)
			var edge := lerpf(view.position.x, view.end.x, progress if _storm.face > 0 else 1.0 - progress)
			var band := Rect2(edge - 78.0, view.position.y, 156.0, view.size.y)
			_hit_screen(view.intersection(band), 11, 36, -100)
	elif _storm.age >= _storm.delay:
		var center: Vector2 = _storm.at + Vector2(_storm.face * _storm.reach * 0.5, -25)
		_burst(center, _storm.reach * 0.53, 24, 98.0, -48.0)
		_storm.clear()

func _burst_spirit(spirit: Dictionary) -> void:
	var at: Vector2 = spirit.at - Vector2(0, 13)
	_burst(at, 42.0, 20, 103.0, -130.0)
	effects.play("grave_burst", spirit.at, spirit.face)

func _lightning() -> void:
	var at := _hand()
	var previous: Array[Mutant] = []
	for i in 4:
		var next := _target(at, _aim if i == 0 else Vector2.ZERO, 118 if i == 0 else 85, 60, previous)
		if next == null:
			break
		previous.append(next)
		var end := next.body_rect().get_center()
		var span := end - at
		effects.play("magic_bolt", at, 1.0, span.angle(), span.length() / 90.0)
		player.deal_damage(next, 26 - i * 4, 25.0 * player.facing, -75, true)
		at = end
	if previous.is_empty():
		effects.play("magic_bolt", at, 1.0, _aim.angle(), 68.0 / 90.0)

func _set_still_arrow(direction: Vector2) -> void:
	_shots.append(direction)
	_play("bow2", 0.24)

func _held_arrow(i: int) -> Vector2:
	return _hand() + _shots[i] * (20 + (i % 3) * 7) + Vector2(0, -((i + 1) / 2) * 6 * (-1 if i % 2 else 1))

func _release_still() -> void:
	for i in _shots.size():
		_projectile("arrow", _held_arrow(i), _shots[i], 480 + i * 14, 14, true)
	_shots.clear()

func _projectile(kind: String, at: Vector2, direction: Vector2, speed: float, damage: int, pierce: bool, life := 1.4) -> Arrow:
	var shot := Arrow.new()
	shot.kind = kind
	shot.caster = player
	shot.position = at
	shot.velocity = direction * speed
	shot.damage = damage
	shot.pierce = pierce
	shot.life = life
	player.get_parent().add_child(shot)
	return shot

func _live(shot: Variant) -> bool:
	return is_instance_valid(shot) and not shot.is_queued_for_deletion() and not shot.returning

func _target(at: Vector2, aim: Vector2, reach: float, width: float, ignored: Array[Mutant] = []) -> Mutant:
	var best: Mutant
	var distance := reach
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if not enemy.alive() or ignored.has(enemy):
			continue
		var offset := enemy.body_rect().get_center() - at
		var gap := offset.length()
		if gap >= distance or (aim != Vector2.ZERO and (offset.dot(aim) < 0.0 or absf(offset.cross(aim)) > width)):
			continue
		best = enemy
		distance = gap
	return best

func _line_box(reach: float, height := 46.0) -> Rect2:
	return Rect2(-4.0, -height, reach + 4.0, height + 3.0)

func _view_in_room() -> Rect2:
	var viewport := get_viewport_rect()
	var from_screen: Transform2D = player.get_parent().get_global_transform_with_canvas().affine_inverse()
	return Rect2(from_screen * viewport.position, from_screen * viewport.end - from_screen * viewport.position).abs()

func _hit_screen(box: Rect2, damage: int, push: float, lift: float) -> void:
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if enemy.alive() and box.intersects(enemy.body_rect()):
			player.deal_damage(enemy, damage, push * player.facing, lift, damage >= 18)

func _strike(box: Rect2, damage: int, push: float, lift := 0.0, heavy := false) -> int:
	if player.facing < 0:
		box.position.x = -box.end.x
	box.position += player.position
	var count := 0
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if enemy.alive() and box.intersects(enemy.body_rect()):
			player.deal_damage(enemy, damage, push * player.facing, lift, heavy)
			count += 1
	return count

func _strike_path(from: Vector2, to: Vector2, width: float, damage: int, push: float) -> void:
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if enemy.alive() and CombatGeometry.segment_rect(from, to, enemy.body_rect().grow(width)) != null:
			player.deal_damage(enemy, damage, push * player.facing, -25.0, true)

func _burst(at: Vector2, radius: float, damage: int, push: float, lift: float) -> void:
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if not enemy.alive():
			continue
		var box := enemy.body_rect()
		if at.distance_squared_to(at.clamp(box.position, box.end)) <= radius * radius:
			var side := signf(enemy.body_rect().get_center().x - at.x + 0.01 * player.facing)
			player.deal_damage(enemy, damage, push * side, lift, damage >= 18)

func _hand() -> Vector2:
	return player.position + Vector2(10 * player.facing, -23)

func _level() -> int:
	return 2 if _charge >= 1.0 else (1 if _charge >= 0.48 else 0)

func _open_chain(id: String, count: int, time: float) -> void:
	if count > 0:
		_sequence[id] = {"count": count, "left": time}
	else:
		_sequence.erase(id)

func _start_motion_skill(id: String, anim: String, motion: Vector2, time: float) -> void:
	start(id, "")
	_beat = 1
	_elapsed = 0.0
	_duration = time + 0.10
	_motion_until = time
	_motion = motion
	_play(anim, _duration)
	_strike_path(_hand(), _hand() + motion * time, 11, 22, 75)

func _play(anim: String, duration: float) -> void:
	player.sprite.stop()
	var frames := player.sprite.sprite_frames
	var natural := frames.get_frame_count(anim) / frames.get_animation_speed(anim)
	player.sprite.play(anim, natural / duration)

func _finish() -> void:
	if _id == "sword_iaido":
		effects.keep_tail()
	player.skill = ""
	_id = ""
