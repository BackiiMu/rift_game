class_name PracticeArt
## Packed frames recorded by the practice room's original pixel renderer.

const ROOT := "res://assets/practice/"
const MAX_ATLASES := 5
static var _catalog := {}
static var _aliases := {}
static var _atlases := {}
static var _recent: Array[int] = []

static func clip(id: String) -> Dictionary:
	if _catalog.is_empty():
		var source := JSON.parse_string(FileAccess.get_file_as_string(ROOT + "clips.json")) as Dictionary
		_catalog = source.clips
		_aliases = source.aliases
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
	var frames: Array = animation[layer]
	var i := maxi(0, int(time * float(animation.fps)))
	return frames[i % frames.size() if loop else mini(i, frames.size() - 1)]

static func draw_frame(on: CanvasItem, frame: Array, at: Vector2, face := 1.0, angle := 0.0, length_scale := 1.0) -> void:
	if frame.is_empty():
		return
	var size := Vector2(frame[3], frame[4])
	on.draw_set_transform(at.round(), angle, Vector2(face * length_scale, 1.0))
	on.draw_texture_rect_region(_atlas(int(frame[0])), Rect2(Vector2(frame[5], frame[6]), size), Rect2(Vector2(frame[1], frame[2]), size), Color.WHITE, false, true)
	on.draw_set_transform(Vector2.ZERO)
