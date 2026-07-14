// Runs inside the offscreen document. Service workers can't play audio
// directly, so background.js creates this hidden document and messages it
// whenever the alarm sound needs to play.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "PLAY_ALARM_SOUND") {
    const audio = new Audio(chrome.runtime.getURL("assets/sounds/alarm.mp3"));
    audio.play().catch((err) => {
      console.warn("Bunk Or Not: couldn't play alarm sound.", err);
    });
    sendResponse({ ok: true });
  }
});
