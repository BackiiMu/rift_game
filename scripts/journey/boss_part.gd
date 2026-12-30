class_name BossPart
extends Mutant
## 보스의 맞는 부위(손). 받은 피해를 보스에게 넘긴다. 위치는 보스가 옮긴다.

var boss: PrayingBoss
var rect := Rect2(-28, -20, 56, 40) # position 기준

func _ready() -> void:
	pass

func _physics_process(_delta: float) -> void:
	pass

func _draw() -> void:
	pass

func alive() -> bool:
	return boss.alive()

func hit_receiver() -> Mutant:
	return boss

func slow_for(time: float, speed_scale: float) -> void:
	boss.slow_for(time, speed_scale)

func body_rect() -> Rect2:
	return Rect2(boss.position + position + rect.position, rect.size)

func take_hit(amount: int, _knockback: float, _lift := 0.0, _heavy := false) -> void:
	boss.take_hit(amount, 0.0)
