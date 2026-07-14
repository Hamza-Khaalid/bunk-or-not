// Runs on every alarm tick (background.js). Decides whether to fire notifications
// for upcoming classes or ad-hoc timers.

async function runCheck() {
  const now = new Date();
  const dayKey = self.BunkTimeUtils.getCurrentDayKey(now);
  const dateKey = self.BunkTimeUtils.getTodayDateString(now);
  const settings = await self.BunkStorage.getSettings();
  const leadMinutes = settings.reminderLeadMinutes ?? 10;

  const [timetable, bunked, notified] = await Promise.all([
    self.BunkStorage.getTimetable(),
    self.BunkStorage.getBunkedToday(dateKey),
    self.BunkStorage.getNotifiedToday(dateKey),
  ]);

  const todaysClasses = timetable.filter((c) => c.day === dayKey);

  for (const cls of todaysClasses) {
    if (bunked.includes(cls.id) || notified.includes(cls.id)) continue;

    const minutesUntil = self.BunkTimeUtils.getMinutesUntil(cls.startTime, now);
    if (minutesUntil <= leadMinutes && minutesUntil >= -5) {
      await self.BunkStorage.markNotified(cls.id, dateKey);
      chrome.notifications.create(`class_${cls.id}_${dateKey}`, {
        type: "basic",
        iconUrl: "assets/icons/icon128.png",
        title: `${cls.subject} in ${Math.max(minutesUntil, 0)} min`,
        message: `${cls.teacher} • Room ${cls.room}`,
        priority: 2,
        buttons: [{ title: "Bunk" }],
        requireInteraction: true,
      });
      if (self.BunkPlaySound) self.BunkPlaySound();
    }
  }

  // Note: ad-hoc timers are no longer checked here. Each one gets its own
  // precise one-off chrome.alarms entry (see background.js), so it fires
  // exactly on time instead of waiting for this periodic tick.
}

if (typeof self !== "undefined") {
  self.BunkScheduler = { runCheck };
}
