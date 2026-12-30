class_name PrayingBoss
extends Mutant
## 기도하는 손의 거대 보스. 움직임과 수치는 Character_editor/game/boss_mock.html 시안(크기 70%)과 같다.
## 팔의 좌표는 "보스 좌표"(발밑이 원점, 화면의 1/K)이고, 판정과 솟는 손은 게임 좌표다.

signal awakened

const K := 0.7
const MAX_HP := 1800
const ARENA := 340.0 # 발밑에서 왼쪽 벽까지
const DAMAGE := {"slam": 18, "sweep": 14, "thrust": 14, "clap": 22, "erupt": 12}
const WINDOW := {"slam": 1.4, "sweep": 1.3, "thrust": 1.2, "clap": 1.6, "erupt": 1.8}
const BOX := Vector2(180, 296)
const BODY_SIZE := Vector2i(380, 300)
const WARP := """
shader_type canvas_item;
uniform vec2 lean;
uniform float time = 0.0;
const vec2 SIZE = vec2(380.0, 300.0);
const float PAD = 40.0;
varying vec4 tint;
void vertex() {
	tint = COLOR;
}
void fragment() {
	vec2 px = UV * (SIZE + PAD * 2.0) - PAD;
	float h = 296.0 - floor(px.y / 2.0) * 2.0;
	float k = pow(clamp(h / 230.0, 0.0, 1.15), 1.5);
	vec2 off = vec2(lean.x * k + sin(time * 0.9 + h * 0.022) * 2.6 * k, (lean.y - sin(time * 1.5) * 3.2) * k);
	vec2 src = (px - floor(off + 0.5)) / SIZE;
	vec4 c = texture(TEXTURE, src);
	if (src.x < 0.0 || src.y < 0.0 || src.x > 1.0 || src.y > 1.0) c = vec4(0.0);
	COLOR = c * tint;
}
"""

class Arm:
	var far := false
	var shoulder := Vector2.ZERO
	var home := Vector2.ZERO
	var pos := Vector2.ZERO
	var from := Vector2.ZERO
	var goal := Vector2.ZERO
	var angle := PI
	var state := "idle"
	var attack := ""
	var pose := "open"
	var t := 0.0
	var length := 1.0
	var rest := 1.0
	var flash := 0.0
	var centre := 0.0
	var hit := false
	var part: BossPart

var active := false
var dead := false
var auto := true
var phase_two := false
var rise := 0.0 # 0이면 바닥 아래, 1이면 다 솟음
var _art := {}
var _layers: Array = []
var _offsets := {}
var _arms: Array[Arm] = []
var _eruptions: Array = []
var _waves: Array = []
var _lean := Vector2.ZERO
var _lean_speed := Vector2.ZERO
var _clock := 0.0
var _last_hit := -1.0
var _body_flash := 0.0
var _since_start := 0.0
var _clap_wait := 3.0
var _erupt_wait := 3.0
var _clip := Control.new()
var _inside := Node2D.new() # 솟아오를 때 함께 움직인다
var _back := Node2D.new()
var _front := Node2D.new()
var _marks := Node2D.new()
var _effects := Node2D.new()
var _body := SubViewport.new()
var _painter := Node2D.new()
var _shown := Sprite2D.new()
var _warp := ShaderMaterial.new()

func _init() -> void:
	max_health = MAX_HP
	health = MAX_HP
	size = Vector2(120, 150)

func _ready() -> void:
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/boss_art.json"))
	_layers = data.layers
	_offsets = data.offsets
	for id: String in _offsets:
		_art[id] = load("res://assets/boss/%s.png" % id)
	for far in [true, false]:
		var arm := Arm.new()
		arm.far = far
		arm.shoulder = Vector2(18, -194) if far else Vector2(-32, -162)
		arm.home = Vector2(-206, -210) if far else Vector2(-232, -94)
		arm.pos = arm.home
		arm.part = BossPart.new()
		arm.part.boss = self
		add_child(arm.part)
		_arms.append(arm)
	_body.size = BODY_SIZE
	_body.transparent_bg = true
	_body.disable_3d = true
	_body.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_body.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	_painter.position = BOX
	_painter.draw.connect(_paint_body)
	_body.add_child(_painter)
	add_child(_body)

	# 바닥 아래는 잘라서 솟아오르게 보인다.
	_clip.clip_contents = true
	_clip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_clip.position = Vector2(-600, -400)
	_clip.size = Vector2(1200, 402)
	add_child(_clip)
	_inside.position = -_clip.position
	_clip.add_child(_inside)
	_back.scale = Vector2.ONE * K
	_back.z_index = -2
	_back.draw.connect(_draw_back)
	_inside.add_child(_back)
	var shader := Shader.new()
	shader.code = WARP
	_warp.shader = shader
	_shown.texture = _body.get_texture()
	_shown.material = _warp
	_shown.centered = false
	_shown.position = -BOX - Vector2(40, 40)
	_shown.scale = Vector2(460.0 / 380.0, 380.0 / 300.0)
	_back.add_child(_shown)
	_marks.z_index = -1
	_marks.draw.connect(_draw_marks)
	add_child(_marks)
	_front.scale = Vector2.ONE * K
	_front.z_index = 2
	_front.draw.connect(_draw_front)
	_inside.add_child(_front)
	_effects.z_index = 3
	_effects.draw.connect(_draw_effects)
	add_child(_effects)
	_apply_rise()

## 다 솟은 뒤에 부른다. 이때부터 맞고 공격한다.
func awaken() -> void:
	rise = 1.0
	active = true
	add_to_group("mutants")
	for arm in _arms:
		arm.part.add_to_group("mutants")
	awakened.emit()

func alive() -> bool:
	return active and not dead

func body_rect() -> Rect2:
	return Rect2(position.x - 62, position.y - 130, 132, 130)

func take_hit(amount: int, _knockback: float, _lift := 0.0, _heavy := false) -> void:
	# 한 번의 휘두름이 몸과 손에 같이 닿아도 한 번만 받는다.
	if not alive() or _clock - _last_hit < 0.06:
		return
	_last_hit = _clock
	_body_flash = 0.1
	health = maxi(0, health - amount)
	if not phase_two and health <= max_health / 2:
		phase_two = true
		_clap_wait = 3.0
		_erupt_wait = 1.0
	if health == 0:
		dead = true
		remove_from_group("mutants")
		for arm in _arms:
			arm.part.remove_from_group("mutants")
			_go(arm, "fall", Vector2(arm.pos.x, -18), 0.8)
		_eruptions.clear()
		died.emit(self)

# ── 움직임 ─────────────────────────────
func _physics_process(delta: float) -> void:
	_clock += delta # 맞는 간격은 시간 정지 중에도 흐른다.
	if alive():
		delta = combat_delta(delta)
		if delta <= 0.0:
			return
	_since_start += delta
	_body_flash = maxf(0.0, _body_flash - delta)
	for i in _arms.size():
		_arms[i].flash = maxf(0.0, _arms[i].flash - delta)
		_update_arm(_arms[i], delta, i)
		_arms[i].part.position = _arms[i].pos * K
	if alive():
		_think(delta)
		_update_eruptions(delta)
	elif dead:
		rise = maxf(0.0, rise - delta / 3.0)
	_update_lean(delta)
	for w: Dictionary in _waves:
		w.t += delta
	_waves = _waves.filter(func(w: Dictionary) -> bool: return w.t < 0.35)
	_apply_rise()

func _apply_rise() -> void:
	_inside.position = -_clip.position + Vector2(0, (1.0 - rise) * 240.0)
	_warp.set_shader_parameter("lean", _lean)
	_warp.set_shader_parameter("time", _clock)
	_painter.queue_redraw()
	_back.queue_redraw()
	_front.queue_redraw()
	_marks.queue_redraw()
	_effects.queue_redraw()

func _window(attack: String) -> float:
	return WINDOW[attack] * (0.8 if phase_two else 1.0)

func _attacking(a: Arm) -> bool:
	return a.state == "ready" or a.state == "strike"

func _hero() -> Vector2: # 게임 좌표, 발밑 기준
	return target.position - position

func _go(a: Arm, state: String, goal: Vector2, length: float) -> void:
	a.state = state
	a.from = a.pos
	a.goal = goal
	a.t = 0.0
	a.length = length

func _begin(a: Arm, attack: String) -> void:
	a.attack = attack
	a.hit = false
	_since_start = 0.0
	var hero := _hero()
	match attack:
		"slam": _go(a, "ready", Vector2(clampf(hero.x / K, -440, -40), -216), 0.9)
		"sweep": _go(a, "ready", Vector2(-68, -28), 0.9)
		"thrust": _go(a, "ready", Vector2(-68, clampf(hero.y - 24, -136, -24) / K), 0.75)

func _clap() -> bool:
	if not _arms.all(func(a: Arm) -> bool: return a.state == "idle"):
		return false
	var hero := _hero()
	var y := clampf(hero.y - 24, -126, -26) / K
	var cx := clampf(hero.x, -233, -148) / K
	for i in _arms.size():
		var a := _arms[i]
		a.attack = "clap"
		a.hit = false
		a.centre = cx
		_go(a, "ready", Vector2(cx + (-130 if i else 120), y), 1.0)
	_since_start = 0.0
	return true

## 마지막으로 솟은 손은 한동안 남아 딜 시간을 준다.
func _erupt() -> void:
	for i in 4:
		_eruptions.append({"x": null, "t": -0.45 * i, "hit": false, "stay": _window("erupt") if i == 3 else 0.0, "flash": 0.0, "part": null})

func _launch(a: Arm) -> void:
	var hero := _hero()
	match a.attack:
		"slam": _go(a, "strike", Vector2(a.goal.x, -24), 0.14)
		"sweep": _go(a, "strike", Vector2((-ARENA + 16) / K, -28), 1.0)
		"thrust": _go(a, "strike", Vector2(clampf(hero.x - 30, -ARENA + 40, -168) / K, a.pos.y), 0.22)
		"clap": _go(a, "strike", Vector2(a.centre + (30 if a.pos.x > a.centre else -30), a.pos.y), 0.2)

func _turn(a: Arm, to: float, speed: float, delta: float) -> void:
	a.angle += angle_difference(a.angle, to) * minf(1.0, delta * speed)
	a.angle = wrapf(a.angle, -PI, PI)

func _update_arm(a: Arm, delta: float, i: int) -> void:
	a.t += delta
	var u := clampf(a.t / a.length, 0.0, 1.0)
	var smooth := u * u * (3.0 - 2.0 * u)
	var hero := _hero() if target else Vector2(-200, 0)
	match a.state:
		"idle":
			if active:
				a.rest -= delta
			var drift := a.home + Vector2(sin(_clock * 1.1 + i * 2.4) * 12, sin(_clock * 1.7 + i * 4) * 10)
			a.pos = a.pos.lerp(drift, minf(1.0, delta * 3.0))
			a.pose = "open"
			var aim := atan2((hero.y - 30) / K - a.pos.y, hero.x / K - a.pos.x)
			_turn(a, aim, 4, delta)
			if absf(a.angle) < 2.5:
				_turn(a, -2.6 if a.angle < 0.0 else 2.6, 4, delta)
		"ready":
			if a.attack == "slam" and u < 0.7:
				a.goal.x = clampf(hero.x / K, -440, -40)
			a.pos = a.from.lerp(a.goal, smooth)
			if u > 0.75:
				a.pos += Vector2(randf() - 0.5, randf() - 0.5) * 3.0
			a.pose = "claw" if a.attack == "slam" else ("open" if a.attack == "clap" else "flat")
			_turn(a, PI * 0.5 + 0.55 if a.attack == "slam" else (0.0 if a.attack == "clap" and a.pos.x < a.centre else PI), 9, delta)
			if u >= 1.0:
				_launch(a)
		"strike":
			a.pos = a.from.lerp(a.goal, smooth if a.attack == "sweep" else u * u)
			if a.attack == "slam":
				a.pose = "slam"
				a.angle = PI - 0.3
			if a.attack == "clap":
				a.pose = "flat"
			var at := a.pos * K
			if not a.hit and absf(hero.x - at.x) < 40 * K and absf(hero.y - 17 - at.y) < 34 * K:
				a.hit = true
				_hurt(a.attack, 1.0 if hero.x > at.x else -1.0)
			if u >= 1.0:
				if a.attack == "slam" or (a.attack == "clap" and i == 0):
					var wave := Vector2(a.centre if a.attack == "clap" else a.pos.x, a.pos.y + 20 if a.attack == "clap" else 0.0) * K
					_waves.append({"at": wave, "t": 0.0})
				_go(a, "drop", Vector2(a.pos.x, -24), 0.02 if a.attack == "slam" else 0.25)
		"drop":
			a.pos = a.from.lerp(a.goal, u * u)
			a.pose = "slam"
			if u >= 1.0:
				_go(a, "open", a.pos, _window(a.attack))
		"open":
			# 다른 팔이 아직 공격 중이면 딜 시간은 줄지 않는다.
			if _arms.any(_attacking):
				a.t -= delta
			a.pose = "slam"
			_turn(a, PI - 0.22 if cos(a.angle) < 0.0 else 0.22, 5, delta)
			if u >= 1.0:
				_go(a, "return", a.home, 0.65)
		"return":
			a.pos = a.from.lerp(a.goal, smooth)
			a.pose = "open"
			_turn(a, PI, 6, delta)
			if u >= 1.0:
				a.state = "idle"
				a.rest = 0.3 + randf() * 0.5 if phase_two else 0.8 + randf() * 0.8
		"fall":
			a.pos = a.from.lerp(a.goal, u * u)
			a.pose = "slam"

func _hurt(attack: String, dir: float) -> void:
	target.take_hit(DAMAGE[attack], dir * 160.0)

func _think(delta: float) -> void:
	if not auto:
		return
	if phase_two:
		_clap_wait -= delta
		_erupt_wait -= delta
	if not _eruptions.is_empty() or _arms.any(func(a: Arm) -> bool: return a.state == "drop" or a.state == "open"):
		return
	var calm := _arms.all(func(a: Arm) -> bool: return a.state == "idle")
	if phase_two and _erupt_wait <= 0.0:
		if calm:
			_erupt_wait = 9.0
			_erupt()
		return
	if phase_two and _clap_wait <= 0.0:
		if _clap():
			_clap_wait = 11.0
		return
	var idle := _arms.filter(func(a: Arm) -> bool: return a.state == "idle" and a.rest <= 0.0)
	if idle.is_empty() or _since_start < (0.55 if phase_two else 1.2):
		return
	if not phase_two and _arms.any(_attacking):
		return
	var r := randf()
	var grounded := _hero().y > -30
	_begin(idle.pick_random(), "slam" if r < 0.45 else ("sweep" if r < 0.75 and grounded else "thrust"))

func _update_eruptions(delta: float) -> void:
	var hero := _hero()
	for e: Dictionary in _eruptions:
		e.t += delta
		e.flash = maxf(0.0, e.flash - delta)
		if e.t >= 0.0 and e.x == null:
			e.x = clampf(hero.x, -ARENA + 16, -32)
		if e.t > 0.75 and e.t < 1.3 and not e.hit and absf(hero.x - e.x) < 18 and hero.y > -50:
			e.hit = true
			_hurt("erupt", 1.0 if hero.x > e.x else -1.0)
		# 다 솟아 있는 동안은 때릴 수 있다.
		var out: bool = e.x != null and e.t > 0.9 and e.t < 1.35 + e.stay
		if out and e.part == null:
			var part := BossPart.new()
			part.boss = self
			part.rect = Rect2(-16, -62, 32, 62)
			part.position = Vector2(e.x, 0)
			add_child(part)
			part.add_to_group("mutants")
			e.part = part
		elif not out and e.part != null and is_instance_valid(e.part):
			e.part.remove_from_group("mutants")
			e.part.queue_free()
			e.part = null
	_eruptions = _eruptions.filter(func(e: Dictionary) -> bool: return e.t < 1.7 + e.stay)

func _update_lean(delta: float) -> void:
	var goal := Vector2.ZERO
	for a in _arms:
		if a.state == "idle":
			continue
		goal.x += clampf((a.pos.x - a.home.x) * 0.13, -26, 20)
		goal.y += clampf((a.pos.y - a.home.y) * 0.09, -8, 15)
	# 용수철: 늦게 따라오고 살짝 되튄다
	_lean_speed.x += ((goal.x - _lean.x) * 60 - _lean_speed.x * 9) * delta
	_lean_speed.y += ((goal.y - _lean.y) * 70 - _lean_speed.y * 10) * delta
	_lean += _lean_speed * delta

# ── 그리기 ─────────────────────────────
func _warp_at(h: float) -> Vector2:
	var k := pow(clampf(h / 230.0, 0.0, 1.15), 1.5)
	return Vector2(_lean.x * k + sin(_clock * 0.9 + h * 0.022) * 2.6 * k, (_lean.y - sin(_clock * 1.5) * 3.2) * k)

func _put(on: CanvasItem, id: String, at: Vector2, angle := 0.0, scale_by := Vector2.ONE, tint := Color.WHITE) -> void:
	on.draw_set_transform(at.round(), angle, scale_by)
	on.draw_texture(_art[id], -Vector2(_offsets[id][0], _offsets[id][1]).round(), tint)
	on.draw_set_transform(Vector2.ZERO)

func _arm_shape(a: Arm) -> Dictionary:
	var dir := Vector2.from_angle(a.angle)
	var wrist := a.pos - dir * (36 if a.far else 40)
	var cuff := wrist - dir * 26
	var w := _warp_at(-a.shoulder.y)
	var s := a.shoulder + w
	var bend := Vector2((s.x + cuff.x) / 2 + 8, minf((s.y + cuff.y) / 2 - 38, -70))
	return {"dir": dir, "wrist": wrist, "cuff": cuff, "s": s, "bend": bend, "w": w, "tile": _art["twist_far" if a.far else "twist"]}

func _at(m: Dictionary, t: float) -> Vector2:
	return BossBrush.curve(m.s, m.bend, m.cuff, t)

func _dim(a: Arm, r: Array) -> Array:
	return [r[0], r[0], r[1], r[2], r[3]] if a.far else r

## 몸속 여러 곳에서 나온 가닥이 한 다발로 모이는 부분
func _draw_root(on: CanvasItem, a: Arm, m: Dictionary, shift: Vector2) -> void:
	var s: Vector2 = m.s + shift
	var join := _at(m, 0.3) + shift
	for spec: Array in [[Vector2(26, -34), Vector2(-2, -30)], [Vector2(40, 6), Vector2(10, -4)], [Vector2(16, 44), Vector2(-8, 26)]]:
		BossBrush.rope(on, _art["twist_far"], s + spec[0], s + spec[1], join, 0.7 if a.far else 0.95, 0.7)
	BossBrush.rope(on, m.tile, s, s.lerp(m.bend + shift, 0.5), _at(m, 0.5) + shift, 1.4 if a.far else 1.7, 1.05 if a.far else 1.2)

func _wrap(on: CanvasItem, a: Arm, m: Dictionary, t: float, width: float, reach: float, ramp: Array, key: float) -> void:
	var p := _at(m, t)
	var f := (_at(m, t + 0.02) - p).normalized()
	var side := Vector2(-f.y, f.x)
	BossBrush.band(on, p + side * reach, p + f * 9, p - side * reach + f * 5, width, _dim(a, ramp), key)

func _draw_arm(on: CanvasItem, a: Arm) -> void:
	var m := _arm_shape(a)
	var far := a.far
	var dir: Vector2 = m.dir
	var wrist: Vector2 = m.wrist
	var cuff: Vector2 = m.cuff
	var bend: Vector2 = m.bend
	var limit := func(p: Vector2, length: float) -> float: return maxf(4.0, minf(length, -p.y - 4.0))
	if far:
		_draw_root(on, a, m, Vector2.ZERO)

	# 팔꿈치 아래로 이어지는 소매
	var top: Array = [0.66, 0.54, 0.42, 0.3].map(func(t: float) -> Vector2: return _at(m, t) + Vector2(0, 3))
	top.sort_custom(func(p: Vector2, q: Vector2) -> bool: return p.x < q.x)
	var lengths := []
	for i in 4:
		lengths.append(limit.call(top[i], [12, 30, 40, 52][i] * (0.75 if far else 1.0)))
	BossBrush.drape(on, top, lengths, _dim(a, BossBrush.WINE), _clock, 4, 9 if far else 2)

	BossBrush.rope(on, m.tile, _at(m, 0.42), bend.lerp(cuff, 0.42), cuff, 1.1 if far else 1.28, 0.75 if far else 0.8)
	BossBrush.rope(on, m.tile, cuff, cuff + dir * 13, wrist, 0.6 if far else 0.66, 0.46 if far else 0.5)

	var p := _at(m, 0.62)
	var q := _at(m, 0.78)
	var l := p if p.x < q.x else q
	var r := q if p.x < q.x else p
	var low := Vector2(l.x, maxf(l.y, r.y))
	BossBrush.drape(on, [l + Vector2(0, 2), (l + r) / 2.0, Vector2(maxf(r.x, l.x + 14), r.y + 2)],
		[limit.call(low, 26), limit.call(low, 46), limit.call(low, 24)], _dim(a, BossBrush.BONE), _clock, 4, 7 if far else 2)
	if not far:
		var e := _at(m, 0.7)
		BossBrush.emblem(on, Vector2(roundf(e.x), roundf(minf(e.y + 22, -14))), 3, BossBrush.WINE[1])
	_wrap(on, a, m, 0.44, 9 if far else 13, 13 if far else 17, BossBrush.BONE, 3)
	_wrap(on, a, m, 0.62, 7 if far else 10, 10 if far else 14, BossBrush.BONE, 5)
	_wrap(on, a, m, 0.82, 6 if far else 8, 9 if far else 12, BossBrush.WINE, 1)

	var side := "far_" if far else "near_"
	var id: String = side + ("open%d" % ((int(_clock * 7) + (3 if far else 0)) % 8) if a.pose == "open" else a.pose)
	var tint := Color(0.66, 0.6, 0.66) if far else Color.WHITE
	if a.flash > 0.0 or _body_flash > 0.0:
		tint *= Color(1.6, 1.6, 1.6)
	elif a.state == "open":
		var glow := 1.18 + 0.14 * sin(_clock * 10)
		tint *= Color(glow, glow, glow)
	tint.a = 1.0
	# 손 그림은 왼쪽을 본다. 오른쪽을 향할 때는 위아래를 뒤집어 엄지 쪽을 지킨다.
	_put(on, id, wrist, a.angle - PI, Vector2(1, -1 if cos(a.angle) > 0.1 else 1), tint)
	var cuffed := wrist - dir * 14
	var n := Vector2(-dir.y, dir.x)
	BossBrush.band(on, cuffed + n * 11, cuffed - dir * 5, cuffed - n * 11, 6 if far else 8, _dim(a, BossBrush.BONE), 5)
	BossBrush.drape(on, [cuffed + Vector2(-7, 3), cuffed + Vector2(7, 3)],
		[limit.call(cuffed, 16), limit.call(cuffed, 30), limit.call(cuffed, 12)], _dim(a, BossBrush.WINE), _clock, 2, 6)

## 몸: 겹(layer)으로 쌓아 손과 천이 따로 움직인다. 원점은 발밑.
func _paint_body() -> void:
	var on := _painter
	var busy := _arms.any(func(a: Arm) -> bool: return a.state == "ready")
	for l: Dictionary in _layers:
		if l.has("image"):
			on.draw_texture(_art[l.image], -BOX)
		elif l.has("pray"):
			var t: float = _clock * 1.6 + l.phase
			var at := Vector2(l.x + roundf(sin(t) * 1.4 + (randf() - 0.5) * 2 * float(busy)), l.y + roundf(cos(t * 1.3) * 1.8))
			_put(on, "pray%d" % int(l.pray), at, sin(t * 0.8) * 0.09 + _lean.x * 0.006)
		elif l.has("sash"):
			var s: Array = l.sash
			var key: float = s[4]
			var b := Vector2(s[1][0] + sin(_clock * 1.3 + key) * 3 + _lean.x * 0.12, s[1][1] + sin(_clock * 1.9 + key) * 2.5)
			BossBrush.band(on, Vector2(s[0][0], s[0][1]), b, Vector2(s[2][0], s[2][1]), s[3], BossBrush.BONE, key)
		elif l.has("tatter"):
			var d: Array = l.tatter
			var pts: Array = d[0].map(func(p: Array) -> Vector2: return Vector2(p[0], p[1]))
			BossBrush.drape(on, pts, d[1], BossBrush.WINE if d[2] == "wine" else BossBrush.BONE, _clock, d[4] + absf(_lean.x) * 0.15, d[3])
			if d[5] != null:
				var mark: Array = d[5]
				BossBrush.emblem(on, Vector2(mark[0] + roundf(sin(_clock * 1.7 + d[3])), mark[1]), mark[2], Color(mark[3]))
		elif l.has("lay"):
			var h: Array = l.lay
			var a: float = h[4] + maxf(0.0, sin(_clock * 2.1 + h[5])) * 0.14
			_put(on, "floor%d" % int(h[0]), Vector2(h[1], h[2]), a * h[3], Vector2(h[3], 1))
		elif l.has("root"):
			var arm := _arms[1]
			var m := _arm_shape(arm)
			_draw_root(on, arm, m, -m.w)

func _draw_back() -> void:
	var head := _warp_at(240)
	_put_behind(head)
	_draw_arm(_back, _arms[0])

func _put_behind(head: Vector2) -> void:
	_back.draw_set_transform(Vector2(roundf(-30 + head.x * 1.15), roundf(-244 + head.y)), _clock * (0.5 if phase_two else 0.12))
	_back.draw_texture(_art["halo"], Vector2(-48, -48))
	_back.draw_set_transform(Vector2.ZERO)
	# 몸 그림은 후광과 뒤팔 위에 놓인다.
	_shown.modulate = Color(1.35, 1.35, 1.35) if _body_flash > 0.0 else (Color(1.15, 0.92, 0.95) if phase_two else Color.WHITE)

func _draw_front() -> void:
	_draw_arm(_front, _arms[1])

func _draw_marks() -> void:
	for a in _arms:
		if a.state != "ready":
			continue
		var color := Color(1, 0.25, 0.31, 0.4 + 0.35 * sin(_clock * 18))
		if a.attack == "slam":
			_marks.draw_rect(Rect2(a.goal.x * K - 44 * K, -3, 88 * K, 3), color)
		if a.attack == "sweep":
			_marks.draw_rect(Rect2(-ARENA + 6, -3, ARENA - 46, 2), color)
	for e: Dictionary in _eruptions:
		if e.t >= 0.0 and e.x != null and e.t < 0.7:
			_marks.draw_rect(Rect2(e.x - 18, -3, 36, 3), Color(1, 0.25, 0.31, 0.4 + 0.4 * sin(_clock * 20)))

func _draw_effects() -> void:
	for e: Dictionary in _eruptions:
		if e.t < 0.0 or e.x == null:
			continue
		var up := clampf((e.t - 0.7) / 0.12, 0.0, 1.0) - clampf((e.t - 1.35 - e.stay) / 0.3, 0.0, 1.0)
		if up <= 0.0:
			continue
		var art: Texture2D = _art["erupt"]
		var corner := (Vector2(e.x, 74 * (1.0 - up) - 34) - Vector2(_offsets.erupt[0], _offsets.erupt[1])).round()
		var shown := minf(art.get_height(), -corner.y) # 바닥 위만
		if shown > 0.0:
			var tint := Color(1.6, 1.6, 1.6) if e.flash > 0.0 else Color.WHITE
			_effects.draw_texture_rect_region(art, Rect2(corner, Vector2(art.get_width(), shown)), Rect2(0, 0, art.get_width(), shown), tint)
	var gauge := func(x: float, left: float) -> void:
		_effects.draw_rect(Rect2(roundf(x) - 21, 5, 42, 4), Color("#160a10"))
		_effects.draw_rect(Rect2(roundf(x) - 20, 6, roundf(40 * left), 2), Color("#e8ddd2"))
	for a in _arms:
		if a.state == "open":
			gauge.call(a.pos.x * K, 1.0 - clampf(a.t / a.length, 0.0, 1.0))
	for e: Dictionary in _eruptions:
		if e.stay and e.x != null and e.t > 1.35:
			gauge.call(e.x, clampf(1.0 - (e.t - 1.35) / e.stay, 0.0, 1.0))
	for w: Dictionary in _waves:
		var k: float = w.t / 0.35
		for i in 18:
			var x: float = w.at.x + (1.0 if i % 2 else -1.0) * (10 + k * 90) * (0.4 + i / 18.0 * 0.6)
			_effects.draw_rect(Rect2(roundf(x), roundf(w.at.y - 3 - sin(k * 3) * (i % 5) * 4), 3, 3), Color(0.85, 0.78, 0.67, 1.0 - k))

func _draw() -> void:
	pass
