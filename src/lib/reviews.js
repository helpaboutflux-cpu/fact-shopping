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
import { cleanQuery, norm } from "./data.js";
import { reviewLinks } from "./price.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
const CACHE_VERSION = "v2";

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
    reviews: [], videos: [], counts: { reviews: 0, videos: 0 },
    links, fallbackLinks: links,
    source: null, provider: REVIEW_PROVIDER,
    cached: false, cacheSource: null, cacheTtlSeconds: 0,
    error: null, httpStatus: null, retryable: false, partial: false, failed: { search: null, videos: null },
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
 * Look up real-use reviews (web search) and review videos for a product name.
 * Uses ONLY /search and /videos (never /images). Never throws; falls back to 3 review links.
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
  const [sr, vr] = await Promise.all([
    postSerper(SERPER_SEARCH_ENDPOINT, apiKey, { q: reviewQuery(name), gl: "kr", hl: "ko", num: REVIEW_SEARCH_NUM }, timeoutMs),
    postSerper(SERPER_VIDEOS_ENDPOINT, apiKey, { q: videoQuery(name), gl: "kr", hl: "ko", num: REVIEW_VIDEO_NUM }, timeoutMs),
  ]);

  if (!sr.ok && !vr.ok) {
    const primary = sr.error === "timeout" || vr.error === "timeout" ? "timeout" : sr.error;
    const status = sr.status || vr.status || 0;
    return {
      ...fallbackReviews(name, env),
      error: primary, httpStatus: status || null,
      retryable: primary === "timeout" || primary === "network" || status === 429 || status >= 500,
      failed: { search: sr.error, videos: vr.error },
      note: errorNote(primary, status),
    };
  }

  const reviews = sr.ok ? normalizeOrganic(sr.data.organic) : [];
  const videos = vr.ok ? normalizeVideos(vr.data.videos) : [];
  const ttl = (reviews.length || videos.length) ? REVIEW_TTL : REVIEW_NOT_FOUND_TTL;
  const out = {
    ok: true, configured: true, query: name,
    reviews, videos, counts: { reviews: reviews.length, videos: videos.length },
    links: reviewLinks(name), fallbackLinks: reviewLinks(name),
    source: "Serper.dev Google Search/Videos", provider: REVIEW_PROVIDER,
    cached: false, cacheSource: null, error: null, httpStatus: null,
    retryable: false, partial: !sr.ok || !vr.ok,
    failed: { search: sr.ok ? null : sr.error, videos: vr.ok ? null : vr.error },
    fetchedAt: new Date().toISOString(), note: null,
    cacheTtlSeconds: ttl,
  };
  await writeCache(env, name, out, ttl);
  return out;
}
