// The Metropolitan Museum of Art's open collection: https://metmuseum.github.io/

const API = "https://collectionapi.metmuseum.org/public/collection/";
const PROXY = import.meta.env.REACT_APP_PROXY;

const ask = async (path, signal) => {
  const res = await fetch(API + path, { signal });
  if (!res.ok) throw new Error(`The Met answered ${res.status}`);
  return res.json();
};

const known = new Map();
export const getArt = (id) => {
  if (!known.has(id)) known.set(id, ask(`v1/objects/${id}`).catch((e) => { known.delete(id); throw e; }));
  return known.get(id);
};

let depts;
export const slugify = (s) => s.toLowerCase().replace(/[^a-z \s]/g, "").split(" ").join("-");
export const getDepartments = () => (depts ??= ask("v1/departments").then((r) => r.departments.map((d) => ({ ...d, slug: slugify(d.displayName) }))).catch((e) => { depts = null; throw e; }));

export const search = async ({ q, dept, highlights, offset = 0, limit = 24 }, signal) => {
  const p = new URLSearchParams({ hasImages: "true", offset, limit });
  if (highlights) p.set("isHighlight", "true");
  if (dept) p.set("departmentId", dept);
  p.set("q", q || "*");
  const r = await ask(`v1.1/search?${p}`, signal);
  return { total: r.total ?? 0, ids: r.objectIDs ?? [] };
};

/** An image whose pixels we are allowed to read. */
export const loadImage = (url) => {
  const get = (src) => new Promise((ok, no) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; img.decoding = "async";
    img.onload = () => ok(img); img.onerror = () => no(new Error("That picture didn't load."));
    img.src = src;
  });
  if (!/^https:\/\/images\.metmuseum\.org/.test(url)) return get(url);
  // This host sends the header that lets a page read pixels. The proxy is the second try.
  const direct = get(url.replace("//images.", "//images2."));
  return PROXY ? direct.catch(() => get(PROXY + url)) : direct;
};
/** Many of the photos include the black backdrop around the canvas. Returns what to keep, as fractions. */
export const borders = (img) => {
  const n = 120, c = document.createElement("canvas"); c.width = c.height = n;
  const p = c.getContext("2d", { willReadFrequently: true }); p.drawImage(img, 0, 0, n, n);
  const d = p.getImageData(0, 0, n, n).data, dark = (x, y) => Math.max(d[(y * n + x) * 4], d[(y * n + x) * 4 + 1], d[(y * n + x) * 4 + 2]) < 26;
  const line = (f) => { let k = 0; for (let i = 12; i < n - 12; i++) k += f(i); return k > (n - 24) * 0.96; };
  const trim = (f) => { let k = 0; while (k < 14 && line((i) => f(k, i))) k++; return k === 14 ? 0 : k ? (k + 0.7) / n : 0; };
  return { l: trim((k, i) => dark(k, i)), r: trim((k, i) => dark(n - 1 - k, i)), t: trim((k, i) => dark(i, k)), b: trim((k, i) => dark(i, n - 1 - k)) };
};
export const crop = (img, { l, r, t, b }, most = 4096) => {
  const w = img.naturalWidth, h = img.naturalHeight, cw = Math.round(w * (1 - l - r)), ch = Math.round(h * (1 - t - b)), k = Math.min(1, most / Math.max(cw, ch));
  return createImageBitmap(img, Math.round(w * l), Math.round(h * t), cw, ch, { resizeWidth: Math.round(cw * k), resizeHeight: Math.round(ch * k), resizeQuality: "high" });
};
export const showable = (url) => url.replace("//images.metmuseum", "//images2.metmuseum");

// Pictures with a lot to say
const FAVORITES = [436535, 437980, 45434, 436528, 437984, 436947, 438012, 437881, 435882, 436575, 435868, 437853, 10481, 436105, 459193, 437430, 12127, 78194, 57033, 11417, 438817, 437329];
let bag = [];
export const surprise = async (not) => {
  for (let n = 0; n < 8; n++) {
    if (!bag.length) bag = FAVORITES.map((id) => [Math.random(), id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const id = bag.pop();
    if (id === not) continue;
    try { const art = await getArt(id); if (art.primaryImageSmall) return art; } catch { /* try the next one */ }
  }
  throw new Error("The Met isn't answering right now.");
};

export const OPENING = {
  objectID: 436535, title: "Wheat Field with Cypresses", artistDisplayName: "Vincent van Gogh", artistDisplayBio: "Dutch, Zundert 1853–1890 Auvers-sur-Oise",
  objectDate: "1889", medium: "Oil on canvas", dimensions: "28 13/16 × 36 3/4 in. (73.2 × 93.4 cm)", department: "European Paintings",
  objectURL: "https://www.metmuseum.org/art/collection/search/436535", primaryImageSmall: "./opening.jpg", primaryImage: "",
};
