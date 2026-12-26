// Live-use reviews & videos via Serper.dev Google Search (/search) and Videos (/videos).
//
// Copyright-safe rules:
//   • NEVER call the /images endpoint — product thumbnails come only from Google Shopping (/shopping)
//     small thumbnails with the seller name shown.
//   • We return only public search-result metadata (title, link, source domain, short snippet) —
//     no copied review bodies, no invented stars, no invented videos.
//   • No SERPER_API_KEY → configured:false + the three exact-query review shortcuts (Naver Blog ·
//     YouTube · Danawa) so the section is never empty.
//
// Cache: 72h Cloudflare Cache API (caches.default) + optional KV binding PRICE_CACHE.
// Errors / timeouts / unconfigured responses are never long-cached.
import { cleanQuery, norm, tokens } from "./data.js";
import { reviewLinks, cleanOfferTitle, ACCESSORY_WORDS, USED_WORDS } from "./price.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
// v3 (v4.3): adds ratingSummary extracted from the /search organic rich snippets.
const CACHE_VERSION = "v3";

// v4.2: isolate-memory LRU (15m) for cache-only SSR peeks.
const MEM_TTL_MS = 15 * 60 * 1000;
const MEM_MAX = 300;
const memStore = new Map();
function memGet(name) {
  const k = norm(name) || "empty";
  const e = memStore.get(k);
  if (!e) return null;
  if (e.exp < Date.now()) { memStore.delete(k); return null; }
  return e.v;
}
function memSet(name, v, ttlSec) {
  if (!v || !v.configured || v.error) return;
  const k = norm(name) || "empty";
  if (memStore.size >= MEM_MAX) { const first = memStore.keys().next().value; memStore.delete(first); }
  memStore.set(k, { exp: Date.now() + Math.min((Number(ttlSec) || REVIEW_NOT_FOUND_TTL) * 1000, MEM_TTL_MS), v });
}
export function clearReviewsMemCache() { memStore.clear(); }

export const REVIEW_TTL = 259200;          // 72h
export const REVIEW_NOT_FOUND_TTL = 1800;  // 30m — configured, but no review/video results
export const SERPER_SEARCH_ENDPOINT = "https://google.serper.dev/search";
export const SERPER_VIDEOS_ENDPOINT = "https://google.serper.dev/videos";
export const REVIEW_PROVIDER = "serper-google-reviews";
export const REVIEW_TIMEOUT_MS = 6000;
export const REVIEW_SEARCH_NUM = 6;
export const REVIEW_VIDEO_NUM = 4;
export const RATING_SEARCH_NUM = 10;
export const REVIEW_CACHE_VERSION = CACHE_VERSION;
export const REVIEWS_USES_IMAGES_ENDPOINT = false;

export function reviewsConfigured(env) {
  return !!(env && String(env.SERPER_API_KEY || "").trim());
}

export function reviewQuery(product) {
  const p = String(product || "").trim();
  return `${p} 내돈내산 후기 단점`;
}
export function videoQuery(product) {
  const p = String(product || "").trim();
  return `${p} 리뷰`;
}
/** v4.3: plain product-name query — Google attaches rating/ratingCount rich snippets to store/product pages here. */
export function ratingQuery(product) {
  return String(product || "").trim();
}

export function domainOf(link) {
  try { return new URL(String(link)).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; }
}

/** Coarse public-source label from the domain (no content is fetched or copied). */
export function reviewKind(domain) {
  const d = String(domain || "");
  if (/^blog\.naver\.com$/.test(d)) return "네이버 블로그";
  if (/^cafe\.naver\.com$/.test(d)) return "네이버 카페";
  if (/(tistory\.com|brunch\.co\.kr|velog\.io|medium\.com)$/.test(d)) return "블로그";
  if (/(youtube\.com|youtu\.be)$/.test(d)) return "영상";
  if (/(dcinside\.com|clien\.net|ppomppu\.co\.kr|ruliweb\.com|theqoo\.net|instiz\.net|reddit\.com|quora\.com|kin\.naver\.com)$/.test(d)) return "커뮤니티";
  if (/(^|\.)n\.news\.naver\.com$|news\.naver\.com$/.test(d)) return "뉴스";
  return "웹";
}

function cleanText(s, max = 220) {
  return String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
}

// ---------- v4.3: rating summary from /search organic rich snippets ----------
// The /shopping endpoint leaves rating/ratingCount empty for most Korean listings. A plain
// product-name /search returns store pages (coupang.com, danawa.com, smartstore.naver.com, brand
// malls …) whose organic item carries Serper's Google rich-snippet `rating`/`ratingCount`, or an
// explicit rating phrase in the snippet text ("별점 4.8", "4.8/5", "리뷰 157건").
// Anti-mismatch rules: only store/product pages (never blogs, cafés, communities, wikis, videos),
// never list/search pages, title must name every product token (brand word may be omitted when
// the model tokens all match), and accessory / used / rental wording is rejected.

const RATING_SHOP_RE = /(^|\.)(coupang\.com|danawa\.com|smartstore\.naver\.com|brand\.naver\.com|shopping\.naver\.com|11st\.co\.kr|gmarket\.co\.kr|auction\.co\.kr|ssg\.com|lotteon\.com|wemakeprice\.com|tmon\.co\.kr|oliveyoung\.co\.kr|musinsa\.com|kurly\.com|costco\.co\.kr|emart\.com|emartmall\.com|himart\.com|etland\.co\.kr|lguplus\.com|samsungebiz\.com|samsung\.com|dyson\.co\.kr|dyson\.com|apple\.com|29cm\.co\.kr|ssfshop\.com|lfmall\.co\.kr|thehyundai\.com|shinsegae\.com|interpark\.com|g9\.co\.kr|ably\.co\.kr|zigzag\.me|ohou\.se|todayhouse\.net|konacom\.com)$/i;
const RATING_BLOCK_DOMAIN_RE = /(^|\.)(namu\.wiki|wikipedia\.org|community\.samsung\.com|daum\.net|news\.naver\.com|itworld\.co\.kr|0db\.co\.kr|donga\.com|tistory\.com|brunch\.co\.kr|velog\.io|medium\.com)$/i;
const RATING_USED_DOMAIN_RE = /(^|\.)(junggonara|joongna|daangn|bunjang|used|refurb|rental|renewal)\b/i;

const RATING_BRAND_GROUPS = [
  ["애플", "apple"], ["삼성", "samsung"], ["엘지", "lg"], ["구글", "google"], ["소니", "sony"],
  ["다이슨", "dyson"], ["나이키", "nike"], ["아디다스", "adidas"], ["샤오미", "xiaomi"], ["레노버", "lenovo"],
  ["캐논", "canon"], ["보스", "bose"], ["앤커", "anker"], ["로지텍", "logitech"], ["필립스", "philips"],
];
const RATING_WORD_GROUPS = [
  ["울트라", "ultra"], ["프로", "pro"], ["플러스", "plus"], ["미니", "mini"], ["맥스", "max"],
  ["라이트", "lite"], ["디텍트", "detect"], ["서브마린", "submarine"], ["컴플리트", "complete"],
  ["갤럭시", "galaxy"], ["에어팟", "airpods"], ["아이폰", "iphone"], ["아이패드", "ipad"],
  ["워치", "watch"], ["버즈", "buds"], ["맥북", "macbook"], ["시리즈", "series"], ["스탠다드", "standard"],
];
const RATING_BRAND_TOKEN_SET = new Set(RATING_BRAND_GROUPS.flat().map(norm));
const RATING_ALIAS_MAP = new Map();
for (const group of [...RATING_BRAND_GROUPS, ...RATING_WORD_GROUPS]) {
  const ns = group.map(norm);
  for (const n of ns) RATING_ALIAS_MAP.set(n, [...new Set([...(RATING_ALIAS_MAP.get(n) || [n]), ...ns])]);
}

function ratingTokenVariants(t) {
  return RATING_ALIAS_MAP.get(t) || [t];
}

/** Store / product-page domain only (blogs, cafés, communities, wikis, videos, news are never rating sources). */
export function isRatingSourceDomain(domain) {
  const d = String(domain || "").toLowerCase().replace(/^www\./, "");
  if (!d) return false;
  if (reviewKind(d) !== "웹") return false; // 네이버 블로그·카페·블로그·영상·커뮤니티·뉴스
  if (RATING_BLOCK_DOMAIN_RE.test(d)) return false;
  if (RATING_USED_DOMAIN_RE.test(d)) return false;
  return true;
}

/** Known shopping-mall / official-store domain (required for ratings parsed only from snippet text). */
export function isRatingShopDomain(domain) {
  return RATING_SHOP_RE.test(String(domain || "").toLowerCase().replace(/^www\./, ""));
}

/** Category listing / search-results pages mix many products — never use them as one product's rating. */
export function isListingUrl(link) {
  try {
    const u = new URL(String(link));
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    if (host.startsWith("search.") || host.startsWith("m.search.")) return true;
    if (/(^|\/)(list|search)(\/|$)/.test(path)) return true;
    return false;
  } catch { return true; }
}

/** Friendly store label for the source domain (falls back to the domain itself). */
export function ratingSourceLabel(domain) {
  const d = String(domain || "").toLowerCase().replace(/^www\./, "");
  const rules = [
    [/coupang\.com$/, "쿠팡"], [/danawa\.com$/, "다나와"], [/smartstore\.naver\.com$/, "네이버 스마트스토어"],
    [/brand\.naver\.com$/, "네이버 브랜드스토어"], [/shopping\.naver\.com$/, "네이버 쇼핑"],
    [/11st\.co\.kr$/, "11번가"], [/gmarket\.co\.kr$/, "G마켓"], [/auction\.co\.kr$/, "옥션"],
    [/ssg\.com$/, "SSG닷컴"], [/lotteon\.com$/, "롯데온"], [/wemakeprice\.com$/, "위메프"], [/tmon\.co\.kr$/, "티몬"],
    [/oliveyoung\.co\.kr$/, "올리브영"], [/musinsa\.com$/, "무신사"], [/kurly\.com$/, "컬리"],
    [/costco\.co\.kr$/, "코스트코"], [/himart\.com$/, "하이마트"], [/etland\.co\.kr$/, "전자랜드"],
    [/lguplus\.com$/, "LG U+"], [/samsungebiz\.com$/, "삼성닷컴(비즈)"], [/samsung\.com$/, "삼성닷컴"],
    [/dyson\.co\.kr$/, "다이슨 공식몰"], [/dyson\.com$/, "다이슨"], [/apple\.com$/, "Apple"],
    [/29cm\.co\.kr$/, "29CM"], [/ssfshop\.com$/, "SSF샵"], [/lfmall\.co\.kr$/, "LF몰"],
    [/thehyundai\.com$|shinsegae\.com$/, "신세계"], [/interpark\.com$/, "인터파크"],
  ];
  for (const [re, label] of rules) if (re.test(d)) return label;
  return d || "";
}

/** Parse explicit rating phrases from a search snippet: "평점 4.8" · "별점4.8" · "4.8/5" · "4.8점" · "리뷰 157건". */
export function parseRatingSnippet(text) {
  const s = String(text || "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!s) return { rating: null, ratingCount: null };
  let rating = null;
  const rpats = [
    /(?:평점|별점|만족도|평가)\s*[:·]?\s*([0-5](?:[.,]\d{1,2})?)\s*(?:점|\/\s*5|만점)?/g,
    /(?<![\d.,])([0-5](?:[.,]\d{1,2})?)\s*\/\s*5(?:\.0)?(?![\d])/g,
    /(?<![\d.,])([1-5](?:[.,]\d{1,2})?)\s*점/g,
    /★\s*([0-5](?:[.,]\d{1,2})?)/g,
  ];
  outer: for (const re of rpats) {
    for (const m of s.matchAll(re)) {
      const v = Number(m[1].replace(",", "."));
      if (Number.isFinite(v) && v >= 1 && v <= 5) { rating = Math.round(v * 10) / 10; break outer; }
    }
  }
  let ratingCount = null;
  const cpats = [
    /(?:상품리뷰|상품평|구매평|상품의견|리뷰|후기)\s*(?:수|건수)?\s*[:]?\s*\(?\s*([\d,]+)\s*\+?/g,
    /([\d,]+)\s*\+?\s*(?:건|개|명)\s*(?:의\s*)?(?:리뷰|후기|상품평|구매평|상품의견)/g,
  ];
  outer2: for (const re of cpats) {
    for (const m of s.matchAll(re)) {
      const n = Number(String(m[1]).replace(/,/g, ""));
      if (Number.isFinite(n) && n >= 1 && n <= 5000000) { ratingCount = Math.round(n); break outer2; }
    }
  }
  return { rating, ratingCount };
}

/** True when the page title really names this product (no accessories, used goods, other models). */
export function ratingTitleMatches(title, product) {
  const rawTitle = String(title || "").toLowerCase();
  const rawQuery = String(product || "").toLowerCase();
  if (!rawTitle.trim() || !rawQuery.trim()) return false;
  for (const w of ACCESSORY_WORDS) if (rawTitle.includes(w) && !rawQuery.includes(w)) return false;
  for (const w of USED_WORDS) if (rawTitle.includes(w) && !rawQuery.includes(w)) return false;
  const tnorm = norm(title);
  const qt = [...new Set(tokens(cleanQuery(product)).map(norm).filter(Boolean))];
  if (!qt.length) return false;
  let matched = 0; let brandMissing = 0; let nonBrand = 0;
  for (const tok of qt) {
    const hit = ratingTokenVariants(tok).some((v) => tnorm.includes(v));
    if (hit) matched++;
    if (RATING_BRAND_TOKEN_SET.has(tok)) { if (!hit) brandMissing++; }
    else nonBrand++;
  }
  if (nonBrand === 0) return false; // pure brand query — never a single product page
  if (matched === qt.length) return true;
  // Brand word may be left out by a store title ("갤럭시 S26 Ultra 256GB") only when every model token matched.
  if (brandMissing > 0 && matched === qt.length - brandMissing && nonBrand >= 2) return true;
  return false;
}

function numOrNull(v) {
  const n = Number(v);
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? n : null;
}

/**
 * Aggregate real ratings from /search organic store pages.
 * Primary = the matched store page with the largest review count; every matched source is kept
 * (domain, label, rating, count, link) so the UI can state where the number came from.
 * Returns null when no trustworthy match exists — never invents stars.
 */
export function extractRatingSummary(organic, product) {
  const list = Array.isArray(organic) ? organic : [];
  const cands = [];
  for (const o of list) {
    if (!o || !o.link || !o.title) continue;
    const domain = domainOf(o.link);
    if (!domain || !isRatingSourceDomain(domain)) continue;
    if (isListingUrl(o.link)) continue;
    const title = cleanOfferTitle(o.title);
    if (!ratingTitleMatches(title, product)) continue;
    let rating = numOrNull(o.rating);
    let ratingCount = numOrNull(o.ratingCount !== undefined ? o.ratingCount : (o.reviewCount !== undefined ? o.reviewCount : o.reviewsCount));
    const snippetParsed = parseRatingSnippet(o.snippet || "");
    let method = "rich-snippet";
    if (!(rating !== null && rating >= 1 && rating <= 5)) {
      // Snippet-text ratings only from known shopping-mall / official-store pages.
      if (isRatingShopDomain(domain) && snippetParsed.rating !== null) { rating = snippetParsed.rating; method = "snippet"; }
      else continue;
    }
    if (!(ratingCount !== null && ratingCount >= 1)) ratingCount = snippetParsed.ratingCount !== null ? snippetParsed.ratingCount : null;
    cands.push({
      domain, label: ratingSourceLabel(domain),
      rating: Math.round(Number(rating) * 10) / 10,
      ratingCount: ratingCount === null ? null : Math.round(ratingCount),
      title: cleanText(title, 120), link: String(o.link), method,
      position: Number.isFinite(Number(o.position)) ? Number(o.position) : 99,
    });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => (b.ratingCount || 0) - (a.ratingCount || 0) || b.rating - a.rating || a.position - b.position);
  const primary = cands[0];
  const seen = new Set();
  const sources = [];
  for (const c of cands) {
    const k = `${c.domain}|${c.rating}|${c.ratingCount}`;
    if (seen.has(k)) continue;
    seen.add(k);
    sources.push({ domain: c.domain, label: c.label, rating: c.rating, ratingCount: c.ratingCount || 0, link: c.link, title: c.title, method: c.method });
    if (sources.length >= 3) break;
  }
  return {
    rating: primary.rating,
    ratingCount: primary.ratingCount || 0,
    domain: primary.domain, label: primary.label,
    title: primary.title, link: primary.link, method: primary.method,
    sourceCount: cands.length, sources,
  };
}

export function normalizeOrganic(list) {
  const out = [];
  for (const o of list || []) {
    if (!o || !o.title || !o.link) continue;
    const domain = domainOf(o.link);
    if (!domain) continue;
    out.push({
      title: cleanText(o.title, 160),
      snippet: o.snippet ? cleanText(o.snippet, 220) : null,
      link: String(o.link),
      domain,
      kind: reviewKind(domain),
      date: o.date ? cleanText(o.date, 40) : null,
      position: Number.isFinite(Number(o.position)) ? Number(o.position) : out.length + 1,
    });
    if (out.length >= REVIEW_SEARCH_NUM) break;
  }
  return out;
}

export function normalizeVideos(list) {
  const out = [];
  for (const v of list || []) {
    if (!v || !v.title || !v.link) continue;
    const length = v.duration || v.length || null;
    out.push({
      title: cleanText(v.title, 160),
      link: String(v.link),
      channel: v.channel ? cleanText(v.channel, 80) : (v.source ? cleanText(v.source, 80) : null),
      source: v.source ? cleanText(v.source, 80) : null,
      length: length ? cleanText(length, 24) : null,
      duration: length ? cleanText(length, 24) : null,
      thumbnail: v.imageUrl || v.thumbnailUrl || null,
      date: v.date ? cleanText(v.date, 40) : null,
      snippet: v.snippet ? cleanText(v.snippet, 200) : null,
      position: Number.isFinite(Number(v.position)) ? Number(v.position) : out.length + 1,
    });
    if (out.length >= REVIEW_VIDEO_NUM) break;
  }
  return out;
}

export function fallbackReviews(name, env, extra = {}) {
  const q = String(name || "").trim();
  const configured = reviewsConfigured(env);
  const links = reviewLinks(q);
  return {
    ok: true, configured, query: q,
    reviews: [], videos: [], counts: { reviews: 0, videos: 0 }, ratingSummary: null,
    links, fallbackLinks: links,
    source: null, provider: REVIEW_PROVIDER,
    cached: false, cacheSource: null, cacheTtlSeconds: 0,
    error: null, httpStatus: null, retryable: false, partial: false, failed: { search: null, videos: null, rating: null },
    note: configured ? "Serper.dev Google Search/Videos에서 리뷰를 찾지 못했어요." : "리뷰 API(SERPER_API_KEY)가 설정되지 않아 실사용 리뷰 직링크로 표시해요.",
    ...extra,
  };
}

// ---------- cache (Cache API 72h + optional KV) ----------

function cacheRequest(name) {
  return new Request(`${CACHE_ORIGIN}/reviews/${CACHE_VERSION}/${encodeURIComponent(norm(name) || "empty")}`);
}
function kvKey(name) {
  return `reviews:${CACHE_VERSION}:${norm(name) || "empty"}`;
}

async function cacheGet(name) {
  try {
    const hit = await caches.default.match(cacheRequest(name));
    if (hit) return await hit.json();
  } catch { /* cache unavailable */ }
  return null;
}

async function cachePut(name, obj, ttl) {
  try {
    await caches.default.put(cacheRequest(name), new Response(JSON.stringify(obj), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` },
    }));
  } catch { /* ignore */ }
}

async function kvGet(env, name) {
  const kv = env && env.PRICE_CACHE;
  if (!kv || typeof kv.get !== "function") return null;
  try {
    const raw = await kv.get(kvKey(name));
    if (!raw) return null;
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch { return null; }
}

async function kvPut(env, name, obj, ttl) {
  const kv = env && env.PRICE_CACHE;
  if (!kv || typeof kv.put !== "function") return null;
  try { await kv.put(kvKey(name), JSON.stringify(obj), { expirationTtl: ttl }); return "kv"; }
  catch { return null; }
}

async function writeCache(env, name, obj, ttl) {
  const jobs = [cachePut(name, obj, ttl)];
  if (ttl >= 3600) jobs.push(kvPut(env, name, obj, ttl));
  await Promise.all(jobs);
}

/** v4.2 — cache-only peek (never calls Serper): isolate memory → Cache API → KV. */
export async function peekReviews(env, rawName) {
  const name = cleanQuery(rawName);
  if (!name || !reviewsConfigured(env)) return null;
  const m = memGet(name);
  if (m) return { ...m, cached: true, cacheSource: "mem" };
  const apiHit = await cacheGet(name);
  if (apiHit) { memSet(name, apiHit, apiHit.cacheTtlSeconds || REVIEW_NOT_FOUND_TTL); return { ...apiHit, cached: true, cacheSource: "cache-api" }; }
  const kvHit = await kvGet(env, name);
  if (kvHit) { memSet(name, kvHit, kvHit.cacheTtlSeconds || REVIEW_NOT_FOUND_TTL); return { ...kvHit, cached: true, cacheSource: "kv" }; }
  return null;
}

/** v4.2 — memory-aware lookup for /api/reviews: mem → lookupReviews (Cache API/KV/Serper) → mem. */
export async function lookupReviewsFast(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return lookupReviews(env, rawName, opts);
  if (!opts.noCache) {
    const m = memGet(name);
    if (m) return { ...m, cached: true, cacheSource: "mem" };
  }
  const res = await lookupReviews(env, rawName, opts);
  if (res && res.configured && !res.error) memSet(name, res, res.cacheTtlSeconds || REVIEW_NOT_FOUND_TTL);
  return res;
}

function errorNote(err, status) {
  if (err === "timeout") return `Serper.dev 리뷰 응답이 ${Math.round(REVIEW_TIMEOUT_MS / 1000)}초 안에 오지 않아 실사용 리뷰 직링크로 표시해요.`;
  if (err === "network") return "Serper.dev 리뷰 API에 연결하지 못해 실사용 리뷰 직링크로 표시해요.";
  if (err === "parse") return "Serper.dev 리뷰 응답을 해석하지 못해 실사용 리뷰 직링크로 표시해요.";
  if (status === 401 || status === 403) return "Serper.dev API 키 인증에 실패해 실사용 리뷰 직링크로 표시해요.";
  if (status === 429) return "Serper.dev 무료 요청 한도에 도달해 실사용 리뷰 직링크로 표시해요.";
  if (status >= 500) return `Serper.dev 리뷰 API가 HTTP ${status} 오류를 반환해 실사용 리뷰 직링크로 표시해요.`;
  return `Serper.dev 리뷰 API가 HTTP ${status} 오류를 반환해 실사용 리뷰 직링크로 표시해요.`;
}

async function postSerper(endpoint, apiKey, body, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}`, status: res.status };
    let data = null;
    try { data = await res.json(); } catch { return { ok: false, error: "parse", status: res.status }; }
    if (!data || typeof data !== "object") return { ok: false, error: "parse", status: res.status };
    return { ok: true, data, status: res.status };
  } catch (e) {
    const aborted = !!(e && (e.name === "AbortError" || controller.signal.aborted));
    return { ok: false, error: aborted ? "timeout" : "network", status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Look up real-use reviews (web search), review videos and store-page ratings for a product name.
 * Uses ONLY /search (review query + plain-name rating query) and /videos (never /images).
 * Never throws; falls back to 3 review links and ratingSummary:null.
 */
export async function lookupReviews(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return fallbackReviews("", env, { note: "리뷰를 조회할 상품명이 비어 있어요." });
  if (!reviewsConfigured(env)) return fallbackReviews(name, env);

  if (!opts.noCache) {
    const kvHit = await kvGet(env, name);
    if (kvHit) return { ...kvHit, cached: true, cacheSource: "kv" };
    const apiHit = await cacheGet(name);
    if (apiHit) return { ...apiHit, cached: true, cacheSource: "cache-api" };
  }

  const apiKey = String(env.SERPER_API_KEY).trim();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : REVIEW_TIMEOUT_MS;
  const [sr, vr, rr] = await Promise.all([
    postSerper(SERPER_SEARCH_ENDPOINT, apiKey, { q: reviewQuery(name), gl: "kr", hl: "ko", num: REVIEW_SEARCH_NUM }, timeoutMs),
    postSerper(SERPER_VIDEOS_ENDPOINT, apiKey, { q: videoQuery(name), gl: "kr", hl: "ko", num: REVIEW_VIDEO_NUM }, timeoutMs),
    postSerper(SERPER_SEARCH_ENDPOINT, apiKey, { q: ratingQuery(name), gl: "kr", hl: "ko", num: RATING_SEARCH_NUM }, timeoutMs),
  ]);

  if (!sr.ok && !vr.ok && !rr.ok) {
    const primary = (sr.error === "timeout" || vr.error === "timeout" || rr.error === "timeout") ? "timeout" : sr.error;
    const status = sr.status || vr.status || rr.status || 0;
    return {
      ...fallbackReviews(name, env),
      error: primary, httpStatus: status || null,
      retryable: primary === "timeout" || primary === "network" || status === 429 || status >= 500,
      failed: { search: sr.error, videos: vr.error, rating: rr.error },
      note: errorNote(primary, status),
    };
  }

  const reviews = sr.ok ? normalizeOrganic(sr.data.organic) : [];
  const videos = vr.ok ? normalizeVideos(vr.data.videos) : [];
  const ratingSummary = rr.ok ? extractRatingSummary(rr.data.organic, name) : null;
  const ttl = (reviews.length || videos.length || ratingSummary) ? REVIEW_TTL : REVIEW_NOT_FOUND_TTL;
  const out = {
    ok: true, configured: true, query: name,
    reviews, videos, counts: { reviews: reviews.length, videos: videos.length }, ratingSummary,
    links: reviewLinks(name), fallbackLinks: reviewLinks(name),
    source: "Serper.dev Google Search/Videos", provider: REVIEW_PROVIDER,
    cached: false, cacheSource: null, error: null, httpStatus: null,
    retryable: false, partial: !sr.ok || !vr.ok || !rr.ok,
    failed: { search: sr.ok ? null : sr.error, videos: vr.ok ? null : vr.error, rating: rr.ok ? null : rr.error },
    fetchedAt: new Date().toISOString(), note: null,
    cacheTtlSeconds: ttl,
  };
  await writeCache(env, name, out, ttl);
  return out;
}
