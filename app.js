(() => {
  "use strict";
  const priorities = { high: "높음", normal: "보통", low: "낮음" };
  const errors = {
    title: "제목은 앞뒤 공백을 제외하고 1~100자로 입력해 주세요.",
    description: "설명은 1,000자까지 입력할 수 있습니다.",
    dueDate: "올바른 마감일을 입력해 주세요.",
    priority: "우선순위를 선택해 주세요."
  };

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function mount(root, storage, now) {
    const find = selector => root.querySelector(selector);
    const dialog = find("#editor");
    const form = find("form");
    const fields = form.elements;
    const notice = find("#notice");
    const list = find("#items");
    const loaded = TodoStore.load(storage);
    if (!loaded.ok) {
      notice.textContent = "목록을 불러올 수 없습니다. 저장 데이터와 권한을 확인한 뒤 새로고침해 주세요.";
      root.querySelectorAll("button,input,select,textarea").forEach(node => node.disabled = true);
      find("#empty").hidden = true;
      return;
    }
    let state = loaded.state;
    let editingId = null;

    function clearErrors() {
      dialog.querySelectorAll("[role=alert]").forEach(node => node.textContent = "");
      dialog.querySelectorAll("[aria-invalid]").forEach(node => node.removeAttribute("aria-invalid"));
    }

    function openEditor(id) {
      editingId = id;
      const item = state.items.find(todo => todo.id === id);
      clearErrors();
      find("#editor-title").textContent = item ? "할 일 수정" : "할 일 추가";
      fields.title.value = item?.title ?? "";
      fields.description.value = item?.description ?? "";
      fields.dueDate.value = item?.dueDate ?? "";
      fields.priority.value = item?.priority ?? "normal";
      dialog.showModal();
      fields.title.focus();
    }

    function fieldError(name) {
      find("#" + name + "-error").textContent = errors[name];
      fields[name].setAttribute("aria-invalid", "true");
      fields[name].focus();
    }

    function applyChange(change) {
      const result = TodoStore.commit(state, change, storage);
      if (!result.ok) {
        if (errors[result.error]) fieldError(result.error);
        else {
          const target = dialog.open ? find("#save-error") : notice;
          target.textContent = "저장하지 못했습니다. 저장 공간과 권한을 확인한 뒤 다시 시도해 주세요.";
          target.scrollIntoView({ block: "nearest" });
        }
        return false;
      }
      state = result.state;
      notice.textContent = "";
      clearErrors();
      dialog.close();
      render();
      return true;
    }

    function card(item, today) {
      const article = element("article", "");
      article.dataset.id = item.id;
      article.className = "todo-card" + (item.completed ? " done" : "");
      const box = element("input", "");
      box.type = "checkbox";
      box.checked = item.completed;
      box.setAttribute("aria-label", item.title + " 완료");
      box.onchange = () => {
        if (!applyChange({ kind: "toggle", id: item.id })) box.checked = item.completed;
      };
      const body = element("div", "");
      body.append(element("h2", item.title));
      if (item.description) body.append(element("p", item.description));
      const meta = element("div", "");
      meta.className = "meta";
      const priority = element("span", priorities[item.priority]);
      priority.className = item.priority;
      const date = element("span", item.dueDate ?? "마감일 없음");
      meta.append(priority, date);
      if (TodoList.isOverdue(item, today)) {
        date.className = "overdue";
        const badge = element("strong", "기한 초과");
        badge.className = "overdue";
        meta.append(badge);
      }
      body.append(meta);
      const actions = element("div", "");
      actions.className = "actions";
      const edit = element("button", "수정");
      const remove = element("button", "삭제");
      edit.onclick = () => openEditor(item.id);
      remove.onclick = () => {
        if (window.confirm("‘" + item.title + "’ 할 일을 삭제할까요?")) {
          applyChange({ kind: "remove", id: item.id });
        }
      };
      actions.append(edit, remove);
      article.append(box, body, actions);
      return article;
    }

    function render() {
      const time = now();
      const today = TodoList.localDay(time);
      const query = {
        text: find("#search").value, status: find("#status").value,
        priority: find("#priority").value, due: find("#due").value, sort: find("#sort").value
      };
      const visible = TodoList.select(state.items, query, today);
      const total = state.items.length;
      const done = state.items.filter(item => item.completed).length;
      find("#date").textContent = time.toLocaleDateString("ko-KR", { dateStyle: "full" });
      find("#count").textContent = "전체 " + total + "개  ·  완료 " + done + "개";
      find("progress").value = total ? done / total : 0;
      const focused = document.activeElement;
      const activeCard = list.contains(focused) && focused.closest(".todo-card");
      const control = activeCard && (focused.matches("input") ? "input" :
        focused.matches("button:first-child") ? "button:first-child" : "button:last-child");
      list.replaceChildren(...visible.map(item => card(item, today)));
      if (activeCard) {
        (list.querySelector('[data-id="' + activeCard.dataset.id + '"] ' + control) ?? find("#add")).focus();
      }
      find("#empty").hidden = visible.length > 0;
      find("#empty h2").textContent = total ? "조건에 맞는 할 일이 없어요" : "아직 할 일이 없어요";
      find("#empty p").textContent = total ? "검색어나 필터를 바꿔 보세요." : "‘할 일 추가’를 눌러 첫 번째 할 일을 기록해 보세요.";
    }

    find("#add").onclick = () => openEditor(null);
    find("#cancel").onclick = () => dialog.close();
    form.onsubmit = event => {
      event.preventDefault();
      clearErrors();
      if (!fields.dueDate.validity.valid) return fieldError("dueDate");
      const draft = {
        title: fields.title.value, description: fields.description.value,
        dueDate: fields.dueDate.value || null, priority: fields.priority.value
      };
      applyChange(editingId === null ? { kind: "add", draft } : { kind: "edit", id: editingId, draft });
    };
    find("#search").oninput = render;
    find("#toolbar").querySelectorAll("select").forEach(select => select.onchange = render);
    let timer;
    function refresh() {
      clearTimeout(timer);
      if (!root.isConnected) {
        window.removeEventListener("focus", refresh);
        return;
      }
      render();
      const time = now();
      const midnight = new Date(time);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight - time);
    }
    window.addEventListener("focus", refresh);
    refresh();
  }

  window.TodoApp = { mount };
  const root = document.querySelector("#todo-app");
  if (root) mount(root, () => window.localStorage, () => new Date());
})();
