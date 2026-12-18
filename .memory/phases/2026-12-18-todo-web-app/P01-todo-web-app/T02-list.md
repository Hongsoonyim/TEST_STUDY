# Task: T02 검색·필터·정렬과 기한 계산

## Status: done

## Goal
오늘 날짜와 선택 조건을 넣으면 표시할 카드가 정확한 순서로 반환된다.

## Decision Summary
- D05~D07에 따라 검색과 필터를 결합하며 모든 정렬에서 완료 항목을 뒤로 보낸다.
- 빌드 과정 없이 일반 JavaScript로 작성한다. 아래 타입 표기는 인터페이스 명세용이다.

## Implementation

### I01. 현지 날짜 기준 필터와 정렬

- Related Files:
  - `todo-list.js` :: `window.TodoList` — 표시용 배열과 경고 계산, new

#### Details
- **Signatures & Types**:
```typescript
type Priority = "high" | "normal" | "low"
type Draft = { title: string, description: string, dueDate: string | null, priority: Priority }
type Todo = Draft & { id: number, completed: boolean }
type State = { nextId: number, items: Todo[] }
type Query = { text:string, status:"all"|"open"|"done", priority:Priority|"all", due:"all"|"today"|"week"|"overdue"|"none", sort:"due"|"newest"|"priority" }
TodoList.localDay(now: Date): string
TodoList.isOverdue(item: Todo, today: string): boolean
TodoList.select(items: readonly Todo[], query: Query, today: string): Todo[]
```
- **Data & Schema Fields**:
  - Todo는 모든 필드가 필수다. 제목은 양끝 공백 제거 후 1~100자, 설명은 기본 빈 문자열이며 최대 1,000자다. 길이는 HTML maxlength와 같은 UTF-16 단위다. 날짜는 실제 달력의 YYYY-MM-DD 또는 기본 null, 우선순위는 기본 normal, 완료는 기본 false다.
  - State는 빈 배열과 nextId 1로 시작한다. id는 중복 없는 양의 안전 정수이며 nextId보다 작다. 외래키는 없다. 등록 시에만 nextId를 배정하고 1 증가시킨다.
  - Query 기본값은 빈 text, status·priority·due는 all, sort는 due다. today는 현지 YYYY-MM-DD다. 저장 상태와 화면 조건은 분리한다.
- **Execution Flow / Logic**:
  1. Precondition & Validation: 검증된 항목과 유효한 Query를 받는다. localDay는 기기 현지 연·월·일을 0으로 채운다. 날짜 문자열을 UTC 시각으로 해석해 현지 날짜가 바뀌지 않게 한다.
  2. Core Processing: 검색어의 양끝 공백을 제거하고 소문자로 바꿔 제목 또는 설명의 부분 일치를 검사한다. 빈 검색은 모두 통과한다. 나머지 조건은 모두 만족해야 한다. open은 미완료, done은 완료다. today는 날짜 일치, week는 현지 정오 기준 달력 날짜를 이동해 구한 월요일~일요일 양끝 포함, none은 null이다. overdue는 미완료이며 날짜가 오늘보다 앞선 경우만 참이다.
  3. Error & Exception Handling: 날짜가 없으면 today·week·overdue에서 제외한다. 빈 결과는 빈 배열이다. 완료된 항목도 날짜가 맞으면 week·today에 포함한다.
  4. State Transition & Return: 필터 결과 사본을 미완료 우선으로 정렬한다. 각 그룹에서 due는 날짜 오름차순에 null 마지막, newest는 id 내림차순, priority는 high→normal→low다. 동률은 id 내림차순이다. 원본을 수정하지 않는다.

### I02. 주 경계 및 완료 항목 검사

- Related Files:
  - `tests/index.html` :: `#results` — 누적 테스트 결과 표시, modify
  - `tests/tests.js` :: `runListTests` — 브라우저 검증, modify

#### Details
- `runListTests(): void`에서 `check(label: string, passed: boolean): void`로 각 결과를 기록한다. 이전 테스트를 유지하고 새 검사를 순서대로 호출한다. 실제 사용자 저장소를 변경하지 않는다. 예외는 실패로 집계하고 모든 검사가 끝나면 #results에 통과 수와 실패 수, 실패 항목명을 표시한다.
- tests/index.html에서 tests.js 직전에 ../todo-list.js를 불러온다. 2026-12-30 기준 12/27·12/28·12/30·2027-01-03·01/04·null 중 이번 주는 12/28·12/30·01/03만 포함한다. 월·일요일을 각각 기준일로 다시 확인한다.
- 현지 자정 직후, 어제 완료/미완료, 오늘, 날짜 없음, 설명만 일치하는 영문 대소문자 검색, 조건 교집합과 빈 결과를 확인한다.
- id 1(미완료 low 오늘), 2(미완료 high 무기한), 3(완료 high 어제), 4(미완료 normal 오늘)의 결과는 due 4,1,2,3 / newest 4,2,1,3 / priority 2,4,1,3이다. 원본 순서도 확인한다.

## Acceptance Criteria
- [x] 주 경계와 기한 초과 규칙이 고정 날짜 검사와 일치한다.
- [x] 세 정렬에서 완료가 마지막이고 원본 순서가 보존된다.

## Validation
- 프로젝트 루트의 PowerShell에서 `Start-Process -FilePath (Resolve-Path .\tests\index.html).Path` 실행 후 브라우저에서 List 검사를 포함한 전체 통과, 실패 0건, 콘솔 예외 없음을 확인한다.

## Commit Message
```text
feat(todo): 검색·필터·정렬과 기한 계산

Plan: 2026-12-18-todo-web-app
Phase: P01-todo-web-app
Task: T02-list

- 현지 날짜 기준 필터와 정렬
- 주 경계 및 완료 항목 검사
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: 8cace72
