class_name Arrow
extends Node2D
## 화살과 무기 투척. 이동 구간 전체에서 적과 지형을 검사한다.

const EDGE := Color("#4d7fd0")
const BLUE := Color("#9fd4ff")
const CORE := Color("#f2fbff")
const HIT_REACH := {"disc": 15.0, "wave": 13.0, "spear": 7.0, "ice": 5.0, "fire": 5.0}

signal hit
signal impact(at: Vector2)

var velocity := Vector2(360, 0)
var lift := 0.0
var damage := 18
var life := 1.4
var kind := "arrow"
var caster: Player
var pierce := false
var steer := false
var bounces := 0
var parked := false
var returning := false
var _age := 0.0
var _seen: Array[Mutant] = []

func recall() -> void:
	if not returning:
		_seen.clear()
	parked = false
	returning = true
	life = maxf(life, 1.0)

func _physics_process(delta: float) -> void:
	life -= delta
	_age += delta
	if life <= 0.0:
		_finish(position)
		return
	if kind == "disc" and (_age > 0.75 or life < 0.2):
		recall()
	if kind == "spear" and _age >= 0.52 and not returning:
		parked = true
	if returning:
		if not is_instance_valid(caster):
			queue_free()
			return
		var to := caster.position + Vector2(0, -22) - position
		if to.length() < maxf(12.0, 440.0 * delta):
			queue_free()
			return
		velocity = to.normalized() * 440.0
	elif steer:
		if not is_instance_valid(caster):
			queue_free()
			return
		var aim := caster.attack_direction(false)
		if aim != Vector2.ZERO:
			velocity = velocity.lerp(aim * 245.0, minf(delta * 8.0, 1.0))
	if parked:
		queue_redraw()
		return

	var next := position + velocity * delta
	if kind == "rain_signal":
		position = next
		return
	var wall := {}
	if kind != "arrow" and not returning:
		var query := PhysicsRayQueryParameters2D.create(global_position, get_parent().to_global(next), 1)
		wall = get_world_2d().direct_space_state.intersect_ray(query)
		if not wall.is_empty():
			next = get_parent().to_local(wall.position)

	var hits: Array[Dictionary] = []
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if not enemy.alive() or _seen.has(enemy):
			continue
		var contact: Variant = CombatGeometry.segment_rect(position, next, enemy.body_rect().grow(HIT_REACH.get(kind, 1.0)))
		if contact is Vector2:
			hits.append({"at": contact, "enemy": enemy, "distance": position.distance_squared_to(contact)})
	hits.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.distance < b.distance)
	for entry: Dictionary in hits:
		var enemy: Mutant = entry.enemy
		if not enemy.alive():
			continue
		_seen.append(enemy)
		if kind == "fire":
			_finish(entry.at)
			return
		if is_instance_valid(caster):
			caster.deal_damage(enemy, damage, signf(velocity.x) * 90.0, lift, lift != 0.0)
		else:
			enemy.take_hit(damage, signf(velocity.x) * 90.0, lift, lift != 0.0)
		if kind == "ice":
			enemy.slow_for(1.1, 0.18)
		hit.emit()
		if kind == "spear" and not returning:
			position = entry.at
			parked = true
			return
		if not pierce and kind != "ricochet":
			_finish(entry.at)
			return

	position = next
	if not wall.is_empty():
		if kind == "spear":
			parked = true
		elif kind == "disc":
			recall()
		elif bounces > 0:
			bounces -= 1
			var normal: Vector2 = wall.normal
			position += normal * 1.5
			velocity = velocity.bounce(normal)
			_seek_after_bounce(normal)
		else:
			_finish(position)
			return
	queue_redraw()

func _seek_after_bounce(normal: Vector2) -> void:
	var nearest := 175.0
	var direction := Vector2.ZERO
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		var offset := enemy.body_rect().get_center() - position
		if enemy.alive() and not _seen.has(enemy) and offset.length() < nearest and offset.dot(normal) > 0:
			nearest = offset.length()
			direction = offset.normalized()
	if direction != Vector2.ZERO:
		velocity = direction * velocity.length()

func _finish(at: Vector2) -> void:
	impact.emit(at)
	queue_free()

func _draw() -> void:
	var d := velocity.normalized()
	var side := d.orthogonal()
	match kind:
		"spear", "disc":
			if kind == "disc":
				d = Vector2.from_angle(_age * 28.0)
				side = d.orthogonal()
			draw_line(-17.0 * d, 16.0 * d, EDGE, 2)
			draw_line(-14.0 * d, 13.0 * d, BLUE, 1)
			draw_colored_polygon(PackedVector2Array([25.0 * d, 12.0 * d - 3.0 * side, 13.0 * d + 3.0 * side]), CORE)
			if kind == "disc":
				draw_arc(Vector2.ZERO, 24.0, -_age * 28.0, TAU - _age * 28.0 - 0.9, 22, Color(BLUE, 0.55), 2)
				draw_colored_polygon(PackedVector2Array([-25.0 * d, -12.0 * d + 3.0 * side, -13.0 * d - 3.0 * side]), CORE)
		"wave":
			draw_set_transform(Vector2.ZERO, 0.45 * signf(d.x), Vector2(0.55, 1.0))
			draw_arc(Vector2.ZERO, 21, -1.45, 1.45, 16, EDGE, 7)
			draw_arc(Vector2.ZERO, 23, -1.37, 1.37, 16, BLUE, 4)
			draw_arc(Vector2.ZERO, 25, -1.15, 1.15, 16, CORE, 1)
		"fire":
			draw_line(-14.0 * d, Vector2.ZERO, Color("#bf4223"), 5)
			draw_circle(Vector2.ZERO, 5, Color("#f78043"))
			draw_circle(d * 2.0, 2, Color("#fff0a7"))
		"ice":
			draw_colored_polygon(PackedVector2Array([11.0 * d, -6.0 * d + 4.0 * side, -14.0 * d, -6.0 * d - 4.0 * side]), BLUE)
			draw_line(-12.0 * d, 9.0 * d, CORE, 1)
		_:
			draw_line(-18.0 * d, 4.0 * d, Color(BLUE, 0.55), 2.0 if pierce else 1.0)
			draw_line(-10.0 * d, 5.0 * d, CORE, 1.0)
			if pierce:
				draw_line(-24.0 * d, 1.0 * d, Color(EDGE, 0.65), 3.0)
