// Parses timetable CSV with header: subject,teacher,room,day,startTime,endTime
// Returns { classes: [...], errors: [{ row, message }] }

const VALID_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseCsvLine(line) {
  // simple CSV split, handles quoted fields with commas
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseTimetableCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { classes: [], errors: [{ row: 0, message: "File is empty" }] };
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const required = ["subject", "teacher", "room", "day", "starttime", "endtime"];
  const missing = required.filter((r) => !header.includes(r));
  if (missing.length > 0) {
    return {
      classes: [],
      errors: [{ row: 0, message: `Missing columns: ${missing.join(", ")}` }],
    };
  }

  const idx = {
    subject: header.indexOf("subject"),
    teacher: header.indexOf("teacher"),
    room: header.indexOf("room"),
    day: header.indexOf("day"),
    startTime: header.indexOf("starttime"),
    endTime: header.indexOf("endtime"),
  };

  const classes = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1; // 1-indexed, header is row 1
    const cols = parseCsvLine(lines[i]);

    const subject = cols[idx.subject] || "";
    const teacher = cols[idx.teacher] || "";
    const room = cols[idx.room] || "";
    const day = (cols[idx.day] || "").toLowerCase();
    const startTime = cols[idx.startTime] || "";
    const endTime = cols[idx.endTime] || "";

    const rowErrors = [];
    if (!subject) rowErrors.push("subject is empty");
    if (!VALID_DAYS.includes(day)) rowErrors.push(`invalid day "${day}" (use sun/mon/tue/wed/thu/fri/sat)`);
    if (!TIME_RE.test(startTime)) rowErrors.push(`invalid startTime "${startTime}" (use HH:MM 24h)`);
    if (!TIME_RE.test(endTime)) rowErrors.push(`invalid endTime "${endTime}" (use HH:MM 24h)`);

    if (rowErrors.length > 0) {
      errors.push({ row: rowNum, message: rowErrors.join("; ") });
      continue;
    }

    classes.push({ subject, teacher, room, day, startTime, endTime });
  }

  return { classes, errors };
}

if (typeof self !== "undefined") {
  self.BunkCsvParser = { parseTimetableCsv };
}
