class_name Shot
extends Node2D
## 기계 혼합체의 탄.

var velocity := Vector2.ZERO
var damage := 10
var target: Player
var life := 2.5

func _physics_process(delta: float) -> void:
	position += velocity * delta
	life -= delta
	if target != null and target.body_rect().grow(2).has_point(position):
		target.take_hit(damage, signf(velocity.x) * 80.0)
		queue_free()
	elif life <= 0.0:
		queue_free()

func _draw() -> void:
	draw_circle(Vector2.ZERO, 3.0, Color("#ff9a40"))
	draw_circle(Vector2.ZERO, 1.5, Color("#fff0b0"))
