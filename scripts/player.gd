class_name Player
extends CharacterBody2D

signal health_changed(current: int, maximum: int)
signal hit_landed
signal died

const CELL := Vector2i(128, 96) # tools/hero.mjs의 CELL_W, CELL_H
const REACH_SCALE := 0.8
const DASH_SPEED := 340.0
const DASH_TIME := 0.16

# 수치는 HTML 프로토타입(game/game.js)에서 가져왔다. 기술 수치는 skills.gd에 있다.
@export var run_speed := 105.0
@export var jump_velocity := -300.0
@export var gravity := 760.0
@export var max_jumps := 2
@export var max_health := 100

var health := 0
var facing := 1
var jumps_left := 0
var skill := "" # 쓰고 있는 기술. 비어 있으면 없음
var _cooldowns := {}
var _hurt_time := 0.0
var _invulnerable := 0.0
var _drop_time := 0.0
var _already_hit: Array = [] # 타격 구간마다 맞은 적
var _shot := false
var _stepped := false
var _anim := ""
var _shocked := false
var last_heavy := false # 방금 맞힌 것이 마무리 공격인지(멈칫 길이)
var _combo := 0 # 다음에 나갈 타
var _combo_time := 0.0
var _combo_base := ""
var _queued := "" # 미리 눌러 둔 입력
var _queued_time := 0.0
var _dash_time := 0.0
var _dash_ready := 0.0
var _air_dash := true

@onready var sprite: AnimatedSprite2D = $Sprite

func _ready() -> void:
	health = max_health
	var anims := {
		"idle": [preload("res://assets/player_idle.png"), 8.0, true],
		"run": [preload("res://assets/player_run.png"), 12.0, true],
		"jump": [preload("res://assets/player_jump.png"), 1.0, false],
		"fall": [preload("res://assets/player_fall.png"), 1.0, false],
		"hurt": [preload("res://assets/player_hurt.png"), 1.0, false],
	}
	for id: String in Skills.DATA:
		anims[id] = [load("res://assets/player_%s.png" % id), Skills.DATA[id].fps, false]
	for id: String in Skills.STEPS:
		var art: String = Skills.STEPS[id].anim
		anims[id] = [load("res://assets/player_%s.png" % art), Skills.STEPS[id].fps, false]
	for weapon: String in ["sword", "short", "axe", "hammer", "spear"]:
		anims["plunge_" + weapon] = [load("res://assets/player_plunge_%s.png" % weapon), Skills.STEPS[Skills.PLUNGE].fps, false]
	sprite.sprite_frames = Sheet.frames(anims, CELL)
	sprite.animation_finished.connect(_on_animation_finished)
	sprite.play("idle")
	var bar := CanvasLayer.new()
	bar.set_script(preload("res://scripts/skill_bar.gd"))
	bar.player = self
	add_child(bar)
	var window := CanvasLayer.new()
	window.set_script(preload("res://scripts/skill_window.gd"))
	window.name = "SkillWindow"
	window.player = self
	add_child(window)

func _physics_process(delta: float) -> void:
	for id: String in _cooldowns:
		_cooldowns[id] = maxf(0.0, _cooldowns[id] - delta)
	_hurt_time = maxf(0.0, _hurt_time - delta)
	_invulnerable = maxf(0.0, _invulnerable - delta)
	_drop_time = maxf(0.0, _drop_time - delta)
	_combo_time = maxf(0.0, _combo_time - delta)
	_queued_time = maxf(0.0, _queued_time - delta)
	_dash_ready = maxf(0.0, _dash_ready - delta)
	_dash_time = maxf(0.0, _dash_time - delta)
	if _queued_time <= 0.0:
		_queued = ""
	set_collision_mask_value(4, _drop_time <= 0.0) # 4번 층 = 통과 발판

	if not is_on_floor():
		velocity.y = minf(velocity.y + gravity * delta, 400.0)
	else:
		jumps_left = max_jumps
		_air_dash = true

	if health > 0 and _hurt_time <= 0.0:
		_control()
	elif is_on_floor():
		velocity.x = move_toward(velocity.x, 0.0, 400.0 * delta)

	_update_skill()
	if _dash_time > 0.0:
		velocity = Vector2(DASH_SPEED * facing, 0.0)
	move_and_slide()
	_animate()

func _control() -> void:
	var axis := signf(Input.get_axis("move_left", "move_right"))
	if _dash_time > 0.0:
		return
	if skill != "":
		# 내딛는 힘은 서서히 준다. 방향키를 누르면 조금 밀 수 있다.
		velocity.x = move_toward(velocity.x, axis * 30.0, 14.0)
	else:
		velocity.x = axis * run_speed
		if axis != 0.0:
			facing = int(axis)

	if Input.is_action_just_pressed("dash") and _dash_ready <= 0.0 and (is_on_floor() or _air_dash):
		_dash(axis)
		return
	if Input.is_action_just_pressed("jump"):
		if Input.is_action_pressed("move_down") and is_on_floor():
			_drop_time = 0.25
			position.y += 1.0
		elif jumps_left > 0 and skill != Skills.PLUNGE:
			skill = "" # 점프로 공격을 끊는다
			velocity.y = jump_velocity
			jumps_left -= 1

	if skill == Skills.PLUNGE:
		return
	if Input.is_action_just_pressed("attack") and Input.is_action_pressed("move_down") and not is_on_floor():
		_start(Skills.PLUNGE)
		_already_hit = [[]]
		_queued = ""
		return

	# X도 다른 키와 똑같은 기술 칸이다. 무기 기술은 누르고 있으면 이어서 나간다.
	for i in Story.slots.size():
		var id: String = Story.slots[i]
		if id == "":
			continue
		var action := "attack" if i == Skills.BASIC_SLOT else "skill%d" % (i + 1)
		if Input.is_action_just_pressed(action) or (Input.is_action_pressed(action) and _queued == "" and (i == Skills.BASIC_SLOT or Skills.CHAINS.has(id))):
			_queue(id)
	if Skills.CHAINS.has(_queued):
		_attack(_queued)
	elif _queued != "":
		use_skill(_queued)

func _queue(what: String) -> void:
	# 큰 기술 입력은 무기 공격 입력에 덮이지 않는다.
	if Skills.CHAINS.has(what) and _queued != "" and not Skills.CHAINS.has(_queued):
		return
	_queued = what
	_queued_time = 0.32

func _dash(axis: float) -> void:
	if axis != 0.0:
		facing = int(axis)
	skill = ""
	_dash_time = DASH_TIME
	_dash_ready = 0.45
	_invulnerable = maxf(_invulnerable, DASH_TIME + 0.06)
	if not is_on_floor():
		_air_dash = false

## 지금 동작을 다음 것으로 끊어도 되는지: 타격 구간이 지났으면 된다.
func _cancellable(for_skill: bool) -> bool:
	if skill == "":
		return true
	if skill == Skills.PLUNGE:
		return false
	if Skills.DATA.has(skill) and not Skills.DATA[skill].get("basic", false):
		return false # 큰 기술은 끝까지 나간다
	var data: Dictionary = Skills.info(skill)
	if data.hits.is_empty():
		return sprite.frame > data.get("shoot", 0)
	var hit: Dictionary = data.hits[0]
	return sprite.frame > (hit.frames[0] if for_skill else hit.frames[1])

## 무기 공격: 땅에서 3타, 공중에서 3타, ↑와 함께면 띄우기.
func _attack(base: String) -> void:
	if not _cancellable(false):
		return
	var on_floor := is_on_floor()
	var id: String
	if on_floor and Input.is_action_pressed("interact"):
		id = Skills.LAUNCHERS.get(base, Skills.LAUNCHER)
		_combo = 0
	else:
		var chain: Array = Skills.CHAINS[base] if on_floor else Skills.AIR_CHAINS.get(base, Skills.AIR_CHAIN)
		var key := base if on_floor else base + "_air"
		if key != _combo_base or _combo_time <= 0.0 or _combo >= chain.size():
			_combo = 0
		if _combo == 0 and cooldown_of(key) > 0.0:
			return
		_combo_base = key
		id = chain[_combo]
		_combo += 1
		if _combo >= chain.size():
			_cooldowns[key] = 0.55 # 마무리 뒤의 틈
	var axis := signf(Input.get_axis("move_left", "move_right"))
	if axis != 0.0:
		facing = int(axis)
	_start(id)
	_queued = ""

func _start(id: String) -> void:
	var data: Dictionary = Skills.info(id)
	skill = id
	_shot = false
	_already_hit = []
	for hit in data.hits:
		_already_hit.append([])
	_anim = id
	if id == Skills.PLUNGE and sprite.sprite_frames.has_animation("plunge_%s" % Story.slots[Skills.BASIC_SLOT]):
		_anim = "plunge_%s" % Story.slots[Skills.BASIC_SLOT]
	_combo_time = sprite.sprite_frames.get_frame_count(_anim) / float(data.fps) + 0.35
	_stepped = false
	_shocked = false
	velocity.x = 0.0 if data.has("step_frame") else facing * data.get("step", 0.0)
	if not is_on_floor():
		velocity.y = minf(velocity.y, -50.0) # 공중 공격은 잠깐 떠 있다
	sprite.stop()
	sprite.play(_anim)

func body_rect() -> Rect2:
	return Rect2(position.x - 5, position.y - 34, 10, 34)

func cooldown_of(id: String) -> float:
	return _cooldowns.get(id, 0.0)

func use_skill(id: String) -> void:
	if health <= 0 or _hurt_time > 0.0 or cooldown_of(id) > 0.0 or not _cancellable(true):
		return
	_cooldowns[id] = Skills.DATA[id].cooldown
	_start(id)
	_queued = ""

func _update_skill() -> void:
	if skill == "":
		return
	var data: Dictionary = Skills.info(skill)
	var frame := sprite.frame
	if skill == Skills.PLUNGE:
		_plunge()
		return
	# 내딛기는 칼을 휘두르는 순간에 맞춘다.
	if data.has("step_frame") and not _stepped and frame >= data.step_frame:
		_stepped = true
		velocity.x = facing * data.step
	# 대검이 땅을 치는 순간의 충격파
	if data.has("shock_frame") and not _shocked and frame >= data.shock_frame:
		_shocked = true
		var wave := Shockwave.new()
		wave.position = position + Vector2(data.shock_x * facing, 0)
		wave.scale = Vector2.ONE * data.get("shock_size", 1.0)
		get_parent().add_child(wave)
		last_heavy = true
		hit_landed.emit()
	if data.has("fly"):
		var fly: Array = data.fly
		if frame >= fly[0] and frame < fly[1]:
			velocity = Vector2(fly[2].x * facing, fly[2].y)
			_invulnerable = maxf(_invulnerable, 0.1)
	if data.has("shoot") and not _shot and frame >= data.shoot:
		_shot = true
		var count: int = data.get("arrows", 1)
		for k in count:
			var arrow := Arrow.new()
			var spread := (k - (count - 1) / 2.0)
			var angle := deg_to_rad(data.get("aim", 0.0) + spread * 6.0)
			arrow.velocity = Vector2(cos(angle) * facing, sin(angle)) * 360.0
			arrow.damage = data.get("arrow_damage", 18)
			arrow.lift = data.get("arrow_lift", 0.0)
			arrow.position = position + Vector2(16 * facing, -23 + spread * 3.0)
			arrow.hit.connect(func() -> void:
				last_heavy = false
				hit_landed.emit())
			get_parent().add_child(arrow)
	for i in data.hits.size():
		var hit: Dictionary = data.hits[i]
		if frame < hit.frames[0] or frame > hit.frames[1]:
			continue
		# 수치는 큰 그림 기준이라 지금 키에 맞춰 줄인다.
		var box: Rect2 = Rect2(hit.box.position * REACH_SCALE, hit.box.size * REACH_SCALE)
		if facing < 0:
			box.position.x = -box.end.x
		box.position += position
		for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
			if enemy.alive() and not _already_hit[i].has(enemy) and box.intersects(enemy.body_rect()):
				_already_hit[i].append(enemy)
				enemy.take_hit(hit.damage, facing * hit.knockback, hit.get("lift", 0.0), data.get("heavy", false))
				last_heavy = data.get("heavy", false)
				if not is_on_floor():
					velocity.y = -70.0
				hit_landed.emit()

## 잠깐 치켜든 뒤 곧장 떨어지고, 땅에 닿으면 충격파를 낸다.
func _plunge() -> void:
	_invulnerable = maxf(_invulnerable, 0.1)
	if sprite.frame < 2:
		velocity = Vector2(0, -20)
		return
	if not is_on_floor():
		velocity = Vector2(0, Skills.PLUNGE_SPEED)
		_hit_area(Skills.PLUNGE_BOX, Skills.PLUNGE_DAMAGE, 40.0, 260.0, _already_hit[0])
		return
	var wave := Shockwave.new()
	wave.position = position
	get_parent().add_child(wave)
	_start("plunge_land")
	_hit_area(Skills.IMPACT_BOX, Skills.IMPACT_DAMAGE, 150.0, -230.0, [])

## 상자 안의 적을 때리고 양옆으로 밀어낸다.
func _hit_area(area: Rect2, damage: int, knockback: float, lift: float, done: Array) -> void:
	var box := Rect2(area.position + position, area.size)
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if enemy.alive() and not done.has(enemy) and box.intersects(enemy.body_rect()):
			done.append(enemy)
			enemy.take_hit(damage, signf(enemy.position.x - position.x + 0.1 * facing) * knockback, lift, true)
			last_heavy = true
			hit_landed.emit()

func _animate() -> void:
	sprite.flip_h = facing < 0
	sprite.modulate.a = 0.5 if _hurt_time <= 0.0 and skill == "" and _invulnerable > 0.0 and int(_invulnerable * 20.0) % 2 == 0 else 1.0
	if health <= 0 or _hurt_time > 0.0:
		sprite.play("hurt")
	elif skill != "":
		return
	elif not is_on_floor():
		sprite.play("jump" if velocity.y < 0.0 else "fall")
	elif absf(velocity.x) > 8.0:
		sprite.play("run")
	else:
		sprite.play("idle")

func take_hit(damage: int, knockback: float) -> void:
	if _invulnerable > 0.0 or health <= 0:
		return
	health = maxi(0, health - damage)
	skill = ""
	_queued = ""
	_dash_time = 0.0
	_hurt_time = 0.25
	_invulnerable = 1.0
	velocity = Vector2(knockback, -110.0)
	health_changed.emit(health, max_health)
	if health == 0:
		died.emit()

func _on_animation_finished() -> void:
	if skill != "" and skill != Skills.PLUNGE and sprite.animation == _anim:
		skill = ""
