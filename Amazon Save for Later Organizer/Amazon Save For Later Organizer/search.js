const SAME_THING = [
  ["couch", "sofa", "loveseat"], ["mug", "cup", "tumbler", "thermos", "water bottle"], ["flashlight", "torch", "headlamp", "lantern"],
  ["headphone", "earbud", "earphone", "headset", "airpod"], ["speaker", "soundbar"], ["tv", "television"], ["laptop", "notebook computer", "chromebook", "macbook"],
  ["phone", "smartphone", "iphone", "galaxy", "pixel"], ["charger", "charging", "power bank", "power adapter"], ["cord", "cable", "wire"],
  ["hoodie", "sweatshirt", "pullover", "sweater"], ["pants", "trousers", "jeans", "leggings", "joggers"], ["shirt", "tee", "t-shirt", "blouse", "top"],
  ["jacket", "coat", "parka"], ["hat", "cap", "beanie"], ["shoe", "sneaker", "boot", "sandal", "slipper"], ["swimsuit", "bathing suit", "bikini", "swimwear", "swim", "tankini"],
  ["clothes", "clothing", "outfit", "apparel"], ["decor", "decoration", "ornament"], ["holder", "stand", "mount", "rack"], ["case", "cover", "sleeve"],
  ["pajama", "pyjama", "pjs", "sleepwear", "nightgown", "robe"], ["purse", "handbag", "tote", "crossbody"], ["backpack", "bookbag", "rucksack"], ["wallet", "billfold", "card holder"],
  ["baby", "infant", "newborn", "toddler"], ["stroller", "buggy", "pram"], ["pacifier", "binky", "soother"], ["onesie", "bodysuit", "romper"],
  ["dog", "puppy", "pup"], ["cat", "kitten", "kitty"], ["pan", "skillet", "wok", "cookware"], ["knife", "knives", "blade"], ["rug", "carpet", "mat"],
  ["curtain", "drape", "blind"], ["blanket", "throw", "comforter", "quilt"], ["shelf", "shelves", "bookcase", "rack"], ["lamp", "light", "lighting"],
  ["trash", "garbage", "waste"], ["vacuum", "hoover", "roomba"], ["bandaid", "band-aid", "bandage"], ["makeup", "cosmetic", "lipstick", "eyeshadow", "mascara"],
  ["lotion", "moisturizer", "cream"], ["screwdriver", "driver bit", "bit set"], ["glue", "adhesive", "epoxy"], ["tape", "adhesive tape"], ["controller", "gamepad", "joystick"],
  ["camera", "webcam", "dash cam"], ["ssd", "hard drive", "storage drive", "flash drive", "usb drive"], ["filament", "pla", "petg"], ["book", "novel", "paperback", "hardcover"],
  ["bike", "bicycle", "cycling"], ["car", "vehicle", "auto", "truck"], ["christmas", "xmas", "holiday"], ["couples", "his and hers", "matching"], ["fridge", "refrigerator"],
  ["fan", "cooling fan", "air conditioner"], ["heater", "space heater", "heating"], ["plush", "stuffed animal", "plushie"], ["necklace", "pendant", "chain"], ["watch", "smartwatch"]
];

const USED_FOR = {
  "cold": ["cooler", "insulated", "ice", "fridge", "tumbler", "fan", "winter"], "warm": ["heater", "heated", "blanket", "thermal", "fleece", "winter"], "hot": ["heater", "heated", "insulated", "kettle"],
  "drink": ["mug", "cup", "tumbler", "water bottle", "glass", "drinkware", "straw"], "coffee": ["mug", "espresso", "grinder", "kettle"], "eat": ["plate", "bowl", "fork", "spoon", "utensil", "lunch"],
  "cook": ["pan", "pot", "skillet", "cookware", "air fryer", "kitchen", "spatula"], "bake": ["baking", "oven", "cake", "mold"], "cut": ["knife", "scissors", "cutter", "saw", "blade", "trimmer"],
  "dark": ["night light", "flashlight", "lantern", "blackout", "headlamp"], "see": ["light", "glasses", "camera", "magnifying"], "bright": ["light", "lamp", "led"],
  "listen": ["headphone", "earbud", "speaker", "headset"], "hear": ["headphone", "earbud", "speaker"], "music": ["speaker", "headphone", "earbud", "guitar", "bluetooth"], "loud": ["speaker", "noise", "earplug"],
  "sit": ["chair", "stool", "seat", "couch", "sofa", "cushion"], "sleep": ["pillow", "blanket", "mattress", "sleepwear", "pajama", "night light"], "bed": ["mattress", "pillow", "sheet", "blanket", "bedding"],
  "clean": ["cleaner", "cleaning", "brush", "vacuum", "mop", "wipe", "scrubber"], "wash": ["soap", "shampoo", "brush", "laundry"], "wet": ["waterproof", "towel", "rain"], "rain": ["umbrella", "raincoat", "waterproof"],
  "swim": ["swimsuit", "bathing suit", "bikini", "float", "pool", "swimwear"], "beach": ["swimsuit", "sun hat", "towel", "umbrella"], "sun": ["sunglasses", "sunscreen", "sun hat", "visor", "shade"],
  "write": ["pen", "pencil", "marker", "notebook"], "draw": ["pencil", "marker", "drawing", "sketch", "crayon"], "read": ["book", "kindle", "reading"], "learn": ["educational", "montessori", "flash cards", "workbook"],
  "build": ["blocks", "tiles", "lego", "building", "tool"], "fix": ["repair", "tool", "glue", "screwdriver", "replacement"], "stick": ["adhesive", "tape", "glue", "sticker", "magnetic"], "hang": ["hook", "hanger", "mount", "hanging"],
  "carry": ["bag", "backpack", "tote", "case", "carrier", "holster"], "store": ["storage", "organizer", "bin", "container"], "organize": ["organizer", "storage", "drawer", "rack"], "protect": ["case", "cover", "protector", "guard"],
  "charge": ["charger", "charging", "power bank", "battery", "cable"], "power": ["battery", "charger", "power supply", "outlet"], "internet": ["wifi", "router", "ethernet", "network"], "print": ["printer", "filament", "ink", "toner"],
  "game": ["gaming", "nintendo", "playstation", "xbox", "controller", "board game"], "kid": ["children", "toddler", "toy", "boys", "girls"], "teeth": ["toothbrush", "toothpaste", "dental", "teething"], "hair": ["brush", "comb", "shampoo", "clipper", "dryer"],
  "pain": ["massager", "massage", "heating pad", "brace", "relief"], "back": ["lumbar", "posture", "massager"], "exercise": ["fitness", "dumbbell", "yoga", "resistance band", "workout"], "camp": ["camping", "tent", "lantern", "sleeping bag"],
  "garden": ["plant", "seed", "planter", "hose", "grow light"], "plant": ["planter", "seed", "grow light", "garden"], "bug": ["mosquito", "insect", "repellent"], "costume": ["cosplay", "renaissance", "medieval", "cape"], "ear": ["earring", "earbud", "earplug"]
};

const ASKING = new Set(("a an the i im i'm am is are was were be it its it's this that that's these those my me you your some something someone somebody thing things thingy " +
  "stuff one ones kind sort type like of for to in on at with and or so if from by as up into out can cant can't could would will do does did doesn't dont don't " +
  "looking look find search want need wanted needed saved know remember forgot forget called name what whats what's which who where when how " +
  "have has had get got go goes going use used using make makes made keep keeps kept put puts help helps lets let while when they them their there here really very just maybe about").split(" "));

const VAGUE = new Set(["accessory", "accessorie", "item", "product", "gear", "supply", "supplie", "part", "gadget", "equipment", "essential", "related", "good"]);

const itemWords = new Map();
function wordsOf(text) {
  let words = itemWords.get(text);
  if (!words) {
    words = [...new Set(text.match(/[a-z0-9][a-z0-9'+-]*/g) || [])].flatMap(word => word.includes("-") ? [word, ...word.split("-").filter(Boolean)] : [word]);
    if (itemWords.size > 20000) itemWords.clear();
    itemWords.set(text, words);
  }
  return words;
}

function rootOf(word) {
  if (word.length < 4) return word;
  return word.replace(/ies$/, "y").replace(/(ch|sh|x|ss)es$/, "$1").replace(/([^s])s$/, "$1");
}

function soundOf(word) {
  return word.replace(/ight/g, "it").replace(/ph/g, "f").replace(/ck/g, "k").replace(/c(?=[eiy])/g, "s").replace(/[cq]/g, "k")
    .replace(/z/g, "s").replace(/gh/g, "").replace(/(.)\1+/g, "$1").replace(/(?!^)[aeiouywh]/g, "");
}

function editsBetween(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let older = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    older = last;
    last = row;
  }
  return last[b.length];
}

function spelledLike(typed, vocabulary) {
  const word = rootOf(typed);
  if (word.length < 4 || /\d/.test(word)) return [];
  const most = word.length > 7 ? 2 : 1;
  const sound = soundOf(word);
  let best = most + 1;
  let found = [];
  for (const other of vocabulary) {
    if (other.length < 4 || /\d/.test(other)) continue;
    let edits = editsBetween(word, other, most);
    if (edits > most && word.length > 4 && other.length > word.length) edits = editsBetween(word, other.slice(0, word.length), 1) + 0.5;
    if (edits > most && word.length > 4 && sound.length > 2 && sound === soundOf(other) && editsBetween(word, other, 3) <= 3) edits = most;
    if (edits > most || edits > best) continue;
    if (edits < best) found = [];
    best = edits;
    found.push(other);
  }
  const sameStart = found.filter(other => other[0] === word[0]);
  return sameStart.length ? sameStart : found;
}

function plainForms(word) {
  const root = rootOf(word);
  const base = root.length > 5 ? root.replace(/(?:ing|ed|er)$/, "") : root;
  return new Set([word, root, base, base + "e", base.replace(/(.)\1$/, "$1")]);
}

function sameThing(word) {
  const forms = plainForms(word);
  return SAME_THING.filter(group => group.some(name => forms.has(rootOf(name)))).flat().filter(name => rootOf(name) !== rootOf(word));
}

function usedFor(word) {
  return [...plainForms(word)].flatMap(form => USED_FOR[form] || []);
}

const wordTests = new Map();
function hasWord(text, word, whole = false) {
  const key = word + whole;
  let test = wordTests.get(key);
  if (!test) {
    const root = rootOf(word);
    const ending = whole || root.length < 4 ? "(?:s|es)?(?![a-z0-9])" : "";
    const body = root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/y$/, "(?:y|ie)");
    if (wordTests.size > 2000) wordTests.clear();
    wordTests.set(key, test = new RegExp(`(?<![a-z0-9])${body}${ending}`));
  }
  return test.test(text);
}

function isVague(word) {
  return VAGUE.has(rootOf(word)) || word.length > 6 && [...VAGUE].some(vague => vague.length > 6 && editsBetween(rootOf(word), vague, 2) <= 2);
}

function searchItems(query, texts) {
  const term = query.trim().toLowerCase().replace(/\u2019/g, "'");
  const all = texts.map((_, i) => i);
  if (!term) return { found: new Set(all), close: false };
  const exact = all.filter(i => texts[i].includes(term));
  if (exact.length) return { found: new Set(exact), close: false };

  const typed = term.match(/[a-z0-9][a-z0-9'+-]*/g) || [];
  const useful = typed.filter(word => !ASKING.has(word));
  const clear = useful.filter(word => !isVague(word));
  const words = [...new Set(clear.length ? clear : useful.length ? useful : typed)];
  if (!words.length) return { found: new Set(), close: false };

  const direct = words.map(word => new Set(all.filter(i => hasWord(texts[i], word))));
  const every = all.filter(i => direct.every(set => set.has(i)));
  if (every.length) return { found: new Set(every), close: false };

  const vocabulary = new Set(texts.flatMap(wordsOf));
  const known = new Set([...Object.keys(USED_FOR), ...SAME_THING.flat().filter(name => !name.includes(" "))]);
  const scores = new Map();
  words.forEach((word, w) => {
    const matches = new Map([...direct[w]].map(i => [i, 1]));
    const add = (names, value) => {
      if (!names.length) return;
      for (const i of all) if (!(matches.get(i) >= value) && names.some(name => hasWord(texts[i], name, true))) matches.set(i, value);
    };
    add(usedFor(word), 0.8);
    add(sameThing(word), direct[w].size ? 0.5 : 0.8);
    if (!matches.size) {
      const fixed = spelledLike(word, new Set([...[...vocabulary].map(rootOf), ...known]));
      add(fixed, 0.9);
      add(fixed.flatMap(name => [...sameThing(name), ...usedFor(name)]), 0.7);
    }
    const weight = Math.log(1 + texts.length / (matches.size || 1));
    for (const [i, value] of matches) scores.set(i, (scores.get(i) || 0) + value * weight);
  });
  const top = Math.max(0, ...scores.values());
  const closest = [...scores].filter(([, score]) => score >= top * 0.75).sort((a, b) => b[1] - a[1]);
  return { found: new Set(closest.map(([i]) => i)), close: true };
}
