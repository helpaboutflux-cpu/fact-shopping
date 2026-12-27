// 팩트쇼핑 (FACT shopping) — Cloudflare Worker: SSR pages + badge API + price API + hydration.
// Worker name / URL stay `factbadge` (https://factbadge.helpaboutflux.workers.dev).
//
// v4.2 performance model:
//   • SSR HTML only injects prices/reviews found in cache (isolate memory → Cache API → KV).
//     On a miss it returns HTML immediately and the client hydrates via /api/price · /api/reviews
//     and then swaps price/score fragments from /api/fragments. SSR never awaits Serper.
//   • HTML pages are cached in the Cloudflare edge Cache API (caches.default) for 5 min fresh,
//     then served stale while a background refresh runs (stale-while-revalidate up to 24h).
//   • Pure brand entries (이케아 · 한샘 · 나이키 …) never trigger a price lookup.
import snapshot from "./snapshot.json";
import libMeta from "./lib/meta.json";
import { SITE, HERO_CHIPS } from "./lib/config.js";
import { lookupBadge, checkFreshnessFast } from "./lib/genrank.js";
import { snapshotPayload, emptyPayload } from "./lib/payload.js";
import {
  getItem, resolveInput, matchSnapshot, cleanQuery, rankItems, realRankItems, exploreItems, dailyDuel,
  categoriesOf, checkPath, relatedChecks, looksLikeUrl, MATCH_USABLE_SCORE,
  unlistedRecommendations, isBrandEntry, isBrandName,
} from "./lib/data.js";
import {
  lookupPriceFast, peekPrices, priceConfigured, fallbackPrice, withPriceHistory, priceLinks,
  PRICE_TTL, PRICE_NOT_FOUND_TTL, PRICE_PROVIDER, SERPER_ENDPOINT, SERPER_TIMEOUT_MS,
  PRICE_HISTORY_MAX, PRICE_HISTORY_TTL, PRICE_HISTORY_VERSION, PRICE_HISTORY_PREFIX,
} from "./lib/price.js";
import {
  lookupReviewsFast, peekReviews, reviewsConfigured, fallbackReviews, REVIEW_TTL, REVIEW_PROVIDER,
  SERPER_SEARCH_ENDPOINT, SERPER_VIDEOS_ENDPOINT, REVIEW_TIMEOUT_MS, REVIEWS_USES_IMAGES_ENDPOINT,
  REVIEW_CACHE_VERSION, RATING_SEARCH_NUM,
} from "./lib/reviews.js";
import { fetchPageMeta } from "./lib/urlmeta.js";
import { FACT_SCORE_VERSION, FACT_SCORE_TOTAL, FACT_SCORE_WEIGHTS } from "./lib/score.js";
import {
  renderHome, renderVerify, renderExplore, renderRanking, renderCheck, renderUrlUnreadable,
  renderExtension, renderAbout, renderNotFound, renderRobots, renderSitemap,
  renderFragments, renderRadar, renderCart,
} from "./lib/render.js";
import { parseCartSlugs, cartNames, EXAMPLE_CART, CART_MAX } from "./lib/cart.js";
import { RADAR_VOLATILITY_MIN } from "./lib/radar.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { ...HTML_HEADERS, ...extra } });
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff", ...extra },
  });
}

async function sha1Hex(s) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function badgeResponse(request, payload) {
  const body = JSON.stringify(payload);
  const stable = { ...payload };
  delete stable.generatedAt; delete stable.cache; delete stable.cached;
  const etag = `"fb-${(await sha1Hex(JSON.stringify(stable))).slice(0, 24)}"`;
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": payload.stale ? "public, max-age=30" : "public, max-age=60, s-maxage=300",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "ETag",
    ETag: etag,
    "X-FactBadge-Cache": payload.cached ? "hit" : "miss",
    "X-FactBadge-Stale": payload.stale ? "1" : "0",
  };
  const inm = request.headers.get("If-None-Match");
  if (inm && inm.split(",").map((x) => x.trim()).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, { status: 200, headers });
}

// ---------- v4.2 HTML edge cache (Cache API, stale-while-revalidate) ----------

const HTML_CACHE_ORIGIN = "https://html.factshop.internal";
const HTML_CACHE_TAG = "v51"; // v5.1: new key prefix → no stale v5.0/v4.8 HTML is served after deploy
const HTML_FRESH_MS = 300 * 1000;        // fresh for 5 minutes
const HTML_STALE_MS = 86400 * 1000;      // then serve stale + background refresh for up to 24h

function htmlCacheKey(url) {
  const params = [...url.searchParams.entries()]
    .filter(([k]) => k !== "sim")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const q = params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  return new Request(`${HTML_CACHE_ORIGIN}/${HTML_CACHE_TAG}/${encodeURIComponent(url.pathname)}${q ? "?" + q : ""}`);
}

async function htmlCacheGet(url) {
  try {
    const hit = await caches.default.match(htmlCacheKey(url));
    if (!hit) return null;
    const storedAt = Number(hit.headers.get("X-FB-Stored-At") || 0);
    const status = Number(hit.headers.get("X-FB-Status") || 200);
    if (!storedAt || Date.now() - storedAt > HTML_STALE_MS) return null;
    return { body: await hit.text(), storedAt, status };
  } catch { return null; }
}

async function htmlCachePut(url, body, status) {
  try {
    const headers = new Headers({
      "Content-Type": "text/html; charset=utf-8",
      // stored copy lives for the whole stale window; freshness is tracked via X-FB-Stored-At.
      "Cache-Control": `public, max-age=${Math.floor(HTML_STALE_MS / 1000) + 60}`,
      "X-FB-Stored-At": String(Date.now()),
      "X-FB-Status": String(status),
    });
    await caches.default.put(htmlCacheKey(url), new Response(body, { status: 200, headers }));
  } catch { /* cache unavailable */ }
}

function isCacheablePage(rawPath, method, simError) {
  if (method !== "GET" || simError) return false;
  if (rawPath === "/" || rawPath === "/home") return true;
  if (rawPath === "/verify" || rawPath === "/explore" || rawPath === "/ranking") return true;
  if (rawPath === "/extension" || rawPath === "/about") return true;
  if (rawPath === "/radar" || rawPath === "/cart") return true;
  if (rawPath === "/check" || /^\/check\/[^/]+$/.test(rawPath)) return true;
  return false;
}

// ---------- price/review name collectors (only real individual products get a price slot) ----------

function productNames(items) {
  return (items || [])
    .filter((it) => it && it.kind === "product" && !isBrandEntry(it))
    .map((it) => it.name);
}

// Hero-chip top pick for the home hero row — real individual products only.
function heroChipTopName(snap) {
  for (const c of HERO_CHIPS) {
    const rk = realRankItems(snap, c.key, { fallback: false }).items;
    if (rk.length) return rk[0].name;
  }
  return null;
}

// Featured home result item name (same rule as render.js featuredItem) — priced and reviewed on SSR when cached.
function featuredName(snap) {
  const it = getItem(snap, "airpods-pro-3");
  if (it && it.kind === "product" && !isBrandEntry(it)) return it.name;
  const top = realRankItems(snap, "all").items[0];
  return top ? top.name : null;
}

function priceNamesHome(snap, now) {
  const duel = dailyDuel(snap, now);
  const top3 = realRankItems(snap, "all").items.slice(0, 3);
  const names = productNames([duel.a, duel.b, ...top3]);
  const hero = heroChipTopName(snap);
  if (hero) names.push(hero);
  const feat = featuredName(snap);
  if (feat) names.push(feat);
  return [...new Set(names)];
}

function cartSlugsFromParam(itemsParam) {
  const parsed = parseCartSlugs(itemsParam || "");
  return parsed.length ? parsed : EXAMPLE_CART.slice();
}

function priceNamesVerify(snap, now) {
  const duel = dailyDuel(snap, now);
  const top5 = realRankItems(snap, "all").items.slice(0, 5);
  return [...new Set(productNames([duel.a, duel.b, ...top5]))];
}

function priceNamesExplore(snap, cat, sort, page, q = "") {
  const { items } = exploreItems(snap, cat, sort, page, q);
  const names = productNames(items);
  const hero = heroChipTopName(snap);
  if (hero) names.push(hero);
  return [...new Set(names)];
}

function priceNamesRanking(snap, cat) {
  const { items } = rankItems(snap, cat);
  return productNames(items);
}

function priceNamesCheck(snap, p) {
  const names = [];
  const push = (n) => { if (n && !isBrandName(n)) names.push(n); };
  if (p.matched && p.kind === "product" && p.name && !p.isBrand) push(p.name);
  if (p.matched && p.kind === "product") for (const a of p.alternatives || []) if (a && a.name) push(a.name);
  for (const it of relatedChecks(snap, p, 4)) if (it.kind === "product" && !isBrandEntry(it)) push(it.name);
  if (!p.matched && p.query) {
    // "순위에 없음" screen: price the exact query itself + the same-category top 1-3 (real products only).
    push(p.query);
    for (const it of unlistedRecommendations(snap, p.query, 3).items || []) {
      if (it && it.kind === "product" && !isBrandEntry(it) && it.name) push(it.name);
    }
  }
  return [...new Set(names)];
}

/** Cache-only price peek for SSR (never awaits Serper). Returns { prices, missing }. */
async function peekPagePrices(env, names) {
  // v4.5: 350ms budget (was 130ms) — parallel Cache API + KV reads still take 100–250ms for 24 names
  // from a cold isolate, and a wider budget lets the first HTML paint include the cached product photos.
  // HTML pages themselves stay edge-cached (cache hits ~50ms); this only affects a cold/background render.
  try { return await peekPrices(env, names, { limit: 48, timeoutMs: 350 }); }
  catch { return { prices: {}, missing: [] }; }
}

/** Cache-only reviews peek for SSR. Returns { reviews, pending } (pending: client hydration names). */
async function peekPageReviews(env, name) {
  if (!name || !reviewsConfigured(env)) return { reviews: null, pending: [] };
  try {
    const hit = await peekReviews(env, name);
    if (hit) return { reviews: hit, pending: [] };
  } catch { /* treat as miss */ }
  return { reviews: null, pending: [name] };
}

/**
 * v4.8 — attach the daily price history (KV `pricehist:v1:<name>`) for the one product whose
 * /check page draws the 최저가 흐름 chart. Records today's (KST) snapshot when a live lowest price
 * is present and missing; brands never touch history. Never throws.
 */
async function attachPriceHistory(env, prices, name, { includeStored = true } = {}) {
  if (!name || !prices || isBrandName(name)) return prices;
  try {
    const base = prices[name] || { configured: false, matched: false, query: name, links: priceLinks(name) };
    const withHistory = await withPriceHistory(env, base, name, { includeStored });
    if (prices[name] || (withHistory.history && withHistory.history.length)) return { ...prices, [name]: withHistory };
  } catch { /* history is best-effort — never break a page */ }
  return prices;
}

/** Resolve a pasted URL into a query (read-only title lookup for allow-listed shopping hosts). */
async function resolveUrl(raw, simError) {
  const resolved = resolveInput(raw);
  if (!resolved.fromUrl || resolved.query || simError) return { resolved, meta: null };
  if (!resolved.needsFetch || !resolved.allowed) return { resolved, meta: null };
  const meta = await fetchPageMeta(resolved.cleanUrl || resolved.url);
  if (meta.ok && meta.title) {
    return { resolved: { ...resolved, query: cleanQuery(meta.title), resolvedTitle: meta.title, resolvedSource: meta.source }, meta };
  }
  return { resolved, meta };
}

function urlFailReason(resolved, meta) {
  if (meta && meta.reason) return meta.reason;
  if (resolved.reason === "host") return "host";
  return "blocked";
}

/**
 * v4.2 — /check?q= must not hang on a slow live GenRank API call (cold cache can take 2s+).
 * Race the live lookup against a short budget: if it answers in time → live payload;
 * if not → answer immediately from the snapshot (unlisted screen) and let the live call
 * finish warming the 5-minute cache in the background (waitUntil).
 */
async function lookupBadgeTimed(env, query, simError, waitUntil, budgetMs = 450) {
  if (simError || !env.GENRANK_API_KEY) return lookupBadge(env, snapshot, query, { simError });
  let timer = null;
  const work = lookupBadge(env, snapshot, query, { simError });
  const res = await Promise.race([
    work,
    new Promise((resolve) => { timer = setTimeout(() => resolve(null), budgetMs); }),
  ]);
  clearTimeout(timer);
  if (res) return res;
  if (typeof waitUntil === "function") waitUntil(work.catch(() => {}));
  const found = matchSnapshot(snapshot, query);
  if (found && found.score >= MATCH_USABLE_SCORE) {
    return { payload: snapshotPayload(snapshot, found.item, { query }), cache: "snapshot" };
  }
  return { payload: emptyPayload(snapshot, query, { message: `“${query}”에 해당하는 항목을 GenRank.com 색인에서 찾지 못했어요. 상품명·브랜드명·장소명을 조금 더 짧게 입력해 보세요.` }), cache: "snapshot" };
}

// ---------- page renderer (SSR with cache-hit prices only) ----------

async function renderPage(request, env, ctx, url, rawPath) {
  const now = Date.now();
  const simError = url.searchParams.get("sim") === "error";
  const simQuery = simError ? "1" : "";
  const waitUntil = ctx && typeof ctx.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
  const freshness = await checkFreshnessFast(env, snapshot, simError, waitUntil);

  if (rawPath === "/" || rawPath === "/home") {
    const { prices, missing } = await peekPagePrices(env, priceNamesHome(snapshot, now));
    const featReviews = await peekPageReviews(env, featuredName(snapshot));
    const body = renderHome({ snap: snapshot, freshness, simQuery, prices, reviews: featReviews.reviews, now, hydrate: { page: "home", price: missing, reviews: [] } });
    return finishHtml(url, body, 200, simError);
  }
  if (rawPath === "/radar") {
    return finishHtml(url, renderRadar({ snap: snapshot, freshness, simQuery }), 200, simError);
  }
  if (rawPath === "/cart") {
    const itemsParam = url.searchParams.get("items") || "";
    const slugs = cartSlugsFromParam(itemsParam);
    const { prices, missing } = await peekPagePrices(env, cartNames(snapshot, slugs));
    const body = renderCart({ snap: snapshot, freshness, simQuery, items: itemsParam, prices, hydrate: { page: "cart", price: missing, reviews: [] } });
    return finishHtml(url, body, 200, simError);
  }
  if (rawPath === "/verify") {
    const { prices, missing } = await peekPagePrices(env, priceNamesVerify(snapshot, now));
    const body = renderVerify({ snap: snapshot, freshness, simQuery, prices, now, hydrate: { page: "verify", price: missing, reviews: [] } });
    return finishHtml(url, body, 200, simError);
  }
  if (rawPath === "/explore") {
    const cat = url.searchParams.get("cat") || "all";
    const sort = url.searchParams.get("sort") || "popular";
    const page = url.searchParams.get("page") || "1";
    const q = url.searchParams.get("q") || "";
    const { prices, missing } = await peekPagePrices(env, priceNamesExplore(snapshot, cat, sort, page, q));
    const body = renderExplore({ snap: snapshot, freshness, simQuery, prices, cat, sort, page, q, hydrate: { page: "explore", price: missing, reviews: [] } });
    return finishHtml(url, body, 200, simError);
  }
  if (rawPath === "/ranking") {
    const cat = url.searchParams.get("cat") || "all";
    const { prices, missing } = await peekPagePrices(env, priceNamesRanking(snapshot, cat));
    const body = renderRanking({ snap: snapshot, freshness, simQuery, prices, cat, hydrate: { page: "ranking", price: missing, reviews: [] } });
    return finishHtml(url, body, 200, simError);
  }
  if (rawPath === "/extension") {
    return finishHtml(url, renderExtension({ snap: snapshot, freshness, simQuery }), 200, simError);
  }
  if (rawPath === "/about") {
    return finishHtml(url, renderAbout({ snap: snapshot, freshness, simQuery }), 200, simError);
  }

  if (rawPath === "/check") {
    const raw = (url.searchParams.get("q") || "").trim();
    if (!raw) return Response.redirect(new URL("/verify", url).toString(), 302);
    const { resolved, meta } = await resolveUrl(raw, simError);
    if (resolved.fromUrl && !resolved.query) {
      const reason = urlFailReason(resolved, meta);
      return html(renderUrlUnreadable({
        snap: snapshot, freshness, simQuery,
        inputUrl: resolved.cleanUrl || resolved.url, host: resolved.host, reason,
      }), 200, { "Cache-Control": "no-store" });
    }
    const query = resolved.query;
    if (!simError) {
      const found = matchSnapshot(snapshot, query);
      if (found && found.score >= MATCH_USABLE_SCORE) {
        return Response.redirect(new URL(checkPath(found.item.slug), url).toString(), 302);
      }
    }
    const { payload } = await lookupBadgeTimed(env, query, simError, waitUntil);
    const peeked = await peekPagePrices(env, priceNamesCheck(snapshot, payload));
    const { missing } = peeked;
    const historyName = payload.matched && payload.kind === "product" && !payload.isBrand ? payload.name : null;
    const prices = await attachPriceHistory(env, peeked.prices, historyName);
    const reviewName = payload.matched && payload.kind === "product" ? payload.name : (payload.matched ? null : (payload.query || query));
    const { reviews, pending } = await peekPageReviews(env, reviewName);
    const body = renderCheck({
      snap: snapshot, payload, freshness, simQuery, prices, reviews,
      canonical: `${SITE.base}/check?q=${encodeURIComponent(query)}`,
      hydrate: { page: "check", price: missing, reviews: pending },
    });
    return finishHtml(url, body, 200, simError);
  }

  const mCheck = rawPath.match(/^\/check\/([^/]+)$/);
  if (mCheck) {
    let slug;
    try { slug = decodeURIComponent(mCheck[1]).toLowerCase(); } catch { return html(renderNotFound(snapshot), 404); }
    const item = getItem(snapshot, slug);
    if (!item) {
      // 슬러그 표기가 어긋난 링크(/check/apple-airpods-pro-3 등)는 단어 검색으로 한 번 더 찾아 맞는 슬러그로 보낸다.
      let guess = null;
      try { guess = matchSnapshot(snapshot, decodeURIComponent(mCheck[1]).replace(/[-_]+/g, " ")); } catch { guess = null; }
      if (guess && guess.item && guess.score >= MATCH_USABLE_SCORE) {
        return Response.redirect(new URL(checkPath(guess.item.slug), url).toString(), 301);
      }
      return html(renderNotFound(snapshot), 404);
    }
    let payload = snapshotPayload(snapshot, item, { query: item.query });
    if (simError) {
      payload = {
        ...payload, simulated: true, stale: true, fallbackReason: "sim",
        message: `GenRank API가 지금 429(요청 한도 초과)이나 503 오류를 반환하고 있어, 직전 정상 응답인 ${snapshot.meta.edition_label} 스냅샷으로 화면을 구성했어요.`,
      };
    }
    const { prices: peekedPrices, missing } = await peekPagePrices(env, priceNamesCheck(snapshot, payload));
    const historyName = payload.kind === "product" && !payload.isBrand ? payload.name : null;
    const prices = await attachPriceHistory(env, peekedPrices, historyName);
    const reviewName = payload.kind === "product" && !payload.isBrand ? (payload.name || item.name) : null;
    const { reviews, pending } = await peekPageReviews(env, reviewName);
    const body = renderCheck({
      snap: snapshot, payload, freshness, simQuery, canonical: `${SITE.base}${checkPath(item.slug)}`,
      prices, reviews,
      hydrate: { page: "check", price: missing, reviews: pending },
    });
    return finishHtml(url, body, 200, simError);
  }

  return html(renderNotFound(snapshot), 404);
}

function finishHtml(url, body, status, simError) {
  // Store successful, non-simulated HTML pages in the edge Cache API for the next visitors.
  if (status === 200 && !simError) {
    // fire-and-forget is not allowed outside waitUntil; awaiting a Cache API put costs ~1-3ms.
    // We await it here to keep behaviour deterministic (callers already return immediately after).
    return htmlCachePut(url, body, status).then(() => html(body, status));
  }
  return Promise.resolve(html(body, status));
}

// ---------- /api/fragments — re-render price/review-dependent DOM pieces for client hydration ----------

async function buildFragments(request, env, ctx, url) {
  const pathParam = url.searchParams.get("path") || "/";
  let target;
  try { target = new URL(pathParam, "https://factbadge.local"); } catch { return null; }
  if (target.searchParams.get("sim") === "error") return null;
  let rawPath = target.pathname.replace(/\/+$/, "") || "/";
  if (rawPath === "/saved") rawPath = "/cart"; // v5.1: 통합 내 목록 호환
  const now = Date.now();
  const peek = async (names) => peekPagePrices(env, names);

  if (rawPath === "/" || rawPath === "/home") {
    const { prices } = await peek(priceNamesHome(snapshot, now));
    return renderFragments({ snap: snapshot, kind: "home", prices, now });
  }
  if (rawPath === "/verify") {
    const { prices } = await peek(priceNamesVerify(snapshot, now));
    return renderFragments({ snap: snapshot, kind: "verify", prices, now });
  }
  if (rawPath === "/cart") {
    const itemsParam = target.searchParams.get("items") || "";
    const slugs = cartSlugsFromParam(itemsParam);
    const { prices } = await peek(cartNames(snapshot, slugs));
    return renderFragments({ snap: snapshot, kind: "cart", params: { items: itemsParam }, prices, now });
  }
  if (rawPath === "/explore") {
    const params = {
      cat: target.searchParams.get("cat") || "all",
      sort: target.searchParams.get("sort") || "popular",
      page: target.searchParams.get("page") || "1",
      q: target.searchParams.get("q") || "",
    };
    const { prices } = await peek(priceNamesExplore(snapshot, params.cat, params.sort, params.page, params.q));
    return renderFragments({ snap: snapshot, kind: "explore", params, prices, now });
  }
  if (rawPath === "/ranking") {
    const params = { cat: target.searchParams.get("cat") || "all" };
    const { prices } = await peek(priceNamesRanking(snapshot, params.cat));
    return renderFragments({ snap: snapshot, kind: "ranking", params, prices, now });
  }
  const mCheck = rawPath.match(/^\/check\/([^/]+)$/);
  if (mCheck) {
    let slug;
    try { slug = decodeURIComponent(mCheck[1]).toLowerCase(); } catch { return null; }
    const item = getItem(snapshot, slug);
    if (!item) return null;
    const payload = snapshotPayload(snapshot, item, { query: item.query });
    const peeked = await peek(priceNamesCheck(snapshot, payload));
    const historyName = payload.kind === "product" && !payload.isBrand ? payload.name : null;
    const prices = await attachPriceHistory(env, peeked.prices, historyName);
    const reviewName = payload.kind === "product" && !payload.isBrand ? (payload.name || item.name) : null;
    let reviews = null;
    if (reviewName && reviewsConfigured(env)) { try { reviews = await peekReviews(env, reviewName); } catch { reviews = null; } }
    const kind = payload.matched && payload.kind === "product" && payload.slug ? "check-product" : "check-other";
    return renderFragments({ snap: snapshot, kind, payload, prices, reviews, now });
  }
  if (rawPath === "/check") {
    const query = cleanQuery(target.searchParams.get("q") || "");
    if (!query) return null;
    const found = matchSnapshot(snapshot, query);
    if (found && found.score >= MATCH_USABLE_SCORE) return null; // that URL redirects to /check/{slug}
    const { payload } = await lookupBadge(env, snapshot, query, { simError: false });
    const { prices } = await peek(priceNamesCheck(snapshot, payload));
    const reviewName = payload.matched && payload.kind === "product" ? payload.name : (payload.matched ? null : (payload.query || query));
    let reviews = null;
    if (reviewName && reviewsConfigured(env)) { try { reviews = await peekReviews(env, reviewName); } catch { reviews = null; } }
    return renderFragments({ snap: snapshot, kind: "check-other", payload, prices, reviews, now });
  }
  return null;
}

let _sitemapMemo = null;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method;
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "If-None-Match" } });
    }
    if (method !== "GET" && method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD, OPTIONS" } });
    }
    const rawPath = url.pathname.replace(/\/+$/, "") || "/";
    const simError = url.searchParams.get("sim") === "error";
    const simQuery = simError ? "1" : "";

    try {
      // v5.1: 저장(/saved) + 장바구니(/cart) 통합 — 기존 /saved 주소는 /cart 로 301 이동(기존 북마크·SEO 호환).
      if (rawPath === "/saved") {
        const target = new URL("/cart" + (url.search || ""), url).toString();
        return new Response(null, { status: 301, headers: { Location: target, "Cache-Control": "public, max-age=3600" } });
      }
      if (rawPath === "/robots.txt") {
        return new Response(renderRobots(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
      }
      if (rawPath === "/sitemap.xml") {
        if (!_sitemapMemo || _sitemapMemo.week !== snapshot.meta.week_start) _sitemapMemo = { week: snapshot.meta.week_start, xml: renderSitemap(snapshot) };
        return new Response(_sitemapMemo.xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
      }
      if (rawPath === "/api/health") {
        return json({
          ok: true, service: "factshop", brand: "팩트쇼핑", brand_en: "FACT shopping", worker: SITE.workerName, version: SITE.version,
          edition: snapshot.meta.edition_label, week_start: snapshot.meta.week_start, week_label: snapshot.meta.week_label,
          methodology_version: snapshot.meta.methodology_version, api_version: snapshot.meta.api_version,
          counts: { ...snapshot.meta.counts, groups: snapshot.meta.groups.length, product_categories: categoriesOf(snapshot).length },
          extension: { version: SITE.extVersion, zip: SITE.zip, bytes: libMeta.zipBytes || null },
          cache: {
            badge_seconds: 300, price_seconds: PRICE_TTL, price_cache_hours: Math.round(PRICE_TTL / 3600),
            price_not_found_seconds: PRICE_NOT_FOUND_TTL, price_cache_api: true, price_cache_kv: !!env.PRICE_CACHE,
            runs_seconds: 3600, etag: true, fallback_snapshot: true,
            html_cache: { fresh_seconds: Math.floor(HTML_FRESH_MS / 1000), stale_seconds: Math.floor(HTML_STALE_MS / 1000), api: "caches.default" },
            ssr_prices: "cache-hit-only", hydration: "/api/fragments",
          },
          api_key_configured: !!env.GENRANK_API_KEY,
          price: {
            configured: priceConfigured(env), provider: PRICE_PROVIDER, endpoint: "/api/price",
            upstream: SERPER_ENDPOINT, timeout_ms: SERPER_TIMEOUT_MS,
            cache_seconds: PRICE_TTL, cache_hours: Math.round(PRICE_TTL / 3600),
            cache: { cache_api: true, kv: !!env.PRICE_CACHE },
            brand_bypass: true,
            fallback: "compare_link", legacy_naver_shopping_api_ended: "2026-07-31",
            history: {
              enabled: !!env.PRICE_CACHE, storage: "kv", key_prefix: PRICE_HISTORY_PREFIX, version: PRICE_HISTORY_VERSION,
              daily: true, timezone: "Asia/Seoul", max_days: PRICE_HISTORY_MAX, ttl_seconds: PRICE_HISTORY_TTL,
              field: "price.history[{ date, price, store }]", same_day_dedupe: true,
            },
          },
          reviews: {
            configured: reviewsConfigured(env), provider: REVIEW_PROVIDER, endpoint: "/api/reviews",
            endpoints: { search: SERPER_SEARCH_ENDPOINT, videos: SERPER_VIDEOS_ENDPOINT },
            queries: { reviews: "{q} 내돈내산 후기 단점", videos: "{q} 리뷰", rating: "{q}" },
            rating_search_num: RATING_SEARCH_NUM, rating_summary: "serper /search organic rich snippet (rating·ratingCount, 정확 제품명 일치 쇼핑몰·상품 페이지만)",
            cache_version: REVIEW_CACHE_VERSION,
            images_endpoint_used: REVIEWS_USES_IMAGES_ENDPOINT, timeout_ms: REVIEW_TIMEOUT_MS,
            cache_seconds: REVIEW_TTL, cache_hours: Math.round(REVIEW_TTL / 3600),
            cache: { cache_api: true, kv: !!env.PRICE_CACHE },
            fallback: "review_links",
          },
          fact_score: {
            version: FACT_SCORE_VERSION, total: FACT_SCORE_TOTAL, weights: FACT_SCORE_WEIGHTS,
            provisional_rescale: true, zero_when_no_ai_mention: true,
            surfaces: ["/check/{slug}", "/check?q=", "/ranking", "/explore", "/about", "/", "/radar", "/cart"],
          },
          radar: {
            page: "/radar", source: "snapshot.json", citation_buckets: ["ugc", "shop", "video", "other"],
            cards: ["citation", "engine", "contrast", "volatility"],
            integrated: "/check/{slug}#radar-check", entity_diagnosis: "diagnoseEntityRadar", volatility_min_steps: RADAR_VOLATILITY_MIN,
          },
          cart: {
            page: "/cart", storage: "localStorage", key: "factbadge.cart.v1", max_items: CART_MAX, share_param: "items", example_slugs: EXAMPLE_CART,
            unified: true, list_name: "내 목록", legacy_bookmark_store: "factbadge.v1", legacy_bookmark_field: "bookmarks", legacy_redirect: "/saved",
          },
          url_resolution: { timeout_ms: 4000, og_title: true, seller_slug_never_used: true },
          time: new Date().toISOString(),
        }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
      }

      // ---- price API (Serper.dev Google Shopping; 72h cache; brand names short-circuit; honest fallback) ----
      if (rawPath === "/api/price") {
        const rawQ = url.searchParams.get("q") || url.searchParams.get("name") || "";
        let q = "";
        let urlMeta = null;
        if (looksLikeUrl(rawQ)) {
          const r = await resolveUrl(rawQ, simError);
          q = r.resolved.query || "";
          urlMeta = r.meta ? { ok: r.meta.ok, reason: r.meta.reason || null } : null;
          if (!q) {
            const fb = { ...fallbackPrice("", env, { note: "링크에서 상품명을 읽지 못해 가격을 조회하지 않았어요." }), urlMeta };
            return json(fb, 200, { "Cache-Control": "public, max-age=60, s-maxage=120" });
          }
        } else {
          q = cleanQuery(rawQ);
        }
        const price = q ? await lookupPriceFast(env, q) : fallbackPrice("", env, { note: "가격을 조회할 상품명(q)이 비어 있어요." });
        // v4.8: include the recorded daily history (records today's snapshot when a live price is fresh/missing).
        const outPrice = price && price.matched && !price.isBrand
          ? await withPriceHistory(env, price, price.query || q).catch(() => ({ ...price, history: Array.isArray(price.history) ? price.history : [] }))
          : { ...price, history: Array.isArray(price.history) ? price.history : [] };
        // Matched → edge cache aligned with the 72h lookup cache (browser 5 min).
        // Brand → short shared cache (no Serper). Unconfigured → short shared cache. Errors → never cached.
        const cc = outPrice.matched
          ? `public, max-age=300, s-maxage=${PRICE_TTL}, stale-while-revalidate=3600`
          : (outPrice.error ? "no-store" : "public, max-age=60, s-maxage=300");
        return json(outPrice, 200, { "Cache-Control": cc });
      }

      // ---- reviews API (Serper.dev /search + /videos; never /images; 72h cache; honest fallback) ----
      if (rawPath === "/api/reviews") {
        const rawQ = url.searchParams.get("q") || url.searchParams.get("name") || "";
        let q = cleanQuery(rawQ);
        if (looksLikeUrl(rawQ)) {
          const r = await resolveUrl(rawQ, simError);
          q = r.resolved.query || "";
        }
        const rev = q ? await lookupReviewsFast(env, q) : fallbackReviews("", env, { note: "리뷰를 조회할 상품명(q)이 비어 있어요." });
        const cc = (rev.reviews.length || rev.videos.length || rev.ratingSummary)
          ? `public, max-age=300, s-maxage=${REVIEW_TTL}, stale-while-revalidate=3600`
          : (rev.error ? "no-store" : "public, max-age=60, s-maxage=300");
        return json(rev, 200, { "Cache-Control": cc });
      }

      // ---- v4.2 hydration fragments (server-rendered, same builders as SSR) ----
      if (rawPath === "/api/fragments") {
        const out = await buildFragments(request, env, ctx, url);
        if (!out) return json({ ok: false, error: "no_fragments" }, 404, { "Cache-Control": "no-store" });
        return json(out, 200, { "Cache-Control": "no-store" });
      }

      // ---- URL resolution diagnostics (og:title fetch, tracking removal) ----
      if (rawPath === "/api/resolve-url") {
        const rawUrl = url.searchParams.get("url") || url.searchParams.get("q") || "";
        const resolved = resolveInput(rawUrl);
        let meta = null;
        if (resolved.fromUrl && resolved.needsFetch && resolved.allowed && !simError) {
          meta = await fetchPageMeta(resolved.cleanUrl || resolved.url);
        }
        return json({
          ok: true, input: rawUrl,
          resolved: {
            fromUrl: resolved.fromUrl, host: resolved.host || null, cleanUrl: resolved.cleanUrl || null,
            query: resolved.query || null, needsFetch: !!resolved.needsFetch, allowed: !!resolved.allowed, reason: resolved.reason || null,
          },
          meta: meta ? { ok: meta.ok, title: meta.title || null, rawTitle: meta.rawTitle || null, source: meta.source || null, status: meta.status || 0, reason: meta.reason || null, cached: !!meta.cached } : null,
          finalQuery: resolved.query || (meta && meta.ok && meta.title ? cleanQuery(meta.title) : null),
        }, 200, { "Cache-Control": "public, max-age=0, s-maxage=300" });
      }

      // ---- badge API (extension popup/content script and developers) ----
      if (rawPath === "/api/badge") {
        const raw = url.searchParams.get("q") || url.searchParams.get("url") || "";
        let resolved = resolveInput(raw);
        let urlMeta = null;
        if (resolved.fromUrl && !resolved.query) {
          if (resolved.needsFetch && resolved.allowed && !simError) {
            const r = await resolveUrl(raw, simError);
            resolved = r.resolved;
            urlMeta = r.meta;
          }
          if (!resolved.query) {
            const payload = emptyPayload(snapshot, "", {
              message: "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요.",
              urlUnreadable: true,
              urlMeta: urlMeta ? { ok: false, reason: urlMeta.reason || "failed", status: urlMeta.status || 0 } : { ok: false, reason: resolved.reason || "host" },
              simulated: simError, stale: simError,
              fallbackReason: simError ? "sim" : null,
            });
            return badgeResponse(request, { ...payload, cache: "url", query: "" });
          }
        }
        const { payload, cache } = await lookupBadge(env, snapshot, resolved.query, { simError });
        return badgeResponse(request, { ...payload, cache, query: resolved.query || payload.query });
      }

      // ---- HTML pages: edge cache (fresh 5m → stale-while-revalidate 24h) → SSR ----
      if (isCacheablePage(rawPath, method, simError)) {
        const cached = await htmlCacheGet(url);
        if (cached) {
          const age = Date.now() - cached.storedAt;
          if (age > HTML_FRESH_MS && ctx && typeof ctx.waitUntil === "function") {
            ctx.waitUntil(renderPage(request, env, ctx, url, rawPath).catch(() => {}));
          }
          return html(cached.body, cached.status, { "X-FB-Html-Cache": age <= HTML_FRESH_MS ? "hit" : "stale" });
        }
        return await renderPage(request, env, ctx, url, rawPath);
      }

      return await renderPage(request, env, ctx, url, rawPath);
    } catch (err) {
      return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>잠시 오류가 났어요 | 팩트쇼핑</title><link rel="stylesheet" href="/styles.css?v=51"></head><body><main class="wrap page-wrap"><header class="page-head"><p class="eyebrow">500</p><h1>잠시 문제가 생겼어요.</h1><p class="lede">페이지를 다시 불러와 주세요.</p><p><a class="btn btn-ok" href="/">팩트쇼핑 홈</a></p></header></main></body></html>`, 500);
    }
  },
};
