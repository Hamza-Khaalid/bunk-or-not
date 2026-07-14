// Storage wrapper around chrome.storage.local.
// Loaded as a plain script; exposes window.BunkStorage / self.BunkStorage.

const DEFAULT_SETTINGS = {
  displayMode: "floating", // "floating" | "toolbar"
  alarmSound: "assets/sounds/alarm.mp3",
  reminderLeadMinutes: 10,
};

function storageGet(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (result) => resolve(result));
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    chrome.storage.local.set(obj, () => resolve());
  });
}

async function getSettings() {
  const { settings } = await storageGet("settings");
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

async function saveSettings(partial) {
  const current = await getSettings();
  const updated = { ...current, ...partial };
  await storageSet({ settings: updated });
  return updated;
}

async function getTimetable() {
  const { timetable } = await storageGet("timetable");
  return timetable || [];
}

async function saveTimetable(list) {
  await storageSet({ timetable: list });
  return list;
}

function makeId() {
  return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

async function addClass(classObj) {
  const list = await getTimetable();
  const withId = { id: makeId(), ...classObj };
  list.push(withId);
  await saveTimetable(list);
  return withId;
}

async function addClasses(classObjs) {
  const list = await getTimetable();
  const withIds = classObjs.map((c) => ({ id: makeId(), ...c }));
  const merged = list.concat(withIds);
  await saveTimetable(merged);
  return withIds;
}

async function updateClass(id, partial) {
  const list = await getTimetable();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], ...partial };
  await saveTimetable(list);
  return list[idx];
}

async function deleteClass(id) {
  const list = await getTimetable();
  const filtered = list.filter((c) => c.id !== id);
  await saveTimetable(filtered);
  return filtered;
}

async function clearTimetable() {
  await saveTimetable([]);
}

// --- Bunked / notified tracking, keyed by today's date string ---

async function getBunkedToday(dateKey) {
  const { bunkedToday } = await storageGet("bunkedToday");
  const map = bunkedToday || {};
  return map[dateKey] || [];
}

async function bunkClass(classId, dateKey) {
  const { bunkedToday } = await storageGet("bunkedToday");
  const map = bunkedToday || {};
  const list = map[dateKey] || [];
  if (!list.includes(classId)) list.push(classId);
  map[dateKey] = list;
  // keep only last 3 days to avoid unbounded growth
  const keys = Object.keys(map).sort();
  while (keys.length > 3) {
    delete map[keys.shift()];
  }
  await storageSet({ bunkedToday: map });
  return list;
}

async function getNotifiedToday(dateKey) {
  const { notifiedToday } = await storageGet("notifiedToday");
  const map = notifiedToday || {};
  return map[dateKey] || [];
}

async function markNotified(classId, dateKey) {
  const { notifiedToday } = await storageGet("notifiedToday");
  const map = notifiedToday || {};
  const list = map[dateKey] || [];
  if (!list.includes(classId)) list.push(classId);
  map[dateKey] = list;
  const keys = Object.keys(map).sort();
  while (keys.length > 3) {
    delete map[keys.shift()];
  }
  await storageSet({ notifiedToday: map });
  return list;
}

// --- Ad-hoc timers ---

async function getAdhocTimers() {
  const { adhocTimers } = await storageGet("adhocTimers");
  return adhocTimers || [];
}

async function addAdhocTimer(label, triggerAt) {
  const list = await getAdhocTimers();
  const timer = { id: makeId(), label, triggerAt, fired: false };
  list.push(timer);
  await storageSet({ adhocTimers: list });
  return timer;
}

async function removeAdhocTimer(id) {
  const list = await getAdhocTimers();
  const filtered = list.filter((t) => t.id !== id);
  await storageSet({ adhocTimers: filtered });
  return filtered;
}

async function markTimerFired(id) {
  const list = await getAdhocTimers();
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return;
  list[idx].fired = true;
  await storageSet({ adhocTimers: list });
}

// --- Widget position (for floating mode) ---

async function getWidgetPosition() {
  const { widgetPosition } = await storageGet("widgetPosition");
  return widgetPosition || { bottom: 20, right: 20 };
}

async function saveWidgetPosition(pos) {
  await storageSet({ widgetPosition: pos });
}

const BunkStorageObj = {
  getSettings,
  saveSettings,
  getTimetable,
  saveTimetable,
  addClass,
  addClasses,
  updateClass,
  deleteClass,
  clearTimetable,
  getBunkedToday,
  bunkClass,
  getNotifiedToday,
  markNotified,
  getAdhocTimers,
  addAdhocTimer,
  removeAdhocTimer,
  markTimerFired,
  getWidgetPosition,
  saveWidgetPosition,
};

if (typeof self !== "undefined") {
  self.BunkStorage = BunkStorageObj;
}
