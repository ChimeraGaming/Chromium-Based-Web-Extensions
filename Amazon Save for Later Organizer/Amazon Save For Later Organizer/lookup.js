const LOOKUP_PAUSE_MS = 1000;
const LOOKUP_BLOCKED_MS = 60 * 60 * 1000;
const LOOKUP_MOST_CHARS = 4000000;

let lookingUp = false;

async function lookUpTypes() {
  if (lookingUp || !connected()) return;
  lookingUp = true;
  const known = Object.keys(itemTypes).length;
  await navigator.locks.request("save-sort-lookup", { ifAvailable: true }, lock => lock && lookUpAll()).catch(() => {});
  lookingUp = false;
  if (connected() && !scanning && Object.keys(itemTypes).length !== known) {
    noteSorting(false);
    refreshList();
  }
  if (connected()) document.getElementById("lookup-status").textContent = "";
}

async function lookUpAll() {
  const { typesPause } = await store.get("typesPause");
  if (Date.now() < typesPause) return;
  const waiting = [...savedItems].filter(([, item]) => needsLookup(item)).map(([key]) => key);
  let failures = 0;

  for (const [i, key] of waiting.entries()) {
    if (!connected() || document.hidden || scanning || deleteWorking) return;
    const item = savedItems.get(key);
    if (!item || !needsLookup(item)) continue;
    document.getElementById("lookup-status").textContent = `Checking item types with Amazon, ${waiting.length - i} left`;

    let crumbs = null;
    try {
      crumbs = await readCrumbs(item.url);
    } catch (error) {
      if (error.blocked) return store.set({ typesPause: Date.now() + LOOKUP_BLOCKED_MS });
      if (++failures === 3) return;
    }
    if (!connected()) return;
    if (crumbs && savedItems.has(key)) {
      itemTypes = { ...itemTypes, [key]: crumbs };
      store.set({ itemTypes });
      refreshList();
    }
    await pause(LOOKUP_PAUSE_MS);
  }
}

async function readCrumbs(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return [];
  if (!response.ok) throw Object.assign(new Error(`status ${response.status}`), { blocked: true });

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let html = "";
  let start = -1;
  while (html.length < LOOKUP_MOST_CHARS) {
    const { value, done } = await reader.read();
    if (done) break;
    const from = Math.max(0, html.length - 100);
    html += value;
    if (start < 0) start = html.indexOf('id="wayfinding-breadcrumbs_feature_div"', from);
    if (start >= 0 && html.indexOf("</ul>", start) > 0) break;
  }
  reader.cancel().catch(() => {});

  if (start < 0) {
    if (!html.includes("productTitle")) throw Object.assign(new Error("not a product page"), { blocked: true });
    return [];
  }
  const end = html.indexOf("</ul>", start);
  const part = new DOMParser().parseFromString("<div " + html.slice(start, end < 0 ? undefined : end), "text/html");
  return [...part.querySelectorAll("a")].map(a => a.textContent.replace(/\s+/g, " ").trim())
    .filter(text => text && !/^back to/i.test(text)).slice(0, 8);
}
