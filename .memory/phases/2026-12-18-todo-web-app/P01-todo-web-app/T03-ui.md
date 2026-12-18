# Task: T03 반응형 화면과 사용자 동작 연결

## Status: done

## Goal
사용자가 한 페이지에서 목록을 관리하고 저장 오류를 수정한 뒤 같은 입력으로 재시도할 수 있다.

## Decision Summary
- D01~D09를 한국어 반응형 화면에 통합한다. 기존 저장·목록 모듈을 재사용한다.
- 빌드 과정 없이 일반 JavaScript로 작성한다. 아래 타입 표기는 인터페이스 명세용이다.

## Implementation

### I01. 공통 입력창과 목록 연결

- Related Files:
  - `index.html` :: `#todo-app`, `#editor` — 접근 가능한 구조와 입력 폼, new
  - `styles.css` :: `#toolbar`, `.todo-card`, `.overdue`, `#editor` — 반응형 배치, new
  - `app.js` :: `window.TodoApp.mount`, `render`, `openEditor`, `applyChange` — 사용자 이벤트와 상태, new
  - `todo-store.js` :: `TodoStore` — 저장 계약, read-only
  - `todo-list.js` :: `TodoList` — 목록 계약, read-only

#### Details
- **Signatures & Types**:
```typescript
type Priority = "high" | "normal" | "low"
type Draft = { title: string, description: string, dueDate: string | null, priority: Priority }
type Todo = Draft & { id: number, completed: boolean }
type State = { nextId: number, items: Todo[] }
type Change = { kind:"add", draft:Draft } | { kind:"edit", id:number, draft:Draft } | { kind:"toggle"|"remove", id:number }
type Result = { ok:true, state:State } | { ok:false, error:"title"|"description"|"dueDate"|"priority"|"missing"|"read"|"write"|"invalid" }
type StorageProvider = () => Pick<Storage,"getItem"|"setItem">
TodoStore.load(storage: StorageProvider): Result
TodoStore.commit(state: State, change: Change, storage: StorageProvider): Result
type Query = { text:string, status:"all"|"open"|"done", priority:Priority|"all", due:"all"|"today"|"week"|"overdue"|"none", sort:"due"|"newest"|"priority" }
TodoList.localDay(now: Date): string
TodoList.isOverdue(item: Todo, today: string): boolean
TodoList.select(items: readonly Todo[], query: Query, today: string): Todo[]
TodoApp.mount(root: HTMLElement, storage: StorageProvider, now: () => Date): void
render(): void
openEditor(id: number | null): void
applyChange(change: Change): boolean
```
- **Data & Schema Fields**:
  - Todo는 모든 필드가 필수다. 제목은 양끝 공백 제거 후 1~100자, 설명은 기본 빈 문자열이며 최대 1,000자다. 길이는 HTML maxlength와 같은 UTF-16 단위다. 날짜는 실제 달력의 YYYY-MM-DD 또는 기본 null, 우선순위는 기본 normal, 완료는 기본 false다.
  - State는 빈 배열과 nextId 1로 시작한다. id는 중복 없는 양의 안전 정수이며 nextId보다 작다. 외래키는 없다. 등록 시에만 nextId를 배정하고 1 증가시킨다.
  - 화면은 State, Query(빈 검색, 나머지 필터 all, 정렬 due), editingId(number|null, null은 추가)를 보유한다. 필터와 입력 초안은 저장하지 않는다.
- **Execution Flow / Logic**:
  1. Precondition & Validation: lang=ko, UTF-8, viewport를 설정하고 todo-store.js, todo-list.js, app.js를 defer 순서로 연결한다. #todo-app이 있으면 localStorage 제공 함수와 현재 시각 함수로 한 번 mount한다. load 실패 시 #notice에 오류와 새로고침 안내를 표시하고 쓰기를 막는다.
  2. Core Processing: #add와 #toolbar에 #search, #status(전체/미완료/완료), #priority(전체/높음/보통/낮음), #due(전체/오늘/이번 주/기한 초과/마감일 없음), #sort(마감일순/최신 등록순/우선순위순)를 배치한다. label과 Query 값을 연결한다. 입력·선택 변경, 창 포커스 복귀, 현지 자정마다 render에서 localDay와 select를 호출한다. #items에는 data-id로 구분한 카드와 완료 체크박스, 제목, 설명, 날짜, 우선순위, 수정·삭제 버튼을 만든다. 사용자 문자열은 textContent로 출력한다. isOverdue일 때만 빨간 날짜와 기한 초과 배지를 표시한다. 빈 목록과 검색 결과 없음은 문구를 구분한다.
     #editor는 공통 dialog다. form에 title, description, dueDate(date), priority 필드와 저장·취소를 둔다. 추가는 빈 값과 보통, 수정은 해당 id 값으로 시작한다. 제목에 포커스를 놓고 취소·Esc는 저장 없이 닫는다. 제출 시 기본 이동을 막고 빈 날짜를 null로 변환한다. 완료 체크는 toggle, 삭제는 window.confirm 승인 후에만 remove를 전달한다.
  3. Error & Exception Handling: applyChange는 commit 실패 시 false를 반환한다. 필드 오류는 입력 아래에 표시하고 해당 필드로 포커스를 옮긴다. 쓰기 실패는 열린 창 안 또는 #notice의 role=alert에 저장 공간과 권한 확인 후 재시도를 안내한다. 모달과 입력을 유지하고 체크박스는 이전 상태로 복원한다. 삭제 실패 시 카드도 유지한다.
  4. State Transition & Return: 성공 시에만 State를 교체하고 오류를 지운 뒤 입력창을 닫고 기존 조건으로 다시 그린다. true를 반환한다. 흰 배경, 파란 강조, 선명한 키보드 포커스, 카드 줄바꿈을 적용한다. 640px 미만 한 열, 그 이상 도구 모음 자동 줄바꿈, 본문 최대 960px, 모달 내부 세로 스크롤을 적용한다.

### I02. 저장 실패 복구와 반응형 화면 검사

- Related Files:
  - `tests/index.html` :: `#results` — 누적 테스트 결과 표시, modify
  - `tests/tests.js` :: `runUiTests` — 브라우저 검증, modify

#### Details
- `runUiTests(): Promise<void>`에서 `check(label: string, passed: boolean): void`로 각 결과를 기록한다. 이전 테스트를 유지하고 새 검사를 순서대로 호출한다. 실제 사용자 저장소를 변경하지 않는다. 예외는 실패로 집계하고 모든 검사가 끝나면 #results에 통과 수와 실패 수, 실패 항목명을 표시한다.
- tests/index.html에서 tests.js 전에 ../app.js를 추가한다. 자동 시작을 피하도록 #todo-app이 없는 테스트 문서에 같은 내부 요소를 가진 별도 루트를 만들고 mount에 가짜 저장소와 고정 시각을 전달한다.
- 공백 제목 오류, 저장 예외 뒤 입력 유지와 재시도, 문자열 <b>의 문자 그대로 표시, 정렬 후 정확한 id 수정, 체크 실패 복원, 완료 후 경고 제거, 검색과 필터 결합을 실제 DOM 이벤트로 확인한다.

## Acceptance Criteria
- [x] 세 화면 크기에서 버튼과 입력창을 모두 사용할 수 있다.
- [x] 추가·수정·완료·해제·삭제와 새로고침 후 상태가 일치한다.
- [x] 취소와 저장 실패가 원본을 변경하지 않는다.

## Validation
- 프로젝트 루트의 PowerShell에서 `Start-Process -FilePath (Resolve-Path .\tests\index.html).Path` 실행 후 브라우저에서 Ui 검사를 포함한 전체 통과, 실패 0건, 콘솔 예외 없음을 확인한다.
- `Start-Process -FilePath (Resolve-Path .\\index.html).Path`로 열고 별도 테스트 프로필에서 어제·오늘·무기한 항목을 등록한다. 정렬 변경 후 수정, Esc 취소, 완료·해제, 삭제 취소·승인, 새로고침을 차례로 확인한다. 저장 차단 시 성공으로 판정하지 않는다.
- 브라우저 개발자 도구로 360×800, 768×1024, 1280×800에서 긴 제목과 설명, 모달 저장 버튼, 키보드 이동, 가로 넘침 없음을 확인한다.

## Commit Message
```text
feat(todo): 반응형 화면과 사용자 동작 연결

Plan: 2026-12-18-todo-web-app
Phase: P01-todo-web-app
Task: T03-ui

- 공통 입력창과 목록 연결
- 저장 실패 복구와 반응형 화면 검사
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: pending
