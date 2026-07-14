// ---------- shared helpers ----------
function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => resolve(response));
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

// ---------- tabs ----------
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// ---------- TODAY TAB ----------
const todayListEl = document.getElementById("today-list");
const noClassesEl = document.getElementById("no-classes");
const timerListEl = document.getElementById("timer-list");
const timerForm = document.getElementById("timer-form");

async function renderToday() {
  const { todaysClasses } = await sendMessage({ type: "GET_TODAY_STATE" });
  todayListEl.innerHTML = "";

  if (!todaysClasses || todaysClasses.length === 0) {
    noClassesEl.style.display = "block";
    return;
  }
  noClassesEl.style.display = "none";

  for (const cls of todaysClasses) {
    const minutesUntil = BunkTimeUtils.getMinutesUntil(cls.startTime);
    const countdownText =
      minutesUntil < 0 ? "in progress / done" : `in ${BunkTimeUtils.formatCountdown(minutesUntil)}`;

    const card = document.createElement("div");
    card.className = "class-card" + (cls.bunked ? " bunked" : "");
    card.innerHTML = `
      <div class="class-info">
        <div class="subject">${escapeHtml(cls.subject)}</div>
        <div class="meta">${escapeHtml(cls.teacher)} • Room ${escapeHtml(cls.room)} • ${cls.startTime}-${cls.endTime}</div>
        <div class="countdown">${cls.bunked ? "Bunked today" : countdownText}</div>
      </div>
      <button class="bunk-btn" data-id="${cls.id}" ${cls.bunked ? "disabled" : ""}>
        ${cls.bunked ? "Bunked" : "Bunk"}
      </button>
    `;
    todayListEl.appendChild(card);
  }

  todayListEl.querySelectorAll(".bunk-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await sendMessage({ type: "BUNK_CLASS", classId: btn.getAttribute("data-id") });
      renderToday();
    });
  });
}

let activeTimers = [];
let timerTickHandle = null;

function formatTimerCountdown(ms) {
  if (ms <= 0) return "due";
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function renderTimers() {
  const { timers } = await sendMessage({ type: "GET_ADHOC_TIMERS" });
  activeTimers = (timers || []).filter((t) => !t.fired);
  timerListEl.innerHTML = "";

  if (!activeTimers.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No active timers.";
    timerListEl.appendChild(empty);
    return;
  }

  for (const timer of activeTimers) {
    const card = document.createElement("div");
    card.className = "timer-card";
    card.dataset.id = timer.id;
    card.dataset.triggerAt = timer.triggerAt;
    card.innerHTML = `
      <span class="timer-label">${escapeHtml(timer.label)}</span>
      <span class="timer-countdown"></span>
      <button class="remove-timer" data-id="${timer.id}">✕</button>
    `;
    timerListEl.appendChild(card);
  }

  timerListEl.querySelectorAll(".remove-timer").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await sendMessage({ type: "REMOVE_ADHOC_TIMER", id: btn.getAttribute("data-id") });
      renderTimers();
    });
  });

  tickTimerCountdowns();
  if (!timerTickHandle) {
    timerTickHandle = setInterval(tickTimerCountdowns, 1000);
  }
}

function tickTimerCountdowns() {
  timerListEl.querySelectorAll(".timer-card").forEach((card) => {
    const triggerAt = new Date(card.dataset.triggerAt).getTime();
    const msLeft = triggerAt - Date.now();
    const countdownEl = card.querySelector(".timer-countdown");
    countdownEl.textContent = formatTimerCountdown(msLeft);
    countdownEl.classList.toggle("due", msLeft <= 0);
  });
}

timerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const label = document.getElementById("timer-label").value.trim();
  const minutes = parseInt(document.getElementById("timer-minutes").value, 10);
  if (!label || !minutes || minutes <= 0) return;

  const triggerAt = new Date(Date.now() + minutes * 60000).toISOString();
  await sendMessage({ type: "ADD_ADHOC_TIMER", label, triggerAt });
  timerForm.reset();
  renderTimers();
});

// ---------- TIMETABLE TAB (formerly options page) ----------
const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABELS = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday",
  fri: "Friday", sat: "Saturday", sun: "Sunday",
};

async function initDisplayMode() {
  const settings = await BunkStorage.getSettings();
  document.querySelectorAll('input[name="displayMode"]').forEach((radio) => {
    radio.checked = radio.value === settings.displayMode;
    radio.addEventListener("change", async () => {
      await BunkStorage.saveSettings({ displayMode: radio.value });
    });
  });
}

async function renderTimetable() {
  const list = await BunkStorage.getTimetable();
  const container = document.getElementById("timetable-by-day");
  container.innerHTML = "";

  for (const day of DAY_ORDER) {
    const dayClasses = list
      .filter((c) => c.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const group = document.createElement("div");
    group.className = "day-group";
    group.innerHTML = `<h3>${DAY_LABELS[day]}</h3>`;

    if (dayClasses.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No classes";
      group.appendChild(empty);
    } else {
      for (const cls of dayClasses) {
        const row = document.createElement("div");
        row.className = "class-row";
        row.innerHTML = `
          <div class="info">
            <div>${escapeHtml(cls.subject)}</div>
            <div class="meta">${escapeHtml(cls.teacher)} • Room ${escapeHtml(cls.room)} • ${cls.startTime}-${cls.endTime}</div>
          </div>
          <button class="delete" data-id="${cls.id}">✕</button>
        `;
        group.appendChild(row);
      }
    }
    container.appendChild(group);
  }

  container.querySelectorAll(".delete").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await BunkStorage.deleteClass(btn.getAttribute("data-id"));
      renderTimetable();
    });
  });
}

document.getElementById("add-class-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const subject = document.getElementById("f-subject").value.trim();
  const teacher = document.getElementById("f-teacher").value.trim();
  const room = document.getElementById("f-room").value.trim();
  const day = document.getElementById("f-day").value;
  const startTime = document.getElementById("f-start").value;
  const endTime = document.getElementById("f-end").value;

  if (!subject || !teacher || !room || !day || !startTime || !endTime) return;

  await BunkStorage.addClass({ subject, teacher, room, day, startTime, endTime });
  e.target.reset();
  renderTimetable();
  renderToday();
});

document.getElementById("clear-all").addEventListener("click", async () => {
  if (!confirm("Delete the entire timetable? This can't be undone.")) return;
  await BunkStorage.clearTimetable();
  renderTimetable();
  renderToday();
});

document.getElementById("csv-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  document.getElementById("csv-file-label").textContent = file.name;
  const text = await file.text();
  const { classes, errors } = BunkCsvParser.parseTimetableCsv(text);

  const preview = document.getElementById("csv-preview");
  preview.innerHTML = "";

  if (errors.length > 0) {
    for (const err of errors) {
      const p = document.createElement("div");
      p.className = "csv-error";
      p.textContent = `Row ${err.row}: ${err.message}`;
      preview.appendChild(p);
    }
  }

  if (classes.length > 0) {
    const ok = document.createElement("div");
    ok.className = "csv-ok";
    ok.textContent = `${classes.length} valid class row(s) ready to import.`;
    preview.appendChild(ok);

    const confirmBtn = document.createElement("button");
    confirmBtn.className = "confirm-import-btn";
    confirmBtn.textContent = `Import ${classes.length} classes`;
    confirmBtn.addEventListener("click", async () => {
      await BunkStorage.addClasses(classes);
      preview.innerHTML = "";
      document.getElementById("csv-file").value = "";
      renderTimetable();
      renderToday();
    });
    preview.appendChild(confirmBtn);
  }
});

// ---------- init ----------
renderToday();
renderTimers();
initDisplayMode();
renderTimetable();
setInterval(renderToday, 30000);
setInterval(renderTimers, 30000);
