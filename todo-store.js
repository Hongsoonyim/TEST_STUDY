(() => {
  "use strict";

  const KEY = "todo-web-app.v1";
  const fail = error => ({ ok: false, error });

  function validDate(value) {
    if (value === null) return true;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000")) return false;
    // Reject dates the browser normalizes to the following month.
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function validateDraft(draft) {
    if (typeof draft?.title !== "string" || !draft.title.trim() ||
        draft.title.trim().length > 100) return "title";
    if (typeof draft.description !== "string" || draft.description.length > 1000) return "description";
    if (!validDate(draft.dueDate)) return "dueDate";
    if (!["high", "normal", "low"].includes(draft.priority)) return "priority";
    return null;
  }

  function validateState(state) {
    if (!Number.isSafeInteger(state?.nextId) || state.nextId < 1 ||
        !Array.isArray(state.items)) return false;
    const ids = new Set();
    for (const item of state.items) {
      if (validateDraft(item) || item.title !== item.title.trim() ||
          typeof item.completed !== "boolean" || !Number.isSafeInteger(item.id) ||
          item.id < 1 || item.id >= state.nextId || ids.has(item.id)) return false;
      ids.add(item.id);
    }
    return true;
  }

  function load(storage) {
    let raw;
    try {
      raw = storage().getItem(KEY);
    } catch {
      return fail("read");
    }
    if (raw === null) return { ok: true, state: { nextId: 1, items: [] } };
    try {
      const state = JSON.parse(raw);
      return validateState(state) ? { ok: true, state } : fail("invalid");
    } catch {
      return fail("invalid");
    }
  }

  function commit(state, change, storage) {
    if (!validateState(state) || !["add", "edit", "toggle", "remove"].includes(change?.kind)) {
      return fail("invalid");
    }
    const { kind, id, draft } = change;
    const items = state.items.slice();
    const index = items.findIndex(item => item.id === id);
    if (kind !== "add" && index < 0) return fail("missing");

    let nextId = state.nextId;
    if (kind === "add" || kind === "edit") {
      const error = validateDraft(draft);
      if (error) return fail(error);
      const { title, description, dueDate, priority } = draft;
      const fields = { title: title.trim(), description, dueDate, priority };
      if (kind === "add") {
        items.push({ ...fields, id: nextId, completed: false });
        nextId += 1;
      } else {
        items[index] = { ...items[index], ...fields };
      }
    } else if (kind === "toggle") {
      items[index] = { ...items[index], completed: !items[index].completed };
    } else {
      items.splice(index, 1);
    }

    const candidate = { nextId, items };
    if (!validateState(candidate)) return fail("invalid");
    let target;
    try {
      target = storage();
    } catch {
      return fail("read");
    }
    try {
      target.setItem(KEY, JSON.stringify(candidate));
    } catch {
      return fail("write");
    }
    return { ok: true, state: candidate };
  }

  window.TodoStore = { load, commit };
})();
