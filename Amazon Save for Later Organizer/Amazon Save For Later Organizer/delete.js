const DELETE_WAIT_MS = 15000;
const DELETE_FRAME_IDLE_MS = 60000;

const deleting = new Map();
const deleteLog = [];
let deleteView = null;
let deleteRows = new Map();
let deletedIds = new Set();
let deleteTotal = 0;
let deleteIdle = null;
let deleteWorking = false;
let deleteStopped = false;

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function closeDeleteView() {
  clearTimeout(deleteIdle);
  deleteView?.frameElement?.remove();
  deleteView = null;
  deleteRows = new Map();
  deletedIds = new Set();
}

const MOST_FAILURES = 3;

function isDeleting(key) {
  return deleting.has(key) && !deleting.get(key).keepOne;
}

async function requestDelete(keys, keepOne = false) {
  const wanted = keys.filter(key => savedItems.has(key) && !deleting.has(key));
  if (!wanted.length || !connected()) return 0;
  const status = document.getElementById("scan-status");
  const { scanBeat } = await store.get("scanBeat");
  if (scanning || (scanBeat?.active && Date.now() - scanBeat.time < STALE_MS)) {
    status.textContent = "Wait for the scan to finish, then delete.";
    return 0;
  }
  for (const key of wanted) deleting.set(key, { item: savedItems.get(key), keepOne });
  refreshList();
  if (deleteWorking) return 0;

  deleteWorking = true;
  deleteStopped = false;
  const button = document.getElementById("scan-control");
  const before = { state: button.dataset.state, text: button.textContent };
  clearTimeout(deleteIdle);
  let deleted = 0;
  let copiesRemoved = 0;
  let inARow = 0;
  const problems = [];
  while (deleting.size && connected()) {
    if (deleteStopped || inARow >= MOST_FAILURES) {
      deleting.clear();
      break;
    }
    const [next, job] = deleting.entries().next().value;
    const waiting = deleting.size - 1;
    status.textContent = `${job.keepOne ? "Removing duplicates" : "Deleting from Amazon"}...${waiting ? ` ${waiting} more waiting` : ""}`;
    button.disabled = false;
    button.dataset.state = "deleting";
    button.textContent = "Stop Deleting";
    let removed = 0;
    const problem = await deleteFromAmazon(next, job, () => { removed++; }).catch(error => `Something went wrong (${error.name})`);
    deleting.delete(next);
    if (!connected()) break;
    if (job.keepOne) copiesRemoved += removed;
    if (problem) {
      problems.push(problem);
      inARow++;
    } else {
      inARow = 0;
      if (job.keepOne) delete (savedItems.get(next) || {}).copies;
      else {
        deleted++;
        savedItems.delete(next);
      }
      saveItems();
    }
    refreshList();
  }
  deleteWorking = false;
  deleteIdle = setTimeout(closeDeleteView, DELETE_FRAME_IDLE_MS);
  if (!connected()) return copiesRemoved;
  button.disabled = false;
  button.dataset.state = before.state;
  button.textContent = before.text;
  refreshList();
  status.textContent = [
    deleteStopped ? "Stopped." : "",
    deleted ? `Deleted ${deleted} from Amazon. ${savedItems.size} items in your list.` : "",
    copiesRemoved ? `Removed ${copiesRemoved} duplicate${copiesRemoved === 1 ? "" : "s"}.` : "",
    problems.length ? `${problems.length > 1 ? `${problems.length} not deleted. ` : ""}${problems.at(-1)}` : ""
  ].filter(Boolean).join(" ");
  if (problems.length) document.getElementById("copy-report").style.display = "";
  return copiesRemoved;
}

async function openDeleteView() {
  if (!deleteView?.frameElement?.isConnected) {
    closeDeleteView();
    deleteView = await openCartFrame();
    if (!deleteView) return false;
    deleteTotal = parseInt(deleteView.document.querySelector("[data-saved-item-quantity]")?.dataset.savedItemQuantity || "0");
    deleteView.document.addEventListener("save-sort-rows", (e) => {
      for (const html of JSON.parse(e.detail).html) {
        rememberRows(new DOMParser().parseFromString(html, "text/html"));
      }
    });
  }
  return true;
}

async function deleteFromAmazon(key, { item, keepOne }, onRemoved) {
  const left = keepOne ? 2 : 1;
  for (let copy = left; copy <= (item.copies || 1); copy++) {
    if (!await openDeleteView()) return "Could not open your cart. Check that you are signed in.";
    let found = await findSavedRow(key, item.pos, left);
    if (!found && deletedIds.size) {
      closeDeleteView();
      if (!await openDeleteView()) return "Could not open your cart. Check that you are signed in.";
      found = await findSavedRow(key, item.pos, left);
    }
    if (found === "gone") return;
    if (!found) return "Could not find that item in your cart. Scan again, then retry.";
    const problem = await pressDelete(found);
    if (problem) return problem;
    deleteRows.delete(found);
    deletedIds.add(found);
    onRemoved();
  }
}

function rememberRows(doc) {
  for (const el of doc.querySelectorAll(".sc-list-item[data-itemid]")) {
    if (el.closest("#sc-active-cart")) continue;
    const key = readCartRow(el)?.key;
    const id = el.dataset.itemid;
    if (key && !deleteRows.has(id) && !deletedIds.has(id)) deleteRows.set(id, { key, el });
  }
}

async function findSavedRow(key, position, atLeast) {
  const doc = deleteView.document;
  const list = doc.querySelector("#sc-saved-cart");
  if (!list) return null;
  const known = () => {
    const ids = [...deleteRows].filter(([, row]) => row.key === key).map(([id]) => id);
    return ids.length >= atLeast ? ids.at(-1) : undefined;
  };
  rememberRows(list);
  if (known()) return known();

  const readAll = () => deleteTotal > 0 && deleteRows.size + deletedIds.size >= deleteTotal;
  if (readAll()) return "gone";

  let ready = false;
  doc.addEventListener("save-sort-ready", () => { ready = true; }, { once: true });
  const started = Date.now();
  while (!ready && !known() && Date.now() - started < DELETE_WAIT_MS) {
    doc.dispatchEvent(new CustomEvent("save-sort-hello"));
    if (ready) break;
    deleteView.scrollTo({ top: doc.documentElement.scrollHeight, behavior: "instant" });
    blinkFrame();
    for (let i = 0; i < 8 && !ready; i++) await pause(200);
    rememberRows(list);
  }
  if (known()) return known();
  if (!ready) return null;

  for (const skipRows of position > 30 ? [position, 0] : [0]) {
    let done = null;
    const onDone = e => { done = JSON.parse(e.detail); };
    doc.addEventListener("save-sort-done", onDone);
    doc.dispatchEvent(new CustomEvent("save-sort-start", {
      detail: JSON.stringify({ rowsLoaded: new Set(rowsIn(doc).map(el => el.dataset.itemid)).size, skipRows, target: deleteTotal - deletedIds.size })
    }));
    while (!done && !known() && deleteView) await pause(50);
    doc.removeEventListener("save-sort-done", onDone);
    doc.dispatchEvent(new CustomEvent("save-sort-stop"));
    if (known()) return known();
    if (!skipRows && done?.reason === "end" && readAll()) return "gone";
  }
  return null;
}

function deleteButtonIn(row) {
  const candidates = row.querySelectorAll(
    'input[data-action="delete-saved"], input[name^="submit.delete-saved"], input[value="Delete"], .sc-action-delete input, button[aria-label^="Delete"]');
  return [...candidates].find(el => !el.closest(".sc-list-item-removed-msg") &&
    /delete/i.test([el.name, el.value, el.dataset.action, el.getAttribute("aria-label")].join(" ")));
}

async function pressDelete(id) {
  const doc = deleteView.document;
  const list = doc.querySelector("#sc-saved-cart");
  const inPage = () => [...list.querySelectorAll(".sc-list-item[data-itemid]")].find(el => el.dataset.itemid === id);
  let row = inPage();
  if (!row) {
    (doc.querySelector("#sc-saved-cart-items") || list).append(doc.importNode(deleteRows.get(id).el, true));
    row = inPage();
    await pause(100);
  }

  const button = deleteButtonIn(row);
  const note = { result: "no Delete button" };
  deleteLog.push(note);
  if (deleteLog.length > 5) deleteLog.shift();
  if (!button) {
    note.controls = [...row.querySelectorAll("input, button, [data-action]")].slice(0, 20).map(el =>
      [el.localName, el.type, el.name, el.dataset.action, el.dataset.featureId]
        .filter(Boolean).join(" ").replace(/[^\s.]*\d{4}[^\s.]*/g, "<id>").slice(0, 80));
    return "Amazon's Delete button was not where expected. Copy scan report says what was there.";
  }

  let sent = null;
  const onSent = e => { sent = JSON.parse(e.detail); };
  doc.addEventListener("save-sort-deleted", onSent);
  doc.dispatchEvent(new CustomEvent("save-sort-watch", { detail: id }));
  const started = Date.now();
  button.click();
  const removed = () => !row.isConnected || !button.isConnected || !button.checkVisibility();
  while (Date.now() - started < DELETE_WAIT_MS && deleteView && !(sent && (sent.status !== 200 || removed()))) await pause(50);
  doc.removeEventListener("save-sort-deleted", onSent);

  Object.assign(note, { ms: Date.now() - started, rowRemoved: removed(), ...sent });
  note.result = sent?.status === 200 && removed() ? "deleted" : sent ? "not confirmed" : "no request seen";
  if (note.result === "deleted") return;
  return "Amazon did not confirm the delete. Scan again to see if it is gone.";
}
