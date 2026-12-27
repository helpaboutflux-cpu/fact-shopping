// Dump every price:v7:* value from the free KV namespace via the Cloudflare REST API (no secrets in output).
// Usage: CLOUDFLARE_API_TOKEN=... node scripts/dump_kv_prices.mjs [out=_build/kv-prices-v7.json]
import fs from "node:fs";

const ACC = "a8f9603ce20f95c8699616d1f008da79";
const NS = "6f2c822a288946d8b81280987e5f748e";
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const OUT = process.argv[2] || "_build/kv-prices-v7.json";
const PREFIX = process.argv[3] || "price:v7:";
if (!TOKEN) { console.error("CLOUDFLARE_API_TOKEN required"); process.exit(1); }

const api = async (path, init = {}) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init, headers: { Authorization: `Bearer ${TOKEN}`, ...(init.headers || {}) },
  });
  return r;
};

async function listKeys() {
  const out = [];
  let cursor = "";
  for (let i = 0; i < 200; i++) {
    const qs = new URLSearchParams({ prefix: PREFIX, limit: "1000" });
    if (cursor) qs.set("cursor", cursor);
    const r = await api(`/accounts/${ACC}/storage/kv/namespaces/${NS}/keys?${qs}`);
    const j = await r.json();
    if (!j.success) throw new Error("list failed: " + JSON.stringify(j.errors));
    out.push(...j.result.map((k) => k.name));
    if (!j.result_info || !j.result_info.cursor || j.result_info.count === 0) break;
    cursor = j.result_info.cursor;
  }
  return out;
}

const keys = await listKeys();
console.log(`keys ${keys.length}`);
const values = {};
let done = 0;
const CONC = 6;
let idx = 0;
async function worker() {
  while (idx < keys.length) {
    const k = keys[idx++];
    try {
      const r = await api(`/accounts/${ACC}/storage/kv/namespaces/${NS}/values/${encodeURIComponent(k)}`);
      if (r.ok) {
        const txt = await r.text();
        try { values[k] = JSON.parse(txt); } catch { values[k] = txt; }
      }
    } catch (e) { console.error("ERR", k, String(e)); }
    done++;
    if (done % 50 === 0) console.log(`  ${done}/${keys.length}`);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
fs.writeFileSync(OUT, JSON.stringify(values));
const arr = Object.values(values);
const withImg = arr.filter((v) => v && v.image).length;
const matched = arr.filter((v) => v && v.matched).length;
console.log(`wrote ${OUT}: ${arr.length} entries, matched ${matched}, with image ${withImg}`);
