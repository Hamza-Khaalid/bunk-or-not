(function () {
  if (window.__bunkOrNotWidgetInjected) return;
  window.__bunkOrNotWidgetInjected = true;

  let contextInvalidated = false;

  function sendMessage(message) {
    if (contextInvalidated) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            handleInvalidatedContext();
            resolve(null);
            return;
          }
          resolve(response);
        });
      } catch (err) {
        handleInvalidatedContext();
        resolve(null);
      }
    });
  }

  function teardownWidget() {
    if (tickTimer) clearInterval(tickTimer);
    if (refreshDataTimer) clearInterval(refreshDataTimer);
    if (refreshTimersTimer) clearInterval(refreshTimersTimer);
    document.removeEventListener("click", closeOnOutsideClick, true);
    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    circleEl = null;
    childCircleEl = null;
    childTextEl = null;
    panelEl = null;
  }

  function handleInvalidatedContext() {
    if (contextInvalidated) return;
    contextInvalidated = true;
    // The extension was reloaded/updated while this page stayed open.
    // This script's connection is dead; stop all timers and remove the
    // widget instead of continuing to throw errors on every tick.
    teardownWidget();
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
  }

  function getSecondsUntil(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    const now = new Date();
    const target = new Date(now);
    target.setHours(h, m, 0, 0);
    return Math.round((target.getTime() - now.getTime()) / 1000);
  }

  function formatClock(totalSeconds) {
    if (totalSeconds <= 0) return "now";
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) return `${h}h${String(m).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  let rootEl = null;
  let circleEl = null;
  let childCircleEl = null;
  let childTextEl = null;
  let panelEl = null;
  let currentClass = null;
  let nearestTimer = null;
  let tickTimer = null;
  let refreshDataTimer = null;
  let refreshTimersTimer = null;
  let dragState = null;

  function buildWidget() {
    const root = document.createElement("div");
    root.id = "bunk-or-not-widget";
    root.innerHTML = `
      <div class="bon-circle" title="Bunk Or Not">
        <span class="bon-circle-text">--</span>
        <div class="bon-child-circle" title="Timer">
          <span class="bon-child-text"></span>
        </div>
      </div>
      <div class="bon-panel">
        <div class="bon-subject"></div>
        <div class="bon-meta"></div>
        <button class="bon-bunk-btn">Bunk</button>
      </div>
    `;
    document.documentElement.appendChild(root);
    return root;
  }

  function openPanel() {
    panelEl.classList.add("bon-open");
  }

  function closePanel() {
    panelEl.classList.remove("bon-open");
  }

  function isPanelOpen() {
    return panelEl.classList.contains("bon-open");
  }

  async function applyStoredPosition() {
    const { widgetPosition } = await new Promise((resolve) =>
      chrome.storage.local.get("widgetPosition", resolve)
    );
    const pos = widgetPosition || { right: 20, bottom: 20 };
    rootEl.style.right = `${pos.right}px`;
    rootEl.style.bottom = `${pos.bottom}px`;
  }

  function setupDrag() {
    circleEl.addEventListener("mousedown", (e) => {
      const rect = rootEl.getBoundingClientRect();
      dragState = {
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        moved: false,
      };
      document.addEventListener("mousemove", onDrag);
      document.addEventListener("mouseup", onDragEnd);
    });
  }

  function onDrag(e) {
    if (!dragState) return;
    const dx = Math.abs(e.clientX - dragState.startX);
    const dy = Math.abs(e.clientY - dragState.startY);
    if (dx > 4 || dy > 4) dragState.moved = true;

    const x = e.clientX - dragState.offsetX;
    const y = e.clientY - dragState.offsetY;
    rootEl.style.left = `${x}px`;
    rootEl.style.top = `${y}px`;
    rootEl.style.right = "auto";
    rootEl.style.bottom = "auto";
  }

  function onDragEnd(e) {
    document.removeEventListener("mousemove", onDrag);
    document.removeEventListener("mouseup", onDragEnd);
    if (!dragState) return;

    if (dragState.moved) {
      const rect = rootEl.getBoundingClientRect();
      const right = window.innerWidth - rect.right;
      const bottom = window.innerHeight - rect.bottom;
      chrome.storage.local.set({ widgetPosition: { right, bottom } });
    } else {
      // treat as a click, not a drag
      if (isPanelOpen()) {
        closePanel();
      } else {
        openPanel();
      }
    }
    dragState = null;
  }

  function closeOnOutsideClick(e) {
    if (!rootEl.contains(e.target)) {
      closePanel();
    }
  }

  function getSecondsUntilEnd(hhmm) {
    return getSecondsUntil(hhmm);
  }

  function formatChildCountdown(ms) {
    if (ms <= 0) return "due";
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) return `${h}h${String(m).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  async function refreshTimers() {
    const response = await sendMessage({ type: "GET_ADHOC_TIMERS" });
    if (!response) return;
    const { timers } = response;
    const active = (timers || []).filter((t) => !t.fired);

    if (!active.length) {
      nearestTimer = null;
      childCircleEl.classList.remove("bon-visible");
      return;
    }

    nearestTimer = active.reduce((soonest, t) =>
      new Date(t.triggerAt).getTime() < new Date(soonest.triggerAt).getTime() ? t : soonest
      , active[0]);

    childCircleEl.classList.add("bon-visible");
    childCircleEl.title = nearestTimer.label || "Timer";
  }

  function tickChildTimer() {
    if (!nearestTimer) return;
    const msLeft = new Date(nearestTimer.triggerAt).getTime() - Date.now();
    childTextEl.textContent = formatChildCountdown(msLeft);
    childCircleEl.classList.toggle("bon-due", msLeft <= 0);
  }

  async function refreshData() {
    const response = await sendMessage({ type: "GET_TODAY_STATE" });
    if (!response) return;
    const { todaysClasses } = response;
    const notBunked = (todaysClasses || []).filter((c) => !c.bunked);
    // Only consider classes that haven't ended yet (in progress or upcoming)
    const relevant = notBunked.filter((c) => getSecondsUntilEnd(c.endTime) > 0);

    if (!relevant.length) {
      currentClass = null;
      circleEl.querySelector(".bon-circle-text").textContent = "done";
      panelEl.querySelector(".bon-subject").textContent = "No more classes today";
      panelEl.querySelector(".bon-meta").textContent = "";
      panelEl.querySelector(".bon-bunk-btn").style.display = "none";
      return;
    }

    currentClass = relevant.reduce((soonest, c) =>
      getSecondsUntil(c.startTime) < getSecondsUntil(soonest.startTime) ? c : soonest
      , relevant[0]);

    panelEl.querySelector(".bon-subject").textContent = currentClass.subject;
    panelEl.querySelector(".bon-meta").textContent = `${currentClass.teacher} • Room ${currentClass.room}`;
    const bunkBtn = panelEl.querySelector(".bon-bunk-btn");
    bunkBtn.style.display = "block";
    bunkBtn.onclick = async () => {
      await sendMessage({ type: "BUNK_CLASS", classId: currentClass.id });
      refreshData();
      closePanel();
    };
  }

  function tickClock() {
    const textEl = circleEl.querySelector(".bon-circle-text");
    if (currentClass) {
      const secs = getSecondsUntil(currentClass.startTime);
      textEl.textContent = formatClock(secs);
      circleEl.classList.toggle("bon-live", secs <= 0);
    }
    tickChildTimer();
  }

  async function init() {
    const response = await sendMessage({ type: "GET_SETTINGS" });
    if (!response || !response.settings) return;

    if (response.settings.displayMode === "floating") {
      await mountWidget();
    }

    // Watch for settings changes so switching display mode takes effect
    // immediately, without needing to reload the page.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.settings) return;
      const newMode = changes.settings.newValue && changes.settings.newValue.displayMode;
      if (newMode === "floating" && !rootEl) {
        mountWidget();
      } else if (newMode !== "floating" && rootEl) {
        teardownWidget();
      }
    });
  }

  async function mountWidget() {
    rootEl = buildWidget();
    circleEl = rootEl.querySelector(".bon-circle");
    childCircleEl = rootEl.querySelector(".bon-child-circle");
    childTextEl = rootEl.querySelector(".bon-child-text");
    panelEl = rootEl.querySelector(".bon-panel");

    await applyStoredPosition();
    setupDrag();
    document.addEventListener("click", closeOnOutsideClick, true);

    await refreshData();
    await refreshTimers();
    tickClock();

    tickTimer = setInterval(tickClock, 1000);
    refreshDataTimer = setInterval(refreshData, 30000);
    refreshTimersTimer = setInterval(refreshTimers, 10000);
  }

  init();
})();