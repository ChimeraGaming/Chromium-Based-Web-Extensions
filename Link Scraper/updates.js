var RELEASES =
  "https://api.github.com/repos/ChimeraGaming/Chromium-Based-Web-Extensions/releases?per_page=100";
var CHECK_EVERY = 6 * 60 * 60 * 1000;

function plainName(text) {
  return String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function readVersion(text) {
  var match = String(text || "").match(/\d+(\.\d+)*/);
  return match ? match[0] : "";
}

function compareReleases(a, b) {
  var left = a.split(".").map(Number);
  var right = b.split(".").map(Number);
  for (var i = 0; i < Math.max(left.length, right.length); i++) {
    var order = (left[i] || 0) - (right[i] || 0);
    if (order) return order;
  }
  return 0;
}

function newestRelease(releases, name) {
  var newest = null;
  releases.forEach(function (release) {
    if (release.draft || release.prerelease) return;
    if (plainName(release.name).indexOf(plainName(name)) !== 0) return;
    var version = readVersion(release.tag_name) || readVersion(release.name);
    if (!version || (newest && compareReleases(version, newest.version) <= 0)) return;
    newest = { version: version, url: release.html_url };
  });
  return newest;
}

async function findUpdate() {
  var manifest = chrome.runtime.getManifest();
  var stored = await chrome.storage.local.get(["updateCheck", "updateLater"]);
  var check = stored.updateCheck;

  if (!check || Date.now() - check.time > CHECK_EVERY) {
    try {
      var res = await fetch(RELEASES, {
        credentials: "omit", signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      check = { time: Date.now(), newest: newestRelease(await res.json(), manifest.name) };
      await chrome.storage.local.set({ updateCheck: check });
    } catch (e) {
      if (!check) return null;
    }
  }

  var newest = check.newest;
  if (!newest || compareReleases(newest.version, manifest.version) <= 0) return null;
  var later = stored.updateLater;
  if (later && later.version === newest.version && Date.now() < later.until) return null;
  return newest;
}
