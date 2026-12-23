class_name Arrow
extends Node2D
## 화살 하나. 처음 닿은 적에게 피해를 주고 사라진다.

var velocity := Vector2(360, 0)
var lift := 0.0
var damage := 18
var life := 1.4
signal hit

func _physics_process(delta: float) -> void:
	position += velocity * delta
	life -= delta
	for enemy: Mutant in get_tree().get_nodes_in_group("mutants"):
		if enemy.alive() and enemy.body_rect().grow(1).has_point(position):
			enemy.take_hit(damage, signf(velocity.x) * 90.0, lift, lift != 0.0)
			hit.emit()
			queue_free()
			return
	if life <= 0.0:
		queue_free()

func _draw() -> void:
	var d := velocity.normalized()
	draw_line(-10.0 * d, 4.0 * d, Color("#f2fbff"), 1.0)
	draw_line(-18.0 * d, -10.0 * d, Color(0.62, 0.83, 1.0, 0.4), 1.0)
