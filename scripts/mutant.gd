class_name Mutant
extends CharacterBody2D
## 변이 인간과 던전 생물. 종류마다 수치와 그림이 다르고, 예고한 뒤 공격한다.

signal died(enemy: Mutant)

enum State { SPAWN, CHASE, WINDUP, STRIKE, RECOVER, HURT, DEAD }

# hp, 속도, 피해, 사거리, 몸 크기, 예고 시간
const TYPES := {
	"slime": [34, 24.0, 8, 16.0, Vector2(14, 10), 0.45],
	"skel": [50, 32.0, 12, 22.0, Vector2(10, 30), 0.5],
	"bat": [20, 46.0, 7, 14.0, Vector2(14, 10), 0.35],
	"boil": [80, 18.0, 14, 18.0, Vector2(16, 32), 0.7],
	"cell": [46, 26.0, 9, 18.0, Vector2(20, 18), 0.5],
	"beast": [65, 40.0, 16, 70.0, Vector2(26, 26), 0.6],
	"machine": [95, 16.0, 12, 130.0, Vector2(16, 32), 0.8],
	"boss": [700, 26.0, 20, 44.0, Vector2(44, 66), 0.8],
}

var kind := "skel"
var affix := ""
var elite := false
var size := Vector2(10, 30)
var target: Player
var health := 0
var max_health := 0
var speed := 30.0
var damage := 10
var reach := 22.0
var windup := 0.5
var gravity := 760.0
var facing := -1
var state := State.SPAWN
var _time := 0.8 # 등장 예고
var _struck := false
var _anim := randf() * 6.0
var _flash := 0.0
var _hurt_since := 99.0
var _sprite: AnimatedSprite2D
var _slow_time := 0.0
var _slow_scale := 1.0
var _pull_time := 0.0
var _pull_velocity := Vector2.ZERO

func setup(type: String, is_elite: bool, elite_affix: String) -> void:
	kind = type
	elite = is_elite
	affix = elite_affix
	var data: Array = TYPES[type]
	max_health = data[0]
	speed = data[1] * 1.4 # 넓어진 방에 맞춘다
	damage = data[2]
	reach = data[3]
	size = data[4]
	windup = data[5]
	if elite:
		max_health = int(max_health * 2.5)
		damage = int(damage * 1.3)
		size *= 1.2
	if affix == "swift":
		speed *= 1.5
	if affix == "overclock":
		windup *= 0.6
	health = max_health

func _ready() -> void:
	add_to_group("mutants")
	collision_layer = 0 if kind == "bat" else 4
	collision_mask = 0 if kind == "bat" else 9
	var shape := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = Vector2(minf(size.x, 20), size.y)
	shape.shape = box
	shape.position.y = -size.y / 2
	add_child(shape)
	var frames := {}
	if ["boil", "cell", "beast", "machine", "boss"].has(kind):
		var art := "boil" if kind == "boss" else kind
		frames = {"walk": [load("res://assets/mobs/%s.png" % art), 8.0, true]}
	elif kind == "skel":
		for anim: Array in [["walk", 6.0, true], ["windup", 1.0, false], ["strike", 12.0, false], ["hurt", 1.0, false]]:
			frames[anim[0]] = [load("res://assets/mutant_%s.png" % anim[0]), anim[1], anim[2]]
	if not frames.is_empty():
		_sprite = AnimatedSprite2D.new()
		_sprite.sprite_frames = Sheet.frames(frames)
		_sprite.centered = false
		_sprite.offset = Vector2(-32, -56)
		if kind == "boss":
			_sprite.scale = Vector2(2, 2)
		elif elite:
			_sprite.scale = Vector2(1.2, 1.2)
		_sprite.play("walk")
		add_child(_sprite)

func body_rect() -> Rect2:
	return Rect2(position.x - size.x / 2, position.y - size.y, size.x, size.y)

func alive() -> bool:
	return health > 0 and state != State.SPAWN

func hit_receiver() -> Mutant:
	return self

func slow_for(time: float, speed_scale: float) -> void:
	if _slow_time <= 0.0 or speed_scale <= _slow_scale:
		_slow_time = time
		_slow_scale = speed_scale

func combat_delta(delta: float) -> float:
	if _slow_time <= 0.0:
		return delta
	_slow_time -= delta
	return delta * _slow_scale

func pull_to(offset: Vector2, speed_to_target: float) -> void:
	if kind != "boss":
		_pull_time = 0.055
		_pull_velocity = offset.normalized() * speed_to_target

func _play(anim: String) -> void:
	if _sprite != null and _sprite.sprite_frames.has_animation(anim) and _sprite.animation != anim:
		_sprite.play(anim)

func _enter(next: State, duration: float, anim := "walk") -> void:
	state = next
	_time = duration
	_play(anim)

func _physics_process(delta: float) -> void:
	var real_delta := delta
	delta = combat_delta(delta)
	if state == State.DEAD:
		delta = real_delta
	elif delta <= 0.0:
		return
	if _pull_time > 0.0 and alive():
		_pull_time -= real_delta
		velocity = _pull_velocity
		if kind == "bat":
			position += velocity * delta
		else:
			move_and_slide()
		return
	_time = maxf(0.0, _time - delta)
	_anim += delta
	_flash = maxf(0.0, _flash - delta)
	_hurt_since += delta
	if affix == "growth" and _hurt_since > 3.0 and health > 0 and health < max_health:
		health = mini(max_health, health + ceili(max_health * 0.02 * delta))
	var flying := kind == "bat"
	if not flying and not is_on_floor():
		velocity.y = minf(velocity.y + gravity * delta, 400.0)

	match state:
		State.SPAWN:
			if _time <= 0.0:
				_enter(State.CHASE, 0.0)
		State.CHASE:
			_chase()
		State.WINDUP:
			velocity.x = 0.0
			if flying:
				velocity.y = 0.0
			if _time <= 0.0:
				_strike_start()
		State.STRIKE:
			_strike()
			if _time <= 0.0:
				velocity.x = 0.0
				_enter(State.RECOVER, 1.2 if kind == "machine" else 0.6)
		State.RECOVER, State.HURT:
			velocity.x = move_toward(velocity.x, 0.0, 300.0 * delta)
			if flying:
				velocity.y = -30.0
			if _time <= 0.0:
				_enter(State.CHASE, 0.0)
		State.DEAD:
			velocity.x = move_toward(velocity.x, 0.0, 300.0 * delta)
			modulate.a = _time / 0.4
			if _time <= 0.0:
				queue_free()

	if flying:
		position += velocity * delta
	else:
		var speed_scale := delta / real_delta
		velocity *= speed_scale
		move_and_slide()
		if speed_scale > 0.0:
			velocity /= speed_scale
	if _sprite != null:
		_sprite.visible = state != State.SPAWN
		# 기계는 그림이 왼쪽을 본다.
		_sprite.flip_h = (facing > 0) if kind == "machine" else (facing < 0)
		_sprite.self_modulate = Color(3, 3, 3) if _flash > 0.0 else _tint()
	queue_redraw()

func _tint() -> Color:
	if state == State.WINDUP and int(_time * 12.0) % 2 == 0:
		return Color(1.8, 0.8, 0.8)
	if not elite:
		return Color(1.25, 0.6, 0.65) if kind == "boss" else Color.WHITE
	return {"armored": Color(0.8, 0.9, 1.4), "swift": Color(1.4, 1.3, 0.8), "split": Color(1.4, 0.8, 1.2),
		"growth": Color(0.8, 1.4, 0.9), "overclock": Color(1.6, 0.7, 0.6)}.get(affix, Color(1.3, 1.1, 0.8))

func _chase() -> void:
	velocity.x = 0.0
	if kind == "bat":
		velocity.y = 0.0
	if target == null or target.health <= 0:
		return
	var to := target.position - position
	if kind == "bat":
		to.y -= 20.0
	facing = 1 if to.x > 0.0 else -1
	var near: bool = absf(to.x) <= reach and absf(to.y) < (size.y + 10.0)
	if kind == "bat":
		near = to.length() <= reach + 30.0
	if near:
		_struck = false
		_enter(State.WINDUP, windup, "windup")
	elif kind == "bat":
		velocity = to.normalized() * speed
	else:
		velocity.x = facing * speed
		if kind in ["slime", "boss"] and is_on_floor() and int(_anim * 1.4) % 2 == 0 and fmod(_anim, 0.72) < 0.05:
			velocity.y = -170.0

func _strike_start() -> void:
	_enter(State.STRIKE, 0.2, "strike")
	match kind:
		"beast":
			_time = 0.45
			velocity.x = facing * speed * 4.0
		"bat":
			_time = 0.35
			velocity = (target.position + Vector2(0, -16) - position).normalized() * 150.0
		"boss":
			velocity = Vector2(facing * 110.0, -230.0)
			_time = 0.6
		"machine":
			var shot := Shot.new()
			shot.position = position + Vector2(facing * 14, -20)
			shot.velocity = (target.position + Vector2(0, -16) - shot.position).normalized() * 110.0
			shot.damage = damage
			shot.target = target
			get_parent().add_child(shot)

func _strike() -> void:
	if kind == "machine" or _struck or target == null:
		return
	var box := body_rect().grow(4)
	if kind in ["skel", "boil", "cell", "slime"]:
		box = box.merge(Rect2(position.x + facing * reach - 4, position.y - size.y, 8, size.y))
	if box.intersects(target.body_rect()):
		_struck = true
		target.take_hit(damage, facing * 90.0)

func take_hit(amount: int, knockback: float, lift := 0.0, heavy := false) -> void:
	if state == State.DEAD or state == State.SPAWN:
		return
	if affix == "armored" and amount < 20:
		amount = maxi(1, int(amount * 0.3))
	health -= amount
	_hurt_since = 0.0
	_flash = 0.08
	if kind != "boss":
		velocity.x = knockback
		if lift != 0.0:
			velocity.y = lift
	if health <= 0:
		health = 0
		_enter(State.DEAD, 0.4, "hurt")
		collision_layer = 0
		remove_from_group("mutants")
		died.emit(self)
	elif kind != "boss" and (state in [State.CHASE, State.RECOVER, State.HURT] or (heavy and not elite)):
		_enter(State.HURT, 0.6 if lift != 0.0 else 0.3, "hurt")

func _draw() -> void:
	if state == State.SPAWN:
		# 등장 예고: 바닥에서 보랏빛이 솟는다.
		for i in 6:
			var up := fmod(_anim * 1.6 + i * 0.17, 1.0)
			draw_rect(Rect2(-8 + i * 3, -up * size.y, 1, 3), Color(0.75, 0.45, 1.0, 1.0 - up))
		return
	var white := _flash > 0.0
	if kind == "slime":
		var w := size.x
		var h := size.y * (1.0 + 0.1 * sin(_anim * 6.0))
		for r in int(h):
			var half := w / 2 * sqrt(maxf(0.0, 1.0 - pow(1.0 - (r + 0.5) / h, 2)))
			var color := Color("#c8ffc8") if r < h * 0.28 else (Color("#6ae07a") if r < h * 0.65 else Color("#3a9a4a"))
			draw_rect(Rect2(-half, -h + r, half * 2, 1), Color.WHITE if white else color)
		draw_rect(Rect2(-4, -h * 0.6, 2, 2), Color("#102a18"))
		draw_rect(Rect2(2, -h * 0.6, 2, 2), Color("#102a18"))
	elif kind == "bat":
		var flap := -3.0 if sin(_anim * 20.0) > 0 else 1.0
		draw_rect(Rect2(-3, -8, 6, 6), Color.WHITE if white else Color("#6a3aa0"))
		draw_rect(Rect2(-12, -8 + flap, 9, 3), Color.WHITE if white else Color("#a46ae0"))
		draw_rect(Rect2(3, -8 + flap, 9, 3), Color.WHITE if white else Color("#a46ae0"))
		draw_rect(Rect2(-2, -6, 1, 1), Color("#ff5a5a"))
		draw_rect(Rect2(1, -6, 1, 1), Color("#ff5a5a"))
	if health < max_health and health > 0 and kind != "boss":
		draw_rect(Rect2(-8, -size.y - 8, 16, 2), Color(0, 0, 0, 0.7))
		draw_rect(Rect2(-8, -size.y - 8, 16.0 * health / max_health, 2), Color("#e0405a"))
