(() => {
  "use strict";

  const rank = { high: 0, normal: 1, low: 2 };

  function localDay(now) {
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
      .join("-");
  }

  function isOverdue(item, today) {
    return !item.completed && item.dueDate !== null && item.dueDate < today;
  }

  function weekRange(today) {
    // Move by calendar days at local noon, even across daylight saving changes.
    const monday = new Date(today + "T12:00:00");
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return [localDay(monday), sunday.getFullYear() > 9999 ? "9999-12-31" : localDay(sunday)];
  }

  function select(items, query, today) {
    const { text = "", status = "all", priority = "all", due = "all", sort = "due" } = query;
    const keyword = text.trim().toLowerCase();
    const week = due === "week" ? weekRange(today) : null;

    const matches = items.filter(item => {
      if (keyword && !item.title.toLowerCase().includes(keyword) &&
          !item.description.toLowerCase().includes(keyword)) return false;
      if (status !== "all" && item.completed !== (status === "done")) return false;
      if (priority !== "all" && item.priority !== priority) return false;
      switch (due) {
        case "today": return item.dueDate === today;
        case "week": return item.dueDate !== null && week[0] <= item.dueDate && item.dueDate <= week[1];
        case "overdue": return isOverdue(item, today);
        case "none": return item.dueDate === null;
        default: return true;
      }
    });

    return matches.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (sort === "due" && a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      if (sort === "priority" && a.priority !== b.priority) return rank[a.priority] - rank[b.priority];
      return b.id - a.id;
    });
  }

  window.TodoList = { localDay, isOverdue, select };
})();
