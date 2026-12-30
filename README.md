# Rift (가제)

Godot 4.7, GDScript. 균열 던전 횡스크롤 로그라이크. 설계·스토리·시안은 [Character_editor](https://github.com/BackiiMu/Character_editor)의 `game/`, `design/`을 본다.

## 실행

Godot Project Manager에서 이 폴더를 가져와 F5. 또는 `Godot --path .`.

시작 흐름: 프롤로그 컷씬(`Esc` 건너뛰기) → 균열 → 시체 구덩이 납골당 → 폐허 성당 → 문 앞에서 ↑ → 보스 "기도하는 손".

| 동작 | 키보드 | 패드 |
|---|---|---|
| 이동 | ← → | 왼쪽 스틱, 십자키 |
| 점프(2단) | Space | A |
| 발판 아래로 | ↓ + Space | ↓ + A |
| 기본 공격 | X | X |
| 무기 보조 공격 | V | LT |
| 스킬 | Q W E R A S D F Z C | Y B LB RB |
| 대시 | Shift | RT |
| 스킬창 | K | Back |
| 살펴보기, 균열 진입 | ↑ | 십자키 위 |
| 보스 처치 후 귀환 | ↑ | 십자키 위 |

## 구조

| 경로 | 내용 |
|---|---|
| `scenes/` | journey(시작), town(불타는 마을), main(던전 방), player |
| `scripts/journey/` | 프롤로그 컷씬, 지역 진행, 배경, 보스 |
| `scripts/skill_window.gd`, `skill_bar.gd`, `skill_ui.gd` | 스킬창과 단축키 바 |
| `tools/import_scenes.py` | `python3 -I tools/import_scenes.py`로 지역 배치와 그림을 시안에서 가져온다 |
| `tools/export_boss.py`, `export_skill_ui.py` | 보스·스킬창 그림을 시안 HTML에서 뽑는다(Chrome 필요) |
| `assets/fonts/` | 나눔명조(OFL, 라이선스 동봉) |
| `scripts/run.gd`, `scripts/room.gd` | 챕터 생성(game/rules)과 방 하나의 진행 |
| `tools/widen.mjs` | 방 틀을 가로 1.5배로 넓히고 닿을 수 있는지 검사(export_rooms.py가 부른다) |
| `tools/export_rooms.py` | `python3 -I tools/export_rooms.py`로 방 틀·규칙·시안 그림을 다시 뽑는다 |
| `scripts/skills.gd` | 기술 수치(피해, 타격 구간, 쿨다운) |
| `scripts/story.gd` | 대사와 진행 상태. 대사는 여기서 고친다 |
| `tools/export_town.py` | `python3 -I tools/export_town.py`로 마을 배경을 시안에서 다시 뽑는다 |
| `scripts/` | 동작. 수치는 `@export`라 편집기에서 조절 |
| `assets/` | 스프라이트 시트. 직접 고치지 않는다 |
| `tools/export_sprites.mjs` | `node tools/export_sprites.mjs`로 시트를 다시 만든다 |
| `tests/` | `journey.gd` 시작 흐름과 보스전, `smoke.gd` 전투, `story.gd` 마을·스킬창, `shot.gd` 화면 캡처 |

충돌 층: 1 벽/바닥, 2 플레이어, 3 적, 4 통과 발판.

## 전투

| 입력 | 동작 |
|---|---|
| X 연타 | 무기별 콤보. 대검·활·사슬낫은 4타, 양날창·주먹은 5타, 혼합은 일곱 무기를 차례로 쓴다. 무기는 K의 기본 공격 탭에서 바꾼다 |
| X 길게 누르기 | 창 돌리기, 대검 모아 베기, 활 차지 샷 등 무기별 공격 |
| ↑ + X | 띄우기 |
| 땅에서 ↓ + X | 장대 도약, 검풍, 슬라이딩 사격 등 무기별 공격 |
| 공중에서 X | 공중 연타 |
| 공중에서 ↓ + X | 내려찍기와 착지 충격파. 활은 아래로 화살을 쏜다 |
| V (패드 LT) | 투창, 양날창 투척, 발도, 잡기 등 장착 무기의 보조 공격 |
| Shift (패드 RT) | 대시. 무적, 공격을 끊는다 |
| 기술 키 | 기본 공격 도중에 바로 이어 쓸 수 있다 |

참고: 페르시아의 왕자 잃어버린 왕관의 1-2-3타, 띄우기, 공중 연계 구조.

테스트용으로 모든 기술을 가지고 시작한다(`scripts/story.gd`의 `test_all_skills`).
초기 단축키에서 E는 망자 소환, R은 검은 손 블랙홀, A는 벚꽃 발도, S는 혼합 난무다.
K의 스킬 공격 탭에서 이전·다음 버튼, Page Up·Page Down 또는 방향키로 나머지 기술을 찾을 수 있다.
무기 연습장 자료는 [동봉 라이선스](LICENSE.weapon-practice.txt)를 따른다.
전투 모션과 이펙트 프레임은 `tools/weapon_practice_source/`에 보관한 연습장 렌더러로 만든다.
Node 22.15 이상에서 `node tools/export_practice.mjs`를 실행하면 Godot에서 사용하는 `assets/practice/` 아틀라스를 다시 만들 수 있다.

## 규칙 중 아직 없는 것

- 방 효과: 낙석, 불안정한 발판, 메아리
- 정예 변이: 불꽃, 기생
- 변주: 금 간 발판 바꿔치기, 빛깔. 금 간 발판은 부서지지 않는다
- 문 방향 맞추기(들어오는 문은 항상 틀의 첫 문)
- 2장, 저장, 사운드
