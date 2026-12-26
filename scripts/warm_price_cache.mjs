// v4.5 KV price-cache warmer for the live /explore first rows.
// Usage: node scripts/warm_price_cache.mjs <base> <kv-keys.json> <out-log.json> [count=48]
// Calls the live /api/price only for real products on /explore pages 1–2 that are NOT in KV yet,
// sequentially (1 at a time, no duplicate calls) and records every response + Serper call count.
import fs from "node:fs";
import snapshot from "../src/snapshot.json" with { type: "json" };
import { exploreItems, norm, isBrandEntry } from "../src/lib/data.js";

const BASE = (process.argv[2] || "https://factbadge.helpaboutflux.workers.dev").replace(/\/$/, "");
const KEYS_FILE = process.argv[3] || "_tmp/kv-price-keys.json";
const OUT = process.argv[4] || "_build/v45-warm-log.json";
const COUNT = Number(process.argv[5] || 48);

const kvKeys = new Set(JSON.parse(fs.readFileSync(KEYS_FILE, "utf8")).map((k) => String(k.name).split(":").slice(2).join(":")));
const p1 = exploreItems(snapshot, "all", "popular", 1).items;
const p2 = exploreItems(snapshot, "all", "popular", 2).items;
const targets = [...p1, ...p2].slice(0, COUNT).filter((it) => !isBrandEntry(it));
const todo = [];
for (const it of targets) if (!kvKeys.has(norm(it.name))) todo.push(it.name);

const log = { base: BASE, startedAt: new Date().toISOString(), targets: targets.length, alreadyCached: targets.length - todo.length, requests: [], totalSerperCalls: 0 };
console.log(`targets ${targets.length}, already in KV ${targets.length - todo.length}, to look up ${todo.length}`);
for (const name of todo) {
  const url = `${BASE}/api/price?q=${encodeURIComponent(name)}`;
  const t0 = Date.now();
  let res;
  try {
    const r = await fetch(url, { headers: { Accept: "application/json", "Cache-Control": "no-cache" } });
    res = await r.json();
  } catch (e) {
    res = { error: "fetch:" + String(e && e.message || e) };
  }
  const ms = Date.now() - t0;
  const row = {
    name, ms, matched: !!res.matched, image: !!res.image, imageOnly: !!res.imageOnly,
    amount: res.amount ?? null, mall: res.mall ?? null, usedQuery: res.usedQuery ?? null,
    serperCalls: Number(res.serperCalls) || 0, cached: !!res.cached, cacheSource: res.cacheSource ?? null,
    error: res.error ?? null, note: res.note ? String(res.note).slice(0, 80) : null,
  };
  log.requests.push(row);
  log.totalSerperCalls += row.serperCalls;
  console.log(`${row.matched ? "PRICE" : (row.image ? "IMAGE" : "MISS ")} calls=${row.serperCalls} ${ms}ms ${name}${row.image ? " [img]" : ""}${row.error ? " err=" + row.error : ""}`);
}
log.finishedAt = new Date().toISOString();
fs.writeFileSync(OUT, JSON.stringify(log, null, 1));
console.log(`\nrequests ${log.requests.length}, Serper calls used ${log.totalSerperCalls}, matched ${log.requests.filter((r) => r.matched).length}, imageOnly ${log.requests.filter((r) => r.imageOnly).length}, miss ${log.requests.filter((r) => !r.image).length}`);
