#!/usr/bin/env node
// v5.0 dev preview (NOT live data): renders the new v5.0 pages with the LOCAL styles.css + app.js inlined
// so the new sections (/ · /radar · /cart) can be checked visually before deploy.
// Output: _build/v50_preview/*.html (loaded with <base href=live> so fonts/photos come from the Worker).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderHome, renderRadar, renderCart, renderExplore, renderRanking, renderCheck } from "../src/lib/render.js";
import { snapshotPayload } from "../src/lib/payload.js";
import { priceLinks, reviewLinks } from "../src/lib/price.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "snapshot.json"), "utf8"));
const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
const BASE = "https://factbadge.helpaboutflux.workers.dev/";
const now = Date.parse("2026-12-27T02:00:00Z");
const airpods = snap.items["airpods-pro-3"];
const galaxy = snap.items["galaxy-s26-ultra"];
const prices = {
  [airpods.name]: { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://search.shopping.naver.com/search/all?query=" + encodeURIComponent(airpods.name), links: priceLinks(airpods.name), image: "https://encrypted-tbn1.gstatic.com/shopping?q=tbn:ANd9GcSk8qM3Wf5wYtY8PCldxiwSNbltt_II81RrQNfJnjTU1niMlfB7aNTJxZYdYiQAU0usFhMU5AU0ZvOhbpYWb_gEhaYvIsLO0XVIr8fi5LFKBxzNYswCYEUCGA" },
  [galaxy.name]: { configured: true, matched: true, amount: 450185, mall: "싼올레폰", link: "https://search.shopping.naver.com/search/all?query=" + encodeURIComponent(galaxy.name), links: priceLinks(galaxy.name) },
};
const reviews = {
  configured: true, ratingSummary: { rating: 4.8, ratingCount: 25718, domain: "coupang.com", label: "쿠팡", method: "rich-snippet" },
  reviews: [], videos: [], links: reviewLinks(airpods.name), counts: { reviews: 0, videos: 0 },
};

function inline(html) {
  let out = html.replace("<head>", `<head>\n<base href="${BASE}">`);
  out = out.replace(/<link rel="stylesheet" href="\/styles\.css\?v=\d+">/, `<style>\n${css}\n</style>`);
  out = out.replace(/<script src="\/app\.js\?v=\d+" defer><\/script>/, `<script defer>\n${app.replace(/<\/script/gi, "<\\/script")}\n</script>`);
  return out;
}

const outDir = path.join(ROOT, "_build", "v50_preview");
fs.mkdirSync(outDir, { recursive: true });
const pages = {
  "home.html": renderHome({ snap, freshness: null, prices, reviews, now, hydrate: null }),
  "radar.html": renderRadar({ snap, freshness: null }),
  "cart.html": renderCart({ snap, freshness: null, items: "", prices, hydrate: null }),
  "cart-items.html": renderCart({ snap, freshness: null, items: "airpods-pro-3,샥즈-오픈런-프로-2,galaxy-s26-ultra,갤럭시-z플립8,이케아", prices, hydrate: null }),
  "explore.html": renderExplore({ snap, freshness: null, prices, cat: "all", sort: "popular", page: 1, q: "", hydrate: null }),
  "ranking.html": renderRanking({ snap, freshness: null, prices, cat: "all", hydrate: null }),
  "check.html": renderCheck({ snap, payload: snapshotPayload(snap, airpods, { query: airpods.name }), freshness: null, canonical: `${BASE}check/airpods-pro-3`, prices, reviews, hydrate: null }),
};
for (const [name, html] of Object.entries(pages)) {
  const f = path.join(outDir, name);
  fs.writeFileSync(f, inline(html));
  console.log("wrote", f, html.length, "bytes");
}
