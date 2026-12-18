# Task: T01 할 일 검증과 저장

## Status: done

## Goal
사용자가 새로고침해도 같은 목록을 읽고 저장 실패 시 마지막 저장 상태를 유지할 수 있게 한다.

## Decision Summary
- D02·D04·D09에 따라 localStorage에 전체 상태를 한 키로 저장한다.
- 빌드 과정 없이 일반 JavaScript로 작성한다. 아래 타입 표기는 인터페이스 명세용이다.

## Implementation

### I01. 입력 검증과 변경 처리

- Related Files:
  - `todo-store.js` :: `window.TodoStore`, `validateDraft`, `validateState` — 검증 및 저장, new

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
validateDraft(draft: Draft): "title"|"description"|"dueDate"|"priority"|null
validateState(value: unknown): boolean
```
- **Data & Schema Fields**:
  - Todo는 모든 필드가 필수다. 제목은 양끝 공백 제거 후 1~100자, 설명은 기본 빈 문자열이며 최대 1,000자다. 길이는 HTML maxlength와 같은 UTF-16 단위다. 날짜는 실제 달력의 YYYY-MM-DD 또는 기본 null, 우선순위는 기본 normal, 완료는 기본 false다.
  - State는 빈 배열과 nextId 1로 시작한다. id는 중복 없는 양의 안전 정수이며 nextId보다 작다. 외래키는 없다. 등록 시에만 nextId를 배정하고 1 증가시킨다.
  - 키 todo-web-app.v1의 값은 State를 JSON으로 직렬화한 문자열이다. storage는 접근 자체가 차단되는 경우도 검사할 수 있게 함수로 받는다.
- **Execution Flow / Logic**:
  1. Precondition & Validation: load에서 getItem 결과가 null인 경우에만 초기 상태를 만든다. 파싱 후 배열·필드 타입, 유일한 id, 안전한 nextId, 정규화된 제목, 실제 날짜(0001~9999년, 윤년 포함), 우선순위를 검사한다.
  2. Core Processing: commit에서 입력과 기존 상태를 검사한다. 추가는 새 항목을 배열 끝에 붙이고 수정은 Draft 필드만 교체한다. 완료 전환은 completed만 반전하고 삭제는 선택한 id만 제외한다. 새 배열로 후보 상태를 만들고 재검증한다.
  3. Error & Exception Handling: 접근·읽기 실패는 read, JSON 구문 오류나 잘못된 상태는 invalid, 없는 id는 missing, 입력 오류는 필드명으로 반환한다. 검증 실패 시 쓰지 않는다. 직렬화 또는 setItem 예외는 write로 반환하고 원본 객체와 저장값을 보존한다.
  4. State Transition & Return: load는 검증한 상태를 반환한다. commit은 한 번의 setItem 성공 후에만 새 상태를 반환한다. 조회 자체로는 저장하지 않는다.

### I02. 저장 실패 및 원본 보존 검사

- Related Files:
  - `tests/index.html` :: `#results` — 누적 테스트 결과 표시, new
  - `tests/tests.js` :: `runStoreTests` — 브라우저 검증, new

#### Details
- `runStoreTests(): void`에서 `check(label: string, passed: boolean): void`로 각 결과를 기록한다. check와 실행기를 만들고 ../todo-store.js 다음에 tests.js를 로드한다. 실제 사용자 저장소를 변경하지 않는다. 예외는 실패로 집계하고 모든 검사가 끝나면 #results에 통과 수와 실패 수, 실패 항목명을 표시한다.
- 메모리 내 가짜 저장소로 빈 상태 → 추가 2건 → 수정 → 완료 및 해제 → 삭제 → 재조회 → 다시 추가를 검사한다. 삭제한 id는 재사용하지 않는다.
- 공백 제목, 제목 100/101자, 설명 1000/1001자, 2024-02-29와 2025-02-29, 잘못된 우선순위, 없는 id를 검사한다.
- 중복 id, 깨진 JSON, 접근 거부와 네 변경별 쓰기 예외를 주입해 오류 종류, 이전 JSON과 원본 객체 불변을 확인한다.

## Acceptance Criteria
- [x] 유효한 변경은 다시 읽어도 유지된다.
- [x] 잘못된 입력과 저장 실패 시 기존 값은 바뀌지 않는다.

## Validation
- 프로젝트 루트의 PowerShell에서 `Start-Process -FilePath (Resolve-Path .\tests\index.html).Path` 실행 후 브라우저에서 Store 검사를 포함한 전체 통과, 실패 0건, 콘솔 예외 없음을 확인한다.

## Commit Message
```text
feat(todo): 할 일 검증과 저장

Plan: 2026-12-18-todo-web-app
Phase: P01-todo-web-app
Task: T01-store

- 입력 검증과 변경 처리
- 저장 실패 및 원본 보존 검사
```

## Progress
- [x] 구현 완료
- [x] 검증 통과 (Chrome, 통과 40건, 실패 0건)
- commit: pending
