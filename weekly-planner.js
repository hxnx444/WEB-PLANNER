/* DIARY75 weekly folio enhancement */
(function () {
  "use strict";

  function install() {
    if (
      typeof window.renderWeek !== "function" ||
      !window.DIARY75 ||
      !window.DIARY75Core
    ) return false;

    window.renderWeek = function renderWeekFolio() {
      const data = window.DIARY75.getData();
      const $ = id => document.getElementById(id);
      const core = window.DIARY75Core;
      const today = core.localDateString();
      const addDays = core.addLocalDays;
      const base = addDays(
        core.startOfLocalWeek(today),
        (window.weekOffset || 0) * 7
      );
      const end = addDays(base, 6);

      const fmt = value => core.parseLocalDate(value)
        .toLocaleDateString(undefined, { month: "short", day: "numeric" });

      const dayName = value => core.parseLocalDate(value)
        .toLocaleDateString(undefined, { weekday: "long" });

      const esc = value => String(value ?? "").replace(/[&<>"']/g, c =>
        ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])
      );

      const safeId = value => String(value).replace(/[^A-Za-z0-9_-]/g, "");

      const dayCard = (index, preview = false) => {
        const date = addDays(base, index);
        const tasks = data.tasks.filter(x => x.date === date);
        const events = data.events.filter(x => x.date === date);
        const assessments = data.assessments.filter(x => x.date === date);

        if (preview) {
          const openTasks = tasks.filter(t => !t.done);
          return `<article class="card daycard">
            <div class="daytop">
              <strong>${esc(dayName(date).slice(0, 3))}</strong>
              <span>${fmt(date)}</span>
            </div>
            ${openTasks.slice(0, 2).map(t =>
              `<div class="taskmeta">· ${esc(t.title)}</div>`
            ).join("")}
            ${openTasks.length > 2
              ? `<div class="taskmeta">+${openTasks.length - 2} more</div>`
              : ""}
            ${!openTasks.length && !events.length && !assessments.length
              ? '<div class="taskmeta">A little breathing room ♡</div>'
              : ""}
          </article>`;
        }

        const rows = [
          ...tasks.map(t => `
            <div class="taskrow">
              <input class="check" type="checkbox" ${t.done ? "checked" : ""}
                onchange="toggleTask('${safeId(t.id)}')"
                aria-label="Complete ${esc(t.title)}">
              <div class="tasktext ${t.done ? "done" : ""}">
                ${esc(t.title)}
                <div class="taskmeta">
                  ${esc(t.category || "Personal")}
                  ${t.priority === "High" ? ' · <span class="tag">High</span>' : ""}
                </div>
              </div>
              <button class="iconbtn"
                onclick="deleteItem('tasks','${safeId(t.id)}')"
                aria-label="Delete task">×</button>
            </div>`),

          ...events.map(e => `
            <div class="taskrow">
              <span aria-hidden="true">✧</span>
              <div class="tasktext">
                ${esc(e.title)}
                <div class="taskmeta">Event</div>
              </div>
              <button class="iconbtn"
                onclick="deleteItem('events','${safeId(e.id)}')"
                aria-label="Delete event">×</button>
            </div>`),

          ...assessments.map(a => `
            <div class="taskrow">
              <span aria-hidden="true">⌑</span>
              <div class="tasktext ${a.done ? "done" : ""}">
                ${esc(a.title)}
                <div class="taskmeta">Uni · ${esc(a.subject || "Assessment")}</div>
              </div>
              <button class="iconbtn"
                onclick="deleteItem('assessments','${safeId(a.id)}')"
                aria-label="Delete assessment">×</button>
            </div>`)
        ].join("");

        return `<article class="card daycard ${date === today ? "is-today" : ""}">
          <div class="daytop">
            <div>
              <strong>${esc(dayName(date))}</strong>
              <div class="taskmeta">${fmt(date)}${date === today ? " · Today" : ""}</div>
            </div>
          </div>
          <div class="toolbar week-actions">
            <button class="btn small" onclick="openModal('task','${date}')">＋ Task</button>
            <button class="btn small" onclick="openModal('event','${date}')">＋ Event</button>
            <button class="btn small" onclick="openModal('assessment','${date}')">＋ Uni</button>
          </div>
          ${rows || '<div class="empty">A little breathing room. ♡</div>'}
        </article>`;
      };

      const weekTasks = data.tasks.filter(t => t.date >= base && t.date <= end);
      const completed = weekTasks.filter(t => t.done).length;
      const percent = weekTasks.length
        ? Math.round(completed / weekTasks.length * 100)
        : 0;

      const summary = `
        <article class="card daycard summary">
          <div class="daytop">
            <div>
              <strong>Weekly summary ✧</strong>
              <div class="taskmeta">${fmt(base)} – ${fmt(end)}</div>
            </div>
            <span class="tag">${completed} done</span>
          </div>
          <div class="metric">${weekTasks.filter(t => !t.done).length}</div>
          <div class="sub">open tasks this week</div>
          <div class="progress"><i style="width:${percent}%"></i></div>
          <div class="taskmeta">
            ${percent}% completed ·
            ${data.events.filter(e => e.date >= base && e.date <= end).length} events ·
            ${data.assessments.filter(a => a.date >= base && a.date <= end).length} Uni deadlines
          </div>
        </article>`;

      $("weekLabel").textContent = `${fmt(base)} – ${fmt(end)}`;
      $("weekGrid").innerHTML =
        [0,1,2,3,4,5,6].map(i => dayCard(i)).join("") + summary;

      $("homeWeek").innerHTML =
        [0,1,2,3,4,5,6].map(i => dayCard(i, true)).join("");
    };

    window.renderWeek();
    return true;
  }

  if (!install()) {
    document.addEventListener("DOMContentLoaded", install, { once: true });
    window.addEventListener("load", install, { once: true });
  }
})();
