// v5.2 — fill photos for real products that still lack one after Serper /shopping:
// one Serper /images call per product, watermark / stock-site / unrelated-title filter,
// saved permanently to src/images-fallback.json (bundled into the Worker, zero runtime cost).
// Usage: SERPER_API_KEY=... node scripts/fill_images_fallback.mjs [limit=999]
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
if (!KEY) { console.error("SERPER_API_KEY required"); process.exit(1); }
const LIMIT = Number(process.argv[2] || 999);
const OUT = path.join(ROOT, "src", "images-fallback.json");
const LOG = path.join(ROOT, "_build", "images-fallback-log.json");

const kv = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "kv-prices-v7.json"), "utf8"));
const kvByNorm = new Map();
for (const [k, v] of Object.entries(kv)) kvByNorm.set(k.slice("price:v7:".length), v);

const BLOCK_HOSTS = ["pngtree", "pngwing", "freepik", "vecteezy", "dreamstime", "shutterstock", "istockphoto", "gettyimages",
  "123rf", "alamy", "depositphotos", "vectorstock", "stock.adobe", "kisscc0", "cleanpng", "seekpng", "pngegg", "clipartmax",
  "pinimg.com/origin", "lookaside.fbsbx", "tiktokcdn", "redditstatic"];
const BLOCK_TITLE_RE = /(워터마크|클립아트|일러스트\s*(ai|png)|로열티\s*프리|스톡\s*이미지|stock\s*photo|clipart|vector\s*art|png\s*이미지)/i;
const ACCESSORY_EN = /\b(?:case|cover|protector|tempered|film|charger|cable|adapter|holder|strap|mount|sleeve|ear\s?tips?|keycaps?|replacement)\b/i;

function hostOf(u) { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } }

function titleMatches(name, title) {
  if (!title) return false;
  if (BLOCK_TITLE_RE.test(title)) return false;
  if (brandConflict(name, title)) return false;
  const nl = String(name).toLowerCase(), tl = String(title).toLowerCase();
  for (const w of ACCESSORY_WORDS) if (tl.includes(w) && !nl.includes(w)) return false;
  if (ACCESSORY_EN.test(tl) && !ACCESSORY_EN.test(nl)) return false;
  if (offerTitleMatches(title, name)) return true;
  // softer: at least 60% of name tokens present (Korean particle / spacing differences)
  const qt = tokens(name).map(norm).filter((t) => t && t.length >= 1);
  if (!qt.length) return false;
  const tn = norm(title);
  const hit = qt.filter((t) => tn.includes(t)).length;
  return hit >= Math.max(1, Math.ceil(qt.length * 0.6)) && hit >= 1;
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
  } catch (e) { return { error: "network" }; } finally { clearTimeout(timer); }
}

const real = data.itemsList(snap).filter((it) => it.kind === "product" && !data.isBrandEntry(it));
const map = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, "utf8")) : { rows: {} };

// 1) carry over every photo already in KV (so the static map is complete for all 598)
let fromKv = 0;
const todo = [];
for (const it of real) {
  const k = norm(it.name);
  const e = kvByNorm.get(k);
  if (e && e.image) { if (map[k] !== e.image) { map[k] = e.image; fromKv++; } continue; }
  if (map[k]) continue;
  if (log.rows[it.slug] && log.rows[it.slug].done) continue;
  todo.push(it);
}
console.log(`real ${real.length}, map ${Object.keys(map).length} (new from kv ${fromKv}), todo via /images ${todo.length}, credits start`);
fs.writeFileSync(OUT, JSON.stringify(map));

let done = 0, ok = 0;
for (const it of todo.slice(0, LIMIT)) {
  const r = await serperImages(it.name);
  if (r.error) { console.log("ERR", r.error, it.name); if (/401|403|429/.test(r.error)) break; continue; }
  let pick = null;
  for (const im of r.images) {
    const url = String(im.imageUrl || "").trim();
    const title = String(im.title || "");
    if (!/^https?:\/\//i.test(url)) continue;
    const host = hostOf(url) + " " + hostOf(im.link || "");
    if (BLOCK_HOSTS.some((b) => host.includes(b))) continue;
    if (!titleMatches(it.name, title)) continue;
    pick = { u: url, t: String(title).slice(0, 80), d: hostOf(url), i: im.imageWidth ? `${im.imageWidth}x${im.imageHeight}` : "" };
    break;
  }
  const k = norm(it.name);
  log.rows[it.slug] = { name: it.name, done: true, ok: !!pick, pick, at: Date.now() };
  if (pick) { map[k] = pick.u; ok++; }
  done++;
  fs.writeFileSync(OUT, JSON.stringify(map));
  if (done % 15 === 0) console.log(`  [${done}/${todo.length}] ok ${ok} (${it.name.slice(0, 30)} → ${pick ? pick.d : "—"})`);
  await new Promise((r2) => setTimeout(r2, 180));
}
fs.writeFileSync(LOG, JSON.stringify(log));
fs.writeFileSync(OUT, JSON.stringify(map));
console.log(`done: checked ${done}, picked ${ok}, map total ${Object.keys(map).length}/${real.length}`);
