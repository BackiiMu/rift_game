# Rift (가제)

Godot 4.7, GDScript. 균열 던전 횡스크롤 로그라이크. 설계와 스토리는 `../Character_editor/game/`을 본다.

## 실행

Godot Project Manager에서 이 폴더를 가져와 F5.

| 동작 | 키보드 | 패드 |
|---|---|---|
| 이동 | ← → | 왼쪽 스틱, 십자키 |
| 점프(2단) | Space | A |
| 발판 아래로 | ↓ + Space | ↓ + A |
| 주먹 | X | X |
| 기술 | Q W E R A S D F Z (X = 기본공격) | Y B LB RB |
| 스킬창 | K | Back |
| 살펴보기, 균열 진입 | ↑ | 십자키 위 |
| 보스 처치 후 귀환 | ↑ | 십자키 위 |

## 구조

| 경로 | 내용 |
|---|---|
| `scenes/` | town(시작, 불타는 마을), main(던전 방), player |
| `scripts/run.gd`, `scripts/room.gd` | 챕터 생성(game/rules)과 방 하나의 진행 |
| `tools/widen.mjs` | 방 틀을 가로 1.5배로 넓히고 닿을 수 있는지 검사(export_rooms.py가 부른다) |
| `tools/export_rooms.py` | `python3 -I tools/export_rooms.py`로 방 틀·규칙·시안 그림을 다시 뽑는다 |
| `scripts/skills.gd` | 기술 수치(피해, 타격 구간, 쿨다운) |
| `scripts/story.gd` | 대사와 진행 상태. 대사는 여기서 고친다 |
| `tools/export_town.py` | `python3 -I tools/export_town.py`로 마을 배경을 시안에서 다시 뽑는다 |
| `scripts/` | 동작. 수치는 `@export`라 편집기에서 조절 |
| `assets/` | 스프라이트 시트. 직접 고치지 않는다 |
| `tools/export_sprites.mjs` | `node tools/export_sprites.mjs`로 시트를 다시 만든다 |
| `tests/` | `smoke.gd` 전투 검사, `story.gd` 진행 검사, `shot.gd` 화면 캡처 |

충돌 층: 1 벽/바닥, 2 플레이어, 3 적, 4 통과 발판.

## 전투

| 입력 | 동작 |
|---|---|
| 무기 키 연타/누르기 | 3타 콤보. X도 다른 키와 같은 기술 칸이라 스킬창에서 바꾼다. 무기: 대검(기본), 숏소드, 활, 망치, 도끼, 창, 기본검, 주먹 |
| ↑ + X | 띄우기 |
| 공중에서 X | 공중 3타, 마지막은 찍어 누르기 |
| 공중에서 ↓ + X | 내려찍기. 떨어지며 베고, 착지하면 양옆으로 충격파 |
| C 또는 Shift (패드 RT) | 대시. 무적, 공격을 끊는다 |
| 기술 키 | 기본 공격 도중에 바로 이어 쓸 수 있다 |

참고: 페르시아의 왕자 잃어버린 왕관의 1-2-3타, 띄우기, 공중 연계 구조.

테스트용으로 모든 기술을 가지고 시작한다(`scripts/story.gd`의 `test_all_skills`).

## 규칙 중 아직 없는 것

- 방 효과: 낙석, 불안정한 발판, 메아리
- 정예 변이: 불꽃, 기생
- 변주: 금 간 발판 바꿔치기, 빛깔. 금 간 발판은 부서지지 않는다
- 문 방향 맞추기(들어오는 문은 항상 틀의 첫 문)
- 2장, 저장, 사운드
