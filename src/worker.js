// 팩트쇼핑 (FACT shopping) — Cloudflare Worker: SSR pages + badge API + price API.
// Worker name / URL stay `factbadge` (https://factbadge.helpaboutflux.workers.dev).
import snapshot from "./snapshot.json";
import libMeta from "./lib/meta.json";
import { SITE, HERO_CHIPS } from "./lib/config.js";
import { lookupBadge, checkFreshness } from "./lib/genrank.js";
import { snapshotPayload, emptyPayload } from "./lib/payload.js";
import {
  getItem, resolveInput, matchSnapshot, cleanQuery, rankItems, exploreItems, dailyDuel,
  productItems, categoriesOf, checkPath, relatedChecks, looksLikeUrl, MATCH_USABLE_SCORE,
  unlistedRecommendations,
} from "./lib/data.js";
import {
  resolvePrices, lookupPrice, priceConfigured, fallbackPrice,
  PRICE_TTL, PRICE_NOT_FOUND_TTL, PRICE_PROVIDER, SERPER_ENDPOINT, SERPER_TIMEOUT_MS,
} from "./lib/price.js";
import {
  lookupReviews, reviewsConfigured, fallbackReviews, REVIEW_TTL, REVIEW_PROVIDER,
  SERPER_SEARCH_ENDPOINT, SERPER_VIDEOS_ENDPOINT, REVIEW_TIMEOUT_MS, REVIEWS_USES_IMAGES_ENDPOINT,
} from "./lib/reviews.js";
import { fetchPageMeta } from "./lib/urlmeta.js";
import { FACT_SCORE_VERSION, FACT_SCORE_TOTAL, FACT_SCORE_WEIGHTS } from "./lib/score.js";
import {
  renderHome, renderVerify, renderExplore, renderRanking, renderCheck, renderUrlUnreadable,
  renderExtension, renderAbout, renderNotFound, renderRobots, renderSitemap, renderSaved,
} from "./lib/render.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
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

// ---------- price name collectors (only product-kind items get a price slot) ----------

async function buildPrices(env, names, limit = 40) {
  try { return await resolvePrices(env, names, limit); } catch { return {}; }
}

function productNames(items) {
  return (items || []).filter((it) => it && it.kind === "product").map((it) => it.name);
}

function priceNamesHome(snap, now) {
  const duel = dailyDuel(snap, now);
  const top3 = rankItems(snap, "all").items.slice(0, 3);
  const names = productNames([duel.a, duel.b, ...top3]);
  for (const c of HERO_CHIPS) {
    const rk = rankItems(snap, c.key).items;
    if (rk.length) { names.push(rk[0].name); break; }
  }
  return [...new Set(names)];
}

function priceNamesVerify(snap, now) {
  const duel = dailyDuel(snap, now);
  const top5 = rankItems(snap, "all").items.slice(0, 5);
  return productNames([duel.a, duel.b, ...top5]);
}

function priceNamesExplore(snap, cat, sort, page, q = "") {
  const { items } = exploreItems(snap, cat, sort, page, q);
  const names = productNames(items);
  for (const c of HERO_CHIPS) {
    const rk = rankItems(snap, c.key).items;
    if (rk.length) { names.push(rk[0].name); break; }
  }
  return [...new Set(names)];
}

function priceNamesRanking(snap, cat) {
  const { items } = rankItems(snap, cat);
  return productNames(items);
}

function priceNamesCheck(snap, p) {
  const names = [];
  if (p.matched && p.kind === "product" && p.name) names.push(p.name);
  if (p.matched && p.kind === "product") for (const a of p.alternatives || []) if (a && a.name) names.push(a.name);
  for (const it of relatedChecks(snap, p, 4)) if (it.kind === "product") names.push(it.name);
  if (!p.matched && p.query) {
    // "순위에 없음" screen: price the exact query itself + the same-category top 1-3.
    names.push(p.query);
    for (const it of unlistedRecommendations(snap, p.query, 3).items || []) {
      if (it && it.kind === "product" && it.name) names.push(it.name);
    }
  }
  return names;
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

export default {
  async fetch(request, env) {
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
      if (rawPath === "/robots.txt") {
        return new Response(renderRobots(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
      }
      if (rawPath === "/sitemap.xml") {
        return new Response(renderSitemap(snapshot), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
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
          },
          api_key_configured: !!env.GENRANK_API_KEY,
          price: {
            configured: priceConfigured(env), provider: PRICE_PROVIDER, endpoint: "/api/price",
            upstream: SERPER_ENDPOINT, timeout_ms: SERPER_TIMEOUT_MS,
            cache_seconds: PRICE_TTL, cache_hours: Math.round(PRICE_TTL / 3600),
            cache: { cache_api: true, kv: !!env.PRICE_CACHE },
            fallback: "compare_link", legacy_naver_shopping_api_ended: "2026-07-31",
          },
          reviews: {
            configured: reviewsConfigured(env), provider: REVIEW_PROVIDER, endpoint: "/api/reviews",
            endpoints: { search: SERPER_SEARCH_ENDPOINT, videos: SERPER_VIDEOS_ENDPOINT },
            images_endpoint_used: REVIEWS_USES_IMAGES_ENDPOINT, timeout_ms: REVIEW_TIMEOUT_MS,
            cache_seconds: REVIEW_TTL, cache_hours: Math.round(REVIEW_TTL / 3600),
            cache: { cache_api: true, kv: !!env.PRICE_CACHE },
            fallback: "review_links",
          },
          fact_score: {
            version: FACT_SCORE_VERSION, total: FACT_SCORE_TOTAL, weights: FACT_SCORE_WEIGHTS,
            provisional_rescale: true, zero_when_no_ai_mention: true,
            surfaces: ["/check/{slug}", "/check?q=", "/ranking", "/explore", "/about"],
          },
          url_resolution: { timeout_ms: 4000, og_title: true, seller_slug_never_used: true },
          time: new Date().toISOString(),
        }, 200, { "Cache-Control": "public, max-age=0, s-maxage=60" });
      }

      // ---- price API (Serper.dev Google Shopping; 72h cache; honest fallback when unconfigured/error) ----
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
        const price = q ? await lookupPrice(env, q) : fallbackPrice("", env, { note: "가격을 조회할 상품명(q)이 비어 있어요." });
        // Matched → edge cache aligned with the 72h lookup cache (browser 5 min).
        // Unconfigured → short shared cache. API errors/timeouts → never cached.
        const cc = price.matched
          ? `public, max-age=300, s-maxage=${PRICE_TTL}, stale-while-revalidate=3600`
          : (price.error ? "no-store" : "public, max-age=60, s-maxage=300");
        return json(price, 200, { "Cache-Control": cc });
      }

      // ---- reviews API (Serper.dev /search + /videos; never /images; 72h cache; honest fallback) ----
      if (rawPath === "/api/reviews") {
        const rawQ = url.searchParams.get("q") || url.searchParams.get("name") || "";
        let q = cleanQuery(rawQ);
        if (looksLikeUrl(rawQ)) {
          const r = await resolveUrl(rawQ, simError);
          q = r.resolved.query || "";
        }
        const rev = q ? await lookupReviews(env, q) : fallbackReviews("", env, { note: "리뷰를 조회할 상품명(q)이 비어 있어요." });
        const cc = (rev.reviews.length || rev.videos.length)
          ? `public, max-age=300, s-maxage=${REVIEW_TTL}, stale-while-revalidate=3600`
          : (rev.error ? "no-store" : "public, max-age=60, s-maxage=300");
        return json(rev, 200, { "Cache-Control": cc });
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

      const now = Date.now();
      const freshness = await checkFreshness(env, snapshot, simError);

      // ---- pages ----
      if (rawPath === "/" || rawPath === "/home") {
        const prices = await buildPrices(env, priceNamesHome(snapshot, now));
        return html(renderHome({ snap: snapshot, freshness, simQuery, prices, now }));
      }
      if (rawPath === "/verify") {
        const prices = await buildPrices(env, priceNamesVerify(snapshot, now));
        return html(renderVerify({ snap: snapshot, freshness, simQuery, prices, now }));
      }
      if (rawPath === "/explore") {
        const cat = url.searchParams.get("cat") || "all";
        const sort = url.searchParams.get("sort") || "popular";
        const page = url.searchParams.get("page") || "1";
        const q = url.searchParams.get("q") || "";
        const prices = await buildPrices(env, priceNamesExplore(snapshot, cat, sort, page, q));
        return html(renderExplore({ snap: snapshot, freshness, simQuery, prices, cat, sort, page, q }));
      }
      if (rawPath === "/saved") {
        return html(renderSaved({ snap: snapshot, freshness, simQuery }));
      }
      if (rawPath === "/ranking") {
        const cat = url.searchParams.get("cat") || "all";
        const prices = await buildPrices(env, priceNamesRanking(snapshot, cat));
        return html(renderRanking({ snap: snapshot, freshness, simQuery, prices, cat }));
      }
      if (rawPath === "/extension") {
        return html(renderExtension({ snap: snapshot, freshness, simQuery }));
      }
      if (rawPath === "/about") {
        return html(renderAbout({ snap: snapshot, freshness, simQuery }));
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
        const { payload } = await lookupBadge(env, snapshot, query, { simError });
        const prices = await buildPrices(env, priceNamesCheck(snapshot, payload));
        const reviews = await lookupReviews(env, payload.matched ? payload.name : (payload.query || query)).catch(() => null);
        return html(renderCheck({
          snap: snapshot, payload, freshness, simQuery, prices, reviews,
          canonical: `${SITE.base}/check?q=${encodeURIComponent(query)}`,
        }));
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
        const prices = await buildPrices(env, priceNamesCheck(snapshot, payload));
        const reviews = await lookupReviews(env, payload.name || item.name).catch(() => null);
        return html(renderCheck({ snap: snapshot, payload, freshness, simQuery, canonical: `${SITE.base}${checkPath(item.slug)}`, prices, reviews }));
      }

      return html(renderNotFound(snapshot), 404);
    } catch (err) {
      return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>잠시 오류가 났어요 | 팩트쇼핑</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap page-wrap"><header class="page-head"><p class="eyebrow">500</p><h1>잠시 문제가 생겼어요.</h1><p class="lede">페이지를 다시 불러와 주세요.</p><p><a class="btn btn-ok" href="/">팩트쇼핑 홈</a></p></header></main></body></html>`, 500);
    }
  },
};
