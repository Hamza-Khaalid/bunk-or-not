// Shared time helpers used by background, popup, options, and widget scripts.
// Loaded as a plain script (no ES modules) so it can be included via <script> tags
// and imported into the background service worker via importScripts.

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function getCurrentDayKey(date = new Date()) {
  return DAY_KEYS[date.getDay()];
}

function getTodayDateString(date = new Date()) {
  // YYYY-MM-DD, local time
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseTimeToMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function getNowMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
}

function getMinutesUntil(hhmm, now = new Date()) {
  const target = parseTimeToMinutes(hhmm);
  const nowMin = getNowMinutes(now);
  return target - nowMin;
}

function formatCountdown(minutes) {
  if (minutes < 0) return "started";
  if (minutes === 0) return "now";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function formatTimeRange(startTime, endTime) {
  return `${startTime} - ${endTime}`;
}

// Export for both service worker (importScripts) and browser <script> contexts
if (typeof self !== "undefined") {
  self.BunkTimeUtils = {
    DAY_KEYS,
    getCurrentDayKey,
    getTodayDateString,
    parseTimeToMinutes,
    getNowMinutes,
    getMinutesUntil,
    formatCountdown,
    formatTimeRange,
  };
}
