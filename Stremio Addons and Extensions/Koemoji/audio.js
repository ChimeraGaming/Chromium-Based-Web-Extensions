// Reads the audio track languages from the start of a video file, without downloading the rest.

const FIRST_READ = 256 * 1024;
const MAX_READ = 3 * 1024 * 1024;
// Addons answer with a short notice clip when a link does not work. Real episodes are bigger.
const SMALLEST_VIDEO = 40 * 1024 * 1024;
const WAIT_MS = 12000;

async function readPart(url, start, length, signal) {
  const response = await fetch(url, { headers: { range: `bytes=${start}-${start + length - 1}` }, signal });
  if (!response.ok || !response.body) throw new Error("No file");
  if (start && response.status !== 206) {
    await response.body.cancel();
    throw new Error("No partial reads");
  }
  const range = (response.headers.get("content-range") || "").match(/\/(\d+)$/);
  const total = Number(range ? range[1] : response.headers.get("content-length")) || 0;
  const reader = response.body.getReader();
  const bytes = new Uint8Array(length);
  let size = 0;
  while (size < length) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, length - size);
    bytes.set(part, size);
    size += part.length;
  }
  await reader.cancel().catch(() => {});
  // Later reads go straight to the file, not back through the addon.
  return { bytes: bytes.subarray(0, size), total, url: response.url || url };
}

const text = (bytes) => new TextDecoder().decode(bytes).replace(/\0+$/, "");
const number = (bytes) => bytes.reduce((sum, byte) => sum * 256 + byte, 0);

// One MKV element: its id, where its data starts and how long it is.
function element(bytes, at) {
  if (at >= bytes.length || !bytes[at]) return null;
  const idLength = Math.clz32(bytes[at]) - 23;
  const sizeAt = at + idLength;
  if (idLength > 4 || sizeAt >= bytes.length || !bytes[sizeAt]) return null;
  const sizeLength = Math.clz32(bytes[sizeAt]) - 23;
  const start = sizeAt + sizeLength;
  if (start > bytes.length) return null;
  const mask = 2 ** (8 - sizeLength) - 1;
  const rest = bytes.subarray(sizeAt + 1, start);
  const unknown = (bytes[sizeAt] & mask) === mask && rest.every((byte) => byte === 255);
  const size = unknown ? Infinity : number([bytes[sizeAt] & mask, ...rest]);
  return { id: number(bytes.subarray(at, sizeAt)), start, size, end: start + size };
}

function children(bytes, start, end) {
  const found = [];
  let at = start;
  while (at < Math.min(end, bytes.length)) {
    const item = element(bytes, at);
    if (!item) break;
    found.push(item);
    at = item.end;
  }
  return found;
}

function mkvAudio(bytes, tracks) {
  const audio = [];
  for (const entry of children(bytes, tracks.start, tracks.end).filter((item) => item.id === 0xae)) {
    const fields = new Map(children(bytes, entry.start, entry.end).map((item) => [item.id, bytes.subarray(item.start, item.end)]));
    if (number(fields.get(0x83) || []) !== 2) continue;
    audio.push({
      language: text(fields.get(0x22b59d) || fields.get(0x22b59c) || new Uint8Array()),
      name: text(fields.get(0x536e) || new Uint8Array())
    });
  }
  return audio;
}

async function readMkv(url, first, signal) {
  const header = element(first, 0);
  const segment = header && element(first, header.end);
  if (!segment || segment.id !== 0x18538067) return null;
  const parts = children(first, segment.start, segment.end);
  const tracks = parts.find((item) => item.id === 0x1654ae6b);
  if (tracks && tracks.end <= first.length) return mkvAudio(first, tracks);

  // The track list can sit further in. The file keeps an index of where.
  let at = null;
  if (tracks) {
    const again = (await readPart(url, tracks.start, Math.min(tracks.size, MAX_READ), signal)).bytes;
    return again.length < tracks.size ? null : mkvAudio(again, { start: 0, end: again.length });
  }
  for (const index of parts.filter((item) => item.id === 0x114d9b74)) {
    for (const seek of children(first, index.start, index.end)) {
      const fields = new Map(children(first, seek.start, seek.end).map((item) => [item.id, number(first.subarray(item.start, item.end))]));
      if (fields.get(0x53ab) === 0x1654ae6b) at = segment.start + fields.get(0x53ac);
    }
  }
  if (!at) return null;
  const { bytes } = await readPart(url, at, FIRST_READ, signal);
  const moved = element(bytes, 0);
  return moved && moved.id === 0x1654ae6b && moved.end <= bytes.length ? mkvAudio(bytes, moved) : null;
}

function boxes(bytes, start, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = [];
  let at = start;
  while (at + 8 <= Math.min(end, bytes.length)) {
    let size = view.getUint32(at);
    let head = 8;
    if (size === 1 && at + 16 <= bytes.length) {
      size = Number(view.getBigUint64(at + 8));
      head = 16;
    }
    if (size < head) break;
    found.push({ type: text(bytes.subarray(at + 4, at + 8)), at, start: at + head, end: at + size });
    at += size;
  }
  return found;
}

function mp4Audio(bytes) {
  const inside = (box, type) => boxes(bytes, box.start, box.end).filter((item) => item.type === type);
  const audio = [];
  for (const media of boxes(bytes, 0, bytes.length).flatMap((track) => (track.type === "trak" ? inside(track, "mdia") : []))) {
    const [kind] = inside(media, "hdlr");
    const [info] = inside(media, "mdhd");
    if (!kind || !info || text(bytes.subarray(kind.start + 8, kind.start + 12)) !== "soun") continue;
    const at = info.start + (bytes[info.start] === 1 ? 32 : 20);
    const code = bytes[at] * 256 + bytes[at + 1];
    audio.push({ language: String.fromCharCode(...[10, 5, 0].map((shift) => ((code >> shift) & 31) + 96)), name: "" });
  }
  return audio;
}

async function readMp4(url, first, total, signal) {
  const top = boxes(first, 0, total);
  let movie = top.find((item) => item.type === "moov");
  if (!movie) {
    const last = top[top.length - 1];
    if (!last || last.end >= total) return null;
    const { bytes } = await readPart(url, last.end, 16, signal);
    const [next] = boxes(bytes, 0, 16);
    if (!next || next.type !== "moov") return null;
    movie = { start: last.end + next.start, end: last.end + next.end };
  }
  const size = movie.end - movie.start;
  if (size > MAX_READ) return null;
  const inFirst = movie.end <= first.length;
  return mp4Audio(inFirst ? first.subarray(movie.start, movie.end) : (await readPart(url, movie.start, size, signal)).bytes);
}

// Gives the audio tracks as [{ language, name }], or null when they cannot be read.
export async function audioTracks(url) {
  const signal = AbortSignal.timeout(WAIT_MS);
  try {
    const { bytes, total, url: file } = await readPart(url, 0, FIRST_READ, signal);
    if (total < SMALLEST_VIDEO) return null;
    const isMkv = number(bytes.subarray(0, 4)) === 0x1a45dfa3;
    const isMp4 = text(bytes.subarray(4, 8)) === "ftyp";
    if (isMkv) return await readMkv(file, bytes, signal);
    if (isMp4) return await readMp4(file, bytes, total, signal);
  } catch {}
  return null;
}
