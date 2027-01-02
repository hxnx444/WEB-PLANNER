/* DIARY75 weekly folio enhancement */
(function () {
  "use strict";

  function install() {
    if (
      typeof window.renderWeek !== "function" ||
      !window.DIARY75 ||
      !window.DIARY75Core
    )
      return false;

    const dragState = { collection: "", id: "" };

    function attachDragAndDrop(container) {
      if (!container) return;

      container.querySelectorAll("[data-drag-id]").forEach((row) => {
        row.addEventListener("dragstart", (event) => {
          dragState.collection = row.dataset.dragCollection || "";
          dragState.id = row.dataset.dragId || "";
          row.classList.add("is-dragging");
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData(
              "text/plain",
              JSON.stringify({ collection: dragState.collection, id: dragState.id }),
            );
          }
        });
        row.addEventListener("dragend", () => {
          row.classList.remove("is-dragging");
          container
            .querySelectorAll(".is-drop-target")
            .forEach((el) => el.classList.remove("is-drop-target"));
          dragState.collection = "";
          dragState.id = "";
        });
      });

      container.querySelectorAll("[data-drop-date]").forEach((card) => {
        card.addEventListener("dragover", (event) => {
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
          card.classList.add("is-drop-target");
        });
        card.addEventListener("dragleave", (event) => {
          if (!card.contains(event.relatedTarget)) {
            card.classList.remove("is-drop-target");
          }
        });
        card.addEventListener("drop", (event) => {
          event.preventDefault();
          card.classList.remove("is-drop-target");
          let payload = { collection: dragState.collection, id: dragState.id };
          if (!payload.id && event.dataTransfer) {
            try {
              const parsed = JSON.parse(event.dataTransfer.getData("text/plain") || "{}");
              if (parsed.collection && parsed.id) payload = parsed;
            } catch {
              return;
            }
          }
          const targetDate = card.dataset.dropDate;
          if (
            payload.collection &&
            payload.id &&
            targetDate &&
            typeof window.DIARY75.moveItemDate === "function"
          ) {
            window.DIARY75.moveItemDate(payload.collection, payload.id, targetDate);
          }
        });
      });
    }

    window.renderWeek = function renderWeekFolio() {
      const data = window.DIARY75.getData();
      const $ = (id) => document.getElementById(id);
      const core = window.DIARY75Core;
      const today = core.localDateString();
      const addDays = core.addLocalDays;
      const base = addDays(
        core.startOfLocalWeek(today),
        (window.weekOffset || 0) * 7,
      );
      const end = addDays(base, 6);
      const fmt = (value) =>
        core
          .parseLocalDate(value)
          .toLocaleDateString(undefined, { month: "short", day: "numeric" });
      const dayName = (value) =>
        core
          .parseLocalDate(value)
          .toLocaleDateString(undefined, { weekday: "long" });
      const esc = (value) =>
        String(value ?? "").replace(
          /[&<>"']/g,
          (c) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[c],
        );
      const safeId = (value) => String(value).replace(/[^A-Za-z0-9_-]/g, "");

      const dayCard = (index) => {
        const date = addDays(base, index);
        const tasks = data.tasks.filter((x) => x.date === date);
        const events = data.events.filter((x) => x.date === date);
        const assessments = data.assessments.filter((x) => x.date === date);

        const dayCheckable = tasks.length + assessments.length;
        const dayDoneCount = tasks.filter((x) => x.done).length + assessments.filter((x) => x.done).length;

        const fmtT = (val) => {
          if (!val || !/^\d{2}:\d{2}$/.test(val)) return "";
          const [hh, mm] = val.split(":").map(Number);
          return `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "PM" : "AM"}`;
        };
        const rows = [
          ...tasks.map(
            (t) => {
              const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
              const subText = subs.length ? ` · <span class="subtask-pill">✓ ${subs.filter((s) => s.done).length}/${subs.length}</span>` : "";
              const tText = t.time ? `<span class="time-pill">${esc(fmtT(t.time))}</span> · ` : "";
              return `<div class="taskrow entry-task" draggable="true" data-drag-collection="tasks" data-drag-id="${safeId(t.id)}">
            <input class="check" type="checkbox" ${t.done ? "checked" : ""}
              onchange="toggleTask('${safeId(t.id)}')" aria-label="Complete ${esc(t.title)}">
            <div class="tasktext ${t.done ? "done" : ""}">${esc(t.title)}
              <div class="taskmeta">${tText}${esc(t.category || "Personal")}${t.priority === "High" ? ' · <span class="tag">High</span>' : ""}${t.repeat && t.repeat !== "none" ? ` · <span class="repeat-pill">↻ ${esc(t.repeat)}</span>` : ""}${subText}</div>
            </div>
            <div class="row-actions">
              <button class="iconbtn" type="button" onclick="openModal('task',null,'${safeId(t.id)}')" aria-label="Edit task">✎</button>
              <button class="iconbtn" type="button" onclick="deleteItem('tasks','${safeId(t.id)}')" aria-label="Delete task">×</button>
            </div>
          </div>`;
            },
          ),
          ...events.map(
            (e) => `<div class="taskrow entry-event" draggable="true" data-drag-collection="events" data-drag-id="${safeId(e.id)}">
            <span class="entry-glyph entry-glyph-event" aria-hidden="true">✧</span>
            <div class="tasktext">${esc(e.title)}<div class="taskmeta">${e.time ? `<span class="time-pill">${esc(fmtT(e.time))}</span> · ` : ""}Event</div></div>
            <div class="row-actions">
              <button class="iconbtn" type="button" onclick="openModal('event',null,'${safeId(e.id)}')" aria-label="Edit event">✎</button>
              <button class="iconbtn" type="button" onclick="deleteItem('events','${safeId(e.id)}')" aria-label="Delete event">×</button>
            </div>
          </div>`,
          ),
          ...assessments.map(
            (a) => `<div class="taskrow entry-uni" draggable="true" data-drag-collection="assessments" data-drag-id="${safeId(a.id)}">
            <input class="check check-uni" type="checkbox" ${a.done ? "checked" : ""}
              onchange="toggleAssessment('${safeId(a.id)}')" aria-label="Complete ${esc(a.title)}">
            <div class="tasktext ${a.done ? "done" : ""}">${esc(a.title)}
              <div class="taskmeta"><span class="uni-badge">Uni</span> ${esc(a.subject || a.type || "Assessment")}</div>
            </div>
            <div class="row-actions">
              <button class="iconbtn" type="button" onclick="openModal('assessment',null,'${safeId(a.id)}')" aria-label="Edit assessment">✎</button>
              <button class="iconbtn" type="button" onclick="deleteItem('assessments','${safeId(a.id)}')" aria-label="Delete assessment">×</button>
            </div>
          </div>`,
          ),
        ].join("");

        return `<article class="card daycard ${date === today ? "is-today" : ""}" data-drop-date="${date}">
          <div class="daytop">
            <div><strong>${esc(dayName(date))}</strong>
              <div class="taskmeta">${fmt(date)}${date === today ? ' · <span class="today-mark">Today</span>' : ""}</div>
            </div>
            ${dayCheckable ? `<span class="day-progress-pill" aria-label="${dayDoneCount} of ${dayCheckable} completed">${dayDoneCount}/${dayCheckable}</span>` : ""}
          </div>
          <div class="dayactions">
            <button class="textaction" type="button" onclick="openModal('task','${date}')">＋ Task</button>
            <button class="textaction" type="button" onclick="openModal('event','${date}')">＋ Event</button>
            <button class="textaction" type="button" onclick="openModal('assessment','${date}')">＋ Uni</button>
          </div>
          <div class="dayitems">${rows || '<div class="empty">A little breathing room.</div>'}</div>
        </article>`;
      };

      const weekTasks = data.tasks.filter(
        (t) => t.date >= base && t.date <= end,
      );
      const weekEvents = data.events.filter(
        (e) => e.date >= base && e.date <= end,
      );
      const weekAssessments = data.assessments.filter(
        (a) => a.date >= base && a.date <= end,
      );
      const completed = weekTasks.filter((t) => t.done).length;
      const doneAssessments = weekAssessments.filter((a) => a.done).length;
      const totalCheckable = weekTasks.length + weekAssessments.length;
      const totalDone = completed + doneAssessments;
      const percent = totalCheckable
        ? Math.round((totalDone / totalCheckable) * 100)
        : 0;

      const summary = `<article class="card daycard summary">
        <div class="daytop"><div><strong>Weekly summary ✧</strong>
          <div class="taskmeta">${fmt(base)} – ${fmt(end)}</div></div>
          <span class="meta-text">${totalDone} done</span>
        </div>
        <div class="summarymetric"><div class="metric">${weekTasks.length - completed}</div>
          <div class="sub">open tasks</div></div>
        <div class="progress"><i style="width:${percent}%"></i></div>
        <div class="taskmeta">${percent}% completed ·
          ${weekEvents.length} event${weekEvents.length === 1 ? "" : "s"} ·
          ${weekAssessments.length} Uni deadline${weekAssessments.length === 1 ? "" : "s"}
        </div>
      </article>`;

      if ($("weekLabel")) $("weekLabel").textContent = `${fmt(base)} – ${fmt(end)}`;
      const weekGrid = $("weekGrid");
      if (weekGrid) {
        weekGrid.innerHTML =
          [0, 1, 2, 3, 4, 5, 6].map((i) => dayCard(i)).join("") + summary;
        attachDragAndDrop(weekGrid);
      }

      // Bullet Journal Weekly Spread (layout inspired by user reference, pink/blush theme vars only)
      const WEEK_VIEW_KEY = "diary75_week_view_v1";
      const BUJO_WEEK_NOTES_KEY = "diary75_bujo_week_notes_v1";
      const BUJO_WEEK_GOALS_KEY = "diary75_bujo_week_goals_v1";
      let weekNoteSyncTimer = null;
      const markWeekExtrasSoon = () => {
        if (typeof window.markExtrasDirty !== "function") return;
        clearTimeout(weekNoteSyncTimer);
        weekNoteSyncTimer = setTimeout(() => window.markExtrasDirty(), 400);
      };
      const readWeekGoalsMap = () => {
        try {
          const v = JSON.parse(localStorage.getItem(BUJO_WEEK_GOALS_KEY) || "{}");
          return v && typeof v === "object" ? v : {};
        } catch {
          return {};
        }
      };
      const saveWeekGoalsMap = (map) => {
        try {
          localStorage.setItem(BUJO_WEEK_GOALS_KEY, JSON.stringify(map));
          markWeekExtrasSoon();
        } catch {}
      };
      window.addBujoWeekGoal = (weekStart, form) => {
        const inp = form?.querySelector?.('input[name="bujoWeekGoal"]');
        const text = (inp?.value || "").trim().slice(0, 90);
        if (!text) return false;
        const map = readWeekGoalsMap();
        const list = Array.isArray(map[weekStart]) ? [...map[weekStart]] : [];
        list.push({
          id: "wg_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          text,
          done: false,
          updatedAt: Date.now(),
        });
        map[weekStart] = list;
        saveWeekGoalsMap(map);
        if (inp) inp.value = "";
        window.renderWeek();
        if (typeof window.toast === "function") window.toast("Weekly goal added ♡");
        return false;
      };
      window.toggleBujoWeekGoal = (weekStart, goalId, btnEl) => {
        const map = readWeekGoalsMap();
        const list = Array.isArray(map[weekStart]) ? map[weekStart] : [];
        const item = list.find((g) => g.id === goalId);
        if (!item) return;
        item.done = !item.done;
        item.updatedAt = Date.now();
        map[weekStart] = list;
        saveWeekGoalsMap(map);
        if (item.done && typeof window.spawnCuteBurst === "function") {
          window.spawnCuteBurst(document.body, btnEl, "heart");
        }
        window.renderWeek();
      };
      window.deleteBujoWeekGoal = (weekStart, goalId) => {
        const map = readWeekGoalsMap();
        const list = Array.isArray(map[weekStart]) ? map[weekStart] : [];
        map[weekStart] = list.filter((g) => g.id !== goalId);
        saveWeekGoalsMap(map);
        window.renderWeek();
      };
      window.startEditBujoWeekGoal = (goalId) => {
        window.__bujoEditingWeekGoalId = goalId || "";
        window.renderWeek();
        setTimeout(() => {
          const inp = $("bujoWeekGoalEdit");
          if (inp) { inp.focus(); inp.select(); }
        }, 20);
      };
      window.cancelEditBujoWeekGoal = () => {
        window.__bujoEditingWeekGoalId = "";
        window.renderWeek();
      };
      window.saveEditBujoWeekGoal = (weekStart, goalId, form) => {
        const inp = form?.querySelector?.('input[name="goalText"]');
        const text = (inp?.value || "").trim().slice(0, 90);
        if (!text) return false;
        const map = readWeekGoalsMap();
        const list = Array.isArray(map[weekStart]) ? map[weekStart] : [];
        const item = list.find((g) => g.id === goalId);
        if (item) {
          item.text = text;
          item.updatedAt = Date.now();
          map[weekStart] = list;
          saveWeekGoalsMap(map);
        }
        window.__bujoEditingWeekGoalId = "";
        window.renderWeek();
        return false;
      };
      const getWeekViewMode = () => {
        try {
          return localStorage.getItem(WEEK_VIEW_KEY) === "folio" ? "folio" : "bujo";
        } catch {
          return "bujo";
        }
      };
      window.setWeekViewMode = (mode) => {
        try {
          localStorage.setItem(WEEK_VIEW_KEY, mode === "folio" ? "folio" : "bujo");
          if (typeof window.markExtrasDirty === "function") window.markExtrasDirty();
        } catch {}
        window.renderWeek();
      };
      window.saveBujoWeekNote = (weekStart, val) => {
        try {
          const map = JSON.parse(localStorage.getItem(BUJO_WEEK_NOTES_KEY) || "{}") || {};
          map[weekStart] = String(val || "");
          localStorage.setItem(BUJO_WEEK_NOTES_KEY, JSON.stringify(map));
          markWeekExtrasSoon();
        } catch {}
      };
      window.addBujoDayTask = (dateStr, form) => {
        const inp = form?.querySelector?.('input[name="dayTask"]');
        const raw = (inp?.value || "").trim();
        if (!raw) return false;
        const parsed = typeof core.parseQuickTaskInput === "function"
          ? core.parseQuickTaskInput(raw, dateStr)
          : { title: raw, date: dateStr, time: "", priority: "Medium", category: "Personal" };
        if (!parsed) return false;
        const d = window.DIARY75.getData();
        d.tasks.unshift({
          id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          title: parsed.title,
          date: parsed.date || dateStr,
          time: parsed.time || "",
          priority: parsed.priority || "Medium",
          category: parsed.category || "Personal",
          done: false,
          notes: "",
          updatedAt: Date.now(),
        });
        if (typeof window.save === "function") window.save();
        if (inp) inp.value = "";
        window.renderWeek();
        if (typeof window.renderHome === "function") window.renderHome();
        if (typeof window.renderCalendar === "function") window.renderCalendar();
        if (typeof window.toast === "function") {
          const details = [parsed.time ? parsed.time : "", parsed.priority === "High" ? "High" : "", parsed.category !== "Personal" ? parsed.category : ""].filter(Boolean).join(" · ");
          window.toast(details ? `Added (${details}) ♡` : "Task added ♡");
        }
        return false;
      };

      const mode = getWeekViewMode();
      if ($("weekViewBujoBtn")) $("weekViewBujoBtn").classList.toggle("active", mode === "bujo");
      if ($("weekViewFolioBtn")) $("weekViewFolioBtn").classList.toggle("active", mode === "folio");
      if ($("weekBujoSpread")) $("weekBujoSpread").hidden = mode !== "bujo";
      if ($("weekFolioWrap")) $("weekFolioWrap").hidden = mode === "bujo";

      const bujoHost = $("weekBujoSpread");
      if (bujoHost) {
        let weekNote = "";
        try {
          const nMap = JSON.parse(localStorage.getItem(BUJO_WEEK_NOTES_KEY) || "{}") || {};
          weekNote = typeof nMap[base] === "string" ? nMap[base] : "";
        } catch {}

        const fmtShortT = (val) => {
          if (!val || !/^\d{2}:\d{2}$/.test(val)) return "";
          const [hh, mm] = val.split(":").map(Number);
          return `${hh % 12 || 12}:${String(mm).padStart(2, "0")}${hh >= 12 ? "p" : "a"}`;
        };

        const daysHtml = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
          const ds = addDays(base, idx);
          const isToday = ds === today;
          const dLabel = dayName(ds).toLowerCase();
          const dTasks = data.tasks.filter((x) => x.date === ds);
          const dUni = data.assessments.filter((x) => x.date === ds);
          const dEvents = data.events.filter((x) => x.date === ds);

          const taskRows = dTasks.map((t) => `<div class="bujo-dot-row" draggable="true" data-drag-collection="tasks" data-drag-id="${safeId(t.id)}">
            <button type="button" class="bujo-round-check${t.done ? " is-done" : ""}" onclick="toggleTask('${safeId(t.id)}');if(window.spawnCuteBurst&&!${t.done ? "true" : "false"})window.spawnCuteBurst(document.body,this,'heart')" aria-pressed="${t.done ? "true" : "false"}" aria-label="Complete ${esc(t.title)}">${t.done ? "✓" : ""}</button>
            <span class="bujo-dot-label${t.done ? " is-done" : ""}" onclick="openModal('task',null,'${safeId(t.id)}')">${esc(t.title)}${t.time ? ` <em class="bujo-time-tag tabular-nums">${esc(fmtShortT(t.time))}</em>` : ""}${t.priority === "High" ? ' <em class="bujo-mini-tag">!</em>' : ""}</span>
          </div>`).join("");
          const uniRows = dUni.map((a) => `<div class="bujo-dot-row is-uni" draggable="true" data-drag-collection="assessments" data-drag-id="${safeId(a.id)}">
            <button type="button" class="bujo-round-check is-uni${a.done ? " is-done" : ""}" onclick="toggleAssessment('${safeId(a.id)}');if(window.spawnCuteBurst&&!${a.done ? "true" : "false"})window.spawnCuteBurst(document.body,this,'petal')" aria-pressed="${a.done ? "true" : "false"}" aria-label="Complete ${esc(a.title)}">${a.done ? "✓" : ""}</button>
            <span class="bujo-dot-label${a.done ? " is-done" : ""}" onclick="openModal('assessment',null,'${safeId(a.id)}')">${esc(a.title)} <em class="bujo-mini-tag">uni</em></span>
          </div>`).join("");
          const evRows = dEvents.map((e) => `<div class="bujo-dot-row is-event" draggable="true" data-drag-collection="events" data-drag-id="${safeId(e.id)}">
            <span class="bujo-event-star" aria-hidden="true">✧</span>
            <span class="bujo-dot-label" onclick="openModal('event',null,'${safeId(e.id)}')">${esc(e.title)}${e.time ? ` <em class="bujo-time-tag tabular-nums">${esc(fmtShortT(e.time))}</em>` : ""}</span>
          </div>`).join("");

          return `<section class="bujo-day-block${isToday ? " is-today" : ""}" data-drop-date="${ds}" style="--bujo-stagger:${idx}">
            <div class="bujo-day-head">
              <span class="bujo-brush-tag bujo-day-tag${isToday ? " is-today-tag" : ""}">${esc(dLabel)} <i aria-hidden="true">♡</i></span>
              <span class="bujo-day-date tabular-nums">${fmt(ds)}</span>
            </div>
            <div class="bujo-day-lines">
              ${taskRows}${uniRows}${evRows}
              <form class="bujo-day-add" onsubmit="return window.addBujoDayTask('${ds}',this)">
                <span class="bujo-ghost-dot" aria-hidden="true"></span>
                <input name="dayTask" placeholder="Add task…" maxlength="100" title="Tip: add time, !high, or #uni" aria-label="Add task for ${esc(dLabel)}">
              </form>
            </div>
          </section>`;
        }).join("");

        const todoWeek = weekTasks
          .slice()
          .sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || String(a.date || "").localeCompare(String(b.date || "")))
          .slice(0, 8);
        const todoWeekHtml = todoWeek.length
          ? todoWeek.map((t) => `<div class="bujo-check-row" draggable="true" data-drag-collection="tasks" data-drag-id="${safeId(t.id)}">
              <button type="button" class="bujo-sq-check${t.done ? " is-done" : ""}" onclick="toggleTask('${safeId(t.id)}');if(window.spawnCuteBurst&&!${t.done ? "true" : "false"})window.spawnCuteBurst(document.body,this,'heart')" aria-pressed="${t.done ? "true" : "false"}" aria-label="Toggle ${esc(t.title)}">${t.done ? "✓" : ""}</button>
              <span class="bujo-check-label${t.done ? " is-done" : ""}" onclick="openModal('task',null,'${safeId(t.id)}')">${esc(t.title)}${t.time ? ` <em class="bujo-time-tag tabular-nums">${esc(fmtShortT(t.time))}</em>` : ""}</span>
            </div>`).join("")
          : `<div class="bujo-empty-line">All clear this week — add a task below.</div>`;

        const customWeekGoals = Array.isArray(readWeekGoalsMap()[base]) ? readWeekGoalsMap()[base] : [];
        const editingGoalId = window.__bujoEditingWeekGoalId || "";
        const customGoalsHtml = customWeekGoals.map((g) => {
          const gid = safeId(g.id);
          if (editingGoalId === gid) {
            return `<li class="bujo-custom-goal-item is-editing">
              <form class="bujo-goal-edit-form" onsubmit="return window.saveEditBujoWeekGoal('${base}','${gid}',this)">
                <input id="bujoWeekGoalEdit" name="goalText" value="${esc(g.text || "")}" maxlength="90" aria-label="Edit weekly goal">
                <button type="submit" aria-label="Save goal">✓</button>
                <button type="button" onclick="window.cancelEditBujoWeekGoal()" aria-label="Cancel">×</button>
              </form>
            </li>`;
          }
          return `<li class="bujo-custom-goal-item">
            <button type="button" class="bujo-round-check bujo-goal-check${g.done ? " is-done" : ""}" onclick="window.toggleBujoWeekGoal('${base}','${gid}',this)" aria-pressed="${g.done ? "true" : "false"}" aria-label="Toggle ${esc(g.text)}">${g.done ? "✓" : ""}</button>
            <span class="bujo-goal-text${g.done ? " is-done" : ""}" onclick="window.startEditBujoWeekGoal('${gid}')" title="Click to edit">${esc(g.text || "")}</span>
            <span class="bujo-goal-actions">
              <button type="button" class="bujo-mini-act" onclick="window.startEditBujoWeekGoal('${gid}')" aria-label="Edit goal">✎</button>
              <button type="button" class="bujo-mini-act" onclick="window.deleteBujoWeekGoal('${base}','${gid}')" aria-label="Remove goal">×</button>
            </span>
          </li>`;
        }).join("");

        const activeGoals = (data.goals || []).filter((g) => g.status !== "Done").slice(0, 4);
        const linkedGoalsHtml = activeGoals.length
          ? `<div class="bujo-linked-goals"><span class="bujo-linked-label">main goals</span>${activeGoals.map((g) => `<button type="button" class="bujo-linked-chip" onclick="openModal('goal',null,'${safeId(g.id)}')">${esc(g.title)} ↗</button>`).join("")}</div>`
          : "";

        const habitsList = typeof window.DIARY75.readHabits === "function" ? window.DIARY75.readHabits() : [];
        const weekDates = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(base, i));
        const dowLetters = ["M", "T", "W", "T", "F", "S", "S"];
        const habitMatrixHtml = habitsList.length
          ? `<div class="bujo-habit-matrix">
              <div class="bujo-hm-head">
                <span class="bujo-hm-name-col"></span>
                ${dowLetters.map((l, i) => `<span class="bujo-hm-dow${weekDates[i] === today ? " is-today" : ""}">${l}</span>`).join("")}
              </div>
              ${habitsList.slice(0, 7).map((h) => `<div class="bujo-hm-row">
                <span class="bujo-hm-name" title="${esc(h.title)}">${esc(h.title)}</span>
                ${weekDates.map((ds) => {
                  const done = Boolean(h?.days?.[ds]);
                  return `<button type="button" class="bujo-hm-dot${done ? " is-done" : ""}${ds === today ? " is-today" : ""}" onclick="window.toggleHabitDate?.('${safeId(h.id)}','${ds}');if(window.spawnCuteBurst&&!${done ? "true" : "false"})window.spawnCuteBurst(document.body,this,'heart')" aria-pressed="${done ? "true" : "false"}" aria-label="${esc(h.title)} on ${ds}"></button>`;
                }).join("")}
              </div>`).join("")}
            </div>`
          : `<div class="bujo-empty-line">No habits yet. <button type="button" class="bujo-inline-link" onclick="go('track')">Open habit ring →</button></div>`;

        const flowerSvg = `<svg class="bujo-mini-flower" viewBox="0 0 36 42" aria-hidden="true">
          <path d="M18 39 C18 30 18 24 18 16" fill="none" stroke="currentColor" stroke-width="1.3"/>
          <path d="M18 31 Q10 27 8 33 Q14 35 18 31 Z M18 27 Q25 22 27 28 Q21 31 18 27 Z" fill="var(--pink3)" stroke="currentColor" stroke-width="1"/>
          <g class="bujo-flower-head">
            <circle cx="18" cy="10" r="3" fill="var(--rose)"/>
            <circle cx="18" cy="5.5" r="2.8" fill="var(--blush)" stroke="currentColor" stroke-width="1"/>
            <circle cx="22" cy="8.5" r="2.8" fill="var(--blush)" stroke="currentColor" stroke-width="1"/>
            <circle cx="20.5" cy="13.5" r="2.8" fill="var(--blush)" stroke="currentColor" stroke-width="1"/>
            <circle cx="15.5" cy="13.5" r="2.8" fill="var(--blush)" stroke="currentColor" stroke-width="1"/>
            <circle cx="14" cy="8.5" r="2.8" fill="var(--blush)" stroke="currentColor" stroke-width="1"/>
          </g>
        </svg>`;

        const teacupSvg = `<svg class="bujo-teacup-art" viewBox="0 0 64 52" aria-hidden="true">
          <rect x="14" y="39" width="36" height="6" rx="2.5" fill="var(--pink3)" stroke="currentColor" stroke-width="1.2"/>
          <rect x="18" y="32" width="30" height="7" rx="2.5" fill="var(--pink2)" stroke="currentColor" stroke-width="1.2"/>
          <path d="M23 20 L41 20 L39 30 Q39 32 36 32 L28 32 Q25 32 25 30 Z" fill="var(--card)" stroke="currentColor" stroke-width="1.2"/>
          <path d="M40 22 Q45 22 45 25.5 Q45 29 39.5 29" fill="none" stroke="currentColor" stroke-width="1.2"/>
          <path class="bujo-steam-line s1" d="M28 16 Q26 12 29 9" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>
          <path class="bujo-steam-line s2" d="M33 15 Q35 11 32 8" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>
          <path class="bujo-steam-line s3" d="M37 16 Q39 12 36 9" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>
        </svg>`;

        const leafSprig = `<svg class="bujo-sprig" viewBox="0 0 38 42" aria-hidden="true"><path d="M8 38 C16 28 22 18 28 6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><path d="M16 26 Q11 20 17 16 Q21 22 16 26 Z M21 19 Q28 19 29 13 Q23 13 21 19 Z M12 31 Q19 33 21 27 Q14 26 12 31 Z" fill="var(--pink3)" stroke="currentColor" stroke-width="1"/></svg>`;

        bujoHost.innerHTML = `
          <div class="bujo-week-left">
            <div class="bujo-week-hero">
              ${flowerSvg}
              <h3 class="bujo-script-title"><span class="bujo-brush-bar">this week</span></h3>
              <span class="bujo-tiny-hearts" aria-hidden="true">♡</span>
            </div>
            <div class="bujo-week-days">${daysHtml}</div>
            <div class="bujo-week-quote-row">
              ${leafSprig}
              <p class="bujo-week-quote">Small steps<br>make big dreams<br>come true <span aria-hidden="true">♡</span></p>
            </div>
          </div>
          <div class="bujo-week-right">
            <div class="bujo-frame-box bujo-box-todo">
              <div class="bujo-box-tag-wrap"><span class="bujo-brush-tag">to do</span><span class="bujo-box-hearts" aria-hidden="true">♡</span></div>
              <div class="bujo-todo-list">${todoWeekHtml}</div>
              <form class="bujo-inline-add has-smart-hint" onsubmit="return window.addBujoDayTask('${today}',this)">
                <input name="dayTask" placeholder="＋ Add to today…" maxlength="100" aria-label="Add task for today">
                <button type="submit" aria-label="Add">↵</button>
                <span class="bujo-smart-hint">Try: <span>Essay 5pm !high #uni</span></span>
              </form>
              <div class="bujo-corner-deco" aria-hidden="true">${leafSprig}</div>
            </div>
            <div class="bujo-frame-box bujo-box-goals">
              <div class="bujo-box-tag-wrap">
                <span class="bujo-brush-tag">goals</span>
                <button type="button" class="bujo-tiny-link bujo-box-action no-print" onclick="openModal('goal')">+ main</button>
              </div>
              <ul class="bujo-custom-goals-list">${customGoalsHtml || '<li class="bujo-empty-line">Write a soft goal for this week…</li>'}</ul>
              <form class="bujo-inline-add" onsubmit="return window.addBujoWeekGoal('${base}',this)">
                <input name="bujoWeekGoal" placeholder="＋ Add a weekly goal…" maxlength="90" aria-label="Add weekly goal">
                <button type="submit" aria-label="Add goal">↵</button>
              </form>
              ${linkedGoalsHtml}
              <div class="bujo-corner-deco" aria-hidden="true">${flowerSvg}</div>
            </div>
            <div class="bujo-frame-box bujo-box-habits">
              <div class="bujo-box-tag-wrap"><span class="bujo-brush-tag">habits <i aria-hidden="true">♡</i></span></div>
              ${habitMatrixHtml}
            </div>
            <div class="bujo-frame-box bujo-box-notes">
              <div class="bujo-box-tag-wrap"><span class="bujo-brush-tag">notes <i aria-hidden="true">♡</i></span></div>
              <textarea class="bujo-notes-area" rows="3" placeholder="Reflections, reminders, soft wins…" oninput="window.saveBujoWeekNote('${base}',this.value)" aria-label="Weekly notes">${esc(weekNote)}</textarea>
              <div class="bujo-corner-deco is-cup" aria-hidden="true">${teacupSvg}</div>
            </div>
          </div>`;
        attachDragAndDrop(bujoHost);
      }
    };

    function renderHomeWeekPreview() {
      const $ = (id) => document.getElementById(id);
      if (!$("homeWeek")) return;
      const data = window.DIARY75.getData();
      const core = window.DIARY75Core;
      const today = core.localDateString();
      const addDays = core.addLocalDays;
      const fmt = (value) =>
        core
          .parseLocalDate(value)
          .toLocaleDateString(undefined, { month: "short", day: "numeric" });
      const dayName = (value) =>
        core
          .parseLocalDate(value)
          .toLocaleDateString(undefined, { weekday: "long" });
      const esc = (value) =>
        String(value ?? "").replace(
          /[&<>"']/g,
          (c) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[c],
        );

      // Home always shows the current week, even while another week is open.
      const homeBase = core.startOfLocalWeek(today);
      const homeEnd = addDays(homeBase, 6);
      const homeTasks = data.tasks.filter(
        (t) => t.date >= homeBase && t.date <= homeEnd,
      );
      const homeEvents = data.events.filter(
        (e) => e.date >= homeBase && e.date <= homeEnd,
      );
      const homeAssessments = data.assessments.filter(
        (a) => a.date >= homeBase && a.date <= homeEnd,
      );
      const homeCompleted = homeTasks.filter((t) => t.done).length;
      const homeCheckable = homeTasks.length + homeAssessments.length;
      const homeDone = homeCompleted + homeAssessments.filter((a) => a.done).length;
      const homePercent = homeCheckable
        ? Math.round((homeDone / homeCheckable) * 100)
        : 0;

      $("homeWeek").innerHTML = [
        ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const date = addDays(homeBase, i);
          const tasks = homeTasks.filter((t) => t.date === date && !t.done);
          const events = homeEvents.filter((e) => e.date === date);
          const assessments = homeAssessments.filter(
            (a) => a.date === date && !a.done,
          );
          const entries = [
            ...assessments.map((x) => ({ title: x.title, glyph: "⌑", cls: "is-uni" })),
            ...events.map((x) => ({ title: x.title, glyph: "✧", cls: "is-event" })),
            ...tasks.map((x) => ({ title: x.title, glyph: "·", cls: "is-task" })),
          ].slice(0, 2);
          const total = tasks.length + events.length + assessments.length;

          return `<article class="daycard ${date === today ? "is-today" : ""}" onclick="window.weekOffset=0;go('week')">
      <div class="daytop">
        <strong>${esc(dayName(date).slice(0, 3))}</strong>
        <span>${fmt(date)}${date === today ? " · Today" : ""}</span>
      </div>
      ${entries.map((x) => `<div class="taskmeta home-entry ${x.cls}">${x.glyph} ${esc(x.title)}</div>`).join("")}
      ${total > entries.length ? `<div class="taskmeta">+${total - entries.length} more</div>` : ""}
      ${!total ? '<div class="taskmeta">A quiet day</div>' : ""}
    </article>`;
        }),
        `<article class="daycard summary">
    <div class="daytop">
      <strong>Weekly summary ✧</strong>
      <span>${homeDone} done</span>
    </div>
    <div class="metric">${homeTasks.length - homeCompleted}</div>
    <div class="sub">open tasks this week</div>
    <div class="progress"><i style="width:${homePercent}%"></i></div>
    <div class="taskmeta">${homePercent}% completed ·
      ${homeEvents.length} events ·
      ${homeAssessments.length} Uni deadlines
    </div>
  </article>`,
      ].join("");
    }

    const originalRenderWeekFolio = window.renderWeek;
    window.renderWeek = function renderWeekWithPreview() {
      originalRenderWeekFolio();
      renderHomeWeekPreview();
    };

    // Keep the enhanced Home preview after the original Home renderer runs without double-rendering #weekGrid.
    const originalRenderHome = window.renderHome;

    if (typeof originalRenderHome === "function") {
      window.renderHome = function () {
        originalRenderHome();
        renderHomeWeekPreview();
      };
    }

    // Ensure the upgraded 2×4 folio renders immediately upon install.
    window.renderWeek();
  }

  if (!install()) {
    document.addEventListener("DOMContentLoaded", install, { once: true });
    window.addEventListener("load", install, { once: true });
  }
})();
