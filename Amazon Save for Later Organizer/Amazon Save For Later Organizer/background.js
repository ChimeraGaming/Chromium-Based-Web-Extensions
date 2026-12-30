const LOOKUP_TIMEOUT_MS = 30000;

async function lookupTitle(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  let onUpdated;
  let timer;

  try {
    return await new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS);

      const read = () =>
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            if (!location.href.startsWith("https://www.amazon.com/")) return null;
            const title = document.querySelector("#productTitle")?.textContent.trim();
            return { title: title || document.title, exact: Boolean(title) };
          }
        }).then(
          (results) => {
            if (results?.[0]?.result?.title) resolve(results[0].result);
          },
          () => {}
        );

      onUpdated = (tabId, info) => {
        if (tabId === tab.id && info.status) read();
      };
      chrome.tabs.onUpdated.addListener(onUpdated);
      read();
    });
  } finally {
    clearTimeout(timer);
    chrome.tabs.onUpdated.removeListener(onUpdated);
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

const RELEASES_API = "https://api.github.com/repos/ChimeraGaming/Chromium-Based-Web-Extensions/releases?per_page=100";
const RELEASES_PAGE = "https://github.com/ChimeraGaming/Chromium-Based-Web-Extensions/releases/";
const RELEASE_NAME = "amazonsaveforlater";
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 30 * 60 * 1000;

function versionIn(text) {
  return (text || "").match(/\d+(?:\.\d+)+/g)?.at(-1) || (text || "").match(/(?:^|[^a-z])v\.?(\d+)\b/i)?.[1] || null;
}

function compareVersions(a, b) {
  const [left, right] = [a, b].map(version => version.split(".").map(Number));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] || 0) - (right[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

function newestRelease(releases) {
  let newest = null;
  for (const { name, tag_name: tag, html_url: url, draft, prerelease } of releases) {
    if (draft || prerelease || !url?.startsWith(RELEASES_PAGE)) continue;
    if (![name, tag].some(text => (text || "").toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(RELEASE_NAME))) continue;
    const version = versionIn(tag);
    if (version && (!newest || compareVersions(version, newest.version) > 0)) newest = { version, url };
  }
  return newest;
}

let checking = null;
async function findUpdate() {
  const { updateCheck } = await chrome.storage.local.get("updateCheck");
  let latest = updateCheck?.latest || null;
  if (!updateCheck || Date.now() > updateCheck.next || updateCheck.next > Date.now() + CHECK_EVERY_MS) {
    checking ??= askGitHub(latest).finally(() => { checking = null; });
    latest = await checking;
  }
  return latest && compareVersions(latest.version, chrome.runtime.getManifest().version) > 0 ? latest : null;
}

async function askGitHub(known) {
  let latest = known;
  let wait = RETRY_AFTER_MS;
  try {
    const response = await fetch(RELEASES_API, { credentials: "omit", signal: AbortSignal.timeout(15000) });
    if (response.ok) {
      latest = newestRelease(await response.json());
      wait = CHECK_EVERY_MS;
    }
  } catch {}
  await chrome.storage.local.set({ updateCheck: { latest, next: Date.now() + wait } });
  return latest;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "scrapeTab") {
    lookupTitle(msg.url).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg.action === "checkUpdate") {
    findUpdate().then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (msg.action === "startRecorder") {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      files: ["recorder.js"],
      world: "MAIN"
    }).then(() => sendResponse(), () => sendResponse());
    return true;
  }
});
