// v5.2 — fill Google Shopping photos for every real individual product (598) via the live Worker.
// • Reuses the existing price:v7 KV cache (already-covered names skipped).
// • For names without a cached photo, calls the live /api/price (Serper /shopping + one simplified
//   query) which writes the 72h KV cache itself.
// • Names that still have no photo are handled separately by scripts/fill_images_fallback.mjs (/images).
// Resumable: appends every result to _build/warm-all-log.json.
// Usage: node scripts/warm_all_images.mjs [maxPerRun=999999]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "snapshot.json"), "utf8"));
const brandsMod = await import(path.join(ROOT, "src", "lib", "brands.js"));
const data = await import(path.join(ROOT, "src", "lib", "data.js"));

const BASE = (process.argv[2] || "https://factbadge.helpaboutflux.workers.dev").replace(/\/$/, "");
const MAX_PER_RUN = Number(process.argv[3] || 999999);
const LOG = path.join(ROOT, "_build", "warm-all-log.json");
const KVDUMP = path.join(ROOT, "_build", "kv-prices-v7.json");

const kv = fs.existsSync(KVDUMP) ? JSON.parse(fs.readFileSync(KVDUMP, "utf8")) : {};
const kvByNorm = new Map();
for (const [k, v] of Object.entries(kv)) kvByNorm.set(k.slice("price:v7:".length), v);

const real = data.itemsList(snap).filter((it) => it.kind === "product" && !data.isBrandEntry(it));
const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, "utf8")) : { startedAt: new Date().toISOString(), rows: {} };
const norm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]/g, "");

const todo = [];
for (const it of real) {
  const n = norm(it.name);
  if (log.rows[it.slug]) continue;
  const cached = kvByNorm.get(n);
  if (cached && cached.image) { log.rows[it.slug] = { name: it.name, state: "kv", image: cached.image, at: Date.now() }; continue; }
  todo.push(it);
}
fs.writeFileSync(LOG, JSON.stringify(log));

async function credits() {
  try {
    const r = await fetch("https://google.serper.dev/account", { headers: { "X-API-KEY": process.env.SERPER_API_KEY || "" } });
    const j = await r.json();
    return Number(j.balance);
  } catch { return null; }
}

async function main() {
  const CONC = Number(process.env.CONC || 4);
  const startCredits = await credits();
  console.log(`real ${real.length}, already done ${Object.keys(log.rows).length}, todo ${todo.length}, serper credits ${startCredits}, conc ${CONC}`);
  const list = todo.slice(0, MAX_PER_RUN);
  let idx = 0, done = 0, spent = 0, matched = 0, withImg = 0, miss = 0, errors = 0, stop = false;
  async function one(it) {
    const t0 = Date.now();
    let res = null;
    try {
      const r = await fetch(`${BASE}/api/price?q=${encodeURIComponent(it.name)}`, { headers: { Accept: "application/json" } });
      res = await r.json();
    } catch (e) { res = { error: "fetch:" + String((e && e.message) || e) }; }
    const row = {
      name: it.name, ms: Date.now() - t0,
      matched: !!(res && res.matched), image: (res && res.image) || null, imageOnly: !!(res && res.imageOnly),
      amount: (res && res.amount) ?? null, mall: (res && res.mall) || null,
      serperCalls: Number(res && res.serperCalls) || 0, error: (res && res.error) || null,
      cached: !!(res && res.cached), at: Date.now(),
    };
    if (row.error) { errors++; log.rows[it.slug] = { ...row, state: "error" }; if (row.error && /HTTP 4|timeout|network/.test(row.error)) stop = true; }
    else if (row.image) { withImg++; if (row.matched) matched++; log.rows[it.slug] = { ...row, state: row.matched ? "price" : "imageOnly" }; }
    else { miss++; log.rows[it.slug] = { ...row, state: "miss" }; }
    spent += row.serperCalls;
    done++;
    fs.writeFileSync(LOG, JSON.stringify(log));
    if (done % 20 === 0 || row.error) {
      console.log(`[${done}/${list.length}] ${row.error ? "ERR " + row.error : row.image ? (row.matched ? "PRICE" : "IMG-ONLY") : "MISS"} calls=${row.serperCalls} ${row.ms}ms | ${it.name.slice(0, 40)}`);
    }
  }
  async function worker() {
    while (!stop && idx < list.length) { const it = list[idx++]; await one(it); }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  const end = await credits();
  console.log(`run done: processed ${done}, matched ${matched}, imageOnly ${withImg - matched}, miss ${miss}, errors ${errors}, calls ${spent}, credits ${startCredits} → ${end}`);
  if (end !== null && end < 350) console.log("LOW CREDITS — stop");
}
main();
