const JarTools = (() => {
  function openZip(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("Could not find ZIP central directory");

    const entries = [];
    let ptr = view.getUint32(end + 16, true);
    while (ptr + 46 <= end && view.getUint32(ptr, true) === 0x02014b50) {
      const method = view.getUint16(ptr + 10, true);
      const size = view.getUint32(ptr + 20, true);
      const nameLength = view.getUint16(ptr + 28, true);
      const offset = view.getUint32(ptr + 42, true);
      const fileName = new TextDecoder().decode(bytes.subarray(ptr + 46, ptr + 46 + nameLength));
      entries.push({
        fileName,
        read: async () => {
          const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
          const data = bytes.slice(start, start + size);
          if (method === 0) return data;
          if (method !== 8) throw new Error(`Unsupported compression method: ${method}`);
          const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          return new Uint8Array(await new Response(stream).arrayBuffer());
        }
      });
      ptr += 46 + nameLength + view.getUint16(ptr + 30, true) + view.getUint16(ptr + 32, true);
    }
    return entries;
  }

  async function sha512Hex(bytes) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-512", bytes));
    return Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
  }

  const LOADER_FILES = {
    "quilt.mod.json": "quilt",
    "fabric.mod.json": "fabric",
    "META-INF/neoforge.mods.toml": "neoforge",
    "META-INF/mods.toml": "forge"
  };

  function parseLooseJson(text) {
    const clean = text.replace(/^\uFEFF/, "");
    try { return JSON.parse(clean); } catch {}
    const escaped = clean.replace(/"(?:[^"\\]|\\[\s\S])*"/g, (part) => part.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t"));
    return JSON.parse(escaped.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_m, string) => string || ""));
  }

  function fabricMods(json) {
    const list = (kind, value) => Object.entries(value || {}).map(([id, range]) => ({ id, kind, range: [].concat(range).map(String), style: "semver" }));
    return [{
      id: json.id,
      name: json.name || json.id,
      version: String(json.version || ""),
      authors: [].concat(json.authors || [], json.contributors || []).map((item) => item?.name || item),
      links: Object.values(json.contact || {}),
      about: String(json.description || ""),
      provides: Array.isArray(json.provides) ? json.provides : [],
      relations: [...list("requires", json.depends), ...list("breaks", json.breaks), ...list("optional", json.recommends), ...list("optional", json.suggests)]
    }];
  }

  function quiltMods(json) {
    const loader = json.quilt_loader || {};
    const list = (kind, value) => [].concat(value || []).flatMap((item) => {
      if (typeof item === "string") return [{ id: item, kind, range: ["*"], style: "semver" }];
      if (!item?.id || item.optional || item.unless) return [];
      const range = item.versions ?? item.version ?? "*";
      if (typeof range === "object" && !Array.isArray(range)) return [];
      return [{ id: item.id, kind, range: [].concat(range).map(String), style: "semver" }];
    });
    return [{
      id: loader.id,
      name: loader.metadata?.name || loader.id,
      version: String(loader.version || ""),
      authors: Object.keys(loader.metadata?.contributors || {}),
      links: Object.values(loader.metadata?.contact || {}),
      about: String(loader.metadata?.description || ""),
      provides: [].concat(loader.provides || []).map((item) => item?.id || item),
      relations: [...list("requires", loader.depends), ...list("breaks", loader.breaks)]
    }].map((mod) => ({ ...mod, relations: mod.relations.map((item) => ({ ...item, id: item.id.split(":").pop() })) }));
  }

  function forgeMods(text, jarVersion) {
    const mods = [];
    const relations = {};
    let current = null;
    const about = text.match(/^\s*description\s*=\s*(?:\'\'\'|"""|")([\s\S]*?)(?:\'\'\'|"""|"\s*$)/m)?.[1].trim() || "";
    const body = text.replace(/('''|""")[\s\S]*?\1/g, '""');
    for (const raw of body.split(/\r?\n/)) {
      const line = raw.trim();
      const table = line.match(/^\[\[?\s*([^\]]+?)\s*\]\]?/);
      if (table) {
        const name = table[1].replace(/["']/g, "");
        if (name === "mods") mods.push(current = {});
        else if (/^dependencies\./.test(name)) (relations[name.slice(13).trim()] ||= []).push(current = {});
        else current = null;
        continue;
      }
      const pair = line.match(/^["']?([\w-]+)["']?\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\s]+))/);
      if (pair && current) current[pair[1]] = pair[2] ?? pair[3] ?? pair[4];
    }
    return mods.filter((mod) => mod.modId).map((mod) => ({
      id: mod.modId,
      name: mod.displayName || mod.modId,
      version: String(mod.version || "").includes("${") ? jarVersion : String(mod.version || ""),
      authors: String(mod.authors || "").split(/,|&|;|\band\b/i),
      links: [mod.displayURL, mod.issueTrackerURL],
      about: mod === mods[0] ? about : "",
      provides: [],
      relations: (relations[mod.modId] || []).filter((dep) => dep.modId && dep.side !== "SERVER").flatMap((dep) => {
        const type = String(dep.type || (dep.mandatory === "true" ? "required" : "optional")).toLowerCase();
        const kind = { required: "requires", optional: "optional", incompatible: "breaks" }[type];
        return kind ? [{ id: dep.modId, kind, range: [dep.versionRange || "*"], style: "maven" }] : [];
      })
    }));
  }

  async function readMods(bytes, loader, depth = 0) {
    const entries = new Map(openZip(bytes).map((entry) => [entry.fileName, entry]));
    const text = async (name) => new TextDecoder().decode(await entries.get(name).read());
    const order = {
      fabric: ["fabric.mod.json"],
      quilt: ["quilt.mod.json", "fabric.mod.json"],
      neoforge: ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"],
      forge: ["META-INF/mods.toml"]
    }[loader] || Object.keys(LOADER_FILES);
    const file = order.find((name) => entries.has(name));
    let mods = [];
    let packed = [];
    if (file?.endsWith(".json")) {
      const json = parseLooseJson(await text(file));
      mods = file === "quilt.mod.json" ? quiltMods(json) : fabricMods(json);
      packed = (json.jars || json.quilt_loader?.jars || []).map((item) => item?.file || item);
    } else if (file) {
      const manifest = entries.has("META-INF/MANIFEST.MF") ? await text("META-INF/MANIFEST.MF") : "";
      mods = forgeMods(await text(file), (manifest.match(/^Implementation-Version:\s*(.+)$/m)?.[1] || "").trim());
    }
    if (entries.has("META-INF/jarjar/metadata.json")) {
      packed.push(...(parseLooseJson(await text("META-INF/jarjar/metadata.json")).jars || []).map((item) => item.path));
    }
    const inside = [];
    if (depth < 4) {
      for (const name of new Set(packed)) {
        if (!entries.has(name)) continue;
        const nested = await readMods(await entries.get(name).read(), loader, depth + 1).catch(() => null);
        if (nested) inside.push(...nested.mods, ...nested.inside);
      }
    }
    return { mods, inside };
  }

  const NO_AUTHOR = new Set(["", "me", "you", "unknown", "author", "authors", "yourname", "examplemod"]);
  const SHARED_CODE = /^(META-INF|assets|data|kotlinx?|com\/example|net\/(minecraft|minecraftforge|neoforged|fabricmc)|org\/(apache|json|spongepowered|jetbrains|slf4j|objectweb)|com\/(google|electronwill|llamalad7|mojang))(\/|$)/;

  function originOf(mod, fileNames) {
    const folders = fileNames.filter((name) => name.endsWith(".class"))
      .map((name) => name.match(/^((?:(?:io|com|net|org)\/(?:github|gitlab)\/)?[^/]+\/[^/]+)\/.+/)?.[1] || "");
    return {
      authors: [...new Set((mod?.authors || []).map((name) => String(name).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")))].filter((name) => !NO_AUTHOR.has(name)),
      repos: [...new Set((mod?.links || []).map((link) => String(link || "").toLowerCase().match(/(?:github|gitlab)\.com\/[\w.-]+\/[\w.-]+/)?.[0]?.replace(/\.git$/, "")))]
        .filter((repo) => repo && !repo.includes("/fabricmc/fabric-example")),
      pages: [...new Set((mod?.links || []).map((link) => String(link || "").toLowerCase().match(/^https?:\/\/(?:www\.)?([^/]+\/[^?#]*[^/?#])/)?.[1]))]
        .filter((page) => page && !/fabricmc|minecraftforge|neoforged|example/.test(page)),
      folders: [...new Set(folders)].filter((folder) => folder && !SHARED_CODE.test(folder)).slice(0, 400)
    };
  }

  function sameOrigin(a, b) {
    return ["authors", "repos", "pages", "folders"].some((key) => a?.[key]?.some((value) => b?.[key]?.includes(value)));
  }

  function isCustomBuild(mod, official) {
    const says = (item) => /\b(custom|customi[sz]ed|modified|patched|unofficial)\b/i.test(`${item?.name} ${item?.version}`)
      || /\b(customi[sz]ed|modified|patched|unofficial) (build|version)\b|\bnot an official\b/i.test(item?.about || "");
    return says(mod) && !says(official);
  }

  async function describeJar(bytes, options = {}) {
    const info = { sha512: await sha512Hex(bytes), loaders: [], modId: "", modName: "", modVersion: "", gameRelation: null };
    if (options.fingerprint) info.fingerprint = curseforgeFingerprint(bytes);
    try {
      const fileNames = openZip(bytes).map((entry) => entry.fileName);
      info.loaders = fileNames.map((name) => LOADER_FILES[name]).filter(Boolean);
      const main = (await readMods(bytes, info.loaders[0], 4)).mods[0];
      info.modId = main?.id || "";
      info.modName = main?.name || "";
      info.modVersion = main?.version || "";
      info.modAbout = main?.about || "";
      info.modAuthors = [...new Set((main?.authors || []).map((name) => String(name).trim()).filter(Boolean))].slice(0, 5);
      info.origin = originOf(main, fileNames);
      info.loaderRelations = (main?.relations || []).filter((item) => ["forge", "neoforge"].includes(item.id));
      info.gameRelation = main?.relations.find((item) => item.id === "minecraft") || null;
    } catch {
    }
    return info;
  }

  function parseSemver(value) {
    const match = String(value).trim().replace(/^v(?=\d)/, "").match(/^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]*))?(?:\+.*)?$/);
    return match ? { numbers: match[1].split(".").map(Number), pre: match[2] ?? null } : null;
  }

  function comparePre(a, b) {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    const left = a.split(".");
    const right = b.split(".");
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      if (left[i] === right[i]) continue;
      if (left[i] === undefined) return -1;
      if (right[i] === undefined) return 1;
      const leftNumber = /^\d+$/.test(left[i]);
      const rightNumber = /^\d+$/.test(right[i]);
      if (leftNumber && rightNumber) return Math.sign(left[i] - right[i]);
      if (leftNumber !== rightNumber) return leftNumber ? -1 : 1;
      return left[i] < right[i] ? -1 : 1;
    }
    return 0;
  }

  function compareSemver(a, b) {
    for (let i = 0; i < Math.max(a.numbers.length, b.numbers.length); i++) {
      const diff = (a.numbers[i] || 0) - (b.numbers[i] || 0);
      if (diff) return Math.sign(diff);
    }
    return comparePre(a.pre, b.pre);
  }

  function matchesSemverTerm(version, term) {
    if (term === "*" || term === "") return true;
    const [, operator, rest] = term.match(/^(>=|<=|>|<|=|\^|~)?\s*(.*)$/);
    const have = parseSemver(version);
    if (/^\d+(\.\d+)*\.[xX*]/.test(rest) || /^[xX*]$/.test(rest)) {
      if (!have) return null;
      const fixed = rest.split(/\.[xX*]/)[0].split(".").map(Number);
      return /^[xX*]$/.test(rest) || fixed.every((number, index) => (have.numbers[index] || 0) === number);
    }
    const want = parseSemver(rest);
    if (!have || !want) return !operator || operator === "=" ? version === rest : null;
    const order = compareSemver(have, want);
    const same = (count) => Array.from({ length: count }).every((_, i) => (have.numbers[i] || 0) === (want.numbers[i] || 0));
    switch (operator) {
      case ">=": return order >= 0;
      case "<=": return order <= 0;
      case ">": return order > 0;
      case "<": return order < 0;
      case "^": return order >= 0 && same(1);
      case "~": return order >= 0 && same(2);
      default: return order === 0;
    }
  }

  function mavenTokens(value) {
    return [...String(value).toLowerCase().matchAll(/([.\-+_]?)(\d+|[a-z]+)/g)].map(([, separator, text]) => ({
      text: /^\d/.test(text) ? Number(text) : text,
      dash: separator === "-"
    }));
  }

  function compareMaven(a, b) {
    const qualifier = { alpha: -5, a: -5, beta: -4, b: -4, milestone: -3, m: -3, rc: -2, cr: -2, pre: -2, snapshot: -1, final: 0, ga: 0, release: 0 };
    const weight = (token) => {
      if (!token) return 0;
      return typeof token.text === "number" ? token.text : qualifier[token.text] ?? 0.5;
    };
    const left = mavenTokens(a);
    const right = mavenTokens(b);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const x = left[i];
      const y = right[i];
      if (typeof x?.text === "number" && typeof y?.text === "number" && x.dash !== y.dash) return x.dash ? -1 : 1;
      if (typeof x?.text === "string" && typeof y?.text === "string" && weight(x) === weight(y) && x.text !== y.text) {
        return x.text < y.text ? -1 : 1;
      }
      const diff = weight(x) - weight(y);
      if (diff) return Math.sign(diff);
    }
    return 0;
  }

  function matchesMaven(version, range) {
    const clean = range.replace(/\s+/g, "");
    if (!clean || clean === "*" || !/[[(]/.test(clean)) return true;
    if (!version || !/\d/.test(version)) return null;
    return [...clean.matchAll(/([[(])([^,\])]*)(,?)([^\])]*)([\])])/g)].some(([, open, low, comma, high, close]) => {
      if (!comma) return compareMaven(version, low) === 0;
      const above = !low || (open === "[" ? compareMaven(version, low) >= 0 : compareMaven(version, low) > 0);
      const below = !high || (close === "]" ? compareMaven(version, high) <= 0 : compareMaven(version, high) < 0);
      return above && below;
    });
  }

  function matchesRange(version, relation) {
    const results = relation.range.map((option) => {
      if (relation.style === "maven") return matchesMaven(version, option);
      return option.split("||").map((part) => {
        const terms = part.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1").split(/[\s,]+/).map((term) => matchesSemverTerm(version, term));
        return terms.includes(false) ? false : terms.includes(null) ? null : true;
      });
    }).flat();
    return results.includes(true) ? true : results.includes(null) ? null : false;
  }

  const LOADER_IDS = new Set(["fabricloader", "fabric-loader", "quilt_loader", "forge", "neoforge", "java", "mixinextras", "javafml", "lowcodefml"]);

  function findProblems(jars, gameVersion) {
    const installed = new Map([["minecraft", [{ version: gameVersion }]]]);
    for (const jar of jars) {
      for (const mod of [...jar.mods, ...jar.inside]) {
        for (const id of [mod.id, ...mod.provides]) {
          if (!installed.has(id)) installed.set(id, []);
          installed.get(id).push({ key: jar.key, version: mod.version, name: mod.name });
        }
      }
    }
    const problems = [];
    for (const jar of jars) {
      for (const mod of jar.mods) {
        for (const relation of mod.relations) {
          if (LOADER_IDS.has(relation.id) || (relation.kind === "optional" && relation.style !== "maven")) continue;
          const found = installed.get(relation.id) || [];
          const base = { key: jar.key, mod: mod.name, modId: mod.id, needs: relation.id, range: relation.range.join(" or "), relation };
          if (!found.length) {
            if (relation.kind === "requires") problems.push({ ...base, type: "missing" });
            continue;
          }
          const checks = found.map((item) => matchesRange(item.version, relation));
          const bad = relation.kind === "breaks" ? checks.includes(true) : checks.every((check) => check === false);
          if (bad) {
            const other = found.find((item, index) => (relation.kind === "breaks" ? checks[index] === true : true));
            problems.push({ ...base, type: relation.id === "minecraft" ? "game" : "version", otherKey: other.key, have: other.version, otherName: other.name });
          }
        }
      }
    }
    return problems;
  }

  function neededLoaderVersion(jars, loader) {
    const ids = { fabric: ["fabricloader", "fabric-loader"], quilt: ["quilt_loader"], forge: ["forge"], neoforge: ["neoforge"] }[loader] || [];
    return jars.flatMap((jar) => jar.mods).flatMap((mod) => mod.relations)
      .filter((relation) => relation.kind === "requires" && ids.includes(relation.id))
      .flatMap((relation) => relation.range.map((range) => range.match(relation.style === "maven" ? /^\s*\[\s*([\d.]+)/ : /(?:>=|\^|~)\s*([\d.]+)/)?.[1]))
      .filter(Boolean)
      .sort(compareMaven)
      .pop() || "";
  }

  function curseforgeFingerprint(bytes) {
    const keep = (byte) => byte !== 9 && byte !== 10 && byte !== 13 && byte !== 32;
    let length = 0;
    for (const byte of bytes) if (keep(byte)) length++;
    const multiply = 0x5bd1e995;
    let hash = (1 ^ length) >>> 0;
    let word = 0;
    let shift = 0;
    for (const byte of bytes) {
      if (!keep(byte)) continue;
      word |= byte << shift;
      shift += 8;
      if (shift === 32) {
        word = Math.imul(word, multiply);
        word = Math.imul(word ^ (word >>> 24), multiply);
        hash = Math.imul(hash, multiply) ^ word;
        word = 0;
        shift = 0;
      }
    }
    if (shift) hash = Math.imul(hash ^ word, multiply);
    hash = Math.imul(hash ^ (hash >>> 13), multiply);
    return (hash ^ (hash >>> 15)) >>> 0;
  }

  return { openZip, sha512Hex, readMods, describeJar, originOf, sameOrigin, isCustomBuild, matchesRange, compareVersions: compareMaven, findProblems, neededLoaderVersion, curseforgeFingerprint };
})();
