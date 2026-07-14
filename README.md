# Bunk Or Not

Chrome extension that tracks your weekly class timetable, reminds you before
class, plays a sound, and lets you bunk with one click. Everything lives in
the toolbar popup now — no separate settings page.

## Load it in Chrome

1. Go to `chrome://extensions`
2. Turn on Developer Mode
3. Click "Load unpacked", select this `bunk-or-not` folder

## First-time setup

1. Click the extension icon
2. Go to the "Timetable" tab: pick display mode, add classes or import a CSV
   (`subject,teacher,room,day,startTime,endTime`, day = mon/tue/.../sun,
   time = 24h HH:MM)
3. Switch to "Today" tab to see today's classes and set quick ad-hoc timers

## Alarm sound

Replace `assets/sounds/alarm.mp3` with your own clip (the real Cena entrance
theme can't be bundled for copyright reasons). Sound playback now works via a
hidden offscreen document (`offscreen.html` / `offscreen.js`) that the
background service worker wakes up and messages whenever a reminder or timer
fires — service workers can't play audio directly, this is the standard MV3
workaround.

## Floating widget

If "Floating widget" is selected, a small circular badge appears on every
page (draggable), showing a live countdown to your next class. Click it to
expand a small panel with subject/teacher/room and a Bunk button; click
anywhere outside the widget to collapse it again.

## Notes on the toolbar popup closing

Chrome always closes an extension's toolbar popup automatically when you
click outside it — that's built into the browser and can't be overridden.
That behavior is separate from the floating widget's expand/collapse panel,
which now correctly closes on outside clicks.

## Things worth testing

- Confirm the offscreen audio actually plays once you drop in a real mp3
  (some browsers block autoplay without a prior user gesture on the page —
  if it's silent, try clicking anywhere on the page first, or let us know
  and we'll add a fallback)
- Widget drag position persists across page loads
- CSV import with a real exported sheet from Excel/Sheets
- What happens if two classes overlap (no conflict detection yet)
