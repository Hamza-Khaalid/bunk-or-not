const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABELS = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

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
          <div class="actions">
            <button class="delete" data-id="${cls.id}">Delete</button>
          </div>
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
});

document.getElementById("clear-all").addEventListener("click", async () => {
  if (!confirm("Delete the entire timetable? This can't be undone.")) return;
  await BunkStorage.clearTimetable();
  renderTimetable();
});

document.getElementById("csv-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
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
    });
    preview.appendChild(confirmBtn);
  }
});

initDisplayMode();
renderTimetable();
