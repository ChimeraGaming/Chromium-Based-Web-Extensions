const CART_URL = "https://www.amazon.com/gp/cart/view.html";
const SCAN_STEP_MS = 200;
const NUDGE_MS = 1500;
const QUIET_MS = 4000;
const FRAME_TIMEOUT_MS = 20000;
const USER_SCROLL_PAUSE_MS = 3000;
const BEAT_MS = 1000;
const STALE_MS = 4000;
const MOST_MISCOUNTED = 10;
const RESUME_WITHIN_MS = 30 * 60 * 1000;
const FRAME_WIDTH = 1280;
const FRAME_HEIGHT = 6000;

const scannedItems = new Map();
let scanning = false;
let scanRunId = null;
let scanTarget = 0;
let scanComplete = false;
let scanPhase = "items";
let scanInterval = null;
let beatInterval = null;
let scanView = window;
let directState = "learning";
let growth = [];
let checkingAgain = false;

let userScrolledAt = 0;
for (const type of ["wheel", "touchmove", "keydown", "mousedown"]) {
  window.addEventListener(type, () => { userScrolledAt = Date.now(); }, { passive: true, capture: true });
}

function beat(leaving = false) {
  const stuck = document.hidden && scanPhase === "items" && directState !== "running";
  return store.set({
    scanBeat: {
      runId: scanRunId, active: true, time: stuck || leaving ? 0 : Date.now(), started: scanStarted,
      phase: scanPhase, complete: scanComplete, count: scannedItems.size, target: scanTarget
    }
  });
}

let scanStarted = 0;
let scanBegan = 0;
let countAtBegin = 0;
let scanStopped = false;
let watchInterval = null;

function stopForGood() {
  scanning = false;
  scanRunId = null;
  clearInterval(beatInterval);
  clearInterval(watchInterval);
  if (!document.getElementById("save-sort-sidebar")) return;
  closeDeleteView();
  closeScanView();
  document.querySelectorAll("#save-sort-sidebar button").forEach(button => { button.disabled = true; });
  document.getElementById("scan-status").textContent = "The extension was updated. Refresh this page to continue.";
}

window.addEventListener("pagehide", () => {
  if (!scanning) return;
  clearInterval(beatInterval);
  beat(true);
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted && scanning) beatInterval = setInterval(keepScan, BEAT_MS);
});

async function keepScan() {
  const run = scanRunId;
  const { scanBeat } = await store.get("scanBeat");
  if (!scanning || run !== scanRunId) return;
  if (scanBeat && scanBeat.runId !== run) abandonScan();
  else beat();
}

function saveScanRows() {
  store.set({ scanRows: [...scannedItems] });
}

function takeScan() {
  closeDeleteView();
  scanning = true;
  scanRunId = crypto.randomUUID();
  clearInterval(beatInterval);
  beatInterval = setInterval(keepScan, BEAT_MS);
  const button = document.getElementById("scan-control");
  button.disabled = false;
  button.textContent = "Stop Scan";
  button.dataset.state = "running";
  return beat();
}

function closeScanView() {
  clearInterval(scanInterval);
  scanView.document?.dispatchEvent(new CustomEvent("save-sort-stop"));
  document.getElementById("scan-frame")?.remove();
  scanView = window;
  document.getElementById("progress-bar").classList.remove("unknown-total");
}

function abandonScan() {
  scanning = false;
  scanRunId = null;
  clearInterval(beatInterval);
  closeScanView();
  resetScanButton("Start Scan");
}

function resetScanButton(text) {
  const button = document.getElementById("scan-control");
  button.disabled = false;
  button.textContent = text;
  button.dataset.state = "start";
}

function endScan() {
  scanning = false;
  clearInterval(beatInterval);
  store.set({ scanBeat: { runId: scanRunId, active: false, time: Date.now() } });
  store.remove("scanRows");
  resetScanButton("Scan Again");
}

let watchedOther = false;
async function watchScan() {
  if (scanning || document.hidden || deleteWorking) return;
  const { scanBeat } = await store.get("scanBeat");
  if (scanning || document.hidden || deleteWorking) return;

  const status = document.getElementById("scan-status");
  if (!scanBeat?.active || Date.now() - scanBeat.started > RESUME_WITHIN_MS) {
    if (watchedOther) status.textContent = `✅ ${savedItems.size} saved items`;
    watchedOther = false;
  } else if (Date.now() - scanBeat.time > STALE_MS) {
    watchedOther = false;
    await resumeScan(scanBeat);
  } else {
    watchedOther = true;
    status.textContent = `Scanning in another tab... ${scanBeat.count} of ${scanBeat.target || "?"}`;
    setProgress(scanBeat.count, scanBeat.target);
  }
}

async function resumeScan(state) {
  scannedItems.clear();
  scanTarget = state.target;
  scanStarted = state.started;
  scanStopped = false;
  scanPhase = state.phase;
  scanComplete = state.complete;
  directState = "learning";
  await takeScan();
  const { scanRows } = await store.get("scanRows");
  for (const [id, row] of scanRows || []) scannedItems.set(id, row);
  if (!scanning) return;

  if (scanPhase === "titles") fillTitles();
  else scanCart();
}

let knownBefore = null;

function readEverythingKnown() {
  if (!knownBefore?.size || scanTarget - scannedItems.size > MOST_MISCOUNTED) return false;
  const read = new Set([...scannedItems.values()].map(row => row?.key));
  return [...knownBefore].every(key => read.has(key));
}

function startScan() {
  if (deleteWorking) {
    document.getElementById("scan-status").textContent = "Wait for the delete to finish, then scan.";
    return;
  }
  scannedItems.clear();
  knownBefore = new Set(savedItems.keys());
  duplicatesRemoved = 0;
  scanTarget = 0;
  scanStarted = Date.now();
  scanStopped = false;
  scanPhase = "items";
  scanComplete = false;
  directState = "learning";
  store.remove("scanRows");
  takeScan();
  scanCart();
}

function finishScan(complete) {
  scanComplete = complete;
  if (report) {
    report.page = describePage();
    report.itemsMs = Date.now() - scanBegan;
  }
  closeScanView();
  document.getElementById("copy-report").style.display = "";

  if (scannedItems.size) {
    fillTitles();
  } else {
    endScan();
    resetScanButton("Start Scan");
    document.getElementById("scan-status").textContent = "No saved items found. Check that you are signed in, then try again.";
  }
}

function fillTitles() {
  scanPhase = "titles";
  beat();
  const button = document.getElementById("scan-control");
  button.disabled = true;
  button.dataset.state = "populate";
  button.textContent = "Populating...";
  populate();
}

function rowsIn(doc) {
  const saved = doc.querySelectorAll("#sc-saved-cart [data-itemid]");
  const all = saved.length ? [...saved]
    : [...doc.querySelectorAll("[data-itemid]")].filter(el => !el.closest("#sc-active-cart"));
  const rows = all.filter(el => el.matches(".sc-list-item"));
  return rows.length ? rows : all;
}

function collect(elements, position = 0) {
  const added = [];
  const before = scannedItems.size;
  for (const [i, el] of elements.entries()) {
    const id = el.dataset.itemid;
    if (!id || scannedItems.has(id)) continue;
    const row = readCartRow(el);
    if (row) row.pos = position + i;
    scannedItems.set(id, row);
    if (row) added.push(row);
  }

  const count = scannedItems.size;
  if (count === before) return 0;
  growth.push([Date.now(), count]);
  report?.batches.push([Date.now() - scanBegan, count]);
  if (report?.batches.length > 3) document.getElementById("copy-report").style.display = "";
  saveScanRows();
  showFoundItems(added);
  saveItems();
  return count - before;
}

function showFoundItems(rows) {
  for (const row of rows) {
    const known = savedItems.get(row.key);
    const title = row.title || (known?.exact && known.title);
    if (title) savedItems.set(row.key, buildItem(row, known, title, true));
  }
  refreshList();
}

function setProgress(count, target) {
  const bar = document.getElementById("progress-bar");
  bar.classList.toggle("unknown-total", !target);
  bar.style.width = target ? Math.min(100, Math.round(count / target * 100)) + "%" : "0%";
}

function timeLeft() {
  const now = Date.now();
  const recent = growth.filter(([time]) => now - time < 15000);
  const [firstTime, firstCount] = (recent.length > 2 ? recent : growth.slice(-3))[0] || [now, 0];
  const found = scannedItems.size - firstCount;
  if (!scanTarget || found <= 0 || now - firstTime < 3000) return "";
  const seconds = (scanTarget - scannedItems.size) * (now - firstTime) / found / 1000;
  if (seconds < 5) return ", almost done";
  if (seconds < 60) return `, about ${Math.ceil(seconds / 10) * 10} sec left`;
  return `, about ${Math.ceil(seconds / 60)} min left`;
}

function showScanStatus(rowsSeen) {
  const count = scannedItems.size;
  const status = document.getElementById("scan-status");
  setProgress(count, scanTarget);
  if (document.hidden && directState !== "running") status.textContent = `Paused at ${count} while this tab is hidden`;
  else if (!growth.length && rowsSeen < count) status.textContent = `Catching up to where you left off (${count} found)...`;
  else if (checkingAgain) status.textContent = `${count} of ${scanTarget} items, checking for missed ones...`;
  else status.textContent = `${count}${scanTarget ? ` of ${scanTarget}` : ""} items${timeLeft()}`;
}

async function openCartFrame() {
  const frame = document.createElement("iframe");
  frame.id = "scan-frame";
  frame.setAttribute("sandbox", "allow-same-origin allow-scripts");
  frame.inert = true;
  frame.style.width = FRAME_WIDTH + "px";
  frame.style.height = FRAME_HEIGHT + "px";
  frame.style.transform = `scale(${Math.min(window.innerHeight / FRAME_HEIGHT, window.innerWidth / FRAME_WIDTH)})`;
  frame.src = CART_URL;
  document.body.appendChild(frame);

  const started = Date.now();
  while (frame.isConnected && Date.now() - started < FRAME_TIMEOUT_MS) {
    await new Promise(resolve => setTimeout(resolve, 100));
    const doc = frame.contentDocument;
    if (!doc) break;
    if (doc.readyState !== "loading" && doc.querySelector("[data-itemid]")) return frame.contentWindow;
    if (doc.readyState === "complete" && doc.URL !== "about:blank" && Date.now() - started > 8000) break;
  }
  frame.remove();
  return null;
}

function blinkFrame() {
  const frame = document.getElementById("scan-frame");
  if (!frame) return;
  frame.style.translate = "-300vw 0";
  setTimeout(() => { frame.style.translate = ""; }, 80);
}

async function scanCart() {
  const run = scanRunId;
  growth = [];
  report = null;
  scanBegan = Date.now();
  countAtBegin = scannedItems.size;
  document.getElementById("scan-status").textContent = scannedItems.size
    ? `Picking up where you left off (${scannedItems.size} found)...` : "Opening your cart in the background...";
  setProgress(scannedItems.size, scanTarget || 1);

  const frameView = await openCartFrame();
  if (run !== scanRunId || scanPhase !== "items") return;
  checkingAgain = false;
  useView(frameView || window, frameView ? "hidden copy" : "visible page");

  let lastGrowth = Date.now();
  let lastNudge = 0;
  let rowsSeen = 0;
  let step = 0;
  let marching = false;
  let positions = frameView ? ["bottom", "center", "start"] : ["center", "start", "bottom"];
  let placedAt = null;

  scanInterval = setInterval(() => {
    if (!connected()) return;
    const items = rowsIn(scanView.document);
    const added = collect(items);
    if (added || items.length > rowsSeen) {
      rowsSeen = Math.max(rowsSeen, items.length);
      lastGrowth = Date.now();
    }
    showScanStatus(rowsSeen);

    const foundAll = scanTarget > 0 && scannedItems.size >= scanTarget;
    if (foundAll) return finishScan(true);

    if (directState === "running") {
      lastGrowth = Date.now();
      return;
    }

    if (document.hidden) {
      lastGrowth = Date.now();
      return;
    }
    const quiet = Date.now() - lastGrowth > QUIET_MS;
    const root = scanView.document.documentElement;
    const atBottom = scanView.innerHeight + scanView.scrollY >= root.scrollHeight - 5;
    if (marching && atBottom && quiet) {
      if (report) report.usedSlowPass = true;
      return finishScan(false);
    }

    if (scanView === window && Date.now() - userScrolledAt < USER_SCROLL_PAUSE_MS) {
      lastGrowth = Date.now();
      placedAt = null;
      return;
    }

    if (marching) {
      if (step++ % 2) scanView.scrollBy({ top: scanView.innerHeight * 0.9, behavior: "instant" });
      return;
    }

    if (quiet) {
      if (positions.length > 1) {
        positions.shift();
        lastGrowth = Date.now();
        placedAt = null;
      } else if (scanView !== window && report.batches.length < 2 && rowsIn(document).length) {
        document.getElementById("scan-frame").remove();
        useView(window, "visible page, after the hidden copy stalled");
        rowsSeen = 0;
        positions = ["center", "start", "bottom"];
        placedAt = null;
        lastGrowth = Date.now();
        return;
      } else {
        marching = true;
        lastGrowth = Date.now();
        items[0]?.scrollIntoView({ block: "start", behavior: "instant" });
        return;
      }
    }

    const last = items[items.length - 1];
    if (last !== placedAt) {
      placedAt = last;
      lastNudge = Date.now();
      if (positions[0] === "bottom" || !last) scanView.scrollTo({ top: root.scrollHeight, behavior: "instant" });
      else last.scrollIntoView({ block: positions[0], behavior: "instant" });
      scanView.dispatchEvent(new Event("scroll"));
      blinkFrame();
      report.position = positions[0];
    } else if (Date.now() - lastNudge > NUDGE_MS) {
      lastNudge = Date.now();
      scanView.scrollBy({ top: step++ % 2 ? 1 : -1, behavior: "instant" });
      scanView.dispatchEvent(new Event("scroll"));
      blinkFrame();
    }
  }, SCAN_STEP_MS);
}

function useView(view, name) {
  scanView = view;
  const total = view.document.querySelector("[data-saved-item-quantity]")?.dataset.savedItemQuantity;
  scanTarget = parseInt(total || "0") || scanTarget;
  startReport(name);
  listenForDirect(view.document);
  sendToBackground({ action: "startRecorder" }).then(() => {
    view.document.dispatchEvent(new CustomEvent("save-sort-hello"));
  });
}

function listenForDirect(doc) {
  let restarted = false;
  let rowsLoaded = 0;
  const start = skipRows => {
    directState = "running";
    rowsLoaded ||= new Set(rowsIn(doc).map(el => el.dataset.itemid)).size;
    doc.dispatchEvent(new CustomEvent("save-sort-start", {
      detail: JSON.stringify({ rowsLoaded, skipRows, target: scanTarget })
    }));
  };
  const current = () => scanning && scanPhase === "items" && scanView.document === doc;

  doc.addEventListener("save-sort-ready", () => {
    if (current() && directState === "learning") start(scannedItems.size);
  });

  doc.addEventListener("save-sort-rows", (e) => {
    if (!current()) return;
    const { html, position } = JSON.parse(e.detail);
    collect(html.flatMap(part => rowsIn(new DOMParser().parseFromString(part, "text/html"))), position);
  });

  doc.addEventListener("save-sort-done", (e) => {
    if (!current() || directState !== "running") return;
    const { reason, skipped, times } = JSON.parse(e.detail);
    report.direct = [...(report.direct || []), { reason, times }];
    if (scanTarget && scannedItems.size >= scanTarget) return;
    if (skipped && !restarted) {
      restarted = true;
      start(0);
    } else if (checkingAgain) {
      finishScan(reason === "end" && scanTarget - scannedItems.size <= MOST_MISCOUNTED);
    } else if (reason === "end" && scannedItems.size > scanTarget * 0.9) {
      if (readEverythingKnown()) return finishScan(true);
      checkingAgain = true;
      start(0);
    } else {
      directState = "ended";
    }
  });
}

let report = null;

function startReport(scanned) {
  report = { scanned, batches: report?.batches || [], requests: [] };
  scanView.document.addEventListener("save-sort-request", (e) => {
    if (report && report.requests.length < 2) report.requests.push(JSON.parse(e.detail));
  });
  scanView.document.addEventListener("save-sort-learned", (e) => {
    if (report) report.learned = JSON.parse(e.detail);
  });
}

function describePage() {
  const rows = rowsIn(scanView.document);
  const read = rows.map(readCartRow).filter(Boolean);
  return {
    rows: rows.length,
    titles: read.filter(row => row.title).length,
    prices: read.filter(row => row.price).length
  };
}

function formatMs(ms) {
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} sec`;
  return `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} sec`;
}

function columns(rows) {
  const width = Math.max(...rows.map(([left]) => left.length));
  return rows.map(([left, right]) => `  ${left.padStart(width)}   ${right}`);
}

function writeReport() {
  const number = value => value.toLocaleString("en-US");
  const plural = (count, word) => `${number(count)} ${word}${count === 1 ? "" : "s"}`;
  const { batches } = report;
  const count = scannedItems.size;
  const read = count - countAtBegin;
  const ms = report.itemsMs || Date.now() - scanBegan;
  const items = [...savedItems.values()];
  const valid = [...scannedItems.values()].filter(Boolean);
  const twice = valid.length - new Set(valid.map(row => row.key)).size;

  const result = !report.itemsMs ? "Still scanning" : scanComplete ? "Complete" : scanStopped ? "Stopped early" : "Ended early";
  const lines = [
    "SAVE FOR LATER SCAN REPORT",
    `Version ${chrome.runtime.getManifest().version}, ${new Date(scanBegan).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`,
    "",
    `Result:       ${result}, ${number(count)}${scanTarget && !(scanComplete && count < scanTarget) ? ` of ${number(scanTarget)}` : ""} items${scanComplete && count < scanTarget ? ` (Amazon's count said ${number(scanTarget)})` : ""}`,
    `Time:         ${formatMs(ms)}`,
    `Speed:        ${(read / (ms / 1000)).toFixed(1)} items per second`,
    `Your list:    ${plural(items.length, "product")}${twice ? `, ${plural(twice, "duplicate")} found, ${duplicatesRemoved} removed` : ""}`,
    `Unavailable:  ${number(items.filter(item => item.unavailable).length)}`,
    `Price drops:  ${number(items.filter(isPriceDrop).length)}`
  ];
  if (countAtBegin) lines.push("", `This scan was picked up at ${plural(countAtBegin, "item")}. Times are for the part after that.`);

  const milestones = [1, 10, 100, 1000, 10000, 100000].filter(goal => goal <= read);
  if (read && !milestones.includes(read)) milestones.push(read);
  if (milestones.length) {
    lines.push("", "TIME TO READ", ...columns(milestones.map(goal =>
      [plural(goal, "item"), formatMs(batches.find(([, total]) => total - countAtBegin >= goal)?.[0] ?? ms)])));
  }

  const stalls = batches.map(([time], i) => ({
    wait: time - (batches[i - 1]?.[0] ?? 0),
    where: i ? `after ${plural(batches[i - 1][1], "item")}` : "opening your cart"
  })).sort((a, b) => b.wait - a.wait).slice(0, 5);
  if (stalls.length) {
    lines.push("", "LONGEST STALLS", ...columns(stalls.map(({ wait, where }) => [`${number(wait)} ms`, where])));
  }

  const page = report.page || describePage();
  const how = directState === "running" ? "asked Amazon for each page directly" : "scrolled the cart";
  lines.push("", "DETAILS",
    `  Method:     ${how} (${report.scanned})`,
    `  Cart page:  ${page.rows} rows seen, ${page.titles} with a title, ${page.prices} with a price`);
  if (checkingAgain) lines.push("  Checked:    twice, the first read came up short");
  if (trendingNote) lines.push(`  Trending:   ${trendingNote}`);
  if (report.learned) lines.push(`  Request:    ${[report.learned.status, ...(report.learned.changing || [])].join(", ")}`);
  for (const { reason } of report.direct || []) if (reason !== "end") lines.push(`  Problem:    ${reason}`);

  if (directState !== "running") {
    for (const request of report.requests) {
      lines.push("", `  ${request.method} ${request.path} (${request.status}, ${plural(request.rowsInReply, "row")})`);
      const sent = Array.isArray(request.body) ? request.body : request.body ? [JSON.stringify(request.body)] : [];
      for (const field of [...request.query, ...sent]) lines.push(`    ${field}`);
    }
  }
  return lines.join("\n");
}

function writeDeletes() {
  if (!deleteLog.length) return [];
  return ["", `DELETES (version ${chrome.runtime.getManifest().version})`, ...deleteLog.flatMap(({ result, ms, status, path, fields, rowRemoved, controls }) => [
    `  ${result}${ms ? ` in ${formatMs(ms)}` : ""}${status ? `, status ${status}` : ""}${rowRemoved === false ? ", row still shown" : ""}`,
    ...(result === "deleted" ? [] : [path && `    ${path}`, ...(fields || []).map(field => `    ${field}`), ...(controls || []).map(text => `    ${text}`)].filter(Boolean))
  ])];
}

function copyReport() {
  if (!connected()) return;
  const button = document.getElementById("copy-report");
  navigator.clipboard.writeText(["```", report && writeReport(), ...writeDeletes(), "```"].filter(line => line !== null).join("\n")).then(
    () => { button.textContent = "Copied!"; },
    () => { button.textContent = "Could not copy, click again"; }
  );
  setTimeout(() => { button.textContent = "Copy scan report"; }, 3000);
}

if (document.readyState === "complete") {
  createSidebar();
} else {
  window.addEventListener("load", createSidebar);
}
