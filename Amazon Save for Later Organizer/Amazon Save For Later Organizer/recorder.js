(() => {
  if (window.__saveSortRecorder) return;
  if (window !== top && window.frameElement?.id !== "scan-frame") return;
  if (window === top && document.readyState === "loading") return;
  window.__saveSortRecorder = true;

  const hide = value => {
    const text = String(value);
    return /^(\d{1,4}|true|false|)$/.test(text) ? text : `<${text.length} chars>`;
  };
  const safeName = name => /\d{4}/.test(name) || name.length > 40 ? "<id>" : name;

  const shape = (value, depth = 0) => {
    if (Array.isArray(value)) return [`${value.length} entries`, ...value.slice(0, 1).map(v => shape(v, depth + 1))];
    if (value && typeof value === "object") {
      if (depth > 3) return "{...}";
      return Object.fromEntries(Object.entries(value).slice(0, 40).map(([k, v]) => [safeName(k), shape(v, depth + 1)]));
    }
    return hide(value);
  };
  const pairs = entries => [...entries].slice(0, 60).map(([k, v]) => `${safeName(k)}=${hide(v)}`);

  const describeBody = body => {
    if (!body) return null;
    if (body instanceof FormData || body instanceof URLSearchParams) return pairs(body);
    if (typeof body !== "string") return `<${body.constructor?.name}>`;
    try { return shape(JSON.parse(body)); } catch { return pairs(new URLSearchParams(body)); }
  };

  const tell = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(detail) }));

  const noted = [];
  const noteRequest = request => {
    if (noted.length < 6) noted.push(request);
    tell("save-sort-request", request);
  };
  let learned = null;
  document.addEventListener("save-sort-hello", () => {
    noted.forEach(request => tell("save-sort-request", request));
    if (learned) tell("save-sort-learned", learned);
    if (plan) tell("save-sort-ready", {});
  });

  const htmlIn = text => {
    const found = [];
    try {
      const saved = JSON.parse(text)?.features?.["saved-cart"];
      if (saved) text = JSON.stringify(saved);
    } catch {}
    const walk = value => {
      if (typeof value === "string") { if (value.includes("data-itemid")) found.push(value); }
      else if (value && typeof value === "object") Object.values(value).forEach(walk);
    };
    for (const part of text.split("&&&")) {
      if (!part.includes("data-itemid")) continue;
      try { walk(JSON.parse(part)); } catch { found.push(part); }
    }
    return found;
  };
  const idsIn = doc => {
    const rows = doc.querySelectorAll(".sc-list-item[data-itemid]");
    return [...(rows.length ? rows : doc.querySelectorAll("[data-itemid]"))].map(el => el.dataset.itemid);
  };
  const rowIds = text => new Set(htmlIn(text).flatMap(html => idsIn(new DOMParser().parseFromString(html, "text/html"))));
  const rowCount = text => rowIds(text).size;

  const openRequest = ({ method, url, headers, body }) => {
    const target = new URL(url);
    const fields = [...target.searchParams].map(([name, value]) => ({ name, value, part: "query" }));
    let json = null;
    if (typeof body === "string" && body) {
      try { json = JSON.parse(body); } catch {}
      if (json && typeof json === "object") {
        const walk = (node, path) => {
          for (const [key, value] of Object.entries(node)) {
            if (value && typeof value === "object") walk(value, [...path, key]);
            else fields.push({ name: [...path, key].join("."), path: [...path, key], value: String(value), type: typeof value, part: "json" });
          }
        };
        walk(json, []);
      } else {
        for (const [name, value] of new URLSearchParams(body)) fields.push({ name, value, part: "form" });
      }
    } else if (body instanceof URLSearchParams || body instanceof FormData) {
      for (const [name, value] of body) {
        if (typeof value !== "string") return null;
        fields.push({ name, value, part: "form" });
      }
    } else if (body) {
      return null;
    }

    const build = values => {
      const valueOf = i => values.has(i) ? String(values.get(i)) : fields[i].value;
      const query = new URLSearchParams();
      const form = body instanceof FormData ? new FormData() : new URLSearchParams();
      const copy = json && structuredClone(json);
      fields.forEach((field, i) => {
        if (field.part === "query") query.append(field.name, valueOf(i));
        if (field.part === "form") form.append(field.name, valueOf(i));
        if (field.part === "json" && values.has(i)) {
          const parent = field.path.slice(0, -1).reduce((node, key) => node[key], copy);
          parent[field.path.at(-1)] = field.type === "number" ? Number(values.get(i)) : valueOf(i);
        }
      });
      const next = new URL(target);
      const page = fields.findIndex(field => field.name === "page");
      if (values.has(page)) next.pathname = next.pathname.replace(new RegExp(`_${fields[page].value}$`), `_${values.get(page)}`);
      if (query.size) next.search = query;
      const nextBody = copy ? JSON.stringify(copy) : body instanceof FormData || !body ? form : form.toString();
      return [next.href, { method, headers, credentials: "same-origin", body: body ? nextBody : undefined }];
    };
    return { address: method + target.pathname.replace(/ref=[^/]*/, ""), fields, build };
  };

  const plain = text => text.replace(/\\+"/g, '"').replaceAll("&quot;", '"');
  const nameOfValue = (text, value) => {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return [...plain(text).matchAll(new RegExp(`([\\w-]+)"?\\s*[=:]\\s*"?${escaped}(?![\\w-])`, "g"))].at(-1)?.[1];
  };
  const lastValue = (text, name) =>
    [...plain(text).matchAll(new RegExp(`(?<![\\w-])${name}"?\\s*[=:]\\s*(?:"([^"]*)"|(\\w+))`, "g"))].at(-1)?.slice(1).find(v => v !== undefined);

  const CHANGES_THE_CART = /delete|remove|move|add-?to|checkout|buy/i;
  const changesTheCart = ({ address, fields }) => CHANGES_THE_CART.test(address) ||
    fields.some(f => CHANGES_THE_CART.test(f.name) || f.value.length < 30 && CHANGES_THE_CART.test(f.value));
  let previous = null;
  let plan = null;
  let steps = null;

  const learnAmazonCart = capture => {
    const request = openRequest(capture);
    const index = name => request ? request.fields.findIndex(field => field.name === name) : -1;
    const page = Number(request?.fields[index("page")]?.value);
    const shown = Number(request?.fields[index("displayedSavedItemNum")]?.value);
    if (!(page > 0) || !(shown > 0) || shown % page || changesTheCart(request)) return false;

    plan = { request, counters: new Map([[index("page"), 1], [index("displayedSavedItemNum"), shown / page]]), cursors: new Map(), capture };
    tell("save-sort-learned", learned = { status: "ready", changing: ["Amazon saved list", `${shown / page} per page`] });
    tell("save-sort-ready", {});
    return true;
  };

  const learn = capture => {
    if (plan) return;
    if (learnAmazonCart(capture)) return;
    const before = previous;
    previous = capture;
    if (!before) return;

    const a = openRequest(before);
    const b = openRequest(capture);
    const give = (status, changing) => tell("save-sort-learned", learned = { status, changing });
    if (!a || !b) return give("body type not supported");
    if (a.address !== b.address || a.fields.length !== b.fields.length || a.fields.some((f, i) => f.name !== b.fields[i].name)) {
      return give("requests differ in form");
    }
    if (changesTheCart(b)) {
      return give("not used: could be more than a read");
    }

    const counters = new Map();
    const cursors = new Map();
    const unknown = [];
    b.fields.forEach((field, i) => {
      const old = a.fields[i].value;
      if (old === field.value || /^1\d{9,12}$/.test(field.value)) return;
      const step = field.value - old;
      const cursor = field.value && nameOfValue(before.text, field.value);
      if (/^\d{1,6}$/.test(old) && /^\d{1,6}$/.test(field.value)) counters.set(i, step);
      else if (cursor) cursors.set(i, cursor);
      else unknown.push(field.name);
    });
    const changing = b.fields.flatMap((f, i) => counters.has(i) ? `${safeName(f.name)}: +${counters.get(i)}`
      : cursors.has(i) ? `${safeName(f.name)}: from reply ${safeName(cursors.get(i))}` : unknown.includes(f.name) ? `${safeName(f.name)}: unknown` : []);

    const signature = JSON.stringify([...counters]);
    const sensible = [...counters.values()].every(step => step === 1 || step === before.rows || step === capture.rows);
    const confirmed = sensible || steps === signature;
    steps = signature;
    if (unknown.length) return give("some values not understood", changing);
    if (!counters.size && !cursors.size) return give("nothing changes between requests", changing);
    if (!confirmed) return give("waiting for one more request", changing);

    plan = { request: b, counters, cursors, capture };
    give("ready", changing);
    tell("save-sort-ready", {});
  };

  const PARALLEL = 6;
  const SLOW_PARALLEL = 2;
  let run = 0;
  document.addEventListener("save-sort-stop", () => { run++; });
  document.addEventListener("save-sort-start", async e => {
    if (!plan) return;
    const mine = ++run;
    const { rowsLoaded, skipRows, target } = JSON.parse(e.detail);
    const { request, counters, cursors, capture } = plan;
    const perReply = Math.max(...counters.values(), 1) > 1 ? Math.max(...counters.values()) : capture.rows;
    const known = new Set([...idsIn(document), ...rowIds(capture.text)]);
    const times = [];
    let reason = "end";
    let failed = false;

    const ask = async (values, k) => {
      const [url, options] = request.build(values);
      const asked = Date.now();
      const response = await pageFetch.call(window, url, { ...options, signal: AbortSignal.timeout(20000) });
      const text = await response.text();
      if (mine !== run) return null;
      if (!response.ok) throw new Error(`status ${response.status}`);
      const html = htmlIn(text);
      if (html.length) tell("save-sort-rows", { html, position: rowsLoaded + (k - 1) * perReply });
      times.push(Date.now() - asked);
      const ids = [...rowIds(text)];
      return { text, rows: ids.length, repeats: ids.length > 0 && ids.every(id => known.has(id)) };
    };
    const counted = k => [...counters].map(([i, step]) => [i, Number(request.fields[i].value) + step * k]);

    let skipped = 0;
    try {
      if (cursors.size) {
        let text = capture.text;
        for (let k = 1; mine === run; k++) {
          const next = [...cursors].map(([i, name]) => [i, lastValue(text, name)]);
          if (next.some(([, value]) => !value)) break;
          const reply = await ask(new Map([...counted(k), ...next]), k);
          if (!reply?.rows || reply.text === text) break;
          text = reply.text;
        }
      } else {
        skipped = Math.max(0, Math.floor((skipRows - rowsLoaded) / perReply) - 1);
        const most = target ? Math.ceil((target - rowsLoaded) / perReply) + 2 : 1000;
        let k = skipped;
        let limit = PARALLEL;
        const again = [];
        const tries = new Map();
        const worker = async number => {
          while (mine === run && !failed && number < limit) {
            const next = again.shift() ?? (reason === "empty" || k >= most ? null : ++k);
            if (next === null) return;
            try {
              const reply = await ask(new Map(counted(next)), next);
              if (reply && !reply.rows) {
                if (target && rowsLoaded + next * perReply < target) throw new Error("empty page");
                reason = "empty";
              }
              if (reply?.repeats && next > 2) throw Object.assign(new Error("same items again"), { final: true });
            } catch (error) {
              const tried = (tries.get(next) || 0) + 1;
              if (error.final || tried > 3) {
                failed = true;
                reason = String(error.message || error);
                return;
              }
              tries.set(next, tried);
              again.push(next);
              limit = SLOW_PARALLEL;
              await new Promise(resolve => setTimeout(resolve, 2000 * tried));
            }
          }
        };
        await Promise.all(Array.from({ length: PARALLEL }, (_, number) => worker(number)));
        while (again.length && !failed && mine === run) await worker(0);
      }
    } catch (error) {
      failed = true;
      reason = String(error.message || error);
    }
    if (mine === run) tell("save-sort-done", { reason: failed ? reason.slice(0, 60) : "end", skipped, times });
  });

  let watchedId = null;
  document.addEventListener("save-sort-watch", e => { watchedId = e.detail; });
  const noteDelete = (method, target, body, status) => {
    if (!watchedId || !/^post$/i.test(method)) return;
    const sent = typeof body === "string" ? body : body instanceof FormData || body instanceof URLSearchParams
      ? new URLSearchParams([...body].map(([k, v]) => [k, String(v)])).toString() : "";
    if (!/delete|remove/i.test(target.pathname + target.search + sent) || !(target.href + sent).includes(watchedId)) return;
    watchedId = null;
    const fields = describeBody(body);
    tell("save-sort-deleted", {
      status, path: target.pathname.replace(/[^/]*\d{4}[^/]*/g, "<id>"),
      fields: Array.isArray(fields) ? fields : [JSON.stringify(fields)]
    });
  };

  const record = (method, url, headers, body, status, text) => {
    try {
      const target = new URL(url, location.href);
      if (target.hostname !== location.hostname) return;
      setTimeout(() => noteDelete(method || "GET", target, body, status));
      const rows = rowCount(text);
      if (rows && status === 200) learn({ method: (method || "GET").toUpperCase(), url: target.href, headers, body, text, rows });
      if (!rows && !/cart|saved/i.test(target.pathname)) return;
      let reply = "html or text";
      try { reply = shape(JSON.parse(text)); } catch {}
      noteRequest({
          method,
          path: target.pathname.replace(/[^/]*\d{4}[^/]*/g, "<id>"),
          query: pairs(target.searchParams),
          headerNames: headers.map(([name]) => name),
          body: describeBody(body),
          status, replyLength: text.length, rowsInReply: rows, reply
      });
    } catch {}
  };

  const { open, send, setRequestHeader } = XMLHttpRequest.prototype;
  const details = new WeakMap();
  XMLHttpRequest.prototype.open = function (method, url) {
    details.set(this, { method, url, headers: [] });
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (name) {
    details.get(this)?.headers.push([name, arguments[1]]);
    return setRequestHeader.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    const info = details.get(this);
    if (info) {
      this.addEventListener("load", () => {
        const text = this.responseType === "json" ? JSON.stringify(this.response)
          : ["", "text"].includes(this.responseType) ? this.responseText : "";
        record(info.method, info.url, info.headers, body, this.status, text || "");
      });
    }
    return send.apply(this, arguments);
  };

  const pageFetch = window.fetch;
  window.fetch = function (input, init) {
    const result = pageFetch.apply(this, arguments);
    result.then(async response => {
      const request = input instanceof Request ? input : null;
      const headers = [...new Headers(init?.headers || request?.headers)];
      record(init?.method || request?.method || "GET", request?.url || String(input), headers,
        init?.body, response.status, await response.clone().text());
    }).catch(() => {});
    return result;
  };
})();
