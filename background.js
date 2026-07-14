importScripts("lib/timeUtils.js", "lib/storage.js", "lib/scheduler.js");

const ALARM_NAME = "bunk-or-not-tick";
const OFFSCREEN_URL = "offscreen.html";

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  self.BunkScheduler.runCheck();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    self.BunkScheduler.runCheck();
    return;
  }
  if (alarm.name.startsWith("timer_")) {
    const timerId = alarm.name.slice("timer_".length);
    const timers = await self.BunkStorage.getAdhocTimers();
    const timer = timers.find((t) => t.id === timerId);
    if (timer && !timer.fired) {
      await self.BunkStorage.markTimerFired(timer.id);
      chrome.notifications.create(`timer_${timer.id}`, {
        type: "basic",
        iconUrl: "assets/icons/icon128.png",
        title: "Timer done",
        message: timer.label || "Your timer went off",
        priority: 2,
      });
      if (self.BunkPlaySound) self.BunkPlaySound();
    }
  }
});

// --- Offscreen document management (needed to actually play audio from a service worker) ---

async function hasOffscreenDocument() {
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
    });
    return contexts.length > 0;
  }
  return false;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureOffscreenDocument() {
  const exists = await hasOffscreenDocument();
  if (exists) return false;
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play class reminder alarm sound",
    });
    return true; // freshly created
  } catch (err) {
    console.warn("Bunk Or Not: offscreen document creation issue", err);
    return false;
  }
}

async function playAlarmSound() {
  const justCreated = await ensureOffscreenDocument();
  if (justCreated) {
    // give the offscreen document a moment to attach its message listener
    await wait(150);
  }
  chrome.runtime.sendMessage({ type: "PLAY_ALARM_SOUND" }, () => {
    if (chrome.runtime.lastError) {
      // no listener yet, retry once after a short delay
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: "PLAY_ALARM_SOUND" });
      }, 300);
    }
  });
}

self.BunkPlaySound = playAlarmSound;

chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  if (notificationId.startsWith("class_")) {
    const parts = notificationId.split("_");
    const classId = parts[1];
    const dateKey = parts.slice(2).join("_");
    if (buttonIndex === 0) {
      await self.BunkStorage.bunkClass(classId, dateKey);
    }
  }
  chrome.notifications.clear(notificationId);
});

const KNOWN_MESSAGE_TYPES = [
  "GET_TODAY_STATE",
  "BUNK_CLASS",
  "ADD_ADHOC_TIMER",
  "GET_ADHOC_TIMERS",
  "REMOVE_ADHOC_TIMER",
  "GET_SETTINGS",
];

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!KNOWN_MESSAGE_TYPES.includes(message.type)) {
    // Not for us (e.g. PLAY_ALARM_SOUND is meant for the offscreen document).
    // Returning false/undefined here lets chrome.runtime.sendMessage's
    // callback correctly report "no receiver" if the offscreen doc isn't
    // up yet, which is what background.js's retry logic depends on.
    return false;
  }

  (async () => {
    if (message.type === "GET_TODAY_STATE") {
      const now = new Date();
      const dayKey = self.BunkTimeUtils.getCurrentDayKey(now);
      const dateKey = self.BunkTimeUtils.getTodayDateString(now);
      const [timetable, bunked, settings] = await Promise.all([
        self.BunkStorage.getTimetable(),
        self.BunkStorage.getBunkedToday(dateKey),
        self.BunkStorage.getSettings(),
      ]);
      const todaysClasses = timetable
        .filter((c) => c.day === dayKey)
        .map((c) => ({ ...c, bunked: bunked.includes(c.id) }))
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      sendResponse({ todaysClasses, dateKey, settings });
    } else if (message.type === "BUNK_CLASS") {
      const dateKey = self.BunkTimeUtils.getTodayDateString(new Date());
      const list = await self.BunkStorage.bunkClass(message.classId, dateKey);
      sendResponse({ bunked: list });
    } else if (message.type === "ADD_ADHOC_TIMER") {
      const timer = await self.BunkStorage.addAdhocTimer(message.label, message.triggerAt);
      // Schedule a precise one-off alarm so this fires right on time instead
      // of waiting for the next 1-minute periodic tick.
      chrome.alarms.create(`timer_${timer.id}`, { when: new Date(timer.triggerAt).getTime() });
      sendResponse({ timer });
    } else if (message.type === "GET_ADHOC_TIMERS") {
      const timers = await self.BunkStorage.getAdhocTimers();
      sendResponse({ timers });
    } else if (message.type === "REMOVE_ADHOC_TIMER") {
      chrome.alarms.clear(`timer_${message.id}`);
      const timers = await self.BunkStorage.removeAdhocTimer(message.id);
      sendResponse({ timers });
    } else if (message.type === "GET_SETTINGS") {
      const settings = await self.BunkStorage.getSettings();
      sendResponse({ settings });
    }
  })();
  return true;
});
