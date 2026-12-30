class_name Arrow
extends Node2D
## 화살과 무기 투척. 이동 구간 전체에서 적과 지형을 검사한다.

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
var charged_art := false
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
		queue_redraw()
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
	var id := "projectile_charge" if charged_art else "projectile_arrow"
	var angle := velocity.angle()
	var at := Vector2.ZERO
	var face := 1.0
	var loop := false
	match kind:
		"spear":
			id = "projectile_spear"
		"disc":
			id = "projectile_disc"
			angle = 0.0
			loop = true
		"wave":
			id = "projectile_wave"
			face = signf(velocity.x)
			angle = 0.0
			at.y = 16.0
		"fire":
			id = "magic_fire"
			face = signf(velocity.x) if absf(velocity.x) > 0.01 else 1.0
			angle = velocity.angle() if face > 0.0 else velocity.angle() - PI
	PracticeArt.draw_frame(self, PracticeArt.sample(id, _age, "front", loop), at, face, angle)
