// Lowest-price lookup via Serper.dev Google Shopping API (POST https://google.serper.dev/shopping).
//
// Honesty rule: when SERPER_API_KEY is absent, or no exact product is found, we NEVER invent a
// number, seller or image — the UI renders a clean “가격 비교 ↗” link (Naver Shopping / Danawa).
//
// Cache (saves the free 2,500 Serper credits):
//   • Cloudflare Cache API (caches.default) — 72h (259200s), primary
//   • KV binding PRICE_CACHE (free namespace) — 72h, optional secondary (skipped when absent)
//   • API errors, timeouts and unconfigured responses are NEVER long-cached.
//
// Legacy note: Naver Shopping Search Open API (openapi.naver.com/v1/search/shop.json) ended on
// 2026-07-31 and has no replacement. NAVER_CLIENT_ID / NAVER_CLIENT_SECRET are no longer used.
import { cleanQuery, norm, tokens } from "./data.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
const CACHE_VERSION = "v2";

export const PRICE_TTL = 259200;          // 72h — matched results (Cache API + KV)
export const PRICE_NOT_FOUND_TTL = 1800;  // 30m — successful response but no exact product match
export const SERPER_ENDPOINT = "https://google.serper.dev/shopping";
export const SERPER_TIMEOUT_MS = 6000;    // 6s abort
export const PRICE_PROVIDER = "serper-google-shopping";
export const PRICE_SOURCE_LABEL = "Serper.dev Google Shopping";
export const PRICE_CACHE_VERSION = CACHE_VERSION;
export const LEGACY_NAVER_NOTE = "네이버 쇼핑 검색 Open API는 2026-07-31 종료돼 Serper.dev Google Shopping으로 전환했어요.";

export function priceConfigured(env) {
  return !!(env && String(env.SERPER_API_KEY || "").trim());
}

function legacyNaverEnv(env) {
  return !!(env && (String(env.NAVER_CLIENT_ID || "").trim() || String(env.NAVER_CLIENT_SECRET || "").trim()));
}

export function formatWon(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return null;
  return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원";
}

export function priceLinks(name) {
  const q = String(name || "").trim();
  const enc = encodeURIComponent(q);
  return {
    naver: `https://search.shopping.naver.com/search/all?query=${enc}`,
    danawa: `https://search.danawa.com/dsearch.php?query=${enc}`,
    coupang: `https://www.coupang.com/np/search?q=${enc}`,
  };
}

/** External review shortcuts for a product that has no measured rating yet (exact query, no invented stars). */
export function reviewLinks(name) {
  const q = String(name || "").trim();
  const enc = encodeURIComponent(q);
  return {
    naverBlog: `https://search.naver.com/search.naver?ssc=tab.blog.all&sm=tab_jum&query=${enc}`,
    youtube: `https://www.youtube.com/results?search_query=${enc}`,
    danawa: `https://search.danawa.com/dsearch.php?query=${enc}`,
  };
}

/**
 * Parse a KRW price from Serper's formatted `price` string (or a number).
 * Accepts: "₩1,790,000" · "1,790,000원" · "KRW 1,790,000" · "1790000" · "1.79만원" · 1790000
 * Rejects: other currencies ("$89.99", "€10", "¥12,000"), monthly installment strings, empty.
 * Never converts currencies — a non-KRW price is treated as unknown, not guessed.
 */
export function parseKrwPrice(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  let s = String(raw == null ? "" : raw).normalize("NFKC").trim();
  if (!s) return null;
  if (/[$€£¥]|\b(?:usd|eur|gbp|jpy|cny|rmb)\b|달러|유로|엔화|위안|dollar|euro|yen/i.test(s)) return null;
  if (/개월|할부|\/\s*월|월\s*\d[\d,]*\s*원|월\s*납입/.test(s)) return null;
  const man = s.match(/(\d+(?:[.,]\d+)?)\s*만\s*원/);
  if (man) {
    const v = Number(man[1].replace(/,/g, ""));
    if (Number.isFinite(v) && v > 0) return Math.round(v * 10000);
  }
  const m = s.match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  // Sanity bound: a won price below 100 (e.g. "₩0" / "1") is not a real KRW product price.
  if (n < 100) return null;
  return Math.round(n);
}

export function fallbackPrice(name, env, extra = {}) {
  const q = String(name || "").trim();
  const configured = priceConfigured(env);
  const links = priceLinks(q);
  let note;
  if (configured) note = "Serper.dev Google Shopping 결과에서 정확히 일치하는 상품을 찾지 못했어요.";
  else if (legacyNaverEnv(env)) note = `SERPER_API_KEY가 설정되지 않아 가격 비교 링크로 표시해요. ${LEGACY_NAVER_NOTE}`;
  else note = "가격 API(SERPER_API_KEY)가 설정되지 않아 가격 비교 링크로 표시해요.";
  return {
    ok: true, configured, query: q, matched: false,
    amount: null, amountText: null, mall: null, title: null, link: null, image: null,
    rating: null, ratingCount: null, delivery: null,
    offers: [], alternates: [],
    links, fallbackLinks: links,
    source: null, provider: PRICE_PROVIDER,
    cached: false, cacheSource: null, cacheTtlSeconds: 0,
    error: null, retryable: false, note,
    ...extra,
  };
}

export function cleanOfferTitle(t) {
  return String(t || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim();
}

const ACCESSORY_WORDS = [
  "케이스", "필름", "강화유리", "거치대", "커버", "파우치", "호환", "악세서리", "액세서리", "부품",
  "스트랩", "충전기", "케이블", "어댑터", "보호필름", "리필", "범퍼",
];
const USED_WORDS = ["중고", "리퍼", "리퍼비시", "반품", "전시", "전시품", "개봉"];

function deliveryText(d) {
  if (!d) return null;
  if (typeof d === "string") return d.trim() || null;
  if (typeof d === "object") {
    const parts = Object.entries(d)
      .map(([, v]) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : ""))
      .filter(Boolean);
    return parts.length ? [...new Set(parts)].join(" ") : null;
  }
  return null;
}

function numOrNull(v) {
  const n = Number(v);
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? n : null;
}

function parseOffer(raw, query) {
  if (!raw || typeof raw !== "object") return null;
  const price = parseKrwPrice(raw.price) ?? parseKrwPrice(raw.lprice) ?? parseKrwPrice(raw.hprice);
  if (!price) return null;
  const title = cleanOfferTitle(raw.title);
  if (!title) return null;
  const nt = title.toLowerCase();
  const q = String(query || "").toLowerCase();
  for (const w of ACCESSORY_WORDS) if (nt.includes(w) && !q.includes(w)) return null;
  for (const w of USED_WORDS) if (nt.includes(w) && !q.includes(w)) return null;
  const qt = tokens(cleanQuery(query)).map(norm).filter(Boolean);
  if (!qt.length) return null;
  const tnorm = norm(title);
  let matched = 0;
  for (const t of qt) if (tnorm.includes(t)) matched++;
  const ratio = matched / qt.length;
  if (matched === 0 || ratio < 0.6) return null;
  const rating = numOrNull(raw.rating);
  const ratingCount = numOrNull(raw.ratingCount);
  return {
    price, priceText: formatWon(price), title,
    mall: String(raw.source || raw.mallName || raw.mall_name || "Google Shopping").trim() || "Google Shopping",
    link: raw.link || raw.productLink || null,
    image: raw.imageUrl || raw.image || null,
    rating: rating !== null && rating > 0 ? rating : null,
    ratingCount: ratingCount !== null && ratingCount >= 0 ? Math.round(ratingCount) : null,
    delivery: deliveryText(raw.delivery),
    merchantOffers: raw.offers !== undefined && raw.offers !== null && typeof raw.offers !== "object" ? String(raw.offers) : null,
    productId: raw.productId || null,
    position: numOrNull(raw.position),
    score: ratio,
  };
}

/** Pick offers whose title really names the queried product (no cases/used goods), lowest first. */
export function pickBestOffers(items, query) {
  const accepted = [];
  for (const raw of items || []) {
    const o = parseOffer(raw, query);
    if (o) accepted.push(o);
  }
  accepted.sort((a, b) => a.price - b.price || b.score - a.score || (a.position ?? 99) - (b.position ?? 99));
  return accepted;
}

/** Up to `max` alternatives from sellers other than the lowest-price seller (distinct malls). */
export function pickAlternateSellers(offers, max = 3) {
  if (!Array.isArray(offers) || offers.length <= 1) return [];
  const bestMall = norm(offers[0].mall);
  const seen = new Set([bestMall]);
  const out = [];
  for (const o of offers.slice(1)) {
    const k = norm(o.mall);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(o);
    if (out.length >= max) break;
  }
  return out;
}

function publicOffer(o) {
  return {
    price: o.price, priceText: o.priceText, mall: o.mall, title: o.title, link: o.link,
    image: o.image || null, rating: o.rating ?? null, ratingCount: o.ratingCount ?? null,
    delivery: o.delivery ?? null, merchantOffers: o.merchantOffers ?? null,
  };
}

// ---------- cache: Cache API (72h) + optional KV (72h) ----------

function cacheRequest(name) {
  return new Request(`${CACHE_ORIGIN}/price/${CACHE_VERSION}/${encodeURIComponent(norm(name) || "empty")}`);
}
function kvKey(name) {
  return `price:${CACHE_VERSION}:${norm(name) || "empty"}`;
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
  await cachePut(name, obj, ttl);
  await kvPut(env, name, obj, ttl);
}

/**
 * Look up the lowest Google Shopping (Serper.dev) price for a product name.
 * 72h Cache API + KV cache. Never throws; falls back to compare links on any failure.
 */
export async function lookupPrice(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return fallbackPrice("", env, { note: "가격을 조회할 상품명이 비어 있어요." });
  if (!priceConfigured(env)) return fallbackPrice(name, env);

  if (!opts.noCache) {
    const kvHit = await kvGet(env, name);
    if (kvHit) return { ...kvHit, cached: true, cacheSource: "kv" };
    const apiHit = await cacheGet(name);
    if (apiHit) return { ...apiHit, cached: true, cacheSource: "cache-api" };
  }

  const apiKey = String(env.SERPER_API_KEY).trim();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : SERPER_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(SERPER_ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ q: name, gl: "kr", hl: "ko", num: 10 }),
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = !!(e && (e.name === "AbortError" || controller.signal.aborted));
    return {
      ...fallbackPrice(name, env),
      error: aborted ? "timeout" : "network", retryable: true,
      note: aborted
        ? `Serper.dev Google Shopping 응답이 ${Math.round(timeoutMs / 1000) || 1}초 안에 오지 않아 가격 비교 링크로 표시해요.`
        : "Serper.dev Google Shopping에 연결하지 못해 가격 비교 링크로 표시해요.",
    };
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let note;
    if (res.status === 401 || res.status === 403) note = "Serper.dev API 키 인증에 실패해 가격 비교 링크로 표시해요.";
    else if (res.status === 429) note = "Serper.dev Google Shopping 무료 요청 한도에 도달해 가격 비교 링크로 표시해요.";
    else if (res.status >= 500) note = `Serper.dev Google Shopping 서버가 HTTP ${res.status} 오류를 반환해 가격 비교 링크로 표시해요.`;
    else note = `Serper.dev Google Shopping이 HTTP ${res.status} 오류를 반환해 가격 비교 링크로 표시해요.`;
    return {
      ...fallbackPrice(name, env),
      error: `HTTP ${res.status}`, httpStatus: res.status,
      retryable: res.status === 429 || res.status >= 500, note,
    };
  }

  let data = null;
  try { data = await res.json(); } catch { /* handled below */ }
  if (!data || !Array.isArray(data.shopping)) {
    return { ...fallbackPrice(name, env), error: "parse", note: "Serper.dev Google Shopping 응답을 해석하지 못해 가격 비교 링크로 표시해요." };
  }

  const offers = pickBestOffers(data.shopping, name);
  if (!offers.length) {
    const fb = {
      ...fallbackPrice(name, env),
      source: PRICE_SOURCE_LABEL, cacheTtlSeconds: PRICE_NOT_FOUND_TTL,
      fetchedAt: new Date().toISOString(), resultCount: data.shopping.length,
    };
    await writeCache(env, name, fb, PRICE_NOT_FOUND_TTL);
    return fb;
  }

  const best = offers[0];
  const alternates = pickAlternateSellers(offers, 3).map(publicOffer);
  const image = best.image || (offers.find((o) => o.image) || {}).image || null;
  const out = {
    ok: true, configured: true, query: name, matched: true,
    amount: best.price, amountText: best.priceText,
    mall: best.mall, title: best.title, link: best.link, image,
    rating: best.rating ?? null, ratingCount: best.ratingCount ?? null, delivery: best.delivery ?? null,
    offers: offers.slice(0, 3).map(publicOffer),
    alternates,
    links: priceLinks(name), fallbackLinks: priceLinks(name),
    source: PRICE_SOURCE_LABEL, provider: PRICE_PROVIDER,
    cached: false, cacheSource: null, error: null, retryable: false,
    resultCount: data.shopping.length, fetchedAt: new Date().toISOString(), note: null,
    cacheTtlSeconds: PRICE_TTL,
  };
  await writeCache(env, name, out, PRICE_TTL);
  return out;
}

/** Resolve prices for a list of product names (bounded, parallel). Honest fallback when unconfigured. */
export async function resolvePrices(env, names, limit = 12) {
  const out = {};
  const uniq = [...new Set((names || []).map((n) => String(n || "").trim()).filter(Boolean))].slice(0, limit);
  if (!uniq.length) return out;
  if (!priceConfigured(env)) {
    for (const n of uniq) out[n] = fallbackPrice(n, env);
    return out;
  }
  const pairs = await Promise.all(uniq.map(async (n) => [n, await lookupPrice(env, n)]));
  for (const [n, p] of pairs) out[n] = p;
  return out;
}
