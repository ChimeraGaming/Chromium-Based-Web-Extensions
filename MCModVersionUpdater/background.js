importScripts("jar-tools.js");

const DEFAULT_OPTIONS = {
  includeBeta: false,
  includeAlpha: false,
  preferredSource: "modrinth",
  targetVersion: "",
  reverseCompatible: true,
  fuzzyDescriptionReplacementSearch: false,
  ignoreCurrentVersionMods: false,
  onlyUpdatesCurrentSelected: false,
  curseforgeApiKey: "",
  modrinthApiKey: "",
  preferAdditionalSources: false,
  additionalSourceUrls: [],
  minecraftVersionDatabase: [
    "26.4.1","26.4","26.3","26.2","26.1.2",
    "26.1.1",
    "26.1",
    "1.21.11","1.21.10","1.21.9","1.21.8","1.21.7","1.21.6","1.21.5","1.21.4","1.21.3","1.21.2","1.21.1","1.21",
    "1.20.6","1.20.5","1.20.4","1.20.3","1.20.2","1.20.1","1.20",
    "1.19.4","1.19.3","1.19.2","1.19.1","1.19",
    "1.18.2","1.18.1","1.18",
    "1.17.1","1.17",
    "1.16.5","1.16.4","1.16.3","1.16.2","1.16.1","1.16",
    "1.15.2","1.15.1","1.15",
    "1.14.4","1.14.3","1.14.2","1.14.1","1.14",
    "1.13.2","1.13.1","1.13",
    "1.12.2","1.12.1","1.12",
    "1.11.2","1.11.1","1.11",
    "1.10.2","1.10.1","1.10",
    "1.9.4","1.9","1.8.9"
  ]
};

async function getLocalStorage(keys) { return await chrome.storage.local.get(keys); }
async function setLocalStorage(payload) { return await chrome.storage.local.set(payload); }
async function removeLocalStorage(keys) { return await chrome.storage.local.remove(keys); }

function normalizeLegacyVersion(version) {
  const clean = String(version || "").trim();
  return clean === "1.26" ? "26.1" : clean;
}

function sanitizeMinecraftVersionDatabase(versions) {
  const input = Array.isArray(versions) && versions.length ? versions : DEFAULT_OPTIONS.minecraftVersionDatabase;
  const seen = new Set();
  return input.filter((version) => {
    const clean = normalizeLegacyVersion(version);
    if (!clean || seen.has(clean)) return false;
    seen.add(clean);
    return true;
  });
}

function textFromBytes(bytes) { return new TextDecoder().decode(bytes); }
function safeJsonParse(text) { try { return JSON.parse(text); } catch { return null; } }

function normalizeNameForSearch(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[_+]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\-\.]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function compareLooseVersions(a, b) {
  const tokenize = (v) => String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9\.]+/g, ".")
    .split(".")
    .filter(Boolean)
    .map((part) => /^\d+$/.test(part) ? Number(part) : part);

  const aa = tokenize(a), bb = tokenize(b), len = Math.max(aa.length, bb.length);
  for (let i = 0; i < len; i++) {
    const av = aa[i], bv = bb[i];
    if (av === undefined && bv === undefined) return 0;
    if (av === undefined) return -1;
    if (bv === undefined) return 1;
    if (typeof av === "number" && typeof bv === "number") {
      if (av > bv) return 1;
      if (av < bv) return -1;
      continue;
    }
    const as = String(av), bs = String(bv);
    if (as > bs) return 1;
    if (as < bs) return -1;
  }
  return 0;
}

function classifyOverridePath(path) {
  const lower = String(path || "").toLowerCase();
  if (lower.includes("/config/") || lower.startsWith("overrides/config/")) return "config";
  if (lower.includes("/kubejs/") || lower.startsWith("overrides/kubejs/")) return "kubejs";
  if (lower.includes("/resourcepacks/")) return "resource-pack";
  if (lower.includes("/shaderpacks/")) return "shader-pack";
  if (lower.includes("/datapacks/")) return "datapack";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".toml")) return "toml";
  if (lower.endsWith(".js")) return "script";
  if (lower.endsWith(".zs")) return "crafttweaker";
  return "file";
}

function extractMinecraftVersionFromFilename(fileName) {
  const raw = String(fileName || "").replace(/\.jar$/i, "");
  const directPatterns = [
    /(?:^|[\W_])mc\s*([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i,
    /(?:^|[\W_])minecraft\s*([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i,
    /(?:^|[\W_])(fabric|forge|quilt|neoforge|neo-?forge)[-_ ]*([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i,
    /([0-9]+\.[0-9]+(?:\.[0-9]+)?)[-_ ]*(fabric|forge|quilt|neoforge|neo-?forge)/i
  ];

  for (const pattern of directPatterns) {
    const match = raw.match(pattern);
    if (!match) continue;
    const version = match[2] || match[1];
    if (version) return normalizeLegacyVersion(version);
  }

  return "Unknown";
}

function buildFilenameQuery(fileName) {
  return normalizeNameForSearch(
    String(fileName || "")
      .replace(/\.jar$/i, "")
      .replace(/(?:^|[-_+])mc\d+(?:\.\d+){1,2}/ig, "")
      .replace(/(?:^|[-_+])minecraft\d+(?:\.\d+){1,2}/ig, "")
      .replace(/(?:^|[-_+])(fabric|forge|quilt|neoforge|neo-forge)(?:[-_+]?\d+(?:\.\d+){1,2})?/ig, "")
      .replace(/(?:^|[-_+])v?\d+(?:\.\d+){1,}(?:[-_+][a-z0-9]+)*/ig, "")
      .replace(/[()\[\]]/g, " ")
  );
}

function parseJarName(fileName) {
  const base = String(fileName || "").split("/").pop() || "";
  const mcVersion = extractMinecraftVersionFromFilename(base);
  const query = buildFilenameQuery(base) || normalizeNameForSearch(base.replace(/\.jar$/i, ""));
  return {
    slugGuess: query,
    installedVersion: mcVersion,
    query,
    fileName: base
  };
}function parseHumanName(name) {
  const cleaned = String(name || "").trim();
  const slugGuess = normalizeNameForSearch(cleaned);
  return { slugGuess, installedVersion: "Listed in pack", query: slugGuess || cleaned };
}

function extractAnchorsFromHtml(html) {
  const items = [];
  const regex = /<a\b[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gim;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const href = match[1] || "";
    const inner = match[2] || "";
    const text = inner.replace(/<[^>]+>/g, "").trim();
    if (text) items.push({ text, href });
  }
  return items;
}

function detectLoader(manifest, modrinthIndex, jarNames) {
  const fromManifest = manifest?.minecraft?.modLoaders?.[0]?.id || "";
  if (fromManifest) {
    if (fromManifest.includes("fabric")) return "fabric";
    if (fromManifest.includes("quilt")) return "quilt";
    if (fromManifest.includes("neoforge")) return "neoforge";
    if (fromManifest.includes("forge")) return "forge";
  }

  const idxDeps = modrinthIndex?.dependencies || {};
  if (idxDeps.fabric_loader) return "fabric";
  if (idxDeps.quilt_loader) return "quilt";
  if (idxDeps.neoforge) return "neoforge";
  if (idxDeps.forge) return "forge";

  const joined = jarNames.join(" ").toLowerCase();
  if (joined.includes("fabric")) return "fabric";
  if (joined.includes("quilt")) return "quilt";
  if (joined.includes("neoforge") || joined.includes("neo-forge")) return "neoforge";
  if (joined.includes("forge")) return "forge";

  return "Unknown";
}

function detectGameVersion(manifest, modrinthIndex, jarNames) {
  if (manifest?.minecraft?.version) return normalizeLegacyVersion(manifest.minecraft.version);
  if (modrinthIndex?.dependencies?.minecraft) return normalizeLegacyVersion(modrinthIndex.dependencies.minecraft);

  for (const name of jarNames) {
    const match = name.match(/mc(\d+\.\d+(?:\.\d+)?)/i) || name.match(/(?:^|[-_])(\d+\.\d+(?:\.\d+)?)(?:[-_]|$)/);
    if (match) return normalizeLegacyVersion(match[1]);
  }
  return "Unknown";
}

function buildVersionSearchPath(versionDatabase, targetVersion, detectedVersion, reverseCompatible) {
  const db = sanitizeMinecraftVersionDatabase(versionDatabase);
  const strictTarget = normalizeLegacyVersion(targetVersion || "");
  if (strictTarget) return [strictTarget];

  const baseVersion = normalizeLegacyVersion(detectedVersion || "");
  if (!baseVersion) return [];
  if (!db.includes(baseVersion)) return [baseVersion];
  const start = db.indexOf(baseVersion);
  if (!reverseCompatible) return [baseVersion];
  return db.slice(start);
}

async function cachedFetchJson(url, cacheKey, headers = {}) {
  const key = `cache_${cacheKey}`;
  const now = Date.now();
  const all = await getLocalStorage([key]);
  const cached = all[key];
  if (cached && now - cached.ts < 1000 * 60 * 60 * 12) return cached.data;

  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Request failed with ${response.status}`);
  const data = await response.json();
  try {
    await setLocalStorage({ [key]: { ts: now, data } });
  } catch {
    try {
      const storageItems = await getLocalStorage(null);
      const cacheEntries = Object.entries(storageItems || {})
        .filter(([entryKey]) => String(entryKey || "").startsWith("cache_"))
        .map(([entryKey, entryValue]) => ({
          key: entryKey,
          ts: Number(entryValue?.ts || 0)
        }))
        .sort((a, b) => a.ts - b.ts);

      const keysToRemove = cacheEntries.slice(0, Math.max(10, Math.ceil(cacheEntries.length / 4))).map((entry) => entry.key);
      if (keysToRemove.length) {
        await removeLocalStorage(keysToRemove);
      }

      await setLocalStorage({ [key]: { ts: now, data } });
    } catch {
      // Cache is best effort only. If storage is full, continue without writing.
    }
  }
  return data;
}

function normalizeApiKey(raw) {
  return String(raw || "").trim();
}

function resolveApiKey(scanOptions, fieldName) {
  return normalizeApiKey(scanOptions?.[fieldName]);
}

function modrinthHeaders(apiKey) {
  const headers = { "Accept": "application/json" };
  if (apiKey) headers.Authorization = apiKey;
  return headers;
}

const RELEASES_URL = "https://api.github.com/repos/ChimeraGaming/Chromium-Based-Web-Extensions/releases?per_page=100";
const RELEASE_NAMES = ["mcmodversionupdater", "modupdatechecker"];

function releaseVersion(release) {
  const read = (text) => String(text || "").match(/\d+(?:\.\d+)*/)?.[0] || "";
  return read(release.tag_name) || read(release.name);
}

function isNewerRelease(a, b) {
  const [left, right] = [a, b].map((version) => version.split(".").map(Number));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if ((left[i] || 0) !== (right[i] || 0)) return (left[i] || 0) > (right[i] || 0);
  }
  return false;
}

function pickNewestRelease(releases) {
  const plain = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let newest = null;
  for (const release of releases) {
    if (release.draft || release.prerelease) continue;
    if (!RELEASE_NAMES.some((name) => plain(release.name).includes(name) || plain(release.tag_name).includes(name))) continue;
    const version = releaseVersion(release);
    if (version && (!newest || isNewerRelease(version, newest.version))) newest = { version, url: String(release.html_url || "") };
  }
  return newest;
}

async function checkForUpdate() {
  const { updateCheck, updateSkipped, updateLaterUntil = 0 } = await getLocalStorage(["updateCheck", "updateSkipped", "updateLaterUntil"]);
  let newest = updateCheck?.newest || null;
  const wait = updateCheck?.failed ? 1000 * 60 * 30 : 1000 * 60 * 60 * 6;
  if (!updateCheck || Date.now() - updateCheck.ts > wait) {
    let failed = false;
    try {
      const response = await fetch(RELEASES_URL, { headers: { Accept: "application/vnd.github+json" }, cache: "no-cache" });
      if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
      newest = pickNewestRelease(await response.json());
    } catch {
      failed = true;
    }
    await setLocalStorage({ updateCheck: { ts: Date.now(), newest, failed } });
  }
  const current = chrome.runtime.getManifest().version;
  if (!newest || !newest.url.startsWith("https://github.com/") || !isNewerRelease(newest.version, current)) return null;
  return { ...newest, current, popup: newest.version !== updateSkipped && Date.now() > updateLaterUntil };
}

async function refreshGameVersions() {
  const { gameVersionsCheckedAt = 0 } = await getLocalStorage(["gameVersionsCheckedAt"]);
  if (Date.now() - gameVersionsCheckedAt < 1000 * 60 * 60 * 6) return;
  const response = await fetch("https://api.modrinth.com/v2/tag/game_version", { headers: modrinthHeaders("") });
  if (!response.ok) return;
  const releases = (await response.json())
    .filter((item) => item?.version_type === "release" && isRealGameVersion(item.version))
    .map((item) => normalizeLegacyVersion(item.version));
  const { minecraftVersionDatabase } = await chrome.storage.sync.get({ minecraftVersionDatabase: DEFAULT_OPTIONS.minecraftVersionDatabase });
  const saved = sanitizeMinecraftVersionDatabase(minecraftVersionDatabase);
  const newest = saved.reduce((best, version) => (JarTools.compareVersions(version, best) > 0 ? version : best), "0");
  const added = [...new Set(releases)].filter((version) => JarTools.compareVersions(version, newest) > 0)
    .sort((a, b) => JarTools.compareVersions(b, a));
  if (added.length) await chrome.storage.sync.set({ minecraftVersionDatabase: [...added, ...saved] });
  await setLocalStorage({ gameVersionsCheckedAt: Date.now() });
}

async function modrinthSearch(query, apiKey, limit = 5, facets = null) {
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 5));
  const normalizedQuery = String(query || "").trim();
  return (await cachedFetchJson(
    `https://api.modrinth.com/v2/search?query=${encodeURIComponent(normalizedQuery)}&limit=${safeLimit}${facets ? `&facets=${encodeURIComponent(JSON.stringify(facets))}` : ""}`,
    `search_${normalizeNameForSearch(normalizedQuery)}_${safeLimit}${facets ? `_${normalizeNameForSearch(facets.flat().join("-"))}` : ""}`,
    modrinthHeaders(apiKey)
  )).hits || [];
}

async function modrinthVersions(projectId, loader, gameVersion, apiKey) {
  const params = [];
  if (loader && loader !== "Unknown") params.push(`loaders=${encodeURIComponent(JSON.stringify([loader]))}`);
  if (gameVersion && gameVersion !== "Unknown") params.push(`game_versions=${encodeURIComponent(JSON.stringify([gameVersion]))}`);
  const qs = params.length ? `?${params.join("&")}` : "";
  return await cachedFetchJson(
    `https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version${qs}`,
    `versions_${projectId}_${loader || "any"}_${gameVersion || "any"}`,
    modrinthHeaders(apiKey)
  );
}

function parseGithubRepoUrl(url) {
  try {
    const parsed = new URL(String(url || "").trim());
    if (!parsed.hostname.toLowerCase().includes("github.com")) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return {
      owner: parts[0],
      repo: parts[1].replace(/\.git$/i, "")
    };
  } catch {
    return null;
  }
}

function additionalGithubRepos(urls) {
  const seen = new Set();
  const repos = [];
  for (const url of (urls || [])) {
    const repo = parseGithubRepoUrl(url);
    if (!repo) continue;
    const key = `${repo.owner}/${repo.repo}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    repos.push(repo);
  }
  return repos;
}

function tokenizeSearchValue(value) {
  return normalizeNameForSearch(value)
    .split("-")
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !/^\d+$/.test(token));
}

function fileNameMentionsVersion(fileName, targetVersion) {
  const target = normalizeLegacyVersion(String(targetVersion || "").trim());
  if (!target || target === "Unknown") return false;
  const lower = String(fileName || "").toLowerCase();
  if (!lower) return false;
  const compact = target.replace(/\./g, "");
  const dashed = target.replace(/\./g, "-");
  const underscored = target.replace(/\./g, "_");
  const tokens = [
    target,
    compact,
    dashed,
    underscored,
    `mc${target}`,
    `mc${compact}`,
    `mc-${dashed}`,
    `mc_${underscored}`,
    `minecraft${target}`,
    `minecraft-${dashed}`,
    `minecraft_${underscored}`
  ].filter(Boolean);
  return tokens.some((token) => lower.includes(token));
}

function githubRawDownloadUrl(htmlUrl) {
  const match = String(htmlUrl || "").match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
  if (!match) return null;
  const owner = match[1];
  const repo = match[2];
  const ref = match[3];
  const path = match[4];
  return `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`;
}

async function githubSearchRepoCode(repo, query) {
  const searchQuery = [query, `repo:${repo.owner}/${repo.repo}`, "extension:jar"]
    .filter(Boolean)
    .join(" ");
  const key = `gh_code_${normalizeNameForSearch(`${repo.owner}_${repo.repo}_${query || "none"}`)}`;
  try {
    const data = await cachedFetchJson(
      `https://api.github.com/search/code?q=${encodeURIComponent(searchQuery)}&per_page=20`,
      key,
      { "Accept": "application/vnd.github+json" }
    );
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

function scoreGithubJarResult(item, query, strictTargetVersion) {
  const path = String(item?.path || "");
  const fileName = path.split("/").pop() || "";
  const normalizedPath = normalizeNameForSearch(path);
  const tokens = tokenizeSearchValue(query);
  const tokenHits = tokens.filter((token) => normalizedPath.includes(token)).length;

  let score = tokenHits * 10;
  if (path.toLowerCase().includes("/mods/")) score += 8;
  if (path.toLowerCase().includes("release")) score += 4;
  if (strictTargetVersion) {
    if (fileNameMentionsVersion(fileName, strictTargetVersion)) score += 60;
    else score -= 30;
  }
  return { score, tokenHits, fileName };
}

async function findPreferredAdditionalMatch(queryList, searchPath, additionalSourceUrls) {
  const repos = additionalGithubRepos(additionalSourceUrls);
  if (!repos.length) return null;

  const strictTargetVersion = (searchPath || [])
    .map((version) => normalizeLegacyVersion(version))
    .find((version) => version && version !== "Unknown") || "";

  const queries = [...new Set((queryList || []).filter(Boolean))].slice(0, 3);
  if (!queries.length) queries.push("");

  const candidates = [];
  const seen = new Set();

  for (const repo of repos) {
    for (const query of queries) {
      const hits = await githubSearchRepoCode(repo, query);
      for (const item of hits) {
        const htmlUrl = String(item?.html_url || "").trim();
        if (!htmlUrl || seen.has(htmlUrl)) continue;
        seen.add(htmlUrl);
        const directUrl = githubRawDownloadUrl(htmlUrl);
        if (!directUrl) continue;
        const scored = scoreGithubJarResult(item, query, strictTargetVersion);
        if (strictTargetVersion && !fileNameMentionsVersion(scored.fileName, strictTargetVersion)) continue;
        candidates.push({
          repo,
          query,
          item,
          directUrl,
          fileName: scored.fileName,
          score: scored.score,
          tokenHits: scored.tokenHits
        });
      }
    }
  }

  if (!candidates.length) return null;

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aUpdated = Date.parse(a.item?.repository?.updated_at || "") || 0;
    const bUpdated = Date.parse(b.item?.repository?.updated_at || "") || 0;
    if (bUpdated !== aUpdated) return bUpdated - aUpdated;
    return a.fileName.localeCompare(b.fileName, undefined, { sensitivity: "base" });
  });

  const chosen = candidates[0];
  if (!chosen) return null;

  const projectUrl = `https://github.com/${chosen.repo.owner}/${chosen.repo.repo}`;
  const inferredVersion = strictTargetVersion || extractMinecraftVersionFromFilename(chosen.fileName);
  return {
    provider: "github",
    projectId: `${chosen.repo.owner}/${chosen.repo.repo}`,
    query: chosen.query,
    match: chosen.fileName.replace(/\.jar$/i, ""),
    slug: normalizeNameForSearch(`${chosen.repo.owner}-${chosen.repo.repo}`),
    url: chosen.directUrl,
    projectUrl,
    recommendedFileName: chosen.fileName,
    lastUpdated: chosen.item?.repository?.updated_at || null,
    searchedVersion: inferredVersion || null
  };
}

async function curseforgeFetch(path, apiKey) {
  if (!apiKey) return null;
  try {
    const response = await cachedFetchJson(
      `https://api.curseforge.com${path}`,
      `cf_${path.replace(/[^a-z0-9]+/gi, "_")}`,
      { "x-api-key": apiKey, "Accept": "application/json" }
    );
    return response?.data || null;
  } catch {
    return null;
  }
}

async function curseforgeGetMod(projectId, apiKey) {
  if (!projectId) return null;
  return await curseforgeFetch(`/v1/mods/${encodeURIComponent(projectId)}`, apiKey);
}

async function curseforgeGetFile(projectId, fileId, apiKey) {
  if (!projectId || !fileId) return null;
  return await curseforgeFetch(`/v1/mods/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`, apiKey);
}

async function curseforgeGetFiles(projectId, apiKey, pageSize = 50) {
  if (!projectId) return [];
  const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 50));
  const data = await curseforgeFetch(`/v1/mods/${encodeURIComponent(projectId)}/files?pageSize=${safePageSize}`, apiKey);
  return Array.isArray(data) ? data : [];
}

async function curseforgeSearchMods(query, apiKey, pageSize = 12) {
  const q = String(query || "").trim();
  if (!q) return [];
  const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 12));
  const data = await curseforgeFetch(
    `/v1/mods/search?gameId=432&classId=6&pageSize=${safePageSize}&searchFilter=${encodeURIComponent(q)}`,
    apiKey
  );
  return Array.isArray(data) ? data : [];
}

function curseforgeFileType(file) {
  const rt = Number(file?.releaseType || 1);
  if (rt === 2) return "beta";
  if (rt === 3) return "alpha";
  return "release";
}

function curseforgeFileDate(file) {
  const raw = String(file?.fileDate || file?.dateModified || "");
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function curseforgeSupportsLoader(file, detectedLoader) {
  const versions = Array.isArray(file?.gameVersions)
    ? file.gameVersions.map((v) => String(v || "").toLowerCase())
    : [];
  const loader = String(detectedLoader || "").trim().toLowerCase();
  if (!loader || loader === "unknown") return true;
  if (loader === "fabric") return versions.some((v) => v.includes("fabric"));
  if (loader === "quilt") return versions.some((v) => v.includes("quilt") || v.includes("fabric"));
  if (loader === "neoforge") return versions.some((v) => v.includes("neoforge") || v.includes("neo forge") || v.includes("neo-forge"));
  if (loader === "forge") return versions.some((v) => v.includes("forge") && !v.includes("neoforge") && !v.includes("neo forge") && !v.includes("neo-forge"));
  return true;
}

function curseforgeSupportsTargetVersion(file, gameVersion) {
  const target = normalizeLegacyVersion(gameVersion || "");
  if (!target || target === "Unknown") return true;
  const versions = Array.isArray(file?.gameVersions) ? file.gameVersions : [];
  return versions.some((v) => normalizeLegacyVersion(v) === target);
}

function chooseCurseforgeRecommended(files, options) {
  const sorted = [...files].sort((a, b) => curseforgeFileDate(b) - curseforgeFileDate(a));
  const channels = { release: null, beta: null, alpha: null };
  for (const file of sorted) {
    const type = curseforgeFileType(file);
    if (!channels[type]) channels[type] = file;
  }

  const newest = allowedChannels(options)
    .filter((type) => channels[type])
    .sort((a, b) => curseforgeFileDate(channels[b]) - curseforgeFileDate(channels[a]))[0];
  if (newest) return { file: channels[newest], type: newest, channels };
  return { file: null, type: null, channels };
}

function betterCurseforgeMatch(hits, local) {
  if (!Array.isArray(hits) || !hits.length) return null;
  const slugNeedle = normalizeNameForSearch(local.slugGuess || "");
  const queryNeedle = normalizeNameForSearch(local.query || "");
  const queryTokens = queryNeedle.split("-").filter(Boolean);

  const scored = hits.map((hit) => {
    const slug = normalizeNameForSearch(hit?.slug || "");
    const name = normalizeNameForSearch(hit?.name || "");
    let score = 0;

    if (slugNeedle && slug === slugNeedle) score += 140;
    if (slugNeedle && name === slugNeedle) score += 130;
    if (queryNeedle && slug === queryNeedle) score += 120;
    if (queryNeedle && name === queryNeedle) score += 110;
    if (slugNeedle && slug.startsWith(slugNeedle)) score += 40;
    if (slugNeedle && name.startsWith(slugNeedle)) score += 35;

    const tokenHits = queryTokens.filter((t) => slug.includes(t) || name.includes(t)).length;
    score += tokenHits * 8;

    if ((slugNeedle && slug.includes(slugNeedle)) || (slugNeedle && name.includes(slugNeedle))) score += 15;
    if ((queryNeedle && slug.includes(queryNeedle)) || (queryNeedle && name.includes(queryNeedle))) score += 10;

    return { hit, score, tokenHits };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best) return null;
  const minTokens = Math.max(1, Math.min(2, queryTokens.length));
  if (best.score < 60 && best.tokenHits < minTokens) return null;
  return best.hit;
}

async function resolveCurseforgeTargetFile(modId, detectedLoader, searchPath, options, apiKey) {
  const files = await curseforgeGetFiles(modId, apiKey, 50);
  if (!files.length) {
    return {
      latestRelease: null,
      latestBeta: null,
      latestAlpha: null,
      recommendedFile: null,
      recommendedType: null,
      searchedVersion: null
    };
  }

  const toCheck = searchPath.length ? searchPath : ["Unknown"];
  for (const version of toCheck) {
    const candidates = files
      .filter((file) => !!file?.downloadUrl)
      .filter((file) => curseforgeSupportsTargetVersion(file, version))
      .filter((file) => curseforgeSupportsLoader(file, detectedLoader));

    if (!candidates.length) continue;
    const picked = chooseCurseforgeRecommended(candidates, options);
    if (picked.file?.downloadUrl) {
      return {
        latestRelease: picked.channels.release,
        latestBeta: picked.channels.beta,
        latestAlpha: picked.channels.alpha,
        recommendedFile: picked.file,
        recommendedType: picked.type,
        searchedVersion: normalizeLegacyVersion(version || "")
      };
    }
  }

  return {
    latestRelease: null,
    latestBeta: null,
    latestAlpha: null,
    recommendedFile: null,
    recommendedType: null,
    searchedVersion: null
  };
}

async function findCurseforgeMatch(baseRow, parsed, detectedLoader, searchPath, options, apiKey, queryList) {
  if (!apiKey) return null;

  let chosen = null;
  let matchedQuery = parsed.query || "";

  if (baseRow?.curseforgeProjectId) {
    chosen = await curseforgeGetMod(baseRow.curseforgeProjectId, apiKey);
  }

  if (!chosen) {
    for (const q of queryList) {
      const hits = await curseforgeSearchMods(q, apiKey, 12);
      chosen = betterCurseforgeMatch(hits, { ...parsed, query: q });
      if (chosen) {
        matchedQuery = q;
        break;
      }
    }
  }

  if (!chosen?.id) return null;

  const resolution = await resolveCurseforgeTargetFile(chosen.id, detectedLoader, searchPath, options, apiKey);
  if (!resolution.recommendedFile?.downloadUrl) return null;

  const status = decideStatus(
    parsed.installedVersion,
    resolution.searchedVersion || extractMinecraftVersionFromCurseForgeFile(resolution.recommendedFile),
    baseRow.sourceType,
    true
  );

  return {
    ...baseRow,
    provider: "curseforge",
    projectId: String(chosen.id),
    slugGuess: parsed.slugGuess,
    installedVersion: parsed.installedVersion,
    query: matchedQuery || parsed.query,
    matchFound: true,
    match: chosen.name || null,
    slug: chosen.slug || null,
    url: resolution.recommendedFile.downloadUrl || null,
    projectUrl: chosen?.links?.websiteUrl || (chosen?.slug ? `https://www.curseforge.com/minecraft/mc-mods/${chosen.slug}` : null),
    recommendedFileName: resolution.recommendedFile.fileName || null,
    lastUpdated: resolution.recommendedFile.fileDate || chosen?.dateModified || null,
    latestRelease: resolution.latestRelease,
    latestBeta: resolution.latestBeta,
    latestAlpha: resolution.latestAlpha,
    recommended: null,
    recommendedType: resolution.recommendedType,
    searchedVersion: resolution.searchedVersion,
    fuzzyReplacementUsed: false,
    fuzzyCandidatesConsidered: 0,
    status
  };
}

function extractMinecraftVersionFromCurseForgeFile(fileData) {
  const versions = Array.isArray(fileData?.gameVersions) ? fileData.gameVersions : [];
  const direct = versions.find((value) => /^\d+\.\d+(?:\.\d+)?$/.test(String(value || "").trim()));
  if (direct) return normalizeLegacyVersion(direct);
  return extractMinecraftVersionFromFilename(fileData?.fileName || "");
}

function pickChannels(versions) {
  const sorted = [...versions].sort((a, b) => new Date(b.date_published) - new Date(a.date_published));
  const channels = { release: null, beta: null, alpha: null };
  for (const version of sorted) {
    const type = version.version_type;
    if (type in channels && !channels[type]) channels[type] = version;
  }
  return channels;
}

function betterMatch(hits, local) {
  if (!hits.length) return null;
  const slug = (local.slugGuess || "").toLowerCase();
  const query = (local.query || "").toLowerCase();
  const queryTokens = query.split("-").filter(Boolean);

  const scored = hits.map((hit) => {
    const title = (hit.title || "").toLowerCase();
    const hitSlug = (hit.slug || "").toLowerCase();
    const titleNorm = normalizeNameForSearch(title);
    const slugNorm = normalizeNameForSearch(hitSlug);
    let score = 0;

    if (slugNorm === slug) score += 140;
    if (titleNorm === slug) score += 130;
    if (slugNorm === query) score += 120;
    if (titleNorm === query) score += 110;
    if (slug && slugNorm.startsWith(slug)) score += 40;
    if (slug && titleNorm.startsWith(slug)) score += 35;

    const tokenHits = queryTokens.filter((t) => slugNorm.includes(t) || titleNorm.includes(t)).length;
    score += tokenHits * 8;

    if ((slug && slugNorm.includes(slug)) || (slug && titleNorm.includes(slug))) score += 15;
    if ((query && slugNorm.includes(query)) || (query && titleNorm.includes(query))) score += 10;

    return { hit, score, tokenHits };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best) return null;
  const minTokens = Math.max(1, Math.min(2, queryTokens.length));
  if (best.score < 60 && best.tokenHits < minTokens) return null;
  return best.hit;
}

function tokenizeForFuzzy(value) {
  return normalizeNameForSearch(value)
    .split("-")
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !/^\d+$/.test(token));
}

function rankFuzzyReplacementCandidates(hits, local = {}) {
  if (!hits.length) return [];
  const needleTokens = [...new Set([
    ...(tokenizeForFuzzy(local.query || "")),
    ...(tokenizeForFuzzy(local.slugGuess || "")),
    ...(tokenizeForFuzzy(local.fileName || "")),
    ...(tokenizeForFuzzy(local.displayName || "")),
    ...(tokenizeForFuzzy(local.mod || ""))
  ])];
  if (!needleTokens.length) return [];

  const scored = hits.map((hit) => {
    const titleNorm = normalizeNameForSearch(hit?.title || "");
    const slugNorm = normalizeNameForSearch(hit?.slug || "");
    const descNorm = normalizeNameForSearch(hit?.description || "");
    const projectType = String(hit?.project_type || "").toLowerCase();
    let score = 0;
    let tokenHits = 0;

    if (projectType === "mod") score += 8;
    else if (projectType) score -= 10;

    for (const token of needleTokens) {
      let matched = false;
      if (slugNorm.includes(token)) { score += 12; matched = true; }
      else if (titleNorm.includes(token)) { score += 10; matched = true; }
      else if (descNorm.includes(token)) { score += 6; matched = true; }
      if (matched) tokenHits += 1;
    }

    if (titleNorm === normalizeNameForSearch(local.query || "")) score += 22;
    if (slugNorm === normalizeNameForSearch(local.query || "")) score += 24;
    if (titleNorm.startsWith(normalizeNameForSearch(local.query || ""))) score += 8;
    if (slugNorm.startsWith(normalizeNameForSearch(local.query || ""))) score += 10;

    return { hit, score, tokenHits };
  }).sort((a, b) => b.score - a.score);

  const minTokenHits = Math.max(1, Math.min(2, needleTokens.length));
  return scored
    .filter((item) => item.tokenHits >= minTokenHits || item.score >= 28)
    .slice(0, 8)
    .map((item) => item.hit);
}

function chooseRecommended(channels, options) {
  const newest = allowedChannels(options)
    .filter((type) => channels[type])
    .sort((a, b) => new Date(channels[b].date_published) - new Date(channels[a].date_published))[0];
  return newest ? { data: channels[newest], type: newest } : { data: null, type: null };
}

async function resolveRecommendedVersionForProject(projectId, detectedLoader, searchPath, options, modrinthApiKey) {
  let latestRelease = null;
  let latestBeta = null;
  let latestAlpha = null;
  let recommended = null;
  let recommendedType = null;
  let searchedVersion = null;
  let recommendedFile = null;
  const toCheck = searchPath.length ? searchPath : ["Unknown"];

  for (const version of toCheck) {
    try {
      const versions = await modrinthVersions(projectId, detectedLoader, version, modrinthApiKey);
      const channels = pickChannels(versions);
      const rec = chooseRecommended(channels, options);
      if (channels.release || channels.beta || channels.alpha) {
        latestRelease = channels.release;
        latestBeta = channels.beta;
        latestAlpha = channels.alpha;
        recommended = rec.data;
        recommendedType = rec.type;
        if (recommended) {
          const files = Array.isArray(recommended.files) ? recommended.files : [];
          recommendedFile = files.find((file) => file?.primary && file?.url) || files.find((file) => file?.url) || null;
          searchedVersion = version;
          if (recommendedFile?.url) break;
        }
      }
    } catch {}
  }

  return {
    latestRelease,
    latestBeta,
    latestAlpha,
    recommended,
    recommendedType,
    searchedVersion,
    recommendedFile
  };
}

function decideStatus(installedVersion, recommendedVersion, sourceType, matchFound) {
  if (sourceType === "override-file") return "override-file";
  if (!matchFound) return "not-found";
  if (
    installedVersion === "Listed in pack" ||
    installedVersion === "Unknown" ||
    installedVersion === "ADD CURSEFORGE API" ||
    !recommendedVersion
  ) {
    return sourceType === "modlist.html" ? "converted" : "matched";
  }
  const cmp = compareLooseVersions(recommendedVersion, installedVersion);
  if (cmp > 0) return "update-available";
  return "up-to-date";
}

async function enrichLookup(baseRow, parsed, detectedLoader, searchPath, options) {
  const curseforgeApiKey = resolveApiKey(options, "curseforgeApiKey");
  const modrinthApiKey = resolveApiKey(options, "modrinthApiKey");
  const queryList = [...new Set([
    normalizeNameForSearch(parsed.modName),
    parsed.query,
    normalizeNameForSearch(parsed.modId),
    normalizeNameForSearch((parsed.fileName || "").replace(/\.jar$/i, "")),
    normalizeNameForSearch(baseRow.displayName || baseRow.mod || "")
  ].filter(Boolean))];

  const toAdditionalResult = (preferredMatch) => {
    if (!preferredMatch?.url) return null;
    const status = decideStatus(parsed.installedVersion, preferredMatch.searchedVersion, baseRow.sourceType, true);
    return {
      ...baseRow,
      provider: preferredMatch.provider,
      projectId: preferredMatch.projectId,
      slugGuess: parsed.slugGuess,
      installedVersion: parsed.installedVersion,
      query: preferredMatch.query || parsed.query,
      matchFound: true,
      match: preferredMatch.match,
      slug: preferredMatch.slug,
      url: preferredMatch.url,
      projectUrl: preferredMatch.projectUrl,
      recommendedFileName: preferredMatch.recommendedFileName,
      lastUpdated: preferredMatch.lastUpdated,
      latestRelease: null,
      latestBeta: null,
      latestAlpha: null,
      recommended: null,
      recommendedType: null,
      searchedVersion: preferredMatch.searchedVersion,
      fuzzyReplacementUsed: false,
      fuzzyCandidatesConsidered: 0,
      status
    };
  };

  const preferAdditionalSources = options?.preferAdditionalSources === true;
  if (preferAdditionalSources) {
    const preferredMatch = await findPreferredAdditionalMatch(queryList, searchPath, options?.additionalSourceUrls || []);
    const additionalResult = toAdditionalResult(preferredMatch);
    if (additionalResult) return additionalResult;

    const curseforgeResult = await findCurseforgeMatch(baseRow, parsed, detectedLoader, searchPath, options, curseforgeApiKey, queryList);
    if (curseforgeResult) return curseforgeResult;
  } else {
    const curseforgeResult = await findCurseforgeMatch(baseRow, parsed, detectedLoader, searchPath, options, curseforgeApiKey, queryList);
    if (curseforgeResult) return curseforgeResult;
  }

  let chosen = null;
  let matchedQuery = parsed.query || "";
  for (const q of queryList) {
    const hits = await modrinthSearch(q, modrinthApiKey, 5);
    chosen = betterMatch(hits, { ...parsed, slugGuess: q, query: q });
    if (chosen) {
      matchedQuery = q;
      break;
    }
  }

  let resolution = {
    latestRelease: null,
    latestBeta: null,
    latestAlpha: null,
    recommended: null,
    recommendedType: null,
    searchedVersion: null,
    recommendedFile: null
  };
  if (chosen?.project_id) {
    resolution = await resolveRecommendedVersionForProject(chosen.project_id, detectedLoader, searchPath, options, modrinthApiKey);
  }

  let fuzzyReplacementUsed = false;
  let fuzzyCandidatesConsidered = 0;
  let matchFound = !!chosen && !!resolution.recommended && !!resolution.recommendedFile?.url;

  if ((!matchFound || !chosen) && options.fuzzyDescriptionReplacementSearch === true) {
    const fuzzyPool = [];
    const seenProjects = new Set(chosen?.project_id ? [chosen.project_id] : []);
    for (const q of queryList.slice(0, 3)) {
      const hits = await modrinthSearch(q, modrinthApiKey, 20);
      for (const hit of hits) {
        if (!hit?.project_id || seenProjects.has(hit.project_id)) continue;
        seenProjects.add(hit.project_id);
        fuzzyPool.push(hit);
      }
    }

    const rankedFuzzy = rankFuzzyReplacementCandidates(fuzzyPool, {
      ...parsed,
      query: matchedQuery || queryList[0] || "",
      displayName: baseRow.displayName || baseRow.mod || "",
      mod: baseRow.mod || ""
    });
    fuzzyCandidatesConsidered = rankedFuzzy.length;

    let replacementFound = false;
    for (const candidate of rankedFuzzy.slice(0, 5)) {
      const candidateResolution = await resolveRecommendedVersionForProject(candidate.project_id, detectedLoader, searchPath, options, modrinthApiKey);
      if (candidateResolution.recommendedFile?.url) {
        chosen = candidate;
        resolution = candidateResolution;
        fuzzyReplacementUsed = true;
        replacementFound = true;
        break;
      }
    }

    if (!replacementFound && !chosen && rankedFuzzy.length) {
      chosen = rankedFuzzy[0];
      resolution = await resolveRecommendedVersionForProject(chosen.project_id, detectedLoader, searchPath, options, modrinthApiKey);
      fuzzyReplacementUsed = true;
    }

    matchFound = !!chosen && !!resolution.recommended && !!resolution.recommendedFile?.url;
  }

  if ((!matchFound || !chosen) && !preferAdditionalSources) {
    const preferredMatch = await findPreferredAdditionalMatch(queryList, searchPath, options?.additionalSourceUrls || []);
    const additionalResult = toAdditionalResult(preferredMatch);
    if (additionalResult) return additionalResult;
  }

  const status = decideStatus(parsed.installedVersion, resolution.recommended?.version_number || resolution.recommended?.name, baseRow.sourceType, matchFound);
  return {
    ...baseRow,
    provider: "modrinth",
    projectId: chosen?.project_id || null,
    slugGuess: parsed.slugGuess,
    installedVersion: parsed.installedVersion,
    query: matchedQuery || parsed.query,
    matchFound,
    match: matchFound ? (chosen?.title || null) : null,
    slug: chosen?.slug || null,
    url: resolution.recommendedFile?.url || null,
    projectUrl: chosen?.slug ? `https://modrinth.com/mod/${chosen.slug}` : null,
    recommendedFileName: resolution.recommendedFile?.filename || null,
    lastUpdated: resolution.recommended?.date_published || resolution.recommendedFile?.date_published || null,
    latestRelease: resolution.latestRelease,
    latestBeta: resolution.latestBeta,
    latestAlpha: resolution.latestAlpha,
    recommended: resolution.recommended,
    recommendedType: resolution.recommendedType,
    searchedVersion: resolution.searchedVersion,
    fuzzyReplacementUsed,
    fuzzyCandidatesConsidered,
    status
  };
}

const MOD_LOADERS = ["fabric", "quilt", "forge", "neoforge"];

async function modrinthRequest(path, apiKey, body) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`https://api.modrinth.com/v2/${path}`, body ? {
      method: "POST",
      headers: { ...modrinthHeaders(apiKey), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    } : { headers: modrinthHeaders(apiKey) });
    if (response.ok) return await response.json();
    if (response.status === 410) throw new Error("Modrinth has retired the service this version uses. Please update Mod Update Checker");
    if (response.status !== 429 || attempt >= 3) throw new Error(`Modrinth request failed with ${response.status}`);
    const wait = Number(response.headers.get("x-ratelimit-reset")) || 10;
    await new Promise((resolve) => setTimeout(resolve, Math.min(60, wait) * 1000));
  }
}

async function modrinthByIds(kind, ids, apiKey) {
  const found = [];
  for (let i = 0; i < ids.length; i += 100) {
    found.push(...await modrinthRequest(`${kind}?ids=${encodeURIComponent(JSON.stringify(ids.slice(i, i + 100)))}`, apiKey));
  }
  return new Map(found.map((item) => [item.id, item]));
}

async function modrinthByHashes(path, hashes, apiKey, extra = {}) {
  const found = {};
  for (let i = 0; i < hashes.length; i += 200) {
    Object.assign(found, await modrinthRequest(path, apiKey, { hashes: hashes.slice(i, i + 200), algorithm: "sha512", ...extra }));
  }
  return found;
}

async function identifyJars(jarEntries, apiKey) {
  const hashes = [...new Set(jarEntries.map((entry) => entry.sha512).filter(Boolean))];
  return hashes.length ? await modrinthByHashes("version_files", hashes, apiKey) : {};
}

function detectLoaderFromJars(jarEntries, identified) {
  const only = {};
  const any = {};
  for (const entry of jarEntries) {
    const listed = entry.loaders?.length ? entry.loaders : identified[entry.sha512]?.loaders || [];
    const loaders = MOD_LOADERS.filter((loader) => listed.includes(loader));
    for (const loader of loaders) any[loader] = (any[loader] || 0) + 1;
    if (loaders.length === 1) only[loaders[0]] = (only[loaders[0]] || 0) + 1;
  }
  const top = (counts) => Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || "";
  const winner = top(only) || top(any);
  return winner === "fabric" && only.quilt ? "quilt" : winner;
}

function detectGameVersionFromJars(identified) {
  const counts = {};
  for (const version of Object.values(identified)) {
    for (const game of version.game_versions || []) {
      if (/^\d+(\.\d+)+$/.test(game)) counts[game] = (counts[game] || 0) + 1;
    }
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || compareLooseVersions(b, a))[0] || "";
}

function compatibleLoaders(loader) {
  if (loader === "quilt") return ["quilt", "fabric"];
  return MOD_LOADERS.includes(loader) ? [loader] : [];
}

function allowedChannels(options) {
  return ["release", ...(options.includeBeta ? ["beta"] : []), ...(options.includeAlpha ? ["alpha"] : [])];
}

function modFileOf(version) {
  const files = Array.isArray(version?.files) ? version.files : [];
  return files.find((file) => file.primary && file.url) || files.find((file) => file.url) || null;
}

function exactRow(base, project, current, next, target) {
  const file = modFileOf(next);
  const games = current?.game_versions || [];
  const onTarget = !!current && games.includes(target);
  const installed = onTarget ? target : games[games.length - 1] || "Unknown";
  return {
    ...base,
    sourceType: "jar",
    classification: "jar-mod",
    exact: true,
    provider: "modrinth",
    projectId: project?.id || current?.project_id || next?.project_id || null,
    installedVersion: installed,
    currentLabel: current ? `${current.version_number} (MC ${installed})` : "Not in your list",
    onTarget,
    updateAvailable: !!file,
    matchFound: !!file,
    match: project?.title || null,
    about: project?.description || "",
    slug: project?.slug || null,
    projectUrl: project?.slug ? `https://modrinth.com/mod/${project.slug}` : null,
    url: file?.url || null,
    recommendedFileName: file?.filename || null,
    recommendedSha512: file?.hashes?.sha512 || null,
    recommendedNumber: next?.version_number || null,
    recommendedType: next?.version_type || null,
    searchedVersion: file ? target : null,
    lastUpdated: (next || current)?.date_published || null,
    library: [...(project?.categories || []), ...(project?.additional_categories || [])].includes("library"),
    dependencies: (next || (onTarget ? current : null))?.dependencies || [],
    status: file ? "update-available" : onTarget ? "up-to-date" : "not-found"
  };
}

const HOTFIX_GROUPS = [["1.16.2", "1.16.3"], ["1.16.4", "1.16.5"], ["1.17", "1.17.1"], ["1.18", "1.18.1"], ["1.19.1", "1.19.2"], ["1.20", "1.20.1"],
  ["1.20.3", "1.20.4"], ["1.20.5", "1.20.6"], ["1.21", "1.21.1"], ["1.21.2", "1.21.3"], ["1.21.6", "1.21.7", "1.21.8"], ["1.21.9", "1.21.10"]];

function siblingVersions(target, options) {
  const group = HOTFIX_GROUPS.find((versions) => versions.includes(target));
  if (group) return group.filter((version) => version !== target);
  if (Number(target.split(".")[0]) < 26) return [];
  const line = (version) => version.split(".").slice(0, 2).join(".");
  return sanitizeMinecraftVersionDatabase(options?.minecraftVersionDatabase).filter((version) => version !== target && line(version) === line(target));
}

async function acceptsTarget(build, loader, target) {
  const file = modFileOf(build);
  if (!file) return false;
  try {
    const response = await fetch(file.url);
    if (!response.ok) return false;
    const { mods } = await JarTools.readMods(new Uint8Array(await response.arrayBuffer()), loader);
    const game = mods[0]?.relations.find((item) => item.id === "minecraft" && item.kind === "requires");
    return !!game && JarTools.matchesRange(target, game) === true;
  } catch {
    return false;
  }
}

function inferGameVersion(entry, options) {
  const known = sanitizeMinecraftVersionDatabase(options?.minecraftVersionDatabase);
  const forge = { 36: "1.16.5", 40: "1.18.2", 43: "1.19.2", 47: "1.20.1", 52: "1.21.1" };
  for (const { id, range } of entry.loaderRelations || []) {
    const [major, minor] = String(range[0] || "").match(/\d+/g) || [];
    if (id === "forge" && forge[major]) return forge[major];
    if (id === "neoforge" && Number(major) >= 20) {
      const version = Number(major) >= 26 ? `${major}.${minor}` : `1.${major}${Number(minor) ? `.${minor}` : ""}`;
      if (known.includes(version)) return version;
    }
  }
  const name = entry.fileName.split("/").pop().replace(/\.jar$/i, "");
  for (const text of [entry.modVersion, name]) {
    const marked = String(text || "").match(/(?:mc|minecraft)[-_. ]?v?(\d+\.\d+(?:\.\d+)?)/i)?.[1];
    if (known.includes(marked)) return marked;
  }
  const own = String(entry.modVersion || "").match(/^\d+(\.\d+)*/)?.[0];
  const found = [...new Set(`${entry.modVersion || ""} ${name}`.match(/\d+(?:\.\d+)+/g) || [])].filter((version) => known.includes(version) && version !== own);
  return found.length === 1 ? found[0] : "";
}

async function buildExactRows(jarEntries, identified, loader, target, options, apiKey) {
  const rows = new Map();
  const known = jarEntries.filter((entry) => identified[entry.sha512]);
  const loaders = compatibleLoaders(loader);
  if (!known.length || !loaders.length || !isRealGameVersion(target)) return rows;

  const hashes = [...new Set(known.map((entry) => entry.sha512))];
  const search = { loaders, game_versions: [target] };
  const allowed = await modrinthByHashes("version_files/update", hashes, apiKey, { ...search, version_types: allowedChannels(options) });
  const missing = hashes.filter((hash) => !allowed[hash]);
  const anyChannel = missing.length ? await modrinthByHashes("version_files/update", missing, apiKey, search) : {};
  const onNeoforge = loader === "forge" && missing.length
    ? await modrinthByHashes("version_files/update", missing, apiKey, { loaders: ["neoforge"], game_versions: [target] })
    : {};
  const siblings = siblingVersions(target, options);
  const nearby = missing.length && siblings.length
    ? await modrinthByHashes("version_files/update", missing, apiKey, { loaders, game_versions: siblings, version_types: allowedChannels(options) })
    : {};
  await Promise.all(Object.keys(nearby).map(async (hash) => {
    if (await acceptsTarget(nearby[hash], loader, target)) nearby[hash].fitsByFile = true;
    else delete nearby[hash];
  }));
  const projects = await modrinthByIds("projects", [...new Set(known.map((entry) => identified[entry.sha512].project_id))], apiKey);

  for (const entry of known) {
    const current = identified[entry.sha512];
    const mod = entry.fileName.split("/").pop();
    let next = allowed[entry.sha512] || null;
    const rightLoader = loaders.some((name) => current.loaders.includes(name));
    const declared = !!entry.gameRelation && JarTools.matchesRange(target, entry.gameRelation) === true;
    const near = siblings.some((version) => current.game_versions.includes(version));
    const runsNow = rightLoader && (current.game_versions.includes(target) || (declared && near));
    if (!next) next = nearby[entry.sha512] || null;
    if (next && (next.id === current.id || (runsNow && new Date(next.date_published) <= new Date(current.date_published)))) next = null;
    const row = exactRow({ path: entry.fileName, displayName: mod, mod }, projects.get(current.project_id), current, next, target);
    row.onTarget = runsNow;
    row.madeFor = current.game_versions.filter(isRealGameVersion);
    row.unconfirmed = runsNow && !current.game_versions.includes(target);
    if (next?.fitsByFile) row.builtFor = next.game_versions.filter(isRealGameVersion).pop() || "";
    if (!next && !runsNow && anyChannel[entry.sha512]) row.prereleaseOnly = anyChannel[entry.sha512].version_type;
    if (!next && !runsNow && onNeoforge[entry.sha512]) row.onNeoforge = true;
    rows.set(entry, row);
  }
  return rows;
}

async function listBuilds(projectId, loader, target, options) {
  const query = `loaders=${encodeURIComponent(JSON.stringify(compatibleLoaders(loader)))}&game_versions=${encodeURIComponent(JSON.stringify([target]))}`;
  const channels = allowedChannels(options || {});
  const builds = await modrinthRequest(`project/${encodeURIComponent(projectId)}/version?${query}`, resolveApiKey(options, "modrinthApiKey"));
  return builds
    .filter((build) => channels.includes(build.version_type) && modFileOf(build))
    .sort((a, b) => new Date(b.date_published) - new Date(a.date_published))
    .map((build) => ({ number: build.version_number, url: modFileOf(build).url, filename: modFileOf(build).filename, sha512: modFileOf(build).hashes.sha512 }));
}

async function findByAuthor(entry, apiKey) {
  const words = (text) => String(text || "").replace(/([a-z])(?=[A-Z])/g, "$1 ").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3);
  const wanted = new Set([...words(entry.modId), ...words(entry.modName)]);
  const joined = normalizeNameForSearch(entry.modId).replace(/[-.]/g, "");
  const found = [];
  const names = (entry.modAuthors || []).filter((name) => /^[\w.-]{2,40}$/.test(name)).slice(0, 3);
  for (const name of names) {
    const projects = await cachedFetchJson(`https://api.modrinth.com/v2/user/${encodeURIComponent(name)}/projects`, `author_${name.toLowerCase()}`, modrinthHeaders(apiKey)).catch(() => []);
    for (const project of projects) {
      const score = [...words(project.slug), ...words(project.title)].filter((word) => wanted.has(word) || joined.includes(word)).length;
      if (score) found.push({ project, score });
    }
  }
  return found.sort((a, b) => b.score - a.score).slice(0, 3).map(({ project }) => project);
}

async function guessIsWrong(entry, projectId, loader, apiKey) {
  if (entry.otherMods?.includes(projectId)) return true;
  if (!entry.modId || !entry.origin) return false;
  try {
    const loaders = compatibleLoaders(loader);
    const build = (await modrinthVersions(projectId, "", "", apiKey)).find((item) => item.loaders.some((name) => loaders.includes(name)) && modFileOf(item));
    if (!build) return true;
    const response = await fetch(modFileOf(build).url);
    if (!response.ok) return false;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const { mods } = await JarTools.readMods(bytes, loader);
    return !JarTools.sameOrigin(entry.origin, JarTools.originOf(mods[0], JarTools.openZip(bytes).map((item) => item.fileName)));
  } catch {
    return false;
  }
}

const COMMON_WORDS = new Set(("the and for with that this your you mod mods minecraft adds add from into when while are can all any more new its not "
  + "every fabric forge neoforge quilt client server side simple easy easily lets let allows allow makes make using use used uses also other will has have "
  + "which their them than then press get gets how what shows show version support based until where through between just enough unofficial continuation old "
  + "enhanced enhance better improved plus extra advanced ultimate global custom customizable game play player players vanilla very set only some one").split(" "));

function purposeWords(text) {
  const words = String(text || "").replace(/([a-z])(?=[A-Z])/g, "$1 ").toLowerCase().split(/[^\p{L}]+/u)
    .filter((word) => word.length > 2 && !COMMON_WORDS.has(word));
  return [...new Set(words)];
}

function wordStem(word) {
  return word.replace(/ies$/, "y").replace(/(ing|ers|er|ed|es|s)$/, "");
}

async function findAlternatives(name, about, loader, target, options, skip) {
  const apiKey = resolveApiKey(options, "modrinthApiKey");
  const loaders = compatibleLoaders(loader);
  const nameWords = purposeWords(name).slice(0, 4);
  const aboutWords = purposeWords(about).slice(0, 14);
  if (!nameWords.length || !loaders.length || !isRealGameVersion(target)) return [];

  const facets = [["project_type:mod"], loaders.map((item) => `categories:${item}`), [`versions:${target}`]];
  const search = (query) => cachedFetchJson(
    `https://api.modrinth.com/v2/search?limit=20&query=${encodeURIComponent(query)}&facets=${encodeURIComponent(JSON.stringify(facets))}`,
    `similar_${normalizeNameForSearch(`${query}_${loaders.join("-")}_${target}`)}`,
    modrinthHeaders(apiKey)
  ).catch(() => ({ hits: [], total_hits: 0 }));
  const pairs = [name, nameWords.join(" "), nameWords.slice(0, 2).join(" "), aboutWords.slice(0, 2).join(" "), aboutWords.slice(1, 3).join(" ")];
  const [everything, ...pages] = await Promise.all(["", ...nameWords, ...new Set(pairs.filter((query) => query && !nameWords.includes(query)))].map(search));

  const weights = new Map(nameWords.map((word, i) => {
    const rarity = Math.log2((everything.total_hits || 10000) / Math.max(1, pages[i].total_hits || 1)) / 2;
    return [wordStem(word), Math.min(4, Math.max(1, rarity))];
  }));
  const nameWeight = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  const extra = aboutWords.map(wordStem).filter((word) => !weights.has(word));
  const hits = new Map(pages.flatMap((page) => page.hits || []).map((hit) => [hit.project_id, hit]));

  const ranked = [];
  for (const hit of hits.values()) {
    if (skip.has(hit.project_id) || (hit.categories || []).includes("library")) continue;
    const title = new Set(purposeWords(hit.title).map(wordStem));
    const text = new Set(purposeWords(hit.description).map(wordStem));
    let fit = 0;
    let shared = 0;
    let covered = 0;
    for (const [word, weight] of weights) {
      if (title.has(word)) { fit += weight; covered += weight; shared++; } else if (text.has(word)) { fit += weight * 0.6; covered += weight; shared++; }
    }
    for (const word of extra) {
      if (title.has(word) || text.has(word)) { fit += title.has(word) ? 1.5 : 1; shared++; }
    }
    const claim = hit.description.match(/\b(?:alternative|replacement|fork|port|continuation|successor)\b.{0,60}/i)?.[0] || "";
    const claimed = [...new Set(purposeWords(claim).map(wordStem))].reduce((sum, word) => sum + (weights.get(word) || 0), 0);
    const saysSo = claimed >= nameWeight * 0.6 && claimed >= 2;
    const enough = weights.size > 1 || nameWeight >= 3.5 ? 2 : 4;
    if (saysSo) fit = Math.max(fit, 4.5) * 1.5;
    else if (shared < 4 && (shared < enough || covered < nameWeight * 0.7)) continue;
    const addsTo = (text) => /\badd-?ons?\b|\bintegrations?\b|\bcompat(ibility)?\b/i.test(text);
    if (addsTo(`${hit.title} ${hit.description}`) && !addsTo(`${name} ${about}`)) fit *= 0.5;
    const popularity = Math.log10(1 + (hit.downloads || 0) + 10 * (hit.follows || 0));
    ranked.push({ hit, fit, score: fit * (1 + popularity / 10) });
  }
  const best = Math.max(0, ...ranked.map((item) => item.fit));
  ranked.sort((a, b) => b.score - a.score);

  const found = [];
  for (const { hit } of ranked.filter(({ fit }) => fit >= 4.5 && fit >= best * 0.55).slice(0, 6)) {
    if (found.length >= 3) break;
    if (found.some((item) => item.title === hit.title)) continue;
    const builds = await listBuilds(hit.project_id, loader, target, options).catch(() => []);
    if (!builds.length) continue;
    found.push({ title: hit.title, url: `https://modrinth.com/mod/${hit.slug}`, downloads: hit.downloads || 0, follows: hit.follows || 0, about: hit.description || "" });
  }
  return found;
}

async function addAlternatives(results, jarEntries, loader, target, options) {
  const entries = new Map(jarEntries.map((entry) => [entry.fileName, entry]));
  const skip = new Set(results.map((row) => row.projectId).filter(Boolean));
  const isLibrary = (row) => row.library && !["jei", "emi", "roughlyenoughitems"].includes(entries.get(row.path)?.modId);
  const waiting = results.filter((row) => row.sourceType === "jar" && row.path && !isLibrary(row) && !row.customBuild
    && !row.updateAvailable && !(row.exact && row.onTarget) && !(row.matchFound && row.url)).slice(0, 40);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let row = waiting.shift(); row; row = waiting.shift()) {
      const entry = entries.get(row.path);
      const name = (row.exact && row.match) || entry?.modName || "";
      row.alternatives = await findAlternatives(name, row.about || entry?.modAbout || "", loader, target, options, skip).catch(() => []);
    }
  }));
}

async function buildGithubRow(entry, loader, target, options) {
  const repo = entry.origin?.repos?.find((link) => link.startsWith("github.com/"))?.slice(11);
  const loaders = compatibleLoaders(loader);
  if (!repo || !entry.modId || !loaders.length || !isRealGameVersion(target)) return null;
  const releases = await cachedFetchJson(`https://api.github.com/repos/${repo}/releases?per_page=20`, `github_releases_${normalizeNameForSearch(repo)}`, { Accept: "application/vnd.github+json" }).catch((error) => {
    entry.deadRepo = /\b404\b/.test(error?.message || "");
    return null;
  });
  if (!Array.isArray(releases)) return null;

  const forOtherLoader = (name) => {
    const named = name.match(/neoforge|forge|fabric|quilt/g) || [];
    return named.length > 0 && !named.some((item) => loaders.includes(item));
  };
  const files = releases.filter((release) => !release.draft && (!release.prerelease || options.includeBeta || options.includeAlpha))
    .flatMap((release) => (release.assets || []).map((asset) => ({ asset, release })))
    .filter(({ asset }) => /\.jar$/i.test(asset.name) && !/[-_.](sources|dev|api|javadoc|slim)\b/i.test(asset.name) && !forOtherLoader(asset.name.toLowerCase()));
  const namesTarget = ({ asset, release }) => Number(`${asset.name} ${release.tag_name} ${release.name}`.split(/[^\d.]+/).includes(target));
  files.sort((a, b) => namesTarget(b) - namesTarget(a) || new Date(b.release.published_at) - new Date(a.release.published_at));

  const onTarget = !!entry.gameRelation && JarTools.matchesRange(target, entry.gameRelation) === true;
  let known = false;
  let next = null;
  for (const { asset, release } of files.slice(0, 6)) {
    try {
      const response = await fetch(asset.browser_download_url);
      if (!response.ok) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const mod = (await JarTools.readMods(bytes, loader)).mods.find((item) => item.id === entry.modId);
      if (!mod) continue;
      known = true;
      const game = mod.relations.find((item) => item.id === "minecraft");
      if (!game || JarTools.matchesRange(target, game) !== true) continue;
      next = { asset, release, mod, sha512: await JarTools.sha512Hex(bytes) };
      break;
    } catch {
    }
  }
  if (!known) return null;
  const custom = !!next && JarTools.isCustomBuild({ name: entry.modName, version: entry.modVersion, about: entry.modAbout }, next.mod);
  const updateAvailable = !!next && next.sha512 !== entry.sha512
    && (!onTarget || (!custom && JarTools.compareVersions(next.mod.version, entry.modVersion) > 0));
  const mod = entry.fileName.split("/").pop();
  return {
    ...exactRow({ path: entry.fileName, displayName: mod, mod }, null, null, null, target),
    provider: "github",
    projectId: `github:${repo}`,
    sameId: true,
    customBuild: custom,
    onTarget,
    updateAvailable,
    matchFound: updateAvailable,
    match: entry.modName || mod,
    projectUrl: `https://github.com/${repo}/releases`,
    url: updateAvailable ? next.asset.browser_download_url : null,
    recommendedFileName: updateAvailable ? next.asset.name : null,
    recommendedSha512: updateAvailable ? next.sha512 : null,
    recommendedNumber: next?.mod.version || null,
    recommendedType: next ? (next.release.prerelease ? "beta" : "release") : null,
    searchedVersion: updateAvailable ? target : null,
    lastUpdated: next?.release.published_at || null,
    installedVersion: onTarget ? target : "Unknown",
    currentLabel: `${entry.modVersion || "Unknown"}${entry.gameRelation ? ` (MC ${entry.gameRelation.range.join(" or ")})` : ""}`,
    status: updateAvailable ? "update-available" : onTarget ? "up-to-date" : "not-found"
  };
}

async function fetchGithubFile(url) {
  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(url)) throw new Error("Not a GitHub release file");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed with ${response.status}: ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

async function findModById(modId, modName, loader, target, options, allowPrerelease = false, local = null) {
  const apiKey = resolveApiKey(options, "modrinthApiKey");
  const loaders = compatibleLoaders(loader);
  if (!modId || !loaders.length || !isRealGameVersion(target)) return null;
  const candidates = [];
  const direct = await modrinthRequest(`project/${encodeURIComponent(modId)}`, apiKey).catch(() => null);
  if (direct) candidates.push(direct);
  const spaced = (text) => String(text || "").replace(/[_-]+/g, " ").replace(/^\S+|([a-z])(?=[A-Z][a-z])/g, (part, letter) => (letter ? `${letter} ` : part));
  for (const query of new Set([modName, modId, ...(local ? [spaced(modName), spaced(modId)] : [])].filter(Boolean))) {
    const hits = await modrinthSearch(query, apiKey, 5, [["project_type:mod"], loaders.map((name) => `categories:${name}`)]).catch(() => []);
    candidates.push(...hits.map((hit) => ({ id: hit.project_id, slug: hit.slug, title: hit.title, project_type: hit.project_type, categories: hit.categories })));
  }

  if (local) candidates.push(...await findByAuthor(local, apiKey));

  const tried = new Set();
  for (const project of candidates) {
    if (tried.has(project.id) || tried.size >= 8 || project.project_type !== "mod") continue;
    tried.add(project.id);
    const builds = await modrinthVersions(project.id, "", "", apiKey).catch(() => []);
    const usable = builds.filter((build) => build.loaders.some((name) => loaders.includes(name)) && modFileOf(build));
    const forTarget = pickChannels(usable.filter((build) => build.game_versions.includes(target)));
    let next = chooseRecommended(forTarget, options || {}).data || (allowPrerelease ? forTarget.beta || forTarget.alpha : null);
    let builtFor = "";
    if (!next) {
      const siblings = siblingVersions(target, options);
      const near = chooseRecommended(pickChannels(usable.filter((build) => build.game_versions.some((version) => siblings.includes(version)))), options || {}).data;
      if (near && await acceptsTarget(near, loader, target)) {
        next = near;
        builtFor = near.game_versions.filter(isRealGameVersion).pop() || "";
      }
    }
    const sample = next || usable[0];
    if (!sample) continue;
    try {
      const response = await fetch(modFileOf(sample).url);
      if (!response.ok) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const { mods } = await JarTools.readMods(bytes, loader);
      const mod = mods.find((item) => item.id === modId || item.provides.includes(modId));
      if (local && !JarTools.sameOrigin(local.origin, JarTools.originOf(mod || mods[0], JarTools.openZip(bytes).map((item) => item.fileName)))) {
        local.otherMods.push(project.id);
        continue;
      }
      if (!mod) continue;
      const row = exactRow({ path: "", displayName: project.title, mod: project.title }, project, null, next, target);
      row.recommendedModVersion = next ? mod.version : "";
      row.builtFor = builtFor;
      row.customBuild = !!local && JarTools.isCustomBuild({ name: modName, version: local.modVersion, about: local.modAbout }, mod);
      if (!next) row.prereleaseOnly = (forTarget.beta || forTarget.alpha)?.version_type;
      return row;
    } catch {
    }
  }
  return null;
}

async function buildSameIdRow(entry, loader, target, options, apiKey) {
  entry.otherMods = [];
  const found = await findModById(entry.modId, entry.modName, loader, target, { ...options, modrinthApiKey: apiKey }, false, entry);
  if (!found) return null;
  const mod = entry.fileName.split("/").pop();
  const onTarget = !!entry.gameRelation && JarTools.matchesRange(target, entry.gameRelation) === true;
  const newer = !!found.recommendedModVersion && JarTools.compareVersions(found.recommendedModVersion, entry.modVersion) > 0;
  const updateAvailable = found.updateAvailable && (found.customBuild ? !onTarget : newer || !onTarget);
  return {
    ...found,
    path: entry.fileName,
    displayName: mod,
    mod,
    sameId: true,
    onTarget,
    updateAvailable,
    matchFound: updateAvailable,
    dependencies: updateAvailable ? found.dependencies : [],
    installedVersion: onTarget ? target : "Unknown",
    currentLabel: `${entry.modVersion || "Unknown"}${entry.gameRelation ? ` (MC ${entry.gameRelation.range.join(" or ")})` : ""}`
  };
}

async function buildCurseforgeRows(entries, loader, target, options) {
  const rows = new Map();
  const apiKey = resolveApiKey(options, "curseforgeApiKey");
  const known = entries.filter((entry) => entry.fingerprint);
  if (!apiKey || !known.length || !compatibleLoaders(loader).length || !isRealGameVersion(target)) return rows;

  let matches = [];
  try {
    const response = await fetch("https://api.curseforge.com/v1/fingerprints/432", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ fingerprints: known.map((entry) => entry.fingerprint) })
    });
    if (response.ok) matches = (await response.json()).data?.exactMatches || [];
  } catch {
    return rows;
  }

  const byFingerprint = new Map(matches.map((match) => [match.file?.fileFingerprint, match]));
  for (const entry of known) {
    const match = byFingerprint.get(entry.fingerprint);
    if (!match) continue;
    const project = await curseforgeGetMod(match.id, apiKey);
    const files = await curseforgeFetch(`/v1/mods/${match.id}/files?pageSize=50&gameVersion=${encodeURIComponent(target)}`, apiKey);
    const candidates = (Array.isArray(files) ? files : [])
      .filter((file) => curseforgeSupportsTargetVersion(file, target) && curseforgeSupportsLoader(file, loader));
    const picked = chooseCurseforgeRecommended(candidates, options).file;
    const onTarget = (match.file.gameVersions || []).includes(target);
    const newer = picked && picked.id !== match.file.id && (!onTarget || new Date(picked.fileDate) > new Date(match.file.fileDate));
    const mod = entry.fileName.split("/").pop();
    const site = project?.links?.websiteUrl || null;
    rows.set(entry, {
      sourceType: "jar", classification: "jar-mod", path: entry.fileName, displayName: mod, mod,
      exact: true, provider: "curseforge", projectId: `curseforge-${match.id}`,
      installedVersion: onTarget ? target : extractMinecraftVersionFromCurseForgeFile(match.file) || "Unknown",
      madeFor: (match.file.gameVersions || []).filter(isRealGameVersion),
      currentLabel: match.file.displayName || match.file.fileName,
      onTarget, updateAvailable: !!newer && !!picked.downloadUrl, matchFound: !!newer && !!picked.downloadUrl,
      match: project?.name || null, slug: project?.slug || null, projectUrl: site,
      manualOnly: !!newer && !picked.downloadUrl,
      url: newer ? picked.downloadUrl || null : null,
      recommendedFileName: newer ? picked.fileName : null,
      recommendedSha1: newer ? picked.hashes?.find((hash) => hash.algo === 1)?.value || null : null,
      searchedVersion: newer ? target : null,
      lastUpdated: (newer ? picked : match.file).fileDate || null,
      dependencies: [], status: newer ? "update-available" : onTarget ? "up-to-date" : "not-found"
    });
  }
  return rows;
}

function isRealGameVersion(version) {
  return /^\d+(\.\d+)+$/.test(String(version || ""));
}

async function findMissingDependencies(results, loader, target, options, apiKey) {
  const loaders = compatibleLoaders(loader);
  const present = new Set(results.map((row) => row.projectId).filter(Boolean));
  if (loader === "quilt" && present.has("qvIfYCYJ")) present.add("P7dR8mSH");
  const added = [];
  let pending = results.filter((row) => row.exact && (row.updateAvailable || row.onTarget));

  while (pending.length) {
    const versionIds = [...new Set(pending.flatMap((row) => row.dependencies)
      .filter((dep) => dep.dependency_type === "required" && !dep.project_id && dep.version_id)
      .map((dep) => dep.version_id))];
    const versions = versionIds.length ? await modrinthByIds("versions", versionIds, apiKey) : new Map();
    const wanted = new Map();
    for (const row of pending) {
      for (const dep of row.dependencies) {
        const id = dep.project_id || versions.get(dep.version_id)?.project_id;
        if (dep.dependency_type !== "required" || !id || present.has(id)) continue;
        if (!wanted.has(id)) wanted.set(id, []);
        wanted.get(id).push(row.match || row.mod);
      }
    }
    if (!wanted.size) break;

    const projects = await modrinthByIds("projects", [...wanted.keys()], apiKey);
    pending = [];
    for (const [id, requiredBy] of wanted) {
      present.add(id);
      if (projects.has(id) && !projects.get(id).loaders.some((name) => loaders.includes(name))) continue;
      const query = `loaders=${encodeURIComponent(JSON.stringify(loaders))}&game_versions=${encodeURIComponent(JSON.stringify([target]))}`;
      const builds = await modrinthRequest(`project/${id}/version?${query}`, apiKey);
      const channels = pickChannels(builds);
      let next = chooseRecommended(channels, options).data || channels.beta || channels.alpha;
      let builtFor = "";
      const siblings = next ? [] : siblingVersions(target, options);
      if (siblings.length) {
        const nearQuery = `loaders=${encodeURIComponent(JSON.stringify(loaders))}&game_versions=${encodeURIComponent(JSON.stringify(siblings))}`;
        const near = chooseRecommended(pickChannels(await modrinthRequest(`project/${id}/version?${nearQuery}`, apiKey)), options).data;
        if (near && await acceptsTarget(near, loader, target)) {
          next = near;
          builtFor = near.game_versions.filter(isRealGameVersion).pop() || "";
        }
      }
      const project = projects.get(id);
      const title = project?.title || id;
      const row = exactRow({ path: "", displayName: title, mod: title }, project, null, next, target);
      row.addedDependency = true;
      row.builtFor = builtFor;
      row.requiredBy = [...new Set(requiredBy)].join(", ");
      added.push(row);
      if (next) pending.push(row);
    }
  }
  return added;
}

async function scanEntries(entries, fileName, options = {}, progress = () => {}) {
  const scanOptions = { ...DEFAULT_OPTIONS, ...(options || {}) };
  scanOptions.targetVersion = normalizeLegacyVersion(scanOptions.targetVersion);
  scanOptions.minecraftVersionDatabase = sanitizeMinecraftVersionDatabase(scanOptions.minecraftVersionDatabase);

  const manifestEntry = entries.find((entry) => entry.fileName.toLowerCase() === "manifest.json" && entry.data);
  const modrinthIndexEntry = entries.find((entry) => entry.fileName.toLowerCase() === "modrinth.index.json" && entry.data);
  const modlistEntry = entries.find((entry) => entry.fileName.toLowerCase() === "modlist.html" && entry.data);

  const manifest = manifestEntry ? safeJsonParse(textFromBytes(manifestEntry.data)) : null;
  const modrinthIndex = modrinthIndexEntry ? safeJsonParse(textFromBytes(modrinthIndexEntry.data)) : null;
  const modlistHtml = modlistEntry ? textFromBytes(modlistEntry.data) : null;
  const modlistItems = modlistHtml ? extractAnchorsFromHtml(modlistHtml) : [];
  const manifestFiles = Array.isArray(manifest?.files) ? manifest.files : [];

  const jarEntries = entries.filter((entry) => entry.fileName.toLowerCase().endsWith(".jar"));
  const jarNames = jarEntries.map((entry) => entry.fileName.split("/").pop());

  const lookupKey = resolveApiKey(scanOptions, "modrinthApiKey");
  progress(8, "Identifying mods", `${jarEntries.length} JAR files`);
  const identified = await identifyJars(jarEntries, lookupKey);
  const detectedLoader = scanOptions.loaderOverride || (manifest || modrinthIndex
    ? detectLoader(manifest, modrinthIndex, jarNames)
    : detectLoaderFromJars(jarEntries, identified) || detectLoader(manifest, modrinthIndex, jarNames));
  const detectedGameVersion = manifest || modrinthIndex
    ? detectGameVersion(manifest, modrinthIndex, jarNames)
    : detectGameVersionFromJars(identified) || detectGameVersion(manifest, modrinthIndex, jarNames);
  const versionSearchPath = buildVersionSearchPath(scanOptions.minecraftVersionDatabase, scanOptions.targetVersion, detectedGameVersion, scanOptions.reverseCompatible !== false);

  const results = [];
  const seenKeys = new Set();

  const totalWork = Math.max(1, jarEntries.length + modlistItems.length + manifestFiles.length + 4);
  let workDone = 0;
  const bump = (label, subtext = "") => {
    workDone += 1;
    const percent = 12 + Math.min(80, (workDone / totalWork) * 80);
    progress(percent, label, subtext);
  };

  bump("Parsed pack metadata", `Loader: ${detectedLoader} | Source MC: ${detectedGameVersion} | Target: ${scanOptions.targetVersion || detectedGameVersion || "Auto"}`);

  const exactTarget = versionSearchPath[0] || "";
  const exactRows = await buildExactRows(jarEntries, identified, detectedLoader, exactTarget, scanOptions, lookupKey);
  const curseforgeRows = await buildCurseforgeRows(jarEntries.filter((entry) => !identified[entry.sha512]), detectedLoader, exactTarget, scanOptions);
  for (const [entry, row] of curseforgeRows) exactRows.set(entry, row);

  const unlisted = jarEntries.filter((entry) => !exactRows.has(entry));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let entry = unlisted.shift(); entry; entry = unlisted.shift()) {
      const row = await buildSameIdRow(entry, detectedLoader, exactTarget, scanOptions, lookupKey)
        || await buildGithubRow(entry, detectedLoader, exactTarget, scanOptions);
      if (row) exactRows.set(entry, row);
    }
  }));

  for (let i = 0; i < jarEntries.length; i++) {
    const entry = jarEntries[i];
    const mod = entry.fileName.split("/").pop();
    const knownRow = exactRows.get(entry);
    if (knownRow) {
      results.push(knownRow);
      seenKeys.add(`jar:${mod.toLowerCase()}`);
      bump("Checking exact matches", `${i + 1}/${jarEntries.length} processed`);
      continue;
    }
    const parsed = { ...parseJarName(mod), modId: entry.modId, modName: entry.modName };
    const base = { sourceType: "jar", path: entry.fileName, displayName: mod, mod, classification: "jar-mod" };
    let row = await enrichLookup(base, parsed, detectedLoader, versionSearchPath, scanOptions);
    if (row.provider === "modrinth" && row.projectId && await guessIsWrong(entry, row.projectId, detectedLoader, lookupKey)) row = { ...base, matchFound: false, url: null, status: "not-found" };
    if (!entry.gameRelation) {
      const guess = inferGameVersion(entry, scanOptions);
      if (guess) {
        row.inferredFor = guess;
        row.installedVersion = guess;
        row.currentLabel = `${entry.modVersion || "Unknown"} (MC ${guess})`;
        if (isRealGameVersion(exactTarget)) row.worksOnTarget = guess === exactTarget;
      }
    }
    if (entry.gameRelation && isRealGameVersion(exactTarget)) {
      row.worksOnTarget = JarTools.matchesRange(exactTarget, entry.gameRelation) === true;
      row.currentLabel = `${entry.modVersion || "Unknown"} (MC ${entry.gameRelation.range.join(" or ")})`;
    }
    row.homepage = entry.origin?.repos?.[0] && !entry.deadRepo ? `https://${entry.origin.repos[0]}` : "";
    results.push(row);
    seenKeys.add(`jar:${mod.toLowerCase()}`);
    bump("Scanning JAR mods", `${i + 1}/${jarEntries.length} processed`);
  }

  if (manifestFiles.length) {
    const apiKey = resolveApiKey(scanOptions, "curseforgeApiKey");
    for (let i = 0; i < manifestFiles.length; i++) {
      const fileRef = manifestFiles[i] || {};
      const displayItem = modlistItems[i] || null;
      const cfMod = apiKey ? await curseforgeGetMod(fileRef.projectID, apiKey) : null;
      const cfFile = apiKey ? await curseforgeGetFile(fileRef.projectID, fileRef.fileID, apiKey) : null;

      const displayName = String(cfMod?.name || displayItem?.text || `Project ${fileRef.projectID || i + 1}`).trim();
      const listedUrl = displayItem?.href || cfMod?.links?.websiteUrl || null;
      const installedVersion = apiKey
        ? (extractMinecraftVersionFromCurseForgeFile(cfFile) || "Unknown")
        : "ADD CURSEFORGE API";
      const parsed = parseHumanName(displayName);

      results.push(await enrichLookup({
        sourceType: "modlist.html",
        path: "modlist.html",
        displayName,
        mod: displayName,
        listedUrl,
        classification: "html-listed-mod",
        curseforgeProjectId: fileRef.projectID || null,
        curseforgeFileId: fileRef.fileID || null,
        installedVersionSource: apiKey && cfFile ? "curseforge-manifest" : apiKey ? "modlist-fallback" : "curseforge-api-missing"
      }, { ...parsed, installedVersion }, detectedLoader, versionSearchPath, scanOptions));

      seenKeys.add(`modlist:${displayName.toLowerCase()}`);
      if (displayItem?.text) seenKeys.add(`modlist:${displayItem.text.toLowerCase()}`);
      if (fileRef.projectID) seenKeys.add(`cf:${fileRef.projectID}`);
      bump("Scanning CurseForge manifest", `${i + 1}/${manifestFiles.length} processed`);
    }
  } else {
    for (let i = 0; i < modlistItems.length; i++) {
      const item = modlistItems[i];
      const key = `modlist:${item.text.toLowerCase()}`;
      if (!seenKeys.has(key)) {
        const parsed = parseHumanName(item.text);
        results.push(await enrichLookup({
          sourceType: "modlist.html",
          path: "modlist.html",
          displayName: item.text,
          mod: item.text,
          listedUrl: item.href || null,
          classification: "html-listed-mod",
          installedVersionSource: "modlist-fallback"
        }, parsed, detectedLoader, versionSearchPath, scanOptions));
        seenKeys.add(key);
      }
      bump("Scanning modlist.html", `${i + 1}/${modlistItems.length} processed`);
    }
  }

  if (results.some((row) => row.exact)) {
    progress(93, "Checking required mods", "Looking for new dependencies");
    results.push(...await findMissingDependencies(results, detectedLoader, exactTarget, scanOptions, lookupKey));
  }

  const jarByPath = new Map(jarEntries.map((entry) => [entry.fileName, entry]));
  for (const row of results) {
    const entry = row.path && jarByPath.get(row.path);
    if (!entry?.modId) continue;
    row.modName = entry.modName;
    row.modVersion = entry.modVersion;
    if (!entry.gameRelation) continue;
    row.declaredFor = entry.gameRelation.range.join(" or ");
    row.declaresTarget = isRealGameVersion(exactTarget) && JarTools.matchesRange(exactTarget, entry.gameRelation) === true;
  }

  progress(95, "Looking for alternatives", "For mods without a match");
  await addAlternatives(results, jarEntries, detectedLoader, exactTarget, scanOptions);

  const overrideEntries = entries.filter((entry) => entry.fileName.toLowerCase().startsWith("overrides/"));
  for (const entry of overrideEntries) {
    const lower = entry.fileName.toLowerCase();
    if (lower.endsWith("/") || lower.endsWith(".jar")) continue;
    const rel = entry.fileName.replace(/^overrides\//i, "");
    const displayName = rel.split("/").pop();
    const ext = displayName.includes(".") ? displayName.split(".").pop().toLowerCase() : "";
    results.push({
      sourceType: "override-file",
      path: entry.fileName,
      displayName,
      mod: displayName,
      slugGuess: "",
      installedVersion: ext ? `File: .${ext}` : "File",
      query: "",
      matchFound: false,
      match: null,
      slug: null,
      url: null,
      lastUpdated: null,
      latestRelease: null,
      latestBeta: null,
      latestAlpha: null,
      recommended: null,
      recommendedType: null,
      searchedVersion: null,
      status: "override-file",
      overrideCategory: classifyOverridePath(entry.fileName),
      classification: "override"
    });
  }

  bump("Classifying overrides", `${overrideEntries.length} override paths scanned`);
  const curseforgeApiKey = resolveApiKey(scanOptions, "curseforgeApiKey");
  const modrinthApiKey = resolveApiKey(scanOptions, "modrinthApiKey");
  bump(
    "Checking API settings",
    `CurseForge: ${curseforgeApiKey ? "present" : "ADD CURSEFORGE API"} | Modrinth: ${modrinthApiKey ? "present" : "blank"}`
  );
  progress(96, "Finalizing results", `${results.length} total rows`);

  return {
    fileName: fileName || null,
    count: results.length,
    manifestType: manifest ? "curseforge-manifest" : modrinthIndex ? "modrinth-index" : modlistHtml ? "curseforge-modlist" : "jar-scan",
    manifestSummary: manifest?.files?.length || modrinthIndex?.files?.length || 0,
    modlistCount: modlistItems.length,
    detectedLoader,
    loaderChanged: !!scanOptions.loaderOverride,
    detectedGameVersion,
    targetVersion: scanOptions.targetVersion || detectedGameVersion || "",
    versionSearchPath,
    parsedCurseForgeIds: manifest?.files?.length || 0,
    results
  };
}

async function scanFolder(folderEntries, fileName, options = {}, progress = () => {}) {
  const scanOptions = { ...DEFAULT_OPTIONS, ...(options || {}) };
  progress(5, "Reading folder", fileName || "Preparing folder");
  const encoder = new TextEncoder();
  const entries = (folderEntries || []).map((entry) => {
    const hasBytes = Array.isArray(entry?.bytes) && entry.bytes.length > 0;
    const hasText = typeof entry?.text === "string" && entry.text.length > 0;
    const data = hasBytes ? new Uint8Array(entry.bytes) : hasText ? encoder.encode(entry.text) : null;
    return {
      fileName: String(entry.fileName || entry.path || "").replace(/^\/+/, ""),
      data,
      sha512: entry.sha512 || "",
      loaders: Array.isArray(entry.loaders) ? entry.loaders : [],
      modId: entry.modId || "",
      modName: entry.modName || "",
      modVersion: entry.modVersion || "",
      gameRelation: entry.gameRelation || null,
      loaderRelations: Array.isArray(entry.loaderRelations) ? entry.loaderRelations : [],
      modAbout: entry.modAbout || "",
      modAuthors: Array.isArray(entry.modAuthors) ? entry.modAuthors : [],
      origin: entry.origin || null,
      fingerprint: entry.fingerprint || 0
    };
  });
  return scanEntries(entries, fileName, scanOptions, progress);
}

async function getMinimumFabricLoaderVersion(gameVersion) {
  const target = normalizeLegacyVersion(gameVersion || "");
  if (!target) throw new Error("Target Minecraft version is required");

  const list = await cachedFetchJson(
    `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(target)}`,
    `fabric_loader_min_any_${normalizeNameForSearch(target)}`
  );

  const candidates = (Array.isArray(list) ? list : [])
    .map((item) => ({
      version: String(item?.loader?.version || "").trim()
    }))
    .filter((item) => !!item.version);

  if (!candidates.length) return null;
  candidates.sort((a, b) => compareLooseVersions(a.version, b.version));
  return candidates[0]?.version || null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "OPEN_ROADMAP_PAGE") {
    chrome.tabs.create({ url: chrome.runtime.getURL("roadmap.html") }, () => {
      sendResponse({ ok: !chrome.runtime.lastError });
    });
    return true;
  }

  if (msg?.type === "OPEN_SETTINGS_PAGE") {
    chrome.tabs.create({ url: chrome.runtime.getURL("options.html") }, () => {
      sendResponse({ ok: !chrome.runtime.lastError });
    });
    return true;
  }

  if (msg?.type === "CHECK_FOR_UPDATE") {
    checkForUpdate().then((result) => sendResponse({ ok: true, result }), () => sendResponse({ ok: false }));
    return true;
  }

  if (msg?.type === "REFRESH_GAME_VERSIONS") {
    refreshGameVersions().catch(() => {}).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg?.type === "FETCH_GITHUB_FILE") {
    fetchGithubFile(String(msg.url || "")).then((result) => sendResponse({ ok: true, result }), (error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  if (msg?.type === "FIND_MOD_BY_ID" || msg?.type === "LIST_BUILDS") {
    const work = msg.type === "LIST_BUILDS"
      ? listBuilds(msg.projectId, msg.loader, msg.target, msg.options)
      : findModById(msg.modId, msg.modName, msg.loader, msg.target, msg.options, msg.allowPrerelease);
    work.then((result) => sendResponse({ ok: true, result }), (error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  if (msg?.type === "GET_MIN_FABRIC_LOADER_VERSION") {
    (async () => {
      try {
        const version = await getMinimumFabricLoaderVersion(msg?.gameVersion || "");
        if (!version) {
          sendResponse({ ok: false, error: "No Fabric Loader version was found for the selected Minecraft version." });
          return;
        }
        sendResponse({ ok: true, version });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || String(error) });
      }
    })();
    return true;
  }

  return false;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "scan-progress") return;
  port.onMessage.addListener(async (msg) => {
    if (msg?.type !== "SCAN_FOLDER_WITH_PROGRESS") return;
    const sendProgress = (percent, label, subtext = "") => {
      try { port.postMessage({ type: "progress", percent, label, subtext }); } catch {}
    };
    try {
      sendProgress(1, "Starting scan", msg.fileName || "");
      const result = await scanFolder(msg.entries, msg.fileName, msg.options, sendProgress);
      sendProgress(100, "Done", `${result.count || 0} rows ready`);
      port.postMessage({ type: "result", payload: result });
    } catch (error) {
      port.postMessage({ type: "error", error: error?.message || String(error) });
    }
  });
});
