class_name PracticeArt
## Packed frames recorded by the practice room's original pixel renderer.

const ROOT := "res://assets/practice/"
const MAX_ATLASES := 5
static var _catalog := {}
static var _aliases := {}
static var _atlases := {}
static var _recent: Array[int] = []
static var _screen_size := Vector2.ZERO
static var _screen_origin := Vector2.ZERO

static func clip(id: String) -> Dictionary:
	if _catalog.is_empty():
		var source := JSON.parse_string(FileAccess.get_file_as_string(ROOT + "clips.json")) as Dictionary
		_catalog = source.clips
		_aliases = source.aliases
		_screen_size = Vector2(source.view[0], source.view[1])
		_screen_origin = Vector2(source.view[2], source.view[3])
	return _catalog.get(_aliases.get(id, id), {})

static func duration(id: String) -> float:
	return clip(id).get("seconds", 0.0)

static func event(id: String, name: String, fallback: float) -> float:
	return clip(id).get("events", {}).get(name, fallback)

static func _atlas(index: int) -> Texture2D:
	if not _atlases.has(index):
		_atlases[index] = load(ROOT + "atlas_%d.png" % index)
	_recent.erase(index)
	_recent.push_back(index)
	if _recent.size() > MAX_ATLASES:
		_atlases.erase(_recent.pop_front())
	return _atlases[index]

static func sample(id: String, time: float, layer: String, loop := false) -> Array:
	var animation := clip(id)
	if animation.is_empty():
		return []
	var frames: Array = animation.get(layer, [])
	if frames.is_empty():
		return []
	var i := maxi(0, int(time * float(animation.fps)))
	return frames[i % frames.size() if loop else mini(i, frames.size() - 1)]

static func draw_frame(on: CanvasItem, frame: Array, at: Vector2, face := 1.0, angle := 0.0, length_scale := 1.0) -> void:
	if frame.is_empty():
		return
	var size := Vector2(frame[3], frame[4])
	on.draw_set_transform(at.round(), angle, Vector2(face * length_scale, 1.0))
	on.draw_texture_rect_region(_atlas(int(frame[0])), Rect2(Vector2(frame[5], frame[6]), size), Rect2(Vector2(frame[1], frame[2]), size), Color.WHITE, false, true)
	on.draw_set_transform(Vector2.ZERO)

static func draw_screen_frame(on: CanvasItem, frame: Array, face: float, tint_strip := false) -> void:
	if frame.is_empty():
		return
	var placement := screen_placement(on.get_viewport_rect(), face)
	on.draw_set_transform_matrix(on.get_global_transform_with_canvas().affine_inverse() * placement)
	var region := Rect2(frame[1], frame[2], frame[3], frame[4])
	var area := Rect2(frame[5], frame[6], _screen_size.x if tint_strip else region.size.x, region.size.y)
	on.draw_texture_rect_region(_atlas(int(frame[0])), area, region, Color.WHITE, false, true)
	on.draw_set_transform(Vector2.ZERO)

static func screen_placement(screen: Rect2, face: float) -> Transform2D:
	var fit := screen.size / _screen_size
	var start := screen.position + _screen_origin * fit * Vector2(face, 1.0)
	if face < 0.0:
		start.x += screen.size.x
	return Transform2D(Vector2(fit.x * face, 0), Vector2(0, fit.y), start)
