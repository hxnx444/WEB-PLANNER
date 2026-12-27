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
