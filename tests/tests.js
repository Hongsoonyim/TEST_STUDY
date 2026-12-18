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

async function runTests() {
  for (const suite of [runStoreTests]) {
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
