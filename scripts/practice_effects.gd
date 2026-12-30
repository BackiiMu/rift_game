class_name PracticeEffects
extends Node2D
## The original front/back effect layers, attached to the live player, arrows and targets.

var rope := PackedVector2Array()
var _active: Array[Dictionary] = []
var _back := Node2D.new()
var _anchor := Vector2.ZERO
var _facing := 1.0
var _art := ""
var _time := 0.0
var _phase := 0.0

@onready var combat: PracticeCombat = get_parent()

func _ready() -> void:
	_back.z_as_relative = false
	_back.z_index = -2
	add_child(_back)
	_back.draw.connect(_draw_layer.bind(_back, "back"))

func cast_at(at: Vector2, facing: float) -> void:
	_anchor = at
	_facing = facing

func play(id: String, at: Vector2, face: float, angle := 0.0, span := 1.0, length := 0.0) -> void:
	var duration := length if length > 0.0 else PracticeArt.duration(id)
	if duration > 0.0:
		_active.append({"id": id, "at": at, "face": face, "angle": angle, "span": span, "age": 0.0, "time": duration})

func keep_tail() -> void:
	var clip := PracticeArt.clip(_art)
	if not clip.has("tail") or _time >= float(clip.seconds):
		return
	var fixed: bool = clip.fixed
	_active.append({
		"id": _art, "at": _anchor if fixed else combat.player.position, "face": _facing if fixed else combat.player.facing,
		"angle": 0.0, "span": 1.0, "age": _time, "time": PracticeArt.duration(_art), "tail": true,
	})

func _process(delta: float) -> void:
	_phase = fposmod(_phase + delta, 1.0)
	for i in range(_active.size() - 1, -1, -1):
		_active[i].age += delta
		if _active[i].age >= _active[i].time:
			_active.remove_at(i)
	_select_frame()
	queue_redraw()
	_back.queue_redraw()

func _select_frame() -> void:
	var player := combat.player
	_art = player.skill
	_time = 0.0
	if combat.casting():
		if combat._art != "":
			_art = combat._art
			_time = minf(combat._elapsed - combat._art_start, PracticeArt.duration(_art))
			player.sprite.self_modulate.a = 0.0
			return
		if combat._id in ["ice", "fire", "lightning", "blood_pact"]:
			_art = ""
		elif combat._id == "sword_iaido":
			if combat._aim.y < -0.25:
				_art += "_up"
			elif combat._aim.y > 0.25:
				_art += "_down"
		elif combat._id == "bow_slide" and combat._air:
			_art += "_air"
		if PracticeMoves.DATA[combat._id].get("hold", "") == "charge":
			_art += "_wind" if combat._charging else "_%d" % combat._level()
		var clip := PracticeArt.clip(_art) if _art != "" else {}
		if not clip.is_empty():
			if combat._id in PracticeMoves.GRAND:
				_time = combat._elapsed
			elif combat._charging:
				_time = float(clip.seconds) * combat._charge / 1.05
			elif combat._id == "sword_iaido" and combat._elapsed > combat._cue:
				_time = float(clip.cue) + combat._elapsed - combat._cue
			else:
				_time = _align_cue(combat._elapsed, combat._duration, combat._cue, clip)
	elif _art != "":
		if _art == Skills.PLUNGE:
			_art = "plunge_" + combat._plunge_style
		elif _art == "plunge_land":
			_art = "land_" + combat._plunge_style
		var clip := PracticeArt.clip(_art)
		if not clip.is_empty():
			var data := Skills.info(player.skill)
			var count := player.sprite.sprite_frames.get_frame_count(player.sprite.animation)
			var elapsed := (player.sprite.frame + player.sprite.frame_progress) / float(data.get("fps", 24.0))
			var hit_frame: float = data.get("shoot", data.hits[0].frames[0] if not data.hits.is_empty() else 2)
			_time = _align_cue(elapsed, count / float(data.get("fps", 24.0)), hit_frame / float(data.get("fps", 24.0)), clip)
	var show_body := _art != "" and not PracticeArt.sample(_art, _time, "front").is_empty()
	if _art == "bloom" and _time >= PracticeArt.event(_art, "body_end", 5.27):
		show_body = false
	player.sprite.self_modulate.a = 0.0 if show_body else 1.0

func _align_cue(elapsed: float, length: float, cue: float, clip: Dictionary) -> float:
	var source_cue: float = clip.cue
	var seconds: float = clip.seconds
	if source_cue > 0.0 and cue > 0.0 and cue < length:
		if elapsed <= cue:
			return elapsed / cue * source_cue
		return lerpf(source_cue, seconds, clampf((elapsed - cue) / (length - cue), 0.0, 1.0))
	return seconds * clampf(elapsed / maxf(0.01, length), 0.0, 1.0)

func _draw() -> void:
	_draw_layer(self, "front")

func _draw_layer(on: Node2D, layer: String) -> void:
	var feet := combat.player.position
	if layer == "back":
		_draw_screen(on, "screen_back")
		_draw_screen(on, "screen_tint")
	else:
		_draw_screen(on, "screen_flash")
	if _art != "":
		var fixed: bool = PracticeArt.clip(_art).get("fixed", false)
		var at := _anchor - feet if fixed else Vector2.ZERO
		var face := _facing if fixed else float(combat.player.facing)
		PracticeArt.draw_frame(on, PracticeArt.sample(_art, _time, layer), at, face)
	for spirit: Dictionary in combat._legion:
		if spirit.age < 0.0:
			continue
		var clip := "spirit_%d" % spirit.index
		var time: float = spirit.age if spirit.age < 2.7 else 0.80 + fposmod(spirit.age - 0.80, 1.90)
		if spirit.get("dying", -1.0) >= 0.0:
			clip += "_die"
			time = spirit.dying
		PracticeArt.draw_frame(on, PracticeArt.sample(clip, time, layer), spirit.at - feet, spirit.face)
	for f: Dictionary in _active:
		var frame_layer := "tail" if layer == "front" and f.get("tail", false) else layer
		PracticeArt.draw_frame(on, PracticeArt.sample(f.id, f.age, frame_layer), f.at - feet, f.face, f.angle, f.span)
	if layer != "front":
		return
	if rope.size() == 2:
		var span := rope[1] - rope[0]
		PracticeArt.draw_frame(on, PracticeArt.sample("chain_link", 0.0, layer), rope[0] - feet, 1.0, span.angle(), span.length() / 120.0)
	for i in combat._shots.size():
		var at := combat._held_arrow(i)
		PracticeArt.draw_frame(on, PracticeArt.sample("projectile_held", _phase, layer), at - feet, 1.0, combat._shots[i].angle())
	_draw_screen(on, "screen_front")

func _draw_screen(on: CanvasItem, layer: String) -> void:
	var tint := layer == "screen_tint"
	if _art != "":
		var face := _facing if PracticeArt.clip(_art).get("fixed", false) else float(combat.player.facing)
		PracticeArt.draw_screen_frame(on, PracticeArt.sample(_art, _time, layer), face, tint)
	for f: Dictionary in _active:
		PracticeArt.draw_screen_frame(on, PracticeArt.sample(f.id, f.age, layer), f.face, tint)
