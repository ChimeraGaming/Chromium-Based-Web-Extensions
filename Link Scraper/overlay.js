(function () {
  if (window.__cgLinkScraperToggle) {
    window.__cgLinkScraperToggle();
    return;
  }

  var leftover = document.getElementById("cg-link-scraper-root");
  if (leftover) leftover.remove();

  var PARALLEL_REQUESTS = 5;

  var MAX_PAGES = 50;
  var MAX_ITEMS = 500;

  var state = {
    activeTab: "all",
    allLinks: [],
    links: [],
    editMode: false,
    descMode: false,
    run: null,
    site: null,
    sites: {},
    currentSystem: null,
    lastSystem: null,
    posts: [],
    resultsTime: 0,
    deletedUrls: new Set(),
    savedUrls: new Set(),
    savedGames: {},
    linkHealth: new Map(),
    view: "all",
    selected: new Set()
  };

  var root = document.createElement("div");
  root.id = "cg-link-scraper-root";
  root.style.all = "initial";
  root.style.position = "fixed";
  root.style.right = "16px";
  root.style.bottom = "16px";
  root.style.zIndex = "2147483647";
  root.style.borderRadius = "6px";
  root.style.boxShadow = "0 2px 8px rgba(0,0,0,0.35)";
  root.style.fontFamily = "system-ui, sans-serif";
  root.style.colorScheme = "dark";
  root.style.visibility = "hidden";

  var panel = root.attachShadow({ mode: "open" });
  panel.innerHTML = `
  <style>
    :host {
      --bg: #1c1c1e;
      --bar: #242426;
      --hover: #303033;
      --selected: #3d3d41;
      --field: #141416;
      --line: #38383b;
      --edge: #6b6b72;
      --text: #f2f2f4;
      --soft: #b9b9c0;
      --accent: #0a69c7;
      --accent-line: #4da3ff;
      --accent-hover: #0b5cae;
      --accent-press: #094c90;
      --link: #6cb2ff;
      --link-opened: #739fd4;
      --version: #ffd866;
      --comma: #a274f0;
      --dead: #ff8f86;
      --danger: #b3261e;
      --danger-hover: #97201a;
    }

    * {
      box-sizing: border-box;
      scrollbar-width: thin;
      scrollbar-color: #6b6b72 transparent;
    }

    ::selection {
      background: var(--accent);
      color: #ffffff;
    }

    #cg-panel {
      container: panel / size;
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--bg);
      color: var(--text);
      font-size: 13px;
      line-height: 18px;
      overflow: hidden;
    }

    button,
    input,
    select,
    textarea {
      font: inherit;
      color: inherit;
    }

    button,
    select {
      height: 28px;
      padding: 0 8px;
      border: 1px solid transparent;
      border-radius: 4px;
      background: transparent;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 120ms ease-out, border-color 120ms ease-out,
        color 120ms ease-out;
    }

    select {
      padding: 0 4px;
      background: var(--bg);
    }

    button:hover:enabled,
    select:hover:enabled {
      background: var(--hover);
    }

    button:active:enabled {
      background: var(--selected);
    }

    .cg-framed:hover:enabled {
      border-color: var(--soft);
    }

    button:disabled,
    select:disabled {
      opacity: 0.5;
      cursor: default;
    }

    :focus-visible {
      outline: 2px solid var(--accent-line);
      outline-offset: -1px;
    }

    svg {
      display: block;
      margin: auto;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
    }

    input[type="checkbox"] {
      flex: none;
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: var(--sys, var(--accent-line));
      cursor: pointer;
    }

    .cg-framed {
      border-color: var(--edge);
    }

    #cg-editBtn.active,
    #cg-descBtn.active,
    #cg-optionsBtn.active {
      background: var(--selected);
    }

    #cg-panel:not(.cg-has-links) #cg-scrapeBtn,
    .cg-has-links #cg-primaryBtn {
      border-color: var(--accent);
      background: var(--accent);
      color: #ffffff;
      font-weight: 600;
    }

    #cg-panel:not(.cg-has-links) #cg-scrapeBtn:hover:enabled,
    .cg-has-links #cg-primaryBtn:hover:enabled {
      border-color: var(--accent-hover);
      background: var(--accent-hover);
    }

    #cg-panel:not(.cg-has-links) #cg-scrapeBtn:active:enabled,
    .cg-has-links #cg-primaryBtn:active:enabled {
      border-color: var(--accent-press);
      background: var(--accent-press);
    }

    #cg-panel #cg-scrapeBtn.cg-stop {
      border-color: var(--danger);
      background: var(--danger);
      color: #ffffff;
    }

    #cg-panel #cg-scrapeBtn.cg-stop:hover:enabled {
      border-color: var(--danger-hover);
      background: var(--danger-hover);
    }

    #cg-headerBar {
      flex: none;
      display: flex;
      align-items: stretch;
      height: 36px;
      padding: 0 4px 0 12px;
      background: var(--bar);
      border-bottom: 1px solid var(--line);
      cursor: move;
      user-select: none;
    }

    #cg-headerTitle {
      align-self: center;
      margin-right: 16px;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
    }

    #cg-version {
      margin-left: 2px;
      font-size: 13px;
      font-weight: 400;
      color: var(--version);
    }

    #cg-tabBar {
      flex: 1;
      display: flex;
      min-width: 0;
    }

    #cg-tabBar button {
      height: 36px;
      border: 0;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      padding: 2px 8px 0;
      color: var(--soft);
    }

    #cg-tabBar button:hover:enabled {
      color: var(--text);
    }

    #cg-tabBar button.active {
      border-bottom-color: var(--accent-line);
      color: var(--text);
      font-weight: 600;
    }

    #cg-collapseBtn,
    #cg-closeTopBtn {
      align-self: center;
      width: 28px;
      padding: 0;
    }

    #cg-adsBtn {
      display: none;
      align-items: center;
      gap: 6px;
      align-self: center;
      margin-right: 4px;
    }

    #cg-adsLight {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #ff5148;
    }

    #cg-adsBtn.cg-blocking #cg-adsLight {
      background: #34c759;
    }

    #cg-update {
      display: none;
      flex: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      padding: 6px 12px;
      background: #17324d;
      border-bottom: 1px solid var(--line);
    }

    #cg-updateText {
      flex: 1 1 180px;
    }

    #cg-updateLink {
      color: #8cc4ff;
      font-weight: 600;
      text-underline-offset: 3px;
    }

    #cg-update button:hover:enabled {
      background: #234866;
    }

    .cg-collapsed #cg-headerBar {
      border-bottom: 0;
    }

    .cg-collapsed #cg-tabBar {
      visibility: hidden;
    }

    .cg-collapsed #cg-update,
    .cg-collapsed #cg-content,
    .cg-collapsed #cg-actions,
    .cg-collapsed #cg-resizeHandle {
      display: none;
    }

    #cg-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow-y: auto;
    }

    #cg-content > * {
      flex: none;
    }

    #cg-systems {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 4px;
      padding: 4px 8px 0;
    }

    .cg-sys {
      display: inline-flex;
      align-items: center;
      padding-left: 4px;
      border-radius: 4px;
      transition: background-color 120ms ease-out;
    }

    .cg-sys:hover {
      background: var(--hover);
    }

    .cg-sys:has(.active, :checked) .cg-sys-name {
      color: var(--sys, var(--text));
    }

    .cg-sys:has(:checked) {
      background: color-mix(in srgb, var(--sys, var(--soft)) 20%, var(--bg));
    }

    .cg-sys .cg-sys-btn {
      padding: 0 6px;
      background: transparent;
    }

    .cg-sys .cg-sys-btn:hover:enabled {
      background: transparent;
    }

    .cg-sys-btn.active .cg-sys-name {
      text-decoration: underline;
      text-decoration-color: var(--sys, var(--accent-line));
      text-decoration-thickness: 2px;
      text-underline-offset: 4px;
    }

    .cg-sys-count {
      margin-left: 5px;
      color: var(--soft);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }

    #cg-moreSystems {
      max-width: 150px;
      color: var(--soft);
    }

    #cg-toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 12px;
    }

    #cg-status {
      flex: 1;
      min-width: 0;
      max-height: 72px;
      overflow-y: auto;
      overflow-wrap: anywhere;
    }

    #cg-optionsBtn {
      display: none;
      margin-right: -8px;
    }

    .cg-poke #cg-optionsBtn {
      display: block;
    }

    #cg-options {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 16px;
      padding: 0 12px 6px;
    }

    #cg-options label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 28px;
      cursor: pointer;
    }

    #cg-forgetBtn {
      margin-left: -12px;
      color: var(--soft);
    }

    #cg-progressPanel {
      display: none;
      flex-wrap: wrap;
      gap: 0 24px;
      padding: 0 12px 8px;
    }

    .cg-progressRow {
      flex: 1 1 150px;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) 36px;
      align-items: center;
      gap: 8px;
      color: var(--soft);
    }

    .cg-progressTrack {
      height: 4px;
      background: var(--selected);
    }

    .cg-progressFill {
      width: 0%;
      height: 100%;
      background: var(--accent-line);
      transition: width 150ms ease-out;
    }

    .cg-progressPct {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    #cg-filterBar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      padding: 6px 12px;
      background: var(--bar);
      border-top: 1px solid var(--line);
      border-bottom: 1px solid var(--line);
    }

    .cg-filterWrap {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      white-space: nowrap;
    }

    .cg-filterInput,
    .cg-row-desc textarea {
      flex: 1;
      width: 100%;
      min-width: 0;
      height: 28px;
      padding: 4px 8px;
      border: 1px solid var(--edge);
      border-radius: 4px;
      background: var(--field);
      caret-color: var(--accent-line);
    }

    .cg-filterInput,
    .cg-row-desc textarea {
      transition: border-color 120ms ease-out;
    }

    .cg-filterInput:hover,
    .cg-row-desc textarea:hover {
      border-color: var(--soft);
    }

    .cg-filterField {
      position: relative;
      display: flex;
      flex: 1;
      min-width: 0;
    }

    .cg-filterInput,
    .cg-filterText {
      font-kerning: none;
      font-variant-ligatures: none;
    }

    .cg-filterInput,
    .cg-filterInput::placeholder {
      -webkit-text-fill-color: transparent;
    }

    .cg-filterText {
      position: absolute;
      inset: 5px 9px;
      overflow: hidden;
      line-height: 18px;
      white-space: pre;
      pointer-events: none;
    }

    .cg-filterText span {
      display: inline-block;
    }

    .cg-filterText.cg-example {
      color: #9b9ba3;
    }

    .cg-filterText i {
      font-style: normal;
      color: var(--comma);
      -webkit-text-stroke: 1px var(--comma);
    }

    .cg-filterInput:not(:placeholder-shown) {
      border-color: var(--accent-line);
    }

    ::placeholder {
      color: #9b9ba3;
      opacity: 1;
    }

    #cg-views {
      display: none;
      align-items: center;
      gap: 0 4px;
      flex-wrap: wrap;
      padding: 4px 4px 4px 8px;
      border-bottom: 1px solid var(--line);
    }

    #cg-views button {
      color: var(--soft);
      font-variant-numeric: tabular-nums;
    }

    #cg-views button.active {
      background: var(--selected);
      color: var(--text);
      font-weight: 600;
    }

    .cg-row-note {
      margin-left: 8px;
      color: var(--soft);
      font-size: 13px;
      white-space: nowrap;
    }

    .cg-row-note.cg-dead {
      color: var(--dead);
      font-weight: 600;
    }

    #cg-content > #cg-listView {
      flex: 1 0 140px;
      height: 0;
      overflow-y: auto;
    }

    .cg-empty {
      padding: 16px 12px;
      color: var(--soft);
    }

    .cg-row {
      display: grid;
      grid-template-columns: 2.6em minmax(0, 1fr) auto;
      align-items: center;
      gap: 0 12px;
      min-height: 28px;
      padding: 4px 12px 4px 8px;
      content-visibility: auto;
      contain-intrinsic-size: auto 28px;
    }

    .cg-row:hover {
      background: var(--hover);
    }

    .cg-row-index {
      text-align: right;
      color: var(--soft);
      font-variant-numeric: tabular-nums;
    }

    .cg-row-body {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 0 16px;
    }

    .cg-row-title {
      font-size: 14px;
      overflow-wrap: anywhere;
    }

    .cg-row-title:has(.cg-row-system) {
      display: flex;
      gap: 8px;
    }

    .cg-row-system {
      flex: none;
      min-width: 34px;
      color: var(--sys);
      font-size: 13px;
      font-weight: 600;
    }

    .cg-ver {
      color: var(--version);
    }

    .cg-row-page {
      color: inherit;
      text-decoration: none;
    }

    .cg-row-page:hover {
      color: var(--link);
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .cg-row-link {
      color: var(--link);
      text-decoration: none;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cg-row-link:visited {
      color: var(--link-opened);
    }

    .cg-row-link:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .cg-row-host {
      margin-right: 10px;
    }

    .cg-deleteBtn {
      height: 22px;
    }

    .cg-deleteBtn:hover:enabled {
      background: var(--danger);
      color: #ffffff;
    }

    .cg-row-desc {
      grid-column: 2 / span 2;
      padding: 4px 0;
    }

    .cg-row-desc textarea {
      display: block;
      resize: vertical;
    }

    #cg-actions {
      flex: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 24px 6px 12px;
      background: var(--bar);
      border-top: 1px solid var(--line);
    }

    .cg-gap {
      flex: 1;
    }

    #cg-resizeHandle {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 20px;
      height: 20px;
      padding: 6px 0 0 6px;
      color: var(--soft);
      cursor: se-resize;
    }

    @media (prefers-reduced-motion: no-preference) {
      #cg-options {
        transition: opacity 150ms ease-out, translate 150ms ease-out;
      }

      @starting-style {
        #cg-options {
          opacity: 0;
          translate: 0 -4px;
        }
      }
    }

    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; }
    }

    @container panel (max-width: 580px) {
      .cg-row {
        align-items: start;
        contain-intrinsic-size: auto 44px;
      }

      .cg-row-body {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @container panel (max-width: 480px) {
      #cg-adsText { display: none; }
    }

    @container panel (max-width: 380px) {
      #cg-version { display: none; }
      #cg-headerTitle { margin-right: 4px; }
      #cg-actions { gap: 2px; padding-left: 8px; }
      #cg-actions button { padding: 0 6px; }
      .cg-filterWrap { gap: 4px; }
    }

    @container panel (min-width: 521px) and (min-height: 641px) {
      .cg-poke #cg-optionsBtn { display: none; }
    }

    @container panel (max-width: 520px) or (max-height: 640px) {
      #cg-panel:not(.cg-show-options) #cg-options { display: none !important; }
    }

    @container panel (max-height: 480px) {
      #cg-systems { max-height: 74px; overflow-y: auto; }
    }
  </style>

  <div id="cg-panel">
    <div id="cg-headerBar">
      <span id="cg-headerTitle">Link Scraper <span id="cg-version"></span></span>
      <div id="cg-tabBar">
        <button id="cg-allTabBtn" class="active">Any Site</button>
        <button id="cg-pokeTabBtn">PokeHarbor</button>
      </div>
      <button id="cg-adsBtn"><span id="cg-adsLight"></span><span id="cg-adsText"></span></button>
      <button id="cg-collapseBtn"></button>
      <button id="cg-closeTopBtn" title="Close" aria-label="Close"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg></button>
    </div>

    <div id="cg-update" role="status">
      <span id="cg-updateText"></span>
      <a id="cg-updateLink" target="_blank" rel="noopener noreferrer">Get the update</a>
      <button id="cg-updateLater" title="Remind me tomorrow">Later</button>
    </div>

    <div id="cg-content">
      <div id="cg-systems"></div>

      <div id="cg-toolbar">
        <button id="cg-scrapeBtn" class="cg-framed">Scrape links</button>
        <div id="cg-status" role="status">Ready.</div>
        <button id="cg-optionsBtn" aria-expanded="false" aria-controls="cg-options">Options</button>
      </div>

      <div id="cg-options">
        <label title="Save every current version of a game, such as both Peach and Lime, instead of only the first">
          <input id="cg-versionsBox" type="checkbox"> Every version
        </label>
        <label title="Hide links you have already saved or copied">
          <input id="cg-newBox" type="checkbox"> Only new
        </label>
        <button id="cg-forgetBtn">Forget saved</button>
        <label title="Open this panel by itself on PokeHarbor pages">
          <input id="cg-autoBox" type="checkbox"> Auto open
        </label>
        <label title="Used when a post offers the same version on several hosts">
          Host
          <select id="cg-hostSelect">
            <option value="">Automatic</option>
            <option value="1">MediaFire</option>
            <option value="2">Mega</option>
            <option value="3">Google Drive</option>
            <option value="9">OneDrive</option>
          </select>
        </label>
      </div>

      <div id="cg-progressPanel"></div>

      <div id="cg-filterBar">
        <label class="cg-filterWrap" title="Keep links that contain any of these words. Separate them with commas.">
          Filter in
          <span class="cg-filterField">
            <input id="cg-filterInInput" class="cg-filterInput" type="text" placeholder="emerald, red">
            <span class="cg-filterText" aria-hidden="true"></span>
          </span>
        </label>
        <label class="cg-filterWrap" title="Hide links that contain any of these words. Separate them with commas.">
          Filter out
          <span class="cg-filterField">
            <input id="cg-filterOutInput" class="cg-filterInput" type="text" placeholder="demo, beta">
            <span class="cg-filterText" aria-hidden="true"></span>
          </span>
        </label>
      </div>

      <div id="cg-views"></div>

      <div id="cg-listView" tabindex="0" aria-label="Links"></div>
    </div>

    <div id="cg-actions">
      <button id="cg-primaryBtn" class="cg-framed">Save .meta4</button>
      <button id="cg-copyBtn" class="cg-framed" title="Copy every link in the list">Copy links</button>
      <span class="cg-gap"></span>
      <button id="cg-editBtn" title="Remove links from the list">Edit</button>
      <button id="cg-descBtn" title="Change the names of links">Descriptions</button>
    </div>

    <div id="cg-resizeHandle" title="Drag to resize. Double-click for automatic size."><svg width="10" height="10" viewBox="0 0 10 10"><path d="M9 1L1 9M9 5.5L5.5 9"/></svg></div>
  </div>
  `;

  document.documentElement.appendChild(root);

  var versionLabel = "v" + chrome.runtime.getManifest().version;
  panel.querySelector("#cg-version").textContent = versionLabel;
  panel.querySelector("#cg-headerTitle").title = "Link Scraper " + versionLabel;

  var headerBar = panel.querySelector("#cg-headerBar");
  var editBtn = panel.querySelector("#cg-editBtn");
  var descBtn = panel.querySelector("#cg-descBtn");
  var primaryBtn = panel.querySelector("#cg-primaryBtn");
  var scrapeBtn = panel.querySelector("#cg-scrapeBtn");
  var statusEl = panel.querySelector("#cg-status");
  var optionsBar = panel.querySelector("#cg-options");
  var newBox = panel.querySelector("#cg-newBox");
  var forgetBtn = panel.querySelector("#cg-forgetBtn");
  var hostSelect = panel.querySelector("#cg-hostSelect");
  var copyBtn = panel.querySelector("#cg-copyBtn");
  var versionsBox = panel.querySelector("#cg-versionsBox");
  var systemsBar = panel.querySelector("#cg-systems");
  var progressPanel = panel.querySelector("#cg-progressPanel");
  var panelBox = panel.querySelector("#cg-panel");
  var autoBox = panel.querySelector("#cg-autoBox");
  var collapseBtn = panel.querySelector("#cg-collapseBtn");
  var optionsBtn = panel.querySelector("#cg-optionsBtn");
  var viewsBar = panel.querySelector("#cg-views");
  var listView = panel.querySelector("#cg-listView");
  var adsBtn = panel.querySelector("#cg-adsBtn");
  var adsText = panel.querySelector("#cg-adsText");
  var closeTopBtn = panel.querySelector("#cg-closeTopBtn");
  var resizeHandle = panel.querySelector("#cg-resizeHandle");
  var filterInInput = panel.querySelector("#cg-filterInInput");
  var filterOutInput = panel.querySelector("#cg-filterOutInput");
  var allTabBtn = panel.querySelector("#cg-allTabBtn");
  var pokeTabBtn = panel.querySelector("#cg-pokeTabBtn");

  ["keydown", "keypress", "keyup"].forEach(function (type) {
    root.addEventListener(type, function (e) {
      e.stopPropagation();
    });
  });

  function setOpen(open) {
    root.style.display = open ? "block" : "none";
    if (open) fitPanel();
    if (isPokeHarborSite()) writeStore({ closedAt: open ? 0 : Date.now() });
  }

  window.__cgLinkScraperToggle = function () {
    setOpen(root.style.display === "none");
  };

  closeTopBtn.addEventListener("click", function () {
    setOpen(false);
  });

  var MARGIN = 8;
  var SYSTEM_COLORS = [
    "#7db7ff", "#f0b35a", "#7fd08a", "#f28e8e",
    "#d6c65c", "#e79ac6", "#6fcfc4", "#c3b3a0"
  ];
  var COLLAPSE_ICON =
    '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1.5 6h9"/></svg>';
  var EXPAND_ICON =
    '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M1.5 1.5h9v9h-9z"/></svg>';
  var layout = { size: null, place: null, collapsed: false };

  function clamp(value, low, high) {
    return Math.max(low, Math.min(value, Math.max(low, high)));
  }

  function fitPanel() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var size = layout.size || {
      width: clamp(vw * 0.34, 420, 640),
      height: clamp(vh * 0.85, 520, 900)
    };
    var width = Math.min(size.width, vw - 2 * MARGIN);
    var height = Math.min(size.height, vh - 2 * MARGIN);

    root.style.width = width + "px";
    panelBox.classList.toggle("cg-collapsed", layout.collapsed);
    collapseBtn.innerHTML = layout.collapsed ? EXPAND_ICON : COLLAPSE_ICON;
    collapseBtn.title = layout.collapsed ? "Expand" : "Shrink to the title bar";
    collapseBtn.setAttribute("aria-label", collapseBtn.title);
    if (layout.collapsed) height = headerBar.offsetHeight + 2;
    root.style.height = height + "px";

    if (layout.place) {
      root.style.right = "auto";
      root.style.bottom = "auto";
      root.style.left = clamp(layout.place.left, MARGIN, vw - width - MARGIN) + "px";
      root.style.top = clamp(layout.place.top, MARGIN, vh - height - MARGIN) + "px";
    }
  }

  window.addEventListener("resize", fitPanel);

  optionsBtn.addEventListener("click", function () {
    var open = panelBox.classList.toggle("cg-show-options");
    optionsBtn.classList.toggle("active", open);
    optionsBtn.setAttribute("aria-expanded", open);
  });

  collapseBtn.addEventListener("click", function () {
    layout.collapsed = !layout.collapsed;
    fitPanel();
    saveSettings();
  });

  var drag = { active: false, offsetX: 0, offsetY: 0 };
  var resize = { active: false };

  headerBar.addEventListener("mousedown", function (e) {
    if (e.target.closest("button")) return;
    drag.active = true;
    var rect = root.getBoundingClientRect();
    drag.offsetX = e.clientX - rect.left;
    drag.offsetY = e.clientY - rect.top;
    e.preventDefault();
  });

  window.addEventListener("mouseup", function () {
    if (drag.active || resize.active) saveSettings();
    drag.active = false;
    resize.active = false;
  });

  window.addEventListener("mousemove", function (e) {
    if (drag.active) {
      layout.place = { left: e.clientX - drag.offsetX, top: e.clientY - drag.offsetY };
      fitPanel();
    }

    if (resize.active) {
      layout.size = {
        width: Math.max(340, resize.startW + e.clientX - resize.startX),
        height: Math.max(380, resize.startH + e.clientY - resize.startY)
      };
      fitPanel();
    }
  });

  resizeHandle.addEventListener("dblclick", function () {
    layout.size = null;
    fitPanel();
    saveSettings();
  });

  resizeHandle.addEventListener("mousedown", function (e) {
    resize.active = true;
    var rect = root.getBoundingClientRect();
    resize.startX = e.clientX;
    resize.startY = e.clientY;
    resize.startW = rect.width;
    resize.startH = rect.height;
    layout.place = { left: rect.left, top: rect.top };
    e.stopPropagation();
    e.preventDefault();
  });

  allTabBtn.addEventListener("click", function () {
    setActiveTab("all");
  });

  pokeTabBtn.addEventListener("click", function () {
    setActiveTab("pokeharbor");
  });

  async function readStore(keys) {
    try {
      return await chrome.storage.local.get(keys);
    } catch (e) {
      return {};
    }
  }

  async function writeStore(values) {
    try {
      await chrome.storage.local.set(values);
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveSettings() {
    writeStore({
      settings: {
        size: layout.size,
        place: layout.place,
        collapsed: layout.collapsed,
        autoOpen: autoBox.checked,
        filterIn: filterInInput.value,
        filterOut: filterOutInput.value,
        everyVersion: versionsBox.checked,
        onlyNew: newBox.checked,
        host: hostSelect.value
      }
    });
  }

  async function loadSettings() {
    var stored = await readStore(["settings", "savedUrls", "savedGames"]);
    var settings = stored.settings || {};

    state.savedUrls = new Set(stored.savedUrls || []);
    state.savedGames = stored.savedGames || {};
    filterInInput.value = settings.filterIn || "";
    filterOutInput.value = settings.filterOut || "";
    drawFilterText(filterInInput);
    drawFilterText(filterOutInput);
    versionsBox.checked = !!settings.everyVersion;
    newBox.checked = !!settings.onlyNew;
    hostSelect.value = settings.host || "";

    autoBox.checked = settings.autoOpen !== false;

    layout.size = settings.size || null;
    layout.place = settings.place || null;
    layout.collapsed = !!settings.collapsed;
    if (!layout.place && /px$/.test(settings.left) && /px$/.test(settings.top)) {
      layout.place = { left: parseFloat(settings.left), top: parseFloat(settings.top) };
    }
    fitPanel();
    renderForgetButton();
    renderOptionsButton();
  }

  async function rememberLinks() {
    if (!state.posts.length) return "";
    var stored = await readStore(["savedUrls", "savedGames"]);
    var urls = new Set(stored.savedUrls || []);
    var games = stored.savedGames || {};
    var savedNow = new Map();

    state.links.forEach(function (link) {
      urls.add(link.url);
      if (link.switchedFrom) urls.add(link.switchedFrom);
      if (!link.post) return;
      var key = urlKey(link.post.postUrl);
      var game = savedNow.get(key) || { urls: [], version: "" };
      game.urls.push(link.url);
      if (compareVersions(link.version, game.version) > 0) game.version = link.version;
      savedNow.set(key, game);
    });
    savedNow.forEach(function (game, key) { games[key] = game; });

    if (!(await writeStore({ savedUrls: Array.from(urls), savedGames: games }))) {
      return " Couldn't remember them for Only new. Refresh the page and try again.";
    }
    state.savedUrls = urls;
    state.savedGames = games;
    renderForgetButton();
    return "";
  }

  function findVersion(link, post) {
    var texts = [describeUrl(link.url).file, link.label, post.title];
    if (link.rank === 2 || link.rank === 3) texts.shift();
    for (var i = 0; i < texts.length; i++) {
      var found = String(texts[i] || "").match(VERSION);
      if (found) return found[found.length - 1];
    }
    return "";
  }

  function compareVersions(a, b) {
    if (!a || !b) return (a ? 1 : 0) - (b ? 1 : 0);
    function split(version) {
      return version.toLowerCase().replace(/^v/, "").match(/\d+|[a-z]+/g) || [];
    }
    var left = split(a);
    var right = split(b);
    for (var i = 0; i < Math.max(left.length, right.length); i++) {
      var x = left[i] || "0";
      var y = right[i] || "0";
      if (x === y) continue;
      var bothNumbers = /^\d/.test(x) && /^\d/.test(y);
      var order = bothNumbers ? Number(x) - Number(y) : x < y ? -1 : 1;
      if (order) return order;
    }
    return 0;
  }

  function findUpdatedFrom(post, link, version, onlyLink) {
    var postLinks = post.links || [];
    var game = state.savedGames[urlKey(post.postUrl)];
    if (!game) {
      var known = postLinks.filter(function (l) { return state.savedUrls.has(l.url); });
      if (!known.length) return null;
      game = { urls: known.map(function (l) { return l.url; }), version: "" };
      known.forEach(function (l) {
        var v = findVersion(l, post);
        if (compareVersions(v, game.version) > 0) game.version = v;
      });
    }

    if (version && game.version) {
      var newer = compareVersions(version, game.version) > 0;
      if (!newer) return null;
      if (onlyLink || game.urls.indexOf(link.url) !== -1) return game.version;
    }
    if (game.urls.indexOf(link.url) !== -1) return null;

    var stillCurrent = postLinks.some(function (l) {
      return l.rating === 0 && game.urls.indexOf(l.url) !== -1;
    });
    return stillCurrent ? null : game.version;
  }

  function renderForgetButton() {
    forgetBtn.style.display = state.savedUrls.size ? "" : "none";
    forgetBtn.textContent = "Forget saved";
    forgetBtn.title = "Forget the " + state.savedUrls.size + " links saved or copied so far";
  }

  forgetBtn.addEventListener("click", async function () {
    if (forgetBtn.textContent === "Forget saved") {
      forgetBtn.textContent = "Click again to forget " + state.savedUrls.size;
      setTimeout(renderForgetButton, 4000);
      return;
    }
    if (!(await writeStore({ savedUrls: [], savedGames: {} }))) {
      statusEl.textContent = "Couldn't clear the saved links. Refresh the page and try again.";
      return;
    }
    state.savedUrls = new Set();
    state.savedGames = {};
    renderForgetButton();
    if (state.allLinks.length && !state.run) {
      buildLinksFromPosts();
      applyFilter();
    }
    statusEl.textContent = "Forgot the saved links. Everything counts as new again.";
  });

  function renderOptionsButton() {
    var count = [versionsBox.checked, newBox.checked, hostSelect.value].filter(Boolean).length;
    optionsBtn.textContent = count ? "Options (" + count + " on)" : "Options";
  }

  function handleOptionChange() {
    renderOptionsButton();
    saveSettings();
    if (state.run || !state.posts.length) return;
    buildLinksFromPosts();
    applyFilter();
  }

  function renderAds(blocking) {
    var known = typeof blocking === "boolean";
    adsBtn.style.display = known ? "flex" : "none";
    if (!known) return;
    adsBtn.classList.toggle("cg-blocking", blocking);
    adsBtn.setAttribute("aria-pressed", blocking);
    adsBtn.setAttribute("aria-label", blocking ? "Ads blocked" : "Ads allowed");
    adsText.textContent = blocking ? "Ads blocked" : "Ads allowed";
    adsBtn.title = blocking
      ? "Ads and popups are blocked on PokeHarbor. Click to allow them."
      : "Ads are allowed on PokeHarbor. Click to block them.";
  }

  async function askAboutAds(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (e) {
      return undefined;
    }
  }

  adsBtn.addEventListener("click", async function () {
    var blocking = await askAboutAds({
      type: "setAds", block: !adsBtn.classList.contains("cg-blocking")
    });
    if (typeof blocking !== "boolean") {
      statusEl.textContent = "Couldn't change ad blocking. Refresh the page and try again.";
      return;
    }
    renderAds(blocking);
    if (state.run) return;
    statusEl.textContent = blocking
      ? "Ads are blocked on PokeHarbor."
      : "Ads are allowed. They come back when you refresh the page.";
  });

  async function showUpdate() {
    var update;
    try {
      update = await chrome.runtime.sendMessage({ type: "getUpdate" });
    } catch (e) {}
    if (!update || !update.version || !/^https:\/\/github\.com\//.test(update.url)) return;

    var text = panel.querySelector("#cg-updateText");
    text.textContent = "";
    appendWithVersions(text,
      "Link Scraper v" + update.version + " is available. You have v" +
      chrome.runtime.getManifest().version + ".");
    panel.querySelector("#cg-updateLink").href = update.url;
    var box = panel.querySelector("#cg-update");
    box.style.display = "flex";
    panel.querySelector("#cg-updateLater").onclick = function () {
      box.style.display = "none";
      writeStore({
        updateLater: { version: update.version, until: Date.now() + 24 * 60 * 60 * 1000 }
      });
    };
  }

  autoBox.addEventListener("change", function () {
    saveSettings();
    statusEl.textContent = autoBox.checked
      ? "The panel will open by itself on PokeHarbor."
      : "Auto open is off. Click the toolbar icon to open the panel.";
  });

  versionsBox.addEventListener("change", handleOptionChange);
  hostSelect.addEventListener("change", handleOptionChange);
  newBox.addEventListener("change", handleOptionChange);

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      var box = document.createElement("textarea");
      box.value = text;
      box.style.position = "fixed";
      box.style.opacity = "0";
      panel.appendChild(box);
      box.select();
      var copied = document.execCommand("copy");
      box.remove();
      return copied;
    }
  }

  copyBtn.addEventListener("click", async function () {
    if (!state.links.length) {
      statusEl.textContent = "Nothing to copy.";
      return;
    }
    var count = state.links.length;
    var copied = await copyText(state.links.map(function (link) {
      return link.url;
    }).join("\n"));
    statusEl.textContent = copied
      ? "Copied " + count + " links." + (await rememberLinks())
      : "Couldn't copy the links on this page.";
  });

  function setActiveTab(tabName) {
    if (tabName === state.activeTab) return;

    if (state.run) {
      markUnfinished(null);
      state.run.abort();
      state.run = null;
    }

    state.sites[state.activeTab] = state.site;
    state.activeTab = tabName;
    state.site = state.sites[tabName] || null;
    state.selected = new Set();
    state.lastSystem = null;
    state.currentSystem = null;
    state.allLinks = [];
    state.links = [];
    state.posts = [];
    state.view = "all";
    setProgressSteps([]);
    render();
    renderScrapeButton();
    renderSystems();

    if (tabName === "pokeharbor" && !state.site) {
      scanPokeHarbor();
    } else if (tabName === "all" && !state.site) {
      scanAnySite();
    } else {
      statusEl.textContent = "Ready.";
      restoreResults();
    }
  }

  function renderTabButtons() {
    allTabBtn.classList.toggle("active", state.activeTab === "all");
    pokeTabBtn.classList.toggle("active", state.activeTab === "pokeharbor");
  }

  function parseTerms(value) {
    return value
      .split(/[;,]/)
      .map(function (s) { return s.trim().toLowerCase(); })
      .filter(function (s) { return s.length > 0; });
  }

  function setProgressSteps(steps) {
    progressPanel.innerHTML = "";
    if (!steps || !steps.length) {
      progressPanel.style.display = "none";
      return;
    }

    steps.forEach(function (step) {
      var row = document.createElement("div");
      row.className = "cg-progressRow";
      row.dataset.step = step.id;

      var label = document.createElement("div");
      label.className = "cg-progressLabel";
      label.textContent = step.label;

      var track = document.createElement("div");
      track.className = "cg-progressTrack";

      var fill = document.createElement("div");
      fill.className = "cg-progressFill";
      track.appendChild(fill);

      var pct = document.createElement("div");
      pct.className = "cg-progressPct";
      pct.textContent = "0%";

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(pct);
      progressPanel.appendChild(row);
    });

    progressPanel.style.display = "flex";
  }

  function updateProgressStep(id, current, total, labelText) {
    var row = progressPanel.querySelector('[data-step="' + id + '"]');
    if (!row) return;

    var label = row.querySelector(".cg-progressLabel");
    var fill = row.querySelector(".cg-progressFill");
    var pct = row.querySelector(".cg-progressPct");

    if (labelText) label.textContent = labelText;

    var percent = 0;
    if (total && total > 0) {
      percent = Math.max(0, Math.min(100, Math.round((current / total) * 100)));
    }

    fill.style.width = percent + "%";
    pct.textContent = percent + "%";
  }

  function completeProgressStep(id, labelText) {
    updateProgressStep(id, 1, 1, labelText);
  }

  scrapeBtn.addEventListener("click", function () {
    if (state.run) {
      statusEl.textContent = "Stopping...";
      state.run.abort();
      return;
    }

    if (state.activeTab === "pokeharbor") {
      if (state.site) {
        state.lastSystem = null;
        scrapeSystems(state.selected.size
          ? state.site.systems.filter(function (s) { return state.selected.has(s); })
          : state.site.systems);
      } else {
        scanPokeHarbor();
      }
      return;
    }

    if (state.selected.size) {
      state.lastSystem = null;
      scrapeSystems(state.site.systems.filter(function (s) { return state.selected.has(s); }));
      return;
    }

    statusEl.textContent = "Scraping links from page...";
    state.posts = [];
    state.view = "all";
    state.lastSystem = null;
    renderSystems();
    setProgressSteps([
      { id: "allLinks", label: "Collect links" }
    ]);
    updateProgressStep("allLinks", 0, 1);

    var linkObjs = collectLinksOnPage();

    setProgressSteps([]);

    state.allLinks = linkObjs.map(function (obj) {
      return {
        url: obj.url,
        desc: obj.label || ""
      };
    });

    if (!state.allLinks.length) {
      state.links = [];
      render();
      statusEl.textContent = "No links found.";
      return;
    }

    applyFilter();
  });

  editBtn.addEventListener("click", function () {
    state.editMode = !state.editMode;
    render();
  });

  descBtn.addEventListener("click", function () {
    state.descMode = !state.descMode;
    render();
  });

  primaryBtn.addEventListener("click", function () {
    if (!state.links.length) {
      statusEl.textContent = "Nothing to save.";
      return;
    }
    var count = state.links.length;
    saveAsMeta4();
    statusEl.textContent = "Saved .meta4 with " + count + " links.";
    rememberLinks().then(function (problem) {
      statusEl.textContent += problem;
    });
  });

  function handleFilterKey(e) {
    if (e.key === "Enter" && !state.run) {
      clearTimeout(filterTimer);
      applyFilter();
    }
  }

  var filterTimer = null;

  function handleFilterInput() {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(function () {
      saveSettings();
      if (state.allLinks.length && !state.run) applyFilter();
    }, 200);
  }

  function drawFilterText(input) {
    var copy = input.nextElementSibling;
    var line = document.createElement("span");
    (input.value || input.placeholder).split(/(,)/).forEach(function (part) {
      if (part !== ",") return line.append(part);
      var comma = document.createElement("i");
      comma.textContent = part;
      line.append(comma);
    });
    copy.classList.toggle("cg-example", !input.value);
    copy.replaceChildren(line);
    scrollFilterText(input);
  }

  function scrollFilterText(input) {
    input.nextElementSibling.firstChild.style.transform =
      "translateX(" + -input.scrollLeft + "px)";
  }

  [filterInInput, filterOutInput].forEach(function (input) {
    drawFilterText(input);
    input.addEventListener("input", function () { drawFilterText(input); });
    input.addEventListener("scroll", function () { scrollFilterText(input); });
  });

  filterInInput.addEventListener("input", handleFilterInput);
  filterOutInput.addEventListener("input", handleFilterInput);
  filterInInput.addEventListener("keydown", handleFilterKey);
  filterOutInput.addEventListener("keydown", handleFilterKey);

  function findSkippedPosts() {
    return state.posts.filter(function (post) {
      return post.failed || (post.checked && !post.links.length);
    });
  }

  function isUpdated(link) {
    return typeof link.updatedFrom === "string";
  }

  function isSwitched(link) {
    return !!link.switchedFrom;
  }

  function isDead(link) {
    return state.linkHealth.get(link.url) === "dead";
  }

  function setView(view) {
    state.view = view;
    applyFilter();
    savePlace();
  }

  function renderViews() {
    viewsBar.innerHTML = "";
    var shown = state.posts.length > 0;
    viewsBar.style.display = shown ? "flex" : "none";
    if (!shown) return;

    [
      ["all", "All", state.allLinks.length, "Every link"],
      ["updated", "Updated", state.allLinks.filter(isUpdated).length,
        "Games with a newer version than the one you saved"],
      ["skipped", "Skipped", findSkippedPosts().length,
        "Posts that gave no download link"],
      ["switched", "Switched", state.allLinks.filter(isSwitched).length,
        "Dead links replaced by another link to the same game"],
      ["dead", "Dead", state.allLinks.filter(isDead).length,
        "Links whose file is gone from its host"]
    ].forEach(function (view) {
      if (!view[2] && view[0] !== "all" && view[0] !== state.view) return;
      var btn = document.createElement("button");
      btn.textContent = view[1] + " " + view[2];
      btn.title = view[3];
      btn.dataset.view = view[0];
      btn.disabled = !!state.run;
      btn.classList.toggle("active", state.view === view[0]);
      btn.setAttribute("aria-pressed", state.view === view[0]);
      btn.addEventListener("click", function () { setView(view[0]); });
      viewsBar.appendChild(btn);
    });

    var gap = document.createElement("span");
    gap.className = "cg-gap";
    var check = document.createElement("button");
    check.id = "cg-checkBtn";
    check.textContent = "Check links";
    check.title = "Ask MediaFire, Mega and Google Drive whether the listed files still exist";
    check.disabled = !!state.run || !state.links.length;
    check.addEventListener("click", checkLinks);
    viewsBar.append(gap, check);
  }

  async function checkLinks() {
    if (state.run || !state.links.length) return;
    var run = startRun();
    var signal = run.signal;
    var listed = state.links.slice();
    var urls = listed.map(function (link) { return link.url; });
    var done = 0;
    var problem = "";

    async function check(addresses, label) {
      addresses = Array.from(new Set(addresses));
      var groups = [];
      for (var i = 0; i < addresses.length; i += 50) groups.push(addresses.slice(i, i + 50));
      var checked = 0;

      await mapInParallel(groups, signal, async function (group) {
        var answers = [];
        try {
          answers = await chrome.runtime.sendMessage({ type: "checkLinks", urls: group }) || [];
        } catch (e) {
          problem = " The extension was reloaded, so refresh the page and try again.";
        }
        if (signal.aborted) return;
        group.forEach(function (url, n) {
          state.linkHealth.set(url, answers[n] || "unknown");
        });
        checked += group.length;
        statusEl.textContent = label + " " + checked + " of " + addresses.length + "...";
        updateProgressStep("check", checked, addresses.length);
      });
      return checked;
    }

    setProgressSteps([{ id: "check", label: "Check links" }]);
    statusEl.textContent = "Checking links...";
    done = await check(urls, "Checked link");

    var spares = [];
    listed.forEach(function (link) {
      if (!isDead(link) || !link.post) return;
      link.post.links.forEach(function (source) {
        if (source.url !== link.url) return;
        findSpares(link.post, source).forEach(function (spare) { spares.push(spare.url); });
      });
    });
    if (spares.length && !signal.aborted) await check(spares, "Checked other host");

    if (state.run !== run) return;
    setProgressSteps([]);
    endRun(run);

    var results = Array.from(new Set(urls)).map(function (url) {
      return state.linkHealth.get(url);
    });
    var dead = results.filter(function (r) { return r === "dead"; }).length;
    var unknown = results.filter(function (r) { return r === "unknown"; }).length;
    var before = state.allLinks.filter(isSwitched).length;
    buildLinksFromPosts();
    applyFilter();
    var switched = state.allLinks.filter(isSwitched).length - before;
    saveResults();

    statusEl.textContent =
      (signal.aborted ? "Stopped. " : "") + "Checked " + done + " links. " +
      (dead
        ? dead + (dead === 1 ? " is dead." : " are dead.")
        : done > unknown ? "None are dead." : "") +
      (switched ? " Switched " + switched + " to a working link." : "") +
      (unknown ? " Couldn't tell for " + unknown + "." : "") + problem;
  }

  function applyFilter() {
    if (!state.allLinks.length && !state.posts.length) {
      statusEl.textContent = "No links to filter. Use Scrape links first.";
      return;
    }

    var includeTerms = parseTerms(filterInInput.value || "");
    var excludeTerms = parseTerms(filterOutInput.value || "");
    var totalBefore = state.allLinks.length;

    var onlyNew = newBox.checked && state.posts.length > 0;
    var hidden = 0;

    var filtered = state.allLinks.filter(function (item) {
      if (state.view === "skipped") return false;
      if (state.view === "updated" && !isUpdated(item)) return false;
      if (state.view === "switched" && !isSwitched(item)) return false;
      if (state.view === "dead" && !isDead(item)) return false;

      if (onlyNew && state.savedUrls.has(item.url) && !isUpdated(item)) {
        hidden++;
        return false;
      }

      var url = item.url.toLowerCase();
      var desc = (item.desc || "").toLowerCase();
      var haystack = url + " " + desc;

      if (includeTerms.length) {
        var includeMatch = includeTerms.some(function (term) {
          return haystack.indexOf(term) !== -1;
        });
        if (!includeMatch) return false;
      }

      if (excludeTerms.length) {
        var excludeMatch = excludeTerms.some(function (term) {
          return haystack.indexOf(term) !== -1;
        });
        if (excludeMatch) return false;
      }

      return true;
    });

    state.links = filtered;
    render();

    if (state.view === "skipped") {
      statusEl.textContent =
        "These posts gave no download link. Open one to check it yourself.";
      return;
    }

    var filtering = includeTerms.length || excludeTerms.length || state.view !== "all";
    statusEl.textContent = filtering || hidden
      ? "Showing " + state.links.length + " of " + totalBefore + " links."
      : "Showing " + state.links.length + " links.";
    if (hidden) {
      statusEl.textContent += " " + hidden + " already saved.";
    }
  }

  function render() {
    panelBox.classList.toggle("cg-has-links", state.links.length > 0);
    editBtn.classList.toggle("active", state.editMode);
    descBtn.classList.toggle("active", state.descMode);
    renderTabButtons();
    renderViews();
    buildListView();
  }

  function describeUrl(url) {
    try {
      var u = new URL(url);
      var parts = u.pathname.split("/").filter(function (part) {
        return part && part !== "file" && part !== "view";
      });
      var name = parts.length ? parts[parts.length - 1] : "";
      try {
        name = decodeURIComponent(name.replace(/\+/g, " "));
      } catch (e) {}
      return { host: bareHost(u.hostname), file: name };
    } catch (e) {
      return { host: url, file: "" };
    }
  }

  function systemColor(name) {
    var systems = state.site ? state.site.systems : [];
    var index = systems.findIndex(function (system) {
      return system.name === name;
    });
    return index === -1 ? "" : SYSTEM_COLORS[index % SYSTEM_COLORS.length];
  }

  var VERSION =
    /(?<![a-z0-9])v\d+(?:[._](?!7z)\d+)*(?:[a-z](?![a-z0-9]))?(?![a-z0-9])|(?<!\d|\d\.)v?\d+(?:\.(?!7z)\d+)+/gi;

  function appendWithVersions(element, text) {
    var last = 0;
    text.replace(VERSION, function (match, index) {
      var version = document.createElement("span");
      version.className = "cg-ver";
      version.textContent = match;
      element.append(text.slice(last, index), version);
      last = index + match.length;
    });
    element.append(text.slice(last));
  }

  function renderRowTitle(title, desc, page) {
    function writeName(element, text) {
      if (page && text) {
        var link = document.createElement("a");
        link.className = "cg-row-page";
        link.href = page;
        link.title = "Open this page";
        if (state.activeTab !== "pokeharbor") {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
        element.appendChild(link);
        element = link;
      }
      appendWithVersions(element, text);
    }

    title.textContent = "";
    writeName(title, desc || "");
    var split = (desc || "").indexOf(" | ");
    var color = split > 0 && systemColor(desc.slice(0, split));
    if (!color) return;
    var system = document.createElement("span");
    system.className = "cg-row-system";
    system.style.setProperty("--sys", color);
    system.textContent = desc.slice(0, split);
    var name = document.createElement("span");
    name.className = "cg-row-name";
    writeName(name, desc.slice(split + 3));
    title.replaceChildren(system, name);
  }

  function pageOf(item) {
    return item.post && item.post.postUrl !== item.url ? item.post.postUrl : "";
  }

  function buildRow(index, desc, url, page, note) {
    var row = document.createElement("div");
    row.className = "cg-row";

    var idx = document.createElement("div");
    idx.className = "cg-row-index";
    idx.textContent = index + 1;

    var body = document.createElement("div");
    body.className = "cg-row-body";
    var title = document.createElement("div");
    title.className = "cg-row-title";
    renderRowTitle(title, desc, page);
    if (note) addNote(title, note);

    var link = document.createElement("a");
    link.className = "cg-row-link";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = url;
    var parts = describeUrl(url);
    var host = document.createElement("span");
    host.className = "cg-row-host";
    host.textContent = parts.host;
    link.appendChild(host);
    appendWithVersions(link, parts.file);

    body.append(title, link);
    row.append(idx, body);
    return { row: row, title: title };
  }

  function addNote(title, text, className) {
    var note = document.createElement("span");
    note.className = "cg-row-note" + (className ? " " + className : "");
    appendWithVersions(note, text);
    (title.querySelector(".cg-row-name") || title).append(" ", note);
  }

  function hostName(url) {
    var names = { 1: "MediaFire", 2: "Mega", 3: "Google Drive" };
    return names[getHostRank(url)] || describeUrl(url).host;
  }

  function renderRowNotes(title, item) {
    if (isUpdated(item)) {
      addNote(title, item.updatedFrom ? "Updated, you have " + item.updatedFrom : "Updated");
    }
    if (isSwitched(item)) {
      addNote(title, "Switched from a dead " + hostName(item.switchedFrom) + " link");
    }
    if (isDead(item)) addNote(title, "Dead link", "cg-dead");
  }

  function buildListView() {
    listView.innerHTML = "";
    listView.scrollTop = 0;
    var fragment = document.createDocumentFragment();

    if (state.view === "skipped") {
      findSkippedPosts().forEach(function (post, index) {
        fragment.appendChild(buildRow(
          index, post.system.name + " | " + post.title, post.postUrl, post.postUrl,
          post.failed ? "Post didn't load" : "No download found"
        ).row);
      });
      listView.appendChild(fragment);
      return;
    }

    if (!state.links.length) {
      var empty = document.createElement("div");
      empty.className = "cg-empty";
      empty.textContent = state.allLinks.length
        ? "No links match your filters."
        : state.activeTab === "pokeharbor"
          ? "Pick a system above to list its downloads."
          : state.site
            ? "Press Scrape links for this page, or pick a section above to find its downloads."
            : "Press Scrape links to list the links on this page.";
      fragment.appendChild(empty);
    }

    state.links.forEach(function (item, index) {
      var built = buildRow(index, item.desc, item.url, pageOf(item));
      var row = built.row;
      var title = built.title;
      renderRowNotes(title, item);

      if (state.editMode) {
        var del = document.createElement("button");
        del.className = "cg-deleteBtn";
        del.textContent = "Remove";
        del.addEventListener("click", function () {
          deleteLink(item, row);
        });
        row.appendChild(del);
      }

      if (state.descMode) {
        var descRow = document.createElement("div");
        descRow.className = "cg-row-desc";

        var ta = document.createElement("textarea");
        ta.rows = 1;
        ta.placeholder = "Description (optional)";
        ta.setAttribute("aria-label", "Description");
        ta.value = item.desc || "";
        ta.addEventListener("input", function () {
          item.desc = ta.value;
          saveResults();
          renderRowTitle(title, ta.value, pageOf(item));
          renderRowNotes(title, item);
        });

        descRow.appendChild(ta);
        row.appendChild(descRow);
      }
      fragment.appendChild(row);
    });
    listView.appendChild(fragment);
  }

  function deleteLink(item, row) {
    var position = state.links.indexOf(item);
    if (position === -1) return;

    state.links.splice(position, 1);
    state.deletedUrls.add(item.url);
    if (item.post && !versionsBox.checked) item.post.deleted = true;
    state.allLinks = state.allLinks.filter(function (link) {
      return link !== item;
    });

    row.remove();
    saveResults();
    renderViews();
    if (!state.links.length) buildListView();
    statusEl.textContent = "Link removed. " + state.links.length + " left.";

    var numbers = listView.querySelectorAll(".cg-row-index");
    for (var i = position; i < numbers.length; i++) {
      numbers[i].textContent = i + 1;
    }
  }

  function collectLinksOnPage() {
    var seen = new Set();
    var results = [];

    function add(href, label) {
      if (!/^https?:\/\//i.test(href) || seen.has(href)) return;
      seen.add(href);
      results.push({ url: href, label: label });
    }

    document.querySelectorAll(LINK_SOURCES).forEach(function (el) {
      if (!root.contains(el)) add(linkOf(el), linkText(el));
    });
    document.querySelectorAll("video, audio, source").forEach(function (el) {
      if (isFileUrl(el.src)) add(el.src, el.title || "");
    });
    findWrittenUrls(document).forEach(function (url) { add(url, ""); });

    return results;
  }

  var NOT_GAMES =
    /top\s*\d|cheat|guide|news|emulator|walkthrough|about|contact|privacy|terms|bookmark|log\s*in/i;

  function siteName(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase();
  }

  function isPokeHarborSite() {
    if (/(^|\.)pokeharbor\./i.test(window.location.hostname)) return true;
    var meta = document.querySelector('meta[property="og:site_name"]');
    return !!meta && siteName(meta.content) === "pokeharbor";
  }

  function bareHost(hostname) {
    return hostname.replace(/^www\./, "").toLowerCase();
  }

  function isSameSite(url) {
    try {
      return bareHost(new URL(url).hostname) === bareHost(window.location.hostname);
    } catch (e) {
      return false;
    }
  }

  function urlKey(url) {
    try {
      var u = new URL(url, window.location.href);
      return bareHost(u.hostname) + u.pathname.replace(/\/+$/, "") + u.search;
    } catch (e) {
      return String(url);
    }
  }

  function parseHtml(html) {
    return new DOMParser().parseFromString(html, "text/html");
  }

  function plainText(html) {
    return (parseHtml(html || "").body.textContent || "").replace(/\s+/g, " ").trim();
  }

  async function fetchPokeHarborDoc(url, signal) {
    var res = await fetchPokeHarbor(url, signal);
    if (!res.ok) throw new Error("HTTP " + res.status);
    var doc = parseHtml(await res.text());
    var base = doc.querySelector("base[href]");
    var address = res.url || url;
    if (base) address = new URL(base.getAttribute("href"), address).href;
    else base = doc.head.insertBefore(doc.createElement("base"), doc.head.firstChild);
    base.href = address;
    return doc;
  }

  function apiUrl(root, path, params) {
    var url = root.replace(/\/?$/, "/") + path;
    return url + (url.indexOf("?") === -1 ? "?" : "&") + params;
  }

  async function fetchPokeHarborApi(root, path, params, signal) {
    var res = await fetchPokeHarbor(apiUrl(root, path, params), signal);
    if (!res.ok) throw new Error("HTTP " + res.status);
    var items = await res.json();
    if (!Array.isArray(items)) throw new Error("Unexpected answer");
    return {
      items: items,
      total: parseInt(res.headers.get("X-WP-Total"), 10) || items.length,
      pages: parseInt(res.headers.get("X-WP-TotalPages"), 10) || 1
    };
  }

  async function loadPokeHarborApi(home, signal) {
    var link =
      home.querySelector('link[rel="https://api.w.org/"]') ||
      document.querySelector('link[rel="https://api.w.org/"]');
    var root = link ? link.href : window.location.origin + "/wp-json/";
    var categories = [];

    try {
      for (var page = 1, pages = 1; page <= pages; page++) {
        var answer = await fetchPokeHarborApi(
          root,
          "wp/v2/categories",
          "per_page=100&_fields=id,name,parent,count,link&page=" + page,
          signal
        );
        pages = answer.pages;
        categories = categories.concat(answer.items);
      }
    } catch (e) {
      if (signal.aborted) throw e;
      return null;
    }

    categories = categories.filter(function (c) {
      return c && c.id && c.link && c.name;
    });
    if (!categories.length) return null;

    return {
      root: root,
      systems: categories.map(function (c) {
        return {
          id: c.id,
          name: plainText(c.name),
          url: c.link,
          count: c.count || 0,
          hasChildren: categories.some(function (other) {
            return other.parent === c.id && other.count > 0;
          })
        };
      })
    };
  }

  function readSiteMenu(doc, places) {
    function ownLink(li) {
      return Array.from(li.querySelectorAll("a[href]")).find(function (a) {
        return a.closest("li") === li;
      });
    }

    function textOf(a) {
      return a ? (a.textContent || "").replace(/\s+/g, " ").trim() : "";
    }

    var seen = new Set();
    var entries = [];

    doc.querySelectorAll(
      places || 'nav li, [class*="menu"] li, [id*="menu"] li'
    ).forEach(function (li) {
      if (li.classList.contains("cat-item")) return;
      var a = ownLink(li);
      var name = textOf(a);
      if (!name || name.length > 40 || !isSameSite(a.href)) return;
      if (/^#/.test(a.getAttribute("href"))) return;

      var key = urlKey(a.href);
      if (key === urlKey(window.location.origin) || seen.has(key)) return;
      seen.add(key);

      var parent = li.parentElement && li.parentElement.closest("li");
      entries.push({
        name: name,
        url: a.href,
        group: parent ? textOf(ownLink(parent)) : "",
        hasChildren: !!li.querySelector(":scope li a[href]")
      });
    });

    return entries;
  }

  function pickSystems(menu, api) {
    var known = new Map();
    if (api) {
      api.systems.forEach(function (system) {
        known.set(urlKey(system.url), system);
      });
    }

    var entries = menu.filter(function (entry) {
      if (!api) return !isDatedPostUrl(entry.url);
      var system = known.get(urlKey(entry.url));
      return system && (system.count > 0 || system.hasChildren);
    });

    var inRomGroup = entries.filter(function (entry) {
      return /\broms?\b/i.test(entry.group);
    });
    var systems = entries.filter(function (entry) {
      if (entry.hasChildren || NOT_GAMES.test(entry.name)) return false;
      if (!entry.group) return true;
      return inRomGroup.length ? inRomGroup.indexOf(entry) !== -1 : true;
    });
    systems.sort(function (a, b) {
      return (a.group ? 0 : 1) - (b.group ? 0 : 1);
    });

    systems = systems.map(function (entry) {
      var system = known.get(urlKey(entry.url)) || {};
      return { id: system.id, name: entry.name, url: entry.url, count: system.count };
    });

    var rest = api
      ? api.systems.filter(function (s) { return s.count > 0 || s.hasChildren; })
      : entries;

    if (!systems.length && api) {
      systems = rest
        .filter(function (s) { return s.count > 0 && !NOT_GAMES.test(s.name); })
        .sort(function (a, b) { return b.count - a.count; })
        .slice(0, 10);
    }

    var used = new Set(systems.map(function (s) { return urlKey(s.url); }));
    var more = rest
      .filter(function (s) { return !used.has(urlKey(s.url)); })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });

    return { systems: systems, more: more };
  }

  function findCurrentSystem(site) {
    var match = document.body && document.body.className.match(/(?:^|\s)category-(\d+)(?:\s|$)/);
    var here = urlKey(getPokeHarborBaseCategoryUrl(window.location.href));
    return site.systems.concat(site.more).find(function (system) {
      return (match && system.id === Number(match[1])) || urlKey(system.url) === here;
    });
  }

  async function scanPokeHarbor() {
    if (!isPokeHarborSite()) {
      statusEl.textContent = "PokeHarbor mode only works on the PokeHarbor site.";
      return;
    }

    var run = startRun();
    statusEl.textContent = "Looking for systems on the site...";

    try {
      var cache = (await readStore("siteCache")).siteCache;
      var fresh = cache && cache.origin === window.location.origin &&
        Date.now() - cache.time < 60 * 60 * 1000;
      var api, menu;

      if (fresh) {
        api = cache.api;
        menu = cache.menu;
      } else {
        var home = document;
        try {
          home = await fetchPokeHarborDoc(window.location.origin + "/", run.signal);
        } catch (e) {
          if (run.signal.aborted) throw e;
        }
        api = await loadPokeHarborApi(home, run.signal);
        menu = readSiteMenu(home);
        if (!menu.length) menu = readSiteMenu(document);
      }
      if (state.run !== run) return;

      var site = pickSystems(menu, api);
      site.api = api;
      site.menuKeys = new Set(menu.map(function (entry) { return urlKey(entry.url); }));

      var current = findCurrentSystem(site);
      if (current && site.more.indexOf(current) !== -1) {
        site.more.splice(site.more.indexOf(current), 1);
        site.systems.unshift(current);
      }

      if (!site.systems.length) {
        state.site = null;
        statusEl.textContent =
          "Couldn't find any systems. PokeHarbor may have changed its layout. Nothing was scraped.";
        return;
      }

      state.site = site;
      state.currentSystem = current || null;
      if (!fresh && api) {
        writeStore({
          siteCache: {
            origin: window.location.origin, time: Date.now(), api: api, menu: menu
          }
        });
      }
      statusEl.textContent =
        "Found " + site.systems.length + " systems. Pick one, or scrape them all.";
    } catch (e) {
      if (state.run !== run) return;
      statusEl.textContent = run.signal.aborted
        ? "Stopped."
        : "Couldn't scan the site: " + e.message;
    } finally {
      endRun(run);
    }
    if (!state.site) return;

    var unfinished = takeUnfinished();
    if (unfinished.length) {
      state.lastSystem = unfinished.length === 1 ? unfinished[0] : null;
      scrapeSystems(unfinished);
    } else {
      restoreResults();
    }
  }

  function renderSystems() {
    systemsBar.innerHTML = "";
    var site = state.site;
    systemsBar.style.display = site ? "flex" : "none";
    optionsBar.style.display = site ? "flex" : "none";
    panelBox.classList.toggle("cg-poke", !!site);
    autoBox.parentElement.style.display = state.activeTab === "pokeharbor" ? "" : "none";
    if (!site) return;

    site.systems.forEach(function (system) {
      var btn = document.createElement("button");
      btn.className = "cg-sys-btn";
      btn.classList.toggle("active", state.lastSystem === system);
      var name = document.createElement("span");
      name.className = "cg-sys-name";
      name.textContent = system.name;
      btn.appendChild(name);
      if (system.count) {
        var count = document.createElement("span");
        count.className = "cg-sys-count";
        count.textContent = system.count;
        btn.appendChild(count);
      }
      btn.title =
        (system.hint || "Scrape " + system.name) +
        (state.currentSystem === system ? " (the page you are on)" : "");
      btn.disabled = !!state.run;
      btn.addEventListener("click", function () {
        state.lastSystem = system;
        scrapeSystems([system]);
      });

      var tick = document.createElement("input");
      tick.type = "checkbox";
      tick.className = "cg-sys-tick";
      tick.checked = state.selected.has(system);
      tick.disabled = !!state.run;
      tick.title = "Tick to scrape " + system.name + " together with others";
      tick.setAttribute("aria-label", tick.title);
      tick.addEventListener("change", function () {
        if (tick.checked) state.selected.add(system);
        else state.selected.delete(system);
        renderScrapeButton();
      });

      var wrap = document.createElement("span");
      wrap.className = "cg-sys";
      wrap.style.setProperty("--sys", systemColor(system.name));
      wrap.classList.toggle("current", state.currentSystem === system);
      wrap.appendChild(tick);
      wrap.appendChild(btn);
      systemsBar.appendChild(wrap);
    });

    if (!site.more.length) return;

    var select = document.createElement("select");
    select.id = "cg-moreSystems";
    select.disabled = !!state.run;
    select.add(new Option("More...", ""));
    site.more.forEach(function (system, index) {
      select.add(new Option(
        system.name + (system.count ? " (" + system.count + ")" : ""), index
      ));
    });
    var chosen = site.more.indexOf(state.lastSystem);
    if (chosen !== -1) select.value = chosen;
    select.addEventListener("change", function () {
      if (select.value === "") return;
      state.lastSystem = site.more[select.value];
      scrapeSystems([state.lastSystem]);
    });
    systemsBar.appendChild(select);
  }

  var FILE_TYPES = new RegExp("\\.(" + [
    "zip|7z|rar|tar|t?gz|tbz2?|bz2|xz|iso|img|bin",
    "zst|lz4|lzma|ova|qcow2|vhdx?",
    "exe|msi|msix|appx|run|dmg|pkg|deb|rpm|appimage|flatpak|snap",
    "apk|xapk|ipa|jar|xpi|crx|vsix|whl",
    "ttf|otf|woff2?|stl|3mf|blend|psd",
    "gba|gbc?|nds|ips|ups|bps",
    "pdf|epub|mobi|azw3|fb2|djvu|cbz|cbr|docx?|xlsx?|pptx?|od[tsp]|csv",
    "mp3|flac|wav|ogg|opus|aac|m4a|m4b|mp4|mkv|avi|webm|mov|torrent"
  ].join("|") + ")$", "i");

  var NOT_SECTIONS =
    /^(home|about|contact|privacy|terms|faq|help|dmca|log\s?(in|out)|sign\s?(in|up|out)|register|account|cart|checkout|search|cookies?|disclaimer|donate)\b/i;
  var UNSAFE_LINK =
    /log-?out|sign-?out|delete|remove|unsubscribe|add[-_]to[-_]cart|\/cart\b|checkout|[?&](action|do|replytocom)=/i;

  function isFileUrl(url) {
    try {
      return FILE_TYPES.test(new URL(url).pathname);
    } catch (e) {
      return false;
    }
  }

  function namesFile(url) {
    try {
      return Array.from(new URL(url).searchParams.values()).some(function (value) {
        return FILE_TYPES.test(value);
      });
    } catch (e) {
      return false;
    }
  }

  var LINK_SOURCES = "a[href], area[href], [data-href], [data-url], [data-link], " +
    "[data-download], [data-download-url], [data-file], button[onclick], a[onclick]";

  function linkOf(el) {
    var href = el.getAttribute("href");
    if (href && !/^(#|javascript:)/i.test(href.trim())) return el.href;

    var data = el.dataset;
    var click = (el.getAttribute("onclick") || "")
      .match(/(?:location(?:\.href)?\s*=|location\.(?:assign|replace)\(|window\.open\()\s*['"]([^'"]+)['"]/);
    var value = data.downloadUrl || data.download || data.href || data.url || data.link ||
      data.file || (click && click[1]);
    if (!value || !/^(https?:|\/|\.)|\.\w{2,5}$/i.test(value)) return "";
    try {
      return new URL(value, el.ownerDocument.baseURI).href;
    } catch (e) {
      return "";
    }
  }

  function linkText(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim() ||
      el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("alt") || "";
  }

  function findWrittenUrls(doc) {
    var urls = [];
    var walker = doc.createTreeWalker(doc.body || doc.documentElement, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (node.data.indexOf("http") === -1) continue;
      if (node.parentElement.closest("a, script, style, noscript, #comments, .comments-area")) continue;
      (node.data.match(/https?:\/\/[^\s<>"']+/g) || []).forEach(function (url) {
        urls.push(url.replace(/[.,;:!?)\]]+$/, ""));
      });
    }
    return urls;
  }

  function canVisit(url) {
    return /^https?:/i.test(url) && isSameSite(url) && !UNSAFE_LINK.test(url) &&
      !/\.(jpe?g|png|gif|webp|svg|css|js|xml|json)$/i.test(new URL(url).pathname);
  }

  async function scanAnySite() {
    if (isPokeHarborSite()) {
      statusEl.textContent = "Ready.";
      return;
    }

    var here = urlKey(window.location.href);
    var home = urlKey(window.location.origin);
    var menu = readSiteMenu(document, "nav li, header li, aside li, " +
      '[class*="menu"] li, [id*="menu"] li, [class*="sidebar"] li, [class*="categor"] li'
    ).concat(readLooseMenu(), readCategoryLinks()).filter(function (entry) {
      return canVisit(entry.url) && !isFileUrl(entry.url) && !NOT_SECTIONS.test(entry.name);
    });
    var seen = new Set([here, home]);
    menu = menu.filter(function (entry) {
      var key = urlKey(entry.url);
      if (seen.has(key)) return false;
      return seen.add(key);
    });

    var run = startRun();
    var api = null;
    if (document.querySelector('link[rel="https://api.w.org/"]')) {
      statusEl.textContent = "Looking for sections on the site...";
      try {
        api = await loadPokeHarborApi(document, run.signal);
      } catch (e) {}
    }
    if (state.run !== run) return;

    var ids = new Map((api ? api.systems : []).map(function (s) { return [urlKey(s.url), s]; }));
    var sections = menu.map(function (entry) {
      var known = ids.get(urlKey(entry.url)) || {};
      return {
        id: known.count ? known.id : undefined, name: entry.name,
        url: entry.url, count: known.count
      };
    });
    var known = ids.get(here) || {};
    sections.unshift({
      id: known.count ? known.id : undefined, name: "This list",
      url: window.location.href, live: true,
      hint: "Open every item listed on this page, and on the pages after it"
    });

    state.site = {
      general: true,
      api: api,
      systems: sections.slice(0, 9),
      more: sections.slice(9),
      menuKeys: seen
    };
    endRun(run);
    statusEl.textContent =
      "Scrape the links on this page, or pick a section to find its downloads.";
  }

  function readCategoryLinks() {
    return Array.from(document.querySelectorAll("a[href]")).filter(function (a) {
      return !root.contains(a) && !a.closest("footer") &&
        /\/(category|categories|genres?|collections?|topics?|platforms?)\/[^\/]+\/?$/i.test(a.pathname);
    }).map(function (a) {
      return { name: linkText(a), url: a.href };
    }).filter(function (entry) { return entry.name && entry.name.length <= 40; }).slice(0, 60);
  }

  function readLooseMenu() {
    return Array.from(document.querySelectorAll("nav a[href], header a[href], aside a[href]"))
      .map(function (a) {
        return { name: (a.textContent || "").replace(/\s+/g, " ").trim(), url: a.href };
      })
      .filter(function (entry) { return entry.name && entry.name.length <= 40; });
  }

  function findItemsOnPage(doc, system) {
    var links = Array.from(doc.querySelectorAll("a[href]")).filter(function (a) {
      return !a.closest("nav, header, footer, aside, #comments, [class*='pagin'], [class*='breadcrumb']") &&
        !root.contains(a);
    });

    var files = findFilesOnPage(doc).filter(function (file) { return isFileUrl(file.url); });
    if (files.length >= 3) {
      return files.map(function (file) {
        return {
          title: isHostLabel(file.label) ? describeUrl(file.url).file : file.label,
          postUrl: file.url, system: system, links: [file], checked: true
        };
      });
    }

    var systemKey = urlKey(system.url).split("?")[0];
    var groups = new Map();
    links.forEach(function (a) {
      var key = urlKey(a.href);
      if (!canVisit(a.href) || key === urlKey(system.url) || state.site.menuKeys.has(key)) return;
      if (/\/(author|user|tag|feed)s?\//i.test(a.href)) return;
      if (key.split("?")[0] === systemKey || /\/page\/\d+$/.test(key)) return;

      var parts = new URL(a.href).pathname.split("/").filter(Boolean);
      if (!parts.length) return;
      var pattern = parts.length + ":" + parts.slice(0, -1).map(function (part) {
        return part.replace(/\d+/g, "#");
      }).join("/");
      if (!groups.has(pattern)) groups.set(pattern, { items: new Map(), score: 0, looks: new Set() });
      var group = groups.get(pattern);
      var box = a.closest("article[class], li[class], [class*='card'], [class*='item'], h2[class], h3[class]");
      if (box && (a.closest("h1, h2, h3, h4") || a.querySelector("h1, h2, h3, h4, img"))) {
        group.looks.add(box.tagName + "." + box.className);
      }

      var picture = a.querySelector("img[alt]");
      var text = (a.textContent || "").replace(/\s+/g, " ").trim() ||
        (picture ? picture.alt : "") || linkText(a);
      var item = group.items.get(key);
      if (!item) {
        item = { title: "", postUrl: a.href, system: system };
        group.items.set(key, item);
        group.score += 1;
      }
      if (a.closest("h1, h2, h3, h4") || a.querySelector("h1, h2, h3, h4, img")) group.score += 1;
      if (key.indexOf(systemKey + "/") === 0) group.score += 1;
      if (!/^(read|view|see|learn|show) |^(more|download)$/i.test(text) &&
        (!item.title || a.closest("h1, h2, h3, h4"))) item.title = text;
    });

    var best = Array.from(groups.values()).sort(function (a, b) { return b.score - a.score; })[0];
    if (!best) return [];
    var items = new Map(best.items);
    groups.forEach(function (group) {
      if (group === best) return;
      if (!Array.from(group.looks).some(function (look) { return best.looks.has(look); })) return;
      group.items.forEach(function (item, key) { if (!items.has(key)) items.set(key, item); });
    });
    return Array.from(items.values()).map(function (item) {
      item.title = cleanPokeHarborTitle(item.title.slice(0, 150), item.postUrl);
      return item;
    });
  }

  function findFilesOnPage(doc) {
    var candidates = new Map();
    var section = "";
    var page = doc.baseURI.split("#")[0];

    function add(address, text, sure) {
      var url = unwrapPossibleRedirectUrl(address);
      if (!/^https?:\/\//i.test(url) || UNSAFE_LINK.test(url)) return;
      if (url.split("#")[0] === page || candidates.has(url)) return;

      var sameSite = isSameSite(url);
      var file = isFileUrl(url) || sure;
      var host = !sameSite && getHostRank(url) < 50;
      var says = text.length <= 80 && !/\d[\d.,]*[km]?\+? downloads|downloads?:|how to|manager/i.test(text) &&
        /\b(download|installer|direct link|mirror)\b/i.test(text);
      var downloadPage = sameSite && !state.site.menuKeys.has(urlKey(url)) &&
        (says || namesFile(url) || /\/downloads?\/./i.test(url));
      var elsewhere = !sameSite && !isBlockedDownloadHost(url) && (says || namesFile(url));
      if (!file && !host && !downloadPage && !elsewhere) return;

      candidates.set(url, {
        url: url,
        rating: rateDownloadLink({ textContent: text }, url, section) || 0,
        rank: file ? 0 : host ? getHostRank(url) : downloadPage ? 60 : 65,
        label: text,
        mirror: /mirror/i.test(section + " " + text)
      });
    }

    doc.querySelectorAll("h1, h2, h3, h4, h5, h6, " + LINK_SOURCES).forEach(function (el) {
      if (/^H\d$/.test(el.tagName)) {
        section = el.textContent || "";
        return;
      }
      if (root.contains(el) || el.closest("nav, header, footer, #comments, .comments-area")) return;
      add(linkOf(el), linkText(el), el.hasAttribute("download"));
    });

    section = "";
    doc.querySelectorAll('script[type="application/ld+json"]').forEach(function (script) {
      (script.textContent.match(/"(?:downloadUrl|installUrl)"\s*:\s*"[^"]+"/g) || []).forEach(function (pair) {
        try {
          add(new URL(JSON.parse("{" + pair + "}")[pair.split('"')[1]], doc.baseURI).href, "Download");
        } catch (e) {}
      });
    });
    findWrittenUrls(doc).forEach(function (url) {
      if (isFileUrl(url) || getHostRank(url) < 50) add(url, "");
    });
    return Array.from(candidates.values());
  }

  async function followDownloadPages(links, signal) {
    var best = pickVersions(links)[0];
    if (!best || !opensPage(best) || !canVisit(best.url)) return links;

    var stop = new AbortController();
    function cancel() { stop.abort(); }
    signal.addEventListener("abort", cancel);
    var timer = setTimeout(cancel, 20000);
    try {
      var res = await fetchPokeHarbor(best.url, stop.signal);
      if (!res.ok) return links;
      if (!/html/i.test(res.headers.get("content-type") || "") ||
        /attachment/i.test(res.headers.get("content-disposition") || "")) {
        cancel();
        best.direct = true;
        return links;
      }

      var doc = parseHtml(await res.text());
      var base = doc.head.insertBefore(doc.createElement("base"), doc.head.firstChild);
      base.href = res.url || best.url;
      var found = findFilesOnPage(doc).filter(function (link) { return !opensPage(link); });
      var refresh = doc.querySelector('meta[http-equiv="refresh" i]');
      var next = refresh && (refresh.content.match(/url\s*=\s*['"]?([^'"]+)/i) || [])[1];
      if (next) {
        next = new URL(next, doc.baseURI).href;
        if (/^https?:/i.test(next) && isFileUrl(next)) {
          found.unshift({ url: next, rating: 0, rank: 0, label: "", mirror: false });
        }
      }
      if (!found.length) return links;
      found.forEach(function (link) {
        if (isHostLabel(link.label)) link.label = best.label;
        link.rating = Math.max(link.rating, best.rating);
      });
      var known = new Set(found.map(function (link) { return link.url; }));
      return found.concat(links.filter(function (link) {
        return link !== best && !known.has(link.url);
      }));
    } catch (e) {
      return links;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }

  function isFileIndex(doc) {
    var heading = doc.querySelector("h1");
    return /^\s*(index of|directory listing)/i.test(doc.title || "") ||
      /^\s*(index of|directory listing)/i.test(heading ? heading.textContent : "");
  }

  async function loadPostsFromFolders(system, firstDoc, signal, progress) {
    var start = new URL(system.url);
    var queue = [system.url.split(/[?#]/)[0]];
    var seen = new Set(queue);
    var posts = new Map();
    var failedPages = 0;
    var done = 0;

    while (done < queue.length && done < MAX_PAGES && posts.size < MAX_ITEMS && !signal.aborted) {
      var batch = queue.slice(done, Math.min(done + PARALLEL_REQUESTS, MAX_PAGES));
      var docs = await mapInParallel(batch, signal, async function (url) {
        try {
          return { url: url, doc: url === queue[0] ? firstDoc : await fetchPokeHarborDoc(url, signal) };
        } catch (e) {
          if (!signal.aborted) failedPages++;
          return null;
        }
      });
      done += batch.length;
      docs.forEach(function (page) {
        page.doc.querySelectorAll("a[href]").forEach(function (a) {
          if (root.contains(a) || a.search || !isSameSite(a.href)) return;
          var url = a.href.split("#")[0];
          if (url.indexOf(page.url.replace(/[^\/]*$/, "")) !== 0 || seen.has(url)) return;
          if (/\/$/.test(url)) {
            seen.add(url);
            queue.push(url);
          } else if (isFileUrl(url)) {
            seen.add(url);
            var name = url.slice(url.indexOf(start.pathname.replace(/[^\/]*$/, "")) +
              start.pathname.replace(/[^\/]*$/, "").length);
            try { name = decodeURIComponent(name); } catch (e) {}
            posts.set(url, {
              title: name, postUrl: url, system: system, checked: true,
              links: [{ url: url, rating: 0, rank: 0, label: "", mirror: false }]
            });
          }
        });
      });
      progress(done, Math.min(queue.length, MAX_PAGES));
    }
    return {
      posts: Array.from(posts.values()), failedPages: failedPages,
      cut: done < queue.length && posts.size < MAX_ITEMS
    };
  }

  var KEEP_RESULTS = 24 * 60 * 60 * 1000;
  var UNFINISHED = "cg-link-scraper-unfinished";
  var restoring = false;
  var leaving = false;
  var saveTimer = null;
  var placeTimer = null;

  function saveResults() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveResultsNow, 300);
  }

  function saveResultsNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (state.activeTab !== "pokeharbor" || !state.site || !state.posts.length) return;
    return writeStore({
      results: {
        time: state.resultsTime,
        posts: state.posts.map(function (post) {
          return {
            title: post.title, postUrl: post.postUrl, links: post.links,
            checked: post.checked, failed: post.failed, deleted: post.deleted,
            system: { name: post.system.name, url: post.system.url }
          };
        }),
        lastSystem: state.lastSystem ? state.lastSystem.url : "",
        deleted: Array.from(state.deletedUrls),
        health: Array.from(state.linkHealth),
        names: state.allLinks.filter(function (link) {
          return link.desc !== link.autoDesc;
        }).map(function (link) { return [link.url, link.desc]; })
      }
    });
  }

  function savePlace() {
    clearTimeout(placeTimer);
    placeTimer = setTimeout(savePlaceNow, 300);
  }

  function savePlaceNow() {
    clearTimeout(placeTimer);
    placeTimer = null;
    if (restoring || state.activeTab !== "pokeharbor" || !state.posts.length) return;
    writeStore({ resultsPlace: { view: state.view, scroll: listView.scrollTop } });
  }

  window.addEventListener("pageshow", function () { leaving = false; });
  window.addEventListener("pagehide", function () {
    leaving = true;
    if (saveTimer) saveResultsNow();
    if (placeTimer) savePlaceNow();
  });
  listView.addEventListener("scroll", savePlace);

  async function restoreResults() {
    var stored = await readStore(["results", "resultsPlace"]);
    var results = stored.results;
    if (state.activeTab !== "pokeharbor" || !state.site || state.run) return false;
    if (!results || !results.posts || Date.now() - results.time > KEEP_RESULTS) return false;

    var systems = new Map(state.site.systems.concat(state.site.more).map(function (s) {
      return [urlKey(s.url), s];
    }));
    restoring = true;
    state.resultsTime = results.time;
    state.posts = results.posts.map(function (post) {
      return Object.assign({}, post, {
        system: systems.get(urlKey(post.system.url)) || post.system
      });
    });
    state.lastSystem = results.lastSystem && systems.get(urlKey(results.lastSystem)) || null;
    state.deletedUrls = new Set(results.deleted);
    state.linkHealth = new Map(results.health);
    state.allLinks = results.names.map(function (pair) {
      return { url: pair[0], desc: pair[1] };
    });
    var place = stored.resultsPlace || {};
    state.view = place.view || "all";
    buildLinksFromPosts();
    renderSystems();
    applyFilter();
    listView.scrollTop = place.scroll || 0;
    restoring = false;

    statusEl.textContent += " Kept from " +
      new Date(results.time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ".";
    return true;
  }

  function markUnfinished(systems) {
    if (state.activeTab !== "pokeharbor") return;
    try {
      if (systems) {
        sessionStorage.setItem(UNFINISHED, JSON.stringify(systems.map(function (s) { return s.url; })));
      } else {
        sessionStorage.removeItem(UNFINISHED);
      }
    } catch (e) {}
  }

  function takeUnfinished() {
    var urls = [];
    try {
      urls = JSON.parse(sessionStorage.getItem(UNFINISHED)) || [];
      sessionStorage.removeItem(UNFINISHED);
    } catch (e) {}
    var keys = new Set(urls.map(urlKey));
    return state.site.systems.concat(state.site.more).filter(function (s) {
      return keys.has(urlKey(s.url));
    });
  }

  function startRun() {
    var run = new AbortController();
    state.run = run;
    renderScrapeButton();
    renderSystems();
    renderViews();
    return run;
  }

  function endRun(run) {
    if (state.run !== run) return;
    state.run = null;
    renderScrapeButton();
    renderSystems();
    renderViews();
  }

  function renderScrapeButton() {
    scrapeBtn.classList.toggle("cg-stop", !!state.run);
    if (state.run) scrapeBtn.textContent = "Stop";
    else if (state.selected.size) scrapeBtn.textContent = "Scrape ticked (" + state.selected.size + ")";
    else if (state.activeTab !== "pokeharbor") scrapeBtn.textContent = "Scrape links";
    else if (!state.site) scrapeBtn.textContent = "Scan site";
    else scrapeBtn.textContent = "Scrape all systems";
  }

  function isDatedPostUrl(url) {
    try {
      return isSameSite(url) &&
        /^\/20\d{2}\/\d{2}\/[^\/]+\/?$/.test(new URL(url).pathname);
    } catch (e) {
      return false;
    }
  }

  function cleanPokeHarborTitle(text, url) {
    var title = String(text || "")
      .replace(/\s+/g, " ")
      .replace(/\bAdmin\b/gi, "")
      .replace(/\b\d+\s*Min\s*Read\b/gi, "")
      .trim();

    if (!title || title.length < 3) {
      try {
        var slug = new URL(url).pathname.split("/").filter(Boolean).pop();
        title = slug
          .replace(/-/g, " ")
          .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      } catch (e) {
        title = url;
      }
    }

    return title;
  }

  function getPokeHarborMainContainer(doc) {
    return (
      doc.querySelector("main") ||
      doc.querySelector('[role="main"]') ||
      doc.querySelector("#primary") ||
      doc.querySelector(".site-main") ||
      doc.querySelector(".content-area") ||
      doc.querySelector(".main-content") ||
      doc.querySelector(".td-ss-main-content") ||
      doc.body
    );
  }

  function findPostsOnPage(doc, system) {
    if (state.site.general) return findItemsOnPage(doc, system);

    var main = getPokeHarborMainContainer(doc);
    var categoryKeys = new Set();
    var site = state.site;
    site.systems.concat(site.more).forEach(function (s) { categoryKeys.add(urlKey(s.url)); });

    function collect(links, accept) {
      var found = new Map();
      links.forEach(function (a) {
        if (!accept(a) || found.has(urlKey(a.href))) return;
        found.set(urlKey(a.href), {
          title: cleanPokeHarborTitle(a.textContent, a.href),
          postUrl: a.href,
          system: system
        });
      });
      return Array.from(found.values());
    }

    var titleLinks = Array.from(main.querySelectorAll(
      'h1 a[href], h2 a[href], h3 a[href], h4 a[href], [class*="title"] a[href], a[rel~="bookmark"]'
    )).filter(function (a) {
      return !a.closest('nav, footer, aside, .sidebar, .widget, #comments');
    });

    var dated = collect(titleLinks, function (a) { return isDatedPostUrl(a.href); });
    if (dated.length) return dated;

    var systemKey = urlKey(system.url);
    return collect(titleLinks, function (a) {
      var key = urlKey(a.href);
      if (!isSameSite(a.href) || key === urlKey(window.location.origin)) return false;
      if (key === systemKey || site.menuKeys.has(key) || categoryKeys.has(key)) return false;
      if (/\/(author|tag|category|feed)\//i.test(a.href)) return false;
      return !(key.indexOf(systemKey) === 0 && /^\D*\d+$/.test(key.slice(systemKey.length)));
    });
  }

  function getPokeHarborBaseCategoryUrl(url) {
    try {
      var u = new URL(url);
      var path = u.pathname.replace(/\/page\/\d+\/?$/, "/");
      return u.origin + path.replace(/\/?$/, "/");
    } catch (e) {
      return url;
    }
  }

  function findNextLink(doc) {
    return doc.querySelector('link[rel="next"], a[rel~="next"], a.next') ||
      (state.site.general && Array.from(doc.querySelectorAll("a[href]")).find(function (a) {
        return !root.contains(a) && isSameSite(a.href) && canVisit(a.href) &&
          /^(next( page)?|older( posts| entries)?|load more|show more)?\s*[\u203a\u00bb\u2192>]*$/i.test(linkText(a)) &&
          linkText(a) !== "" && a.getAttribute("href").charAt(0) !== "#";
      })) || null;
  }

  function findPager(doc, categoryUrl) {
    var baseKey = urlKey(categoryUrl.split("?")[0]);
    var last = 1;
    var template = null;

    doc.querySelectorAll("a[href]").forEach(function (a) {
      if (!isSameSite(a.href)) return;
      var text = (a.textContent || "").trim();
      var inPager = a.closest('[class*="pagin"], [class*="nav-links"], [class*="pager"], [aria-label*="agination"]');
      if (urlKey(a.href).indexOf(baseKey) !== 0 && !inPager) return;

      var match = a.href.match(/^(.*[\/=])(\d{1,5})(\/?(?:[&#?].*)?)$/);
      if (!match) return;
      var n = parseInt(match[2], 10);
      var isPageLink = text === match[2] || /page[d]?[\/=]$/i.test(match[1]);
      if (!isPageLink || n <= last) return;

      last = n;
      template = match;
    });

    var nextLink = findNextLink(doc);
    return {
      last: last,
      next: !template && nextLink && isSameSite(nextLink.href) ? nextLink.href : null,
      urlFor: function (n) { return template[1] + n + template[3]; }
    };
  }

  async function loadPostsFromPages(system, signal, progress) {
    var posts = new Map();
    var failedPages = 0;

    function add(found) {
      found.forEach(function (post) {
        var key = urlKey(post.postUrl);
        if (!posts.has(key)) posts.set(key, post);
      });
    }

    var firstDoc = system.live ? document : await fetchPokeHarborDoc(system.url, signal);
    if (state.site.general && isFileIndex(firstDoc)) {
      return loadPostsFromFolders(system, firstDoc, signal, progress);
    }
    var firstPage = findPostsOnPage(firstDoc, system);
    add(firstPage);
    var pager = findPager(firstDoc, system.url);
    var limit = state.site.general ? MAX_PAGES : Infinity;
    var cut = pager.last > limit;
    if (cut) pager.last = limit;
    progress(1, pager.last);

    var pageNumbers = [];
    for (var n = 2; n <= pager.last; n++) pageNumbers.push(n);

    var done = 1;
    var pages = await mapInParallel(pageNumbers, signal, async function (n) {
      var found = [];
      try {
        found = findPostsOnPage(await fetchPokeHarborDoc(pager.urlFor(n), signal), system);
      } catch (e) {
        if (signal.aborted) return null;
      }
      if (!found.length) failedPages++;
      progress(++done, pager.last);
      return found;
    });
    pages.forEach(add);

    var visited = new Set([urlKey(system.url)]);
    var next = pager.next;
    while (next && !signal.aborted && !visited.has(urlKey(next)) && visited.size < limit) {
      visited.add(urlKey(next));
      try {
        var doc = await fetchPokeHarborDoc(next, signal);
        add(findPostsOnPage(doc, system));
        next = findPager(doc, system.url).next ||
          (findNextLink(doc) || {}).href;
        progress(visited.size, visited.size + 1);
      } catch (e) {
        if (!signal.aborted) failedPages++;
        next = null;
      }
    }

    return {
      posts: Array.from(posts.values()),
      failedPages: failedPages,
      cut: cut || visited.size >= limit,
      repeated: pager.last > 1 && !failedPages && !signal.aborted &&
        posts.size <= firstPage.length
    };
  }

  async function loadPostsFromApi(system, signal, progress) {
    var params =
      "categories%5Bterms%5D=" + system.id +
      "&categories%5Binclude_children%5D=true" +
      "&per_page=100&_fields=id,link,title,content&page=";
    var path = "wp/v2/posts";

    function toPosts(items) {
      return items.map(function (item) {
        var doc = parseHtml((item.content && item.content.rendered) || "");
        return {
          title: cleanPokeHarborTitle(
            plainText(item.title && item.title.rendered), item.link
          ),
          postUrl: item.link,
          system: system,
          links: findDownloadLinks(doc)
        };
      });
    }

    var first = await fetchPokeHarborApi(state.site.api.root, path, params + 1, signal);
    if (!first.items.length || !first.items[0].link) throw new Error("No posts");
    var posts = toPosts(first.items);
    progress(1, first.pages);

    var pageNumbers = [];
    for (var n = 2; n <= first.pages; n++) pageNumbers.push(n);

    var done = 1;
    var pages = await mapInParallel(pageNumbers, signal, async function (n) {
      try {
        var answer = await fetchPokeHarborApi(state.site.api.root, path, params + n, signal);
        progress(++done, first.pages);
        return toPosts(answer.items);
      } catch (e) {
        return null;
      }
    });
    pages.forEach(function (found) { posts = posts.concat(found); });

    return {
      posts: posts,
      failedPages: signal.aborted ? 0 : pageNumbers.length - pages.length
    };
  }

  function unwrapPossibleRedirectUrl(href) {
    try {
      var u = new URL(href, window.location.href);
      var keys = ["url", "u", "target", "redirect", "redirect_to", "to", "link"];
      for (var i = 0; i < keys.length; i++) {
        var raw = u.searchParams.get(keys[i]);
        if (raw && /^https?:\/\//i.test(raw)) return decodeURIComponent(raw);
      }
      return u.href;
    } catch (e) {
      return href;
    }
  }

  function getHostRank(url) {
    try {
      var host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();

      if (host.indexOf("mediafire.com") !== -1) return 1;
      if (host.indexOf("mega.nz") !== -1 || host.indexOf("mega.io") !== -1) return 2;
      if (host.indexOf("drive.google.com") !== -1) return 3;
      if (host.indexOf("dropbox.com") !== -1) return 4;
      if (host.indexOf("pixeldrain.com") !== -1) return 5;
      if (host.indexOf("gofile.io") !== -1) return 6;
      if (host.indexOf("archive.org") !== -1) return 7;
      if (host.indexOf("1fichier.com") !== -1) return 8;
      if (host === "1drv.ms" || host === "onedrive.live.com") return 9;
      if (host === "sourceforge.net" && /\/files(\/|$)/.test(new URL(url).pathname)) return 11;
      if (host === "github.com" && /\/releases(\/|$)/.test(new URL(url).pathname)) return 10;

      return 50;
    } catch (e) {
      return 999;
    }
  }

  function isBlockedDownloadHost(url) {
    try {
      var host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();

      var blockedHosts = [
        "pokeharbor.com",
        "facebook.com",
        "twitter.com",
        "x.com",
        "instagram.com",
        "wordpress.org",
        "youtube.com",
        "youtu.be",
        "discord.gg",
        "discord.com",
        "reddit.com",
        "whatsapp.com",
        "t.me",
        "telegram.me",
        "pinterest.com",
        "linkedin.com"
      ];

      return blockedHosts.some(function (blocked) {
        return host === blocked || host.endsWith("." + blocked);
      });
    } catch (e) {
      return true;
    }
  }

  function rateDownloadLink(anchor, url, section) {
    var text = (anchor.textContent || "").toLowerCase();
    var known = getHostRank(url) < 50;
    var looksLikeDownload =
      /download|mirror|patch file|mediafire|\bmega\b|google drive|gdrive|dropbox|pixeldrain|gofile|1fichier|one ?drive/
        .test(text + " " + url.toLowerCase());
    if (!known && !looksLikeDownload) return null;

    var file = "";
    try {
      file = decodeURIComponent(new URL(url).pathname).toLowerCase();
    } catch (e) {}

    if (
      /\.(pdf|xlsx?|docx?|txt|sav|png|jpe?g|csv)(\/|$)/.test(file) ||
      /\bdoc(s|umentation)?\b|guide|walkthrough|cheat|credits|changelog|patch notes|pok[eé]dex/.test(text) ||
      /^\s*(vba|visual ?boy|mgba|desmume|emulator)/.test(text) ||
      /useful|documentation|resources|credits/i.test(section)
    ) {
      return 2;
    }
    return /previous|older|old version|archive|outdated/i.test(section + " " + text) ? 1 : 0;
  }

  function findDownloadLinks(postDoc) {
    if (state.site.general) return findFilesOnPage(postDoc);

    var candidates = [];
    var section = "";

    postDoc.querySelectorAll("h1, h2, h3, h4, h5, h6, a[href]").forEach(function (el) {
      if (el.tagName !== "A") {
        section = el.textContent || "";
        return;
      }
      if (el.closest("#comments, .comments-area, .comment-list")) return;

      var href = unwrapPossibleRedirectUrl(el.href);
      if (!href || !/^https?:\/\//i.test(href)) return;
      if (isSameSite(href) || isBlockedDownloadHost(href)) return;

      var rating = rateDownloadLink(el, href, section);
      if (rating === null) return;

      candidates.push({
        url: href,
        rating: rating,
        rank: getHostRank(href),
        label: (el.textContent || "").replace(/\s+/g, " ").trim(),
        mirror: /mirror/i.test(section)
      });
    });

    return candidates;
  }

  function pickVersions(links) {
    if (!links || !links.length) return [];
    var preferred = Number(hostSelect.value);

    function hostOrder(link) {
      return link.rank === preferred ? 0 : link.rank;
    }

    var sorted = links.slice().sort(function (a, b) {
      return a.rating - b.rating || hostOrder(a) - hostOrder(b);
    });
    var best = sorted[0];
    if (!versionsBox.checked || best.rating !== 0) return [best];

    var urls = new Set([best.url]);
    return [best].concat(sorted.filter(function (c) {
      if (c.rating !== 0 || c.rank !== best.rank) return false;
      if (urls.has(c.url) || isHostLabel(c.label) || (c.mirror && !best.mirror)) return false;
      urls.add(c.url);
      return true;
    }));
  }

  function findSpares(post, link) {
    function edition(l) {
      return isHostLabel(l.label) ? "" : l.label.toLowerCase();
    }
    var version = findVersion(link, post);
    return post.links.filter(function (other) {
      if (other.url === link.url || other.rating !== 0 || link.rating !== 0) return false;
      if (opensPage(other)) return false;
      if (edition(other) !== edition(link)) return false;
      var otherVersion = findVersion(other, post);
      return !version || !otherVersion || compareVersions(otherVersion, version) === 0;
    }).sort(function (a, b) { return a.rank - b.rank; });
  }

  function findReplacement(post, link) {
    if (state.linkHealth.get(link.url) !== "dead") return null;
    return findSpares(post, link).find(function (spare) {
      return state.linkHealth.get(spare.url) === "ok";
    }) || null;
  }

  function isHostLabel(label) {
    return !label ||
      /^(https?:|download|mirror|link|here|media ?fire|mega|google drive|gdrive|one ?drive|dropbox)/i
        .test(label);
  }

  function opensPage(link) {
    var url = link.url;
    if (link.direct) return false;
    try {
      var u = new URL(url);
      if (isFileUrl(url)) return false;
      if (u.hostname === "github.com") return u.pathname.indexOf("/releases/download/") === -1;
      return getHostRank(url) >= 50;
    } catch (e) {
      return false;
    }
  }

  function buildLinksFromPosts() {
    var edited = new Map(state.allLinks.map(function (link) {
      return [link.url, link];
    }));
    var links = [];

    state.posts.forEach(function (post) {
      if (post.deleted) return;
      var versions = pickVersions(post.links);

      versions.forEach(function (picked) {
        var spare = versions.length === 1 ? findReplacement(post, picked) : null;
        var version = spare || picked;
        if (state.deletedUrls.has(version.url) || state.deletedUrls.has(picked.url)) return;
        var autoDesc =
          post.system.name + " | " + post.title +
          (versions.length > 1 && !isHostLabel(version.label) ? " (" + version.label + ")" : "") +
          (opensPage(version) ? " [opens a page]" : "");
        var before = edited.get(version.url) || edited.get(picked.url);
        var number = findVersion(version, post);
        links.push({
          url: version.url,
          post: post,
          version: number,
          direct: version.direct,
          switchedFrom: spare ? picked.url : "",
          updatedFrom: findUpdatedFrom(post, version, number, versions.length === 1),
          autoDesc: autoDesc,
          desc: before && before.desc !== before.autoDesc ? before.desc : autoDesc
        });
      });
    });

    state.allLinks = links;
  }

  async function fetchPokeHarbor(url, signal) {
    if (isSameSite(url)) {
      var u = new URL(url);
      u.protocol = window.location.protocol;
      u.host = window.location.host;
      url = u.href;
    }
    for (var attempt = 1; ; attempt++) {
      var res = await fetch(url, { credentials: "same-origin", signal: signal });
      var busy = res.status === 429 || res.status === 503;
      if ((!busy && res.status < 500) || attempt === (busy ? 4 : 2)) {
        return res;
      }

      var seconds = parseInt(res.headers.get("Retry-After"), 10);
      if (isNaN(seconds) || seconds < 0) seconds = attempt * 2;
      await delay(Math.min(seconds, 15) * 1000, signal);
    }
  }

  async function mapInParallel(items, signal, work) {
    var results = new Array(items.length);
    var next = 0;

    async function worker() {
      while (!signal.aborted && next < items.length) {
        var index = next++;
        results[index] = await work(items[index]);
      }
    }

    var workers = [];
    for (var i = 0; i < Math.min(PARALLEL_REQUESTS, items.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    return results.filter(Boolean);
  }

  async function scrapeSystems(systems) {
    if (state.run) return;

    var run = startRun();
    var signal = run.signal;
    markUnfinished(systems);
    var posts = new Map();
    var notes = [];
    var failedPages = 0;
    var failedPosts = 0;

    setProgressSteps([
      { id: "posts", label: "Get posts" },
      { id: "downloads", label: "Check posts" }
    ]);

    try {
      for (var i = 0; i < systems.length && !signal.aborted; i++) {
        var system = systems[i];
        var prefix = systems.length > 1
          ? "System " + (i + 1) + " of " + systems.length + ": "
          : "";
        var progress = function (done, total) {
          if (signal.aborted) return;
          statusEl.textContent =
            prefix + "reading " + system.name + ", part " + done + " of " + total + "...";
          updateProgressStep("posts", i + done / total, systems.length);
        };

        var loaded = null;
        statusEl.textContent = prefix + "opening " + system.name + "...";

        if (state.site.api && system.id) {
          try {
            loaded = await loadPostsFromApi(system, signal, progress);
          } catch (e) {
          }
        }
        if (!loaded && !signal.aborted) {
          try {
            loaded = await loadPostsFromPages(system, signal, progress);
          } catch (e) {
            if (!signal.aborted) notes.push("Couldn't open " + system.name + " (" + e.message + ").");
          }
        }
        if (!loaded) continue;

        failedPages += loaded.failedPages;
        if (loaded.cut) notes.push("Read the first " + MAX_PAGES + " pages of " + system.name + ".");
        if (loaded.repeated) {
          notes.push(system.name + " kept repeating its first page, so posts are probably missing.");
        }
        if (!loaded.posts.length && !signal.aborted) {
          notes.push(state.site.general
            ? "No list of items found in " + system.name + "."
            : "No posts found in " + system.name + ". The site may have changed.");
        }
        loaded.posts.forEach(function (post) {
          var key = urlKey(post.postUrl);
          if (!posts.has(key)) posts.set(key, post);
        });
      }

      var all = Array.from(posts.values());
      if (state.site.general && all.length > MAX_ITEMS) {
        notes.push("Took the first " + MAX_ITEMS + " of " + all.length + " items.");
        all = all.slice(0, MAX_ITEMS);
      }
      var unchecked = all.filter(function (post) { return !post.links || !post.links.length; });
      var checked = 0;
      if (!signal.aborted) {
        completeProgressStep("posts");
        updateProgressStep("downloads", all.length - unchecked.length, all.length);
      }

      await mapInParallel(unchecked, signal, async function (post) {
        try {
          post.links = findDownloadLinks(
            await fetchPokeHarborDoc(post.postUrl, signal)
          );
          if (state.site.general) post.links = await followDownloadPages(post.links, signal);
          post.checked = true;
        } catch (e) {
          if (signal.aborted) return;
          post.failed = true;
          failedPosts++;
        }
        if (signal.aborted) return;
        checked++;
        statusEl.textContent =
          "Checking post " + checked + " of " + unchecked.length + ": " + post.title;
        updateProgressStep(
          "downloads", all.length - unchecked.length + checked, all.length
        );
      });

      if (state.run !== run || leaving) return;

      state.posts = all;
      state.resultsTime = Date.now();
      state.view = "all";
      state.deletedUrls = new Set();
      state.allLinks = [];
      buildLinksFromPosts();
      state.links = [];
      if (state.site.general && !state.allLinks.length && findSkippedPosts().length) {
        state.view = "skipped";
      }
      if (state.allLinks.length) applyFilter();
      else render();

      var missing = all.filter(function (post) {
        return post.checked && !post.links.length;
      }).length;

      var summary =
        (signal.aborted ? "Stopped. " : "Done. ") +
        state.allLinks.length + " download links from " + all.length +
        (state.site.general ? " items" : " posts");
      if (state.links.length !== state.allLinks.length) {
        summary += " (showing " + state.links.length + " after filters)";
      }
      summary += ".";
      if (!all.length) {
        summary = signal.aborted ? "Stopped." : "Nothing was found.";
      }
      var pageLinks = state.allLinks.filter(function (link) {
        return opensPage(link);
      }).length;
      if (pageLinks) summary += " Links that open a page: " + pageLinks + ".";
      var updated = state.allLinks.filter(isUpdated).length;
      if (updated) summary += " Updated since you saved them: " + updated + ".";
      if (missing) summary += " No download on " + missing + ".";
      if (failedPosts) summary += " Posts that failed to load: " + failedPosts + ".";
      if (failedPages) summary += " Pages that failed to load: " + failedPages + ".";
      if (!signal.aborted && all.length >= 5 && missing > all.length / 2) {
        notes.push(state.site.general
          ? "Most items had no download link this can read. Open one under Skipped to check it."
          : "Most posts had no download link. The site may have changed, so check these results.");
      }
      if (notes.length || failedPages) writeStore({ siteCache: null });
      statusEl.textContent = [summary].concat(notes).join(" ");
      statusEl.title = statusEl.textContent;
      setProgressSteps([]);
      markUnfinished(null);
      saveResults();
      savePlace();
    } catch (e) {
      if (state.run !== run) return;
      markUnfinished(null);
      statusEl.textContent = "PokeHarbor scrape failed: " + e.message;
    } finally {
      endRun(run);
    }
  }

  function delay(ms, signal) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
      signal.addEventListener("abort", resolve, { once: true });
    });
  }

  function saveAsMeta4() {
    function escapeXml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    }

    var usedNames = new Set();

    function uniqueName(name) {
      var result = name;
      for (var n = 2; usedNames.has(result.toLowerCase()); n++) {
        result = name + " (" + n + ")";
      }
      usedNames.add(result.toLowerCase());
      return result;
    }

    var filesXml = state.links.map(function (item, index) {
      var url = item.url || "";
      var filename = (item.desc || "").trim() || "link" + (index + 1);

      if (!filename || filename.indexOf("http") === 0) {
        try {
          var urlObj = new URL(url);
          var parts = urlObj.pathname.split("/").filter(Boolean);
          filename = parts[parts.length - 1] || "link" + (index + 1);
        } catch (e) {
          filename = "link" + (index + 1);
        }
      }

      filename = uniqueName(filename.replace(/[\\/:*?"<>|]/g, "_").trim());

      return (
        '  <file name="' + escapeXml(filename) + '">\n' +
        '    <url>' + escapeXml(url) + '</url>\n' +
        "  </file>"
      );
    }).join("\n");

    var xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<metalink xmlns="urn:ietf:params:xml:ns:metalink">\n' +
      filesXml + "\n" +
      "</metalink>\n";

    var blob = new Blob([xml], { type: "application/metalink4+xml" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "links-" + Date.now() + ".meta4";

    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(function () {
      a.remove();
      URL.revokeObjectURL(url);
    }, 0);
  }

  render();
  loadSettings().then(function () {
    root.style.visibility = "visible";
    setOpen(true);
    showUpdate();
    if (isPokeHarborSite()) {
      setActiveTab("pokeharbor");
      askAboutAds({ type: "getAds" }).then(renderAds);
    } else {
      scanAnySite();
    }
  });
})();
