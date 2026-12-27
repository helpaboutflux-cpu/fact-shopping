// v5.4: 유튜브 oEmbed · 네이버 블로그 og:title 메타 조회 (무료 · API 키 불필요 · 비용 0원).
//  - 유튜브: https://www.youtube.com/oembed?url=<encoded>&format=json → 영상 제목 + 채널명 (타임아웃 4.5초)
//  - 네이버 블로그: https://m.blog.naver.com/<id>/<logNo> 를 fetch → og:title/<title> (타임아웃 5초)
//  - SSRF 방어: 허용 호스트만 fetch, 리다이렉트도 같은 네이버 블로그 호스트만 최대 2회 추적, 내부 IP·포트 거부.
//  - 결과는 Cache API 에 캐시(성공 6시간 · 실패 2분)하고, 실패하면 지어내지 않고 이유를 돌려줍니다.

import {
  parseYouTubeUrl, parseNaverBlogUrl, isAllowedLinkFetchUrl, isAllowedBlogFetchUrl,
  buildYouTubeOembedUrl, buildNaverBlogMobileUrl, cleanLinkTitle,
} from "./linkurl.js";
import { extractTitleFromHtml } from "./urlmeta.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
const CACHE_VERSION = "v2";
const META_TTL = 6 * 3600;      // 성공 메타 6시간 캐시
const FAIL_TTL = 120;           // 실패 2분 캐시
const YT_TIMEOUT_MS = 4500;
const BLOG_TIMEOUT_MS = 5000;
const MAX_BYTES = 180000;

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BLOCKED_TITLE_RE = /(?:잠시만요|접속\s*대기|자동\s*입력\s*방지|로봇이\s*아닙니다|보안\s*확인|Access\s*Denied|Forbidden|Just\s*a\s*moment|Attention\s*Required|Captcha|CAPTCHA|시스템\s*오류|에러페이지|404\s*Not\s*Found|페이지를\s*찾을\s*수|서비스\s*점검|일시적인\s*오류|Too\s*Many\s*Requests|요청이\s*많|비정상적인\s*접근)/i;
const LOGIN_TITLE_RE = /^(?:NAVER|네이버|N\s*pay)?\s*(?:로그인|간편\s*로그인|본인\s*인증|성인\s*인증)$/i;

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

async function readLimited(res, maxBytes) {
  if (!res.body) {
    const t = await res.text();
    return String(t || "").slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length) { chunks.push(value); total += value.length; }
    }
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }
  const buf = new Uint8Array(Math.min(total, maxBytes));
  let off = 0;
  for (const c of chunks) {
    const n = Math.min(c.length, buf.length - off);
    buf.set(c.subarray(0, n), off);
    off += n;
    if (off >= buf.length) break;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

function failOut(service, reason, extra = {}) {
  return { ok: false, service, reason, status: 0, cached: false, ...extra };
}

/** 네이버 블로그 제목 꼬리 정리 — "제목 : 네이버 블로그" / "제목 - 네이버 포스트" 등. */
export function cleanBlogTitle(raw) {
  let t = String(raw || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  t = t.replace(/\s*[:|/\-–—]\s*네이버\s*(?:블로그|포스트|Blog)\s*$/i, "").trim();
  t = t.replace(/^\s*네이버\s*블로그\s*[:|\-–—]\s*/i, "").trim();
  t = t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (t.length > 160) t = t.slice(0, 160).trim();
  return t;
}

/**
 * 유튜브 oEmbed 메타 조회. 입력은 URL 문자열 또는 extractFromUrl 결과({ service:"youtube", videoId }).
 * 반환: { ok, service:"youtube", videoId, title, channel, authorName, thumbnailUrl, canonicalUrl, source, status, reason, cached }
 */
export async function fetchYouTubeMeta(input, { timeoutMs = YT_TIMEOUT_MS } = {}) {
  let videoId = "";
  let videoKind = "watch";
  if (typeof input === "string") {
    const p = parseYouTubeUrl(input);
    if (p) { videoId = p.videoId; videoKind = p.videoKind; }
  } else if (input && typeof input === "object" && input.service === "youtube") {
    videoId = String(input.videoId || "");
    if (typeof input.videoKind === "string" && /^(?:watch|shorts|embed|live|short)$/.test(input.videoKind)) videoKind = input.videoKind;
  }
  const oembedUrl = buildYouTubeOembedUrl(videoId);
  if (!oembedUrl) return failOut("youtube", "invalid");
  if (!isAllowedLinkFetchUrl(oembedUrl)) return failOut("youtube", "blocked");
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const key = new Request(`${CACHE_ORIGIN}/linkmeta/${CACHE_VERSION}/youtube/${videoId}`);
  const cached = await cacheGet(key);
  if (cached) return { ...cached, cached: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(oembedUrl, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "Accept": "application/json", "User-Agent": BROWSER_UA, "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8" },
      cf: { cacheTtl: 1800, cacheEverything: true },
    });
  } catch (err) {
    clearTimeout(timer);
    const reason = err && err.name === "AbortError" ? "timeout" : "network";
    const out = failOut("youtube", reason);
    await cachePut(key, out, FAIL_TTL);
    return out;
  }
  clearTimeout(timer);

  const status = res.status;
  const fail = async (reason, extra = {}) => {
    try { await res.body?.cancel(); } catch { /* ignore */ }
    const out = failOut("youtube", reason, { status, ...extra });
    await cachePut(key, out, FAIL_TTL);
    return out;
  };
  if (status >= 300 && status < 400) return fail("redirect");
  if (!res.ok) return fail(status === 400 || status === 404 ? "not-found" : status === 429 ? "rate-limited" : "http");
  const ct = res.headers.get("content-type") || "";
  if (ct && !/json/i.test(ct)) return fail("content-type");
  let data;
  try { data = JSON.parse(await readLimited(res, 40000)); } catch { return fail("parse"); }
  const title = String((data && data.title) || "").replace(/\s+/g, " ").trim().slice(0, 180);
  if (!title) return fail("no-title");
  const author = String((data && data.author_name) || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const authorUrl = typeof data.author_url === "string" && /^https:\/\/www\.youtube\.com\//.test(data.author_url) ? data.author_url.slice(0, 200) : null;
  const thumbnailUrl = typeof data.thumbnail_url === "string" && /^https:\/\/i\.ytimg\.com\//.test(data.thumbnail_url) ? data.thumbnail_url.slice(0, 240) : null;
  const out = {
    ok: true, service: "youtube", videoId, videoKind, title, rawTitle: title, channel: author, authorName: author, authorUrl, thumbnailUrl,
    canonicalUrl, source: "oembed", oembedUrl, status, cached: false,
  };
  await cachePut(key, out, META_TTL);
  return out;
}

/**
 * 네이버 블로그 포스팅 제목 조회. blog.naver.com/<id>/<logNo> 는 https://m.blog.naver.com/<id>/<logNo> 로 바꿔 fetch 합니다.
 * 반환: { ok, service:"blog", blogId, logNo, title, rawTitle, source, canonicalUrl, fetchUrl, status, reason, cached }
 */
export async function fetchNaverBlogMeta(input, { timeoutMs = BLOG_TIMEOUT_MS } = {}) {
  let blogId = "";
  let logNo = "";
  if (typeof input === "string") {
    const p = parseNaverBlogUrl(input);
    if (p) { blogId = p.blogId; logNo = p.logNo; }
  } else if (input && typeof input === "object" && input.service === "blog") {
    blogId = String(input.blogId || "");
    logNo = String(input.logNo || "");
  }
  const fetchUrl = buildNaverBlogMobileUrl(blogId, logNo);
  if (!fetchUrl || !isAllowedBlogFetchUrl(fetchUrl)) return failOut("blog", "invalid");
  const canonicalUrl = `https://blog.naver.com/${blogId}/${logNo}`;
  const key = new Request(`${CACHE_ORIGIN}/linkmeta/${CACHE_VERSION}/blog/${blogId}/${logNo}`);
  const cached = await cacheGet(key);
  if (cached) return { ...cached, cached: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res = null;
  let current = fetchUrl;
  try {
    // 리다이렉트는 같은 네이버 블로그 호스트로만 최대 2회 따라갑니다(수동 추적 → 매 홉 호스트 검증).
    for (let hop = 0; hop <= 2; hop++) {
      if (!isAllowedBlogFetchUrl(current)) { clearTimeout(timer); const out = failOut("blog", "blocked"); await cachePut(key, out, FAIL_TTL); return out; }
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": BROWSER_UA,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8",
          "Cache-Control": "no-cache",
          "Referer": "https://blog.naver.com/",
        },
        cf: { cacheTtl: 600, cacheEverything: true },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        try { await res.body?.cancel(); } catch { /* ignore */ }
        if (!loc) { res = null; break; }
        let next = null;
        try { next = new URL(loc, current).toString(); } catch { next = null; }
        if (!next || !isAllowedBlogFetchUrl(next)) {
          clearTimeout(timer);
          const out = failOut("blog", "redirect", { status: res.status });
          await cachePut(key, out, FAIL_TTL);
          return out;
        }
        current = next;
        res = null;
        continue;
      }
      break;
    }
  } catch (err) {
    clearTimeout(timer);
    const reason = err && err.name === "AbortError" ? "timeout" : "network";
    const out = failOut("blog", reason);
    await cachePut(key, out, FAIL_TTL);
    return out;
  }
  clearTimeout(timer);
  if (!res) {
    const out = failOut("blog", "redirect");
    await cachePut(key, out, FAIL_TTL);
    return out;
  }

  const status = res.status;
  const fail = async (reason, extra = {}) => {
    try { await res.body?.cancel(); } catch { /* ignore */ }
    const out = failOut("blog", reason, { status, ...extra });
    await cachePut(key, out, FAIL_TTL);
    return out;
  };
  if (!res.ok) return fail(status === 403 ? "blocked" : status === 404 ? "not-found" : status === 429 ? "rate-limited" : "http");
  const ct = res.headers.get("content-type") || "";
  if (ct && !/text\/html|application\/xhtml/i.test(ct)) return fail("content-type");
  let html = "";
  try { html = await readLimited(res, MAX_BYTES); } catch { return fail("read"); }
  const extracted = extractTitleFromHtml(html);
  const rawTitle = String(extracted.title || "").replace(/\s+/g, " ").trim();
  const title = cleanBlogTitle(rawTitle);
  if (!title || title.length < 2 || /^(?:네이버\s*블로그|blog|네이버)$/i.test(title)) return fail("no-title", rawTitle ? { rawTitle: rawTitle.slice(0, 120) } : {});
  if (LOGIN_TITLE_RE.test(title)) return fail("login", { rawTitle: rawTitle.slice(0, 120) });
  if (BLOCKED_TITLE_RE.test(title)) return fail("blocked", { rawTitle: rawTitle.slice(0, 120) });
  const out = {
    ok: true, service: "blog", blogId, logNo, title, rawTitle: title.slice(0, 180), source: extracted.source || "title",
    canonicalUrl, fetchUrl: current, finalUrl: res.url || current, status, cached: false,
  };
  await cachePut(key, out, META_TTL);
  return out;
}

/** resolved(extractFromUrl 결과)의 service 에 맞는 메타를 조회합니다. */
export async function fetchLinkMeta(resolved, opts = {}) {
  if (!resolved || !resolved.service) return null;
  if (resolved.service === "youtube") return fetchYouTubeMeta(resolved, opts);
  if (resolved.service === "blog") return fetchNaverBlogMeta(resolved, opts);
  return null;
}

// 테스트·진단용 (제목만 정리)
export { cleanLinkTitle };
