// Lowest-price lookup via NAVER Shopping Search Open API (openapi.naver.com/v1/search/shop.json).
// Honesty rule: when NAVER_CLIENT_ID / NAVER_CLIENT_SECRET are absent, or no exact product is found,
// we NEVER invent a number — the UI renders a clean “가격 비교 ↗” link to Naver Shopping / Danawa instead.
import { cleanQuery, norm, tokens } from "./data.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
export const PRICE_TTL = 300; // 5-minute cache (brief)
export const NAVER_ENDPOINT = "https://openapi.naver.com/v1/search/shop.json";

export function priceConfigured(env) {
  return !!(env && String(env.NAVER_CLIENT_ID || "").trim() && String(env.NAVER_CLIENT_SECRET || "").trim());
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
  };
}

export function fallbackPrice(name, env, extra = {}) {
  const q = String(name || "").trim();
  const configured = priceConfigured(env);
  return {
    ok: true, configured, query: q, matched: false,
    amount: null, amountText: null, mall: null, title: null, link: null, image: null, offers: [],
    links: priceLinks(q), source: null, cached: false, error: null,
    note: configured ? "네이버 쇼핑 검색 결과에서 정확히 일치하는 상품을 찾지 못했어요." : "가격 API가 설정되지 않아 가격 비교 링크로 표시해요.",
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

const ACCESSORY_WORDS = ["케이스", "필름", "강화유리", "거치대", "커버", "파우치", "호환", "악세서리", "액세서리", "부품", "스트랩", "충전기", "케이블", "어댑터", "보호필름", "리필"];
const USED_WORDS = ["중고", "리퍼", "리퍼비시", "반품", "전시", "전시품", "개봉"];

function parseOffer(raw, query) {
  const price = Number(raw.lprice || raw.hprice || 0);
  if (!Number.isFinite(price) || price <= 0) return null;
  const title = cleanOfferTitle(raw.title);
  const nt = title.toLowerCase();
  const q = String(query || "").toLowerCase();
  if (!title) return null;
  for (const w of ACCESSORY_WORDS) if (nt.includes(w) && !q.includes(w)) return null;
  for (const w of USED_WORDS) if (nt.includes(w) && !q.includes(w)) return null;
  const qt = tokens(cleanQuery(query)).map(norm).filter(Boolean);
  if (!qt.length) return null;
  const tnorm = norm(title);
  let matched = 0;
  for (const t of qt) if (tnorm.includes(t)) matched++;
  const ratio = matched / qt.length;
  if (matched === 0 || ratio < 0.6) return null;
  return {
    price, priceText: formatWon(price), title,
    mall: raw.mallName || raw.mall_name || "네이버 쇼핑",
    link: raw.link || raw.productLink || null,
    image: raw.image || null,
    productId: raw.productId || null,
    score: ratio,
  };
}

/** Pick the lowest-priced offer whose title really names the queried product (no cases/used goods). */
export function pickBestOffers(items, query) {
  const accepted = [];
  for (const raw of items || []) {
    const o = parseOffer(raw, query);
    if (o) accepted.push(o);
  }
  accepted.sort((a, b) => a.price - b.price || b.score - a.score);
  return accepted;
}

async function cacheGet(key) {
  try {
    const hit = await caches.default.match(key);
    if (hit) return await hit.json();
  } catch { /* cache unavailable */ }
  return null;
}

async function cachePut(key, obj, ttl) {
  try {
    await caches.default.put(key, new Response(JSON.stringify(obj), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` },
    }));
  } catch { /* ignore */ }
}

/**
 * Look up the lowest Naver Shopping price for a product name.
 * 5-minute Cache API cache. Never throws; falls back to compare links on any failure.
 */
export async function lookupPrice(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return fallbackPrice("", env, { note: "가격을 조회할 상품명이 비어 있어요." });
  if (!priceConfigured(env)) return fallbackPrice(name, env);

  const key = new Request(`${CACHE_ORIGIN}/price/v1/${encodeURIComponent(norm(name) || "empty")}`);
  if (!opts.noCache) {
    const hit = await cacheGet(key);
    if (hit) return { ...hit, cached: true };
  }

  const apiUrl = `${NAVER_ENDPOINT}?query=${encodeURIComponent(name)}&display=12&start=1&sort=asc`;
  let res;
  try {
    res = await fetch(apiUrl, {
      headers: {
        "X-Naver-Client-Id": String(env.NAVER_CLIENT_ID).trim(),
        "X-Naver-Client-Secret": String(env.NAVER_CLIENT_SECRET).trim(),
        Accept: "application/json",
        "User-Agent": "FACTshopping/2.0 (https://factbadge.helpaboutflux.workers.dev)",
      },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
  } catch {
    return { ...fallbackPrice(name, env), error: "network", note: "네이버 쇼핑 검색에 연결하지 못해 가격 비교 링크로 표시해요." };
  }
  if (!res.ok) {
    const note = res.status === 401 || res.status === 403
      ? "네이버 쇼핑 검색 API 인증에 실패해 가격 비교 링크로 표시해요."
      : `네이버 쇼핑 검색 API가 HTTP ${res.status} 오류를 반환해 가격 비교 링크로 표시해요.`;
    return { ...fallbackPrice(name, env), error: `HTTP ${res.status}`, httpStatus: res.status, note };
  }
  let data = null;
  try { data = await res.json(); } catch { /* handled below */ }
  if (!data || !Array.isArray(data.items)) {
    return { ...fallbackPrice(name, env), error: "parse", note: "네이버 쇼핑 검색 응답을 해석하지 못해 가격 비교 링크로 표시해요." };
  }
  const offers = pickBestOffers(data.items, name);
  if (!offers.length) {
    const fb = fallbackPrice(name, env);
    await cachePut(key, fb, PRICE_TTL);
    return fb;
  }
  const best = offers[0];
  const out = {
    ok: true, configured: true, query: name, matched: true,
    amount: best.price, amountText: best.priceText,
    mall: best.mall, title: best.title, link: best.link, image: best.image || null,
    offers: offers.slice(0, 3).map((o) => ({ price: o.price, priceText: o.priceText, mall: o.mall, title: o.title, link: o.link, image: o.image || null })),
    links: priceLinks(name), source: "네이버 쇼핑 검색 API", cached: false, error: null,
    fetchedAt: new Date().toISOString(), note: null,
  };
  await cachePut(key, out, PRICE_TTL);
  return out;
}

/** Resolve prices for a list of product names (bounded, parallel). No-op (honest fallback) when unconfigured. */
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
