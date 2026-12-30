class_name Story
## 대사와 진행 상태. 설정의 원본은 ../Character_editor/game/STORY.md.
## 상태는 게임을 켜 둔 동안만 유지된다(저장 기능은 아직 없다).

static var test_all_skills := true # 테스트용. 출시 전에 false로.
static var intro_seen := false
static var from_town := false
static var deaths := 0
static var just_died := false
static var memories: Array[String] = []
static var grand_cooldowns := {} # 새 방에서 플레이어 노드가 바뀌어도 유지되는 대기술 쿨다운

const VOICE := "알 수 없는 목소리"
const ME := "나"

const INTRO := [
	["", "멀쩡하던 마을에 재앙이 닥쳤다."],
	["", "집은 불타 무너졌고, 마을 한가운데가 갈라졌다."],
	["", "미지에 닿은 사람들은 터져 죽거나, 미쳐 버렸다."],
	[ME, "……색이 빠져나갔다. 손끝까지 새까맣다."],
	[ME, "해결할 방법은 저 균열 안에 있어."],
]
# 죽을 때마다 미지의 존재가 살려 준다.
const DEATHS := [
	[["", "숨이 끊어졌다. ……그런데 끊어지지 않았다."], [VOICE, "아직은 안 돼."]],
	[[VOICE, "또 왔구나. 괜찮아, 몇 번이든 돌려보내 줄게."], [ME, "왜 나를 살리는 거지?"]],
	[[VOICE, "검어질수록 너는 이곳에 어울려."]],
]
# 마을의 유품: [x, 이름, 대사]
const TOWN_RELICS := [
	[122.0, "병사의 투구", [["", "투구에 손을 대자, 몸에 밴 검술이 흘러든다."], ["병사의 기억", "문을 지켜. 저게 나오면 안 돼."]]],
	[405.0, "사냥꾼의 활", [["", "부러진 활에 손을 대자, 시위를 당기던 감각이 흘러든다."], ["사냥꾼의 기억", "하늘이 먼저 갈라졌어. 새들이 거꾸로 떨어졌지."]]],
	[790.0, "수비대원의 창", [["", "꽂힌 창에 손을 대자, 창을 내지르던 몸놀림이 흘러든다."], ["수비대원의 기억", "누가 안에서 부르고 있어. 내 이름을 알아."]]],
]
# 기억을 다시 만났을 때 보여 줄 대사 (던전의 받침대, 보상)
const MEMORY_LINES := {
	"병사의 투구": [["병사의 기억", "문을 지켜. 저게 나오면 안 돼."]],
	"사냥꾼의 활": [["사냥꾼의 기억", "하늘이 먼저 갈라졌어."]],
	"수비대원의 창": [["수비대원의 기억", "누가 안에서 부르고 있어."]],
	"문지기의 유해": [["문지기의 기억", "문을 닫았는데, 안쪽에서 닫은 거였어."]],
	"어린 종지기의 유해": [["종지기의 기억", "종탑까지 한 번에 뛰어오를 수 있었으면 했어요."]],
	"대장장이의 유해": [["대장장이의 기억", "쇠가 살처럼 물러졌어. 아무리 두드려도 펴지지 않았지."]],
	"나무꾼의 유해": [["나무꾼의 기억", "나무를 찍었는데 피가 났어."]],
	"좀도둑의 유해": [["좀도둑의 기억", "문 딴 집마다 사람이 없었어. 옷만 남아 있었지."]],
}

# 유품과 거기서 읽어내는 기술 (scripts/skills.gd의 id)
const SKILL_OF := {
	"병사의 투구": "sword", "사냥꾼의 활": "bow", "수비대원의 창": "spear",
	"문지기의 유해": "glaive", "어린 종지기의 유해": "rise",
	"대장장이의 유해": "hammer", "나무꾼의 유해": "axe", "좀도둑의 유해": "short",
}

## 단축키 칸(Skills.KEY_LABELS 순서)에 놓인 기술. 빈 칸은 "". 마지막 칸(X)은 기본 공격이다.
static var slots: Array[String] = ["", "", "", "", "", "", "", "", "", "", "great"]

## 대검(기본 무기)과 지금까지 읽어낸 기술, 주먹
static func owned() -> Array[String]:
	var result: Array[String] = ["great"]
	for title in memories:
		result.append(SKILL_OF[title])
	result.append("punch")
	if test_all_skills:
		result.append_array(PracticeMoves.DATA.keys())
	return result

## i번 칸에 놓는다. 기본 공격은 X에만, 스킬은 나머지 칸에만 놓인다.
## 다른 칸에 있던 스킬이면 두 칸을 맞바꾼다.
static func assign(i: int, id: String) -> void:
	if not owned().has(id) or Skills.is_basic(id) != (i == Skills.BASIC_SLOT):
		return
	var from := slots.find(id)
	if from >= 0 and from != i:
		slots[from] = slots[i]
	slots[i] = id

## 새로 읽어낸 기술: 기본 공격은 바로 X에 쥐고, 스킬은 빈 칸에 놓는다.
static func auto_assign(id: String) -> void:
	if slots.has(id):
		return
	if Skills.is_basic(id):
		assign(Skills.BASIC_SLOT, id)
	else:
		var free := slots.find("")
		assign(free if free >= 0 and free < Skills.BASIC_SLOT else 0, id)

static func reset_slots() -> void:
	slots.fill("")
	slots[Skills.BASIC_SLOT] = "great"
	for id in owned():
		if not Skills.is_basic(id) and not PracticeMoves.DATA.has(id):
			auto_assign(id)
	if test_all_skills:
		for id: String in ["grave", "hole", "bloom", "fist_dragon", "sword_rapid", "great_leap", "sword_iaido", "fire"]:
			auto_assign(id)

static func grant_all() -> void:
	if not test_all_skills or memories.size() == SKILL_OF.size():
		return
	for title: String in SKILL_OF:
		if not memories.has(title):
			memories.append(title)
	reset_slots()

static func death_lines() -> Array:
	return DEATHS[clampi(deaths - 1, 0, DEATHS.size() - 1)]
