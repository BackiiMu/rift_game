class_name Sheet
## 가로로 늘어선 시트를 애니메이션 묶음으로 만든다.

static func frames(anims: Dictionary, cell := Vector2i(64, 64)) -> SpriteFrames:
	var result := SpriteFrames.new()
	result.remove_animation("default")
	for anim: String in anims:
		var info: Array = anims[anim] # [텍스처, fps, 반복]
		var texture: Texture2D = info[0]
		result.add_animation(anim)
		result.set_animation_speed(anim, info[1])
		result.set_animation_loop(anim, info[2])
		for i in int(texture.get_width() / cell.x):
			var atlas := AtlasTexture.new()
			atlas.atlas = texture
			atlas.region = Rect2(i * cell.x, 0, cell.x, cell.y)
			result.add_frame(anim, atlas)
	return result
