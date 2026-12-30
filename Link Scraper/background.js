importScripts("check-links.js", "updates.js");

function showVersion() {
  chrome.action.setTitle({
    title: "Link Scraper v" + chrome.runtime.getManifest().version
  });
}

chrome.runtime.onInstalled.addListener(showVersion);
chrome.runtime.onStartup.addListener(showVersion);

async function isBlockingAds() {
  var enabled = await chrome.declarativeNetRequest.getEnabledRulesets();
  return enabled.indexOf("ads") !== -1;
}

async function setAdBlocking(block) {
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    block ? { enableRulesetIds: ["ads"] } : { disableRulesetIds: ["ads"] }
  );
  await chrome.storage.local.set({ adsAllowed: !block });
  return isBlockingAds();
}

async function restoreAdBlocking() {
  var stored = await chrome.storage.local.get("adsAllowed");
  if (stored.adsAllowed) await setAdBlocking(false);
}

chrome.runtime.onInstalled.addListener(restoreAdBlocking);
chrome.runtime.onStartup.addListener(restoreAdBlocking);

function openPanel(tabId) {
  chrome.scripting.executeScript({
    target: { tabId: tabId },
    files: ["overlay.js"]
  }).catch(function (e) {
    console.warn("Link Scraper can't open on this page:", e.message);
  });
}

chrome.action.onClicked.addListener(function (tab) {
  if (tab.id) openPanel(tab.id);
});

chrome.runtime.onMessage.addListener(function (message, sender, reply) {
  if (message.type === "openPanel" && sender.tab) openPanel(sender.tab.id);

  if (message.type === "checkLinks") {
    checkLinks(message.urls).then(reply);
    return true;
  }
  if (message.type === "getUpdate") {
    findUpdate().then(reply, function () { reply(null); });
    return true;
  }
  if (message.type === "getAds" || message.type === "setAds") {
    (message.type === "getAds" ? isBlockingAds() : setAdBlocking(message.block))
      .then(reply, function () { reply(null); });
    return true;
  }
});
