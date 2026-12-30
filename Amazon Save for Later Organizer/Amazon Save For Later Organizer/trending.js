const TRENDING_URL = "https://www.amazon.com/gp/movers-and-shakers";
const BEST_SELLERS_URL = "https://www.amazon.com/gp/bestsellers";
const TRENDING_COUNT = 50;
const TRENDING_MOST_PAGES = 8;
const TRENDING_AT_ONCE = 3;
const PRIVACY_URL = "https://github.com/ChimeraGaming/Chromium-Based-Web-Extensions/blob/main/Amazon%20Save%20for%20Later%20Organizer/PRIVACY.md";

const SHOPS = {
  "arts-crafts": "Arts, Crafts & Sewing", "automotive": "Automotive", "baby-products": "Baby", "beauty": "Beauty & Personal Care", "books": "Books",
  "electronics": "Electronics", "fashion": "Clothing, Shoes & Jewelry", "grocery": "Grocery & Gourmet Food", "hi": "Tools & Home Improvement",
  "home-garden": "Home & Kitchen", "hpc": "Health & Household", "kitchen": "Kitchen & Dining", "lawn-garden": "Patio, Lawn & Garden",
  "musical-instruments": "Musical Instruments", "office-products": "Office Products", "pc": "Computers & Accessories", "pet-supplies": "Pet Supplies",
  "sporting-goods": "Sports & Outdoors", "toys-and-games": "Toys & Games", "videogames": "Video Games", "wireless": "Cell Phones & Accessories"
};

const INTERESTS = {
  "Baby": ["baby-products"], "Beauty": ["beauty"], "Books": ["books"], "Cars": ["automotive"], "Clothes and shoes": ["fashion"],
  "Cooking": ["kitchen", "grocery"], "Crafts": ["arts-crafts", "office-products"], "Gaming": ["videogames"], "Garden": ["lawn-garden"],
  "Health": ["hpc"], "Home": ["home-garden"], "Music": ["musical-instruments"], "Pets": ["pet-supplies"], "Phones": ["wireless"],
  "Sports and outdoors": ["sporting-goods"], "Tech": ["electronics", "pc"], "Tools": ["hi"], "Toys and games": ["toys-and-games"]
};

const GENDERS = { "any": "Anyone", "women": "Women or girls", "men": "Men or boys" };
const AGES = { "any": "Any age", "baby": "0 to 2", "kid": "3 to 12", "teen": "13 to 17", "adult": "18 and up" };
const USUAL_SHOPS = {
  "baby": ["baby-products", "toys-and-games", "fashion", "books"],
  "kid": ["toys-and-games", "books", "fashion", "videogames", "arts-crafts", "sporting-goods"],
  "teen": ["fashion", "videogames", "electronics", "books", "beauty", "sporting-goods", "arts-crafts", "wireless"],
  "adult": ["home-garden", "kitchen", "electronics", "fashion", "beauty", "books", "hi", "sporting-goods", "pet-supplies", "automotive"]
};
const FASHION_PAGES = {
  "women": { "adult": "7147440011", "teen": "7147440011", "any": "7147440011", "kid": "7147442011", "baby": "7147444011" },
  "men": { "adult": "7147441011", "teen": "7147441011", "any": "7147441011", "kid": "7147443011", "baby": "7147444011" },
  "any": { "baby": "7147444011" }
};
const BOOK_PAGES = { "baby": "4", "kid": "4", "teen": "28" };

const SAYS_WOMEN = /\b(?:wom[ae]n|ladies|girls?|her)(?:'?s)?\b/i;
const SAYS_MEN = /\b(?:m[ae]n|boys?|him)(?:'?s)?\b/i;
const SAYS_LITTLE = /\b(?:bab(?:y|ies)|infants?|newborns?|toddlers?)\b/i;
const SAYS_KIDS = /\b(?:kids?|child(?:ren)?|boys?|girls?|ages? \d)\b/i;
const SAYS_ADULT = /\b(?:adults?|wom[ae]n|m[ae]n)(?:'?s)?\b/i;
const NOT_FOR_MINORS = /\b(?:adults? only|wine|beer|whiskey|vodka|liquor|cocktails?|alcohol|vapes?|cigars?|cigarettes?|tobacco|cbd|thc|hemp|sex|sexual|erotic|lingerie|lubricants?|condoms?|vibrators?|knife|knives|ammo|ammunition|weight loss|testosterone)\b/i;
const NOT_FOR_SHOPPING = /\b(?:apps|digital|kindle|audible|software|gift cards|movies|amazon devices|collectible coins)\b/i;
const NOT_TRENDING = /\b(?:history|recent|recently|viewed|inspired|again|sponsored|related|recommended|customers|your)\b/i;

let trendingNote = "";
let trendingRun = 0;

function asinOf(href) {
  return href?.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?![A-Z0-9])/)?.[1];
}

function departmentIn(heading) {
  const name = heading.replace(/\s+/g, " ").trim();
  if (NOT_TRENDING.test(name)) return null;
  return name.replace(/^.*?(?:movers (?:&|and) shakers|best sellers)\s*(?:in|:|-)?\s*/i, "").replace(/\s*see more$/i, "").trim().slice(0, 60);
}

function pictureIn(card) {
  for (const img of card.querySelectorAll("img")) {
    for (const name of ["src", "data-src", "data-a-hires"]) {
      try {
        const url = new URL(img.getAttribute(name));
        if (url.protocol === "https:" && /(?:^|\.)(?:media-amazon|ssl-images-amazon|images-amazon)\.com$/.test(url.hostname) && url.pathname.includes("/images/I/")) {
          return { url: url.href, alt: img.alt.trim() };
        }
      } catch {}
    }
  }
  return null;
}

function textIn(card) {
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) parts.push(walker.currentNode.data);
  return parts.join(" ").replace(/\s+/g, " ");
}

function readTrendingCard(card, key) {
  const picture = pictureIn(card);
  const texts = [...card.querySelectorAll("a")].filter(a => asinOf(a.getAttribute("href")) === key)
    .map(a => a.textContent.replace(/\s+/g, " ").trim()).filter(text => text && !/^[$#\d]|out of 5 stars/.test(text));
  const title = [picture?.alt || "", ...texts].sort((a, b) => b.length - a.length)[0];
  if (!title || !picture) return null;
  const text = [title, ...texts].reduce((rest, name) => rest.replaceAll(name, " "), textIn(card));
  const gainText = card.querySelector("[class*='percent'], [class*='pct']")?.textContent || text;
  const priceText = card.querySelector("[class*='p13n-sc-price'], .a-price .a-offscreen")?.textContent || text;
  return {
    key, title, image: picture.url,
    url: `https://www.amazon.com/dp/${key}`,
    price: priceText.match(/\$\d[\d,]*(?:\.\d{2})?/)?.[0] || "",
    rank: Number(text.match(/#(\d{1,3})(?!\d)/)?.[1]) || 0,
    gain: Number(gainText.match(/([\d,]+)\s*%/)?.[1].replaceAll(",", "")) || 0
  };
}

function readTrendingPage(doc, department) {
  const found = new Map();
  const headings = [...doc.querySelectorAll("h1, h2, h3")];
  for (const link of doc.querySelectorAll("a[href*='/dp/'], a[href*='/gp/product/']")) {
    const key = asinOf(link.getAttribute("href"));
    if (!key || found.has(key)) continue;
    let card = link;
    while (card.parentElement && card.parentElement !== doc.body) {
      const parent = card.parentElement;
      if (parent.querySelector("h1, h2") || [...parent.querySelectorAll("a")].some(a => (asinOf(a.getAttribute("href")) || key) !== key)) break;
      card = parent;
    }
    const heading = headings.findLast(h => h.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING);
    const name = heading ? departmentIn(heading.textContent) : "";
    if (name === null || NOT_FOR_SHOPPING.test(department || name)) continue;
    const item = readTrendingCard(card, key);
    if (item) found.set(key, { ...item, department: department || name });
  }
  return [...found.values()];
}

async function openTrendingPage(url) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return new DOMParser().parseFromString(await response.text(), "text/html");
}

function departmentLinks(doc, start) {
  const links = new Map();
  for (const a of doc.querySelectorAll("a[href]")) {
    let url;
    try { url = new URL(a.getAttribute("href"), start); } catch { continue; }
    const name = a.textContent.replace(/\s+/g, " ").trim();
    if (url.hostname !== "www.amazon.com" || !name || name.length > 50 || /see more/i.test(name) || NOT_FOR_SHOPPING.test(name)) continue;
    const slug = url.pathname.match(/\/(?:gp\/movers-and-shakers|gp\/bestsellers|zgbs)\/([a-z][\w-]*)(?:\/|$)/)?.[1];
    if (slug && !links.has(slug)) links.set(slug, { name, url: `${start}/${slug}` });
  }
  return [...links.values()];
}

function shopsFor({ age, gender, interests }) {
  const chosen = interests.flatMap(name => INTERESTS[name]);
  const slugs = chosen.length ? chosen : USUAL_SHOPS[age] || USUAL_SHOPS.adult;
  return [...new Set(slugs)].map(slug => {
    const page = slug === "fashion" ? FASHION_PAGES[gender][age] : slug === "books" ? BOOK_PAGES[age] : "";
    return { name: SHOPS[slug], path: page ? `${slug}/${page}` : slug };
  });
}

function suits({ title }, { gender, age, interests }) {
  if (gender === "women" && SAYS_MEN.test(title) && !SAYS_WOMEN.test(title)) return false;
  if (gender === "men" && SAYS_WOMEN.test(title) && !SAYS_MEN.test(title)) return false;
  if (age !== "adult" && age !== "any" && NOT_FOR_MINORS.test(title)) return false;
  if (age === "baby" || age === "kid") return !SAYS_ADULT.test(title) || SAYS_KIDS.test(title) || SAYS_LITTLE.test(title);
  if (age === "teen") return !SAYS_LITTLE.test(title);
  if (age === "adult" && !interests.some(name => name === "Baby" || name === "Toys and games")) {
    return !SAYS_LITTLE.test(title) && (!SAYS_KIDS.test(title) || SAYS_ADULT.test(title));
  }
  return true;
}

function pickTop(items) {
  const places = new Map();
  return items.map(item => {
    const place = places.get(item.department) || 0;
    places.set(item.department, place + 1);
    return { item, place };
  }).sort((a, b) => a.place - b.place || b.item.gain - a.item.gain).slice(0, TRENDING_COUNT).map(({ item }) => item);
}

async function readTrending(answers, wanted, progress) {
  const items = new Map();
  let pages = 0;
  let failed = 0;
  let refused = 0;
  const read = async (url, department) => {
    if (!wanted() || refused >= 3) return null;
    try {
      const doc = await openTrendingPage(url);
      pages++;
      for (const item of readTrendingPage(doc, department)) {
        if (!items.has(item.key) && suits(item, answers)) items.set(item.key, item);
      }
      progress(items.size);
      return doc;
    } catch (error) {
      failed++;
      if (/status (?:429|503)/.test(error.message)) refused++;
      return null;
    }
  };

  const shops = shopsFor(answers);
  for (const start of [TRENDING_URL, BEST_SELLERS_URL]) {
    const waiting = [...shops];
    const worker = async () => {
      while (waiting.length) {
        const { name, path } = waiting.shift();
        const doc = await read(`${start}/${path}`, name);
        if (!doc && path.startsWith("fashion/")) await read(`${start}/fashion`, name);
      }
    };
    await Promise.all(Array.from({ length: TRENDING_AT_ONCE }, worker));
    if (items.size >= TRENDING_COUNT) break;
  }

  if (!answers.interests.length || !items.size) {
    for (const start of [TRENDING_URL, BEST_SELLERS_URL]) {
      if (items.size >= TRENDING_COUNT) break;
      const doc = await read(start);
      for (const { name, url } of doc ? departmentLinks(doc, start).slice(0, TRENDING_MOST_PAGES) : []) {
        if (items.size >= TRENDING_COUNT) break;
        await read(url, name);
      }
    }
  }
  trendingNote = `${items.size} items, ${pages} pages read, ${failed} failed`;
  return pickTop([...items.values()]);
}

function sortTrending(items) {
  const known = itemTypes;
  itemTypes = { ...known };
  for (const item of items) {
    if (itemTypes[item.key]?.length || !item.department) continue;
    if (CATEGORIES[categoryOfCrumbs([item.department])] || classifyProduct(item) === "Uncategorized") itemTypes[item.key] = [item.department];
  }
  try {
    return placeItems(items);
  } finally {
    itemTypes = known;
  }
}

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function createTrendingCard(item, path) {
  const card = make("a", "trending-card");
  card.href = item.url;
  card.target = "_blank";
  card.rel = "noopener";
  card.title = item.title;
  const image = make("img");
  image.src = item.image;
  image.alt = "";
  image.loading = "lazy";
  const about = make("div", "trending-about");
  if (item.price) about.append(make("strong", "", item.price));
  if (item.gain) about.append(make("span", "trending-gain", `Up ${item.gain.toLocaleString("en-US")}%`));
  if (savedItems.has(item.key)) about.append(make("span", "trending-saved", "On your list"));
  card.append(image, make("span", "trending-title", item.title), about);
  if (path.length > 1) card.append(make("span", "trending-kind", path.slice(1).join(" > ")));
  if (item.rank && item.department) card.append(make("span", "trending-kind", `#${item.rank} in ${item.department}`));
  return card;
}

function drawTrending(items) {
  const paths = sortTrending(items);
  const groups = [...groupBy(items, item => paths.get(item)[0])].sort(([a], [b]) =>
    (a === "Uncategorized") - (b === "Uncategorized") || a.localeCompare(b, undefined, { numeric: true }));
  document.getElementById("trending-list").replaceChildren(...groups.map(([name, list]) => {
    const group = make("details", "trending-group");
    group.open = true;
    const summary = make("summary");
    summary.append(make("span", "", name), make("span", "trending-count", String(list.length)));
    const grid = make("div", "trending-grid");
    grid.append(...list.map(item => createTrendingCard(item, paths.get(item))));
    group.append(summary, grid);
    return group;
  }));
}

function closeTrending() {
  trendingRun++;
  document.getElementById("trending-popup")?.remove();
  document.removeEventListener("keydown", closeTrendingOnEscape, true);
}

function closeTrendingOnEscape(e) {
  if (e.key !== "Escape") return;
  e.stopPropagation();
  closeTrending();
  document.getElementById("trending-open")?.focus();
}

function createChoices(name, title, choices, type, first) {
  const set = make("fieldset", "trending-choices");
  set.append(make("legend", "", title));
  for (const [value, text] of choices) {
    const label = make("label");
    const input = make("input");
    input.type = type;
    input.name = name;
    input.value = value;
    input.checked = value === first;
    label.append(input, make("span", "", text));
    set.append(label);
  }
  return set;
}

function createPrivacyNote() {
  const note = make("details");
  note.id = "trending-privacy";
  note.append(make("summary", "", "Privacy policy"));
  for (const line of [
    "This extension does not save, cache, or track your answers or the results.",
    "Your answers are only used in this popup to pick which Amazon pages to read and which items to show.",
    "They are gone when you close the popup or leave the page.",
    "Nothing is sent to us or anyone else. Amazon can see which of its pages are read, the same as when you browse there."
  ]) note.append(make("p", "", line));
  const link = make("a", "", "Read the full privacy policy");
  link.href = PRIVACY_URL;
  link.target = "_blank";
  link.rel = "noopener";
  note.append(link);
  return note;
}

function askFirst() {
  trendingRun++;
  document.getElementById("trending-again").hidden = true;
  document.getElementById("trending-change").hidden = true;
  document.getElementById("trending-status").textContent = "Who are you shopping for? Pick what fits, or skip it.";

  const form = make("form");
  form.id = "trending-questions";
  form.autocomplete = "off";
  const buttons = make("div");
  buttons.id = "trending-buttons";
  const show = make("button", "", "Show me what's trending");
  show.type = "submit";
  const skip = make("button", "", "Skip");
  skip.type = "button";
  skip.addEventListener("click", () => loadTrending({ gender: "any", age: "any", interests: [] }));
  buttons.append(show, skip);
  form.append(
    createChoices("gender", "Gender", Object.entries(GENDERS), "radio", "any"),
    createChoices("age", "Age", Object.entries(AGES), "radio", "any"),
    createChoices("interests", "Interests", Object.keys(INTERESTS).map(name => [name, name]), "checkbox"),
    make("p", "trending-promise", "None of this is saved, cached, or tracked. Your answers are gone when you close this popup."),
    createPrivacyNote(),
    buttons
  );
  form.addEventListener("submit", e => {
    e.preventDefault();
    const data = new FormData(form);
    loadTrending({ gender: data.get("gender"), age: data.get("age"), interests: data.getAll("interests") });
  });
  document.getElementById("trending-list").replaceChildren(form);
}

function openTrending() {
  closeTrending();
  store.remove("trending");
  const popup = make("div");
  popup.id = "trending-popup";
  const box = make("div");
  box.id = "trending-box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", "trending-heading");
  const top = make("div");
  top.id = "trending-top";
  const heading = make("h2", "", "Trending on Amazon");
  heading.id = "trending-heading";
  const change = make("button", "", "Change answers");
  change.id = "trending-change";
  change.addEventListener("click", askFirst);
  const again = make("button", "", "Refresh");
  again.id = "trending-again";
  const close = make("button", "", "Close");
  close.addEventListener("click", closeTrending);
  top.append(heading, change, again, close);
  const status = make("div");
  status.id = "trending-status";
  status.setAttribute("role", "status");
  const list = make("div");
  list.id = "trending-list";
  box.append(top, status, list);
  popup.append(box);
  popup.addEventListener("click", e => { if (e.target === popup) closeTrending(); });
  document.addEventListener("keydown", closeTrendingOnEscape, true);
  document.body.appendChild(popup);
  askFirst();
  close.focus();
}

async function loadTrending(answers) {
  const run = ++trendingRun;
  const wanted = () => run === trendingRun;
  const status = document.getElementById("trending-status");
  const again = document.getElementById("trending-again");
  document.getElementById("trending-change").hidden = false;
  again.hidden = false;
  again.disabled = true;
  again.onclick = () => loadTrending(answers);
  document.getElementById("trending-list").replaceChildren();
  status.textContent = "Checking what's trending...";

  const items = await readTrending(answers, wanted, count => {
    if (wanted() && count) status.textContent = `Checking what's trending, ${Math.min(count, TRENDING_COUNT)} found...`;
  });
  if (!wanted()) return;
  again.disabled = false;
  if (items.length) {
    drawTrending(items);
    status.textContent = `Top ${items.length}, checked ${new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
    return;
  }
  status.replaceChildren("Amazon did not show any items for this. Change your answers, try again later, or ");
  const link = make("a", "", "open the page on Amazon");
  link.href = TRENDING_URL;
  link.target = "_blank";
  link.rel = "noopener";
  status.append(link, ".");
}
