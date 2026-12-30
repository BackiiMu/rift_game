class_name Skills
## 기술 수치. hits의 frames는 시트의 프레임 번호, box는 발 위치 기준(오른쪽을 볼 때)이다.

## 단축키 칸. 앞의 열 칸은 스킬만, 마지막 X 칸은 기본 공격만 놓는다.
const KEY_LABELS := ["Q", "W", "E", "R", "A", "S", "D", "F", "Z", "C", "X"]
const KEYCODES := [KEY_Q, KEY_W, KEY_E, KEY_R, KEY_A, KEY_S, KEY_D, KEY_F, KEY_Z, KEY_C, KEY_X]
const BASIC_SLOT := 10

const DATA := {
	"punch": {"name": "주먹", "short": "주먹", "tag": "기본공격 · 맨손", "desc": "맨손 연타", "basic": true,
		"fps": 36.0, "cooldown": 0.12,
		"hits": [{"frames": [4, 7], "damage": 7, "knockback": 55.0, "box": Rect2(6, -36, 22, 16)}]},
	"sword": {"name": "기본검", "short": "검", "tag": "기본공격 · 검", "desc": "내려베고, 올려베고, 찌른다", "basic": true,
		"fps": 30.0, "cooldown": 0.3, "step": 130.0, "step_frame": 4,
		"hits": [{"frames": [4, 6], "damage": 14, "knockback": 85.0, "box": Rect2(2, -58, 48, 56)}]},
	"glaive": {"name": "양날창 회전", "short": "양날창", "tag": "양날창", "desc": "돌리며 앞뒤를 두 번 벤다",
		"fps": 24.0, "cooldown": 3.0,
		"hits": [
			{"frames": [2, 6], "damage": 16, "knockback": 60.0, "box": Rect2(-30, -56, 68, 56)},
			{"frames": [8, 13], "damage": 16, "knockback": 90.0, "box": Rect2(-30, -56, 68, 56)},
		]},
	"rise": {"name": "비상 돌진", "short": "돌진", "tag": "창", "desc": "대각선 위로 날아오른다",
		"fps": 14.0, "cooldown": 2.0, "fly": [1, 5, Vector2(215, -215)],
		"hits": [{"frames": [1, 6], "damage": 22, "knockback": 120.0, "box": Rect2(0, -60, 46, 48)}]},
	"great": {"name": "대검", "short": "대검", "tag": "무기 · 대검", "desc": "횡베기, 올려치기, 내려찍기", "basic": true,
		"fps": 22.0, "cooldown": 0.3, "step": 150, "step_frame": 8, "shock_frame": 9, "shock_x": 36, "heavy": true, "hits": [{"frames": [8, 10], "damage": 36, "knockback": 180.0, "box": Rect2(-4, -66, 72, 66)}]},
	"short": {"name": "숏소드", "short": "숏소드", "tag": "무기 · 숏소드", "desc": "빠른 찌르기와 교차 베기, 회전 베기", "basic": true,
		"fps": 30.0, "cooldown": 0.2, "step": 130, "step_frame": 3, "hits": [{"frames": [3, 5], "damage": 9, "knockback": 50.0, "box": Rect2(2, -36, 42, 20)}]},
	"bow": {"name": "활", "short": "활", "tag": "무기 · 활", "desc": "당겨 쏘기, 속사, 모아 쏘기", "basic": true,
		"fps": 24.0, "cooldown": 0.2, "shoot": 5, "arrow_damage": 14, "hits": []},
	"hammer": {"name": "망치", "short": "망치", "tag": "무기 · 망치", "desc": "후려치고 올려친 뒤 뛰어올라 찍는다", "basic": true,
		"fps": 24.0, "cooldown": 0.3, "step": 110, "step_frame": 5, "heavy": true, "hits": [{"frames": [5, 7], "damage": 28, "knockback": 220.0, "box": Rect2(-6, -46, 74, 40)}]},
	"axe": {"name": "도끼", "short": "도끼", "tag": "무기 · 도끼", "desc": "찍고 휘감아 올린 뒤 뛰어 찍는다", "basic": true,
		"fps": 26.0, "cooldown": 0.3, "step": 120, "step_frame": 4, "heavy": true, "hits": [{"frames": [4, 6], "damage": 18, "knockback": 90.0, "box": Rect2(0, -64, 54, 64)}]},
	"spear": {"name": "창", "short": "창", "tag": "무기 · 창", "desc": "깊은 찌르기, 연속 찌르기, 돌려 치기", "basic": true,
		"fps": 26.0, "cooldown": 0.2, "step": 110, "step_frame": 3, "hits": [{"frames": [3, 5], "damage": 16, "knockback": 100.0, "box": Rect2(8, -34, 66, 16)}]},
}

## 무기 공격을 이어 누르면 나가는 순서. 첫 타는 DATA 또는 STEPS에 있다. 어느 키에 놓아도 같다.
const CHAINS := {
	"great": ["great1", "great2", "great3", "great"], "short": ["short", "short2", "short3"],
	"axe": ["axe", "axe2", "axe3"], "hammer": ["hammer", "hammer2", "hammer3"],
	"spear": ["spear", "spear2", "spear3"], "bow": ["bow", "bow2", "bow_quick", "bow3"],
	"punch": ["punch", "punch2", "fist3", "fist4", "punch3"], "sword": ["sword", "sword2", "sword3"],
	"twin": ["twin1", "twin2", "twin3", "twin4", "twin5"],
	"chain": ["chain1", "chain2", "chain3", "chain4"],
	"mixed": ["spear", "bow", "chain1", "punch", "sword", "twin1", "great1"],
}
const AIR_CHAIN := ["air1", "air2", "air3"] # 주먹·기본검의 공중 연타
const LAUNCHER := "launch" # ↑+공격
const AIR_CHAINS := {"great": ["great_air1", "great_air2", "great_air3"], "short": ["short_air1", "short_air2", "short_air3"], "axe": ["axe_air1", "axe_air2", "axe_air3"], "hammer": ["hammer_air1", "hammer_air2", "hammer_air3"], "spear": ["spear_air1", "spear_air2", "spear_air3"], "bow": ["bow_air1", "bow_air2", "bow_air3"]}
const LAUNCHERS := {"great": "great_up", "short": "short_up", "axe": "axe_up", "hammer": "hammer_up", "spear": "spear_up", "bow": "bow_up"}
const PLUNGE := "plunge" # 공중에서 ↓+X
const PLUNGE_SPEED := 520.0
# 떨어지면서 스치는 판정과 착지 충격파 (발 위치 기준)
const PLUNGE_BOX := Rect2(-14, -30, 28, 40)
const PLUNGE_DAMAGE := 14
const IMPACT_BOX := Rect2(-56, -34, 112, 36)
const IMPACT_DAMAGE := 30

## step: 앞으로 내딛는 속도, lift: 적을 띄우는 속도, heavy: 예고 중인 적도 끊는다.
const STEPS := {
	"punch2": {"fps": 36.0, "step": 70.0, "anim": "punch2",
		"hits": [{"frames": [4, 7], "damage": 8, "knockback": 60.0, "box": Rect2(6, -36, 24, 16)}]},
	"punch3": {"fps": 28.0, "step": 120.0, "anim": "punch3", "heavy": true,
		"hits": [{"frames": [4, 7], "damage": 16, "knockback": 190.0, "box": Rect2(4, -52, 36, 36)}]},
	"sword2": {"fps": 30.0, "step": 110.0, "step_frame": 3, "anim": "sword2",
		"hits": [{"frames": [3, 5], "damage": 15, "knockback": 70.0, "box": Rect2(0, -64, 50, 62)}]},
	"sword3": {"fps": 30.0, "step": 250.0, "step_frame": 4, "anim": "sword3", "heavy": true,
		"hits": [{"frames": [4, 7], "damage": 28, "knockback": 200.0, "box": Rect2(4, -38, 62, 24)}]},
	"launch": {"fps": 24.0, "anim": "launch", "heavy": true,
		"hits": [{"frames": [3, 5], "damage": 12, "knockback": 10.0, "lift": -300.0, "box": Rect2(0, -76, 40, 74)}]},
	"air1": {"fps": 26.0, "anim": "air1",
		"hits": [{"frames": [2, 5], "damage": 11, "knockback": 25.0, "lift": -120.0, "box": Rect2(-4, -56, 48, 58)}]},
	"air2": {"fps": 26.0, "anim": "air2",
		"hits": [{"frames": [2, 5], "damage": 12, "knockback": 25.0, "lift": -130.0, "box": Rect2(-4, -60, 48, 62)}]},
	"air3": {"fps": 24.0, "anim": "air3", "heavy": true,
		"hits": [{"frames": [3, 6], "damage": 26, "knockback": 130.0, "lift": 260.0, "box": Rect2(-6, -52, 52, 62)}]},
	"plunge": {"fps": 24.0, "anim": "plunge", "heavy": true, "hits": []},
	"plunge_land": {"fps": 20.0, "anim": "plunge_land", "hits": []},
	"great1": {"anim": "great1", "fps": 26.0, "step": 120, "step_frame": 4, "heavy": true, "hits": [{"frames": [4, 6], "damage": 22, "knockback": 120.0, "box": Rect2(-10, -44, 80, 36)}]},
	"great2": {"anim": "great2", "fps": 24.0, "step": 110, "step_frame": 3, "heavy": true, "hits": [{"frames": [3, 5], "damage": 26, "knockback": 60.0, "lift": -170.0, "box": Rect2(0, -78, 62, 78)}]},
	"great_air1": {"anim": "great_air1", "fps": 26.0, "heavy": true, "hits": [{"frames": [3, 5], "damage": 22, "knockback": 60.0, "lift": -130.0, "box": Rect2(-10, -44, 80, 50)}]},
	"great_air2": {"anim": "great_air2", "fps": 24.0, "heavy": true, "hits": [{"frames": [2, 4], "damage": 26, "knockback": 30.0, "lift": -130.0, "box": Rect2(0, -78, 62, 92)}]},
	"great_air3": {"anim": "great_air3", "fps": 22.0, "heavy": true, "hits": [{"frames": [7, 9], "damage": 36, "knockback": 180.0, "lift": 280.0, "box": Rect2(-4, -66, 72, 80)}]},
	"great_up": {"anim": "great_up", "fps": 24.0, "step": 60, "step_frame": 3, "heavy": true, "hits": [{"frames": [3, 5], "damage": 20, "knockback": 10.0, "lift": -330.0, "box": Rect2(0, -84, 56, 82)}]},
	"short2": {"anim": "short2", "fps": 30.0, "step": 100, "step_frame": 2, "hits": [{"frames": [2, 3], "damage": 6, "knockback": 30.0, "box": Rect2(0, -48, 36, 44)}, {"frames": [4, 5], "damage": 7, "knockback": 50.0, "box": Rect2(0, -52, 36, 48)}]},
	"short3": {"anim": "short3", "fps": 30.0, "step": 170, "step_frame": 6, "heavy": true, "hits": [{"frames": [3, 4], "damage": 8, "knockback": 30.0, "box": Rect2(-30, -42, 68, 34)}, {"frames": [6, 7], "damage": 16, "knockback": 170.0, "box": Rect2(0, -58, 44, 52)}]},
	"short_air1": {"anim": "short_air1", "fps": 30.0, "heavy": true, "hits": [{"frames": [2, 4], "damage": 9, "knockback": 25.0, "lift": -130.0, "box": Rect2(2, -36, 42, 34)}]},
	"short_air2": {"anim": "short_air2", "fps": 30.0, "heavy": true, "hits": [{"frames": [1, 2], "damage": 6, "knockback": 15.0, "lift": -130.0, "box": Rect2(0, -48, 36, 58)}, {"frames": [3, 4], "damage": 7, "knockback": 25.0, "lift": -130.0, "box": Rect2(0, -52, 36, 62)}]},
	"short_air3": {"anim": "short_air3", "fps": 30.0, "heavy": true, "hits": [{"frames": [2, 3], "damage": 8, "knockback": 30.0, "lift": 280.0, "box": Rect2(-30, -42, 68, 48)}, {"frames": [5, 6], "damage": 16, "knockback": 170.0, "lift": 280.0, "box": Rect2(0, -58, 44, 66)}]},
	"short_up": {"anim": "short_up", "fps": 28.0, "step": 50, "step_frame": 2, "heavy": true, "hits": [{"frames": [2, 4], "damage": 10, "knockback": 10.0, "lift": -300.0, "box": Rect2(0, -70, 40, 68)}]},
	"axe2": {"anim": "axe2", "fps": 26.0, "step": 100, "step_frame": 3, "heavy": true, "hits": [{"frames": [3, 5], "damage": 20, "knockback": 60.0, "lift": -130.0, "box": Rect2(-8, -72, 62, 70)}]},
	"axe3": {"anim": "axe3", "fps": 24.0, "step": 220, "step_frame": 2, "shock_frame": 6, "shock_x": 30, "shock_size": 0.8, "heavy": true, "hits": [{"frames": [5, 7], "damage": 34, "knockback": 180.0, "box": Rect2(-8, -72, 68, 72)}]},
	"axe_air1": {"anim": "axe_air1", "fps": 26.0, "heavy": true, "hits": [{"frames": [3, 5], "damage": 18, "knockback": 45.0, "lift": -130.0, "box": Rect2(0, -64, 54, 78)}]},
	"axe_air2": {"anim": "axe_air2", "fps": 26.0, "heavy": true, "hits": [{"frames": [2, 4], "damage": 20, "knockback": 30.0, "lift": -130.0, "box": Rect2(-8, -72, 62, 84)}]},
	"axe_air3": {"anim": "axe_air3", "fps": 24.0, "heavy": true, "hits": [{"frames": [4, 6], "damage": 34, "knockback": 180.0, "lift": 280.0, "box": Rect2(-8, -72, 68, 86)}]},
	"axe_up": {"anim": "axe_up", "fps": 26.0, "step": 60, "step_frame": 2, "heavy": true, "hits": [{"frames": [2, 4], "damage": 18, "knockback": 10.0, "lift": -320.0, "box": Rect2(0, -82, 54, 80)}]},
	"hammer2": {"anim": "hammer2", "fps": 23.0, "step": 90, "step_frame": 4, "heavy": true, "hits": [{"frames": [4, 6], "damage": 30, "knockback": 60.0, "lift": -230.0, "box": Rect2(0, -74, 62, 74)}]},
	"hammer3": {"anim": "hammer3", "fps": 22.0, "step": 170, "step_frame": 6, "shock_frame": 9, "shock_x": 38, "shock_size": 1.5, "heavy": true, "hits": [{"frames": [8, 10], "damage": 48, "knockback": 230.0, "box": Rect2(-4, -72, 78, 72)}]},
	"hammer_air1": {"anim": "hammer_air1", "fps": 24.0, "heavy": true, "hits": [{"frames": [4, 6], "damage": 28, "knockback": 110.0, "lift": -130.0, "box": Rect2(-6, -46, 74, 54)}]},
	"hammer_air2": {"anim": "hammer_air2", "fps": 23.0, "heavy": true, "hits": [{"frames": [3, 5], "damage": 30, "knockback": 30.0, "lift": -130.0, "box": Rect2(0, -74, 62, 88)}]},
	"hammer_air3": {"anim": "hammer_air3", "fps": 22.0, "heavy": true, "hits": [{"frames": [7, 9], "damage": 48, "knockback": 230.0, "lift": 280.0, "box": Rect2(-4, -72, 78, 86)}]},
	"hammer_up": {"anim": "hammer_up", "fps": 22.0, "step": 60, "step_frame": 2, "heavy": true, "hits": [{"frames": [2, 4], "damage": 24, "knockback": 10.0, "lift": -350.0, "box": Rect2(0, -86, 60, 84)}]},
	"spear2": {"anim": "spear2", "fps": 28.0, "step": 60, "step_frame": 1, "hits": [{"frames": [1, 2], "damage": 8, "knockback": 30.0, "box": Rect2(8, -42, 64, 22)}, {"frames": [4, 5], "damage": 8, "knockback": 30.0, "box": Rect2(8, -26, 64, 22)}, {"frames": [7, 8], "damage": 12, "knockback": 110.0, "box": Rect2(8, -34, 68, 18)}]},
	"spear3": {"anim": "spear3", "fps": 26.0, "step": 130, "step_frame": 7, "heavy": true, "hits": [{"frames": [2, 6], "damage": 14, "knockback": 40.0, "box": Rect2(-40, -72, 84, 48)}, {"frames": [8, 9], "damage": 26, "knockback": 200.0, "box": Rect2(0, -44, 66, 42)}]},
	"spear_air1": {"anim": "spear_air1", "fps": 26.0, "heavy": true, "hits": [{"frames": [2, 4], "damage": 16, "knockback": 50.0, "lift": -130.0, "box": Rect2(8, -34, 66, 30)}]},
	"spear_air2": {"anim": "spear_air2", "fps": 28.0, "heavy": true, "hits": [{"frames": [0, 1], "damage": 8, "knockback": 15.0, "lift": -130.0, "box": Rect2(8, -42, 64, 36)}, {"frames": [3, 4], "damage": 8, "knockback": 15.0, "lift": -130.0, "box": Rect2(8, -26, 64, 36)}, {"frames": [6, 7], "damage": 12, "knockback": 55.0, "lift": -130.0, "box": Rect2(8, -34, 68, 32)}]},
	"spear_air3": {"anim": "spear_air3", "fps": 26.0, "heavy": true, "hits": [{"frames": [1, 5], "damage": 14, "knockback": 40.0, "lift": 280.0, "box": Rect2(-40, -72, 84, 62)}, {"frames": [7, 8], "damage": 26, "knockback": 200.0, "lift": 280.0, "box": Rect2(0, -44, 66, 56)}]},
	"spear_up": {"anim": "spear_up", "fps": 26.0, "step": 60, "step_frame": 2, "heavy": true, "hits": [{"frames": [2, 4], "damage": 14, "knockback": 10.0, "lift": -310.0, "box": Rect2(0, -86, 52, 84)}]},
	"bow2": {"anim": "bow2", "fps": 24.0, "shoot": 3, "arrow_damage": 14, "hits": []},
	"bow3": {"anim": "bow3", "fps": 24.0, "shoot": 9, "arrows": 3, "arrow_damage": 16, "heavy": true, "hits": []},
	"bow_air1": {"anim": "bow_air1", "fps": 24.0, "shoot": 4, "arrow_damage": 14, "heavy": true, "hits": []},
	"bow_air2": {"anim": "bow_air2", "fps": 24.0, "shoot": 2, "arrow_damage": 14, "heavy": true, "hits": []},
	"bow_air3": {"anim": "bow_air3", "fps": 24.0, "shoot": 8, "arrows": 3, "aim": 28, "arrow_damage": 16, "heavy": true, "hits": []},
	"bow_up": {"anim": "bow_kick", "fps": 27.0, "step": 95, "step_frame": 2, "heavy": true, "hits": [{"frames": [2, 5], "damage": 15, "knockback": 18.0, "lift": -305.0, "box": Rect2(0, -66, 47, 63)}]},
}

static func is_basic(id: String) -> bool:
	return catalog(id).get("basic", false)

static func catalog(id: String) -> Dictionary:
	return DATA[id] if DATA.has(id) else PracticeMoves.DATA.get(id, {})

static func info(id: String) -> Dictionary:
	if STEPS.has(id):
		return STEPS[id]
	if PracticeMoves.STEPS.has(id):
		return PracticeMoves.STEPS[id]
	return catalog(id)

static func ground_chain(id: String) -> Array:
	return CHAINS.get(id, [])

static func air_chain(id: String) -> Array:
	return PracticeMoves.AIR_CHAINS.get(id, AIR_CHAINS.get(id, AIR_CHAIN))

static func launcher(id: String) -> String:
	return PracticeMoves.UP.get(id, LAUNCHERS.get(id, LAUNCHER))
