// Safe og:title / <title> lookup for pasted shopping links.
// Short timeout (4s), browser-like UA, allow-listed hosts only (enforced by caller), never guesses from URL slugs.

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CACHE_ORIGIN = "https://cache.factshop.internal";
const META_TTL = 300;
const FAIL_TTL = 120;
const MAX_BYTES = 180000;
const TIMEOUT_MS = 4000;

const BLOCK_TITLE = /(?:잠시만요|잠시\s*후|접속\s*대기|자동\s*입력\s*방지|로봇이\s*아닙니다|보안\s*확인|보안\s*문자|Access\s*Denied|Forbidden|Just\s*a\s*moment|Attention\s*Required|Captcha|CAPTCHA|시스템\s*오류|에러페이지|404\s*Not\s*Found|페이지를\s*찾을\s*수|요청하신\s*페이지|서비스\s*점검|일시적인\s*오류|Too\s*Many\s*Requests|429\s*Too|NAVER\s*로그인|네이버\s*로그인|간편\s*로그인|본인\s*인증|성인\s*인증|N\s*Pay\s*로그인)/i;
const LOGIN_ONLY = /^(?:(?:NAVER|네이버|쿠팡|11번가|G마켓|옥션|SSG\.?COM|마켓컬리|컬리|무신사|올리브영|다나와|롯데온|위메프|티몬|CJ온스타일)\s*)?(?:로그인|간편\s*로그인|본인\s*인증|성인\s*인증|N\s*Pay)$/i;
const GENERIC_ONLY = /^(?:NAVER|네이버\s*)?(?:스마트스토어|쇼핑|쿠팡!?|11번가|G마켓|옥션|SSG\.?COM|마켓컬리|컬리|무신사|올리브영|다나와(?:\s*가격비교)?|롯데온|위메프|티몬|CJ온스타일|고객센터|메인|홈)$/i;

const SITE_TAIL = /\s*[:|/\-–—]\s*(?:네이버\s*스마트스토어|스마트스토어|네이버\s*쇼핑|네이버\s*지도|네이버|카카오맵|쿠팡!?|11번가|G마켓|옥션|SSG\.?COM|마켓컬리|컬리|무신사|올리브영|다나와(?:\s*가격비교)?|롯데온|위메프|티몬|CJ온스타일|N쇼핑).*$/i;

export function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ""; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)); } catch { return ""; } })
    .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

export function extractTitleFromHtml(html) {
  const s = String(html || "");
  const metas = s.match(/<meta\b[^>]*>/gi) || [];
  const metaContent = (tag) => {
    const m = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    return m ? decodeEntities(m[1] ?? m[2] ?? "").replace(/\s+/g, " ").trim() : "";
  };
  for (const tag of metas) {
    if (!/\b(?:property|name)\s*=\s*["']og:title["']/i.test(tag)) continue;
    const t = metaContent(tag);
    if (t) return { title: t, source: "og:title" };
  }
  for (const tag of metas) {
    if (!/\b(?:property|name)\s*=\s*["'](?:twitter:title|title)["']/i.test(tag)) continue;
    const t = metaContent(tag);
    if (t) return { title: t, source: "meta" };
  }
  const tm = s.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (tm) {
    const t = decodeEntities(tm[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (t) return { title: t, source: "title" };
  }
  return { title: "", source: null };
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function cleanPageTitle(raw, { host = "", seller = "" } = {}) {
  let t = String(raw || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  t = t.replace(SITE_TAIL, "").trim();
  if (/smartstore\.naver\.com|brand\.naver\.com/i.test(host)) {
    if (seller) t = t.replace(new RegExp(`\\s*[:|\\-]\\s*${escapeRe(seller)}\\s*$`, "i"), "").trim();
    t = t.replace(/\s+:\s+[^:]{1,24}$/, "").trim();
  }
  t = t.replace(/^\s*\[[^\]]{1,30}\]\s*/, "").trim();
  t = t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (t.length > 140) t = t.slice(0, 140).trim();
  return t;
}

export function judgeTitle(rawTitle, host, seller) {
  const raw = String(rawTitle || "").replace(/\s+/g, " ").trim();
  if (!raw) return { ok: false, reason: "no-title" };
  if (LOGIN_ONLY.test(raw)) return { ok: false, reason: "login", rawTitle: raw.slice(0, 120) };
  if (BLOCK_TITLE.test(raw)) return { ok: false, reason: "blocked", rawTitle: raw.slice(0, 120) };
  const title = cleanPageTitle(raw, { host, seller });
  if (!title || title.length < 2 || GENERIC_ONLY.test(title)) return { ok: false, reason: "no-title", rawTitle: raw.slice(0, 120) };
  if (LOGIN_ONLY.test(title)) return { ok: false, reason: "login", rawTitle: raw.slice(0, 120) };
  if (BLOCK_TITLE.test(title)) return { ok: false, reason: "blocked", rawTitle: raw.slice(0, 120) };
  return { ok: true, title, rawTitle: raw.slice(0, 160) };
}

export function sellerFromUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^\/([^/]+)\/products\//i);
    if (!m) return "";
    const seg = decodeURIComponent(m[1]).toLowerCase();
    if (["vp", "np", "brand", "m", "shop", "app", "catalog", "goods"].includes(seg)) return "";
    return m[1];
  } catch { return ""; }
}

async function readLimited(res, maxBytes) {
  if (!res.body) {
    const t = await res.text();
    return t.slice(0, maxBytes);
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
 * Fetch a shopping page and extract its product title.
 * Returns { ok, title, rawTitle, source, status, reason, cached, finalUrl }.
 * Never throws.
 */
export async function fetchPageMeta(url, { timeoutMs = TIMEOUT_MS } = {}) {
  const key = new Request(`${CACHE_ORIGIN}/urlmeta/v1/${encodeURIComponent(url)}`);
  const cached = await cacheGet(key);
  if (cached) return { ...cached, cached: true };

  let host = "";
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return { ok: false, reason: "invalid", status: 0, cached: false }; }
  const seller = sellerFromUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": BROWSER_UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        "Cache-Control": "no-cache",
        "Upgrade-Insecure-Requests": "1",
      },
      cf: { cacheTtl: 180, cacheEverything: true },
    });
  } catch (err) {
    clearTimeout(timer);
    const reason = err && err.name === "AbortError" ? "timeout" : "network";
    const out = { ok: false, reason, status: 0, cached: false };
    await cachePut(key, out, FAIL_TTL);
    return out;
  }
  clearTimeout(timer);

  const status = res.status;
  const finalUrl = res.url || url;
  const fail = async (reason, extra = {}) => {
    const out = { ok: false, reason, status, finalUrl, cached: false, ...extra };
    await cachePut(key, out, FAIL_TTL);
    return out;
  };
  if (!res.ok) {
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return fail(status === 403 ? "blocked" : status === 429 ? "rate-limited" : "http", { httpStatus: status });
  }
  const ct = res.headers.get("content-type") || "";
  if (ct && !/text\/html|application\/xhtml/i.test(ct)) {
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return fail("content-type");
  }
  let html = "";
  try { html = await readLimited(res, MAX_BYTES); } catch { return fail("read"); }
  const { title: rawTitle, source } = extractTitleFromHtml(html);
  const judged = judgeTitle(rawTitle, host, seller);
  if (!judged.ok) return fail(judged.reason, judged.rawTitle ? { rawTitle: judged.rawTitle } : {});
  const out = { ok: true, title: judged.title, rawTitle: judged.rawTitle || judged.title, source, status, finalUrl, cached: false };
  await cachePut(key, out, META_TTL);
  return out;
}
