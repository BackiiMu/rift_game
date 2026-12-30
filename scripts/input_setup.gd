class_name InputSetup
## 키보드와 게임패드 입력을 코드로 등록한다.

const KEYS := {
	"move_left": [KEY_LEFT], "move_right": [KEY_RIGHT], "move_down": [KEY_DOWN],
	"jump": [KEY_SPACE], "interact": [KEY_UP], "attack": [KEY_X], "restart": [KEY_ENTER],
	"attack_alt": [KEY_V],
	"skill1": [KEY_Q], "skill2": [KEY_W], "skill3": [KEY_E], "skill4": [KEY_R], "skill5": [KEY_A], "skill6": [KEY_S], "skill7": [KEY_D], "skill8": [KEY_F], "skill9": [KEY_Z], "skill10": [KEY_C], "skill_window": [KEY_K], "dash": [KEY_SHIFT],
}
const BUTTONS := {
	"move_left": JOY_BUTTON_DPAD_LEFT, "move_right": JOY_BUTTON_DPAD_RIGHT, "move_down": JOY_BUTTON_DPAD_DOWN,
	"jump": JOY_BUTTON_A, "interact": JOY_BUTTON_DPAD_UP, "attack": JOY_BUTTON_X, "restart": JOY_BUTTON_START,
	"skill1": JOY_BUTTON_Y, "skill2": JOY_BUTTON_B, "skill3": JOY_BUTTON_LEFT_SHOULDER, "skill4": JOY_BUTTON_RIGHT_SHOULDER, "skill_window": JOY_BUTTON_BACK,
}
const STICK := {"dash": [JOY_AXIS_TRIGGER_RIGHT, 1.0], "attack_alt": [JOY_AXIS_TRIGGER_LEFT, 1.0], "move_left": [JOY_AXIS_LEFT_X, -1.0], "move_right": [JOY_AXIS_LEFT_X, 1.0], "move_down": [JOY_AXIS_LEFT_Y, 1.0], "interact": [JOY_AXIS_LEFT_Y, -1.0]}

static func register() -> void:
	for action: String in KEYS:
		if InputMap.has_action(action):
			continue
		InputMap.add_action(action, 0.4)
		for code: Key in KEYS[action]:
			var key := InputEventKey.new()
			key.physical_keycode = code
			InputMap.action_add_event(action, key)
		if BUTTONS.has(action):
			var button := InputEventJoypadButton.new()
			button.button_index = BUTTONS[action]
			InputMap.action_add_event(action, button)
		if STICK.has(action):
			var motion := InputEventJoypadMotion.new()
			motion.axis = STICK[action][0]
			motion.axis_value = STICK[action][1]
			InputMap.action_add_event(action, motion)
