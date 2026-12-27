// v5.2 — second pass: drop social/wiki/community photo picks (reddit · instagram · namu.wiki …) and
// retry the remaining real products with relaxed /images queries (parentheses stripped, "제품" suffix).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "snapshot.json"), "utf8"));
const data = await import(path.join(ROOT, "src", "lib", "data.js"));
const priceMod = await import(path.join(ROOT, "src", "lib", "price.js"));
const { norm, brandConflict, tokens } = data;
const { offerTitleMatches, ACCESSORY_WORDS } = priceMod;
const KEY = process.env.SERPER_API_KEY;
const OUT = path.join(ROOT, "src", "images-fallback.json");
const LOG = path.join(ROOT, "_build", "images-fallback-log.json");
const kv = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "kv-prices-v7.json"), "utf8"));
const kvByNorm = new Set(Object.keys(kv).map((k) => k.slice("price:v7:".length)));

const BLOCK_HOSTS = ["pngtree", "pngwing", "freepik", "vecteezy", "dreamstime", "shutterstock", "istockphoto", "gettyimages",
  "123rf", "alamy", "depositphotos", "vectorstock", "stock.adobe", "kisscc0", "cleanpng", "seekpng", "pngegg", "clipartmax",
  "redd.it", "reddit.com", "redditmedia", "instagram.com", "cdninstagram", "namu.wiki", "facebook.com", "fbcdn", "tiktok",
  "pinimg.com", "youtube.com", "ytimg.com", "twitter.com", "twimg.com", "blogspot", "blog.naver.com", "dcinside", "ruliweb",
  "clien.net", "ppomppu", "instiz", "theqoo", "todayhumor", "fmkorea", "82cook", "twitter", "tistory.com"];
const BLOCK_TITLE_RE = /(워터마크|클립아트|일러스트\s*(ai|png)|로열티\s*프리|스톡\s*이미지|stock\s*photo|clipart|vector\s*art|png\s*이미지|나무위키|리뷰\s*후기)/i;
const ACCESSORY_EN = /\b(?:case|cover|protector|tempered|film|charger|cable|adapter|holder|strap|mount|sleeve|ear\s?tips?|keycaps?|replacement)\b/i;

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } };
function hostBlocked(url, link) {
  const h = hostOf(url) + " " + hostOf(link || "");
  return BLOCK_HOSTS.some((b) => h.includes(b));
}
function titleMatches(name, title) {
  if (!title) return false;
  if (BLOCK_TITLE_RE.test(title)) return false;
  if (brandConflict(name, title)) return false;
  const nl = String(name).toLowerCase(), tl = String(title).toLowerCase();
  for (const w of ACCESSORY_WORDS) if (tl.includes(w) && !nl.includes(w)) return false;
  if (ACCESSORY_EN.test(tl) && !ACCESSORY_EN.test(nl)) return false;
  if (offerTitleMatches(title, name)) return true;
  const qt = tokens(name).map(norm).filter(Boolean);
  if (!qt.length) return false;
  const tn = norm(title);
  const hit = qt.filter((t) => tn.includes(t)).length;
  return hit >= Math.max(1, Math.ceil(qt.length * 0.6));
}
async function serperImages(q) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch("https://google.serper.dev/images", {
      method: "POST", headers: { "X-API-KEY": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ q, gl: "kr", hl: "ko", num: 10, safe: "active" }), signal: ctrl.signal,
    });
    if (!r.ok) return { error: `HTTP ${r.status}` };
    const j = await r.json();
    return { images: Array.isArray(j.images) ? j.images : [] };
  } catch { return { error: "network" }; } finally { clearTimeout(timer); }
}
function pickFrom(images, name) {
  for (const im of images || []) {
    const url = String(im.imageUrl || "").trim();
    const title = String(im.title || "");
    if (!/^https?:\/\//i.test(url)) continue;
    if (hostBlocked(url, im.link)) continue;
    if (!titleMatches(name, title)) continue;
    return { u: url, t: String(title).slice(0, 80), d: hostOf(url) };
  }
  return null;
}

const map = JSON.parse(fs.readFileSync(OUT, "utf8"));
const log = JSON.parse(fs.readFileSync(LOG, "utf8"));
const real = data.itemsList(snap).filter((it) => it.kind === "product" && !data.isBrandEntry(it));

// 1) drop blocked-host picks so they get retried
let dropped = 0;
for (const [slug, row] of Object.entries(log.rows)) {
  if (row.pick && hostBlocked(row.pick.u, "")) {
    const it = real.find((x) => x.slug === slug);
    if (it) delete map[norm(it.name)];
    row.done = false; row.dropped = row.pick; row.pick = null;
    dropped++;
  }
}
console.log("dropped blocked-host picks", dropped);

const todo = real.filter((it) => !map[norm(it.name)]);
console.log("todo", todo.length);
let ok = 0;
for (const it of todo) {
  const base = it.name;
  const noParen = base.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const core = noParen.split(/\s+/).slice(0, 3).join(" ");
  const qs = [...new Set([noParen && noParen !== base ? noParen : null, base + " 제품", core].filter(Boolean))];
  let pick = null;
  for (const q of qs.slice(0, 3)) {
    const r = await serperImages(q);
    if (r.error) { console.log("ERR", r.error, q); break; }
    pick = pickFrom(r.images, base);
    if (pick) break;
    await new Promise((r2) => setTimeout(r2, 200));
  }
  log.rows[it.slug] = { ...(log.rows[it.slug] || {}), name: base, done: true, ok: !!pick, pick, at: Date.now() };
  if (pick) { map[norm(base)] = pick.u; ok++; }
  console.log(pick ? "OK " : "—  ", base, pick ? "→ " + pick.d : "");
  fs.writeFileSync(OUT, JSON.stringify(map));
  await new Promise((r2) => setTimeout(r2, 200));
}
fs.writeFileSync(LOG, JSON.stringify(log));
console.log(`picked ${ok}/${todo.length}, map ${real.filter((it) => map[norm(it.name)]).length}/${real.length}`);
