#!/usr/bin/env node
// v4.8 dev preview (NOT live data): renders /check/airpods-pro-3 with a sample 5-day price history
// so the new 가격 변동 추이 facts row + curve can be checked visually before real snapshots accumulate.
// Output: _build/v48_preview/history.html (loaded with <base href=live> so CSS/fonts come from the Worker).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { snapshotPayload } from "../src/lib/payload.js";
import { renderCheck } from "../src/lib/render.js";
import { priceLinks } from "../src/lib/price.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "snapshot.json"), "utf8"));
const item = snap.items["airpods-pro-3"];
const payload = snapshotPayload(snap, item, { query: item.name });
const live = {
  configured: true, matched: true, amount: 255000, mall: "쿠팡", link: "https://example.com/a", links: priceLinks(item.name),
  image: "https://encrypted-tbn1.gstatic.com/shopping?q=tbn:ANd9GcSk8qM3Wf5wYtY8PCldxiwSNbltt_II81RrQNfJnjTU1niMlfB7aNTJxZYdYiQAU0usFhMU5AU0ZvOhbpYWb_gEhaYvIsLO0XVIr8fi5LFKBxzNYswCYEUCGA",
  imageSource: { mall: "쿠팡", title: item.name },
  rating: 4.8, ratingCount: 25718, delivery: "무료배송",
  offers: [], alternates: [],
  history: [
    { date: "2026-12-23", price: 269190, store: "G마켓" },
    { date: "2026-12-24", price: 262000, store: "G마켓" },
    { date: "2026-12-25", price: 259190, store: "쿠팡" },
    { date: "2026-12-26", price: 259190, store: "쿠팡" },
    { date: "2026-12-27", price: 255000, store: "쿠팡" },
  ],
};
let html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: { [item.name]: live }, reviews: null });
html = html.replace("<head>", '<head>\n<base href="https://factbadge.helpaboutflux.workers.dev/">');
const outDir = path.join(ROOT, "_build", "v48_preview");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "history.html");
fs.writeFileSync(out, html);
console.log("wrote", out, html.length, "bytes");
