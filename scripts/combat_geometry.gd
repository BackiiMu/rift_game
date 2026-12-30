class_name CombatGeometry

## 가장 먼저 닿는 점. 시작점이 상자 안에 있으면 시작점을 돌려준다.
static func segment_rect(from: Vector2, to: Vector2, box: Rect2) -> Variant:
	if box.has_point(from):
		return from
	var corners := [box.position, Vector2(box.end.x, box.position.y), box.end, Vector2(box.position.x, box.end.y)]
	var nearest: Variant = null
	var distance := INF
	for i in 4:
		var point: Variant = Geometry2D.segment_intersects_segment(from, to, corners[i], corners[(i + 1) % 4])
		if point is Vector2 and from.distance_squared_to(point) < distance:
			distance = from.distance_squared_to(point)
			nearest = point
	return nearest
