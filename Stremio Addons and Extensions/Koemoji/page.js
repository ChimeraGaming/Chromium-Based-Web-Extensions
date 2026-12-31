export const page = (version, languages, dots, maxDubs) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Koemoji - Anime Sub/Dub Detection</title>
<link rel="icon" type="image/png" href="/logo.png">
<style>
  :root { color-scheme: dark; --ground: #0f0d18; --field: #1b1828; --line: #2c2840; --text: #f4f2fb; --soft: #aea9c4; --main: #7b5bf5; --focus: #f5c542; }
  * { box-sizing: border-box; min-width: 0; }
  body { margin: 0; background: var(--ground); color: var(--text); font: 16px/1.55 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 40px 20px 72px; }
  header { display: flex; align-items: center; gap: 20px; margin-bottom: 20px; }
  header img { flex: none; width: clamp(84px, 12vw, 112px); height: auto; }
  h1 { margin: 0; font-size: clamp(34px, 5vw, 48px); line-height: 1.05; font-weight: 700; letter-spacing: -0.02em; }
  h1 span { display: block; margin-top: 8px; font-size: 0.5em; line-height: 1.2; letter-spacing: 0; color: #c9bfff; }
  h2 { margin: 0 0 14px; font-size: 22px; line-height: 1.2; }
  h3 { margin: 0; font-size: 17px; }
  p { margin: 12px 0; }
  .lead { max-width: 64ch; font-size: 18px; }
  .version { display: inline-block; margin: 14px 0 0; padding: 3px 12px; border: 1px solid var(--line); border-radius: 999px; font-size: 14px; color: var(--soft); }
  .dot { display: inline-block; width: 13px; height: 13px; border-radius: 50%; }
  .dot.yellow { background: #f5c542; }
  .dot.purple { background: #b06cf0; }
  .dot.green { background: #4fc26b; }
  .dot.blue { background: #4a9df8; }
  .dot.orange { background: #f58f3c; }
  .dot.red { background: #ee5a5a; }
  .dot.brown { background: #a36a45; }
  .dot.black { background: #17151f; box-shadow: 0 0 0 1px #8d87a6; }
  section { margin-top: 32px; padding-top: 30px; border-top: 1px solid var(--line); }
  small { display: block; max-width: 68ch; margin-top: 8px; font-size: 14px; line-height: 1.5; color: var(--soft); }
  a { color: #c3b3ff; }
  [hidden] { display: none !important; }
  :focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }

  label { display: block; margin: 22px 0 8px; font-weight: 600; }
  .check { display: flex; gap: 12px; align-items: center; font-weight: 500; cursor: pointer; }
  textarea, select { width: 100%; min-height: 48px; padding: 11px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--field); color: inherit; font: inherit; }
  select { appearance: none; padding-right: 44px; text-overflow: ellipsis; cursor: pointer; background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(-45deg, transparent 50%, currentColor 50%); background-size: 7px 7px; background-position: right 23px center, right 17px center; background-repeat: no-repeat; }
  select:hover, textarea:hover { border-color: #4a4468; }
  textarea { min-height: 96px; margin-bottom: 10px; }
  summary { padding: 12px 0; font-weight: 500; cursor: pointer; }
  input[type=checkbox] { flex: none; width: 22px; height: 22px; margin: 0; accent-color: var(--main); cursor: pointer; }
  #checkAll, #hideOther, #hideUnknown { appearance: none; width: 46px; height: 26px; border-radius: 999px; background: #3a3552 radial-gradient(circle at 13px 13px, #fff 9px, transparent 10px); }
  #checkAll:checked, #hideOther:checked, #hideUnknown:checked { background: var(--main) radial-gradient(circle at 33px 13px, #fff 9px, transparent 10px); }

  button { min-height: 46px; padding: 10px 22px; border: 0; border-radius: 999px; background: var(--main); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
  button:hover { background: #8d70ff; }
  button.second { background: #2b2740; }
  button.second:hover { background: #3a3554; }
  .buttons { display: flex; flex-wrap: wrap; gap: 10px; }

  #labels { display: grid; gap: 10px; margin-bottom: 12px; }
  .kind { display: grid; grid-template-columns: auto 3em minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--field); }
  .kind > span { grid-column: 3 / -1; color: var(--soft); }
  .kind select { background-color: var(--ground); }
  .kind select:nth-last-child(2) { grid-column: 3 / -1; }
  .color { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 10px 14px; }
  .color .dot { width: 20px; height: 20px; }
  .color::after { content: ""; margin-top: 3px; border: 5px solid transparent; border-top-color: currentColor; border-bottom: 0; }
  .remove { padding-inline: 16px; }
  .swatches { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
  .swatches button { display: grid; place-items: center; width: 46px; padding: 0; border: 2px solid transparent; background: none; }
  .swatches button:hover { background: #2b2740; }
  .swatches button[aria-pressed=true] { border-color: var(--text); }
  .swatches .dot { width: 24px; height: 24px; }

  #list, #found { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(165px, calc(50% - 5px)), 1fr)); grid-auto-rows: 1fr; gap: 10px; }
  #list:not(:empty) { margin-top: 18px; }
  #list label { gap: 10px; margin: 0; padding: 14px 12px; font-size: 15px; border: 1px solid var(--line); border-radius: 14px; background: var(--field); line-height: 1.3; }
  #list label:hover { border-color: #5a5282; }
  #list label:has(:checked) { border-color: var(--main); background: #221c3d; }
  #list label:not(:has(:checked)) span { color: var(--soft); }
  #list span { overflow-wrap: anywhere; }

  #found div { padding: 10px 14px; border-radius: 12px; background: var(--field); font-size: 14px; line-height: 1.35; overflow-wrap: anywhere; }
  #found span { display: block; color: var(--soft); }
  #found .bad, #meaning strong { color: #ffb4a8; }
  #meaning { margin: 14px 0 0; padding: 0; list-style: none; font-size: 14px; color: var(--soft); }
  #meaning li { margin: 4px 0; }

  #installs { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .install { padding: 18px; border-radius: 16px; background: var(--field); }
  .install h3 { display: flex; gap: 10px; align-items: center; margin-bottom: 14px; }
  .install .buttons button:first-child { flex: 1 0 100%; }
  .install .buttons button { flex: 1; padding-inline: 14px; white-space: nowrap; }

  #preview { margin-top: 20px; padding: 16px; border-radius: 20px; background: #0c0b20 url(https://images.metahub.space/background/medium/tt28306749/img) center / cover; }
  .panel { display: flex; flex-direction: column; max-width: 430px; margin: 0 auto; padding: 18px; border-radius: 18px; background: rgba(13, 11, 30, 0.9); }
  .panel h3 { margin-bottom: 14px; font-weight: 500; }
  .panel select { flex: none; border: 0; border-radius: 999px; background-color: #29254a; }
  #streams { flex: 1; max-height: 460px; margin-top: 8px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #4a4468 transparent; }
  .stream { display: flex; align-items: center; gap: 12px; padding: 14px 6px; }
  .stream div { flex: 1; overflow-wrap: anywhere; }
  .stream p { margin: 4px 0 0; white-space: pre-line; font-size: 13px; line-height: 1.45; color: #bdb8d2; }
  .stream i { display: grid; flex: none; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: #37325a; }
  .stream i::after { content: ""; margin-left: 3px; border: 6px solid transparent; border-left: 9px solid #fff; border-right: 0; }

  dialog { width: min(420px, calc(100vw - 32px)); padding: 26px; border: 1px solid var(--line); border-radius: 20px; background: #181525; color: inherit; }
  dialog::backdrop { background: rgba(6, 5, 12, 0.8); }
  dialog .buttons { align-items: center; margin-top: 18px; }
  progress { width: 100%; height: 10px; accent-color: var(--main); }

  @media (max-width: 520px) {
    .kind select, .kind select:nth-last-child(2) { grid-column: 1 / -1; order: 1; }
    .remove { grid-column: 4; }
    .swatches { order: 2; }
  }

  /* On wide screens the preview fills the right side, like the episode screen in Stremio. */
  @media (min-width: 1080px) {
    body { padding-right: 42vw; }
    main { padding: 56px 40px 88px; }
    #preview { position: fixed; inset: 0 0 0 auto; display: flex; align-items: center; justify-content: center; width: 42vw; margin: 0; padding: 32px; border-radius: 0; }
    .panel { width: 100%; max-width: 460px; height: min(760px, 100%); margin: 0; }
    #streams { max-height: none; }
  }
</style>
</head>
<body>
<main>
  <header>
    <img src="/logo.png" width="112" height="112" alt="">
    <h1>Koemoji <span>Anime Sub/Dub Detection</span></h1>
  </header>
  <p class="lead">Shows if anime streams from your other addons are <span id="leadSub"></span> Sub or <span id="leadDub"></span> Dub. In Japanese, koe is voice and moji is text.</p>
  <p class="version">Version ${version}</p>

  <dialog id="popup" aria-labelledby="step" aria-describedby="note">
    <h2 id="step" aria-live="polite">Contacting Stremio</h2>
    <progress id="bar" max="100" value="0" aria-label="Progress"></progress>
    <p id="note"></p>
    <div class="buttons">
      <a id="open" target="_blank" rel="noopener" hidden>Open the sign in page again</a>
      <button id="retry" hidden>Try again</button>
      <button id="cancel" class="second">Cancel</button>
    </div>
  </dialog>

  <section>
  <h2>Pick your addons</h2>
  <button id="find">Find my addons</button>
  <p><small>Opens Stremio so you can sign in. This page reads your addon list once and then forgets the sign in. It never sees your password and changes nothing in your account.</small></p>
  <p id="wait" role="status"></p>
  <div id="list"></div>

  <details>
    <summary>Add a link by hand</summary>
    <label for="links">Addon links, one per line</label>
    <textarea id="links" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="https://example.com/your-settings/manifest.json"></textarea>
    <button id="add" class="second">Add</button>
  </details>

  <p><small>Addon links can hold private account keys. They become part of your install link, so do not share it. The episode is also looked up on Torrentio for clues. Your links are not sent there.</small></p>
  </section>

  <section>
  <h2>Choose your settings</h2>
  <h3 id="labelsTitle">Labels</h3>
  <p><small>Click a dot to change its color. Sub always means Japanese audio. English is the default for Dub.</small></p>
  <div id="labels" role="group" aria-labelledby="labelsTitle"></div>
  <button id="addLanguage" class="second">+ Add language</button>
  <small>Up to ${maxDubs} dub languages, each with its own color. After you add your addons, this lists the languages found in their streams for a few anime. Some may only be subtitles.</small>
  <p id="languageNote" role="status" hidden></p>

  <label for="mode">In the Stremio episode dropdown</label>
  <select id="mode">
    <option value="split">Anime Sub and Anime Dub, so I can pick one</option>
    <option value="all">One entry with everything labeled</option>
  </select>
  <small id="modeNote">Stremio shows one dropdown entry per addon, so this installs two. Each shows only streams with a matching label, for anime only, with ready to play streams on top. All your dub languages are in Anime Dub. A file with both Japanese and dub audio is in each one, and you pick the audio track in the player. Keep your other addons for everything else.</small>

  <div id="allOnly">
  <label for="first">Show first</label>
  <select id="first">
    <option value="none">Ready to play streams</option>
    <option value="sub">Sub</option>
    <option value="dub">Dub</option>
  </select>

  <label class="check"><input type="checkbox" id="hideOther"> Only show <span id="shown">English</span> and Japanese</label>
  <small>Japanese is the most common language for anime. Ticking this hides streams marked as any other language.</small>

  <label class="check"><input type="checkbox" id="hideUnknown"> Hide streams that do not say Sub or Dub</label>

  </div>

  <label for="checkAll">Audio check</label>
  <small>The first few ready to play streams are opened to read their real audio languages. Checked labels get a ✓. Each one checked can be added to your debrid account's list, the same as when you play it. Streams that are not downloaded yet are never opened.</small>
  <label class="check"><input type="checkbox" id="checkAll"> Check all ready to play streams</label>
  <small>More accurate, but streams can take up to about 40 seconds to show, and many more can be added to your debrid account's list.</small>

  </section>

  <section>
  <h2>Try it</h2>
  <p>See your own streams for one episode before you install.</p>
  <button id="test">Test my addons</button>
  <p id="testStatus" role="status"></p>
  <div id="results" hidden>
    <div id="found"></div>
    <ul id="meaning"></ul>
    <small id="clues"></small>
  </div>
  <div id="preview">
    <div class="panel">
      <h3>S1 E1 · Stranger Waking</h3>
      <select id="entry" aria-label="Addon"></select>
      <div id="streams" tabindex="0" role="region" aria-label="Streams"></div>
      <small id="previewNote">Example streams. Press Test my addons to see your own.</small>
    </div>
  </div>
  </section>

  <section>
  <h2>Install in Stremio</h2>
  <div id="installs"></div>
  <p id="status" role="status"></p>
  </section>

  <section>
  <p><small>This may not catch every stream. Labels only go by the release names, file names and language tags your addons send, plus release names from Torrentio. The video itself is only checked for streams with a ✓. A ? means the release did not say it outright. Streams with no label had nothing to go on.</small></p>
  </section>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  const LINK_API = "https://link.stremio.com/api/v2";
  // Messages show next to the button that was pressed.
  let place = "status";
  const say = (text) => { $(place).textContent = text; };

  const OWN_ID = "community.chimeragaming.subdub";
  let list = [];

  function draw() {
    $("list").textContent = "";
    list.forEach((item) => {
      const row = document.createElement("label");
      row.className = "check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = item.on;
      box.onchange = () => { item.on = box.checked; drawLanguages(); };
      const name = document.createElement("span");
      name.textContent = item.name;
      row.append(box, name);
      $("list").append(row);
    });
  }

  const COMMON = ${JSON.stringify(languages)};
  const DOTS = ${JSON.stringify(dots)};
  const MAX_DUBS = ${maxDubs};
  const SAMPLES = ["tt2560140:1:1", "tt33258199:1:6", "tt28306749:1:1"];

  let sub = "yellow";
  let dubs = [["English", "purple"]];

  const dot = (color) => {
    const item = document.createElement("span");
    item.className = "dot " + color;
    return item;
  };

  const colors = () => [sub, ...dubs.map(([, color]) => color)];
  const setColor = (i, color) => { if (i) dubs[i - 1][1] = color; else sub = color; };

  function languageNames() {
    const found = new Set(list.filter((item) => item.on).flatMap((item) => item.languages || []));
    found.delete("English");
    const names = found.size ? [...found] : COMMON.slice(1);
    return ["English", ...new Set([...names, ...dubs.map(([name]) => name).filter((name) => name !== "English")].sort())];
  }

  // Row 0 is Sub. Every dub language has its own row after it.
  function labelRow(name, i) {
    const row = document.createElement("div");
    row.className = "kind";
    const color = colors()[i];
    const title = i ? name + " Dub" : "Sub";

    const swatches = document.createElement("div");
    swatches.className = "swatches";
    swatches.hidden = true;
    Object.keys(DOTS).forEach((item) => {
      const button = document.createElement("button");
      button.title = item[0].toUpperCase() + item.slice(1);
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", item === color);
      button.append(dot(item));
      button.onclick = () => {
        // A color that is already in use trades places, so no two labels look the same.
        const other = colors().indexOf(item);
        if (other >= 0) setColor(other, color);
        setColor(i, item);
        drawLanguages();
        $("labels").children[i].querySelector(".color").focus();
      };
      swatches.append(button);
    });

    const pick = document.createElement("button");
    pick.className = "color second";
    pick.title = "Change color";
    pick.setAttribute("aria-label", title + " color, " + color);
    pick.setAttribute("aria-expanded", "false");
    pick.append(dot(color));
    pick.onclick = () => {
      swatches.hidden = !swatches.hidden;
      pick.setAttribute("aria-expanded", String(!swatches.hidden));
    };

    const kind = document.createElement("strong");
    kind.textContent = i ? "Dub" : "Sub";
    row.append(pick, kind);
    if (!i) {
      const about = document.createElement("span");
      about.textContent = "Japanese audio";
      row.append(about);
    } else {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Dub language " + i);
      languageNames().filter((item) => item === name || !dubs.some(([used]) => used === item)).forEach((item) => select.append(new Option(item, item)));
      select.value = name;
      select.onchange = () => {
        dubs[i - 1][0] = select.value;
        drawLanguages();
        $("labels").children[i].querySelector("select").focus();
      };
      row.append(select);
    }
    if (dubs.length > 1 && i) {
      const remove = document.createElement("button");
      remove.className = "remove second";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + title);
      remove.onclick = () => { dubs.splice(i - 1, 1); drawLanguages(); $("addLanguage").focus(); };
      row.append(remove);
    }
    row.append(swatches);
    return row;
  }

  function drawLanguages() {
    $("labels").replaceChildren(...["", ...dubs.map(([name]) => name)].map(labelRow));
    $("addLanguage").hidden = dubs.length >= MAX_DUBS || languageNames().length <= dubs.length;
    $("leadSub").replaceChildren(dot(sub));
    $("leadDub").replaceChildren(dot(dubs[0][1]));
    const names = dubs.map(([name]) => name);
    $("shown").textContent = names.join(", ");
    drawInstalls();
    if (tested) $("previewNote").textContent = "Press Test my addons again to see your changed settings.";
    else drawExample();
  }

  $("addLanguage").onclick = () => {
    const name = languageNames().find((item) => !dubs.some(([used]) => used === item));
    const color = ["green", "blue", "orange", "red", "purple", "yellow", "brown", "black"].find((item) => !colors().includes(item));
    dubs.push([name, color]);
    drawLanguages();
    $("labels").lastChild.querySelector("select").focus();
  };

  // Asks each new addon for a few anime and collects the languages it names.
  async function readLanguages(progress) {
    const jobs = list.filter((item) => !item.languages).flatMap((item) => {
      item.languages = [];
      return SAMPLES.map((id) => ({ item, id }));
    });
    if (!jobs.length) return;
    $("languageNote").hidden = false;
    $("languageNote").textContent = "Checking which languages your addons have...";
    let done = 0;
    await Promise.all(jobs.map(async ({ item, id }) => {
      try {
        const part = encode({ addons: [item.url] });
        const data = await (await fetch("/" + part + "/languages/series/" + id + ".json")).json();
        item.languages = [...new Set([...item.languages, ...(data.languages || [])])];
      } catch {}
      done += 1;
      if (progress) progress(done / jobs.length);
    }));
    drawLanguages();
    $("languageNote").hidden = list.some((item) => item.languages.length);
    $("languageNote").textContent = "Your addons did not name any languages, so this is the usual list.";
  }

  function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let raw = "";
    bytes.forEach((byte) => { raw += String.fromCharCode(byte); });
    return btoa(raw).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
  }

  // Links only hold an address, so the name comes from the addon itself.
  async function readNames() {
    await Promise.all(list.filter((item) => item.name === hostOf(item.url)).map(async (item) => {
      try {
        const answer = await fetch(item.url.replace(/^stremio:/i, "https:"), { signal: AbortSignal.timeout(8000) });
        const { name } = await answer.json();
        if (typeof name === "string" && name.trim()) item.name = name.trim().slice(0, 60);
      } catch {}
    }));
    draw();
  }

  function hostOf(url) {
    try { return new URL(url.replace(/^stremio:/i, "https:")).host; } catch { return "Link that cannot be read"; }
  }

  function add(items) {
    items.forEach((item) => {
      const old = list.find((entry) => entry.url === item.url);
      if (old) old.name = item.name;
      else list.push(item);
    });
    draw();
  }

  // Keeps addons that can answer for a series or anime episode.
  function givesStreams({ transportUrl, manifest }) {
    if (!/^https:/i.test(transportUrl) || !/manifest\\.json$/i.test(transportUrl) || String(manifest.id).startsWith(OWN_ID)) return false;
    const stream = (manifest.resources || []).find((item) => item === "stream" || (item && item.name === "stream"));
    if (!stream) return false;
    const types = stream.types || manifest.types || [];
    const prefixes = stream.idPrefixes || manifest.idPrefixes || [];
    const known = !prefixes.length || prefixes.some((item) => /^(tt|kitsu|mal|anilist|anidb)/.test(item));
    return known && types.some((type) => type === "series" || type === "anime");
  }

  const pause = (ms) => new Promise((done) => setTimeout(done, ms));

  const WAITING = "chimera-sub-dub-sign-in";
  let run = 0;
  let stremio = null;

  function step(percent, title, text) {
    $("bar").value = percent;
    $("step").textContent = title;
    $("note").textContent = text;
  }

  function buttons({ open, retry }) {
    $("open").hidden = !open;
    if (open) $("open").href = open;
    $("retry").hidden = !retry;
    $("cancel").textContent = retry ? "Close" : "Cancel";
  }

  // Resolves after a short wait, or right away when the person comes back to this page.
  function nextCheck() {
    return new Promise((done) => {
      const finish = () => {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", back);
        window.removeEventListener("focus", finish);
        done();
      };
      const back = () => { if (!document.hidden) finish(); };
      const timer = setTimeout(finish, 2000);
      document.addEventListener("visibilitychange", back);
      window.addEventListener("focus", finish);
    });
  }

  function saveWaiting(data) {
    try {
      if (data) sessionStorage.setItem(WAITING, JSON.stringify(data));
      else sessionStorage.removeItem(WAITING);
    } catch {}
  }

  function readWaiting() {
    try {
      const data = JSON.parse(sessionStorage.getItem(WAITING));
      return data && data.end > Date.now() && goodLink(data.link) ? data : null;
    } catch {
      return null;
    }
  }

  function goodLink(link) {
    return /^https:\\/\\/([a-z0-9-]+\\.)*(stremio\\.com|strem\\.io)\\//i.test(link);
  }

  function closeStremio() {
    try { if (stremio) stremio.close(); } catch {}
    stremio = null;
    window.focus();
  }

  async function getKey(waiting, mine) {
    while (Date.now() < waiting.end) {
      await nextCheck();
      if (mine !== run) return null;
      try {
        const data = await (await fetch(LINK_API + "/read?type=Read&code=" + encodeURIComponent(waiting.code))).json();
        if (data.result && data.result.authKey) return data.result.authKey;
      } catch {}
    }
    throw new Error("timeout");
  }

  async function findAddons(saved) {
    const mine = ++run;
    // The window has to open during the click, or the browser blocks it.
    if (!saved) stremio = window.open("", "_blank", "popup,width=480,height=760");
    if (!$("popup").open) $("popup").showModal();
    buttons({});
    try {
      let waiting = saved;
      if (!waiting) {
        step(10, "Contacting Stremio", "Getting a sign in link.");
        const made = (await (await fetch(LINK_API + "/create?type=Create")).json()).result;
        if (mine !== run) return;
        if (!made || !goodLink(made.link)) throw new Error("no link");
        waiting = { code: made.code, link: made.link, end: Date.now() + 5 * 60 * 1000 };
        saveWaiting(waiting);
        // The opener stays set, because browsers only let this page close the window with it.
        if (stremio) stremio.location = made.link;
      }
      step(40, "Waiting for you to sign in", "Sign in to Stremio in the other window. This continues by itself when you are done.");
      buttons({ open: waiting.link });
      const authKey = await getKey(waiting, mine);
      if (!authKey) return;
      saveWaiting(null);
      closeStremio();
      buttons({});
      step(75, "Signed in", "Reading your addon list.");
      const answer = await fetch("https://api.strem.io/api/addonCollectionGet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "AddonCollectionGet", authKey, update: true })
      });
      const data = await answer.json();
      if (mine !== run) return;
      if (!data.result) throw new Error("no list");
      const found = data.result.addons.filter(givesStreams);
      add(found.map((item) => ({ name: item.manifest.name, url: item.transportUrl, on: true })));
      const text = found.length
        ? "Found " + found.length + " stream addons. Untick any you do not want."
        : "No stream addons found on this account.";
      step(80, "Checking languages", "Looking at a few anime to see which languages your addons have.");
      await readLanguages((part) => { if (mine === run) $("bar").value = 80 + part * 19; });
      if (mine !== run) return;
      step(100, "Done", text);
      await pause(1200);
      if (mine !== run) return;
      $("popup").close();
      $("wait").textContent = text;
      $("wait").scrollIntoView({ block: "center" });
    } catch (error) {
      if (mine !== run) return;
      saveWaiting(null);
      closeStremio();
      step(0, error.message === "timeout" ? "Nobody signed in" : "Stremio did not answer",
        error.message === "timeout" ? "The sign in link ran out after 5 minutes." : "Try again, or add your links by hand.");
      buttons({ retry: true });
    }
  }

  $("find").onclick = () => findAddons(null);
  $("retry").onclick = () => findAddons(null);
  $("cancel").onclick = () => $("popup").close();
  $("popup").onclose = () => {
    if ($("bar").value === 100) return;
    run += 1;
    saveWaiting(null);
    closeStremio();
  };

  $("add").onclick = () => {
    add($("links").value.split(/\\s+/).filter(Boolean).map((url) => ({ name: hostOf(url), url, on: true })));
    $("links").value = "";
    readNames();
    readLanguages();
  };

  function setup(only) {
    const addons = list.filter((item) => item.on).map((item) => item.url);
    if (!addons.length) { say("Pick at least one addon first."); return null; }
    return encode({ addons, first: $("first").value, hideOther: $("hideOther").checked, hideUnknown: $("hideUnknown").checked, checkAudio: true, checkAll: $("checkAll").checked, split: $("mode").value === "split", only, sub, dubs });
  }

  async function checked(only) {
    const part = setup(only);
    if (!part) return null;
    const response = await fetch("/" + part + "/manifest.json");
    if (response.ok) return part;
    say((await response.json()).error);
    return null;
  }

  const count = (number, word) => number + " " + word + (number === 1 ? "" : "s");

  function meaning(error) {
    const code = Number((error.match(/^Error (\\d+)$/) || [])[1]);
    if (code === 404) return "The addon has nothing for this episode, or it does not give streams at all.";
    if (code === 401 || code === 403) return "The addon refused the request. Its link may be old or need a new account key.";
    if (code === 429) return "The addon got too many requests. Wait a few minutes and try again.";
    if (code === 530) return "The addon's server could not be reached. It is probably offline.";
    if (code >= 500) return "The addon's server has a problem. Try again later.";
    if (/too long/.test(error)) return "The addon did not answer within 15 seconds. It may be busy.";
    return "The addon could not be read.";
  }

  function drawMeanings(addons) {
    $("meaning").textContent = "";
    const add = (title, text) => {
      const line = document.createElement("li");
      const head = document.createElement(title ? "strong" : "span");
      head.textContent = title ? title + ": " : "";
      line.append(head, text);
      $("meaning").append(line);
    };
    const errors = [...new Set(addons.map((item) => item.error).filter(Boolean))];
    errors.forEach((error) => add(error, meaning(error)));
    if (addons.some((item) => !item.error && !item.count)) add("", "0 streams: The addon works but found nothing for this episode.");
    if (errors.length) add("", "These errors come from the addons themselves. Your other addons still work.");
  }

  function drawFound(data, names) {
    $("found").textContent = "";
    data.addons.forEach((item, i) => {
      const box = document.createElement("div");
      const info = document.createElement("span");
      info.textContent = item.error || count(item.count, "stream");
      if (item.error) info.className = "bad";
      box.append(names.length === data.addons.length ? names[i] : item.host, info);
      $("found").append(box);
    });
    drawMeanings(data.addons);
    $("clues").textContent = data.clues.error
      ? "Torrentio did not answer, so there were no extra release names."
      : "Also used " + count(data.clues.count, "release name") + " from Torrentio as clues.";
  }

  function drawPreview(lists) {
    const show = () => {
      const picked = $("entry").value;
      $("streams").textContent = "";
      const rows = lists.filter((list) => picked === "All" || list.name === picked).flatMap((list) => list.streams);
      rows.forEach((item) => {
        const row = document.createElement("div");
        row.className = "stream";
        const body = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = item.name;
        const about = document.createElement("p");
        about.textContent = item.text;
        body.append(name, about);
        const play = document.createElement("i");
        play.setAttribute("aria-hidden", "true");
        row.append(body, play);
        $("streams").append(row);
      });
      if (!rows.length) $("streams").textContent = "No streams were found.";
      $("streams").scrollTop = 0;
    };
    $("entry").textContent = "";
    ["All", ...lists.map((list) => list.name)].forEach((name) => $("entry").append(new Option(name, name)));
    $("entry").onchange = show;
    show();
  }

  async function openWeb(only) {
    place = "status";
    const tab = window.open("", "_blank");
    const part = await checked(only).catch(() => null);
    if (!part) { if (tab) tab.close(); return; }
    const link = location.origin + "/" + part + "/manifest.json";
    const target = "https://web.stremio.com/#/addons?addon=" + encodeURIComponent(link);
    if (tab) { tab.opener = null; tab.location = target; } else location.href = target;
    say("Press Install in the Stremio tab." + (only ? " Then come back for the other one." : "") + " It also reaches your phone if you use the same account there.");
  }

  async function openApp(only) {
    place = "status";
    const part = await checked(only);
    if (!part) return;
    say("If nothing opens, the Stremio app is not on this device. Use Stremio Web instead.");
    location.href = "stremio://" + location.host + "/" + part + "/manifest.json";
  }

  async function copy(only) {
    place = "status";
    const part = await checked(only);
    if (!part) return;
    const link = location.origin + "/" + part + "/manifest.json";
    try {
      await navigator.clipboard.writeText(link);
      say("Copied. Paste it into the addon search box in Stremio.");
    } catch {
      say(link);
    }
  }

  let tested = false;

  function drawExample() {
    const name = ([language]) => (language === "English" && dubs.length === 1 ? "Dub" : language + " Dub");
    const one = "Twisted-Wonderland S01E01 1080p";
    drawPreview([
      { name: "Anime Sub", streams: [
        { name: DOTS[sub] + " Sub ✓ | [TB⚡] Comet 1080p", text: one + " WEB-DL\\n💾 1.0 GB" },
        { name: DOTS[sub] + " Sub | Torrentio 1080p", text: one + " [Multi-Subs]\\n💾 1.4 GB" }
      ] },
      { name: "Anime Dub", streams: [
        ...dubs.map((item) => ({ name: DOTS[item[1]] + " " + name(item) + " ✓ | [TB⚡] Comet 1080p", text: one + " [Dual-Audio]\\n💾 1.0 GB\\nAudio: " + item[0] + ", also Japanese" })),
        { name: DOTS[dubs[0][1]] + " " + name(dubs[0]) + "? | Torrentio 720p", text: "Twisted-Wonderland S01E01 720p\\n💾 500 MB" }
      ] }
    ]);
  }

  function drawInstalls() {
    const split = $("mode").value === "split";
    $("modeNote").hidden = !split;
    $("allOnly").hidden = split;
    $("installs").textContent = "";
    (split ? [["sub", "Anime Sub"], ["dub", "Anime Dub"]] : [[undefined, "Koemoji"]]).forEach(([only, name]) => {
      const box = document.createElement("div");
      box.className = "install";
      const title = document.createElement("h3");
      title.append(...colors().filter((color, i) => !only || (only === "dub") === i > 0).map(dot));
      title.append(name);
      const row = document.createElement("div");
      row.className = "buttons";
      [["Install with Stremio Web", openWeb], ["Stremio app", openApp], ["Copy link", copy]].forEach(([text, action], i) => {
        const button = document.createElement("button");
        button.textContent = text;
        button.setAttribute("aria-label", text + ", " + name);
        if (i) button.className = "second";
        button.onclick = () => action(only);
        row.append(button);
      });
      box.append(title, row);
      $("installs").append(box);
    });
  }
  $("mode").onchange = drawInstalls;

  $("test").onclick = async () => {
    place = "testStatus";
    const part = await checked();
    if (!part) return;
    const names = list.filter((item) => item.on).map((item) => item.name);
    $("results").hidden = true;
    say("Checking Disney Twisted-Wonderland season 1 episode 1...");
    try {
      const data = await (await fetch("/" + part + "/check/series/tt28306749:1:1.json")).json();
      say(data.lists.map((list) => list.name + ": " + count(list.streams.length, "stream")).join(", ") + ".");
      drawFound(data, names);
      drawPreview(data.lists);
      tested = true;
      $("results").hidden = false;
      $("previewNote").textContent = "Your addons and settings. Playing works in Stremio, not here.";
    } catch {
      say("The test did not finish. Try again.");
    }
  };

  const saved = location.pathname.split("/").filter(Boolean);
  if (saved.length === 2) {
    try {
      const raw = atob(saved[0].replace(/-/g, "+").replace(/_/g, "/"));
      const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
      add(data.addons.map((url) => ({ name: hostOf(url), url, on: true })));
      $("mode").value = data.split || data.only ? "split" : "all";
      $("first").value = data.first || "none";
      if (Object.hasOwn(DOTS, data.sub)) sub = data.sub;
      if (Array.isArray(data.dubs) && data.dubs.length) dubs = data.dubs.map(([name, color]) => [String(name), Object.hasOwn(DOTS, color) ? color : "purple"]).slice(0, MAX_DUBS);
      else if (data.language) dubs = [[data.language, "purple"]];
      drawLanguages();
      readNames();
      readLanguages();
      $("hideOther").checked = data.hideOther === true;
      $("hideUnknown").checked = data.hideUnknown === true;
      $("checkAll").checked = data.checkAll === true;
    } catch {}
  }

  drawLanguages();

  // Picks the sign in back up if the page was refreshed while waiting.
  const waiting = readWaiting();
  if (waiting) findAddons(waiting);
</script>
</body>
</html>`;
