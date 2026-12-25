// FactBadge — Cloudflare Worker: SSR pages + badge API (GenRank API v2 only on the server).
import snapshot from "./snapshot.json";
import libMeta from "./lib/meta.json";
import { SITE } from "./lib/config.js";
import { lookupBadge, checkFreshness } from "./lib/genrank.js";
import { snapshotPayload, emptyPayload } from "./lib/payload.js";
import { getItem, resolveInput, matchSnapshot } from "./lib/data.js";
import {
  renderHome, renderCheck, renderExtension, renderAbout, renderNotFound, renderRobots, renderSitemap,
} from "./lib/render.js";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

function html(body, status = 200) {
  return new Response(body, { status, headers: HTML_HEADERS });
}

async function sha1Hex(s) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function badgeResponse(request, payload) {
  const body = JSON.stringify(payload);
  // ETag covers only the stable part (not per-request timestamps / cache flags) so conditional requests get 304.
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
        return new Response(JSON.stringify({
          ok: true, service: "factbadge", version: SITE.apiVersion,
          edition: snapshot.meta.edition_label, week_start: snapshot.meta.week_start, week_label: snapshot.meta.week_label,
          methodology_version: snapshot.meta.methodology_version, api_version: snapshot.meta.api_version,
          counts: { ...snapshot.meta.counts, groups: snapshot.meta.groups.length },
          extension: { version: SITE.extVersion, zip: SITE.zip, bytes: libMeta.zipBytes || null },
          cache: { badge_seconds: 300, runs_seconds: 3600, etag: true, fallback_snapshot: true },
          api_key_configured: !!env.GENRANK_API_KEY,
          time: new Date().toISOString(),
        }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=60", "Access-Control-Allow-Origin": "*" } });
      }

      // ---- badge API (used by the extension popup/content script and by developers) ----
      if (rawPath === "/api/badge") {
        const raw = url.searchParams.get("q") || url.searchParams.get("url") || "";
        const resolved = resolveInput(raw);
        const { payload, cache } = await lookupBadge(env, snapshot, resolved.query, { simError });
        return badgeResponse(request, { ...payload, cache, query: resolved.query || payload.query });
      }

      const freshness = await checkFreshness(env, snapshot, simError);

      // ---- pages ----
      if (rawPath === "/") {
        return html(renderHome({ snap: snapshot, freshness, simQuery }));
      }
      if (rawPath === "/extension") {
        return html(renderExtension({ snap: snapshot, freshness, simQuery }));
      }
      if (rawPath === "/about") {
        return html(renderAbout({ snap: snapshot, freshness, simQuery }));
      }
      if (rawPath === "/check") {
        const raw = url.searchParams.get("q") || "";
        const resolved = resolveInput(raw);
        if (!resolved.query) {
          const payload = emptyPayload(snapshot, "", {
            message: resolved.fromUrl
              ? "붙여넣은 URL에서 상품·장소 이름을 찾지 못했어요. 검색창에 이름을 직접 입력해 주세요."
              : "검색어를 입력해 주세요.",
            simulated: simError, stale: simError,
            fallbackReason: simError ? "sim" : null,
          });
          return html(renderCheck({ snap: snapshot, payload, freshness, simQuery, canonical: `${SITE.base}/check`, isLive: true }));
        }
        if (!simError) {
          const found = matchSnapshot(snapshot, resolved.query);
          if (found && found.score >= 0.8) {
            return Response.redirect(new URL(`/check/${found.item.slug}`, url).toString(), 302);
          }
        }
        const { payload } = await lookupBadge(env, snapshot, resolved.query, { simError });
        return html(renderCheck({ snap: snapshot, payload, freshness, simQuery, canonical: `${SITE.base}/check?q=${encodeURIComponent(resolved.query)}`, isLive: true }));
      }
      const mCheck = rawPath.match(/^\/check\/([^/]+)$/);
      if (mCheck) {
        let slug;
        try { slug = decodeURIComponent(mCheck[1]).toLowerCase(); } catch { return html(renderNotFound(snapshot), 404); }
        const item = getItem(snapshot, slug);
        if (!item) return html(renderNotFound(snapshot), 404);
        let payload = snapshotPayload(snapshot, item, { query: item.query });
        if (simError) {
          payload = {
            ...payload, simulated: true, stale: true, fallbackReason: "sim",
            message: `GenRank API가 지금 429(요청 한도 초과)이나 503 오류를 반환하고 있어, 직전 정상 응답인 ${snapshot.meta.edition_label} 스냅샷으로 화면을 구성했어요.`,
          };
        }
        return html(renderCheck({ snap: snapshot, payload, freshness, simQuery, canonical: `${SITE.base}/check/${item.slug}` }));
      }
      return html(renderNotFound(snapshot), 404);
    } catch (err) {
      return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>잠시 오류가 났어요 | 팩트배지</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap page-wrap"><header class="page-head"><p class="eyebrow">500</p><h1>잠시 문제가 생겼어요.</h1><p class="lede">페이지를 다시 불러와 주세요.</p><p><a class="btn btn-ok" href="/">팩트배지 홈</a></p></header></main></body></html>`, 500);
    }
  },
};
