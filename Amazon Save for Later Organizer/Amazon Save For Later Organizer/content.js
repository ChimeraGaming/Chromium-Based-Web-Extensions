const MAX_OPEN_TABS = 4;

let cutOff = false;
function connected() {
  if (!cutOff && !chrome.runtime?.id) {
    cutOff = true;
    stopForGood();
  }
  return !cutOff;
}

const store = {
  get: key => connected() ? chrome.storage.local.get(key).catch(() => ({})) : Promise.resolve({}),
  set: values => connected() ? chrome.storage.local.set(values).catch(() => {}) : Promise.resolve(),
  remove: key => connected() ? chrome.storage.local.remove(key).catch(() => {}) : Promise.resolve()
};

function sendToBackground(message) {
  return connected() ? chrome.runtime.sendMessage(message).catch(() => null) : Promise.resolve(null);
}

let savedItems = new Map();

const openGroups = new Set();

function createSidebar() {
  if (document.getElementById('save-sort-sidebar')) return;
  if (!connected()) return;

  const bar = document.createElement('div');
  bar.id = 'save-sort-sidebar';
  bar.innerHTML = `
    <h2>📂 Save for Later <span id="sidebar-version">v${chrome.runtime.getManifest().version}</span></h2>
    <div id="scan-status">No items yet. Start a scan.</div>
    <div id="last-scan"></div>
    <div id="list-notes"></div>
    <div id="lookup-status"></div>
    <div id="progress-bar-container"><div id="progress-bar"></div></div>
    <input type="text" id="sidebar-search" placeholder="Search saved items...">
    <div id="search-note"></div>
    <select id="sidebar-filter">
      <option value="all">All items</option>
      <option value="drops">Price drops</option>
      <option value="unavailable">Unavailable</option>
      <option value="copies">Saved twice</option>
      <option value="moved">Moved to new folders</option>
    </select>
    <button id="scan-control">Start Scan</button>
    <div id="category-list"></div>
    <div id="list-actions">
      <button id="export-csv">Export CSV</button>
      <button id="clear-list">Clear list</button>
    </div>
    <button id="copy-report" style="display: none">Copy scan report</button>
    <button id="trending-open">Need retail therapy? Click here to see what's trending</button>
    <datalist id="category-options"></datalist>
  `;
  document.body.appendChild(bar);

  const scanButton = document.getElementById('scan-control');
  scanButton.dataset.state = "start";

  scanButton.addEventListener('click', () => {
    const state = scanButton.dataset.state;

    if (state === "deleting") {
      deleteStopped = true;
      scanButton.disabled = true;
      scanButton.textContent = "Stopping...";
    } else if (state === "running") {
      scanStopped = true;
      finishScan(false);
    } else {
      startScan();
    }
  });

  const searchInput = document.getElementById("sidebar-search");
  searchInput.addEventListener("input", applySearch);
  document.getElementById("sidebar-filter").addEventListener("change", applySearch);

  document.getElementById("export-csv").addEventListener("click", exportCsv);
  document.getElementById("copy-report").addEventListener("click", copyReport);
  const clearButton = document.getElementById("clear-list");
  clearButton.addEventListener("blur", () => { clearButton.textContent = "Clear list"; });
  clearButton.addEventListener("click", () => {
    if (clearButton.textContent === "Clear list") {
      clearButton.textContent = "Really clear?";
      return;
    }
    clearButton.textContent = "Clear list";
    savedItems = new Map();
    itemTypes = {};
    store.remove("lastScan");
    store.remove("itemTypes");
    store.remove("sorting");
    sorting = null;
    saveItems();
    renderList();
    document.getElementById("scan-status").textContent = "No items yet. Start a scan.";
  });

  let restored = false;
  const wake = async () => {
    if (document.hidden || !connected()) return;
    if (!scanning && !deleteWorking) await restoreItems();
    if (!restored) {
      restored = true;
      watchInterval = setInterval(watchScan, 2000);
      offerUpdate();
    }
    watchScan();
    lookUpTypes();
  };
  document.addEventListener("visibilitychange", wake);
  wake();

  document.getElementById("trending-open").addEventListener("click", openTrending);

  makeMovable(bar);

  // Toggle Button
  const toggleBtn = document.createElement("div");
  toggleBtn.id = "sidebar-toggle-button";
  toggleBtn.innerHTML = "❌";
  toggleBtn.title = `Save for Later Organizer v${chrome.runtime.getManifest().version}`;
  document.body.appendChild(toggleBtn);

  toggleBtn.addEventListener("click", () => {
    const sidebar = document.getElementById("save-sort-sidebar");
    const isHidden = sidebar.style.display === "none";
    sidebar.style.display = isHidden ? "flex" : "none";
    toggleBtn.innerHTML = isHidden ? "❌" : "🗂️";
    keepInWindow(sidebar);
    localStorage.setItem("sidebar-visible", isHidden);
  });

  const lastVisible = localStorage.getItem("sidebar-visible");
  if (lastVisible === "false") {
    bar.style.display = "none";
    toggleBtn.innerHTML = "🗂️";
  }
}

const REMIND_AFTER_MS = 24 * 60 * 60 * 1000;

async function offerUpdate() {
  const update = await sendToBackground({ action: "checkUpdate" });
  if (!update || document.getElementById("update-popup")) return;
  const { updateLater } = await store.get("updateLater");
  if (updateLater?.version === update.version && Date.now() < updateLater.until) return;

  const popup = document.createElement("div");
  popup.id = "update-popup";
  popup.setAttribute("role", "status");
  const text = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = "Update available";
  const detail = document.createElement("span");
  detail.textContent = `Version ${update.version} is out. You have ${chrome.runtime.getManifest().version}.`;
  text.append(title, detail);

  const get = document.createElement("a");
  get.href = update.url;
  get.target = "_blank";
  get.rel = "noopener";
  get.textContent = "Get the update";
  const later = document.createElement("button");
  later.textContent = "Later";
  later.addEventListener("click", () => {
    store.set({ updateLater: { version: update.version, until: Date.now() + REMIND_AFTER_MS } });
    closeUpdate();
  });
  popup.append(text, get, later);
  document.querySelector("#save-sort-sidebar h2").after(popup);
  document.getElementById("sidebar-toggle-button").classList.add("has-update");
}

function closeUpdate() {
  document.getElementById("update-popup")?.remove();
  document.getElementById("sidebar-toggle-button")?.classList.remove("has-update");
}

async function restoreItems() {
  const stored = await store.get(["savedItems", "lastScan", "scanBeat", "itemTypes", "sorting"]);
  itemTypes = stored.itemTypes || {};
  const beat = stored.savedItems?.length && stored.scanBeat;
  const time = beat && (beat.time || beat.started);
  showLastScan(stored.lastScan || (time ? { time, complete: true } : null));
  if (scanning || deleteWorking || !stored.savedItems) return;
  savedItems = new Map(stored.savedItems);
  sorting = stored.sorting || null;
  if (sorting?.version !== chrome.runtime.getManifest().version) noteSorting(true);
  refreshList();
  if (!scanning) document.getElementById("scan-status").textContent = `✅ ${savedItems.size} saved items`;
}

function showLastScan(scan) {
  const line = document.getElementById("last-scan");
  line.textContent = scan ? "Last scanned " +
    new Date(scan.time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) +
    (scan.complete ? "" : ` (partial, ${scan.count}${scan.target ? ` of ${scan.target}` : ""})`) : "";
}

function saveItems() {
  store.set({ savedItems: [...savedItems] });
}

chrome.storage.onChanged.addListener((changes) => {
  if (!document.getElementById("category-list")) return;
  if (changes.updateLater?.newValue) closeUpdate();
  if (changes.lastScan) showLastScan(changes.lastScan.newValue);
  if (changes.sorting) {
    sorting = changes.sorting.newValue || null;
    if (!scanning && !document.hidden) refreshList();
  }
  if (changes.itemTypes && !lookingUp) {
    itemTypes = changes.itemTypes.newValue || {};
    if (!document.hidden) refreshList();
  }
  if (changes.categoryEdit?.newValue) {
    const { key, category } = changes.categoryEdit.newValue;
    const item = savedItems.get(key);
    if (item) setCategory(item, category);
    if (scanning) refreshList();
  }
  if (changes.savedItems && !scanning && !document.hidden) {
    savedItems = new Map(changes.savedItems.newValue || []);
    refreshList();
  }
});

function setCategory(item, category) {
  if (category) item.category = category;
  else delete item.category;
}

const BOOK_FORMAT = /^(?:format:?\s*)?(?:mass market paperback|paperback|hardcover|board book|library binding|spiral-bound|kindle edition|audio cd)$/i;

function readCartRow(el) {
  const link = el.querySelector('a[href*="/dp/"], a[href*="/gp/product/"]');
  const asin = el.dataset.asin || link?.href.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1];
  if (!asin && !link) return null;

  const shown = el.querySelector(".a-truncate-full")?.textContent.trim() || "";
  const title = (/(\u2026|\.\.\.)$/.test(shown) ? "" : shown) || el.dataset.producttitle?.trim() || "";
  const availability = el.querySelector(".sc-product-availability");
  const wording = availability ? availability.textContent : "outofstock" in el.dataset ? "" : el.innerText.replace(shown, "");
  return {
    key: asin || link.href,
    url: asin ? `https://www.amazon.com/dp/${asin}` : link.href,
    title,
    price: readPrice(el),
    book: [...el.querySelectorAll("span, div, li, p")].some(part => !part.firstElementChild && BOOK_FORMAT.test(part.textContent.trim())),
    unavailable: el.dataset.outofstock === "1" || /unavailable|out of stock/i.test(wording)
  };
}

function readPrice(el) {
  const text = el.querySelector(".sc-product-price, .a-price .a-offscreen")?.textContent ||
    (el.dataset.price ? "$" + el.dataset.price : "");
  const match = text.match(/([^\d\s.,]*)\s*(\d[\d,]*(?:\.\d+)?)/);
  const amount = match ? parseFloat(match[2].replace(/,/g, "")) : 0;
  return amount ? { amount, symbol: match[1] } : null;
}

function buildItem(row, known, title, exact) {
  const item = { title, url: row.url, exact, unavailable: row.unavailable };
  if (known?.category) item.category = known.category;
  if (row.book) item.book = true;
  if (row.pos !== undefined) item.pos = row.pos;

  item.price = row.price || known?.price || null;
  const changed = row.price && known?.price && row.price.amount !== known.price.amount;
  item.was = changed ? known.price : known?.was || null;
  return item;
}

function isPriceDrop({ price, was }) {
  return Boolean(price && was && price.symbol === was.symbol && price.amount < was.amount);
}

function formatPrice({ amount, symbol }) {
  return `${symbol}${symbol.length > 1 ? " " : ""}${amount.toFixed(2)}`;
}

let duplicatesRemoved = 0;

async function populate() {
  const run = scanRunId;
  const previous = savedItems;
  const rows = new Map();
  const copies = new Map();
  let failed = 0;

  for (const row of scannedItems.values()) {
    if (row) {
      rows.set(row.key, row);
      copies.set(row.key, (copies.get(row.key) || 0) + 1);
    } else failed++;
  }

  savedItems = scanComplete ? new Map() : new Map(previous);
  const queue = [];

  for (const row of rows.values()) {
    const known = previous.get(row.key);
    if (row.title) {
      savedItems.set(row.key, buildItem(row, known, row.title, true));
    } else if (known?.exact) {
      savedItems.set(row.key, buildItem(row, known, known.title, true));
    } else {
      queue.push(row);
    }
  }
  renderList();

  const total = rows.size;
  let done = total - queue.length;
  const status = document.getElementById("scan-status");
  const showProgress = () => {
    document.getElementById("progress-bar").style.width = Math.round((done / (total || 1)) * 100) + "%";
    status.textContent = `Populating ${done}/${total}`;
  };
  showProgress();

  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const result = await sendToBackground({ action: "scrapeTab", url: row.url });

      if (run !== scanRunId) return;
      if (result) {
        const known = savedItems.get(row.key) || previous.get(row.key);
        const item = buildItem(row, known, result.title, result.exact);
        savedItems.set(row.key, item);
        refreshList();
        saveItems();
      } else {
        failed++;
        const known = previous.get(row.key);
        if (known) savedItems.set(row.key, known);
      }
      done++;
      showProgress();
    }
  };
  await Promise.all(Array.from({ length: MAX_OPEN_TABS }, worker));
  if (run !== scanRunId) return;

  for (const [key, count] of copies) {
    const item = savedItems.get(key);
    if (item && count > 1) item.copies = count;
  }
  saveItems();
  noteSorting(true);
  refreshList();
  endScan();
  const missing = scanComplete ? 0 : scanTarget - scannedItems.size;
  store.set({ lastScan: { time: Date.now(), complete: scanComplete, count: scannedItems.size, target: scanTarget } });
  const drops = [...savedItems.values()].filter(isPriceDrop).length;
  const found = scannedItems.size;
  const duplicates = [...copies].filter(([key, count]) => count > 1 && savedItems.has(key));
  const extra = duplicates.reduce((sum, [, count]) => sum + count - 1, 0);
  const describe = (removed, problem) => {
    status.textContent = (scanStopped ? `Stopped. ${savedItems.size} items in your list` : `✅ Found ${found}, saved ${savedItems.size}`) +
      (removed ? `, removed ${removed} duplicate${removed === 1 ? "" : "s"}` : "") +
      (drops ? `, ${drops} with a price drop` : "") +
      (failed ? ` (${failed} could not be read)` : "") +
      (missing > 0 ? `. This scan read ${found} of ${scanTarget}.` : "") +
      (problem ? `. ${problem}` : "");
  };
  describe(0);
  if (scanComplete && extra) {
    duplicatesRemoved = await requestDelete(duplicates.map(([key]) => key), true);
    if (!connected() || run !== scanRunId) return;
    const left = extra - duplicatesRemoved;
    describe(duplicatesRemoved, left ? `${left} duplicate${left === 1 ? "" : "s"} could not be removed` : "");
  }
  lookUpTypes();
}

function exportCsv() {
  const cell = value => {
    const text = /^[=+\-@]/.test(value) ? "'" + value : value;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [["Category", "Subcategory", "Title", "Price", "Previous price", "Available", "Link", "Size"]];
  for (const [item, [category, ...rest]] of placeItems([...savedItems.values()])) {
    rows.push([
      category,
      rest.join(" > "),
      item.title,
      item.price ? formatPrice(item.price) : "",
      item.was ? formatPrice(item.was) : "",
      item.unavailable ? "No" : "Yes",
      item.url,
      sizeIn(item, category, rest[0])
    ]);
  }

  const csv = "\ufeff" + rows.map(row => row.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "amazon-saved-items.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

let sorting = null;

function foldersOf(paths) {
  const folders = new Set();
  for (const path of new Set(paths)) {
    const names = path.split(" > ");
    names.forEach((_, i) => folders.add(names.slice(0, i + 1).join(" > ")));
  }
  return folders;
}

const isMain = folder => !folder.includes(" > ");

function noteSorting(fresh) {
  if (!savedItems.size) return;
  const keys = new Map([...savedItems].map(([key, item]) => [item, key]));
  const before = sorting?.paths || {};
  const oldFolders = foldersOf(Object.values(before));
  const paths = {};
  const moved = new Set(fresh ? [] : sorting?.moved);
  const folders = new Set(fresh ? [] : sorting?.folders);
  for (const { item, path } of arrangeItems([...savedItems.values()])) {
    const key = keys.get(item);
    const name = path.join(" > ");
    paths[key] = name;
    if (!before[key] || before[key] === name || item.category || Boolean(item.unavailable) !== before[key].startsWith(GONE_GROUP)) continue;
    moved.add(key);
  }
  const nowFolders = foldersOf(Object.values(paths));
  if (oldFolders.size) for (const name of nowFolders) if (!oldFolders.has(name)) folders.add(name);
  sorting = {
    version: chrome.runtime.getManifest().version,
    paths,
    moved: [...moved].filter(key => paths[key]),
    folders: [...folders].filter(name => nowFolders.has(name))
  };
  store.set({ sorting });
}

function showNotes(entries) {
  const notes = document.getElementById("list-notes");
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const twice = [...savedItems.values()].reduce((sum, item) => sum + (item.copies || 1) - 1, 0);
  const moved = sorting?.moved.length || 0;
  const newMain = sorting?.folders.filter(isMain).length || 0;
  const newSub = (sorting?.folders.length || 0) - newMain;
  const filter = document.getElementById("sidebar-filter");
  const parts = [];
  const link = (value, text, title) => {
    const button = document.createElement("button");
    button.dataset.filter = value;
    button.textContent = text;
    button.title = title;
    button.addEventListener("click", () => {
      filter.value = filter.value === value ? "all" : value;
      document.getElementById("sidebar-search").value = "";
      applySearch();
      document.getElementById("category-list").scrollTop = 0;
    });
    parts.push(button);
  };
  if (twice) link("copies", `${twice} saved twice`, "Show the items saved more than once");
  if (entries.length) {
    const total = document.createElement("span");
    const folders = [...foldersOf(entries.map(({ path }) => path.join(" > ")))];
    const main = folders.filter(isMain).length;
    total.textContent = `Sorted into ${count(main, "main folder")} and ${count(folders.length - main, "subfolder")}`;
    parts.push(total);
  }
  const changes = [newMain && count(newMain, "new folder"), newSub && count(newSub, "new subfolder")].filter(Boolean).join(", ");
  if (changes || moved) link("moved", changes || `${count(moved, "item")} moved`, "Show the items in new folders");
  notes.replaceChildren(...parts);
  filter.querySelector('[value="copies"]').hidden = !twice;
  filter.querySelector('[value="moved"]').hidden = !changes && !moved;
  if (filter.selectedOptions[0]?.hidden) filter.value = "all";
}

function isFiltering() {
  return Boolean(document.getElementById("sidebar-search").value.trim()) ||
    document.getElementById("sidebar-filter").value !== "all";
}

function searchText(item) {
  const parts = [...item.querySelectorAll("a, .item-body span")].map(el => el.textContent);
  return [item.dataset.path, ...parts].join(" ").toLowerCase();
}

function applySearch() {
  const term = document.getElementById("sidebar-search").value;
  const filter = document.getElementById("sidebar-filter").value;
  const filtering = isFiltering();
  const matches = new Map();
  document.querySelectorAll("#list-notes button").forEach(button => button.classList.toggle("active", button.dataset.filter === filter));

  const lines = [...document.querySelectorAll(".item-line")];
  const allowed = lines.filter(item => filter === "all" || item.classList.contains(filter));
  const { found, close } = searchItems(term, allowed.map(searchText));
  const shown = new Set(allowed.filter((_, i) => found.has(i)));
  document.getElementById("search-note").textContent = !term.trim() || !lines.length ? ""
    : !shown.size ? "Nothing found. Try another word."
    : close ? "No exact match. Showing the closest ones." : "";

  lines.forEach(item => {
    const match = shown.has(item);
    item.style.display = match ? "" : "none";
    if (!match) return;
    for (let g = item.closest(".category-group"); g; g = g.parentElement.closest(".category-group")) {
      matches.set(g, (matches.get(g) || 0) + 1);
    }
  });

  document.querySelectorAll(".category-group").forEach(group => {
    const count = matches.get(group) || 0;
    group.style.display = count ? "" : "none";
    group.querySelector(".group-count").textContent = count;
    group.open = filtering || openGroups.has(group.dataset.path);
  });
}

function createGroup(name, path) {
  const group = document.createElement("details");
  group.className = "category-group";
  group.dataset.path = path;

  const summary = document.createElement("summary");
  const label = document.createElement("span");
  label.className = "group-name";
  label.textContent = name;
  const count = document.createElement("span");
  count.className = "group-count";
  summary.append(label);
  if (path.includes(" > ")) summary.append(createGroupDelete(group));
  summary.append(count);
  group.appendChild(summary);

  group.addEventListener("toggle", () => {
    if (!group.isConnected || isFiltering()) return;
    if (group.open) openGroups.add(path);
    else openGroups.delete(path);
  });
  return group;
}

function createGroupDelete(group) {
  const button = document.createElement("button");
  button.className = "group-delete";
  const reset = () => {
    button.textContent = "Delete all";
    button.classList.remove("confirm");
    if (listStale) setTimeout(refreshList, 300);
  };
  let keys = [];
  button.textContent = "Delete all";
  button.title = "Delete everything in this subfolder from Amazon";
  button.addEventListener("blur", reset);
  button.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (button.classList.contains("confirm")) {
      const chosen = keys;
      reset();
      return requestDelete(chosen);
    }
    keys = [...group.querySelectorAll(".item-line")].filter(li => li.style.display !== "none").map(li => li.dataset.key);
    button.classList.add("confirm");
    button.textContent = `Delete all ${keys.length}?`;
    button.focus();
  });
  return button;
}

const { compare: byName } = new Intl.Collator("en", { numeric: true, sensitivity: "base", ignorePunctuation: true });

const GONE_GROUP = "Discontinued or No Longer Available";

function byGroupName(a, b) {
  const rank = name => name === GONE_GROUP ? -1 : name === "Uncategorized" ? 1 : 0;
  const sizes = [sizeRank(a), sizeRank(b)];
  if (sizes[0] !== null && sizes[1] !== null) return sizes[0] - sizes[1] || byName(a, b);
  return rank(a) - rank(b) || byName(a, b);
}

function arrangeItems(items) {
  return [
    ...[...placeItems(items.filter(item => item.unavailable))].map(([item, path]) => ({ item, path: [GONE_GROUP, ...path.slice(0, 2)] })),
    ...[...placeItems(items.filter(item => !item.unavailable))].map(([item, path]) => ({ item, path }))
  ];
}

function movedItems(entries) {
  const moved = new Set(sorting?.moved.map(key => savedItems.get(key)));
  const folders = new Set(sorting?.folders);
  for (const { item, path } of entries) {
    if (path.some((_, i) => folders.has(path.slice(0, i + 1).join(" > ")))) moved.add(item);
  }
  return moved;
}

function drawGroups(parent, entries, depth, moved) {
  const groups = groupBy(entries, ({ path }) => path[depth]);
  const sorted = [...groups].sort(([a], [b]) => byGroupName(a, b));

  for (const [name, list] of sorted) {
    const group = createGroup(name, list[0].path.slice(0, depth + 1).join(" > "));
    drawGroups(group, list, depth + 1, moved);
    parent.appendChild(group);
  }
  const rankOf = ({ item, path }) => {
    const size = itemSize(item, path);
    return size ? sizeRank(size) ?? 1000 : 1001;
  };
  const loose = entries.filter(({ path }) => path.length === depth).sort((a, b) => rankOf(a) - rankOf(b));
  for (const { item, path } of loose) parent.appendChild(createItem(item, path, moved.has(item)));
}

function itemSize(item, path) {
  const [category, subgroup] = path[0] === GONE_GROUP ? path.slice(1) : path;
  return sizeIn(item, category, subgroup);
}

function createItem(item, path, moved) {
  const li = document.createElement("li");
  li.className = "item-line";
  li.dataset.path = path.join(" > ");
  li.dataset.key = itemKeys.get(item);

  const body = document.createElement("div");
  body.className = "item-body";
  li.appendChild(body);

  const a = document.createElement("a");
  a.href = item.url;
  a.textContent = item.title;
  a.target = "_blank";
  a.title = item.title;
  body.appendChild(a);

  const label = (className, text) => {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    body.appendChild(span);
  };
  if (item.price) label("item-price", formatPrice(item.price));
  if (isPriceDrop(item)) {
    li.classList.add("drops");
    label("item-drop", `was ${formatPrice(item.was)}`);
  }
  if (item.unavailable) {
    li.classList.add("unavailable");
    label("item-unavailable", "Unavailable");
    const similar = document.createElement("a");
    similar.className = "item-similar";
    similar.href = similarSearch(item);
    similar.target = "_blank";
    similar.textContent = "Find similar";
    similar.title = "Search Amazon for something like this";
    body.appendChild(similar);
  }

  const size = itemSize(item, path);
  if (size) label("item-size", size);
  if (moved) li.classList.add("moved");
  if (item.copies > 1) {
    li.classList.add("copies");
    label("item-copies", item.copies === 2 ? "Saved twice" : `Saved ${item.copies} times`);
  }

  const edit = document.createElement("button");
  edit.className = "category-edit";
  edit.textContent = "✎";
  edit.title = "Change category";
  edit.addEventListener("click", () => editCategory(item, edit));
  body.appendChild(edit);
  body.appendChild(createDeleteButton(item));

  return li;
}

function keyOf(item) {
  return [...savedItems].find(([, saved]) => saved === item)?.[0];
}

function createDeleteButton(item) {
  const button = document.createElement("button");
  button.className = "item-delete";
  const waiting = isDeleting(itemKeys.get(item));
  button.disabled = waiting;
  button.textContent = waiting ? "Deleting..." : "🗑";
  button.title = "Delete from Amazon";
  if (waiting) return button;

  const reset = () => {
    button.textContent = "🗑";
    button.classList.remove("confirm");
    if (listStale) setTimeout(refreshList, 300);
  };
  button.addEventListener("blur", reset);
  button.addEventListener("click", () => {
    if (button.classList.contains("confirm")) {
      const key = keyOf(item);
      reset();
      return requestDelete([key]);
    }
    button.classList.add("confirm");
    button.textContent = item.copies > 1 ? `Delete all ${item.copies} from Amazon?` : "Delete from Amazon?";
    button.focus();
  });
  return button;
}

function editCategory(item, button) {
  const names = new Set();
  for (const [category, groups] of Object.entries(CATEGORIES)) {
    names.add(category);
    Object.keys(groups).filter(group => group !== "*").forEach(group => names.add(`${category} > ${group}`));
  }
  for (const path of placeItems([...savedItems.values()]).values()) {
    path.forEach((_, i) => names.add(path.slice(0, i + 1).join(" > ")));
  }
  document.getElementById("category-options").replaceChildren(
    ...[...names].map(name => new Option(name, name))
  );

  const input = document.createElement("input");
  input.className = "category-input";
  input.setAttribute("list", "category-options");
  input.placeholder = "Category > Subcategory";
  input.title = "Leave empty to sort this item automatically";
  button.replaceWith(input);
  input.focus();

  input.addEventListener("change", () => {
    if (!input.isConnected) return;
    const typed = input.value.split(">").map(s => s.trim()).filter(Boolean).join(" > ");
    const name = [...names].find(n => n.toLowerCase() === typed.toLowerCase()) || typed;
    setCategory(item, name);
    store.set({ categoryEdit: { key: keyOf(item), category: name, time: Date.now() } });
    saveItems();
    renderList();
  });
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && !input.value) input.dispatchEvent(new Event("change"));
    if (e.key === "Escape") { input.value = ""; input.blur(); }
  });
  input.addEventListener("blur", () => {
    if (input.isConnected && !input.value) renderList();
  });
}

let itemKeys = new Map();
let listStale = false;
function refreshList() {
  listStale = Boolean(document.activeElement?.matches(".category-input, .item-delete.confirm, .group-delete.confirm"));
  if (!listStale) renderList();
}

function renderList() {
  const list = document.getElementById("category-list");
  const scroll = list.scrollTop;
  const entries = arrangeItems([...savedItems.values()])
    .sort((a, b) => byName(a.item.title, b.item.title));
  const drawn = document.createDocumentFragment();
  itemKeys = new Map([...savedItems].map(([key, item]) => [item, key]));
  drawGroups(drawn, entries, 0, movedItems(entries));
  list.replaceChildren(drawn);
  showNotes(entries);
  applySearch();
  list.scrollTop = scroll;
  document.getElementById("list-actions").style.display = savedItems.size ? "" : "none";
}

const MIN_WIDTH = 240;
const MIN_HEIGHT = 440;

function placeSidebar(el, { left, top, width, height }) {
  Object.assign(el.style, { left: `${left}px`, top: `${top}px`, right: "auto", bottom: "auto" });
  if (width) el.style.width = `${width}px`;
  if (height) el.style.height = `${height}px`;
}

function keepInWindow(el) {
  if (!el.offsetWidth) return;
  const box = el.getBoundingClientRect();
  const left = Math.max(0, Math.min(box.left, window.innerWidth - box.width));
  const top = Math.max(0, Math.min(box.top, window.innerHeight - box.height));
  if (left !== box.left || top !== box.top) placeSidebar(el, { left, top });
}

function makeMovable(el) {
  const read = name => {
    try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
  };
  const size = read("sidebar-size");
  if (size) Object.assign(el.style, { width: size.width, height: size.height });
  const position = read("sidebar-position");
  if (position) Object.assign(el.style, { left: position.left, top: position.top, right: "auto", bottom: "auto" });
  keepInWindow(el);
  window.addEventListener("resize", () => keepInWindow(el));

  const follow = (target, e, move) => {
    if (e.button !== 0) return;
    e.preventDefault();
    document.activeElement?.blur();
    const startX = e.clientX;
    const startY = e.clientY;
    const box = el.getBoundingClientRect();
    target.setPointerCapture(e.pointerId);
    el.classList.add("moving");
    const onMove = ev => move(box, ev.clientX - startX, ev.clientY - startY);
    target.addEventListener("pointermove", onMove);
    target.addEventListener("lostpointercapture", () => {
      target.removeEventListener("pointermove", onMove);
      el.classList.remove("moving");
      const { left, top, width, height } = el.style;
      localStorage.setItem("sidebar-position", JSON.stringify({ left, top }));
      if (width) localStorage.setItem("sidebar-size", JSON.stringify({ width, height }));
    }, { once: true });
  };

  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("input, select, button, a, textarea, summary, .resize-handle")) return;
    const list = e.target.closest("#category-list");
    if (list && e.offsetX >= list.clientWidth && e.target === list) return;
    follow(el, e, (box, dx, dy) => placeSidebar(el, {
      left: Math.max(0, Math.min(box.left + dx, window.innerWidth - box.width)),
      top: Math.max(0, Math.min(box.top + dy, window.innerHeight - box.height))
    }));
  });

  for (const edges of ["n", "e", "s", "w", "ne", "nw", "se", "sw"]) {
    const handle = document.createElement("div");
    handle.className = `resize-handle resize-${edges}`;
    handle.addEventListener("pointerdown", (e) => follow(handle, e, (box, dx, dy) => {
      let { left, top, right, bottom } = box;
      if (edges.includes("w")) left = Math.min(Math.max(0, left + dx), right - MIN_WIDTH);
      if (edges.includes("e")) right = Math.max(Math.min(window.innerWidth, right + dx), left + MIN_WIDTH);
      if (edges.includes("n")) top = Math.min(Math.max(0, top + dy), bottom - MIN_HEIGHT);
      if (edges.includes("s")) bottom = Math.max(Math.min(window.innerHeight, bottom + dy), top + MIN_HEIGHT);
      placeSidebar(el, { left, top, width: right - left, height: bottom - top });
    }));
    el.appendChild(handle);
  }
}
