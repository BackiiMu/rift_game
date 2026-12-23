extends SceneTree
## godot --path . -s tests/shot.gd -- /저장/폴더   (창이 잠깐 뜬다)

func _init() -> void:
	_run.call_deferred()

func wait(n: int) -> void:
	for i in n:
		await physics_frame

func snap(path: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path)

func _run() -> void:
	var out := OS.get_cmdline_user_args()[0]
	change_scene_to_file("res://scenes/town.tscn")
	await wait(30)
	await snap(out + "/intro.png")
	paused = false
	current_scene.get_children().filter(func(c: Node) -> bool: return c.has_method("advance")).map(func(c: Node) -> void: c.queue_free())
	current_scene.player.position.x = 405
	await wait(60)
	await snap(out + "/town.png")
	current_scene.player.position.x = 850
	await wait(60)
	await snap(out + "/rift.png")
	paused = false
	var run: GDScript = load("res://scripts/run.gd")
	run.start()
	var shots := [["combat", 1, "C01"], ["memory", 3, "M01"], ["shop", 7, "S01"], ["hazard", 6, "H01"], ["tall", 4, "C08"]]
	for shot: Array in shots:
		var room: Dictionary = run.rooms[shot[1]]
		room.tpl = shot[2]
		room.mirror = false
		room.mask = 0
		room.mod = {}
		room.type = run.templates()[shot[2]].type
		run.at = shot[1]
		run.hp = 100
		change_scene_to_file("res://scenes/main.tscn")
		await wait(10)
		current_scene.player.position.x += 90
		await wait(90)
		await snap(out + "/%s.png" % shot[0])
	quit()
