import { audioTracks } from "./audio.js";
import { COMMON_LANGUAGES, DOTS, VERSION, classifyDubs, dubsFromAudio, hashOf, labelText, languagesOf, rank } from "./labels.js";
import { LOGO } from "./logo.js";
import { page } from "./page.js";

const MAX_ADDONS = 10;
const MAX_AUDIO = 6;
const MAX_DUBS = 4;
// The full check opens up to 72 streams, 3 per run, and stops waiting after 25 seconds.
const BATCH = 3;
const MAX_RUNS = 24;
const ALL_MS = 25000;
const INSIDE = "audio.internal";
const MINUTE = 60000;
const SHARE_MS = 8000;
const WAIT_MS = 15000;
// Looked up by episode only, for release names that other addons leave out.
const CLUES = "https://torrentio.strem.fun";
const CINEMETA = "https://v3-cinemeta.strem.io";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

function json(data, status = 200, cache = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": cache }
  });
}

// Stremio lists each installed addon once in the stream dropdown, so Sub and Dub can be two entries.
const ENTRIES = {
  all: { id: "", name: "Koemoji - Anime Sub/Dub Detection", about: "Shows if anime streams from your other addons are Sub or Dub." },
  sub: { id: ".sub", name: "Anime Sub", about: "Part of Koemoji. Shows only the Sub anime streams from your other addons." },
  dub: { id: ".dub", name: "Anime Dub", about: "Part of Koemoji. Shows only the Dub anime streams from your other addons." }
};

function manifest(origin, configured, only) {
  const entry = ENTRIES[only || "all"];
  return {
    id: `community.chimeragaming.subdub${entry.id}`,
    version: VERSION,
    name: entry.name,
    description: `${entry.about} Version ${VERSION}`,
    logo: `${origin}/logo.png`,
    resources: ["stream"],
    types: ["movie", "series", "anime"],
    catalogs: [],
    behaviorHints: { configurable: true, configurationRequired: !configured }
  };
}

function cleanAddon(value, host, allowHttp) {
  const url = new URL(String(value).trim().replace(/^stremio:/i, "https:"));
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) throw new Error("Only https links work");
  if (!allowHttp && (/^[\d.]+$|^\[|^localhost$/i.test(url.hostname) || !url.hostname.includes("."))) {
    throw new Error("That address is not allowed");
  }
  if (url.host === host) throw new Error("This addon cannot read itself");
  return url.href.replace(/[?#].*$/, "").replace(/\/(manifest\.json|configure)?$/i, "");
}

// Setup links from before the dot colors only hold one language.
function readDubs(data) {
  const list = Array.isArray(data.dubs) ? data.dubs.filter(Array.isArray) : [[data.language, "purple"]];
  const dubs = new Map();
  list.forEach(([language, color]) => {
    if (dubs.size < MAX_DUBS && /^[A-Z][A-Za-z]{1,30}$/.test(language)) dubs.set(language, Object.hasOwn(DOTS, color) ? color : "purple");
  });
  return dubs.size ? [...dubs] : [["English", "purple"]];
}

function readConfig(part, host, allowHttp) {
  const raw = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
  const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
  if (!Array.isArray(data.addons) || !data.addons.length) throw new Error("No addons");
  if (data.addons.length > MAX_ADDONS) throw new Error(`Up to ${MAX_ADDONS} addons`);
  const only = ["sub", "dub"].includes(data.only) ? data.only : null;
  return {
    only,
    split: data.split === true,
    sub: Object.hasOwn(DOTS, data.sub) ? data.sub : "yellow",
    dubs: readDubs(data),
    addons: [...new Set(data.addons.map((item) => cleanAddon(item, host, allowHttp)))],
    first: only || (["sub", "dub"].includes(data.first) ? data.first : "none"),
    hideOther: data.hideOther === true,
    hideUnknown: data.hideUnknown === true,
    checkAudio: data.checkAudio === true || data.checkAll === true,
    checkAll: data.checkAll === true
  };
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function getJson(url, wait) {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(wait)
  });
  if (!response.ok) throw new Error(`Error ${response.status}`);
  return response.json();
}

async function isAnime(type, id) {
  if (type === "anime" || /^(kitsu|mal|anilist|anidb):/.test(id)) return true;
  const imdb = id.match(/^tt\d+/);
  if (!imdb) return false;
  try {
    const { meta } = await getJson(`${CINEMETA}/meta/${type}/${imdb[0]}.json`, 5000);
    const genres = meta.genres || meta.genre || [];
    return genres.includes("Anime") || (genres.includes("Animation") && /japan/i.test(meta.country || ""));
  } catch {
    return true;
  }
}

const kept = new Map();

// Anime Sub and Anime Dub ask for the same things at the same moment, so one lookup answers both.
// Only the finished data is shared. When a new lookup fails, the last good answer is used for a while.
async function share(key, load, fresh, stale) {
  const usable = (age) => {
    const entry = kept.get(key);
    return entry && entry.data && Date.now() - entry.time < age ? entry.data : null;
  };
  const start = Date.now();
  while (kept.get(key)?.busy > Date.now() - SHARE_MS && Date.now() - start < SHARE_MS) await pause(100);
  if (usable(fresh)) return usable(fresh);

  if (kept.size > 100) kept.clear();
  kept.set(key, { ...kept.get(key), busy: Date.now() });
  try {
    const data = await load();
    // An empty answer is not kept, so the next try asks again.
    kept.set(key, data.length ? { data, time: Date.now() } : {});
    return data;
  } catch (error) {
    kept.set(key, { ...kept.get(key), busy: 0 });
    if (usable(stale)) return usable(stale);
    throw error;
  }
}

async function getStreams(base, type, id, wait) {
  const url = `${base}/stream/${type}/${encodeURIComponent(id)}.json`;
  const data = await getJson(url, wait).catch(async (error) => {
    if (error.message !== "Error 429") throw error;
    await pause(1500);
    return getJson(url, wait);
  });
  return Array.isArray(data.streams) ? data.streams.filter((item) => item && typeof item === "object") : [];
}

async function readAddon(base, type, id) {
  try {
    const streams = await share(`${base} ${type} ${id}`, () => getStreams(base, type, id, WAIT_MS), MINUTE, 10 * MINUTE);
    return { streams };
  } catch (error) {
    return { streams: [], error: error.name === "TimeoutError" ? "Took too long to answer" : error.message };
  }
}

// Release names are public and the same for everyone, so they also go in Cloudflare's cache.
async function readClues(type, id) {
  const cache = globalThis.caches?.default;
  const key = `https://${INSIDE}/clues/${type}/${encodeURIComponent(id)}`;
  const load = async () => {
    const saved = cache && (await cache.match(key).catch(() => null));
    if (saved) return saved.json();
    const streams = (await getStreams(CLUES, type, id, 6000)).map(({ name, title, infoHash, behaviorHints }) => ({ name, title, infoHash, behaviorHints }));
    if (cache && streams.length) {
      const copy = new Response(JSON.stringify(streams), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } });
      await cache.put(key, copy).catch(() => {});
    }
    return streams;
  };
  try {
    return { streams: await share(key, load, 60 * MINUTE, 24 * 60 * MINUTE) };
  } catch (error) {
    return { streams: [], error: error.name === "TimeoutError" ? "Took too long to answer" : error.message };
  }
}

// Rows that only open a web page are notes from an addon, not videos.
function isNote(stream) {
  return Boolean(stream.externalUrl) && !stream.url && !stream.infoHash;
}

// Only streams the debrid service already has. Opening the others would start a download.
function isReady(stream) {
  const name = stream.name || "";
  return /^https:/i.test(stream.url || "") && /⚡|\[[A-Z]{2,3}\+\]/.test(name) && !/⬇|⏳|download/i.test(name);
}

const heard = new Map();

async function hear(stream, id) {
  const key = `${hashOf(stream) || stream.url} ${id}`;
  if (!heard.has(key)) {
    const tracks = await audioTracks(stream.url);
    if (!tracks) return null;
    if (heard.size > 500) heard.clear();
    heard.set(key, tracks);
  }
  return heard.get(key);
}

// Cloudflare limits how much one run can open, so a full check is split into small runs of this same addon.
async function hearMany(jobs, id, self) {
  if (!self) return Promise.all(jobs.map(({ stream }) => hear(stream, id)));
  const response = await self.fetch(`https://${INSIDE}/`, {
    method: "POST",
    body: JSON.stringify({ id, streams: jobs.map(({ stream }) => ({ url: stream.url, infoHash: hashOf(stream) })) })
  });
  const found = await response.json();
  jobs.forEach(({ stream }, i) => { if (found[i]) heard.set(`${hashOf(stream) || stream.url} ${id}`, found[i]); });
  return found;
}

async function checkAudio(rows, id, config, self) {
  const keyOf = (row) => hashOf(row.stream) || row.stream.url;
  const picked = new Map();
  const most = config.checkAll ? BATCH * MAX_RUNS : MAX_AUDIO;
  rows.filter((row) => isReady(row.stream)).forEach((row) => {
    if (picked.size < most && !picked.has(keyOf(row))) picked.set(keyOf(row), row.stream);
  });
  const results = new Map();
  const jobs = [];
  picked.forEach((stream, key) => {
    const known = heard.get(`${key} ${id}`);
    if (known) results.set(key, known);
    else jobs.push({ key, stream });
  });
  const size = config.checkAll ? BATCH : 1;
  const end = Date.now() + (config.checkAll ? ALL_MS : WAIT_MS);
  const work = async () => {
    while (jobs.length && Date.now() < end) {
      const batch = jobs.splice(0, size);
      const found = await hearMany(batch, id, config.checkAll && self).catch(() => []);
      batch.forEach(({ key }, i) => results.set(key, found[i]));
    }
  };
  let timer;
  const late = new Promise((done) => { timer = setTimeout(done, end - Date.now()); });
  await Promise.race([Promise.all(Array.from({ length: 6 }, work)), late]);
  clearTimeout(timer);
  rows.forEach((row) => {
    const tracks = results.get(keyOf(row));
    row.result = (tracks && dubsFromAudio(tracks, config.dubs.map(([language]) => language))) || row.result;
  });
}

async function collect(config, type, id, self) {
  const [anime, clues, ...sources] = await Promise.all([
    isAnime(type, id),
    readClues(type, id),
    ...config.addons.map((base) => readAddon(base, type, id))
  ]);
  const streams = sources.flatMap((source) => source.streams);
  if (!anime) return { sources, clues, lists: { [config.only || "all"]: config.only ? [] : streams } };

  const results = classifyDubs(streams, clues.streams, config.dubs.map(([language]) => language));
  const order = (a, b) => rank(a.result, config.first) - rank(b.result, config.first) || a.i - b.i;
  const all = streams.map((stream, i) => ({ stream, result: results[i], i })).sort(order);
  if (config.checkAudio) await checkAudio(all, id, config, self);
  const picks = config.test && config.split ? ["sub", "dub"] : [config.only];
  const lists = Object.fromEntries(picks.map((only) => [only || "all", present(all, only ? { ...config, only, first: only } : config)]));
  return { sources, clues, lists };
}

// The streams as Stremio shows them for one dropdown entry.
function present(all, config) {
  const kind = (row) => rank(row.result, config.first);
  const wait = (row) => (isReady(row.stream) ? 0 : 1);
  // In the Sub and Dub lists everything has the picked kind, so ready to play streams go to the very top.
  const order = config.only
    ? (a, b) => wait(a) - wait(b) || kind(a) - kind(b) || a.i - b.i
    : (a, b) => kind(a) - kind(b) || wait(a) - wait(b) || a.i - b.i;
  return all
    .filter((row) => !config.only || row.result.kind === config.only || row.result.kind === "both")
    .filter((row) => !(config.hideOther && row.result.kind === "other"))
    .filter((row) => !(config.hideUnknown && row.result.kind === "unknown" && !isNote(row.stream)))
    .sort(order)
    .map(({ stream, result }) => {
      if (result.kind === "unknown" || isNote(stream)) return stream;
      const hints = stream.behaviorHints;
      // In the Sub and Dub lists, a file with both counts as the one that was picked.
      const picked = config.only && result.kind === "both" ? { ...result, kind: config.only } : result;
      const copy = { ...stream, name: `${labelText(picked, config.sub, config.dubs)} | ${stream.name || "Stream"}` };
      if (picked !== result && result.sure) {
        const field = stream.description ? "description" : "title";
        const spoken = result.dubs.filter(({ sure }) => sure).map(({ language }) => language).join(", ");
        copy[field] = `${stream[field] || ""}\nAudio: ${config.only === "dub" ? `${spoken}, also Japanese` : `Japanese, also ${spoken}`}`.trim();
      }
      // Keeps the next episode on the same kind of audio when Stremio picks it.
      const audio = [result.kind, ...(config.dubs.length > 1 && result.dubs ? result.dubs.map(({ language }) => language) : [])].join("+");
      if (hints && hints.bingeGroup) copy.behaviorHints = { ...hints, bingeGroup: `${audio}|${hints.bingeGroup}` };
      return copy;
    });
}

export async function handle(request, options = {}) {
  if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
  // Only the addon itself can reach this address, through its own binding.
  if (options.self && new URL(request.url).host === INSIDE) {
    const { id, streams } = await request.json();
    return json(await Promise.all(streams.map((stream) => hear(stream, id))));
  }
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Not found" }, 404);

  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1];

  if (!parts.length || (last === "configure" && parts.length <= 2)) {
    return new Response(page(VERSION, COMMON_LANGUAGES, DOTS, MAX_DUBS), {
      headers: { "content-type": "text/html; charset=utf-8", "referrer-policy": "no-referrer", "cache-control": "no-store" }
    });
  }
  if (parts.length === 1 && last === "logo.png") {
    return new Response(Uint8Array.from(atob(LOGO.replace(/\s/g, "")), (c) => c.charCodeAt(0)), {
      headers: { ...CORS, "content-type": "image/png", "cache-control": "public, max-age=86400" }
    });
  }
  if (parts.length === 1 && last === "manifest.json") return json(manifest(url.origin, false));

  let config;
  try {
    config = readConfig(parts[0], url.host, options.allowHttp);
  } catch (error) {
    return json({ error: `Setup link is not valid: ${error.message}` }, 400);
  }
  if (parts.length === 2 && last === "manifest.json") return json(manifest(url.origin, true, config.only));

  if (parts.length >= 4 && ["stream", "check", "languages"].includes(parts[1])) {
    const type = parts[2];
    const id = decodeURIComponent(parts[3].replace(/\.json$/, ""));
    if (!/^[a-z]+$/i.test(type)) return json({ error: "Not found" }, 404);
    if (parts[1] === "languages") {
      const found = await readAddon(config.addons[0], type, id);
      return json({ languages: languagesOf(found.streams), count: found.streams.length, error: found.error });
    }
    const found = await collect({ ...config, test: parts[1] === "check" }, type, id, options.self);
    if (parts[1] === "stream") return json({ streams: found.lists[config.only || "all"] }, 200, "private, max-age=120");
    return json({
      addons: found.sources.map((source, i) => ({
        host: new URL(config.addons[i]).host,
        count: source.streams.length,
        error: source.error
      })),
      clues: { count: found.clues.streams.length, error: found.clues.error },
      lists: Object.entries(found.lists).map(([only, streams]) => ({
        name: ENTRIES[only].name,
        streams: streams.map((stream) => ({ name: stream.name, text: stream.description || stream.title || "" }))
      }))
    });
  }
  return json({ error: "Not found" }, 404);
}

export default { fetch: (request, env) => handle(request, { self: env.SELF }) };
