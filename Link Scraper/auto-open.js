(async function () {
  var VISIT = 30 * 60 * 1000;

  var stored = await chrome.storage.local.get(["settings", "closedAt"]);
  if (stored.settings && stored.settings.autoOpen === false) return;

  if (stored.closedAt && Date.now() - stored.closedAt < VISIT) {
    chrome.storage.local.set({ closedAt: Date.now() });
    return;
  }

  chrome.runtime.sendMessage({ type: "openPanel" });
})();
