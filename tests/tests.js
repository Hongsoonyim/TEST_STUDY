"use strict";

let passed = 0;
const failures = [];

function check(label, condition) {
  if (condition) passed += 1;
  else failures.push(label);
}

function runStoreTests() {
  const { load, commit } = window.TodoStore;
  let raw = null;
  let writes = 0;
  const storage = () => ({
    getItem(key) {
      if (key !== "todo-web-app.v1") throw Error(key);
      return raw;
    },
    setItem(key, value) {
      if (key !== "todo-web-app.v1") throw Error(key);
      writes += 1;
      raw = value;
    }
  });
  const draft = { title: "  첫째  ", description: "", dueDate: null, priority: "normal" };
  const add = fields => ({ kind: "add", draft: { ...draft, ...fields } });
  let state = load(storage).state;
  check("빈 저장소 조회", state.nextId === 1 && !state.items.length && writes === 0);

  function save(change) {
    const before = JSON.stringify(state);
    const count = writes;
    const result = commit(state, change, storage);
    check(change.kind + " 원본 유지", JSON.stringify(state) === before);
    check(change.kind + " 한 번 저장 후 재조회", result.ok && writes === count + 1 &&
      JSON.stringify(load(storage).state) === JSON.stringify(result.state));
    state = result.state;
  }

  save(add());
  check("제목 정리와 기본값", state.items[0].title === "첫째" && state.items[0].completed === false);
  save(add({ title: "둘째" }));
  const edit = { kind: "edit", id: 1, draft: { ...draft, title: "수정", id: 8, completed: true } };
  save(edit);
  check("수정 필드 제한", state.items[0].title === "수정" && state.items[0].id === 1 &&
    !state.items[0].completed && state.items[1].title === "둘째");
  const toggle = { kind: "toggle", id: 1 };
  save(toggle);
  check("완료", state.items[0].completed);
  save(toggle);
  check("완료 해제", !state.items[0].completed);
  save({ kind: "remove", id: 2 });
  state = load(storage).state;
  save(add({ title: "가".repeat(100), description: "나".repeat(1000), dueDate: "2024-02-29" }));
  check("길이 상한, 윤일, 삭제한 번호 재사용 방지", state.items.length === 2 &&
    state.items[1].id === 3 && state.nextId === 4 && state.items[1].dueDate === "2024-02-29");

  const snapshot = JSON.stringify(state);
  const count = writes;
  for (const [change, error] of [
    [add({ title: "  " }), "title"],
    [add({ title: "가".repeat(101) }), "title"],
    [add({ description: "나".repeat(1001) }), "description"],
    [add({ dueDate: "2025-02-29" }), "dueDate"],
    [add({ dueDate: "0000-01-01" }), "dueDate"],
    [add({ priority: "urgent" }), "priority"],
    [{ kind: "remove", id: 2 }, "missing"]
  ]) {
    check("잘못된 입력 " + error, commit(state, change, storage).error === error);
  }
  check("오류 시 쓰기 없음", writes === count && raw === snapshot && JSON.stringify(state) === snapshot);

  const first = state.items[0];
  for (const bad of ["{", "null", "", JSON.stringify({ nextId: 2, items: [first, first] }),
    JSON.stringify({ nextId: 1, items: [first] }),
    JSON.stringify({ nextId: 2, items: [{ ...first, completed: 0 }] })]) {
    check("잘못된 저장값 " + bad, load(() => ({ getItem: () => bad })).error === "invalid");
  }
  const denied = () => { throw new Error("차단"); };
  check("저장소 접근 차단", load(denied).error === "read" && commit(state, add(), denied).error === "read");
  check("읽기 차단", load(() => ({ getItem: denied })).error === "read");
  for (const change of [add(), edit, toggle, { kind: "remove", id: 1 }]) {
    const result = commit(state, change, () => ({ ...storage(), setItem: denied }));
    check(change.kind + " 쓰기 실패 복구", result.error === "write" &&
      JSON.stringify(state) === snapshot && raw === snapshot);
  }
}

function runListTests() {
  const { localDay, isOverdue, select } = window.TodoList;
  const today = "2026-12-30";
  const yesterday = "2026-12-29";
  const todo = (id, dueDate, priority = "normal", completed = false) => ({
    id, title: "Task " + id, description: "", dueDate, priority, completed
  });
  const ids = (items, query, day = today) => select(items, query, day).map(item => item.id).join(",");
  check("현지 자정 직후", localDay(new Date(2026, 0, 2, 0, 1)) === "2026-01-02");

  const dates = ["2026-12-27", "2026-12-28", today, "2027-01-03", "2027-01-04", null];
  const calendar = dates.map((date, i) => todo(i + 1, date, "normal", date === today));
  for (const day of [today, dates[1], dates[3]]) {
    check("연말 주간 범위 " + day, ids(calendar, { due: "week" }, day) === "2,4,3");
  }
  check("오늘 완료 포함", ids(calendar, { due: "today" }) === "3");
  check("기한 초과 목록", ids(calendar, { due: "overdue" }) === "1,2");

  const items = [
    todo(1, today, "low"), todo(2, null, "high"),
    todo(3, yesterday, "high", true), todo(4, today)
  ];
  items[3].description = "Review Notes";
  const before = JSON.stringify(items);
  check("어제 미완료만 경고", isOverdue(todo(5, yesterday), today) &&
    items.every(item => !isOverdue(item, today)));
  check("기한 없음", ids(items, { due: "none" }) === "2");
  check("설명 부분 검색", ids(items, { text: "  VIEW n  " }) === "4");
  check("제목 부분 검색", ids(items, { text: "SK 1" }) === "1");
  check("조건 교집합", ids(items, {
    text: "task", status: "open", priority: "high", due: "none"
  }) === "2");
  check("완료 필터", ids(items, { status: "done" }) === "3");
  check("조건 불일치", ids(items, { status: "open", priority: "high", due: "today" }) === "");
  check("완료는 기한 초과 제외", ids(items, { due: "overdue" }) === "");
  check("기본 기한순", ids(items, {}) === "4,1,2,3");
  check("최신순", ids(items, { sort: "newest" }) === "4,2,1,3");
  check("우선순위순", ids(items, { sort: "priority" }) === "2,4,1,3");
  check("원본 유지", JSON.stringify(items) === before);
}

async function runUiTests() {
  const root = document.querySelector("#fixture").content.firstElementChild.cloneNode(true);
  document.body.append(root);
  const get = selector => root.querySelector(selector);
  const fields = get("form").elements;
  const submit = () => get("button[type=submit]").click();
  let raw = null;
  let blocked = true;
  const storage = () => ({
    getItem: () => raw,
    setItem(key, value) {
      if (blocked) throw Error("쓰기 차단");
      raw = value;
    }
  });
  const originalConfirm = window.confirm;
  try {
    TodoApp.mount(root, storage, () => new Date(2026, 11, 30, 12));
    get("#add").click();
    fields.title.value = "  ";
    submit();
    check("공백 제목 오류", get("#title-error").textContent && document.activeElement === fields.title && !raw);
    fields.title.value = "<b>보고서</b>";
    fields.description.value = "Beta";
    fields.dueDate.value = "2026-12-29";
    submit();
    check("저장 실패 입력 유지", get("#editor").open && get("#save-error").textContent &&
      fields.title.value === "<b>보고서</b>" && fields.description.value === "Beta" && !raw);
    blocked = false;
    submit();
    check("재시도와 문자 그대로 출력", !get("#editor").open && !get("#items b") &&
      get("#items h2").textContent === "<b>보고서</b>" && get(".overdue"));
    get("#add").click();
    fields.title.value = "두 번째";
    submit();
    get("#sort").value = "newest";
    get("#sort").dispatchEvent(new Event("change"));
    get(".actions button").click();
    fields.title.value = "수정됨";
    submit();
    check("정렬 후 수정 대상", get(".todo-card").dataset.id === "2" &&
      JSON.parse(raw).items[1].title === "수정됨");
    const before = raw;
    get(".actions button").click();
    fields.title.value = "취소할 값";
    get("#cancel").click();
    check("수정 취소", raw === before && get("#items h2").textContent === "수정됨");
    const box = () => get('[data-id="1"] input');
    blocked = true;
    box().click();
    check("체크 복원", !box().checked && raw === before && get("#notice").textContent);
    window.confirm = () => true;
    get(".actions button:last-child").click();
    check("삭제 실패 복구", get('[data-id="2"]') && raw === before);
    blocked = false;
    box().click();
    check("완료 후 경고 제거", box().checked && !get(".overdue") && !get("#notice").textContent);
    get("#search").value = "beta";
    get("#search").dispatchEvent(new Event("input"));
    get("#status").value = "open";
    get("#status").dispatchEvent(new Event("change"));
    check("검색과 상태 교집합", !get(".todo-card") && !get("#empty").hidden);
    get("#status").value = "done";
    get("#status").dispatchEvent(new Event("change"));
    check("완료 검색", box().checked && get("#empty").hidden);
  } finally {
    window.confirm = originalConfirm;
    root.remove();
  }
}

async function runTests() {
  for (const suite of [runStoreTests, runListTests, runUiTests]) {
    try {
      await suite();
    } catch (error) {
      failures.push(suite.name + " 예외 " + error.message);
    }
  }
  document.querySelector("#results").textContent =
    [`통과 ${passed}건, 실패 ${failures.length}건`, ...failures].join("\n");
}

runTests();
