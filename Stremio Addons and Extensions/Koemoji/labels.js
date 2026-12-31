export const VERSION = "1.0.0";

// Works out whether an anime stream is Sub, Dub or both from the text the source addon sends.
// sure: true  = the release says so. sure: false = worked out from weaker clues, shown with a "?".

// These only ever release Japanese audio with subtitles.
const SUB_ONLY_GROUPS = /\b(subsplease|erai-raws|asw|horriblesubs)\b/i;
// These mostly release Sub and usually say so when a release has both.
const SUB_GROUPS = /\b(judas|dkb|ssr|ember|varyg|toonshub)\b/i;
const DUB_GROUPS = /\b(yameii|golumpa|kaidubs)\b/i;
const RUSSIAN_GROUPS = /\b(animaunt|anilibria|anidub|aniliberty|shiza|studioband|dream ?cast)\b/i;

const LANGUAGES = [
  ["Russian", /\b(russian|rus)\b|🇷🇺|[а-яё]{4}/i],
  ["French", /\b(french|vostfr|truefrench|vff)\b|🇫🇷/i],
  ["German", /\b(german|ger dub)\b|🇩🇪/i],
  ["Italian", /\b(italian|ita)\b|🇮🇹/i],
  ["Spanish", /\b(spanish|latino|castellano)\b|🇪🇸|🇲🇽/i],
  ["Portuguese", /\b(portuguese|dublado|legendado)\b|🇵🇹|🇧🇷/i],
  ["Hindi", /\b(hindi|tamil|telugu)\b|🇮🇳/i],
  ["Chinese", /\b(chinese|mandarin|cantonese)\b|🇨🇳|🇹🇼/i],
  ["Korean", /\bkorean\b|🇰🇷/i],
  ["Arabic", /\barabic\b|🇸🇦/i],
  ["Polish", /\bpolish\b|🇵🇱/i],
  ["Ukrainian", /\b(ukrainian|ukr)\b|🇺🇦/i]
];
const WORDS = /\b(thai|vietnamese|indonesian|malay|filipino|turkish|dutch|swedish|norwegian|danish|finnish|czech|slovak|hungarian|romanian|bulgarian|greek|hebrew|persian|croatian|serbian|slovenian|lithuanian|latvian|estonian|catalan|bengali)\b/gi;
const FLAGS = /[\u{1F1E6}-\u{1F1FF}]{2}/gu;
const flagNames = new Map();

// Turns a flag into the main language of that country, so languages missing above still work.
function flagLanguage(flag) {
  if (!flagNames.has(flag)) {
    let name = null;
    try {
      const country = [...flag].map((part) => String.fromCharCode(part.codePointAt(0) - 0x1f1e6 + 65)).join("");
      const code = new Intl.Locale(`und-${country}`).maximize().language;
      name = code === "und" ? null : codeLanguage(code === "nb" ? "no" : code);
    } catch {}
    flagNames.set(flag, name);
  }
  return flagNames.get(flag);
}

function codeLanguage(code) {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(code);
    return name && /^[A-Z][A-Za-z]+$/.test(name) ? name : null;
  } catch {
    return null;
  }
}

function foreignIn(text) {
  const names = new Set(LANGUAGES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name));
  (text.match(FLAGS) || []).forEach((flag) => names.add(flagLanguage(flag)));
  (text.match(WORDS) || []).forEach((word) => names.add(word[0].toUpperCase() + word.slice(1).toLowerCase()));
  [null, "English", "Japanese"].forEach((name) => names.delete(name));
  return [...names];
}

const CODES = [
  [/^(eng|en)\b/i, "English"],
  [/^(rus|ru)\b/i, "Russian"],
  [/^(fre|fra|fr)\b/i, "French"],
  [/^(ger|deu|de)\b/i, "German"],
  [/^(ita|it)\b/i, "Italian"],
  [/^(spa|es)\b/i, "Spanish"],
  [/^(por|pt)\b/i, "Portuguese"],
  [/^(hin|hi|tam|ta|tel|te)\b/i, "Hindi"],
  [/^(chi|zho|zh)\b/i, "Chinese"],
  [/^(kor|ko)\b/i, "Korean"],
  [/^(ara|ar)\b/i, "Arabic"],
  [/^(pol|pl)\b/i, "Polish"],
  [/^(ukr|uk)\b/i, "Ukrainian"]
];
const ENGLISH = /\b(english|eng)\b|🇬🇧|🇺🇸/i;
const JAPANESE = /\b(japanese|jpn|jap)\b|🇯🇵/i;

const DUAL = /\bdual[ -]*(audio|dub(bed)?)\b|\b2[ -]*audio\b/i;
const MULTI = /\bmulti[ -]*audio\b/i;
// Codes in a row, such as ENG ITA JAP, list the audio tracks.
const AUDIO_CODES = /\b(?:(?:ENG|ITA|JAP|JPN|FRE|GER|SPA|RUS|KOR)\b[ +-]*){2,}/g;
const FRENCH_GROUPS = /\btsundere-raws\b/i;
const DUAL_TAG = /\bDUAL\b/;
const DUB = /\b(dub|dubs|dubbed)\b/i;
const SUB = /\b(e|eng|multi|tri|soft|hard)?[ -]*(sub|subs|subbed|subtitle|subtitles|subtitled)\b/i;

// Stremio only shows text, so the dots are emoji. White is kept for other languages.
export const DOTS = {
  yellow: "🟡",
  purple: "🟣",
  green: "🟢",
  blue: "🔵",
  orange: "🟠",
  red: "🔴",
  brown: "🟤",
  black: "⚫"
};

function linkText(url) {
  // Some addons put the full torrent name in the play link. Only named fields are read.
  try {
    const params = new URL(url).searchParams;
    return ["torrent_name", "name", "filename"].map((key) => params.get(key) || "").join("\n");
  } catch {
    return "";
  }
}

// Every dub language asks the same things about a stream, so each answer is worked out once.
function once(read) {
  const known = new WeakMap();
  return (stream) => {
    if (!known.has(stream)) known.set(stream, read(stream));
    return known.get(stream);
  };
}

export const releaseText = once((stream) => {
  const hints = stream.behaviorHints || {};
  return [stream.name, stream.title, stream.description, hints.filename, linkText(stream.url)]
    .filter((part) => typeof part === "string")
    .join("\n")
    .replace(/[._]+/g, " ");
});

const foreignOf = once((stream) => foreignIn(releaseText(stream)));

const classifyEnglish = once((stream) => {
  const text = releaseText(stream);
  const english = ENGLISH.test(text);
  const japanese = JAPANESE.test(text);
  const foreign = foreignOf(stream);
  const dual = DUAL.test(text) || DUAL_TAG.test(text);
  const dub = DUB.test(text) || DUB_GROUPS.test(text);
  const sub = SUB.test(text);
  const multi = MULTI.test(text);
  const listed = (text.match(AUDIO_CODES) || []).some((codes) => /ENG/.test(codes) && /JAP|JPN/.test(codes));

  if (FRENCH_GROUPS.test(text)) return { kind: "other", sure: true, language: "French" };
  if (listed) return { kind: "both", sure: false };

  if (foreign.length && !english) {
    if ((dual || multi) && foreign.length > 1) return { kind: "both", sure: false };
    // Subtitle lists often name many languages, so those stay Sub.
    if (sub && !dub && !dual && !multi && foreign.length > 1) return { kind: "sub", sure: true };
    return { kind: "other", sure: true, language: foreign.length > 1 ? "Other languages" : foreign[0] };
  }
  if (RUSSIAN_GROUPS.test(text) && !dual) return { kind: "other", sure: false, language: "Russian" };
  if (dual || (dub && sub && !multi && !DUB_GROUPS.test(text))) return { kind: "both", sure: true };
  if (multi) return { kind: "both", sure: english };
  if (dub) return { kind: "dub", sure: true };
  if (sub || SUB_ONLY_GROUPS.test(text)) return { kind: "sub", sure: true };
  if (SUB_GROUPS.test(text) || (japanese && !english)) return { kind: "sub", sure: false };
  // An English tag can mean English audio or English subtitles, so it gets no label.
  return { kind: "unknown", sure: false };
});

export const hashOf = once((stream) => {
  if (stream.infoHash) return stream.infoHash.toLowerCase();
  const hints = stream.behaviorHints || {};
  let path = "";
  try {
    path = new URL(stream.url).pathname;
  } catch {}
  const match = `${hints.bingeGroup || ""} ${path}`.match(/(?:^|[^0-9a-f])([0-9a-f]{40})(?![0-9a-f])/i);
  return match ? match[1].toLowerCase() : null;
});

function fileOf(stream) {
  const name = stream.behaviorHints && stream.behaviorHints.filename;
  return typeof name === "string" && name.length > 12 ? name.toLowerCase() : null;
}

function sizeOf(stream) {
  const match = `${stream.title || ""}\n${stream.description || ""}`.match(/\b(\d{3}\.\d{2}) MB\b/);
  return match ? match[1] : null;
}

function remember(map, key, result) {
  if (!key) return;
  const old = map.get(key);
  // Any copy that lists both audio tracks wins over one that only mentions subtitles.
  if (!old || (old.kind === "sub" && result.kind === "both")) map.set(key, result);
}

// Words that mean subtitles in that language, not audio.
const SUBTITLED = {
  French: /\b(vostfr|subfrench|french[ -]*sub\w*)\b/i,
  Portuguese: /\b(legendado|portuguese[ -]*sub\w*)\b/i,
  Polish: /\b(plsub|napisy|polish[ -]*sub\w*)\b/i,
  Spanish: /\b(vose|spanish[ -]*sub\w*|sub[ -]*(esp|spanish))\b/i
};
// Shown until the addons have been checked.
export const COMMON_LANGUAGES = ["English", ...LANGUAGES.map(([name]) => name)];

const LISTED = { Russian: "RUS", French: "FRE", German: "GER", Italian: "ITA", Spanish: "SPA", Korean: "KOR" };

function subtitled(text, language) {
  if (SUBTITLED[language]) return SUBTITLED[language].test(text);
  return new RegExp(`\\b${language}[ -]*sub`, "i").test(text);
}

// Every language the streams name, besides Japanese.
export function languagesOf(streams) {
  const found = new Set();
  streams.forEach((stream) => {
    const text = releaseText(stream);
    if (ENGLISH.test(text)) found.add("English");
    foreignIn(text).forEach((name) => found.add(name));
    if (RUSSIAN_GROUPS.test(text)) found.add("Russian");
  });
  return [...found];
}

function classifyOther(stream, language) {
  const text = releaseText(stream);
  const base = classifyEnglish(stream);
  const foreign = foreignOf(stream);
  const named = foreign.includes(language) || (language === "Russian" && RUSSIAN_GROUPS.test(text));
  const others = foreign.filter((name) => name !== language).length;
  const english = ENGLISH.test(text);
  const dual = DUAL.test(text) || DUAL_TAG.test(text);
  const multi = MULTI.test(text) || /\bMULTi\b/.test(text);
  const codes = (text.match(AUDIO_CODES) || []).find((item) => LISTED[language] && item.includes(LISTED[language]));

  if (codes) return { kind: /JAP|JPN/.test(codes) ? "both" : "dub", sure: true };
  if (subtitled(text, language)) return { kind: "sub", sure: true };
  if (FRENCH_GROUPS.test(text)) {
    return language === "French" ? { kind: multi ? "both" : "sub", sure: true } : { kind: "other", sure: true, language: "French" };
  }
  if (named) {
    if (multi) return { kind: "both", sure: false };
    // Many flags on one release are its subtitles.
    if (others > 1 || (english && SUB.test(text))) return { kind: "sub", sure: base.kind === "sub" && base.sure };
    if (dual) return { kind: "both", sure: !english };
    if (/\b(jap|jpn)\b/i.test(text)) return { kind: "both", sure: false };
    if (DUB.test(text)) return { kind: "dub", sure: !english };
    return { kind: "dub", sure: false };
  }
  if (base.kind === "dub") return { kind: "other", sure: base.sure, language: "English" };
  // English and Japanese audio, so it still works as a Sub.
  if (base.kind === "both") return { kind: "sub", sure: base.sure };
  return base;
}

export function classify(stream, language = "English") {
  const result = language === "English" ? classifyEnglish(stream) : classifyOther(stream, language);
  return { ...result, dub: language };
}

// The same release often shows up in several addons with different details, so the copies fill each other in.
// extra holds streams that are only used as clues.
export function classifyAll(streams, extra = [], language = "English") {
  const results = streams.map((stream) => classify(stream, language));
  const releases = new Map();
  const files = new Map();
  const sizes = new Map();
  [...streams, ...extra].forEach((stream, i) => {
    const result = i < results.length ? results[i] : classify(stream, language);
    if (!result.sure) return;
    remember(releases, hashOf(stream), result);
    remember(files, fileOf(stream), result);
    const size = sizeOf(stream);
    if (size) sizes.set(size, (sizes.get(size) || new Set()).add(`${result.kind} ${result.language || ""}`));
    if (size) sizes.set(`${size} result`, result);
  });
  return streams.map((stream, i) => {
    const result = results[i];
    const match = releases.get(hashOf(stream));
    if (match && (!result.sure || (result.kind === "sub" && match.kind === "both"))) return match;
    if (result.sure) return result;
    // Different releases can use the same file name, so this is only a clue.
    const named = files.get(fileOf(stream));
    if (named) return { ...named, sure: false };
    // The exact same size for the same episode is a good clue, but not proof.
    const size = sizeOf(stream);
    if (size && sizes.has(size) && sizes.get(size).size === 1) return { ...sizes.get(`${size} result`), sure: false };
    return result;
  });
}

// One result per dub language goes in, and one result that lists every dub found comes out.
function combine(results) {
  const hits = results.filter(({ kind }) => kind === "dub" || kind === "both");
  if (!hits.length) return results.find(({ kind }) => kind !== "unknown") || results[0];
  return {
    ...hits[0],
    kind: hits.some(({ kind }) => kind === "both") ? "both" : "dub",
    sure: hits.some(({ sure }) => sure),
    dubs: hits.map(({ dub, sure }) => ({ language: dub, sure }))
  };
}

export function classifyDubs(streams, extra, languages) {
  const lists = languages.map((language) => classifyAll(streams, extra, language));
  return streams.map((stream, i) => combine(lists.map((list) => list[i])));
}

export function dubsFromAudio(tracks, languages) {
  const results = languages.map((language) => fromAudio(tracks, language));
  return results.includes(null) ? null : combine(results);
}

// Streams with nothing to go on get no label.
// sub is the color for Sub, and dubs holds the picked languages as [language, color].
export function labelText(result, sub, dubs) {
  const mark = (sure) => (result.checked ? " ✓" : sure ? "" : "?");
  if (result.kind === "unknown") return "";
  if (result.kind === "other") return `⚪ ${result.language}${mark(result.sure)}`;
  if (result.kind === "sub") return `${DOTS[sub]} Sub${mark(result.sure)}`;

  const parts = result.dubs.map(({ language, sure }) => {
    const name = language === "English" && dubs.length === 1 ? "Dub" : `${language} Dub`;
    return { dot: DOTS[dubs.find(([item]) => item === language)[1]], name, sure };
  });
  if (result.kind === "both" && dubs.length === 1) return `${DOTS[sub]}${parts[0].dot} Sub + ${parts[0].name}${mark(result.sure)}`;
  const text = parts.map(({ dot, name, sure }) => `${dot} ${name}${sure ? "" : "?"}`);
  if (result.kind === "both") text.unshift(`${DOTS[sub]} Sub`);
  return text.join(" + ") + (result.checked ? " ✓" : "");
}

// Turns the audio tracks inside the video into a label, or null when they carry no language.
export function fromAudio(tracks, language = "English") {
  const known = tracks
    .map((track) => `${track.language} ${track.name}`.trim())
    .filter((item) => !/commentary/i.test(item));
  const has = (pattern) => known.some((item) => pattern.test(item));
  const found = CODES.filter(([pattern, name]) => has(pattern) || has(new RegExp(`\\b${name}\\b`, "i"))).map(([, name]) => name);
  tracks.forEach((track) => {
    const name = CODES.some(([pattern]) => pattern.test(track.language)) ? null : codeLanguage(track.language);
    if (name && name !== "Japanese" && !/commentary/i.test(track.name) && !found.includes(name)) found.push(name);
  });
  const japanese = has(/^(jpn|ja)\b|\bjapanese\b/i);
  // MKV files may leave the language out when it is English.
  if (!found.includes("English") && japanese && tracks.some((track) => !track.language)) found.push("English");
  const result = { sure: true, checked: true, dub: language };
  if (found.includes(language)) return { ...result, kind: japanese ? "both" : "dub" };
  if (japanese) return { ...result, kind: "sub" };
  return found.length ? { ...result, kind: "other", language: found[0] } : null;
}

export function rank(result, first) {
  if (first !== "sub" && first !== "dub") return 0;
  if (result.kind === "other") return 5;
  if (result.kind === "unknown") return 4;
  if (result.kind === first) return result.sure ? 0 : 2;
  if (result.kind === "both") return result.sure ? 1 : 2;
  return 3;
}
