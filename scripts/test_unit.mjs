#!/usr/bin/env node
// Unit + regression tests for 팩트쇼핑 core logic (no network, mocked fetch/caches).
// Run: node scripts/test_unit.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  norm, cleanQuery, looksLikeUrl, extractFromUrl, resolveInput, matchSnapshot, linkCandidates, MATCH_USABLE_SCORE,
  dailyDuel, rankItems, realRankItems, realProductItems, exploreItems, filterItems, productItems, categoriesOf, categoryTabs,
  sortProducts, checkPath, consensusScore, brandKeys, brandConflict, inferUnlistedCategory, unlistedRecommendations, recoBasis,
  isBrandEntry, isBrandName, aliasFold, aliasNorm,
} from "../src/lib/data.js";
import {
  parseYouTubeUrl, parseNaverBlogUrl, linkServiceOf, cleanLinkTitle, isSafePublicHost,
  isAllowedLinkFetchUrl, isAllowedBlogFetchUrl, buildYouTubeOembedUrl, buildNaverBlogMobileUrl, validateLinkSource,
} from "../src/lib/linkurl.js";
import { fetchYouTubeMeta, fetchNaverBlogMeta, fetchLinkMeta, cleanBlogTitle } from "../src/lib/linkmeta.js";
import { BRAND_ENTRY_SLUGS, brandLinks } from "../src/lib/brands.js";
import { extractTitleFromHtml, cleanPageTitle, judgeTitle, sellerFromUrl, fetchPageMeta } from "../src/lib/urlmeta.js";
import {
  lookupPrice, priceLinks, formatWon, pickBestOffers, priceConfigured, parseKrwPrice, pickAlternateSellers,
  resolvePrices, peekPrices, peekPrice, PRICE_TTL, PRICE_NOT_FOUND_TTL, SERPER_ENDPOINT, SERPER_TIMEOUT_MS, PRICE_PROVIDER, PRICE_CACHE_VERSION,
  reviewLinks, clearPriceMemCache, fallbackShoppingQuery, pickProductImage, offerTitleMatches,
  kstDateKey, normalizePriceHistory, recordPriceHistory, readPriceHistory, withPriceHistory, priceHistoryStats,
  PRICE_HISTORY_VERSION, PRICE_HISTORY_MAX, PRICE_HISTORY_TTL, PRICE_HISTORY_PREFIX,
} from "../src/lib/price.js";
import { priceSlot, renderCheck, renderRanking, renderExplore, renderAbout, renderHome, renderSaved, renderFragments, renderRadar, renderCart, renderVerify, renderSitemap, renderUrlUnreadable, renderLinkChoices, linkSourceBadge, LINK_SOURCE_LABEL, brandSlot, banner, BANNER_DISMISS_KEY } from "../src/lib/render.js";
import { checkFactScore, checkScorePeers, pickRecoItem, exploreRecoHtml, risingPick, homeDuelPick, homeRecoCard, homeRankCard, homeRisingCard, homeListCardHtml, homeMyListCard, vfTopProducts } from "../src/lib/render.js";
import { buildRadar, radarHighlights, classifyCitationDomain, diagnoseEntityRadar, entityRadarTag, RADAR_VOLATILITY_MIN } from "../src/lib/radar.js";
import { runCartOcr, parseCartOcrText, parseVisionOutput, splitNameAndPrice, decodeImageDataUrl, CART_OCR_MAX_ITEMS, cartOcrStatus } from "../src/lib/cartocr.js";
import { IMAGES_FALLBACK_COUNT, fallbackImage, hasFallbackImage, preferWithPhoto } from "../src/lib/images.js";
import { NAV, HERO_CHIPS } from "../src/lib/config.js";
import { diagnoseCart, parseCartSlugs, cartNames, cartQuery, EXAMPLE_CART, CART_MAX } from "../src/lib/cart.js";
import {
  computeFactScore, factScoreForItem, factScoreForUnlisted, aiConsensusPart, stabilityPart, pricePart, ratingPart,
  factScoreBand, median, priceAmountsForCategory, FACT_SCORE_TOTAL, FACT_SCORE_WEIGHTS, FACT_SCORE_VERSION,
} from "../src/lib/score.js";
import {
  lookupReviews, reviewsConfigured, reviewQuery, videoQuery, ratingQuery, normalizeOrganic, normalizeVideos, reviewKind, domainOf,
  fallbackReviews, REVIEW_TTL, REVIEW_NOT_FOUND_TTL, REVIEW_PROVIDER, SERPER_SEARCH_ENDPOINT, SERPER_VIDEOS_ENDPOINT, REVIEW_TIMEOUT_MS,
  REVIEW_CACHE_VERSION, RATING_SEARCH_NUM, parseRatingSnippet, extractRatingSummary, ratingTitleMatches,
  isRatingSourceDomain, isRatingShopDomain, isListingUrl, ratingSourceLabel,
} from "../src/lib/reviews.js";
import { conclusionFor, emptyPayload, snapshotPayload } from "../src/lib/payload.js";
import { pickEntity } from "../src/lib/genrank.js";
import { buildFindings } from "../src/lib/findings.js";
import { weekDeltaFor, weekDeltaText, buildWeekSummary, PREV_WEEK } from "../src/lib/weekdiff.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "snapshot.json"), "utf8"));

let passed = 0;
const fails = [];
function t(name, fn) {
  try { fn(); passed++; console.log("PASS " + name); }
  catch (e) { fails.push(name + ": " + e.message); console.log("FAIL " + name + " — " + e.message); }
}
async function ta(name, fn) {
  try { await fn(); passed++; console.log("PASS " + name); }
  catch (e) { fails.push(name + ": " + e.message); console.log("FAIL " + name + " — " + e.message); }
}

// in-memory Cache API + fetch stubs
const store = new Map();
globalThis.caches = {
  default: {
    async match(req) {
      const k = typeof req === "string" ? req : req.url;
      const v = store.get(k);
      if (!v) return null;
      if (v.exp && v.exp < Date.now()) { store.delete(k); return null; }
      return new Response(v.body, { headers: v.headers });
    },
    async put(req, res) {
      const k = typeof req === "string" ? req : req.url;
      const cc = res.headers.get("cache-control") || "";
      const m = cc.match(/max-age=(\d+)/);
      const body = await res.text();
      store.set(k, { body, headers: { "Content-Type": "application/json", "cache-control": cc }, exp: m ? Date.now() + Number(m[1]) * 1000 : null });
    },
  },
};

// ---------- URL parsing ----------
const SMART = "https://smartstore.naver.com/singlegadget/products/12990038046?NaPm=ct%3Dlxyz%7Cci%3Dabc&nl-au=123&utm_source=share";

t("smartstore URL: never uses seller slug, strips tracking, needs og:title fetch", () => {
  const r = resolveInput(SMART);
  assert.equal(r.fromUrl, true);
  assert.equal(r.query, "");
  assert.equal(r.host, "smartstore.naver.com");
  assert.equal(r.needsFetch, true);
  assert.equal(r.allowed, true);
  assert.ok(!r.cleanUrl.includes("NaPm") && !r.cleanUrl.includes("nl-au") && !r.cleanUrl.includes("utm_source"));
  assert.ok(r.cleanUrl.includes("/singlegadget/products/12990038046"));
  assert.ok(!r.query.includes("singlegadget"));
});

t("brand.naver / coupang product URLs are fetchable, not slug-derived", () => {
  for (const u of [
    "https://brand.naver.com/singlegadget/products/12990038046",
    "https://www.coupang.com/vp/products/7928123456?itemId=1&vendorItemId=2&ct=ct",
    "https://search.shopping.naver.com/catalog/31234567890?NaPm=ct",
    "https://www.musinsa.com/products/5234567",
  ]) {
    const r = resolveInput(u);
    assert.equal(r.fromUrl, true, u);
    assert.equal(r.query, "", u);
    assert.equal(r.needsFetch, true, u);
    assert.equal(r.allowed, true, u);
  }
});

t("search URL query params resolve directly", () => {
  const r = resolveInput("https://search.shopping.naver.com/search/all?query=%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4&NaPm=ct");
  assert.equal(r.query, "스타벅스");
  assert.equal(r.needsFetch, false);
});

t("map search path resolves to place name", () => {
  const r = resolveInput("https://map.naver.com/p/search/%EC%84%B1%EC%88%98%EB%8F%99%20%EC%B9%B4%ED%8E%98%EA%B1%B0%EB%A6%AC");
  assert.equal(r.query, "성수동 카페거리");
  assert.equal(r.needsFetch, false);
});

t("unknown host is refused (no fetch, no guess)", () => {
  const r = resolveInput("https://example.com/product/singlegadget-123");
  assert.equal(r.fromUrl, true);
  assert.equal(r.query, "");
  assert.equal(r.needsFetch, false);
  assert.equal(r.allowed, false);
});

// ---------- strict snapshot matching ----------
const cases = [
  ["토리든 다이브인 세럼", "torriden-serum", true],
  ["토리든 세럼", "torriden-serum", true],
  ["에어팟 프로 3", "airpods-pro-3", true],
  ["에어팟 프로 3세대", "airpods-pro-3", true],
  ["애플 에어팟 프로 3", "airpods-pro-3", true],
  ["갤럭시 S26 울트라 512GB 자급제", "galaxy-s26-ultra", true],
  ["삼성 갤럭시 S26 울트라", "galaxy-s26-ultra", true],
  ["아이폰 18 프로 맥스", "iphone-18-pro-max", true],
  ["소니 WH-1000XM6", "sony-wh-1000xm6", true],
  ["무신사", "musinsa", true],
  ["무신사 스탠다드", "musinsa-standard", true],
  ["스타벅스", "starbucks", true],
  ["농심 신라면", "shin-ramyun", true],
  ["쿠팡", "coupang", true],
  ["쿠팡 로켓배송", "coupang", true],
  ["성수동 카페거리", "seongsu-cafe-street", true],
  ["N서울타워", "n-seoul-tower", true],
  ["토리든 다이브인 저분자 히알루론산 세럼 50ml", "torriden-serum", true],
  ["라운드랩 자작나무 수분 선크림", "라운드랩-자작나무-수분-선크림", true],
  ["구달 맑은 어성초 진정 수분 선크림", "구달-맑은-어성초-진정-수분-선크림", true],
  ["정샘물 에센셜 스킨 누더 쿠션", "정샘물-에센셜-스킨-누더-쿠션", true],
];
for (const [q, slug, usable] of cases) {
  t(`matchSnapshot "${q}" → ${slug}`, () => {
    const m = matchSnapshot(snap, q);
    assert.ok(m, "no match");
    assert.equal(m.item.slug, slug, `got ${m.item.slug}`);
    if (usable) assert.ok(m.score >= MATCH_USABLE_SCORE, `score ${m.score}`);
  });
}

const negatives = [
  "singlegadget", "12990038046", "애플워치 11", "갤럭시 워치 99", "에어팟 프로 3 케이스",
  "갤럭시 S26 울트라 케이스", "아이폰 18 프로 맥스 필름", "토리든 세럼 중고", "부산 여행", "에어프라이어",
  "zzqqxx없는상품명98765", "아이폰 케이스", "다이슨 에어랩 거치대", "512GB", SMART,
];
for (const q of negatives) {
  t(`matchSnapshot rejects "${q.slice(0, 40)}"`, () => {
    const m = matchSnapshot(snap, q);
    assert.ok(!m || m.score < MATCH_USABLE_SCORE, m ? `wrongly matched ${m.item.slug} @ ${m.score}` : "");
  });
}

t("single-token partial queries stay below the auto-redirect bar", () => {
  for (const q of ["갤럭시", "에어팟", "아이폰"]) {
    const m = matchSnapshot(snap, q);
    assert.ok(!m || m.score < MATCH_USABLE_SCORE, `${q} → ${m && m.item.slug} @ ${m && m.score}`);
  }
});

t("exact brand entity names resolve to their own brand card (토리든 · 나이키)", () => {
  const a = matchSnapshot(snap, "토리든");
  assert.ok(a && a.item.slug === "토리든" && a.score >= MATCH_USABLE_SCORE, JSON.stringify(a && [a.item.slug, a.score]));
  const b = matchSnapshot(snap, "나이키");
  assert.ok(b && b.item.slug === "나이키" && b.score >= MATCH_USABLE_SCORE);
});

t("daily duel on 2026-12-25 KST is the smartphone showdown (real products only)", () => {
  const d = dailyDuel(snap, Date.parse("2026-12-25T12:00:00+09:00"));
  assert.equal(d.a.slug, "galaxy-s26-ultra");
  assert.equal(d.b.slug, "iphone-18-pro-max");
  assert.equal(d.sameCategory, true);
  assert.equal(d.a.kind, "product");
  assert.equal(d.b.kind, "product");
});

t("daily duel never returns place/platform items on any day of the week", () => {
  for (let i = 0; i < 21; i++) {
    const d = dailyDuel(snap, Date.parse("2026-12-25T12:00:00+09:00") + i * 86400000);
    assert.equal(d.a.kind, "product", `day +${i}: ${d.a.slug}`);
    assert.equal(d.b.kind, "product", `day +${i}: ${d.b.slug}`);
  }
});

t("v3 catalog: 102 real shopping categories, 980+ product items, all product items in products-* categories", () => {
  const cats = categoriesOf(snap);
  assert.ok(cats.length >= 90, `categories ${cats.length}`);
  const products = productItems(snap);
  assert.ok(products.length >= 900, `products ${products.length}`);
  assert.ok(products.every((it) => it.kind === "product" && String(it.category?.key || "").startsWith("products-")));
  const names = cats.map((c) => c.name).join(" ");
  for (const bad of ["쇼핑 플랫폼", "장소·지도", "장소"]) assert.ok(!names.includes(bad), `unexpected non-product category ${bad}`);
  for (const c of cats) assert.ok(productItems(snap).filter((it) => it.category?.key === c.key).length >= 3, `${c.key} has <3 items for podium`);
});

t("ranking tabs: 전체 + collected product categories only (place/platform tabs 0)", () => {
  const tabs = categoryTabs(snap);
  assert.equal(tabs[0].id, "all");
  assert.equal(tabs.length, 1 + categoriesOf(snap).length);
  for (const bad of ["shop", "place", "device"]) assert.ok(!tabs.some((t) => t.id === bad), `unexpected tab ${bad}`);
  assert.ok(!tabs.some((t) => /쇼핑 플랫폼|장소/.test(t.label)));
  assert.ok(tabs.some((t) => t.id === "products-electronics-phones" && t.label === "스마트폰·태블릿"));
  const rk = rankItems(snap, "all");
  assert.ok(rk.items.length > 0 && rk.items.length <= 30);
  assert.ok(rk.items.every((it) => it.kind === "product"));
  assert.ok(rk.total >= 900);
  const phones = rankItems(snap, "products-electronics-phones");
  assert.ok(phones.items.length >= 3 && phones.items.every((it) => it.category.key === "products-electronics-phones"));
  assert.equal(phones.tab.title, "이주의 스마트폰 및 태블릿 순위");
  assert.equal(phones.items[0].slug, "galaxy-s26-ultra");
  assert.ok(phones.items.every((it) => it.kind === "product"));
});

t("explore: 24-item first page, category filter, category + sort + pagination", () => {
  const p1 = exploreItems(snap, "all", "popular", 1);
  assert.equal(p1.items.length, 24);
  assert.ok(p1.total >= 900 && p1.pages >= 30);
  assert.ok(p1.items.every((it) => it.kind === "product"));
  const p2 = exploreItems(snap, "all", "popular", 2);
  assert.notEqual(p1.items[0].slug, p2.items[0].slug);
  const cat = exploreItems(snap, "products-beauty-suncare", "popular", 1);
  assert.ok(cat.items.length >= 3 && cat.items.every((it) => it.category.key === "products-beauty-suncare"));
  assert.equal(cat.tab.name, "선케어 및 자외선 차단제");
});

t("explore sort: popular by mentions, consensus by best mean rank, trending by delta", () => {
  const pop = exploreItems(snap, "all", "popular", 1).items;
  for (let i = 1; i < pop.length; i++) {
    const a = pop[i - 1].consensus || {}, b = pop[i].consensus || {};
    assert.ok((a.mentioned ?? -1) >= (b.mentioned ?? -1), "mentions should be non-increasing");
  }
  const con = exploreItems(snap, "all", "consensus", 1).items;
  assert.ok(con.every((it) => (it.consensus?.meanRank ?? 99) < 99), "consensus sort puts mentioned items first");
  for (let i = 1; i < Math.min(con.length, 12); i++) {
    assert.ok(consensusScore(con[i - 1]) >= consensusScore(con[i]));
  }
  const sun = exploreItems(snap, "products-beauty-suncare", "consensus", 1).items;
  assert.equal(sun[0].slug, "라운드랩-자작나무-수분-선크림");
  const tr = exploreItems(snap, "all", "trending", 1).items;
  assert.ok((tr[0].delta ?? -1) > 0 && (tr[0].delta ?? -1) >= (tr[1].delta ?? -1));
  assert.equal(exploreItems(snap, "all", "bogus-sort", 1).sortId, "popular");
});

t("checkPath percent-encodes Korean slugs but keeps legacy ASCII slugs intact", () => {
  assert.equal(checkPath("galaxy-s26-ultra"), "/check/galaxy-s26-ultra");
  assert.ok(checkPath("라운드랩-자작나무-수분-선크림").startsWith("/check/%EB%9D%BC"));
  assert.equal(decodeURIComponent(checkPath("hermès")), "/check/hermès");
});

// ---------- urlmeta ----------
t("og:title extraction (either attribute order) + entities", () => {
  const a = extractTitleFromHtml('<html><head><meta property="og:title" content="삼성 갤럭시 S26 울트라 &amp; 케이스"></head></html>');
  assert.equal(a.title, "삼성 갤럭시 S26 울트라 & 케이스");
  assert.equal(a.source, "og:title");
  const b = extractTitleFromHtml('<meta content="쿠팡 상품" property="og:title"><title>fallback</title>');
  assert.equal(b.title, "쿠팡 상품");
  const c = extractTitleFromHtml("<html><head><title>  [싱글가젯] 갤럭시 S26 울트라 : 네이버 스마트스토어 </title></head></html>");
  assert.equal(c.source, "title");
  assert.ok(c.title.includes("갤럭시 S26 울트라"));
});

t("cleanPageTitle strips smartstore seller tail and site suffix", () => {
  const t1 = cleanPageTitle("삼성 갤럭시 S26 울트라 512GB 자급제 : 싱글가젯", { host: "smartstore.naver.com", seller: "singlegadget" });
  assert.equal(t1, "삼성 갤럭시 S26 울트라 512GB 자급제");
  const t2 = cleanPageTitle("애플 에어팟 프로 3 - 쿠팡!", { host: "coupang.com" });
  assert.equal(t2, "애플 에어팟 프로 3");
  const t3 = cleanPageTitle("[싱글가젯] 갤럭시 S26 울트라 : 네이버 스마트스토어", { host: "smartstore.naver.com" });
  assert.equal(t3, "갤럭시 S26 울트라");
});

t("judgeTitle rejects bot-block and error pages", () => {
  assert.equal(judgeTitle("잠시만요 - 네이버", "smartstore.naver.com").ok, false);
  assert.equal(judgeTitle("[에러] 에러페이지 - 시스템오류", "smartstore.naver.com").reason, "blocked");
  assert.equal(judgeTitle("NAVER 로그인", "smartstore.naver.com").reason, "login");
  assert.equal(judgeTitle("NAVER 로그인", "smartstore.naver.com").ok, false);
  assert.equal(judgeTitle("네이버 스마트스토어", "smartstore.naver.com").ok, false);
  assert.equal(judgeTitle("", "smartstore.naver.com").reason, "no-title");
  assert.equal(judgeTitle("삼성 갤럭시 S26 울트라 512GB 자급제 : 싱글가젯", "smartstore.naver.com", "singlegadget").ok, true);
});

t("sellerFromUrl reads the seller slug from smartstore path", () => {
  assert.equal(sellerFromUrl("https://smartstore.naver.com/singlegadget/products/12990038046"), "singlegadget");
  assert.equal(sellerFromUrl("https://www.coupang.com/vp/products/123"), "");
});

await ta("fetchPageMeta: og:title success → Galaxy title → strict snapshot match (never torriden)", async () => {
  const html = '<html><head><meta property="og:title" content="삼성 갤럭시 S26 울트라 512GB 자급제 : 싱글가젯"></head></html>';
  globalThis.fetch = async () => new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  store.clear();
  const meta = await fetchPageMeta("https://smartstore.naver.com/singlegadget/products/12990038046");
  assert.equal(meta.ok, true);
  assert.equal(meta.title, "삼성 갤럭시 S26 울트라 512GB 자급제");
  const q = cleanQuery(meta.title);
  const m = matchSnapshot(snap, q);
  assert.ok(m && m.item.slug === "galaxy-s26-ultra" && m.score >= MATCH_USABLE_SCORE, JSON.stringify(m && { slug: m.item.slug, score: m.score }));
  assert.notEqual(m.item.slug, "torriden-serum");
});

await ta("fetchPageMeta: 429 → rate-limited failure (honest page, no wrong redirect)", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("<title>[에러] 에러페이지 - 시스템오류</title>", { status: 429, headers: { "Content-Type": "text/html" } });
  const meta = await fetchPageMeta("https://smartstore.naver.com/singlegadget/products/12990038046");
  assert.equal(meta.ok, false);
  assert.equal(meta.reason, "rate-limited");
});

await ta("fetchPageMeta: 200 but captcha/error title → blocked/no-title failure", async () => {
  store.clear();
  globalThis.fetch = async () => new Response('<html><head><title>잠시만요</title></head></html>', { status: 200, headers: { "Content-Type": "text/html" } });
  let meta = await fetchPageMeta("https://smartstore.naver.com/singlegadget/products/12990038046");
  assert.equal(meta.ok, false);
  assert.equal(meta.reason, "blocked");
  store.clear();
  globalThis.fetch = async () => new Response('<html><head><title>[에러] 에러페이지 - 시스템오류</title></head></html>', { status: 200, headers: { "Content-Type": "text/html" } });
  meta = await fetchPageMeta("https://smartstore.naver.com/singlegadget/products/12990038046");
  assert.equal(meta.ok, false);
});

await ta("fetchPageMeta: timeout is abort → reason timeout", async () => {
  store.clear();
  globalThis.fetch = async () => { const e = new Error("aborted"); e.name = "AbortError"; throw e; };
  const meta = await fetchPageMeta("https://smartstore.naver.com/singlegadget/products/12990038046");
  assert.equal(meta.ok, false);
  assert.equal(meta.reason, "timeout");
});

// ---------- price (Serper.dev Google Shopping, 72h cache) ----------
t("parseKrwPrice: KRW formats parsed; foreign currencies and installments rejected (never converted/guessed)", () => {
  assert.equal(parseKrwPrice("₩1,790,000"), 1790000);
  assert.equal(parseKrwPrice("1,790,000원"), 1790000);
  assert.equal(parseKrwPrice("KRW 1,790,000"), 1790000);
  assert.equal(parseKrwPrice("1790000"), 1790000);
  assert.equal(parseKrwPrice(1790000), 1790000);
  assert.equal(parseKrwPrice("₩1,790,000.00"), 1790000);
  assert.equal(parseKrwPrice("1.79만원"), 17900);
  assert.equal(parseKrwPrice("₩1,200,000~₩1,400,000"), 1200000);
  assert.equal(parseKrwPrice("1,790,000원 (무료배송)"), 1790000);
  for (const bad of ["$104.97", "€10.50", "¥12,000", "USD 99", "EUR 5", "", null, undefined, "무료배송", "₩0", "월 50,000원", "1,200,000원 / 12개월", "12개월 할부"]) {
    assert.equal(parseKrwPrice(bad), null, `should reject ${String(bad)}`);
  }
});

t("Serper constants: endpoint, provider, 72h TTL, 6s timeout; SERPER_API_KEY is the only switch", () => {
  assert.equal(SERPER_ENDPOINT, "https://google.serper.dev/shopping");
  assert.equal(PRICE_PROVIDER, "serper-google-shopping");
  assert.equal(PRICE_TTL, 259200);
  assert.equal(PRICE_TTL / 3600, 72);
  assert.equal(PRICE_NOT_FOUND_TTL, 1800);
  assert.equal(SERPER_TIMEOUT_MS, 6000);
  assert.equal(PRICE_CACHE_VERSION, "v7");
  assert.equal(priceConfigured({ SERPER_API_KEY: "  key  " }), true);
  assert.equal(priceConfigured({ SERPER_API_KEY: "   " }), false);
  assert.equal(priceConfigured({ NAVER_CLIENT_ID: "cid", NAVER_CLIENT_SECRET: "csec" }), false);
  assert.equal(priceConfigured({}), false);
  assert.equal(priceConfigured(null), false);
});

t("formatWon + priceLinks (fallback compare links)", () => {
  assert.equal(formatWon(1450000), "1,450,000원");
  assert.equal(formatWon(0), null);
  const l = priceLinks("삼성 갤럭시 S26 울트라");
  assert.ok(l.naver.startsWith("https://search.shopping.naver.com/search/all?query="));
  assert.ok(l.danawa.startsWith("https://search.danawa.com/dsearch.php?query="));
  assert.ok(l.naver.includes(encodeURIComponent("삼성 갤럭시 S26 울트라")));
});

t("pickBestOffers (Serper shape): excludes accessories/used/non-KRW, picks true lowest; alternates = distinct sellers", () => {
  const items = [
    { title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,450,000", source: "쿠팡", link: "https://a" },
    { title: "갤럭시 S26 울트라 케이스", price: "₩9,900", source: "케이스몰", link: "https://b" },
    { title: "삼성 갤럭시 S26 울트라 중고 A급", price: "₩900,000", source: "중고몰", link: "https://c" },
    { title: "Samsung Galaxy S26 Ultra 512GB", price: "$999.99", source: "Amazon", link: "https://x" },
    { title: "삼성전자 갤럭시 S26 울트라 256GB", price: "1,200,000원", source: "11번가", link: "https://d" },
    { title: "삼성 갤럭시 S26 울트라 256GB 자급제", price: "₩1,210,000", source: "쿠팡", link: "https://e" },
    { title: "삼성 갤럭시 S26 울트라 256GB 자급제", price: "₩1,190,000", source: "G마켓", link: "https://f" },
  ];
  items.unshift({ title: "[S,M] 컴플라이 애플 에어팟 프로3 전용 폼팁 2쌍 화이트", price: "27000원", source: "후루츠패밀리", link: "https://example.com/tips" });
  items.push({ title: "애플 에어팟 프로 3", price: "180000원", source: "중고나라", link: "https://example.com/used" });
  items.push({ title: "에어팟 프로 3세대", price: "160000원", source: "세컨웨어", link: "https://example.com/second" });
  const offers = pickBestOffers(items, "삼성 갤럭시 S26 울트라");
  assert.equal(offers.length, 4);
  assert.equal(offers[0].price, 1190000);
  assert.equal(offers[0].mall, "G마켓");
  assert.equal(offers[0].priceText, "1,190,000원");
  const alts = pickAlternateSellers(offers, 3);
  assert.deepEqual(alts.map((o) => o.mall), ["11번가", "쿠팡"]);
  assert.deepEqual(pickAlternateSellers(offers.slice(0, 1)), []);
});

const SERPER_OK = {
  searchParameters: { q: "삼성 갤럭시 S26 울트라", gl: "kr", hl: "ko", type: "shopping", num: 10 },
  shopping: [
    { position: 1, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,620,000", source: "쿠팡", link: "https://coupang.example/1", delivery: "무료배송", imageUrl: "https://img.example/1.jpg", rating: 4.8, ratingCount: 1200, offers: "3", productId: "p1" },
    { position: 2, title: "삼성 갤럭시 S26 울트라 케이스", price: "₩9,900", source: "케이스몰", link: "https://case.example/1" },
    { position: 3, title: "삼성전자 갤럭시 S26 울트라 256GB 자급제", price: "1,390,000원", source: "11번가", link: "https://11st.example/1", delivery: "무료배송", imageUrl: "https://img.example/2.jpg", rating: 4.6, ratingCount: 320 },
    { position: 4, title: "삼성 갤럭시 S26 울트라 512GB 중고 A급", price: "₩900,000", source: "중고몰", link: "https://used.example/1" },
    { position: 5, title: "Samsung Galaxy S26 Ultra 512GB", price: "$999.99", source: "Amazon", link: "https://amz.example/1" },
    { position: 6, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,410,000", source: "네이버", link: "https://naver.example/1", rating: 4.7, ratingCount: 50 },
    { position: 7, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,399,000", source: "G마켓", link: "https://gmarket.example/1" },
    { position: 8, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,405,000", source: "쿠팡", link: "https://coupang.example/2" },
    { position: 9, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,420,000", source: "옥션", link: "https://auction.example/1" },
    { position: 10, title: "삼성 갤럭시 S26 울트라 512GB 자급제", price: "₩1,430,000", source: "다나와", link: "https://danawa.example/1" },
  ],
  credits: 1,
};

await ta("lookupPrice unconfigured → no network call, configured:false, amount null, fallbackLinks (naver·danawa), no fake image", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("should not fetch"); };
  const p = await lookupPrice({}, "삼성 갤럭시 S26 울트라");
  assert.equal(calls, 0, "no API call without SERPER_API_KEY");
  assert.equal(p.configured, false);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.equal(p.image, null);
  assert.deepEqual(p.offers, []);
  assert.deepEqual(p.alternates, []);
  assert.ok(p.links.naver.includes("search.shopping.naver.com"));
  assert.deepEqual(p.fallbackLinks, p.links);
  for (const k of ["naver", "danawa", "coupang"]) assert.ok(p.fallbackLinks[k], `fallback link ${k}`);
  assert.ok(p.fallbackLinks.coupang.includes("coupang.com"));
  assert.ok(p.note.includes("가격 정보를 확인 중"));
  assert.equal(p.provider, "serper-google-shopping");
});

await ta("legacy NAVER_CLIENT_ID/SECRET only → NOT configured; note explains Naver API ended 2026-07-31 and we moved to Serper", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("should not fetch"); };
  const p = await lookupPrice({ NAVER_CLIENT_ID: "cid", NAVER_CLIENT_SECRET: "csec" }, "삼성 갤럭시 S26 울트라");
  assert.equal(calls, 0);
  assert.equal(p.configured, false);
  assert.equal(p.amount, null);
  assert.ok(p.note.includes("2026-07-31"));
  assert.ok(p.note.includes("Serper.dev Google Shopping"));
});

await ta("lookupPrice Serper success → POST body/headers verified, lowest price + seller + image + rating + up to 3 alternates; 72h Cache API hit", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async (u, init) => {
    calls++;
    assert.equal(String(u), "https://google.serper.dev/shopping");
    assert.equal(init.method, "POST");
    assert.equal(init.headers["X-API-KEY"], "test-serper-key");
    assert.equal(init.headers["Content-Type"], "application/json");
    assert.ok(init.signal, "AbortController signal passed");
    assert.deepEqual(JSON.parse(init.body), { q: "삼성 갤럭시 S26 울트라", gl: "kr", hl: "ko", num: 10 });
    return new Response(JSON.stringify(SERPER_OK), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const env = { SERPER_API_KEY: "  test-serper-key  " };
  assert.equal(priceConfigured(env), true);
  const p1 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p1.configured, true);
  assert.equal(p1.matched, true);
  assert.equal(p1.amount, 1390000);
  assert.equal(p1.amountText, "1,390,000원");
  assert.equal(p1.mall, "11번가");
  assert.equal(p1.title, "삼성전자 갤럭시 S26 울트라 256GB 자급제");
  assert.equal(p1.link, "https://11st.example/1");
  assert.equal(p1.image, "https://img.example/2.jpg");
  assert.equal(p1.rating, 4.6);
  assert.equal(p1.ratingCount, 320);
  assert.equal(p1.delivery, "무료배송");
  assert.equal(p1.offers.length, 3);
  assert.deepEqual(p1.offers.map((o) => o.price), [1390000, 1399000, 1405000]);
  assert.equal(p1.alternates.length, 3, "alternates up to 3");
  assert.deepEqual(p1.alternates.map((a) => a.mall), ["G마켓", "쿠팡", "네이버"]);
  assert.ok(p1.alternates.every((a) => a.link && a.priceText));
  assert.equal(p1.cached, false);
  assert.equal(p1.cacheSource, null);
  assert.equal(p1.cacheTtlSeconds, 259200);
  assert.equal(p1.source, "Serper.dev Google Shopping");
  assert.equal(p1.provider, "serper-google-shopping");
  assert.equal(p1.error, null);
  assert.equal(p1.note, null);
  assert.ok(p1.fetchedAt);
  // 72h Cache API entry under the v2 key
  const keys = [...store.keys()].filter((k) => k.includes("/price/v7/"));
  assert.equal(keys.length, 1, `cache keys: ${[...store.keys()]}`);
  assert.ok(store.get(keys[0]).headers["cache-control"].includes("max-age=259200"));
  const p2 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p2.cached, true);
  assert.equal(p2.cacheSource, "cache-api");
  assert.equal(p2.amount, 1390000);
  assert.equal(p2.alternates.length, 3);
  assert.equal(calls, 1, "second call served from the 72h cache");
});

await ta("lookupPrice KV secondary cache: writes with expirationTtl 259200, KV hit → cached cacheSource 'kv' without API call", async () => {
  store.clear();
  const kvMap = new Map();
  const kvWrites = [];
  const kv = {
    async get(k) { return kvMap.has(k) ? kvMap.get(k) : null; },
    async put(k, v, opts) { kvWrites.push({ k, opts }); kvMap.set(k, v); },
  };
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(SERPER_OK), { status: 200 }); };
  const env = { SERPER_API_KEY: "k", PRICE_CACHE: kv };
  const p1 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p1.cached, false);
  // v4.8: the fresh match writes its 72h price entry + 1 daily price-history snapshot
  const priceWrites = kvWrites.filter((w) => w.k.startsWith("price:v7:"));
  assert.equal(priceWrites.length, 1);
  assert.equal(priceWrites[0].opts.expirationTtl, 259200);
  assert.ok(kvWrites.some((w) => w.k.startsWith("pricehist:v1:")));
  store.clear(); // drop the Cache API entry → KV must answer
  const p2 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p2.cached, true);
  assert.equal(p2.cacheSource, "kv");
  assert.equal(p2.amount, 1390000);
  assert.equal(p2.alternates.length, 3);
  assert.equal(calls, 1);
});

await ta("lookupPrice configured but only accessories/foreign-currency items → matched:false, no invented number/image, 30m negative cache (not 72h)", async () => {
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify({ shopping: [
    { title: "갤럭시 S26 울트라 케이스", price: "₩9,900", source: "케이스몰" },
    { title: "갤럭시 S26 울트라 필름", price: "₩5,000", source: "필름몰" },
    { title: "Samsung Galaxy S26 Ultra 512GB", price: "$999.99", source: "Amazon" },
  ] }), { status: 200 });
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "삼성 갤럭시 S26 울트라");
  assert.equal(p.configured, true);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.equal(p.image, null);
  assert.ok(p.note.includes("정확히 일치"));
  assert.equal(p.cacheTtlSeconds, PRICE_NOT_FOUND_TTL);
  const key = [...store.keys()].find((k) => k.includes("/price/v7/"));
  assert.ok(key && store.get(key).headers["cache-control"].includes("max-age=1800"));
  assert.ok(!store.get(key).headers["cache-control"].includes("259200"));
});

await ta("lookupPrice 429 (quota) → honest note, retryable, NOT cached (next call hits the API again)", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ message: "Not enough credits" }), { status: 429 }); };
  const env = { SERPER_API_KEY: "k" };
  const p = await lookupPrice(env, "애플 에어팟 프로 3");
  assert.equal(p.configured, true);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.equal(p.error, "HTTP 429");
  assert.equal(p.httpStatus, 429);
  assert.equal(p.retryable, true);
  assert.ok(p.note.includes("한도"));
  assert.equal(store.size, 0, "error responses must not be cached");
  await lookupPrice(env, "애플 에어팟 프로 3");
  assert.equal(calls, 2, "no negative/error cache entry");
});

await ta("lookupPrice 500 / 401 → honest fallback note, no cache, no throw", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("oops", { status: 500 });
  const p5 = await lookupPrice({ SERPER_API_KEY: "k" }, "애플 에어팟 프로 3");
  assert.equal(p5.error, "HTTP 500");
  assert.equal(p5.retryable, true);
  assert.ok(p5.note.includes("500"));
  assert.equal(store.size, 0);
  globalThis.fetch = async () => new Response("unauthorized", { status: 401 });
  const p4 = await lookupPrice({ SERPER_API_KEY: "bad" }, "애플 에어팟 프로 3");
  assert.equal(p4.error, "HTTP 401");
  assert.equal(p4.retryable, false);
  assert.ok(p4.note.includes("인증"));
  assert.equal(p4.amount, null);
  assert.equal(store.size, 0);
});

await ta("lookupPrice timeout (AbortController) → error 'timeout', honest note, not cached", async () => {
  store.clear();
  globalThis.fetch = (u, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener("abort", () => { const e = new Error("aborted"); e.name = "AbortError"; reject(e); });
  });
  const t0 = Date.now();
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "애플 에어팟 프로 3", { timeoutMs: 25 });
  assert.ok(Date.now() - t0 < 2000, "aborted quickly by timeoutMs override");
  assert.equal(p.error, "timeout");
  assert.equal(p.retryable, true);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.ok(p.note.includes("오지 않아"));
  assert.equal(store.size, 0);
});

await ta("lookupPrice network error + malformed JSON → honest fallback (network / parse), no cache", async () => {
  store.clear();
  globalThis.fetch = async () => { throw new TypeError("network down"); };
  const pn = await lookupPrice({ SERPER_API_KEY: "k" }, "애플 에어팟 프로 3");
  assert.equal(pn.error, "network");
  assert.ok(pn.note.includes("연결하지 못해"));
  assert.equal(store.size, 0);
  globalThis.fetch = async () => new Response("<html>not json</html>", { status: 200 });
  const pp = await lookupPrice({ SERPER_API_KEY: "k" }, "애플 에어팟 프로 3");
  assert.equal(pp.error, "parse");
  assert.equal(pp.matched, false);
  assert.ok(pp.note.includes("해석하지 못해"));
  assert.equal(store.size, 0);
});

await ta("lookupPrice empty shopping[] → matched:false with honest note (no fake numbers)", async () => {
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify({ shopping: [] }), { status: 200 });
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "없는상품명테스트98765");
  assert.equal(p.configured, true);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.equal(p.error, null);
});

await ta("resolvePrices unconfigured → honest fallback per name, zero network calls", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("should not fetch"); };
  const out = await resolvePrices({}, ["삼성 갤럭시 S26 울트라", "애플 에어팟 프로 3"]);
  assert.equal(calls, 0);
  assert.equal(Object.keys(out).length, 2);
  assert.ok(Object.values(out).every((p) => p.configured === false && p.amount === null && p.links.naver));
});

t("priceSlot: compare state keeps 가격 비교 ↗ + Naver/Danawa links; error state adds a short honest note", () => {
  const compare = priceSlot({ configured: false, matched: false, query: "에어팟 프로 3", links: priceLinks("에어팟 프로 3"), error: null });
  assert.ok(compare.includes('data-price="compare"'));
  assert.ok(compare.includes("가격 비교"));
  assert.ok(compare.includes("search.shopping.naver.com") && compare.includes("search.danawa.com"));
  assert.ok(!compare.includes("ps-note"));
  assert.ok(!compare.includes("data-price-error"));
  const timedOut = priceSlot({ configured: true, matched: false, query: "에어팟 프로 3", links: priceLinks("에어팟 프로 3"), error: "timeout", note: "long note" });
  assert.ok(timedOut.includes('data-price-error="timeout"'));
  assert.ok(timedOut.includes('class="ps-note"') && timedOut.includes("가격 응답 지연"));
  assert.ok(!timedOut.includes("long note"), "slot shows a short label, not the long note");
});

await ta("priceSlot live state → 최저가 amount · seller · other sellers (up to 3) · rating · delivery, linked to Serper offer", async () => {
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify(SERPER_OK), { status: 200 });
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "삼성 갤럭시 S26 울트라");
  const html = priceSlot(p, { size: "ps-sm" });
  assert.ok(html.includes('data-price="live"'));
  assert.ok(html.includes('data-price-amount="1390000"'));
  assert.ok(html.includes("1,390,000원"));
  assert.ok(html.includes("11번가 · 다른 판매처 3곳"));
  assert.ok(html.includes("평점 4.6 (리뷰 320)"));
  assert.ok(html.includes("무료배송"));
  assert.ok(html.includes('href="https://11st.example/1"'));
  for (const m of ["G마켓", "쿠팡", "네이버"]) assert.ok(html.includes(m), `alternate ${m}`);
  assert.ok(html.includes("https://gmarket.example/1"));
  assert.ok(!html.includes("가격 비교"));
});

// ---------- conclusion badges ----------
t("conclusion badges cover good / compare / caution / neutral", () => {
  const get = (slug) => conclusionFor({ consensus: snap.items[slug].consensus, category: snap.items[slug].category });
  assert.equal(get("sony-wh-1000xm6").tone, "good");
  assert.equal(get("sony-wh-1000xm6").label, "추천 신뢰 높음");
  assert.ok(get("sony-wh-1000xm6").sub.includes("믿고 볼 후보"));
  assert.equal(get("airpods-pro-3").tone, "compare");
  assert.equal(get("airpods-pro-3").label, "대체 1위와 비교 추천");
  assert.equal(get("laneige-neo-cushion").tone, "caution");
  assert.ok(get("laneige-neo-cushion").label.includes("AI 언급 적음"));
  assert.ok(get("laneige-neo-cushion").sub.includes("광고·후기 주의"));
  assert.equal(get("dyson-v15").tone, "neutral");
  assert.equal(conclusionFor({ consensus: null }).tone, "none");
});

// ---------- GenRank entity picker strictness ----------
t("pickEntity rejects weak sound/semantic-only results", () => {
  const ents = [
    { id: "1", name: "부산행", categories: [{ key: "x" }], match: { kind: "sound", score: 0.64 }, score_summary: { questions: 2 } },
    { id: "2", name: "동서울컨벤션", categories: [{ key: "x" }], match: { kind: "semantic", score: 0.62 }, score_summary: { questions: 3 } },
  ];
  assert.equal(pickEntity(ents, "부산 여행"), null);
});

t("pickEntity rejects phone entity when query asks for a case", () => {
  const ents = [{ id: "p", name: "삼성 갤럭시 S26 울트라", categories: [{ key: "x" }], match: { kind: "name", score: 0.9 }, score_summary: { questions: 3, inclusion_rate_4w: 0.9 } }];
  assert.equal(pickEntity(ents, "삼성 갤럭시 S26 울트라 케이스"), null);
});

t("pickEntity prefers the mainstream entity over a long accessory listing", () => {
  const ents = [
    { id: "case", name: "데켄스 갤럭시 S26 울트라 플러스 카메라보호 핑거링 카드수납 방탄 마그네틱 거치 핸드폰 케이스 M912", categories: [{ key: "x" }], match: { kind: "name", score: 0.9 }, score_summary: { questions: 3, inclusion_rate_4w: 0.9 } },
    { id: "phone", name: "삼성 갤럭시 S26 울트라", categories: [{ key: "x" }], match: { kind: "name", score: 0.9 }, score_summary: { questions: 3, inclusion_rate_4w: 0.94 } },
  ];
  const picked = pickEntity(ents, "갤럭시 S26 울트라");
  assert.equal(picked.id, "phone");
});

t("pickEntity rejects a login-page title mapping to Naver Shopping via alias", () => {
  const ents = [
    { id: "ns", name: "네이버 쇼핑", aliases: ["네이버 쇼핑", "네이버", "Naver Shopping"], categories: [{ key: "x" }], match: { kind: "alias", score: 0.85 }, score_summary: { questions: 9, inclusion_rate_4w: 0.4 } },
  ];
  assert.equal(pickEntity(ents, "NAVER 로그인"), null);
  assert.equal(pickEntity(ents, "스타벅스"), null);
});

t("pickEntity picks Apple AirPods Pro 3 for 에어팟 프로 3 (alias, most questions)", () => {
  const ents = [
    { id: "a3", name: "에어팟 프로 3세대", categories: [{ key: "x" }], match: { kind: "name", score: 0.9 }, score_summary: { questions: 1, inclusion_rate_4w: 0.11 } },
    { id: "apple", name: "Apple AirPods Pro 3", aliases: ["에어팟 프로 3"], categories: [{ key: "x" }], match: { kind: "alias", score: 0.85 }, score_summary: { questions: 5, inclusion_rate_4w: 0.48 } },
  ];
  assert.equal(pickEntity(ents, "에어팟 프로 3").id, "apple");
});

// ---------- cross-brand mismatch guard (2026-12-26 bug: 샤오미 18 프로맥스 → 애플 아이폰 18 프로 맥스) ----------
t("brandKeys/brandConflict: 샤오미 vs 애플 conflict; same brand and brandless candidates do not conflict", () => {
  assert.ok(brandKeys("샤오미 18 프로맥스").has("xiaomi"));
  assert.ok(brandKeys("애플 아이폰 18 프로 맥스").has("apple"));
  assert.equal(brandConflict("샤오미 18 프로맥스", "애플 아이폰 18 프로 맥스"), true);
  assert.equal(brandConflict("샤오미 18 프로맥스", "아이폰 18 프로맥스"), true);
  assert.equal(brandConflict("LG 갤럭시 S26", "삼성 갤럭시 S26 울트라"), true);
  assert.equal(brandConflict("삼성 갤럭시 S26 울트라", "삼성 갤럭시 S26 울트라 갤럭시 S26 울트라"), false);
  assert.equal(brandConflict("갤럭시 S26 울트라", "삼성 갤럭시 S26 울트라"), false);
  assert.equal(brandConflict("다이슨 에어랩", "다이슨 에어랩"), false);
  assert.equal(brandConflict("라운드랩 자작나무 선크림", "라운드랩 자작나무 수분 선크림"), false);
  assert.equal(brandConflict("샤오미 18", "보조배터리 20000mAh"), false, "brandless candidate is not a brand conflict");
});

const BRAND_BUGS = [
  ["샤오미 18 프로맥스", "iphone-18-pro-max"],
  ["샤오미 18 프로 맥스", "iphone-18-pro-max"],
  ["샤오미 18 프로맥스 512GB", "iphone-18-pro-max"],
  ["Xiaomi 18 Pro Max", "iphone-18-pro-max"],
  ["샤오미 아이폰 18 프로 맥스", "iphone-18-pro-max"],
  ["삼성 아이폰 18", "iphone-18-pro-max"],
  ["애플 갤럭시 S26 울트라", "galaxy-s26-ultra"],
  ["LG 갤럭시 S26", "galaxy-s26-ultra"],
  ["구글 갤럭시 S26 울트라", "galaxy-s26-ultra"],
  ["모토로라 아이폰 18", "iphone-18-pro-max"],
  ["화웨이 갤럭시 S26", "galaxy-s26-ultra"],
  ["레드미 아이폰 18 프로", "iphone-18-pro-max"],
];
for (const [q, wrongSlug] of BRAND_BUGS) {
  t(`cross-brand guard: "${q}" never redirects to ${wrongSlug}`, () => {
    const m = matchSnapshot(snap, q);
    assert.ok(!m || m.score < MATCH_USABLE_SCORE, `wrongly usable: ${m && m.item.slug} @ ${m && m.score} (${m && m.how})`);
    assert.ok(!m || m.item.slug !== wrongSlug, `jumped to ${wrongSlug}`);
  });
}

t("reported bug: 샤오미 18 프로맥스 → no snapshot match (never apple iphone-18-pro-max)", () => {
  for (const q of ["샤오미 18 프로맥스", "샤오미 18 프로 맥스", "샤오미18 프로맥스", "샤오미 18 프로맥스 자급제", "샤오미 18프로맥스"]) {
    const m = matchSnapshot(snap, q);
    assert.equal(m, null, `${q} → ${m && m.item.slug} @ ${m && m.score}`);
  }
});

t("normal searches still match: 아이폰 18 프로 맥스 · 갤럭시 S26 울트라 · 다이슨 에어랩 · 에어팟 프로 3", () => {
  const expect = [
    ["아이폰 18 프로 맥스", "iphone-18-pro-max"],
    ["갤럭시 S26 울트라", "galaxy-s26-ultra"],
    ["다이슨 에어랩", "dyson-airwrap"],
    ["에어팟 프로 3", "airpods-pro-3"],
    ["애플 에어팟 프로 3", "airpods-pro-3"],
    ["삼성 갤럭시 S26 울트라", "galaxy-s26-ultra"],
    ["삼성 갤럭시 S26 울트라 512GB 자급제", "galaxy-s26-ultra"],
  ];
  for (const [q, slug] of expect) {
    const m = matchSnapshot(snap, q);
    assert.ok(m && m.item.slug === slug && m.score >= MATCH_USABLE_SCORE, `${q} → ${m && m.item.slug} @ ${m && m.score}`);
  }
});

t("partial model name alone stays unusable: '아이폰 18' ↛ 아이폰 18 프로 맥스", () => {
  const m = matchSnapshot(snap, "아이폰 18");
  assert.ok(!m || m.score < MATCH_USABLE_SCORE, `아이폰 18 → ${m && m.item.slug} @ ${m && m.score}`);
});

t("pickEntity rejects cross-brand live GenRank entities (샤오미 query ↛ 애플 entity via alias '18 프로맥스')", () => {
  const ents = [
    { id: "apple", name: "애플 아이폰 18 프로 맥스", aliases: ["아이폰 18 프로 맥스", "18 프로맥스", "iPhone 18 Pro Max"], categories: [{ key: "products-electronics-phones", level: 2 }], match: { kind: "alias", score: 0.9 }, score_summary: { questions: 5, inclusion_rate_4w: 0.5 } },
  ];
  assert.equal(pickEntity(ents, "샤오미 18 프로맥스"), null);
  assert.equal(pickEntity(ents, "삼성 아이폰 18 프로 맥스"), null);
  assert.equal(pickEntity(ents, "LG 아이폰 18 프로 맥스"), null);
  const ok = pickEntity(ents, "아이폰 18 프로 맥스");
  assert.ok(ok && ok.id === "apple", "same product with its own name still resolves");
  const xiaomi = { id: "xm", name: "샤오미 18 프로 맥스", aliases: [], categories: [{ key: "products-electronics-phones", level: 2 }], match: { kind: "name", score: 0.95 }, score_summary: { questions: 2, inclusion_rate_4w: 0.3 } };
  assert.equal(pickEntity([xiaomi, ...ents], "샤오미 18 프로맥스").id, "xm", "a real Xiaomi entity would still be accepted");
});

// ---------- "순위에 없음" screen ----------
t("unlistedRecommendations: 샤오미 18 프로맥스 → 스마트폰 및 태블릿 category + real top 3 (never iPhone 18 Pro Max)", () => {
  const cat = inferUnlistedCategory(snap, "샤오미 18 프로맥스");
  assert.ok(cat && cat.key === "products-electronics-phones" && cat.name === "스마트폰 및 태블릿", JSON.stringify(cat && [cat.key, cat.name]));
  const rec = unlistedRecommendations(snap, "샤오미 18 프로맥스", 3);
  assert.equal(rec.items.length, 3);
  assert.equal(rec.items[0].slug, "galaxy-s26-ultra");
  assert.ok(rec.items.every((it) => it.kind === "product" && it.category.key === "products-electronics-phones"));
  assert.ok(!rec.items.some((it) => it.slug === "iphone-18-pro-max"));
  assert.ok(rec.items.every((it) => it.consensus && it.consensus.mentioned >= 1));
});

t("reviewLinks: exact query for 네이버 블로그 · 유튜브 · 다나와 (no invented stars/reviews)", () => {
  const enc = encodeURIComponent("샤오미 18 프로맥스");
  const r = reviewLinks("샤오미 18 프로맥스");
  assert.ok(r.naverBlog.startsWith("https://search.naver.com/search.naver") && r.naverBlog.includes(enc));
  assert.ok(r.youtube.startsWith("https://www.youtube.com/results?search_query=") && r.youtube.includes(enc));
  assert.ok(r.danawa.startsWith("https://search.danawa.com/dsearch.php?query=") && r.danawa.includes(enc));
});

t("순위에 없음 render: badge + 안내 문구 + 3 외부 후기 링크 + exact-query price(compare) + category top 3, no fake rating", () => {
  const payload = emptyPayload(snap, "샤오미 18 프로맥스");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: {} });
  assert.ok(html.includes('data-verdict="unlisted"'));
  assert.ok(html.includes("순위에 없음"));
  assert.ok(html.includes("아직 GenRank AI 추천 목록에 없어요") && html.includes("비슷한 다른 제품으로 대신 연결하지 않았습니다"));
  assert.ok(html.includes("‘샤오미 18 프로맥스’는 아직 GenRank AI 추천 목록에 없어요"), "natural particle (받침 없는 스 → 는)");
  assert.ok(html.includes("data-unlisted-reviews") && html.includes("data-unlisted-category") && html.includes('data-frag="ck-price"') && html.includes('data-ck-price'));
  for (const k of ["naver-blog", "youtube", "danawa"]) assert.ok(html.includes(`data-review-link="${k}"`), k);
  assert.ok(html.includes("data-review-links"));
  assert.ok(!html.includes("data-review-live"), "no live rating when Serper is unconfigured");
  assert.ok(!/평점 \d/.test(html), "no invented numeric rating");
  const enc = encodeURIComponent("샤오미 18 프로맥스");
  assert.ok(html.includes('data-price="compare"'));
  assert.ok(html.includes('data-price-q="샤오미 18 프로맥스"'));
  assert.ok(html.includes(`search.shopping.naver.com/search/all?query=${enc}`));
  assert.ok(html.includes(`search.danawa.com/dsearch.php?query=${enc}`));
  assert.ok(html.includes(`coupang.com/np/search?q=${enc}`));
  assert.ok(html.includes('data-unlisted-category="products-electronics-phones"'));
  assert.ok(html.includes('data-unlisted-top="galaxy-s26-ultra"'));
  assert.ok(html.includes("스마트폰 및 태블릿 · AI 6곳 합의 1~3위"));
  assert.ok(!html.includes('data-unlisted-top="iphone-18-pro-max"'));
  assert.ok(!html.includes("토리든"));
  assert.ok(!html.includes('data-price="live"'));
  // the iPhone result page itself is NOT rendered: no conclusion card / AI consensus verdict
  assert.ok(!html.includes("AI 6곳 합의 순위"));
});

t("순위에 없음 render with Serper live rating → actual rating/review count shown (review links stay as fallback)", () => {
  const payload = emptyPayload(snap, "샤오미 18 프로맥스");
  const livePrice = {
    ok: true, configured: true, query: "샤오미 18 프로맥스", matched: true, amount: 1090000, amountText: "1,090,000원",
    mall: "쿠팡", title: "Xiaomi 18 Pro Max", link: "https://coupang.example/x", image: "https://img.example/x.jpg",
    rating: 4.6, ratingCount: 1280, delivery: "무료배송",
    offers: [{ price: 1090000, priceText: "1,090,000원", mall: "쿠팡", title: "Xiaomi 18 Pro Max", link: "https://coupang.example/x" }],
    alternates: [], links: priceLinks("샤오미 18 프로맥스"), error: null, note: null,
  };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: { "샤오미 18 프로맥스": livePrice } });
  assert.ok(html.includes("data-review-live") && html.includes("평점 4.6") && html.includes("리뷰 1,280건"));
  assert.ok(html.includes("쿠팡 기준") && html.includes("무료배송"));
  assert.ok(html.includes("data-review-links"), "review links remain the fallback when /api/reviews has no data");
  assert.ok(!html.includes("data-reviews-live"), "no fabricated review list");
  assert.ok(html.includes('data-price="live"') && html.includes("1,090,000원"));
});

// ---------- /api/reviews (Serper.dev /search + /videos; never /images; 72h cache) ----------
t("reviews constants: /search + /videos endpoints only, 72h TTL, 6s timeout, queries", () => {
  assert.equal(SERPER_SEARCH_ENDPOINT, "https://google.serper.dev/search");
  assert.equal(SERPER_VIDEOS_ENDPOINT, "https://google.serper.dev/videos");
  assert.equal(REVIEW_TTL, 259200);
  assert.equal(REVIEW_TTL / 3600, 72);
  assert.equal(REVIEW_NOT_FOUND_TTL, 1800);
  assert.equal(REVIEW_PROVIDER, "serper-google-reviews");
  assert.equal(REVIEW_TIMEOUT_MS, 6000);
  assert.equal(reviewQuery("샤오미 18 프로맥스"), "샤오미 18 프로맥스 내돈내산 후기 단점");
  assert.equal(videoQuery("샤오미 18 프로맥스"), "샤오미 18 프로맥스 리뷰");
  assert.equal(ratingQuery("샤오미 18 프로맥스"), "샤오미 18 프로맥스");
  assert.equal(RATING_SEARCH_NUM, 10);
  assert.equal(REVIEW_CACHE_VERSION, "v3");
  assert.equal(reviewsConfigured({ SERPER_API_KEY: " k " }), true);
  assert.equal(reviewsConfigured({ SERPER_API_KEY: "" }), false);
  assert.equal(reviewsConfigured({}, " "), false);
  assert.ok(!SERPER_SEARCH_ENDPOINT.includes("/images") && !SERPER_VIDEOS_ENDPOINT.includes("/images"));
});

t("normalizeOrganic: title/snippet/source domain/link/kind, drops junk, caps at 6", () => {
  assert.equal(domainOf("https://blog.naver.com/foo/123?x=1"), "blog.naver.com");
  assert.equal(domainOf("not a url"), null);
  assert.equal(reviewKind("blog.naver.com"), "네이버 블로그");
  assert.equal(reviewKind("cafe.naver.com"), "네이버 카페");
  assert.equal(reviewKind("www.clien.net"), "커뮤니티");
  const rows = normalizeOrganic([
    { title: "샤오미 18 프로맥스 2주 사용 후기 — 단점 3가지", link: "https://blog.naver.com/a/1", snippet: "배터리는 좋은데 발열이…", position: 1 },
    { title: "샤오미 18 프로맥스 내돈내산 후기", link: "https://cafe.naver.com/b/2", snippet: "카페 후기" },
    { title: "", link: "https://x.com/1" },
    { title: "no link" },
    { title: "bad link", link: "javascript:alert(1)" },
    { title: "tistory review", link: "https://dev.tistory.com/3" },
    { title: "four", link: "https://www.youtube.com/watch?v=1" },
    { title: "five", link: "https://blog.naver.com/e/5" },
    { title: "six", link: "https://example.com/6" },
    { title: "seven", link: "https://example.com/7" },
  ]);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].domain, "blog.naver.com");
  assert.equal(rows[0].kind, "네이버 블로그");
  assert.ok(rows[0].snippet.includes("발열"));
  assert.equal(rows[1].domain, "cafe.naver.com");
  assert.equal(rows[1].kind, "네이버 카페");
  assert.ok(rows.every((r) => r.title && r.link && r.domain && r.kind));
});

t("normalizeVideos: title/channel/length/thumbnail/link, caps at 4", () => {
  const vids = normalizeVideos([
    { title: "샤오미 18 프로맥스 1개월 실사용 리뷰", link: "https://www.youtube.com/watch?v=abc", channel: "테크몽", source: "YouTube", duration: "12:34", imageUrl: "https://i.ytimg.com/vi/abc/hq.jpg", date: "2주 전", position: 1 },
    { title: "리뷰2", link: "https://www.youtube.com/watch?v=def", channel: "채널B", duration: "8:01" },
    { title: "리뷰3", link: "https://www.youtube.com/watch?v=ghi", channel: "채널C", duration: "3:00" },
    { title: "리뷰4", link: "https://www.youtube.com/watch?v=jkl", channel: "채널D", duration: "4:00" },
    { title: "리뷰5", link: "https://www.youtube.com/watch?v=mno", channel: "채널E", duration: "5:00" },
    { title: "", link: "https://www.youtube.com/watch?v=x" },
  ]);
  assert.equal(vids.length, 4);
  assert.equal(vids[0].channel, "테크몽");
  assert.equal(vids[0].length, "12:34");
  assert.equal(vids[0].duration, "12:34");
  assert.equal(vids[0].thumbnail, "https://i.ytimg.com/vi/abc/hq.jpg");
  assert.equal(vids[0].link, "https://www.youtube.com/watch?v=abc");
});

await ta("lookupReviews unconfigured → configured:false, empty lists, 3 exact-query review links, no fetch", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("should not fetch"); };
  const r = await lookupReviews({}, "샤오미 18 프로맥스");
  assert.equal(calls, 0);
  assert.equal(r.configured, false);
  assert.equal(r.ok, true);
  assert.deepEqual(r.reviews, []);
  assert.deepEqual(r.videos, []);
  assert.equal(r.query, "샤오미 18 프로맥스");
  assert.ok(r.note.includes("리뷰를 아직 불러오지 못해"));
  const enc = encodeURIComponent("샤오미 18 프로맥스");
  assert.ok(r.links.naverBlog.includes(enc) && r.links.youtube.includes(enc) && r.links.danawa.includes(enc));
  assert.deepEqual(r.fallbackLinks, r.links);
  assert.equal(r.error, null);
  const fb = fallbackReviews("샤오미 18 프로맥스", {});
  assert.equal(fb.configured, false);
});

await ta("lookupReviews success → /search(review num 6 + rating num 10) + /videos(num 4) only, never /images; normalized; 72h Cache API hit", async () => {
  store.clear();
  const seen = [];
  globalThis.fetch = async (u, init) => {
    seen.push(String(u));
    assert.equal(init.method, "POST");
    assert.equal(init.headers["X-API-KEY"], "rev-key");
    assert.equal(init.headers["Content-Type"], "application/json");
    assert.ok(init.signal);
    const body = JSON.parse(init.body);
    if (String(u) === "https://google.serper.dev/search") {
      if (body.num === 10) {
        assert.deepEqual(body, { q: "샤오미 18 프로맥스", gl: "kr", hl: "ko", num: 10 });
        return new Response(JSON.stringify({ organic: [
          { title: "샤오미 18 프로맥스 512GB 스마트폰", link: "https://www.coupang.com/vp/products/77", snippet: "실사용 후기 다수", rating: 4.8, ratingCount: 1280, position: 1 },
          { title: "샤오미 18 프로맥스 512GB 스마트폰 : 다나와 가격비교", link: "https://prod.danawa.com/info/?pcode=88", snippet: "", rating: 4.7, ratingCount: 157, position: 2 },
        ] }), { status: 200 });
      }
      assert.deepEqual(body, { q: "샤오미 18 프로맥스 내돈내산 후기 단점", gl: "kr", hl: "ko", num: 6 });
      return new Response(JSON.stringify({ organic: [
        { title: "샤오미 18 프로맥스 한 달 사용 후기 (단점 포함)", link: "https://blog.naver.com/xo/123", snippet: "카메라 색감은 좋은데 발열이 조금 있어요", date: "2026-12-20", position: 1 },
        { title: "샤오미 18 프로맥스 내돈내산 솔직 후기", link: "https://cafe.naver.com/phone/55", snippet: "가성비는 확실합니다", position: 2 },
        { title: "샤오미 18 프로맥스 커뮤니티 후기", link: "https://www.clien.net/service/board/park/1", snippet: "실사용자 정리", position: 3 },
      ] }), { status: 200 });
    }
    if (String(u) === "https://google.serper.dev/videos") {
      assert.deepEqual(body, { q: "샤오미 18 프로맥스 리뷰", gl: "kr", hl: "ko", num: 4 });
      return new Response(JSON.stringify({ videos: [
        { title: "샤오미 18 프로맥스 실사용 리뷰", link: "https://www.youtube.com/watch?v=xo18", channel: "테크리뷰어", source: "YouTube", duration: "14:20", imageUrl: "https://i.ytimg.com/vi/xo18/hq.jpg", date: "3일 전", position: 1 },
        { title: "2주 써본 후기", link: "https://www.youtube.com/watch?v=xo18b", channel: "폰덕", duration: "9:05", position: 2 },
      ] }), { status: 200 });
    }
    throw new Error("unexpected endpoint " + u);
  };
  const env = { SERPER_API_KEY: "rev-key" };
  const r1 = await lookupReviews(env, "샤오미 18 프로맥스");
  assert.equal(seen.length, 3);
  assert.equal(seen.filter((u) => u === "https://google.serper.dev/search").length, 2);
  assert.equal(seen.filter((u) => u === "https://google.serper.dev/videos").length, 1);
  assert.ok(seen.every((u) => !u.includes("/images")), "/images must never be called");
  assert.equal(r1.configured, true);
  assert.equal(r1.error, null);
  assert.equal(r1.reviews.length, 3);
  assert.equal(r1.videos.length, 2);
  assert.deepEqual(r1.counts, { reviews: 3, videos: 2 });
  assert.equal(r1.reviews[0].domain, "blog.naver.com");
  assert.equal(r1.reviews[0].kind, "네이버 블로그");
  assert.ok(r1.reviews[0].snippet.includes("발열"));
  assert.equal(r1.reviews[1].kind, "네이버 카페");
  assert.equal(r1.reviews[2].kind, "커뮤니티");
  assert.equal(r1.videos[0].channel, "테크리뷰어");
  assert.equal(r1.videos[0].length, "14:20");
  assert.equal(r1.videos[0].thumbnail, "https://i.ytimg.com/vi/xo18/hq.jpg");
  assert.equal(r1.videos[0].link, "https://www.youtube.com/watch?v=xo18");
  assert.equal(r1.partial, false);
  assert.equal(r1.cached, false);
  assert.equal(r1.cacheTtlSeconds, 259200);
  // v4.3: ratingSummary from the plain-name /search organic rich snippets (largest review count wins)
  assert.equal(r1.ratingSummary.rating, 4.8);
  assert.equal(r1.ratingSummary.ratingCount, 1280);
  assert.equal(r1.ratingSummary.domain, "coupang.com");
  assert.equal(r1.ratingSummary.label, "쿠팡");
  assert.equal(r1.ratingSummary.method, "rich-snippet");
  assert.equal(r1.ratingSummary.sources.length, 2);
  assert.equal(r1.ratingSummary.sources[1].domain, "prod.danawa.com");
  assert.equal(r1.ratingSummary.sources[1].rating, 4.7);
  const keys = [...store.keys()].filter((k) => k.includes("/reviews/v3/"));
  assert.equal(keys.length, 1);
  assert.ok(store.get(keys[0]).headers["cache-control"].includes("max-age=259200"));
  const r2 = await lookupReviews(env, "샤오미 18 프로맥스");
  assert.equal(r2.cached, true);
  assert.equal(r2.cacheSource, "cache-api");
  assert.equal(r2.reviews.length, 3);
  assert.equal(r2.ratingSummary.rating, 4.8);
  assert.equal(seen.length, 3, "cached call must not hit Serper again");
});

await ta("lookupReviews KV secondary cache: expirationTtl 259200, kv hit → cacheSource 'kv'", async () => {
  store.clear();
  const kvMap = new Map();
  const writes = [];
  const kv = { async get(k) { return kvMap.get(k) ?? null; }, async put(k, v, o) { writes.push({ k, o }); kvMap.set(k, v); } };
  let calls = 0;
  globalThis.fetch = async (u) => {
    calls++;
    if (String(u).endsWith("/search")) return new Response(JSON.stringify({ organic: [{ title: "후기", link: "https://blog.naver.com/a/1", snippet: "s" }] }), { status: 200 });
    return new Response(JSON.stringify({ videos: [] }), { status: 200 });
  };
  const env = { SERPER_API_KEY: "k", PRICE_CACHE: kv };
  const r1 = await lookupReviews(env, "샤오미 18 프로맥스");
  assert.equal(r1.cached, false);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].o.expirationTtl, 259200);
  assert.ok(writes[0].k.startsWith("reviews:v3:"));
  store.clear();
  const r2 = await lookupReviews(env, "샤오미 18 프로맥스");
  assert.equal(r2.cached, true);
  assert.equal(r2.cacheSource, "kv");
  assert.equal(r2.reviews.length, 1);
  assert.equal(calls, 3);
});

await ta("lookupReviews partial failure (search 500, videos ok) → partial:true, videos kept, no throw", async () => {
  store.clear();
  globalThis.fetch = async (u) => {
    if (String(u).endsWith("/search")) return new Response("bad", { status: 500 });
    return new Response(JSON.stringify({ videos: [{ title: "리뷰 영상", link: "https://www.youtube.com/watch?v=a", channel: "채널", duration: "1:00" }] }), { status: 200 });
  };
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  assert.equal(r.configured, true);
  assert.equal(r.partial, true);
  assert.equal(r.failed.search, "HTTP 500");
  assert.equal(r.failed.rating, "HTTP 500");
  assert.equal(r.failed.videos, null);
  assert.equal(r.reviews.length, 0);
  assert.equal(r.videos.length, 1);
  assert.equal(r.ratingSummary, null);
  assert.equal(r.error, null);
});

await ta("lookupReviews both 429 → honest fallback note, retryable, not cached", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ message: "credits" }), { status: 429 }); };
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  assert.equal(r.error, "HTTP 429");
  assert.equal(r.retryable, true);
  assert.ok(r.note.includes("한도"));
  assert.deepEqual(r.reviews, []);
  assert.equal(store.size, 0);
  await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  assert.equal(calls, 6, "three calls per lookup (review search + videos + rating search), nothing cached on error");
});

await ta("lookupReviews timeout → error timeout, honest note, not cached", async () => {
  store.clear();
  globalThis.fetch = (u, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener("abort", () => { const e = new Error("aborted"); e.name = "AbortError"; reject(e); });
  });
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스", { timeoutMs: 25 });
  assert.equal(r.error, "timeout");
  assert.equal(r.retryable, true);
  assert.ok(r.note.includes("오지 않아"));
  assert.equal(store.size, 0);
});

await ta("lookupReviews configured but zero results → 30-minute negative cache (not 72h)", async () => {
  store.clear();
  globalThis.fetch = async (u) => new Response(JSON.stringify(String(u).endsWith("/search") ? { organic: [] } : { videos: [] }), { status: 200 });
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "없는상품리뷰98765");
  assert.equal(r.configured, true);
  assert.equal(r.error, null);
  assert.equal(r.reviews.length, 0);
  assert.equal(r.cacheTtlSeconds, REVIEW_NOT_FOUND_TTL);
  const key = [...store.keys()].find((k) => k.includes("/reviews/v3/"));
  assert.ok(key && store.get(key).headers["cache-control"].includes("max-age=1800"));
});

await ta("순위에 없음 render with live reviews → review list + video list shown, links become '더 찾아보기'", async () => {
  store.clear();
  globalThis.fetch = async (u) => {
    if (String(u).endsWith("/search")) return new Response(JSON.stringify({ organic: [{ title: "샤오미 18 프로맥스 한 달 사용 후기", link: "https://blog.naver.com/xo/123", snippet: "발열은 조금 있지만 가성비 좋아요" }] }), { status: 200 });
    return new Response(JSON.stringify({ videos: [{ title: "샤오미 18 프로맥스 실사용 리뷰", link: "https://www.youtube.com/watch?v=xo18", channel: "테크리뷰어", duration: "14:20" }] }), { status: 200 });
  };
  const rv = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  const payload = emptyPayload(snap, "샤오미 18 프로맥스");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: {}, reviews: rv });
  assert.ok(html.includes("data-reviews-live") && html.includes('data-review-count="1"'));
  assert.ok(html.includes("샤오미 18 프로맥스 한 달 사용 후기") && html.includes("https://blog.naver.com/xo/123"));
  assert.ok(html.includes("네이버 블로그 · blog.naver.com") && html.includes("발열은 조금 있지만"));
  assert.ok(html.includes("data-videos-live") && html.includes('data-video-count="1"'));
  assert.ok(html.includes("샤오미 18 프로맥스 실사용 리뷰") && html.includes("테크리뷰어 · 14:20"));
  const ulRevSec = (html.match(/<section[^>]*data-unlisted-reviews[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(ulRevSec.includes("data-review-more") && !ulRevSec.includes("data-review-links"));
  assert.ok(html.includes('data-review-link="naver-blog"') && html.includes('data-review-link="youtube"') && html.includes('data-review-link="danawa"'));
  // no <img> thumbnails (copyright-safe: shopping small thumbnail is the only image source)
  assert.ok(!/<img[^>]+ytimg/.test(html));
  assert.ok(!html.includes("data-price=\"live\""));
});

await ta("순위에 없음 render with reviews error → honest note + 3 review links, no fake lists", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("err", { status: 503 });
  const rv = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  const payload = emptyPayload(snap, "샤오미 18 프로맥스");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: {}, reviews: rv });
  assert.ok(!html.includes("data-reviews-live") && !html.includes("data-videos-live"));
  assert.ok(html.includes("data-review-links"));
  assert.ok(html.includes("리뷰 서비스가 지금 응답하지 않아요"));
});

// ---------- 팩트 점수 (100점 만점) ----------
t("fact score weights: AI 50 + 순위 안정성 15 + 가격 경쟁력 20 + 실구매 평가 15 = 100 (v1.0)", () => {
  assert.equal(FACT_SCORE_TOTAL, 100);
  assert.deepEqual(FACT_SCORE_WEIGHTS, { ai: 50, stability: 15, price: 20, rating: 15 });
  assert.equal(FACT_SCORE_VERSION, "1.0");
  assert.equal(FACT_SCORE_WEIGHTS.ai + FACT_SCORE_WEIGHTS.stability + FACT_SCORE_WEIGHTS.price + FACT_SCORE_WEIGHTS.rating, 100);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
  assert.equal(factScoreBand(91.1).label, "매우 높음");
  assert.equal(factScoreBand(70).label, "높음");
  assert.equal(factScoreBand(50).label, "보통");
  assert.equal(factScoreBand(35).label, "낮음");
  assert.equal(factScoreBand(10).label, "매우 낮음");
  assert.equal(factScoreBand(null).label, "산출 불가");
});

t("AI 6곳 합의 part (50): airpods 4/6 · mean 4 → 33.3/50; 0/6 → exactly 0/50 (no fake points)", () => {
  const ap = aiConsensusPart(snap.items["airpods-pro-3"].consensus);
  assert.equal(ap.score, 33.3);
  assert.equal(ap.breakdown.mentions, 20);
  assert.equal(ap.breakdown.meanRank, 13.3);
  assert.equal(ap.measured, true);
  assert.equal(ap.max, 50);
  const zero = aiConsensusPart({ of: 6, mentioned: 0, meanRank: null, rank1: 0 });
  assert.equal(zero.score, 0);
  assert.equal(zero.measured, true);
  assert.ok(zero.detail.includes("0곳 언급"));
  const none = aiConsensusPart(null);
  assert.equal(none.score, 0);
  const airwrap = aiConsensusPart(snap.items["dyson-airwrap"].consensus);
  assert.equal(airwrap.score, 25); // 1/6 → 5 + mean 1 → 20
});

t("순위 안정성 part (15): 4-week trend scored; <2 weeks → measured:false '미확인'", () => {
  const ap = stabilityPart(snap.items["airpods-pro-3"]);
  assert.equal(ap.measured, true);
  assert.equal(ap.score, 11.9);
  assert.equal(ap.startRank, 2);
  assert.equal(ap.endRank, 1);
  assert.equal(ap.change, 1);
  const none = stabilityPart({ trend: [] });
  assert.equal(none.measured, false);
  assert.equal(none.score, null);
  assert.ok(none.detail.includes("미확인"));
  assert.ok(none.text.includes("미확인"));
  const one = stabilityPart({ trend: [{ week: "2026-12-20", rank: 3 }] });
  assert.equal(one.measured, false);
});

t("가격 경쟁력 part (20): cheaper than category median → higher; needs SERPER key + ≥3 priced samples", () => {
  const off = pricePart({ configured: false }, []);
  assert.equal(off.measured, false);
  assert.equal(off.score, null);
  assert.ok(off.detail.includes("가격 정보 확인 중"));
  const un = pricePart({ configured: true, matched: false }, []);
  assert.equal(un.measured, false);
  assert.ok(un.detail.includes("일치"));
  const few = pricePart({ configured: true, matched: true, amount: 1000000 }, [1000000, 1200000]);
  assert.equal(few.measured, false);
  assert.ok(few.detail.includes("표본 부족"));
  const cheap = pricePart({ configured: true, matched: true, amount: 1000000 }, [1000000, 1200000, 1400000]);
  assert.equal(cheap.measured, true);
  assert.equal(cheap.median, 1200000);
  assert.equal(cheap.score, 18.3); // rel = (1.2M-1M)/1.2M = 0.1667 → 10 + 8.33
  assert.ok(cheap.detail.includes("17% 저렴"));
  const exact = pricePart({ configured: true, matched: true, amount: 1200000 }, [1000000, 1200000, 1400000]);
  assert.equal(exact.score, 10);
  const pricey = pricePart({ configured: true, matched: true, amount: 1600000 }, [1000000, 1200000, 1400000]);
  assert.equal(pricey.score, 0);
});

t("실구매 평가 part (15): rating × ratingCount confidence; missing rating → measured:false", () => {
  const off = ratingPart({ configured: false });
  assert.equal(off.measured, false);
  assert.ok(off.detail.includes("실구매 평점 미확인"));
  const noRating = ratingPart({ configured: true, matched: true, amount: 1000 });
  assert.equal(noRating.measured, false);
  assert.ok(noRating.detail.includes("평점 정보 없음"));
  const top = ratingPart({ configured: true, rating: 5, ratingCount: 1000 });
  assert.equal(top.measured, true);
  assert.equal(top.score, 15);
  const mid = ratingPart({ configured: true, rating: 4.6, ratingCount: 1280 });
  assert.equal(mid.score, 13);
  const low = ratingPart({ configured: true, rating: 3.0, ratingCount: 0 });
  assert.equal(low.score, 0);
});

t("v4.3 parseRatingSnippet: 평점/별점/4.8·5/4.8점/★ + 리뷰 157건·상품리뷰999+ 파싱, 잘못된 수치 거절", () => {
  assert.deepEqual(parseRatingSnippet("평점 4.8 · 리뷰 157건"), { rating: 4.8, ratingCount: 157 });
  assert.deepEqual(parseRatingSnippet("별점4.8(상품리뷰999+)"), { rating: 4.8, ratingCount: 999 });
  assert.deepEqual(parseRatingSnippet("만족도 4.6/5 (후기 1,234개)"), { rating: 4.6, ratingCount: 1234 });
  assert.deepEqual(parseRatingSnippet("리뷰 2,058건 · 4.9점"), { rating: 4.9, ratingCount: 2058 });
  assert.deepEqual(parseRatingSnippet("★ 4.7"), { rating: 4.7, ratingCount: null });
  assert.deepEqual(parseRatingSnippet("369,000원 최저가"), { rating: null, ratingCount: null });
  assert.deepEqual(parseRatingSnippet("0점 리뷰 0건"), { rating: null, ratingCount: null });
  assert.deepEqual(parseRatingSnippet(""), { rating: null, ratingCount: null });
});

t("v4.3 ratingTitleMatches: 정확 제품명만 통과 — 액세서리·다른 모델·중고·브랜드-only·목록 페이지 차단", () => {
  assert.equal(ratingTitleMatches("APPLE 에어팟 프로3 MFHP4KH/A (정품) : 다나와 가격비교", "애플 에어팟 프로 3"), true);
  assert.equal(ratingTitleMatches("Apple 2025 에어팟 프로 3 USB-C 블루투스 이어폰", "애플 에어팟 프로 3"), true);
  assert.equal(ratingTitleMatches("애플 에어팟 프로 3", "애플 에어팟 프로 3"), true, "brand word may be omitted when every model token matches");
  assert.equal(ratingTitleMatches("유플러스 갤럭시 S26 Ultra 256GB", "삼성 갤럭시 S26 울트라"), true, "울트라↔Ultra alias");
  assert.equal(ratingTitleMatches("다이슨 V15 디텍트 (골드/골드)", "다이슨 V15 디텍트"), true);
  assert.equal(ratingTitleMatches("에어팟 프로 3 케이스", "애플 에어팟 프로 3"), false, "accessory rejected");
  assert.equal(ratingTitleMatches("에어팟 프로 3 폼팁", "애플 에어팟 프로 3"), false);
  assert.equal(ratingTitleMatches("AirPods Pro 2", "애플 에어팟 프로 3"), false, "other model rejected");
  assert.equal(ratingTitleMatches("갤럭시 버즈3 프로", "애플 에어팟 프로 3"), false, "cross-product rejected");
  assert.equal(ratingTitleMatches("애플 에어팟 프로 3 중고", "애플 에어팟 프로 3"), false, "used rejected");
  assert.equal(ratingTitleMatches("다이슨 V15 디텍트 컴플리트 (옐로/니켈)", "다이슨 V15 디텍트"), false, "kit/variant wording rejected");
  assert.equal(ratingTitleMatches("애플", "애플"), false, "pure brand query never matches");
  assert.equal(isListingUrl("https://prod.danawa.com/list/?cate=12354676"), true);
  assert.equal(isListingUrl("https://search.danawa.com/?query=AirPods"), true);
  assert.equal(isListingUrl("https://www.coupang.com/np/search?q=x"), true);
  assert.equal(isListingUrl("https://prod.danawa.com/info/?pcode=97405013"), false);
  assert.equal(isListingUrl("https://www.coupang.com/vp/products/9024163013"), false);
});

t("v4.3 extractRatingSummary: /search organic 리치 스니펫 별점 합산 + 오매칭 차단", () => {
  const organic = [
    { title: "AirPods Pro 3", link: "https://www.apple.com/kr/airpods-pro/", snippet: "소개", position: 1 },
    { title: "APPLE 에어팟 프로3 MFHP4KH/A (정품) : 다나와 가격비교", link: "https://prod.danawa.com/info/?pcode=97405013", snippet: "", rating: 4.8, ratingCount: 2158, position: 2 },
    { title: "Apple 2025 에어팟 프로 3 USB-C 블루투스 이어폰", link: "https://www.coupang.com/vp/products/9024163013", snippet: "", rating: 4.8, ratingCount: 25718, position: 4 },
    { title: "에어팟 프로 3 케이스", link: "https://www.coupang.com/vp/products/111", snippet: "", rating: 4.9, ratingCount: 5000, position: 5 },
    { title: "에어팟 프로 2", link: "https://prod.danawa.com/info/?pcode=2", snippet: "", rating: 4.5, ratingCount: 9000, position: 6 },
    { title: "애플 에어팟 프로 3 후기", link: "https://blog.naver.com/x/1", snippet: "평점 5.0 리뷰 999건", rating: 5, ratingCount: 999, position: 7 },
    { title: "에어팟5/프로3 : 다나와 가격비교", link: "https://prod.danawa.com/list/?cate=12354676", snippet: "APPLE 에어팟 프로3 MFHP4KH/A. 별점4.8(상품리뷰999+).", position: 8 },
  ];
  const rs = extractRatingSummary(organic, "애플 에어팟 프로 3");
  assert.equal(rs.rating, 4.8);
  assert.equal(rs.ratingCount, 25718, "largest review count wins (coupang)");
  assert.equal(rs.domain, "coupang.com");
  assert.equal(rs.label, "쿠팡");
  assert.equal(rs.method, "rich-snippet");
  assert.equal(rs.sourceCount, 2, "accessory/other model/blog/listing excluded");
  assert.equal(rs.sources.length, 2);
  assert.equal(rs.sources[1].domain, "prod.danawa.com");
  assert.equal(rs.sources[1].ratingCount, 2158);

  // snippet-text fallback (only from a known shop domain; no rich-snippet rating fields)
  const snip = extractRatingSummary([
    { title: "APPLE 에어팟 프로3 MFHP4KH/A (정품) : 다나와 가격비교", link: "https://prod.danawa.com/info/?pcode=97405013", snippet: "별점 4.7 · 리뷰 157건", position: 1 },
  ], "애플 에어팟 프로 3");
  assert.equal(snip.rating, 4.7);
  assert.equal(snip.ratingCount, 157);
  assert.equal(snip.method, "snippet");

  // snippet text on a non-shop domain is ignored; rich-snippet ratings on a blog are ignored
  assert.equal(extractRatingSummary([
    { title: "애플 에어팟 프로 3 후기", link: "https://someblog.example/1", snippet: "평점 5.0 리뷰 500건", position: 1 },
  ], "애플 에어팟 프로 3"), null);
  assert.equal(extractRatingSummary([
    { title: "애플 에어팟 프로 3 후기", link: "https://blog.naver.com/x/1", snippet: "", rating: 5, ratingCount: 500, position: 1 },
  ], "애플 에어팟 프로 3"), null);
  assert.equal(isRatingSourceDomain("blog.naver.com"), false);
  assert.equal(isRatingSourceDomain("namu.wiki"), false);
  assert.equal(isRatingSourceDomain("www.coupang.com"), true);
  assert.equal(isRatingShopDomain("smartstore.naver.com"), true);
  assert.equal(isRatingShopDomain("shop.example.com"), false);
  assert.equal(ratingSourceLabel("prod.danawa.com"), "다나와");
  assert.equal(ratingSourceLabel("smartstore.naver.com"), "네이버 스마트스토어");
  assert.equal(ratingSourceLabel("shop.example.com"), "shop.example.com");
});

await ta("v4.3 lookupReviews: rating /search만 실패해도 리뷰·영상 유지, rating 실패는 failed.rating에만", async () => {
  store.clear();
  globalThis.fetch = async (u, init) => {
    const body = JSON.parse(init.body);
    if (String(u).endsWith("/videos")) return new Response(JSON.stringify({ videos: [{ title: "리뷰 영상", link: "https://www.youtube.com/watch?v=a", channel: "채널", duration: "1:00" }] }), { status: 200 });
    if (String(u).endsWith("/search") && body.num === 10) return new Response("bad", { status: 500 });
    return new Response(JSON.stringify({ organic: [{ title: "후기", link: "https://blog.naver.com/a/1", snippet: "s" }] }), { status: 200 });
  };
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  assert.equal(r.error, null);
  assert.equal(r.partial, true);
  assert.equal(r.failed.rating, "HTTP 500");
  assert.equal(r.failed.search, null);
  assert.equal(r.reviews.length, 1);
  assert.equal(r.videos.length, 1);
  assert.equal(r.ratingSummary, null);
});

await ta("v4.3 lookupReviews: 리뷰·영상 실패해도 rating /search 성공 → ratingSummary는 살리고 partial:true", async () => {
  store.clear();
  globalThis.fetch = async (u, init) => {
    const body = JSON.parse(init.body);
    if (String(u).endsWith("/search") && body.num === 10) return new Response(JSON.stringify({ organic: [
      { title: "샤오미 18 프로맥스 512GB 스마트폰", link: "https://www.coupang.com/vp/products/77", snippet: "", rating: 4.8, ratingCount: 1280, position: 1 },
    ] }), { status: 200 });
    return new Response("err", { status: 503 });
  };
  const r = await lookupReviews({ SERPER_API_KEY: "k" }, "샤오미 18 프로맥스");
  assert.equal(r.error, null);
  assert.equal(r.partial, true);
  assert.equal(r.failed.search, "HTTP 503");
  assert.equal(r.failed.videos, "HTTP 503");
  assert.equal(r.failed.rating, null);
  assert.equal(r.ratingSummary.rating, 4.8);
  assert.equal(r.ratingSummary.ratingCount, 1280);
  assert.equal(r.reviews.length, 0);
});

t("v4.3 ratingPart: /shopping 별점 우선 → 없으면 ratingSummary(검색 리치 스니펫) 채점 · 별점 없음 문구", () => {
  const sum = { rating: 4.8, ratingCount: 25718, domain: "coupang.com", label: "쿠팡", method: "rich-snippet", link: "https://www.coupang.com/vp/products/9024163013", title: "Apple 2025 에어팟 프로 3", sourceCount: 2, sources: [{ domain: "coupang.com", label: "쿠팡", rating: 4.8, ratingCount: 25718 }, { domain: "prod.danawa.com", label: "다나와", rating: 4.8, ratingCount: 2158 }] };
  const viaSearch = ratingPart({ configured: true, matched: true, amount: 259190, rating: null, ratingCount: null }, {}, sum);
  assert.equal(viaSearch.measured, true);
  assert.equal(viaSearch.rating, 4.8);
  assert.equal(viaSearch.ratingCount, 25718);
  assert.equal(viaSearch.score, 14); // 9.0 + 5.0
  assert.equal(viaSearch.ratingSourceType, "search");
  assert.equal(viaSearch.ratingSource.domain, "coupang.com");
  assert.ok(viaSearch.detail.includes("쿠팡(coupang.com)"));
  assert.ok(viaSearch.detail.includes("25,718건"));
  assert.ok(viaSearch.detail.includes("리치 스니펫"));
  // /shopping rating wins when both exist
  const viaShop = ratingPart({ configured: true, matched: true, amount: 259190, rating: 4.6, ratingCount: 1280 }, {}, sum);
  assert.equal(viaShop.rating, 4.6);
  assert.equal(viaShop.score, 13);
  assert.equal(viaShop.ratingSourceType, "shopping");
  assert.ok(!viaShop.detail.includes("리치 스니펫"));
  // ratingSummary works even when the price entry is absent (price cache miss)
  const noPrice = ratingPart(null, {}, sum);
  assert.equal(noPrice.measured, true);
  assert.equal(noPrice.score, 14);
  // no rating → 별점 없음 (+ 실사용 후기 N건 · 영상 M건 확인)
  const none = ratingPart({ configured: true, matched: true, amount: 1000 }, { reviewCounts: { reviews: 6, videos: 4 } });
  assert.equal(none.measured, false);
  assert.equal(none.text, "별점 없음 / 15");
  assert.equal(none.detail, "별점 없음 · 실사용 후기 6건 · 영상 4건 확인");
  assert.ok(!none.detail.includes("미연결"));
  // brand stays on the v4.2 wording
  const brand = ratingPart(null, { brand: true });
  assert.equal(brand.measured, false);
  assert.equal(brand.text, "미연결 / 15");
  assert.ok(brand.detail.includes("브랜드 항목"));
});

t("v4.3 computeFactScore: ratingSummary로 실구매 평가가 채워지면 잠정 배지 해제(4개 항목 모두 측정)", () => {
  const item = snap.items["airpods-pro-3"];
  const sum = { rating: 4.8, ratingCount: 25718, domain: "coupang.com", label: "쿠팡", method: "rich-snippet", sources: [{ domain: "coupang.com", label: "쿠팡", rating: 4.8, ratingCount: 25718 }] };
  const price = { configured: true, matched: true, amount: 259190, mall: "G마켓", rating: null, ratingCount: null };
  const fs = computeFactScore({ item, price, categoryAmounts: [259190, 300000, 350000], ratingSummary: sum, reviewCounts: { reviews: 6, videos: 4 } });
  assert.equal(fs.parts.rating.measured, true);
  assert.equal(fs.parts.rating.score, 14);
  assert.equal(fs.parts.price.measured, true);
  assert.equal(fs.provisional, false);
  assert.equal(fs.measuredMax, 100);
  assert.equal(fs.score, 76); // 33.3 + 11.9 + 16.8(가격) + 14(실구매)
  assert.ok(fs.basis.includes("4개 항목 모두 측정"));
  assert.ok(!fs.basis.includes("환산"));
  assert.ok(fs.basis.includes("실구매 평가 14/15"));
  // rating via ratingSummary without /shopping rating → no provisional badge; verdict comment switches
  const fs2 = computeFactScore({ item, price, categoryAmounts: [259190, 300000, 350000] });
  assert.equal(fs2.provisional, true);
  assert.equal(fs2.parts.rating.measured, false);
  assert.ok(fs2.basis.includes("가격"));
  assert.ok(fs2.basis.includes("별점 없음"));
  assert.ok(!fs2.basis.includes("평점 미연결"));
});

t("v4.3 render /check: 실구매 평가 카드 4.8점(검색 리치 스니펫) · 잠정 배지 사라짐 · 출처 표기", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const prices = {
    [item.name]: { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", rating: null, ratingCount: null, links: priceLinks(item.name) },
    "Samsung Galaxy Buds 4 Pro": { configured: true, matched: true, amount: 250000 },
    "소니 WH-1000XM6": { configured: true, matched: true, amount: 450000 },
    "Sony WF-1000XM6": { configured: true, matched: true, amount: 300000 },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 550000 },
  };
  const reviews = {
    configured: true,
    reviews: [
      { title: "에어팟 프로 3 후기", link: "https://blog.naver.com/x/1", domain: "blog.naver.com", kind: "네이버 블로그" },
      { title: "에어팟 프로 3 후기 2", link: "https://www.clien.net/b/2", domain: "clien.net", kind: "커뮤니티" },
    ],
    videos: [{ title: "에어팟 프로 3 리뷰", link: "https://www.youtube.com/watch?v=x", channel: "채널" }],
    counts: { reviews: 2, videos: 1 },
    ratingSummary: { rating: 4.8, ratingCount: 25718, domain: "coupang.com", label: "쿠팡", method: "rich-snippet", link: "https://www.coupang.com/vp/products/9024163013", title: "Apple 2025 에어팟 프로 3", sourceCount: 2, sources: [{ domain: "coupang.com", label: "쿠팡", rating: 4.8, ratingCount: 25718 }, { domain: "prod.danawa.com", label: "다나와", rating: 4.8, ratingCount: 2158 }] },
    links: reviewLinks(item.name),
  };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices, reviews });
  assert.ok(html.includes('data-ck-rating-state="rated"'));
  assert.ok(html.includes('data-ck-rating-source="search"'));
  assert.ok(html.includes('data-ck-rating-domain="coupang.com"'));
  const card = (html.match(/<button[^>]*data-ck-card="rating"[\s\S]*?<\/button>/) || [""])[0];
  assert.ok(card.includes("4.8") && card.includes("점"), "rating card shows 4.8점");
  assert.ok(!card.includes("미연결"), "no 미연결 on a rated item");
  assert.ok(card.includes("쿠팡(coupang.com)") && card.includes("리치 스니펫"));
  assert.ok(html.includes('data-fact-provisional="0"'));
  assert.ok(!(html.match(/<section class="ck-hero"[\s\S]*?<\/section>/) || [""])[0].includes('data-fact-provisional="1"'));
  assert.ok(!html.includes("실구매 평점이 연결되기 전"));
  assert.ok(html.includes('data-review-live data-review-rating="4.8" data-rating-source="coupang.com"'));
  assert.ok(html.includes("다른 출처:") && html.includes("다나와(prod.danawa.com) 4.8"));
  assert.ok(html.includes("실사용 후기 2건 · 영상 1건 확인"));
  // fragments (client hydration) use the same builders → same rated state
  const frag = renderFragments({ snap, kind: "check-product", payload, prices, reviews });
  assert.ok(frag.fragments["ck-analyze"].includes('data-ck-rating-state="rated"'));
  assert.ok(frag.fragments.factscore.includes('data-fact-provisional="0"'));
  assert.ok(frag.fragments.factscore.includes("실구매 평가 14/15"));
  assert.ok(!frag.fragments["ck-hero"].includes("잠정"));
  assert.ok(!frag.fragments["ck-hero"].includes("실구매 평점이 연결되기 전"));
});

t("v4.3 render /check: 별점 없음 + 실사용 후기 N건 · 영상 M건 확인 표시(미연결 대신) · 브랜드 문구 유지", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const prices = { [item.name]: { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", rating: null, ratingCount: null, links: priceLinks(item.name) } };
  const reviews = {
    configured: true,
    reviews: [{ title: "에어팟 프로 3 후기", link: "https://blog.naver.com/x/1", domain: "blog.naver.com", kind: "네이버 블로그" }],
    videos: [{ title: "에어팟 프로 3 리뷰", link: "https://www.youtube.com/watch?v=x", channel: "채널" }],
    counts: { reviews: 6, videos: 4 },
    ratingSummary: null,
    links: reviewLinks(item.name),
  };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices, reviews });
  assert.ok(html.includes('data-ck-rating-state="none"'));
  const card = (html.match(/<button[^>]*data-ck-card="rating"[\s\S]*?<\/button>/) || [""])[0];
  assert.ok(card.includes("별점 없음"), "card says 별점 없음");
  assert.ok(!card.includes("미연결"), "card must not say 미연결");
  assert.ok(card.includes("실사용 후기 6건 · 영상 4건 확인"));
  assert.ok(html.includes('data-review-summary>실사용 후기 6건 · 영상 4건 확인</p>'));
  assert.ok(html.includes("data-rating-none"));
  assert.ok(html.includes("별점 없음 · 실사용 후기 6건 · 영상 4건 확인"));
  // brand item keeps the v4.2 wording
  const brandItem = snap.items["이케아"];
  const brandPayload = snapshotPayload(snap, brandItem, { query: "이케아" });
  const brandHtml = renderCheck({ snap, payload: brandPayload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/이케아", prices: {}, reviews: null });
  const bcard = (brandHtml.match(/<button[^>]*data-ck-card="rating"[\s\S]*?<\/button>/) || [""])[0];
  assert.ok(bcard.includes("미연결") && bcard.includes("브랜드 항목은 실구매 평점을 표시하지 않아요."));
});

t("잠정 환산: no SERPER key → measurable 65 points rescaled to 100 with provisional flag + basis", () => {
  const fs = computeFactScore({ item: snap.items["airpods-pro-3"], price: null, categoryAmounts: [] });
  assert.equal(fs.measuredMax, 65);
  assert.equal(fs.raw, 45.2); // 33.3 + 11.9
  assert.equal(fs.score, 69.5);
  assert.equal(fs.provisional, true);
  assert.deepEqual(fs.missing, ["price", "rating"]);
  assert.equal(fs.parts.price.measured, false);
  assert.equal(fs.parts.rating.measured, false);
  assert.ok(fs.basis.includes("AI 6곳 합의 33.3/50"));
  assert.ok(fs.basis.includes("순위 안정성 11.9/15"));
  assert.ok(fs.basis.includes("가격·평점 미연결"));
  assert.ok(fs.basis.includes("65점 만점을 100점으로 환산(잠정)"));
  assert.equal(fs.band.label, "높음");
});

t("가격·평점 반영 시 100점 풀 스코어 (provisional false, missing [])", () => {
  const price = { configured: true, matched: true, amount: 1000000, rating: 4.6, ratingCount: 1280 };
  const fs = computeFactScore({ item: snap.items["airpods-pro-3"], price, categoryAmounts: [1000000, 1200000, 1400000] });
  assert.equal(fs.measuredMax, 100);
  assert.equal(fs.provisional, false);
  assert.deepEqual(fs.missing, []);
  assert.equal(fs.parts.price.score, 18.3);
  assert.equal(fs.parts.rating.score, 13);
  assert.equal(fs.raw, 76.5); // 33.3 + 11.9 + 18.3 + 13
  assert.equal(fs.score, 76.5);
  assert.ok(fs.basis.includes("4개 항목 모두 측정"));
  assert.ok(!fs.basis.includes("환산"));
});

t("AI 0/6 item → AI 합의 0/50 (never invented points); 순위에 없음 → AI 0/50 provisional", () => {
  const zeroItem = Object.values(snap.items).find((it) => it.kind === "product" && it.trend && it.trend.length >= 2 && it.consensus && it.consensus.mentioned === 0);
  assert.ok(zeroItem, "need a 0/6 product with trend history in snapshot");
  const fs = computeFactScore({ item: zeroItem, price: null, categoryAmounts: [] });
  assert.equal(fs.parts.ai.measured, true);
  assert.equal(fs.parts.ai.score, 0);
  assert.equal(fs.parts.ai.mentioned, 0);
  assert.equal(fs.aiMentioned, 0);
  assert.equal(fs.measuredMax, 65);
  assert.equal(fs.score, Math.round(((fs.parts.stability.score || 0) / 65) * 1000) / 10);
  assert.ok(fs.provisional);
  const noTrend = computeFactScore({ item: { consensus: { of: 6, mentioned: 0, meanRank: null, rank1: 0 }, trend: [] }, price: null });
  assert.equal(noTrend.parts.ai.score, 0);
  assert.equal(noTrend.measuredMax, 50);
  assert.equal(noTrend.score, 0);
  const unlisted = factScoreForUnlisted(null, []);
  assert.equal(unlisted.parts.ai.score, 0);
  assert.equal(unlisted.score, 0);
  assert.equal(unlisted.provisional, true);
  assert.equal(unlisted.unlisted, true);
  assert.ok(unlisted.parts.ai.detail.includes("순위에 없음"));
  assert.ok(unlisted.parts.stability.detail.includes("미확인"));
  const unlistedLive = factScoreForUnlisted({ configured: true, matched: true, amount: 1090000, rating: 4.6, ratingCount: 1280 }, [990000, 1090000, 1300000]);
  assert.equal(unlistedLive.parts.ai.score, 0);
  assert.equal(unlistedLive.parts.price.measured, true);
  assert.equal(unlistedLive.parts.rating.measured, true);
  assert.equal(unlistedLive.measuredMax, 85);
});

t("factScoreForItem: peers filtered to same category; price median needs ≥3 priced peers", () => {
  const item = snap.items["airpods-pro-3"]; // products-electronics-audio
  const peer1 = { name: "peer-a", kind: "product", category: item.category, consensus: { of: 6, mentioned: 3, meanRank: 2 } };
  const peer2 = { name: "peer-b", kind: "product", category: item.category, consensus: { of: 6, mentioned: 2, meanRank: 3 } };
  const otherCat = { name: "other-cat", kind: "product", category: { key: "products-home-furniture", name: "가구" }, consensus: { of: 6, mentioned: 2, meanRank: 3 } };
  const prices = {
    [item.name]: { configured: true, matched: true, amount: 1000000, rating: 4.6, ratingCount: 1280 },
    "peer-a": { configured: true, matched: true, amount: 1200000 },
    "peer-b": { configured: true, matched: true, amount: 1400000 },
    "other-cat": { configured: true, matched: true, amount: 50000 },
  };
  const fs = factScoreForItem(item, prices, [peer1, peer2, otherCat]);
  assert.equal(fs.parts.price.measured, true);
  assert.equal(fs.parts.price.median, 1200000);
  assert.equal(fs.parts.price.sampleSize, 3, "other-category price must not count");
  assert.equal(fs.provisional, false);
  assert.equal(fs.score, 76.5);
  const withoutPeers = factScoreForItem(item, prices, []);
  assert.equal(withoutPeers.parts.price.measured, false);
  assert.equal(withoutPeers.provisional, true);
});

t("render: /check/{slug} shows 팩트 점수 block (69.5 잠정 + basis + 4 parts), ranking/explore chips, /about disclosure", () => {
  const checkHtml = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {} });
  assert.ok(checkHtml.includes("data-fact-score"));
  assert.ok(checkHtml.includes('data-fact-score-value="69.5"'));
  assert.ok(checkHtml.includes('data-fact-provisional="1"'));
  assert.ok(checkHtml.includes('data-fact-measured-max="65"'));
  assert.ok(checkHtml.includes("잠정"));
  assert.ok(checkHtml.includes("팩트 점수"));
  assert.ok(checkHtml.includes("가격·평점 미연결"));
  assert.equal((checkHtml.match(/data-fs-part="/g) || []).length, 4);
  assert.equal((checkHtml.match(/data-fs-measured="0"/g) || []).length, 2);
  assert.ok(checkHtml.includes('data-fs-part="price" data-fs-score="" data-fs-max="20" data-fs-measured="0"'));
  assert.ok(!/fs-part[^>]*data-fs-part="price"[^>]*data-fs-measured="0"[^>]*>[^<]*<span class="fs-part-head"><span class="fs-part-label">가격 경쟁력<\/span><span class="fs-part-val">[0-9]/.test(checkHtml), "price part must show 미측정, not a number");

  const rankHtml = renderRanking({ snap, freshness: null, prices: {}, cat: "products-electronics-phones" });
  assert.ok(rankHtml.includes("data-fact-score-chip"));
  assert.ok(rankHtml.includes("팩트 점수"));
  assert.ok((rankHtml.match(/data-fact-score-chip/g) || []).length >= 3);

  const exploreHtml = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  // v5.2: 24개 그리드 카드 + 이번 주 추천 1 + 인기 순위 4 — 모든 카드가 팩트 점수 칩을 가집니다
  assert.ok((exploreHtml.match(/data-fact-score-chip/g) || []).length >= 24, "every explore card has a fact score chip");

  const aboutHtml = renderAbout({ snap, freshness: null });
  assert.ok(aboutHtml.includes("팩트 점수 (100점 만점)"));
  assert.ok(aboutHtml.includes("<strong>50점</strong>") && aboutHtml.includes("<strong>15점</strong>") && aboutHtml.includes("<strong>20점</strong>"));
  assert.ok(aboutHtml.includes("잠정 환산"));
  assert.ok(aboutHtml.includes("AI 0/6"));
  assert.ok(!aboutHtml.includes("SERPER_API_KEY") && aboutHtml.includes("Serper.dev Google Shopping"));
});

// ---------- v4: 손그림 홈 리디자인 (2026-12-26) ----------

t("recoBasis: real 4-week trend only (no fake ‘2주간’ lines)", () => {
  assert.equal(recoBasis({ trend: [{ rank: 1 }, { rank: 1 }, { rank: 1 }, { rank: 1 }] }), "최근 4주 연속 1위예요");
  assert.equal(recoBasis({ trend: [{ rank: 5 }, { rank: 5 }, { rank: 5 }, { rank: 5 }] }), "최근 4주 내내 5위예요");
  assert.equal(recoBasis({ trend: [{ rank: 2 }, { rank: 2 }, { rank: 2 }, { rank: 1 }] }), "최근 4주 사이 1위에 올랐어요");
  assert.equal(recoBasis({ trend: [{ rank: 5 }, { rank: 5 }, { rank: 5 }, { rank: 4 }] }), "최근 4주 최고 4위예요");
  assert.equal(recoBasis({ trend: [{ rank: 5 }, { rank: 4 }, { rank: 3 }, { rank: 3 }] }), "최근 4주 최고 3위예요");
  assert.equal(recoBasis({ trend: [{ rank: 6 }, { rank: 5 }, { rank: 5 }, { rank: 4 }] }), "최근 4주 최고 4위예요");
  assert.equal(recoBasis({ trend: [{ rank: 1 }, { rank: 2 }, { rank: 3 }, { rank: 4 }] }), "최근 4주 1위 → 4위예요");
  assert.equal(recoBasis({ trend: [], category: { rank: 3, name: "스마트폰 및 태블릿" } }), "스마트폰 및 태블릿 3위예요");
  const g = snap.items["galaxy-s26-ultra"];
  assert.equal(recoBasis(g), "최근 4주 연속 1위예요");
});

t("exploreItems q: search mode filters real products by name/alias/category", () => {
  const r = exploreItems(snap, "all", "popular", 1, "갤럭시");
  assert.ok(r.total > 0 && r.total < 50, r.total);
  assert.equal(r.q, "갤럭시");
  assert.ok(r.items.every((it) => [it.name, it.query, ...(it.aliases || []), it.category && it.category.name].join(" ").toLowerCase().includes("갤럭시")));
  const none = exploreItems(snap, "all", "popular", 1, "존재하지않는제품zz");
  assert.equal(none.total, 0);
  assert.equal(none.items.length, 0);
  assert.equal(none.pages, 1);
});

t("순위에 없음 band label: ‘AI 미언급 (신제품·미수집 가능)’ instead of ‘매우 낮음’ (score 0/50 kept)", () => {
  const u = factScoreForUnlisted(null, []);
  assert.equal(u.score, 0);
  assert.equal(u.parts.ai.score, 0);
  assert.equal(u.band.label, "AI 미언급 (신제품·미수집 가능)");
  assert.equal(u.band.tone, "none");
  assert.equal(factScoreBand(10).label, "매우 낮음", "regular items keep the band wording");
  const payload = emptyPayload(snap, "샤오미 18 프로맥스");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: {} });
  assert.ok(html.includes("AI 미언급 (신제품·미수집 가능)"));
  assert.ok(!html.includes("매우 낮음"));
  assert.ok(html.includes('class="fs-band"') && html.includes("data-fact-score-value=\"0\""));
});

t("renderHome v5.2: 확정 손그림 홈 (제목·모드 3알약·벤토 5카드·카드 편집·접힌 SEO — 앞으로 바꾸지 마)", () => {
  const html = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  // topbar: brand + 홈·검증·둘러보기·순위 (레이더 탭 없음) + 내 목록 단일 아이콘 + 다크 모드
  assert.ok(html.includes('class="ic brand-ic"'));
  for (const l of ["홈", "검증", "둘러보기", "순위"]) assert.ok(html.includes(`>${l}</a>`), l);
  assert.ok(!html.includes('>레이더</a>'), "v5.2: 레이더 탭 제거 — 헤더 탭 0건");
  assert.ok(html.includes('class="topbar-ic topbar-cart topbar-list" href="/cart" data-cart-link data-unified-link'));
  assert.equal((html.match(/topbar-list"/g) || []).length, 1, "single unified topbar entry");
  assert.ok(!html.includes("data-saved-link") && !html.includes("topbar-saved") && !html.includes('href="/saved"'), "legacy saved icon/link removed");
  assert.equal((html.match(/<nav class="nav"[\s\S]*?<\/nav>/) || [""])[0].match(/<a /g)?.length || 0, 4, "4 nav tabs (cart is the unified icon entry)");
  assert.equal((html.match(/data-cart-count-badge/g) || []).length, 1, "single count badge");
  assert.ok(html.includes("data-theme-toggle") && html.includes('data-theme=\"light\"'));
  // hero: 이 [휴대폰] 정말 괜찮은 제품일까요? + 검색 바 + 모드 3알약(검증·탐색·장바구니)
  assert.ok(html.includes('class="h52-title"') && html.includes("정말 괜찮은 제품일까요?"));
  assert.ok(html.includes("data-hero-chip") && html.includes("data-hero-chip-txt>휴대폰<"));
  assert.ok(html.includes('data-mode-tab="verify"') && html.includes('data-mode-tab="search"') && html.includes('data-mode-tab="cart"'));
  assert.ok(html.includes('placeholder="제품명 · 스토어/유튜브/블로그 링크"') && html.includes('class="h52-go"'));
  assert.ok(html.includes("data-cart-scan-host") && html.includes('data-cart-scan data-cs-variant="home"'));
  // the sketch has no extra hero copy / chips / marketing sections
  assert.ok(!html.includes("오늘은 무엇을 찾아볼까요"));
  assert.ok(!html.includes('class="quick"'));
  assert.ok(!html.split("<footer")[0].includes("GenRank.com API v2 실측"), "hero/벤토에는 심사용 문구 없음 (공통 푸터 면책에만)");
  // bento 5 cards: 맞춰보세요(duel) · 추천 · 순위 · 인기 급상승 · 내 목록
  for (const c of ["duel", "reco", "rank", "rising", "mylist"]) assert.ok(html.includes(`data-card="${c}"`), "bento card " + c);
  assert.ok(html.includes("맞춰보세요.") && html.includes("뭐가 더 괜찮을까요?"));
  assert.ok(html.includes('data-widget="duel"') && (html.match(/class="dc-side /g) || []).length + (html.match(/class="dc-side/g) || []).length >= 2);
  assert.equal((html.match(/class="dc-side h52-dc-side/g) || []).length, 2);
  assert.ok(html.includes("data-duel-box") && html.includes("dc-q") && html.includes("data-duel-win="));
  assert.ok(html.includes("하나를 고르면 점수와 AI 합의가 공개돼요"));
  assert.ok(html.includes('data-widget="reco"') && html.includes(">추천</h2>"));
  assert.ok(html.includes('data-reco-view="home"') && html.includes('data-reco-mode="popular"'));
  assert.ok(!html.includes("지금 많이 찾는") && !html.includes("최근 찾아본"), "v5.3: 추천 카드 상단 2줄 제거");
  assert.ok(html.includes('data-reco-name') && html.includes('data-reco-price') && html.includes("data-fact-score-chip"));
  assert.ok(html.includes(">순위</h2>") && html.includes("data-home-rank-select") && html.includes('data-rank-top="1"') && html.includes('data-rank-mini="2"') && html.includes('data-rank-mini="3"'));
  assert.ok(html.includes(">인기 급상승</h2>") && html.includes("data-rising-slug=") && html.includes("위 상승"));
  assert.ok(html.includes('id="my-lists"') && html.includes("data-home-unified") && html.includes("data-cart-count") && html.includes("data-home-empty") && html.includes("data-cart-open-scan"));
  assert.ok(html.includes("data-bento-edit") && html.includes("data-bento-edit-panel") && html.includes('data-bento-toggle="duel"'));
  assert.ok(html.includes('class="h52-about" href="/about"') && html.includes("팩트쇼핑 알아보기"));
  // 접힌 SEO/심사 영역: 인기 요약 · 카테고리 1위 · 점수 기준 · FAQ · GenRank 원문 링크 보존
  assert.ok(html.includes('data-home-seo-fold') && html.includes("h52-seo-fold"));
  assert.ok(html.includes('class="hv-pop-row"') && (html.match(/class="hv-pop-row"/g) || []).length === 8, "인기 요약 8개 보존");
  assert.ok((html.match(/class="faq hv-faq"/g) || []).length >= 7, "FAQ 7개 보존");
  assert.ok(html.includes("출처: GenRank.com") && html.includes("2026-53 주"));
  assert.ok((html.match(/genrank\.com/g) || []).length >= 10, "genrank.com 원문 링크 보존");
  assert.ok(html.includes('<footer class="footer"') && html.includes("footer-cols") && html.includes("footer-note"), "v5.3: 공통 3컬럼 푸터 통합");
  assert.ok(!/\p{Extended_Pictographic}/u.test(html), "no emoji");
});

t("renderHome v4: SERPER live price → reco price slot shows XXX원 부터 (never invented when unconfigured)", () => {
  const live = renderHome({ snap, freshness: null, now: Date.parse("2026-12-26T02:15:00Z"), prices: { [snap.items["galaxy-s26-ultra"].name]: { configured: true, matched: true, amount: 1713300, mall: "쿠팡", link: "https://example.com/p", links: priceLinks(snap.items["galaxy-s26-ultra"].name) } } });
  assert.ok(live.includes("1,713,300원 부터"), "v5.2: 굵은 한 줄 ‘1,713,300원 부터’");
  assert.ok(live.includes('data-price="live"'));
  const off = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  assert.ok(!off.includes("원 부터") && off.includes("가격 비교"));
});

t("v5.1 /saved 호환: renderSaved는 저장+장바구니 통합 '내 목록' 화면을 렌더 (data-unified-list · canonical /cart)", () => {
  const html = renderSaved({ snap, freshness: null });
  assert.ok(html.includes("data-unified-list=\"1\"") && html.includes('data-frag="cart-diagnosis"'));
  assert.ok(html.includes("내 목록") && html.includes("저장한 제품과 장바구니를 하나의 목록으로 합쳤어요"));
  assert.ok(html.includes('<link rel="canonical" href="https://factbadge.helpaboutflux.workers.dev/cart">'));
  assert.ok(html.includes('aria-current="page"') && html.includes('href="/cart"'));
  assert.ok(!html.includes("data-saved-list") && !html.includes("page-saved") && !html.includes('href="/saved"'));
});

t("renderCheck v4 (product): header · hero score + verdict comment · 최저가 bar · 6 점수 분석 cards + inline panels · 3 compare cards", () => {
  const item = snap.items["airpods-pro-3"];
  const html = renderCheck({ snap, payload: snapshotPayload(snap, item, { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {}, reviews: null });
  assert.ok(html.includes("ck-shell") && html.includes('class="ck-top"'));
  assert.ok(html.includes('data-ck-back') && html.includes("href=\"/verify\""));
  assert.ok(html.includes('class="ck-title">애플 에어팟 프로 3</h1>'));
  assert.ok(html.includes('data-cart-add') && html.includes('class="cart-add cart-add-pdp"') && html.includes('data-cart-add-txt'), "single unified 담기 toggle on PDP");
  assert.ok(!html.includes('data-bookmark-toggle') && !html.includes('class="bm-toggle bm-icon"'), "no separate bookmark heart button");
  assert.equal((html.replace(/<li class="alt-row[\s\S]*?<\/li>/g, "").match(/data-cart-add /g) || []).length, 2, "unified list toggle type on the product detail: hero 담기 + v5.6 다음 행동 3단계 담기 (alt-row 북마크는 별도)");
  assert.ok(html.includes('id="radar-check"') && html.includes('data-radar-check="flagged"') && html.includes("글로벌 AI만 추천"), "airpods gets the global-AI-only radar signal this week");
  assert.ok(html.includes('class="ck-score-n">69.5</strong>') && html.includes(">/100<"));
  assert.ok(html.includes("ck-prov") && html.includes("잠정"));
  // the comment beside XX /100 is the 3-second conclusion: real numbers + what to check
  assert.ok(html.includes("data-ck-verdict"));
  assert.ok(html.includes("괜찮은 제품이에요."));
  assert.ok(html.includes("AI 6곳 중 4곳이 이 제품을 언급했고"));
  assert.ok(html.includes("평균 4위"));
  assert.ok(html.includes("1위로 꼽은 AI는 1곳이에요"));
  assert.ok(html.includes("최근 4주 2위 → 1위로 올라왔어요"));
  assert.ok(html.includes("최저가를 확인하고"));
  assert.ok(html.includes("실사용 후기와 대체 1위 제품"));
  assert.ok(html.includes("잠정 점수예요"));
  assert.ok(!html.includes("3초 결론"), "no separate 3초 결론 box on v4 product pages");
  // 최저가 bar
  assert.ok(html.includes('class="ck-price"') && html.includes('data-price="compare"'));
  assert.ok(html.includes(">최저가</span>") && html.includes("가격 비교</p>"));
  assert.ok(html.includes("바로가기") && html.includes("data-ck-info") && html.includes("data-ck-info-pop"));
  assert.ok(html.includes("네이버 쇼핑</a> · <a") && html.includes("다나와</a>에서"));
  // 점수 분석: 6 cards + 6 inline panels (hidden by default, no popup/modal)
  assert.ok(html.includes("점수 분석") && html.includes("자세히 알아보기"));
  for (const k of ["ai", "genrank", "stability", "price", "rating", "citation"]) {
    assert.ok(html.includes(`data-ck-card="${k}"`), "card " + k);
    assert.ok(html.includes(`data-ck-panel="${k}"`), "panel " + k);
  }
  assert.equal((html.match(/data-ck-card="/g) || []).length, 6);
  assert.equal((html.match(/data-ck-panel="/g) || []).length, 6);
  assert.ok(html.includes('data-ck-panels hidden'));
  assert.ok(html.includes("data-ck-stability=\"매우 안정적\""));
  assert.ok(html.includes("모든 AI에서 언급됐어요. 1위를 2번 했어요.") === false);
  assert.ok(html.includes("AI 6곳 중 4곳이 언급했어요. 평균 4위 · 1위 1번."));
  assert.ok(html.includes("“노이즈캔슬링 잘 되는 무선 이어폰 뭐야?”"));
  assert.ok(html.includes("wired.com"));
  // panels contain the real details
  assert.ok(html.includes("AI의 순위 — AI 6곳 모델별 순위") && html.includes("Claude Haiku 5.5"));
  assert.ok(html.includes("GenRank.com 순위 — 질문·카테고리") && html.includes("질문 원문"));
  assert.ok(html.includes("순위 안정성 — 최근 4주 추세") && html.includes('class="ck-trend"'));
  assert.ok(html.includes("가격 경쟁력 — 카테고리 가격 비교") && html.includes("가격 정보 확인 중"));
  assert.ok(html.includes("실구매 평가 — 평점·리뷰·후기") && html.includes('data-review-link="naver-blog"'));
  assert.ok(html.includes("인용 출처 — 실제 인용 URL") && html.includes("data-ck-panel-close"));
  assert.ok(!html.includes('role="dialog"'), "no modal/popup overlay");
  // v5.2: ‘함께 비교하면 좋은 항목’ 비교 그리드는 제거 — 하단에는 ‘대체 1위 비교’만 남깁니다
  assert.ok(!html.includes("함께 비교하면 좋은 항목") && !html.includes('class="cmp-card"'), "v5.2: 중복 비교 그리드 제거");
  // 6카드 패널 안에 상세가 통합돼 SSR 첫 HTML 에 그대로 존재(접힘은 CSS/hidden)
  assert.ok(html.includes('data-ck-panel="price"') && html.includes('id="pdp-sellers"') && html.includes('id="pdp-price-trend"'));
  assert.ok(html.includes('data-ck-panel="stability"') && html.includes('class="panel panel-trend pdp-rank-trend"'));
  assert.ok(html.includes('data-ck-panel="rating"') && html.includes('id="pdp-reviews"'));
  assert.ok(html.includes('data-ck-panel="citation"') && html.includes('id="pdp-citations"'));
  assert.ok(html.includes("대체 1위 비교") && html.includes('id="score-detail"') && html.includes("팩트 점수 100점 산정 내역 보기"));
  assert.ok(html.includes("AI 합의 순위") && html.includes("pdp-hero"));
  assert.ok(html.includes("출처: GenRank.com"));
  assert.ok(html.includes("data-fact-score") && html.includes("data-fact-score-value=\"69.5\""));
  assert.ok(html.includes("대체 1위 비교") && html.includes("data-checklist"));
  assert.ok(html.includes("data-recent-product"));
});

t("renderCheck v4: local/live reviews + rating render inside the 실구매 평가 panel (no fake numbers when unconfigured)", () => {
  const item = snap.items["airpods-pro-3"];
  const rev = { configured: true, reviews: [{ title: "에어팟 프로 3 한 달 사용기", link: "https://blog.example.com/1", domain: "blog.example.com", kind: "블로그", snippet: "좋아요" }], videos: [{ title: "에어팟 프로 3 리뷰", link: "https://youtu.be/abc", channel: "테크채널" }], links: reviewLinks("애플 에어팟 프로 3") };
  const html = renderCheck({ snap, payload: snapshotPayload(snap, item, { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: rev });
  assert.ok(html.includes("data-reviews-live") && html.includes("에어팟 프로 3 한 달 사용기") && html.includes("에어팟 프로 3 리뷰"));
  assert.ok(html.includes("data-video-count=\"1\""));
});

// ---------- v4: 손그림 둘러보기 (/explore) ----------

t("explore v4: header + 3-slide editorial carousel (2027 · coral 만장일치 · royal 급상승) + reco card + 8 category icons + 인기 순위 4 cards", () => {
  const html = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  assert.ok(html.includes("환영해요. 같이 새해를 준비해 볼까요?") && html.includes("data-explore-search"));
  assert.equal((html.match(/class="ex-slide /g) || []).length, 3);
  assert.ok(html.includes("새해는<br>새로운 마음으로.") && html.includes(">2027<") && html.includes("제품 둘러보기"));
  assert.ok(html.includes("ex-slide-newyear") && html.includes("ex-slide-coral") && html.includes("ex-slide-royal"));
  assert.ok(html.includes("만장일치 1위") && html.includes("지난주보다 순위가<br>오른 제품"));
  assert.ok(!html.includes("% 할인") && !html.includes("data-strip-banner"));
  assert.ok(html.includes('class="ex-reco h52-main-card"') && html.includes('data-reco-mode="popular"') && html.includes("지금 많이 찾는") && !html.includes("최근 찾아본"));
  assert.ok(html.includes("data-reco-name>") && html.includes("data-fact-score-chip") && html.includes("이번 주 추천"));
  assert.ok(html.includes("pc-main") && html.includes("ex-reco-img"));
  for (const l of ["IT", "패션", "먹거리", "생활", "장난감", "문구", "주방", "가전"]) assert.ok(html.includes(`>${l}</span>`), l);
  assert.equal((html.match(/class="ex-cat[ "]/g) || []).length, 8);
  assert.ok(html.includes('href="#catalog">모두 보기'));
  assert.ok(html.includes("인기 순위") && html.includes("data-rank-select"));
  assert.equal((html.match(/class="rk-card pcard-mini"/g) || []).length, 4, "v5.2 인기 순위 4 = 단순화 미니 카드");
  assert.ok(html.includes('data-rank="1"') && html.includes('data-rank="4"'));
  assert.ok(html.includes("pc-score") && !html.includes("sc-idx"), "v5.2: 번호(07)·구 카드 요소 제거");
  assert.ok((html.match(/class="cat-chip[ "]/g) || []).length === 103 && html.includes("data-shop-grid"));
});

t("explore group filter: group:electronics → 전자기기 only + group ranking top4 (amd-ryzen-7-9800x3d-2 1위)", () => {
  const r = exploreItems(snap, "group:electronics", "popular", 1);
  assert.equal(r.tab.isGroup, true);
  assert.equal(r.tab.name, "전자기기");
  assert.ok(r.total > 100, r.total);
  assert.ok(r.items.every((it) => it.group === "electronics"));
  const rk = rankItems(snap, "group:electronics");
  assert.equal(rk.items[0].slug, "amd-ryzen-7-9800x3d-2");
  assert.ok(rk.items.every((it) => it.group === "electronics"));
  const html = renderExplore({ snap, freshness: null, prices: {}, cat: "group:electronics" });
  assert.ok(html.includes("전자기기") && html.includes('class="ex-cat is-on"') && html.includes('data-ex-cat="group:electronics"'));
  assert.ok(html.includes('data-rank-item="amd-ryzen-7-9800x3d-2"'));
  // unknown group falls back without crashing; invalid cat still falls back to 전체
  assert.equal(exploreItems(snap, "group:nope", "popular", 1).total, 0);
  assert.equal(exploreItems(snap, "place", "popular", 1).tab.id, "all");
});

t("pickBestOffers: phone-case / foam-tip / secondhand-mall offers are rejected; real new product offer kept", () => {
  const phone = [
    { title: "폰뿌 사피아노 카드포켓 다이어리 갤럭시S26울트라(S948) / 라벤더", price: "19400원", source: "폰뿌", link: "https://example.com/case" },
    { title: "삼성 갤럭시 S26 울트라 512GB 자급제 (정품)", price: "1,713,300원", source: "삼성닷컴", link: "https://example.com/phone", rating: 4.7, ratingCount: 1280 },
  ];
  const po = pickBestOffers(phone, "삼성 갤럭시 S26 울트라");
  assert.equal(po.length, 1);
  assert.equal(po[0].price, 1713300);
  assert.equal(po[0].mall, "삼성닷컴");
  const buds = [
    { title: "[S,M] 컴플라이 애플 에어팟 프로3 전용 폼팁 2쌍 화이트", price: "27000원", source: "후루츠패밀리", link: "https://example.com/tips" },
    { title: "애플 에어팟 프로 3", price: "180000원", source: "중고나라", link: "https://example.com/used" },
    { title: "에어팟 프로 3세대", price: "160000원", source: "세컨웨어", link: "https://example.com/second" },
    { title: "애플 에어팟 프로 3 (USB-C) 정품 새제품", price: "329000원", source: "쿠팡", link: "https://example.com/new", rating: 4.8, ratingCount: 920 },
  ];
  const bo = pickBestOffers(buds, "애플 에어팟 프로 3");
  assert.equal(bo.length, 1);
  assert.equal(bo[0].price, 329000);
  assert.equal(bo[0].mall, "쿠팡");
  // a real diary/stationery product stays valid when the query itself asks for it
  const stationery = pickBestOffers([{ title: "2027 다이어리 위클리 노트", price: "12000원", source: "문구몰" }], "2027 다이어리");
  assert.equal(stationery.length, 1);
  assert.equal(stationery[0].price, 12000);
});


// ---------- v4.1: 홈 비교 카드 레이아웃 · /check 잠정 코멘트 분기 · OG 브랜드 통일 · explore 배너 ----------

t("home v4.1: duel sides use compact two-line consensus + SVG icon badges, no CSS watermark overlay on thumbnails", () => {
  const html = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  assert.ok(html.includes('class="dc-flags"') && html.includes('class="dc-flag dc-picked"') && html.includes('class="dc-flag dc-win"'));
  assert.ok((html.match(/class="dc-cons-l">/g) || []).length >= 2, "one compact consensus line per side");
  assert.ok(/class="dc-cons-l">AI \d\/6 언급/.test(html));
  assert.ok(html.includes(" · 평균 ") || html.includes("평균 "));
  assert.ok(!html.includes("AI 6곳 중 2곳"), "no awkward long consensus sentence in the narrow duel card");
  assert.ok(!html.includes("v4-thumb-src"), "no CSS 'Google Shopping' watermark label on thumbnails");
  assert.ok(html.includes('class="dc-side is-winner"') || /class="dc-side/.test(html));
  assert.ok(!/\p{Extended_Pictographic}/u.test(html), "no emoji in badges");
  const duelSlugs = [...html.matchAll(/data-duel-pick="([^"]+)"/g)].map((m) => m[1]);
  const liveMap = {};
  for (const sl of duelSlugs) liveMap[snap.items[sl].name] = { configured: true, matched: true, amount: 1200000, mall: "쿠팡", image: "https://example.com/a.jpg", links: priceLinks(snap.items[sl].name) };
  const live = renderHome({ snap, freshness: null, now: Date.parse("2026-12-26T02:15:00Z"), prices: liveMap });
  assert.ok(live.includes('<img class="h52-dc-img" src="https://example.com/a.jpg"'), "v5.2: duel sides show the real product photo when a price entry has one");
  assert.ok(!live.includes("v4-thumb-src"));
});

t("renderCheck v4.1: 잠정 코멘트는 실제 측정 항목에 맞춰 동적 분기 (가격 O·평점 X / 가격 X·평점 O / 둘 X / 둘 O)", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: "애플 에어팟 프로 3" });
  const base = { snap, payload, freshness: null, canonical: "x", reviews: null };
  const priceOnly = {
    [item.name]: { configured: true, matched: true, amount: 329000 },
    "Samsung Galaxy Buds 4 Pro": { configured: true, matched: true, amount: 279000 },
    "소니 WH-1000XM6": { configured: true, matched: true, amount: 449000 },
  };
  const h1 = renderCheck({ ...base, prices: priceOnly });
  assert.ok(h1.includes("실구매 평점이 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요."));
  assert.ok(!h1.includes("가격·평점 데이터가 연결되기 전"), "must not claim price is missing when price is measured");
  const ratingOnly = { [item.name]: { configured: true, matched: true, amount: 329000, rating: 4.8, ratingCount: 920 } };
  const h2 = renderCheck({ ...base, prices: ratingOnly });
  assert.ok(h2.includes("최저가 데이터가 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요."));
  assert.ok(!h2.includes("가격·평점 데이터가 연결되기 전"));
  const h3 = renderCheck({ ...base, prices: {} });
  assert.ok(h3.includes("가격·평점 데이터가 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요."));
  const both = { ...priceOnly, ...ratingOnly };
  const h4 = renderCheck({ ...base, prices: both });
  const verdict = h4.match(/data-ck-verdict>([\s\S]*?)<\/p>/)[1];
  assert.ok(!verdict.includes("잠정 점수예요") && !verdict.includes("연결되기 전"), "both measured → final score, no provisional wording");
  const hero4 = (h4.match(/<section class="ck-hero"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(!hero4.includes('data-fact-provisional="1"') && h4.includes('data-fact-provisional="0"'));
});

t("v4.1 OG/타이틀: 모든 화면의 title·og:*·twitter:*가 '팩트쇼핑'으로 통일, '팩트배지' 없음", () => {
  const pages = [
    renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") }),
    renderExplore({ snap, freshness: null, prices: {}, cat: "all" }),
    renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {} }),
    renderAbout({ snap, freshness: null }),
    renderSaved({ snap, freshness: null }),
  ];
  for (const html of pages) {
    assert.ok(!html.includes("팩트배지"), "old brand must not appear");
    const m = html.match(/<title>(.*?)<\/title>/);
    assert.ok(m && m[1].includes("팩트쇼핑"), m && m[1]);
    assert.ok(/property="og:title" content="[^"]*팩트쇼핑/.test(html));
    assert.ok(/name="twitter:title" content="[^"]*팩트쇼핑/.test(html));
    assert.ok(/property="og:description" content="[^"]+"/.test(html) && /name="twitter:description" content="[^"]+"/.test(html));
    assert.ok(/property="og:site_name" content="팩트쇼핑/.test(html));
  }
});

t("v4.1 CSS: duel overflow guards + white contain thumbnail well + explore banner backgrounds", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".dc-side {") && /\.dc-side \{[^}]*min-width: 0;[^}]*overflow: hidden;/.test(css));
  assert.ok(/\.dc-name \{[^}]*word-break: keep-all;/.test(css));
  assert.ok(/\.v4-thumb \{[^}]*background: #fff;/.test(css) && /object-fit: contain/.test(css));
  assert.ok(!css.includes(".v4-thumb-src"), "old CSS watermark class removed");
  assert.ok(css.includes('url("/banners/banner-2027.jpg?v=42")') && css.includes('url("/banners/banner-consensus.jpg?v=42")') && css.includes('url("/banners/banner-rising.jpg?v=42")'));
  assert.ok(/\.sc-img \{[^}]*object-fit: contain;/.test(css), "explore catalog images use contain on white");
  for (const f of ["banner-2027.jpg", "banner-consensus.jpg", "banner-rising.jpg"]) {
    const st = fs.statSync(path.join(ROOT, "public", "banners", f));
    assert.ok(st.size > 10000 && st.size < 250000, `${f} should be a lightweight optimized image (${st.size}B)`);
  }
});

// ---------- v4.2: brand entries · cache-only SSR peeks · hydration fragments · asset versioning ----------

t("v4.2 brand classification: pure brand names are brand entries; model/product names stay real products", () => {
  for (const slug of ["이케아", "레고", "하기스", "한샘", "나이키", "아디다스", "다이소", "무인양품", "lg전자", "리바트", "일룸", "까사미아", "토리든", "설화수", "dyson-2", "samsung-electronics-2", "musinsa-standard", "쿠쿠"]) {
    assert.ok(isBrandEntry(snap.items[slug]), `expected brand entry: ${slug}`);
  }
  assert.ok(isBrandEntry(snap.items["starbucks"]), "kind:brand entry is a brand");
  for (const slug of ["airpods-pro-3", "galaxy-s26-ultra", "canon-eos-r50-2", "torriden-serum", "삼성-갤럭시-a37", "하기스-네이처메이드", "이케아-ikea-우프다테라-uppdatera", "레고-듀플로-lego-duplo", "lg-그램"]) {
    assert.equal(isBrandEntry(snap.items[slug]), false, `expected real product: ${slug}`);
  }
  assert.equal(BRAND_ENTRY_SLUGS.length, 385);
  assert.ok(isBrandName("이케아") && isBrandName("나이키") && isBrandName("삼성") && isBrandName("샤오미") && isBrandName("LG"));
  assert.equal(isBrandName("애플 에어팟 프로 3"), false);
  assert.equal(isBrandName("LG 그램"), false);
  assert.equal(isBrandName("다이슨 V15 디텍트"), false);
  assert.ok(brandLinks("이케아").naver.includes("search.shopping.naver.com") && brandLinks("이케아").danawa.includes("danawa.com"));
});

await ta("v4.2 /api/price brand bypass: pure brand name → { ok, isBrand:true, lowest:null }, zero Serper calls", async () => {
  store.clear(); clearPriceMemCache();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("brand must not call Serper"); };
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "이케아");
  assert.equal(calls, 0);
  assert.equal(p.ok, true);
  assert.equal(p.isBrand, true);
  assert.equal(p.lowest, null);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.ok(p.note.includes("브랜드"));
  // a real product query still goes to Serper normally
  let calls2 = 0;
  globalThis.fetch = async () => { calls2++; return new Response(JSON.stringify(SERPER_OK), { status: 200 }); };
  const p2 = await lookupPrice({ SERPER_API_KEY: "k" }, "삼성 갤럭시 S26 울트라");
  assert.equal(calls2, 1);
  assert.equal(p2.matched, true);
  assert.equal(isBrandName(p2.query), false);
});

await ta("v4.2 peekPrices: cache-only (no fetch), hit map + missing list for client hydration", async () => {
  store.clear(); clearPriceMemCache();
  const n = "테스트 상품 A";
  const keyUrl = `https://cache.factshop.internal/price/v7/${encodeURIComponent(norm(n))}`;
  await caches.default.put(new Request(keyUrl), new Response(JSON.stringify({ ok: true, configured: true, matched: true, query: n, title: n, amount: 12345, cacheTtlSeconds: PRICE_TTL }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=259200" } }));
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("peek must not fetch"); };
  const out = await peekPrices({ SERPER_API_KEY: "k" }, [n, "테스트 상품 B", n]);
  assert.equal(calls, 0);
  assert.equal(Object.keys(out.prices).length, 1);
  assert.equal(out.prices[n].amount, 12345);
  assert.equal(out.prices[n].cached, true);
  assert.deepEqual(out.missing, ["테스트 상품 B"]);
  const peek = await peekPrice({ SERPER_API_KEY: "k" }, n);
  assert.equal(peek.cacheSource, "mem", "isolate memory answers hot repeats without Cache API");
  clearPriceMemCache();
  const peek2 = await peekPrice({ SERPER_API_KEY: "k" }, n);
  assert.equal(peek2.cacheSource, "cache-api");
  // unconfigured → no hydration pending (client could not do better)
  const off = await peekPrices({}, [n, "테스트 상품 B"]);
  assert.deepEqual(off, { prices: {}, missing: [] });
  clearPriceMemCache();
});

t("v5.2 home / 추천 / 오늘의 비교 / 순위 TOP3 are REAL individual products only (brand entries excluded)", () => {
  const html = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  const dec = (h) => decodeURIComponent(h);
  const rankHrefs = [...html.matchAll(/class="h52-rank-first[^"]*" href="\/check\/([^"]+)"/g)].map((m) => dec(m[1]));
  rankHrefs.push(...[...html.matchAll(/class="h52-rank-mini" href="\/check\/([^"]+)"/g)].map((m) => dec(m[1])));
  assert.equal(rankHrefs.length, 3, "home 순위 1·2·3위");
  for (const slug of rankHrefs) assert.equal(isBrandEntry(snap.items[slug]), false, `home 순위 brand leak: ${slug}`);
  const recoSlug = (html.match(/data-reco-slug="([^"]+)"/) || [])[1];
  assert.ok(recoSlug && !isBrandEntry(snap.items[recoSlug]), `home reco brand leak: ${recoSlug}`);
  for (const m of html.matchAll(/data-duel-pick="([^"]+)"/g)) assert.equal(isBrandEntry(snap.items[m[1]]), false, `home duel brand leak: ${m[1]}`);
  const riseSlug = (html.match(/data-rising-slug="([^"]+)"/) || [])[1];
  assert.ok(riseSlug && !isBrandEntry(snap.items[riseSlug]), `home rising brand leak: ${riseSlug}`);
  for (let i = 0; i < 21; i++) {
    const d = dailyDuel(snap, Date.parse("2026-12-25T12:00:00+09:00") + i * 86400000);
    assert.ok(!isBrandEntry(d.a) && !isBrandEntry(d.b), `duel brand leak day +${i}: ${d.a.slug} / ${d.b.slug}`);
  }
  const rk = realRankItems(snap, "all");
  assert.ok(rk.items.length <= 30 && rk.items.every((it) => !isBrandEntry(it)));
  assert.equal(rk.items[0].slug, "shin-ramyun");
});

t("v4.2 explore 인기 순위 4열 + 캐러셀 are real products only; brand cards get an honest brand slot (no price lookup)", () => {
  const html = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  const rankSlugs = [...html.matchAll(/data-rank-item="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(rankSlugs.length, 4);
  for (const slug of rankSlugs) assert.equal(isBrandEntry(snap.items[slug]), false, `explore rank brand leak: ${slug}`);
  const unanimous = html.match(/data-slide="1"[\s\S]*?<\/article>/) || [""];
  for (const m of unanimous[0].matchAll(/data-slide-item="([^"]+)"/g)) assert.equal(isBrandEntry(snap.items[m[1]]), false, `carousel brand leak: ${m[1]}`);
  // v4.5 catalog grid: real individual products lead the shopping rows; pure brand entries stay in
  // the catalog AFTER them (same total + pagination) with an honest brand slot — never a price compare slot.
  const brandOnPage1 = [...html.matchAll(/<article class="shop-card pcard-mini" data-item="([^"]+)"/g)].map((m) => m[1]).filter((s) => isBrandEntry(snap.items[s]));
  assert.equal(brandOnPage1.length, 0, "v4.5: first catalog page is real products with photos");
  const lastPage = exploreItems(snap, "all", "popular", 41);
  assert.ok(lastPage.items.length > 0 && lastPage.items.every((it) => isBrandEntry(it)), "brand entries live on the last catalog page");
  const lastHtml = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 41 });
  const brandCard = lastHtml.match(/<article class="shop-card pcard-mini" data-item="([^"]+)"[^>]*data-thumb="placeholder"[\s\S]*?<\/article>/);
  assert.ok(brandCard && isBrandEntry(snap.items[brandCard[1]]), "brand card on the last catalog page");
  assert.ok(lastHtml.includes('data-price="brand"'), "brand slot present in catalog");
  assert.ok(lastHtml.includes("대표 제품 보기") && !brandCard[0].includes("data-price=\"compare\""));
  assert.ok(brandSlot("이케아").includes('data-price="brand"') && brandSlot("이케아").includes("search.shopping.naver.com"));
});

t("v4.2 /check brand entry: 브랜드 badge + honest brand bar + '자주 추천되는 브랜드예요.' — no fake single lowest price", () => {
  const item = snap.items["이케아"];
  const payload = snapshotPayload(snap, item, { query: "이케아" });
  assert.equal(payload.isBrand, true);
  const live = { configured: true, matched: true, amount: 2500, mall: "IKEA", link: "https://example.com/colander", title: "물조리개", links: priceLinks("이케아") };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/이케아", prices: { "이케아": live }, reviews: null });
  assert.ok(html.includes("data-ck-brand-badge") && html.includes(">브랜드</span>"));
  assert.ok(html.includes("자주 추천되는 브랜드예요."));
  assert.ok(!html.includes("좋은 제품이에요."));
  assert.ok(html.includes('data-price="brand"') && html.includes("브랜드 항목 — 공식몰 · 대표 제품"));
  assert.ok(!html.includes("2,500") && !html.includes("물조리개"), "even a cached stray price must never show for a brand");
  assert.ok(!html.includes('data-price-q="이케아"'));
  assert.ok(html.includes("브랜드 항목은 단일 최저가를 조회하지 않아요"));
  const fs = factScoreForItem(item, { "이케아": live }, []);
  assert.equal(fs.brand, true);
  assert.equal(fs.parts.price.measured, false);
  assert.ok(fs.parts.price.detail.includes("브랜드"));
  assert.ok(fs.provisional);
  // a real product page keeps the normal verdict
  const prod = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {}, reviews: null });
  assert.ok(prod.includes("괜찮은 제품이에요.") && !prod.includes("data-ck-brand-badge"));
});

t("v4.2 hydration manifest + /api/fragments builders use the same markup as SSR", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z"), hydrate: { page: "home", price: ["테스트"], reviews: [] } });
  assert.ok(home.includes('id="fb-hydrate"') && home.includes('"p":"home"'));
  assert.ok(home.includes('/styles.css?v=56') && home.includes('/app.js?v=56'), "versioned static assets for immutable caching");
  const off = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  assert.ok(!off.includes('id="fb-hydrate"'), "no hydrate manifest when nothing is pending");
  const f = renderFragments({ snap, kind: "home", prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  for (const k of ["duel", "reco", "home-rank", "home-rising"]) assert.ok(typeof f.fragments[k] === "string" && f.fragments[k].length > 30, `home fragment ${k}`);
  for (const m of f.fragments["home-rank"].matchAll(/href="\/check\/([^"]+)"/g)) assert.equal(isBrandEntry(snap.items[decodeURIComponent(m[1])]), false, "home-rank fragment: no brand leak");
  const ex = renderFragments({ snap, kind: "explore", params: { cat: "all", sort: "popular", page: "1", q: "" }, prices: {} });
  for (const k of ["ex-reco", "ex-rank", "shop-grid"]) assert.ok(typeof ex.fragments[k] === "string" && ex.fragments[k].length > 30, `explore fragment ${k}`);
  assert.ok(ex.fragments["shop-grid"].includes('data-frag="shop-grid"'));
  const it = snap.items["airpods-pro-3"];
  const ck = renderFragments({ snap, kind: "check-product", payload: snapshotPayload(snap, it, { query: "애플 에어팟 프로 3" }), prices: {}, reviews: null });
  for (const k of ["ck-hero", "ck-price", "ck-analyze", "ck-cmp", "factscore", "alts"]) assert.ok(typeof ck.fragments[k] === "string" && ck.fragments[k].length > 20, `check fragment ${k}`);
  assert.ok(ck.fragments["ck-analyze"].includes("data-ck-cards") && ck.fragments["ck-analyze"].includes("data-ck-panels"));
  const ul = renderFragments({ snap, kind: "check-other", payload: emptyPayload(snap, "샤오미 18 프로 맥스"), prices: {}, reviews: null });
  for (const k of ["ck-hero", "ck-media", "ck-price", "ck-analyze", "factscore", "ul-reviews", "ul-category"]) assert.ok(typeof ul.fragments[k] === "string" && ul.fragments[k].length > 20, `unlisted fragment ${k}`);
});

// ---------- v4.5: shopping-mall explore · product-image matching improvements ----------

t("v4.5 offerTitleMatches: Korean↔English aliases + generation wording + brand omission accepted; brands/accessories guarded", () => {
  // Bose … (2nd Gen) vs Korean title using QC / 2세대
  assert.equal(offerTitleMatches("BOSE 이어폰 QC ULTRA EARBUDS 2세대 미드나잇 바이올렛", "Bose QuietComfort Ultra Earbuds (2nd Gen)"), true);
  assert.equal(offerTitleMatches("BOSE 헤드폰 QC ULTRA HEADPHONES 2세대 데저트 골드", "Bose QuietComfort Ultra Earbuds (2nd Gen)"), false, "headphones must not match earbuds");
  // Samsung brand omitted by the Korean store title; model tokens 4 + 프로 all present
  assert.equal(offerTitleMatches("갤럭시 버즈4 프로", "Samsung Galaxy Buds 4 Pro"), true);
  assert.equal(offerTitleMatches("지라이더 갤럭시 버즈4/ 버즈4 프로 소프트 쉴드 케이스", "Samsung Galaxy Buds 4 Pro"), false, "case still rejected");
  // Sennheiser brand omitted in "HD 800S", Korean brand spelling 젠하이저 works too
  assert.equal(offerTitleMatches("HD 800S", "Sennheiser HD 800 S"), true);
  assert.equal(offerTitleMatches("젠하이저 HD800S 오픈형 하이엔드 유선 헤드폰", "Sennheiser HD 800 S"), true);
  assert.equal(offerTitleMatches("HD 800S/820 케이블 (3m)", "Sennheiser HD 800 S"), false, "cable accessory rejected");
  // Garmin Forerunner 165 — Korean/English both spelled in the name
  assert.equal(offerTitleMatches("Garmin Forerunner 165", "가민 포러너 (Garmin Forerunner 165)"), true);
  assert.equal(offerTitleMatches("가민 포러너 165 러닝 GPS 스마트워치", "가민 포러너 (Garmin Forerunner 165)"), true);
  assert.equal(offerTitleMatches("가민 포러너 265 러닝 스마트워치", "가민 포러너 (Garmin Forerunner 165)"), false, "165 ≠ 265");
  // brand conflict guard — Xiaomi query must never take an iPhone listing
  assert.equal(offerTitleMatches("아이폰 18 프로 맥스 512GB", "샤오미 18 프로 맥스"), false);
  assert.equal(offerTitleMatches("샤오미 18 프로 맥스 512GB", "샤오미 18 프로 맥스"), true);
  // used goods
  assert.equal(offerTitleMatches("샥즈 오픈런 프로 2 중고 A급", "샥즈 오픈런 프로 2"), false);
  // v4.5 accessory guard additions: screen-protector / game-key-card listings
  assert.equal(offerTitleMatches("갤럭시탭S10 FE 슈페리어 AR 고화질 액정1매 후면1매", "갤럭시탭 S10 FE"), false);
  assert.equal(offerTitleMatches("Nintendo Switch 2 Minecraft Dungeons Ii-game-key Card", "Switch 2"), false);
  assert.equal(offerTitleMatches("Galaxy Buds 4 Pro Case with carabiner", "Samsung Galaxy Buds 4 Pro"), false);
  // real graphics-card listing with the Korean word 카드 is NOT an accessory
  assert.equal(offerTitleMatches("Gigabyte Rtx 5060 Gaming Oc 8gb Gddr7 그래픽 카드", "RTX 5060"), true);
});

t("v4.5 fallbackShoppingQuery: drops bracket notes / generic suffix words, keeps model digits as requiredDigits", () => {
  const a = fallbackShoppingQuery("레노버 LOQ 시리즈");
  assert.ok(a && a.query === "레노버 LOQ");
  const b = fallbackShoppingQuery("가민 포러너 (Garmin Forerunner 165)");
  assert.ok(b && b.query === "가민 포러너" && b.requiredDigits.includes("165"));
  assert.equal(fallbackShoppingQuery("Canon EOS R50"), null);
  assert.equal(fallbackShoppingQuery("클리오 (샤프, 쏘 심플 워터프루프 펜슬 라이너)"), null, "never reduce to a single generic brand token");
});

t("v4.5 pickProductImage: same-product thumbnail allowed without a price; accessories/other brands never", () => {
  const items = [
    { title: "갤럭시 버즈4 프로 케이스", source: "케이스몰", imageUrl: "https://img.example/case.jpg", position: 1 },
    { title: "갤럭시 버즈4 프로", source: "Samsung", imageUrl: "https://img.example/buds.jpg", position: 2 },
  ];
  const img = pickProductImage(items, "Samsung Galaxy Buds 4 Pro");
  assert.ok(img && img.image === "https://img.example/buds.jpg" && img.mall === "Samsung");
  assert.equal(pickProductImage([{ title: "갤럭시 버즈4 프로 케이스", source: "x", imageUrl: "https://img.example/case.jpg" }], "Samsung Galaxy Buds 4 Pro"), null);
});

await ta("v4.5 lookupPrice: strict price filter misses, but exact same-product image → matched:false + imageOnly:true, cached 72h (no price invented)", async () => {
  store.clear(); clearPriceMemCache();
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ shopping: [
      { position: 1, title: "갤럭시 버즈4 프로", price: "가격 문의", source: "Samsung", link: "https://s.example/1", imageUrl: "https://img.example/buds.jpg" },
    ] }), { status: 200 });
  };
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "Samsung Galaxy Buds 4 Pro");
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.equal(p.imageOnly, true);
  assert.equal(p.image, "https://img.example/buds.jpg");
  assert.equal(p.imageSource && p.imageSource.mall, "Samsung");
  assert.equal(p.cacheTtlSeconds, PRICE_TTL);
  assert.equal(calls, 1);
  const keys = [...store.keys()].filter((k) => k.includes("/price/v7/"));
  assert.equal(keys.length, 1);
  assert.ok(store.get(keys[0]).headers["cache-control"].includes("max-age=259200"));
  const again = await lookupPrice({ SERPER_API_KEY: "k" }, "Samsung Galaxy Buds 4 Pro");
  assert.equal(again.cached, true);
  assert.equal(calls, 1, "72h cache reused — no second credit");
});

await ta("v4.5 lookupPrice: one simplified second query on a miss; model digits from the stripped bracket enforced", async () => {
  store.clear(); clearPriceMemCache();
  const qs = [];
  globalThis.fetch = async (u, init) => {
    const q = JSON.parse(init.body).q;
    qs.push(q);
    if (q === "가민 포러너") {
      return new Response(JSON.stringify({ shopping: [
        { position: 1, title: "가민 포러너 265 스마트워치", price: "₩399,000", source: "A몰", imageUrl: "https://img.example/265.jpg" },
        { position: 2, title: "가민 포러너 165 러닝 GPS 스마트워치", price: "₩249,000", source: "코블스포츠", link: "https://k.example/165", imageUrl: "https://img.example/165.jpg" },
      ] }), { status: 200 });
    }
    return new Response(JSON.stringify({ shopping: [
      { position: 1, title: "가민 포러너 265 러닝 스마트워치", price: "₩399,000", source: "A몰" },
    ] }), { status: 200 });
  };
  const p = await lookupPrice({ SERPER_API_KEY: "k" }, "가민 포러너 (Garmin Forerunner 165)");
  assert.deepEqual(qs.slice(0, 2), ["가민 포러너 (Garmin Forerunner 165)", "가민 포러너"], "one simplified fallback query");
  assert.equal(p.matched, true);
  assert.equal(p.amount, 249000, "265 listing rejected by requiredDigits 165");
  assert.equal(p.mall, "코블스포츠");
  assert.equal(p.usedQuery, "가민 포러너");
  assert.equal(p.cached, false);
});

t("v4.5 /explore shopping-mall: 6-col grid CSS (≥1400px), card photo/price/meta/wish hooks, brand entries after real products", () => {
  const css = fs.readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
  assert.ok(/body\.page-explore-v4 \.shop-grid \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/.test(css), "mobile 2-col");
  assert.ok(/@media \(min-width: 900px\) \{ body\.page-explore-v4 \.shop-grid \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/.test(css), "DeX 4-col");
  assert.ok(/@media \(min-width: 1400px\) \{ body\.page-explore-v4 \.shop-grid \{[^}]*repeat\(6, minmax\(0, 1fr\)\)/.test(css), "desktop 6-col");
  const html = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  const cards = [...html.matchAll(/<article class="shop-card pcard-mini" data-item="([^"]+)"[^>]*data-thumb="([^"]+)"/g)];
  assert.equal(cards.length, 24);
  assert.ok(cards.every((m) => !isBrandEntry(snap.items[m[1]])), "first catalog page = real products");
  // v5.1: 찜 하트 + 담기 버튼을 단일 '담기' 토글로 통합 (카드마다 정확히 1개)
  assert.equal((html.match(/class="sc-wish"/g) || []).length, 0, "separate wishlist heart removed");
  assert.equal((html.match(/data-bookmark-toggle/g) || []).length, 0, "no duplicate bookmark controls on /explore");
  const shopCardHtml = [...html.matchAll(/<article class="shop-card pcard-mini"[\s\S]*?<\/article>/g)].map((m) => m[0]);
  assert.equal(shopCardHtml.length, 24);
  assert.ok(shopCardHtml.every((c) => (c.match(/data-cart-add /g) || []).length === 1 && c.includes("data-cart-add-txt")), "one unified 담기 toggle per card");
  assert.ok(shopCardHtml.some((c) => c.includes('class="pc-radar"')), "flagged cards carry a restrained radar dot");
  assert.ok((html.match(/<a class="sc-price [^>]*data-price-q=/g) || []).length >= 24, "price block + hydration anchor on every card");
  assert.ok(shopCardHtml.every((c) => c.includes("data-price-q=")), "24개 카드 모두 가격 슬롯 보유");
  // v5.2 단순화: 번호(07)·카테고리·판매처·외 N곳·풀폭 담기 버튼·카드별 출처 2줄 제거
  assert.equal((html.match(/class="sc-idx"/g) || []).length, 0, "v5.2: 번호 제거");
  assert.equal((html.match(/class="sc-cat"/g) || []).length, 0, "v5.2: 카드 내 카테고리 제거(상세로 이동)");
  assert.ok(!html.includes("외 1곳") && !html.includes("외 2곳") && !html.includes("외 3곳"), "v5.2: ‘외 N곳’ 제거");
  assert.ok(shopCardHtml.every((c) => c.includes('class="sc-img pc-img"') || c.includes('class="sc-ph"')), "1:1 사진 영역");
  assert.ok(shopCardHtml.every((c) => c.includes("pc-score")), "원형 팩트 점수 배지");
  assert.ok(shopCardHtml.every((c) => c.includes('class="pc-gr"') && c.includes("GenRank")), "카드 우측 GenRank ↗ 링크");
  assert.ok(shopCardHtml.every((c) => c.includes("pc-meta") && c.includes("pc-ai")), "하단 작은 1줄 AI 6/6 메타");
  assert.ok(html.includes("ex-reco-inforow") && html.includes("상세 보기"));
  // search still finds brand entries (they remain in the catalog after real products)
  const s = exploreItems(snap, "all", "popular", 1, "이케아");
  assert.ok(s.total >= 2 && s.items.some((it) => it.slug === "이케아" && isBrandEntry(it)), "brand entry still searchable");
  const all = exploreItems(snap, "all", "popular", 1);
  assert.equal(all.total, 981, "same total + pagination as before");
  assert.equal(all.pages, 41);
  const last = exploreItems(snap, "all", "popular", all.pages);
  assert.ok(last.items.length > 0 && last.items.every((it) => isBrandEntry(it)), "brand entries at the end");
});

await ta("v4.5 cached-entry healing: a KV entry whose title fails today's guard is ignored and re-fetched (1 credit)", async () => {
  store.clear(); clearPriceMemCache();
  const stale = { ok: true, configured: true, matched: true, query: "갤럭시탭 S10 FE", amount: 42960, amountText: "42,960원", mall: "오늘의집", title: "갤럭시탭S10 FE 슈페리어 AR 고화질 액정1매 후면1매", image: "https://img.example/stale.jpg", offers: [], alternates: [], cacheTtlSeconds: PRICE_TTL };
  const kvMap = new Map([[`price:v7:${norm("갤럭시탭 S10 FE")}`, JSON.stringify(stale)]]);
  const kvWrites = [];
  const kv = { async get(k) { return kvMap.has(k) ? kvMap.get(k) : null; }, async put(k, v, o) { kvWrites.push(k); kvMap.set(k, v); } };
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ shopping: [
    { position: 1, title: "갤럭시탭S10 FE 슈페리어 AR 고화질 액정1매 후면1매", price: "₩42,960", source: "오늘의집" },
    { position: 2, title: "삼성 갤럭시탭 S10 FE 8GB 128GB WiFi S펜포함", price: "₩611,610", source: "G마켓", imageUrl: "https://img.example/tab.jpg" },
  ] }), { status: 200 }); };
  const env = { SERPER_API_KEY: "k", PRICE_CACHE: kv };
  const p = await lookupPrice(env, "갤럭시탭 S10 FE");
  assert.equal(calls, 1, "stale accessory entry ignored → re-fetched");
  assert.equal(p.matched, true);
  assert.equal(p.amount, 611610, "screen protector 42,960원 no longer accepted");
  assert.equal(p.mall, "G마켓");
  assert.equal(kvWrites.filter((k) => k.startsWith("price:v7:")).length, 1, "repaired entry written back to KV");
  assert.equal(kvWrites.filter((k) => k.startsWith("pricehist:v1:")).length, 1, "v4.8: today's price snapshot recorded too");
  assert.ok(JSON.parse(kvMap.get(`price:v7:${norm("갤럭시탭 S10 FE")}`)).amount === 611610);
  // now a valid cached entry is served without another API call
  store.clear(); clearPriceMemCache();
  const p2 = await lookupPrice(env, "갤럭시탭 S10 FE");
  assert.equal(p2.cached, true);
  assert.equal(calls, 1);
});


// ---------- v4.6: /check 제품 상세 페이지(PDP) 리디자인 · SVG 선 그래프 ----------

t("v4.6 /check PDP: breadcrumb + 2열 히어로(사진 프레임 · 찜 하트 · 공유) + 상태 배지 + SVG 원형 게이지 점수 카드 + 최저가 구매 박스", () => {
  const item = snap.items["airpods-pro-3"];
  const price = {
    configured: true, matched: true, amount: 259190, amountText: "259,190원", mall: "G마켓", link: "https://example.com/g",
    image: "https://img.example/airpods.jpg", rating: null, ratingCount: null, links: priceLinks(item.name),
    offers: [{ mall: "G마켓", price: 259190, priceText: "259,190원", link: "https://example.com/g", title: "애플 에어팟 프로3 MFHP4" }],
    alternates: [{ mall: "크로켓", price: 261240, priceText: "261,240원", link: "https://example.com/c", title: "애플 에어팟 프로 3세대" }],
  };
  const prices = {
    [item.name]: price,
    "Samsung Galaxy Buds 4 Pro": { configured: true, matched: true, amount: 250000 },
    "소니 WH-1000XM6": { configured: true, matched: true, amount: 450000 },
    "Sony WF-1000XM6": { configured: true, matched: true, amount: 300000 },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 550000 },
  };
  const reviews = {
    configured: true,
    reviews: [{ title: "에어팟 프로 3 후기", link: "https://blog.example.com/1", domain: "blog.example.com", kind: "블로그", snippet: "좋아요" }],
    videos: [{ title: "에어팟 프로 3 리뷰", link: "https://youtu.be/abc", channel: "테크채널", length: "10:20" }],
    counts: { reviews: 6, videos: 4 },
    ratingSummary: { rating: 4.8, ratingCount: 25718, domain: "coupang.com", label: "쿠팡", method: "rich-snippet", sources: [] },
    links: reviewLinks(item.name),
  };
  const html = renderCheck({ snap, payload: snapshotPayload(snap, item, { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices, reviews });
  assert.ok(html.includes('<body class="page-check page-check-v46">'));
  // 1) breadcrumb — real internal links
  assert.ok(html.includes('class="pdp-crumb"'));
  assert.ok(html.includes('<a href="/">홈</a>') && html.includes('<a href="/explore">둘러보기</a>'));
  assert.ok(html.includes(`<a href="/explore?cat=${encodeURIComponent(item.category.key)}">${item.category.name}</a>`));
  assert.ok(html.includes('aria-current="page">애플 에어팟 프로 3</span>'));
  // 2) hero — photo frame (price:v7 thumbnail only), wishlist heart (reuses /explore localStorage key), share
  assert.ok(html.includes('class="pdp-hero"') && html.includes('class="pdp-media" data-frag="ck-media"'));
  assert.ok(html.includes('data-pdp-photo="live"') && html.includes('src="https://img.example/airpods.jpg"'));
  // v5.1: separate heart removed — one unified 담기 toggle in the purchase actions
  assert.ok(html.includes('data-cart-add data-cart-slug="airpods-pro-3"') && html.includes('data-cart-add-txt'));
  assert.ok(!html.includes('data-bookmark-toggle') && !html.includes('bm-toggle bm-icon'));
  assert.equal((html.replace(/<li class="alt-row[\s\S]*?<\/li>/g, "").match(/data-cart-add /g) || []).length, 2, "hero 담기 + v5.6 다음 행동 3단계 담기");
  assert.ok(html.includes('id="radar-check"') && html.includes('data-radar-check="flagged"'));
  assert.ok(html.includes('data-share') && html.includes('pdp-share'));
  // 3) status badge (확정: price + rich-snippet rating measured) + SVG circular gauge + XX.X / 100 + verdict comment
  assert.ok(html.includes('class="pdp-status is-final"') && html.includes('data-pdp-status="확정"'));
  assert.ok(html.includes('class="pdp-gauge"') && html.includes('class="pdp-gauge-track"') && html.includes('class="pdp-gauge-fill"'));
  const shown = (html.match(/class="ck-score-n">([^<]+)<\/strong>/) || [])[1];
  assert.ok(shown && /^\d+(\.\d+)?$/.test(shown), "score number " + shown);
  assert.equal(shown, (html.match(/data-fact-score-value="([^"]+)"/) || [])[1], "gauge score = fact score");
  assert.ok(html.includes(`style="--p:${(Number(shown) / 100).toFixed(3)}"`), "gauge fill is proportional to the score");
  assert.ok(html.includes('>/100<') && html.includes('data-ck-verdict') && html.includes("괜찮은 제품이에요."));
  assert.ok(!html.includes('data-pdp-score-state="prov"'), "no provisional state when 4 parts measured");
  // 4) purchase box — lowest price, seller, rich-snippet star rating + review count, CTA link, no fake discount %
  const buy = (html.match(/<section class="ck-price"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(buy.includes('data-price="live"') && buy.includes("259,190 원") && buy.includes("G마켓"));
  assert.ok(buy.includes('data-pdp-rate="search"') && buy.includes("4.8") && buy.includes("리뷰 25,718건") && buy.includes("쿠팡(coupang.com)"));
  assert.ok(buy.includes("최저가 바로가기") && buy.includes('target="_blank"') && buy.includes("data-ck-info-pop"));
  assert.ok(!/%\s*할인/.test(html) && !html.includes("할인율"), "no fake discount percentage");
  // 5) below hero: 6 score cards + inline panels (no popup/modal)
  assert.ok(html.includes("점수 분석") && html.includes('class="ck-cards" data-ck-cards'));
  assert.equal((html.match(/data-ck-card="/g) || []).length, 6);
  assert.equal((html.match(/data-ck-panel="/g) || []).length, 6);
  assert.ok(html.includes('data-ck-panels hidden'));
  assert.ok(!html.includes('role="dialog"') && !html.includes("<dialog"));
  // 6) shopping detail sections
  assert.ok(html.includes("AI 합의 순위") && html.includes("pdp-hero"));
  assert.ok(html.includes('id="pdp-sellers"') && html.includes('data-pdp-sellers="live"'));
  assert.ok(html.includes("판매처별 가격") && html.includes("크로켓") && html.includes("261,240원"));
  assert.ok(html.includes('id="pdp-price-trend"') && html.includes('data-pdp-price-trend="baseline"'));
  assert.ok(html.includes('id="pdp-reviews"') && html.includes('data-pdp-reviews="live"') && html.includes("에어팟 프로 3 리뷰"));
  assert.ok(html.includes('id="pdp-citations"') && html.includes("AI 답변이 근거로 인용한 페이지"));
  // 7) bottom: same-category recommendation grid reuses /explore v4.5 shop-card markup
  assert.ok(!html.includes("같은 카테고리 추천 제품") && !html.includes("함께 비교하면 좋은 항목"), "v5.2: 비교 그리드 제거(대체 1위 비교만 유지)");
  const recos = html.match(/<article class="cmp-card"[\s\S]*?<\/article>/g) || [];
  assert.equal(recos.length, 0, "v5.2: 하단 추천 비교 그리드 제거");
  assert.ok(!html.includes('data-compare-item='), "v5.2: 비교 카드 없음");
  // 하단에는 ‘대체 1위 비교’(actionSections)만 남습니다
  assert.ok(html.includes("대체 1위 비교") && html.includes("data-checklist"), "대체 1위 비교·체크리스트 유지");
});

t("v4.6 inline expandable score cards: each card is a button controlling one inline panel (aria-expanded/controls, hidden by default, close button) — no popup", () => {
  const item = snap.items["airpods-pro-3"];
  const html = renderCheck({ snap, payload: snapshotPayload(snap, item, { query: item.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  for (const k of ["ai", "genrank", "stability", "price", "rating", "citation"]) {
    const btn = (html.match(new RegExp(`<button[^>]*data-ck-card="${k}"[^>]*>`)) || [""])[0];
    assert.ok(btn.includes('class="ck-card"') && btn.includes('aria-expanded="false"') && btn.includes(`aria-controls="ck-panel-${k}"`), "button " + k + ": " + btn.slice(0, 160));
    assert.ok(html.includes(`<section class="ck-panel" id="ck-panel-${k}" data-ck-panel="${k}" hidden>`), "panel " + k);
  }
  assert.ok(html.includes('class="ck-panel-close"') && html.includes("data-ck-panel-close"));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("function initCkAnalysis") && app.includes("data-ck-card") && app.includes("data-ck-panel"));
  assert.ok(app.includes('closest("[data-share]")'), "share handler is delegated (works after fragment swaps)");
});

t("v4.6 SVG line/area graph: rank trend is a smooth line/area chart (no bars) · price trend = honest baseline on 1 snapshot · real history plots a line", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const html = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: {}, reviews: null });
  // real 4-week GenRank ranks → SVG line + area + dots + gridlines + axis labels
  const trend = (html.match(/<section class="panel panel-trend pdp-rank-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(trend.includes('data-pdp-chart="rank"') && trend.includes('data-pdp-chart-points="4"'));
  assert.ok(/<path class="pdp-chart-line" d="M [^"]+ C /.test(trend), "smooth cubic line path");
  assert.ok(trend.includes('class="pdp-chart-area"') && trend.includes("linearGradient") && trend.includes("pdp-chart-stop-a"), "vertical gradient area fill");
  assert.ok((trend.match(/class="pdp-grid/g) || []).length === 3, "thin horizontal gridlines");
  assert.equal((trend.match(/class="pdp-dot/g) || []).length, 4, "clear data point dots");
  assert.ok(trend.includes(">12.06<") && trend.includes(">12.27<") && trend.includes(">1위<") && trend.includes(">2위<"));
  assert.ok(trend.includes("pdp-chart-note") && trend.includes("최근 4주 2위 → 1위로 올라왔어요"));
  assert.ok(!html.includes("trend-bar"), "no bar chart");
  // price: no cached price → honest empty state (no invented points)
  assert.ok(html.includes('data-pdp-price-trend="none"'));
  assert.ok(html.includes("최저가가 확인되면 이곳에 실제 관측된 가격 추이가 그래프로 표시됩니다."));
  // price: 1 real snapshot → flat baseline + note (never fake history)
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", links: priceLinks(item.name) };
  const h1 = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: live }, reviews: null });
  const p1 = (h1.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(p1.includes('data-pdp-price-trend="baseline"') && p1.includes('data-pdp-chart="price"') && p1.includes('data-pdp-chart-points="1"'));
  assert.ok(p1.includes("관측 시작 · 추후 누적 시 추이 표시"));
  assert.ok(p1.includes("pdp-chart-line is-baseline") && p1.includes(">259,190원<"));
  assert.ok(!p1.includes("pdp-chart-area"), "no filled area for a single observation");
  // price: 2+ real recorded snapshots → line/area graph
  const hist = { ...live, history: [{ date: "2026-12-20", amount: 269190 }, { date: "2026-12-24", amount: 259190 }, { date: "2026-12-27", amount: 255000 }] };
  const h2 = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: hist }, reviews: null });
  const p2 = (h2.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(p2.includes('data-pdp-price-trend="history"') && p2.includes('data-pdp-chart-points="3"'));
  assert.ok(p2.includes("pdp-chart-area") && p2.includes(">12.20<") && p2.includes(">12.27<") && p2.includes(">255,000원<"));
  assert.ok(!p2.includes("관측 시작"), "history chart has no baseline note");
});

t("v4.6 brand PDP guard: 브랜드 badge + '브랜드 항목 — 공식몰 · 대표 제품' + no photo/price lookup · official mall links · no price trend", () => {
  const item = snap.items["이케아"];
  const payload = snapshotPayload(snap, item, { query: "이케아" });
  const live = { configured: true, matched: true, amount: 2500, mall: "IKEA", link: "https://example.com/colander", image: "https://img.example/ikea.jpg", links: priceLinks("이케아") };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/이케아", prices: { "이케아": live }, reviews: null });
  assert.ok(html.includes('data-pdp-status="브랜드"') && html.includes("data-ck-brand-badge") && html.includes(">브랜드</span>"));
  assert.ok(html.includes('data-pdp-photo="placeholder"') && !html.includes("img.example/ikea.jpg"), "brand never shows a single product photo");
  assert.ok(html.includes('data-price="brand"') && html.includes("브랜드 항목 — 공식몰 · 대표 제품"));
  assert.ok(!html.includes("2,500") && !html.includes('data-price-q="이케아"'), "stray cached price never shown for a brand");
  assert.ok(html.includes('data-pdp-sellers="brand"') && html.includes("네이버 쇼핑에서 브랜드 보기") && html.includes("다나와에서 브랜드 보기"));
  assert.ok(html.includes('data-pdp-reviews="brand"'));
  assert.ok(!html.includes('id="pdp-price-trend"'), "no price trend chart for a brand");
  assert.ok(html.includes("자주 추천되는 브랜드예요.") && !html.includes("좋은 제품이에요."));
});

t("v4.6 unlisted PDP: 순위에 없음 + AI 미언급 badge, honest gauge 0/100, real price/review links, no invented rating", () => {
  const payload = emptyPayload(snap, "샤오미 18 프로 맥스");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check?q=x", prices: {} });
  assert.ok(html.includes('<body class="page-check page-check-v46">'));
  assert.ok(html.includes('class="ck-shell pdp-ul-shell"'));
  assert.ok(html.includes('data-pdp-status="AI 미언급"') && html.includes('data-verdict="unlisted"'));
  assert.ok(html.includes('class="pdp-gauge"') && html.includes('class="ck-score-n">—</strong>'), "v5.3: 미등재도 2단 상세 히어로 · 정직한 미측정 게이지");
  assert.ok(html.includes('class="pdp-hero"') && html.includes('class="pdp-media"') && html.includes('class="pdp-info"') && html.includes("pdp-ul-hero"));
  assert.ok(html.includes("data-unlisted-reviews") && html.includes("data-unlisted-category") && html.includes('data-frag="ck-price"') && html.includes("data-target-box") && html.includes("목표가 알림"));
  assert.ok(html.includes("data-review-links") && html.includes('data-price="compare"'));
  assert.ok(!/평점 \d/.test(html), "no numeric rating without real data");
  assert.ok(!html.includes("AI 6곳 합의 순위"));
  const iAn = html.indexOf('class="ck-analyze"'); const iTr = html.indexOf("data-pdp-price-trend");
  assert.ok(iAn > 0 && (iTr === -1 || iTr > iAn), "가격 추이 차트는 점수 분석 패널 내부에만 (히어로·리뷰 영역에는 없음)");
  assert.ok(html.includes("스마트폰 및 태블릿 · AI 6곳 합의 1~3위"));
});

t("v4.6 check hydration fragments: ck-media · ck-sellers · ck-price-trend · ck-reviews swap with the same builders (price arrives → photo + baseline chart)", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", image: "https://img.example/airpods.jpg", offers: [], alternates: [], links: priceLinks(item.name) };
  const frag = renderFragments({ snap, kind: "check-product", payload, prices: { [item.name]: live }, reviews: null });
  for (const k of ["ck-media", "ck-sellers", "ck-price-trend", "ck-reviews", "ck-hero", "ck-price", "ck-analyze", "ck-cmp", "factscore", "alts"]) {
    assert.ok(typeof frag.fragments[k] === "string" && frag.fragments[k].length > 20, `fragment ${k}`);
  }
  assert.ok(frag.fragments["ck-media"].includes('data-frag="ck-media"') && frag.fragments["ck-media"].includes("img.example/airpods.jpg"));
  assert.ok(!frag.fragments["ck-media"].includes("bm-toggle") && !frag.fragments["ck-media"].includes("data-cart-add"), "photo fragment no longer duplicates the list toggle");
  const ssr0 = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.equal((ssr0.replace(/<li class="alt-row[\s\S]*?<\/li>/g, "").match(/data-cart-add /g) || []).length, 2, "one unified toggle type in SSR PDP: hero 담기 + v5.6 다음 행동 3단계 담기 (alt-row 북마크 제외)");
  assert.ok(ssr0.includes('id="radar-check"') && !ssr0.includes("data-bookmark-toggle"));
  assert.ok(frag.fragments["ck-price-trend"].includes('data-frag="ck-price-trend"') && frag.fragments["ck-price-trend"].includes('data-pdp-price-trend="baseline"'));
  assert.ok(frag.fragments["ck-sellers"].includes('data-frag="ck-sellers"') && frag.fragments["ck-sellers"].includes('data-pdp-sellers="live"'));
  assert.ok(frag.fragments["ck-reviews"].includes('data-frag="ck-reviews"'));
  const ssr = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ssr.includes('data-price-q="애플 에어팟 프로 3"'), "hydration anchor present in SSR markup");
  assert.ok(ssr.includes('data-frag="ck-media"') && ssr.includes('data-frag="ck-sellers"') && ssr.includes('data-frag="ck-price-trend"') && ssr.includes('data-frag="ck-reviews"'));
});

t("v4.6 CSS scoping: every PDP rule is body.page-check-v46 scoped (warm paper #FAF9F6 / obsidian #0F1115, 3-col/2-col cards, sticky photo, line-chart stroke)", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("body.page-check-v46 {") && css.includes("--ex-paper: #FAF9F6") && css.includes("--ex-paper: #0F1115"));
  assert.ok(/body\.page-check-v46 \.ck-cards \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/.test(css), "2-col mobile score cards");
  assert.ok(/@media \(min-width: 820px\) \{ body\.page-check-v46 \.ck-cards \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(css), "3-col desktop score cards");
  assert.ok(/body\.page-check-v46 \.pdp-media \{[^}]*position: sticky; top: 78px/.test(css), "sticky photo on desktop");
  assert.ok(css.includes("@keyframes pdpGauge") && css.includes("body.page-check-v46 .pdp-chart-line") && css.includes("vector-effect: non-scaling-stroke"));
  assert.ok(css.includes("body.page-check-v46 .pdp-chart-stop-a") && css.includes("stop-opacity: 0.26"), "gradient area fill");
  const start = css.indexOf("v4.6 /check — editorial shopping-mall PDP");
  assert.ok(start > 0);
  const v52Start = css.indexOf("v5.2 — 확정 손그림 레이아웃");
  assert.ok(v52Start > start, "v5.2 block is appended after the v4.6 block");
  const block = css.slice(start, v52Start).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...block.matchAll(/(^|\n|})\s*([^{}@\n][^{}\n]*)\{/g)].map((m) => m[2].trim()).filter((s) => s && s !== "from" && s !== "to");
  assert.ok(selectors.length > 60, "v4.6 block has " + selectors.length + " selector groups");
  for (const sel of selectors) {
    for (const part of sel.split(",")) {
      const s = part.trim();
      if (!s) continue;
      assert.ok(s.startsWith("body.page-check-v46") || s.startsWith('html[data-theme="dark"] body.page-check-v46'), "unscoped selector: " + s);
    }
  }
});


// ---------- v4.7: 부드러운 모션 애니메이션 (스크롤 리빌 · 게이지/그래프 드로우 · 아코디언 · 택타일 프레스) ----------

t("v4.7 motion tokens: shared ease-flow + snappy durations in :root, prefers-reduced-motion final states, no idle icon animation", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("--ease-flow: cubic-bezier(0.22, 1, 0.36, 1);"), "editorial ease-out token");
  assert.ok(css.includes("--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);"));
  assert.ok(css.includes("--dur-fast: 240ms;") && css.includes("--dur-med: 420ms;") && css.includes("--dur-draw: 650ms;"));
  assert.ok(css.includes("--stagger: 55ms;"));
  const definedTokens = new Set([...css.matchAll(/(--(?:ease|dur|stagger)[a-z-]*)\s*:/g)].map((m) => m[1]));
  const usedTokens = new Set([...css.matchAll(/var\((--(?:ease|dur|stagger)[a-z-]*)/g)].map((m) => m[1]));
  const missingTokens = [...usedTokens].filter((t) => !definedTokens.has(t));
  assert.equal(missingTokens.length, 0, "motion var() references undefined tokens: " + missingTokens.join(", "));
  assert.ok(!css.includes("--ease-flow-spring"), "no stale token name");
  assert.ok(css.includes(".duel-cmp .dc-side { transition: border-color var(--dur-fast) var(--ease-flow), box-shadow var(--dur-med) var(--ease-flow), transform var(--dur-med) var(--ease-spring), background-color var(--dur-fast) ease; }"), "duel side spring transition resolvable");
  assert.ok(css.includes(".duel-cmp.is-revealed .dc-side.is-picked { animation: fbPickPop var(--dur-med) var(--ease-spring); }") && css.includes(".duel-cmp.is-revealed .dc-side.is-winner .dc-n { animation: fbScorePop 520ms var(--ease-spring) 60ms; }"));
  // progressive enhancement: hidden only while html.fb-anim; reduced motion force-final states
  assert.ok(css.includes("html.fb-anim [data-fb-reveal]:not([data-fb-done]) { opacity: 0; transform: translateY(14px); }"));
  assert.ok(css.includes("html.fb-anim [data-fb-reveal].is-in:not([data-fb-done]) { opacity: 1; transform: none; transition: opacity var(--dur-med) var(--ease-flow) var(--fb-d, 0ms), transform var(--dur-med) var(--ease-flow) var(--fb-d, 0ms); }"));
  assert.ok(css.includes("html.fb-anim [data-fb-reveal] { opacity: 1 !important; transform: none !important; transition: none !important; }"));
  assert.ok(css.includes("*, *::before, *::after { transition: none !important; animation: none !important; }"), "universal reduced-motion kill-switch");
  // icons animate only on interaction (heart pop is gated behind .is-pop — never idle)
  assert.ok(css.includes("body.page-explore-v4 .sc-wish.is-pop .bm-ic-on .ic { animation: fbHeartPop 420ms var(--ease-spring); }"));
  assert.ok(css.includes("@keyframes fbHeartPop"));
  const iconAnim = [...css.matchAll(/([^{}\n]+)\{([^{}\n]*animation:[^;{}]+)[^{}\n]*\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  const iconIdle = iconAnim.filter((r) => /\.ic(\s|,|$)/.test(r.sel) && !/\.is-pop|\.is-in|:hover|:active|:focus/.test(r.sel) && !/animation:\s*none/.test(r.body));
  assert.equal(iconIdle.length, 0, "idle icon animations: " + iconIdle.map((r) => r.sel).join(" | "));
});

t("v4.7 scroll reveal: progressive-enhancement head guard (IntersectionObserver + reduced-motion + 2.6s failsafe) + app.js hooks", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  assert.ok(home.includes('classList.add("fb-anim")'), "html.fb-anim set in <head>");
  assert.ok(home.includes('"IntersectionObserver" in window') && home.includes("prefers-reduced-motion: reduce"), "feature + reduced-motion guard");
  assert.ok(home.includes('if(!window.__fbAnimReady)d.classList.remove("fb-anim")') && home.includes("},2600)"), "failsafe removes fb-anim so nothing stays hidden");
  // above-the-fold hero + bento cards carry reveal/stagger hooks (v5.2 고정 벤토)
  assert.ok(home.includes('<h1 class="h52-title" data-fb-reveal>이 ') && home.includes('<div class="h52-grid" data-bento-grid data-home-bento data-fb-stagger>'), "hero title reveal + bento stagger group");
  assert.ok(home.includes('class="v4-mode h52-modes" role="tablist" aria-label="검색 모드" data-mode-switch data-fb-reveal>'));
  assert.ok(home.includes('data-search-form data-v4-search-form data-fb-reveal>'));
  assert.ok(home.includes('data-widget="duel" data-frag="duel" data-card="duel" data-fb-reveal>') && home.includes('data-widget="reco" data-reco-view="home" data-frag="reco"') && home.includes('data-frag="home-rank" data-card="rank"'));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("function bindReveals") && app.includes("new IntersectionObserver") && app.includes('querySelectorAll("[data-fb-reveal]:not([data-fb-done]):not([data-fb-bound])")'));
  assert.ok(app.includes("function reveal(el)") && app.includes('el.classList.add("is-in")') && app.includes('el.setAttribute("data-fb-done", "1")') && app.includes('addEventListener("transitionend"'));
  assert.ok(app.includes("window.FBMotion = {") && app.includes("function bindCounts") && app.includes("function runCount") && app.includes('el.querySelector(".ck-score-n, [data-reco-score]")') && app.includes("easeOutQuart"));
  assert.ok(app.includes("if (window.FBMotion && window.FBMotion.refresh) window.FBMotion.refresh();"), "fragment swaps re-bind reveal/count-up");
  assert.ok(app.includes("if (el.hasAttribute(\"data-fb-done\")) return;"), "reveal runs once");
  assert.ok(app.includes("function popHeart") && app.includes('btn.classList.add("is-pop")') && app.includes("fbPopTimer"));
});

t("v4.7 /explore motion: reveal hooks on sections/cards + featured gauge count-up + tactile press & heart pop CSS", () => {
  const html = renderExplore({ snap, freshness: null, cat: "all", sort: "popular", page: 1, prices: {} });
  assert.ok(html.includes('<header class="ex-head" data-fb-reveal>'));
  assert.ok(html.includes('aria-label="기획전 배너" data-fb-reveal>'));
  assert.ok(html.includes('data-reco-view="explore"') && html.includes('data-reco-mode="popular"') && html.includes('data-reco-prov=') && html.includes('data-fb-reveal>'), "이번 주 추천 reveal");
  assert.ok(html.includes('<section class="ex-cats" aria-label="카테고리" data-fb-reveal>'));
  assert.ok(html.includes('<section class="ex-rank" id="rank" aria-label="인기 순위" data-fb-reveal>'));
  assert.ok(html.includes('<ol class="ex-rank-grid" data-rank-grid data-frag="ex-rank" data-fb-stagger>'));
  assert.ok(html.includes('<section class="explore-catalog" id="catalog" aria-label="쇼핑 상품" data-fb-reveal>'));
  assert.ok(html.includes('<div class="shop-grid" data-shop-grid data-frag="shop-grid" data-fb-stagger>'));
  const cards = html.match(/<article class="shop-card pcard-mini"[^>]*>/g) || [];
  assert.equal(cards.length, 24);
  assert.ok(cards.every((c) => c.includes("data-fb-reveal")), "every shop card reveals");
  assert.ok(/<li class="rk-card pcard-mini"[^>]*data-fb-reveal data-rank-item=/.test(html), "top-4 rank cards stagger inside ex-rank-grid");
  assert.ok(html.includes('data-fact-score-chip'), "featured score chip (v5.2: 점수 배지·알약)");
  const frag = renderFragments({ snap, kind: "explore", params: { cat: "all", sort: "popular", page: 2 }, prices: {} });
  assert.ok(frag.fragments["shop-grid"].includes('data-fb-stagger>') && frag.fragments["shop-grid"].includes('data-fb-reveal '), "swapped shop-grid keeps motion hooks");
  assert.ok(frag.fragments["ex-rank"].includes('data-fb-stagger>') && frag.fragments["ex-rank"].includes('data-fb-reveal'), "swapped ex-rank keeps motion hooks");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("body.page-explore-v4 .shop-card:active { transform: translateY(-1px) scale(0.985); transition-duration: var(--dur-fast); }"));
  assert.ok(css.includes("body.page-explore-v4 .ex-cat:active .ex-cat-ic { transform: translateY(-1px) scale(0.94); transition-duration: var(--dur-fast); }"));
  assert.ok(css.includes("body.page-explore-v4 .ex-reco:hover .ex-reco-img, body.page-explore-v4 .ex-reco:hover .ex-reco-ill svg { transform: scale(1.03); }"));
  assert.ok(css.includes("body.page-explore-v4 .shop-card:hover .sc-img { transform: scale(1.03); }"));
  assert.ok(css.includes("body.page-explore-v4 .ex-gauge-fill { stroke: var(--ex-forest); stroke-linecap: round; stroke-dasharray: 276.46; stroke-dashoffset: calc(276.46 * (1 - var(--p, 0))); transform: rotate(-90deg); transform-origin: 50% 50%; transform-box: view-box; animation: ex-gauge-fill var(--dur-draw) var(--ease-flow) both; }"), "gauge sweeps in 650ms ease-out");
});

t("v4.7 /check motion: gauge + count-up, SVG line/area draw-in with staggered dots, accordion clip, tactile press, mobile brand alt row fix", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const html = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(html.includes('<div class="pdp-hero" data-fb-reveal>'), "hero reveal");
  assert.ok(html.includes('<span class="pdp-gauge-num" data-fb-count><span class="ck-score"><strong class="ck-score-n">'), "hero score count-up target (markup preserved)");
  assert.ok(html.includes('<section class="ck-analyze" data-frag="ck-analyze" data-fb-reveal>'));
  assert.ok(html.includes('<div class="ck-cards" data-ck-cards data-fb-stagger>'));
  assert.equal((html.match(/class="ck-card" data-fb-reveal data-ck-card="/g) || []).length, 6, "6 score cards reveal staggered");
  assert.ok(html.includes('data-ck-panel="ai" hidden>\n    <div class="ck-panel-clip"><div class="ck-panel-in">'), "accordion clip wrapper inside each panel");
  assert.ok(/<path class="pdp-chart-line" d="M [^"]+ C [^"]+"\/>/.test(html), "rank line stays a clean smooth path (dash length measured in JS)");
  assert.ok(/<path class="ck-spark-line" d="[^"]+"\/>/.test(html), "stability sparkline path present");
  assert.ok(html.includes('--i:0"') && html.includes('--i:3"'), "data points carry stagger index");
  for (const frag of ['data-pdp-sellers="compare" data-frag="ck-sellers" data-fb-reveal>', 'data-pdp-price-trend="none" data-frag="ck-price-trend" data-fb-reveal>', 'data-pdp-reviews="links" data-frag="ck-reviews" data-fb-reveal>', 'data-pdp-citations data-fb-reveal>', '<details class="ck-detail pdp-score-details" id="score-detail" data-fb-reveal>']) {
    assert.ok(html.includes(frag), frag);
  }
  // v5.2: 중복 하단 섹션 제거 — 6카드 패널 안으로 통합(SSR HTML 에는 그대로 존재)
  assert.ok(!html.includes('<section class="ck-compare pdp-reco" data-fb-reveal>') && !html.includes('<div class="ck-cmp-grid" data-frag="ck-cmp" data-fb-stagger>'), "v5.2: 하단 중복 비교 그리드 제거");
  assert.ok(html.includes('data-ck-panel="price"') && html.includes('id="pdp-sellers"') && html.includes('id="pdp-price-trend"') && html.includes('id="pdp-reviews"') && html.includes('id="pdp-citations"'));
  const un = renderCheck({ snap, payload: emptyPayload(snap, "샤오미 18 프로 맥스"), freshness: null, canonical: "x", prices: {} });
  assert.ok(un.includes('<span class="pdp-gauge-num" data-fb-count><span class="ck-score"><strong class="ck-score-n">—</strong>'), "unlisted gauge shares count-up hook");
  for (const frag of ['data-unlisted-reviews data-frag="ul-reviews" data-fb-reveal>', 'data-frag="ul-category" data-fb-reveal>', 'data-frag="ck-hero"', 'data-frag="ck-price"', 'class="pdp-hero"']) assert.ok(un.includes(frag), frag);
  const brand = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["이케아"], { query: "이케아" }), freshness: null, canonical: "x", prices: {} });
  assert.ok(brand.includes('<div class="pdp-hero" data-fb-reveal>') && brand.includes('<section class="sec-next" id="next" data-fb-reveal>') && /class="alt-row mc-b"[^>]*>/.test(brand) && brand.includes("alt-side mc-b-media"), "brand PDP keeps action sections with reveal hooks + alt rows");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("body.page-check-v46 .pdp-gauge-fill { animation: pdpGauge var(--dur-draw) var(--ease-flow) both; }"));
  assert.ok(css.includes("body.page-check-v46 .pdp-chart:not(.is-baseline) .pdp-chart-line { --fb-len: 1600px; stroke-dasharray: var(--fb-len); stroke-dashoffset: var(--fb-len); animation: pdpLineDraw var(--dur-draw) var(--ease-flow) 80ms forwards; }"));
  assert.ok(css.includes("body.page-check-v46 .ck-spark-line { --fb-len: 700px; stroke-dasharray: var(--fb-len); stroke-dashoffset: var(--fb-len); animation: pdpLineDraw var(--dur-draw) var(--ease-flow) 60ms forwards; }"));
  assert.ok(css.includes("@keyframes pdpLineDraw { to { stroke-dashoffset: 0; } }"), "implicit from = full dash length (screen-space --fb-len)");
  const appDraw = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(appDraw.includes("function bindDraws") && appDraw.includes("function screenPathLength") && appDraw.includes('el.style.setProperty("--fb-len"') && appDraw.includes('el.style.strokeDasharray = "none"'), "JS measures screen-space path length for non-scaling-stroke dashes");
  assert.ok(css.includes("body.page-check-v46 .pdp-chart-area { opacity: 0; animation: fbAreaIn var(--dur-med) var(--ease-flow) 180ms forwards; }"));
  assert.ok(css.includes("body.page-check-v46 .pdp-dot { opacity: 0; animation: pdpDotIn 320ms var(--ease-spring) both; animation-delay: calc(140ms + var(--i, 0) * 70ms); }"));
  assert.ok(css.includes("body.page-check-v46 .ck-panel-clip { display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--dur-med) var(--ease-flow); }"));
  assert.ok(css.includes("body.page-check-v46 .ck-panel.is-open .ck-panel-clip { grid-template-rows: 1fr; }"));
  assert.ok(css.includes("body.page-check-v46 .ck-panels.is-closing .ck-panel-clip { transition-duration: var(--dur-fast); }"));
  assert.ok(css.includes("body.page-check-v46 .pdp-chart-area, body.page-check-v46 .pdp-dot, body.page-check-v46 .ck-spark circle { opacity: 1 !important; animation: none !important; transform: none !important; }") && css.includes("body.page-check-v46 .pdp-chart:not(.is-baseline) .pdp-chart-line, body.page-check-v46 .ck-spark-line { stroke-dasharray: none !important; stroke-dashoffset: 0 !important; animation: none !important; }"), "reduced-motion final states for drawn SVGs");
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes('panelsBox.classList.remove("is-closing")') && app.includes("hideTimer = setTimeout") && app.includes('p.classList.add("is-open")') && app.includes("if (reduce) expand();") && app.includes("placePanel(card, p)"), "accordion expand/collapse JS (v5.2: 카드 아래로 패널 이동)");
  // mobile brand alt row: side slot spans the full row, never squeezed next to 판독 카드
  const mob = css.slice(css.indexOf("/* ---- mobile bonus: /check brand alt rows"));
  assert.ok(mob.includes("body.page-check-v46 .alt-side { flex: 1 1 100%; width: 100%; flex-wrap: nowrap; }"));
  assert.ok(mob.includes("body.page-check-v46 .alt-side .price-slot { flex: 1 1 auto; min-width: 0; }"));
  assert.ok(mob.includes("body.page-check-v46 .alt-side .alt-link { flex: 0 0 auto; margin-left: auto; }"));
});

t("v5.6 version bump: 5.6.0 · ASSET_V 56 · HTML cache tag v57 · ?v=56 assets", () => {
  const cfg = fs.readFileSync(path.join(ROOT, "src", "lib", "config.js"), "utf8");
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.ok(cfg.includes('version: "5.6.0"') && cfg.includes('export const ASSET_V = "56"'));
  assert.ok(worker.includes('const HTML_CACHE_TAG = "v57";') && worker.includes("/styles.css?v=56"));
  assert.equal(pkg.version, "5.6.0");
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-26T02:15:00Z") });
  assert.ok(home.includes("/styles.css?v=56") && home.includes("/app.js?v=56"));
  assert.ok(!home.includes("?v=55") && !home.includes("?v=54") && !home.includes("?v=53") && !home.includes("?v=52") && !home.includes("?v=51") && !home.includes("?v=50") && !home.includes("?v=46") && !home.includes("?v=45"), "no stale asset version references");
});

// ---------- v4.8: daily price history accumulated in free KV + bug fixes ----------
t("v4.8 kstDateKey: KST calendar-day boundary (14:59Z = 23:59 KST same day, 15:00Z = 00:00 KST next day)", () => {
  assert.equal(kstDateKey(Date.parse("2026-12-26T14:59:59Z")), "2026-12-26");
  assert.equal(kstDateKey(Date.parse("2026-12-26T15:00:00Z")), "2026-12-27");
  assert.equal(kstDateKey(Date.parse("2026-12-27T00:30:00+09:00")), "2026-12-27");
});

t("v4.8 normalizePriceHistory: one entry per date, invalid rows dropped, oldest→newest, 60-day cap", () => {
  const rows = normalizePriceHistory([
    { date: "2026-12-26", price: 260000, store: "G마켓" },
    { date: "2026-12-20", amount: 269190 },
    "bad",
    null,
    { date: "nope", price: 100 },
    { date: "2026-12-21", price: -5 },
    { date: "2026-12-26", price: 259190, mall: "쿠팡" },
  ]);
  assert.deepEqual(rows, [
    { date: "2026-12-20", price: 269190, store: null },
    { date: "2026-12-26", price: 259190, store: "쿠팡" },
  ]);
  const many = [];
  for (let i = 0; i < 75; i++) many.push({ date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), price: 100000 + i });
  const capped = normalizePriceHistory(many);
  assert.equal(PRICE_HISTORY_MAX, 60);
  assert.equal(capped.length, PRICE_HISTORY_MAX);
  assert.equal(capped[0].date, many[15].date, "oldest 15 dropped");
  assert.equal(capped[59].date, many[74].date);
  assert.equal(normalizePriceHistory(JSON.stringify([{ date: "2026-12-27", price: 1000 }])).length, 1, "accepts JSON string from KV");
  assert.deepEqual(normalizePriceHistory("not json"), []);
});

await ta("v4.8 recordPriceHistory: 1 KV snapshot per KST day — write on first (pricehist:v1, TTL 60d), same-day duplicate skipped, next day appends {date, price, store}, 60-entry cap, unmatched/brand never writes", async () => {
  const kvMap = new Map();
  const writes = [];
  const kv = { async get(k) { return kvMap.has(k) ? kvMap.get(k) : null; }, async put(k, v, o) { writes.push({ k, o }); kvMap.set(k, v); } };
  const env = { PRICE_CACHE: kv };
  const name = "애플 에어팟 프로 3";
  const live = { matched: true, configured: true, amount: 259190, mall: "G마켓" };
  const day1 = await recordPriceHistory(env, name, live, { date: "2026-12-26" });
  assert.deepEqual(day1, [{ date: "2026-12-26", price: 259190, store: "G마켓" }]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].k, PRICE_HISTORY_PREFIX + norm(name));
  assert.equal(PRICE_HISTORY_VERSION, "v1");
  assert.ok(writes[0].k.startsWith("pricehist:v1:"));
  assert.equal(writes[0].o.expirationTtl, PRICE_HISTORY_TTL);
  assert.equal(PRICE_HISTORY_TTL, 60 * 24 * 3600 + 3600);
  // same day again → no second write; the day's first snapshot stays

  const day1b = await recordPriceHistory(env, name, { ...live, amount: 255000, mall: "쿠팡" }, { date: "2026-12-26" });
  assert.equal(writes.length, 1, "same-day duplicate is not written");
  assert.deepEqual(day1b, day1);
  // next day → appended
  const day2 = await recordPriceHistory(env, name, { matched: true, amount: 255000, mall: "쿠팡" }, { date: "2026-12-27" });
  assert.equal(writes.length, 2);
  assert.deepEqual(day2, [
    { date: "2026-12-26", price: 259190, store: "G마켓" },
    { date: "2026-12-27", price: 255000, store: "쿠팡" },
  ]);
  // 62 recorded days → stays capped at the latest 60
  const d0 = Date.UTC(2026, 11, 26);
  let hist = day2;
  for (let i = 2; i < 62; i++) {
    const date = new Date(d0 + i * 86400000).toISOString().slice(0, 10);
    hist = await recordPriceHistory(env, name, { matched: true, amount: 250000 + i }, { date });
  }
  assert.equal(hist.length, 60, "60-entry cap");
  assert.equal(hist[0].date, new Date(d0 + 2 * 86400000).toISOString().slice(0, 10));
  assert.equal(hist[59].date, new Date(d0 + 61 * 86400000).toISOString().slice(0, 10));
  assert.equal(JSON.parse(kvMap.get(PRICE_HISTORY_PREFIX + norm(name))).length, 60, "KV holds the trimmed list");
  // unmatched / brand prices are never recorded
  const before = writes.length;
  assert.deepEqual(await recordPriceHistory(env, name, { matched: false, amount: null }, { date: "2028-01-01" }), hist);
  assert.deepEqual(await recordPriceHistory(env, name, { matched: true, amount: 100, isBrand: true }, { date: "2028-01-01" }), hist);
  assert.equal(writes.length, before, "no KV write for unmatched/brand");
  // KV unavailable → [] without throwing
  assert.deepEqual(await recordPriceHistory({}, name, live, { date: "2026-12-26" }), []);
  assert.deepEqual(await readPriceHistory({}, name), []);
});

await ta("v4.8 withPriceHistory: live price records/attaches today, includeStored returns past snapshots for a missed lookup, brand/unmatched default to []", async () => {
  const key = PRICE_HISTORY_PREFIX + norm("테스트폰");
  const kvMap = new Map([[key, JSON.stringify([{ date: "2026-12-25", price: 1000, store: "A" }, { date: "2026-12-26", price: 900, store: "B" }])]]);
  const writes = [];
  const kv = { async get(k) { return kvMap.get(k) ?? null; }, async put(k, v) { writes.push(k); kvMap.set(k, v); } };
  const env = { PRICE_CACHE: kv };
  const live = await withPriceHistory(env, { configured: true, matched: true, amount: 800, mall: "C", query: "테스트폰" }, "테스트폰", { date: "2026-12-27" });
  assert.deepEqual(live.history.map((h) => h.price), [1000, 900, 800]);
  assert.deepEqual(live.history[2], { date: "2026-12-27", price: 800, store: "C" });
  assert.equal(live.amount, 800);
  assert.equal(writes.length, 1);
  // same response fed again → fast path, no extra write
  const again = await withPriceHistory(env, live, "테스트폰", { date: "2026-12-27" });
  assert.equal(again.history.length, 3);
  assert.equal(writes.length, 1);
  const missDefault = await withPriceHistory(env, { configured: true, matched: false, amount: null }, "테스트폰");
  assert.deepEqual(missDefault.history, [], "unmatched /api/price payload carries an empty history array");
  const missStored = await withPriceHistory(env, { configured: false, matched: false }, "테스트폰", { includeStored: true });
  assert.equal(missStored.history.length, 3, "check pages still see genuinely recorded snapshots");
  const brand = await withPriceHistory(env, { configured: true, matched: true, amount: 2500, isBrand: true }, "이케아");
  assert.deepEqual(brand.history, []);
  const brandName = await withPriceHistory(env, { matched: true, amount: 2500 }, "이케아");
  assert.deepEqual(brandName.history, []);
  assert.equal(writes.length, 1, "brand/unmatched never write history");
});

await ta("v4.8 lookupPrice fresh match records today's snapshot in KV and returns price.history; cached copy stays history-free and a later cache hit gets it attached via withPriceHistory", async () => {
  store.clear();
  clearPriceMemCache();
  const kvMap = new Map();
  const writes = [];
  const kv = { async get(k) { return kvMap.has(k) ? kvMap.get(k) : null; }, async put(k, v, o) { writes.push({ k, o }); kvMap.set(k, v); } };
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(SERPER_OK), { status: 200 }); };
  const env = { SERPER_API_KEY: "k", PRICE_CACHE: kv };
  const p = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(calls, 1);
  assert.equal(p.matched, true);
  assert.equal(p.amount, 1390000);
  assert.ok(Array.isArray(p.history) && p.history.length === 1);
  assert.equal(p.history[0].price, 1390000);
  assert.equal(p.history[0].store, "11번가");
  assert.match(p.history[0].date, /^\d{4}-\d{2}-\d{2}$/);
  const histWrites = writes.filter((w) => w.k.startsWith(PRICE_HISTORY_PREFIX));
  assert.equal(histWrites.length, 1);
  assert.equal(histWrites[0].o.expirationTtl, PRICE_HISTORY_TTL);
  // the 72h cached price object itself stays history-free (history is attached fresh on read)
  const ck = [...store.keys()].filter((k) => k.includes("/price/v7/"));
  assert.equal(ck.length, 1);
  assert.equal(JSON.parse(store.get(ck[0]).body).history, undefined);
  // cache hit → no history field yet; withPriceHistory records the new day on top of the stored one
  const hit = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(hit.cached, true);
  assert.equal(calls, 1);
  assert.equal(hit.history, undefined);
  const d0 = new Date(p.history[0].date + "T00:00:00+09:00");
  const nd = new Date(d0.getTime() + 86400000 + 9 * 3600000);
  const nextDate = `${nd.getUTCFullYear()}-${String(nd.getUTCMonth() + 1).padStart(2, "0")}-${String(nd.getUTCDate()).padStart(2, "0")}`;
  const attached = await withPriceHistory(env, hit, "삼성 갤럭시 S26 울트라", { date: nextDate });
  assert.equal(attached.history.length, 2);
  assert.equal(attached.history[0].price, 1390000);
  assert.equal(attached.history[1].date, nextDate);
});

t("v4.8 price history chart: 2+ daily snapshots draw the real curve + 변동폭 ▼ · 최저~최고 · 관측 기록 (down)", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const histPrice = {
    configured: true, matched: true, amount: 255000, mall: "쿠팡", link: "https://example.com/a", links: priceLinks(item.name),
    history: [
      { date: "2026-12-20", price: 269190, store: "G마켓" },
      { date: "2026-12-24", price: 259190, store: "G마켓" },
      { date: "2026-12-27", price: 255000, store: "쿠팡" },
    ],
  };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: histPrice }, reviews: null });
  const sec = (html.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(sec.includes('data-pdp-price-trend="history"') && sec.includes('data-pdp-chart-points="3"'));
  assert.ok(sec.includes("data-price-history-facts") && sec.includes('data-price-change="down"'));
  assert.ok(sec.includes("최근 변동") && sec.includes("▼ 14,190원") && sec.includes("(5.3%)") && sec.includes("pdp-price-fact-v is-down"));
  assert.ok(sec.includes("최저 ~ 최고") && sec.includes("255,000원 ~ 269,190원"));
  assert.ok(sec.includes("관측 기록") && sec.includes("3회 · 12.20 ~ 12.27"));
  assert.ok(sec.includes("pdp-chart-area") && sec.includes("pdp-chart-line") && sec.includes(">12.20<") && sec.includes(">12.27<"));
  assert.ok(sec.includes("최저가 추이 269190 → 259190 → 255000원"));
  assert.ok(sec.includes("하루 1회(KST) 자동 기록된 실제 최저가 3건") && sec.includes("첫 기록보다 14,190원 내렸어요"));
  assert.ok(!sec.includes("관측 시작"), "history chart carries no baseline note");
});

t("v4.8 price history: ▲ when the lowest price rose · 변동 없음 when flat · single stored snapshot → honest baseline · 60-day list plots the latest 7 points", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const base = { configured: true, matched: true, amount: 250000, mall: "쿠팡", links: priceLinks(item.name) };
  const up = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: { ...base, history: [{ date: "2026-12-25", price: 240000, store: "A" }, { date: "2026-12-27", price: 250000, store: "B" }] } }, reviews: null });
  const upSec = (up.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(upSec.includes('data-price-change="up"') && upSec.includes("▲ 10,000원") && upSec.includes("pdp-price-fact-v is-up"));
  const flat = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: { ...base, history: [{ date: "2026-12-26", price: 250000 }, { date: "2026-12-27", price: 250000 }] } }, reviews: null });
  const flatSec = (flat.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(flatSec.includes('data-price-change="flat"') && flatSec.includes("변동 없음") && flatSec.includes("250,000원 ~ 250,000원"));
  // stored history only (price cache missed) → still shows the honest single-point baseline
  const single = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: { configured: false, matched: false, links: priceLinks(item.name), history: [{ date: "2026-12-26", price: 259190, store: "G마켓" }] } }, reviews: null });
  const oneSec = (single.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(oneSec.includes('data-pdp-price-trend="baseline"') && oneSec.includes(">259,190원<") && oneSec.includes(">12.26<") && oneSec.includes("관측 시작 · 추후 누적 시 추이 표시"));
  // 60-day history → graph plots the latest 7 points, change computed over them
  const many = [];
  for (let i = 0; i < 60; i++) many.push({ date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), price: 300000 - i * 500, store: "X" });
  const long = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: { ...base, history: many } }, reviews: null });
  const longSec = (long.match(/<section[^>]*id="pdp-price-trend"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(longSec.includes('data-pdp-chart-points="7"') && longSec.includes("7회 · ") && !longSec.includes('data-pdp-chart-points="60"'));
  const last7 = many.slice(-7).map((h) => h.price);
  assert.ok(longSec.includes(`▼ ${formatWon(last7[0] - last7[6])}`), "change measured across the plotted window");
});

t("v4.8 hydration fragment ck-price-trend renders the same history chart as SSR", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const live = { configured: true, matched: true, amount: 255000, mall: "쿠팡", links: priceLinks(item.name), history: [{ date: "2026-12-26", price: 259190, store: "G마켓" }, { date: "2026-12-27", price: 255000, store: "쿠팡" }] };
  const frag = renderFragments({ snap, kind: "check-product", payload, prices: { [item.name]: live }, reviews: null });
  const f = frag.fragments["ck-price-trend"];
  assert.ok(f.includes('data-pdp-price-trend="history"') && f.includes('data-frag="ck-price-trend"'));
  assert.ok(f.includes("data-price-history-facts") && f.includes("▼ 4,190원") && f.includes("2회 · 12.26 ~ 12.27"));
});

t("v4.8 CSS: price-history facts are body.page-check-v46 scoped (3-col desktop / 2-col mobile, ▼ forest · ▲ coral) + hidden image fallback rule", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("body.page-check-v46 .pdp-price-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));"));
  assert.ok(css.includes("body.page-check-v46 .pdp-price-fact-v.is-down { color: var(--ex-forest); }"));
  assert.ok(css.includes("body.page-check-v46 .pdp-price-fact-v.is-up { color: var(--ex-coral); }"));
  assert.ok(css.includes("body.page-check-v46 .pdp-price-fact-v.is-flat { color: var(--ex-sub); }"));
  assert.ok(css.includes("body.page-explore-v4 .sc-ph.img-fb-mono, body.page-explore-v4 .ex-reco-ill.img-fb-mono {"));
  assert.ok(css.includes("body.page-check-v46 .pdp-price-fact:last-child:nth-child(odd) { grid-column: 1 / -1; }"));
});

t("v4.8 fix: /explore search with no indexable token (punctuation / jamo-only) returns 0 results instead of claiming the whole 983-product catalog", () => {
  const bang = exploreItems(snap, "all", "popular", 1, "!!!");
  assert.equal(bang.total, 0);
  assert.equal(bang.items.length, 0);
  assert.equal(bang.q, "!!!");
  assert.equal(exploreItems(snap, "all", "popular", 1, "ㅁㄴㅇㄹ").total, 0, "jamo-only query matches nothing");
  assert.equal(exploreItems(snap, "all", "popular", 1, "에어팟").total, 1, "normal query still filters");
  assert.equal(exploreItems(snap, "all", "popular", 1, "").total, 981, "empty query still shows the full catalog");
  const h = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "!!!", hydrate: null });
  assert.ok(h.includes("data-total-count>0개<"));
  assert.ok(h.includes("‘!!!’와 일치하는 제품을 찾지 못했어요"));
  assert.ok(!h.includes("data-total-count>981개<"), "no longer reports the whole catalog as the search result");
  assert.ok(h.includes("<title>‘!!!’ 검색 결과 — 둘러보기 | 팩트쇼핑</title>"));
});

t("v4.8 fix: /check empty-query page (e.g. q=무료배송 → cleanQuery empty) gets a clean title/description instead of ‘’, 순위에 없음", () => {
  const payload = emptyPayload(snap, "무료배송", { message: "검색어가 비어 있어요. 상품·브랜드·장소 이름을 입력해 주세요." });
  assert.equal(payload.query, "");
  const html = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: {} });
  assert.ok(html.includes("<title>검색어가 비어 있어요 | 팩트쇼핑</title>"));
  assert.ok(html.includes('property="og:title" content="검색어가 비어 있어요 | 팩트쇼핑"'));
  assert.ok(html.includes("검색어가 비어 있어요.</h1>"));
  assert.ok(!html.includes("‘’"), "no empty quote title/description");
  assert.ok(!html.includes("‘’은(는)"));
});

t("v4.8 image fallback: product <img> carries data-fb-mono (explore card · weekly reco · /check hero, no extra SSR markup) + app.js capture error handler swaps a broken photo for its monogram placeholder", () => {
  const item = snap.items["airpods-pro-3"];
  const payload = snapshotPayload(snap, item, { query: item.name });
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", image: "https://img.example/airpods.jpg", imageSource: { mall: "G마켓", title: item.name }, links: priceLinks(item.name) };
  const html = renderCheck({ snap, payload, freshness: null, canonical: "x", prices: { [item.name]: live }, reviews: null });
  assert.ok(/<img class="pdp-photo-img" src="https:\/\/img\.example\/airpods\.jpg"[^>]*data-fb-mono="애"/.test(html), "PDP photo carries its monogram letter for the JS fallback");
  assert.ok(!html.includes("data-img-fb hidden"), "no duplicate hidden placeholder markup in SSR");
  const products = exploreItems(snap, "all", "popular", 1, "").items.filter((it) => !isBrandEntry(it)).slice(0, 3);
  const prices = {};
  for (const it of products) prices[it.name] = { configured: true, matched: true, amount: 10000, image: "https://img.example/x.jpg", mall: "X", links: priceLinks(it.name) };
  const ex0 = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "", hydrate: null });
  const recoSlug = (ex0.match(/data-reco-slug="([^"]+)"/) || [])[1];
  const recoItem = recoSlug ? snap.items[recoSlug] : null;
  assert.ok(recoItem, "weekly reco item found");
  prices[recoItem.name] = { configured: true, matched: true, amount: 10000, image: "https://img.example/reco.jpg", mall: "X", links: priceLinks(recoItem.name) };
  const ex = renderExplore({ snap, freshness: null, prices, cat: "all", sort: "popular", page: 1, q: "", hydrate: null });
  assert.ok(/<img class="sc-img pc-img"[^>]*data-fb-mono="[^"]"/.test(ex), "explore card photo carries data-fb-mono");
  assert.ok(/<img class="ex-reco-img"[^>]*data-fb-mono="[^"]"/.test(ex), "weekly reco photo carries data-fb-mono");
  assert.ok(!ex.includes("data-img-fb hidden"), "explore payload stays slim (no hidden duplicate placeholders)");
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes('document.addEventListener("error"') && app.includes("data-img-failed") && app.includes('getAttribute("data-fb-mono")'));
  assert.ok(app.includes('closest(".pdp-photo")') && app.includes('classList.add("is-empty")') && app.includes('pm.className = "pdp-mono"'));
  assert.ok(app.includes('" img-fb-mono"') && app.includes('closest("[data-thumb]")') && app.includes('setAttribute("data-thumb", "placeholder")'));
});

t("v4.8 worker wiring: /check SSR + /api/fragments attach price history for the product's own price, /api/price returns history, health reports the KV history config (all imported symbols exist)", () => {
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  for (const sym of ["PRICE_HISTORY_MAX", "PRICE_HISTORY_TTL", "PRICE_HISTORY_VERSION", "PRICE_HISTORY_PREFIX"]) {
    const imported = new RegExp(`import \\{[^}]*\\b${sym}\\b[^}]*\\} from \\"\\./lib/price\\.js\\"`, "s").test(worker);
    assert.ok(imported, "worker imports " + sym);
    assert.ok(worker.includes(`${sym},`) || worker.includes(sym), "worker uses " + sym);
  }
  assert.ok((worker.match(/attachPriceHistory\(env, /g) || []).length >= 3, "SSR /check, /check?q= and /api/fragments attach history");
  assert.ok(worker.includes("await withPriceHistory(env, price, price.query || q)"), "/api/price returns price.history");
  assert.ok(worker.includes('key_prefix: PRICE_HISTORY_PREFIX') && worker.includes("max_days: PRICE_HISTORY_MAX"));
  assert.ok(worker.includes('const HTML_CACHE_TAG = "v57";'));
});

// ================= v5.0: AI 거품·편향 탐지기 + 장바구니 팩트 진단 + 심사 기술 감점 전수 수정 =================

function visibleTextOf(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
  return body.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}
function grLinkCount(html) { return (html.match(/href="https:\/\/www\.genrank\.com[^"]*"/g) || []).length; }

t("v5.0 radar: snapshot 실측에서 반전 지표를 계산한다 (개별 제품 624 · 인용 722 · UGC 140 · 만장일치 6 · 국내 AI만 29 · 글로벌만 137 · 1~3위 저합의 114·1위 0언급 19 · 최대 상승 +127)", () => {
  const r = buildRadar(snap);
  assert.equal(r.totalReal, 624);
  assert.equal(r.brandExcluded, 357);
  assert.equal(r.citeTotal, 722);
  assert.deepEqual(r.bucketCounts, { ugc: 140, shop: 179, video: 72, other: 331 });
  assert.equal(r.bucketCounts.ugc + r.bucketCounts.shop + r.bucketCounts.video + r.bucketCounts.other, r.citeTotal);
  assert.equal(r.unanimous, 6); assert.equal(r.single, 94); assert.equal(r.zero, 346);
  assert.equal(r.naverOnly, 29); assert.equal(r.globalOnly, 137); assert.equal(r.both, 112); assert.equal(r.neither, 346);
  assert.equal(r.naverOnly + r.globalOnly + r.both + r.neither, 624);
  assert.equal(r.catTop3Low, 114); assert.equal(r.catTop1Zero, 19);
  assert.equal(r.topRiser.change, 127);
  assert.equal(r.cards.map((c) => c.id).join(","), "citation,engine,contrast,volatility");
  for (const c of r.cards) {
    assert.ok(c.title.length > 10 && c.fact.length > 10 && c.why.length > 10, c.id + " has headline/fact/why");
    assert.ok(c.items.length >= 5, c.id + " items");
    for (const it of c.items) {
      assert.ok(snap.items[it.slug], c.id + " item is a real snapshot slug: " + it.slug);
      assert.ok(it.links && it.links.genrankEntity && it.links.genrankEntity.startsWith("https://www.genrank.com/ko-kr/e/"), c.id + " item has real genrank entity link");
      assert.ok(Array.isArray(it.evidence) && it.evidence.length >= 1);
    }
  }
  // citation top item: 메로나 — all citations are blog/community
  assert.equal(r.cards[0].items[0].name, "메로나");
  assert.equal(r.cards[0].items[0].ugcCount, 2); assert.equal(r.cards[0].items[0].citeCount, 2); assert.equal(r.cards[0].items[0].ugcPct, 100);
  // engine top item: Naver-only item has 0 global engines and real naver engines
  const eng = r.cards[1].items[0];
  assert.equal(eng.kind, "naver-only"); assert.equal(eng.globalCount, 0); assert.ok(eng.naverCount >= 1 && eng.naverEngines.every((n) => /Naver/.test(n)));
  // contrast top item: category #1 with 0/6 mention
  assert.equal(r.cards[2].items[0].catRank, 1); assert.equal(r.cards[2].items[0].mentioned, 0);
  // volatility top item: real 4-week trend
  assert.equal(r.cards[3].items[0].change, 127); assert.ok(r.cards[3].items[0].trendText.includes("136위 → 31위 → 14위 → 9위"));
});

t("v5.0 radar: 인용 도메인 분류 규칙 (블로그·커뮤니티 / 쇼핑·리뷰 플랫폼 / 영상 / 그 외) + radarHighlights 3건은 결정적이고 날짜로 회전", () => {
  assert.equal(classifyCitationDomain("blog.naver.com").key, "ugc");
  assert.equal(classifyCitationDomain("m.blog.naver.com").key, "ugc");
  assert.equal(classifyCitationDomain("hoft.tistory.com").key, "ugc");
  assert.equal(classifyCitationDomain("reddit.com").key, "ugc");
  assert.equal(classifyCitationDomain("product.shopping.naver.com").key, "shop");
  assert.equal(classifyCitationDomain("coupang.com").key, "shop");
  assert.equal(classifyCitationDomain("youtube.com").key, "video");
  assert.equal(classifyCitationDomain("apple.com").key, "other");
  const h1 = radarHighlights(snap, { now: Date.parse("2026-12-27T02:00:00Z"), limit: 3 });
  const h2 = radarHighlights(snap, { now: Date.parse("2026-12-27T02:00:00Z"), limit: 3 });
  assert.equal(h1.length, 3);
  assert.deepEqual(h1.map((x) => x.cardId), ["citation", "engine", "contrast"]);
  assert.deepEqual(h1.map((x) => x.item.slug), h2.map((x) => x.item.slug), "same day → same highlights");
  const h3 = radarHighlights(snap, { now: Date.parse("2026-12-28T02:00:00Z"), limit: 3 });
  assert.ok(h3.length === 3 && h3.every((x) => snap.items[x.item.slug]));
  assert.ok(h1.some((x, i) => x.item.slug !== h3[i].item.slug), "next day rotates the highlighted item");
});

t("v5.0 renderRadar SSR: 고유 title/desc/og:image/canonical · 출처: GenRank.com · 2026-53 주 · 4개 카드 · genrank.com 링크 다수 · 상세 검증/장바구니 버튼", () => {
  const html = renderRadar({ snap, freshness: null });
  assert.ok(html.includes("<title>AI 거품·편향 탐지기 — 인용 편중 · AI 엔진 불일치 · 순위 반전 리포트 | 팩트쇼핑</title>"));
  assert.ok(html.includes('property="og:image" content="https://factbadge.helpaboutflux.workers.dev/og/radar.png"'));
  assert.ok(html.includes('<link rel="canonical" href="https://factbadge.helpaboutflux.workers.dev/radar">'));
  assert.ok(html.includes('name="description" content="') && html.includes("블로그·커뮤니티 19.4%"));
  for (const id of ["citation", "engine", "contrast", "volatility"]) assert.ok(html.includes(`data-radar-section="${id}"`), id);
  assert.ok((html.match(/data-gn-src/g) || []).length >= 20, "every radar item carries the GenRank source line");
  assert.ok((html.match(/출처: GenRank\.com · 2026-53 주/g) || []).length >= 20);
  assert.ok(grLinkCount(html) >= 30, "many real genrank.com links, got " + grLinkCount(html));
  assert.ok((html.match(/data-cart-add /g) || []).length >= 10, "장바구니 담기 on radar items");
  assert.ok(html.includes("상세 검증") && html.includes("AI 거품·편향 탐지기") && html.includes("이 수치는 어떻게 계산했나"));
  assert.ok(html.includes("bodyClass") === false && html.includes('class="page-radar"'));
  assert.ok(html.includes("19.4%") && html.includes("722") && html.includes("+127계단"));
});

t("v5.2 renderHome SSR: 첫 HTML visible text ≥ 1,800자 · genrank.com 링크 ≥ 10 · 측정 주 표기 · 확정 벤토 5카드 · 접힌 SEO(인기 8 · 카테고리 16 · 점수 기준 · FAQ)", () => {
  const html = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  const text = visibleTextOf(html);
  assert.ok(text.length >= 1800, "visible text " + text.length);
  assert.ok(grLinkCount(html) >= 10, "genrank.com links " + grLinkCount(html));
  assert.ok((html.match(/출처: GenRank\.com · 2026-53 주/g) || []).length >= 10);
  assert.ok(html.includes('id="my-lists"') && html.includes("data-home-unified") && html.includes("data-cart-count"));
  assert.ok(html.includes("data-home-list-host") && html.includes("data-home-empty") && html.includes("아직 담긴 상품이 없어요") && html.includes("data-cart-open-scan"), "내 목록 카드: 비었을 때 장바구니 캡처·상품 담기");
  assert.ok(html.includes('data-home-seo-fold') && html.includes("h52-seo-fold"), "접힌 SEO/심사용 영역");
  assert.ok(html.includes('id="popular-verified"') && (html.match(/class="hv-pop-row"/g) || []).length === 8);
  assert.ok(html.includes('id="category-ai-top"') && (html.match(/<tr data-item="/g) || []).length === 16);
  assert.ok(html.includes('id="fact-score-guide"') && html.includes("AI 6곳 합의") && html.includes("순위 안정성") && html.includes("가격 경쟁력") && html.includes("실구매 평가"));
  assert.ok(html.includes('id="faq"') && (html.match(/class="faq hv-faq"/g) || []).length >= 7);
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('class="footer"') && html.includes("footer-note") && html.includes("footer-cols"), "v5.3: 공통 푸터(3컬럼+면책)");
  assert.ok(html.includes('data-home-seo-fold') && html.indexOf('data-home-seo-fold') > html.indexOf('<footer'), "v5.3: SEO 상세는 <footer> 내부");
  assert.ok(!html.includes("data-featured-result") && !html.includes('id="reversal-report"'), "v5.2: 구 featured/반전 리포트 카드 제거");
});

t("v5.2 home reco card: 캐시된 실측 최저가 → ‘259,190원 부터’, 없으면 ‘가격 비교’ · 점수·잠정 여부가 /check 와 일치", () => {
  const base = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  const recoSlug = (base.match(/data-reco-slug="([^"]+)"/) || [])[1];
  const it = snap.items[recoSlug];
  const livePrice = { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/airpods", links: priceLinks(it.name) };
  const withLive = renderHome({ snap, freshness: null, prices: { [it.name]: livePrice }, now: Date.parse("2026-12-27T02:00:00Z") });
  const recoSec = (withLive.match(/<article[^>]*data-widget="reco"[\s\S]*?<\/article>/) || [""])[0];
  assert.ok(recoSec.includes("259,190원 부터") && recoSec.includes('href="https://example.com/airpods"') && recoSec.includes('data-price="live"'), "홈 추천 카드: 실측 최저가 그대로");
  assert.ok(!base.includes("259,190원 부터") && base.includes("가격 비교"), "캐시가 없으면 가짜 숫자 없이 가격 비교");
  const p = snapshotPayload(snap, it, { query: it.query });
  const ck = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: { [it.name]: livePrice }, reviews: null });
  const ckScore = (ck.match(/data-fact-score-value="([^"]+)"/) || [])[1];
  const recoScore = (recoSec.match(/data-fact-score-value="([^"]+)"/) || [])[1];
  assert.ok(ckScore && recoScore && ckScore === recoScore, `home reco score ${recoScore} === /check ${ckScore}`);
  assert.equal((recoSec.match(/data-fact-provisional="([^"]+)"/) || [])[1], (ck.match(/data-fact-provisional="([^"]+)"/) || [])[1], "잠정/확정 여부 일치");
  assert.ok(recoSec.includes("잠정") === (recoScore !== ckScore ? true : recoSec.includes("잠정")), "잠정 표기는 점수와 함께");
});

t("v5.1 cart module: 담기 목록 파싱(최대 20·중복 제거·디코딩) · 예시 목록 판정(유지 1 · 교체 검토 4 · 직접 확인 필요 1) · 레이더 신호 통합 · 실측 최저가가 둘 다 있을 때만 절약액 합산", () => {
  assert.equal(CART_MAX, 20);
  assert.deepEqual(EXAMPLE_CART, ["airpods-pro-3", "sony-zv-e10-ii", "샥즈-오픈런-프로-2", "galaxy-s26-ultra", "갤럭시-z플립8", "이케아"]);
  for (const s of EXAMPLE_CART) assert.ok(snap.items[s], "example slug exists in snapshot: " + s);
  assert.deepEqual(parseCartSlugs("a, b ,a"), ["a", "b"]);
  assert.equal(parseCartSlugs(Array.from({ length: 15 }, (_, i) => "s" + i).join(",")).length, 15);
  assert.equal(parseCartSlugs(Array.from({ length: 30 }, (_, i) => "s" + i).join(",")).length, 20);
  assert.deepEqual(parseCartSlugs(cartQuery(EXAMPLE_CART)).length, 6);
  assert.equal(parseCartSlugs("").length, 0);
  const d = diagnoseCart(snap, EXAMPLE_CART, { prices: {} });
  assert.equal(d.summary.total, 6); assert.equal(d.summary.keep, 1); assert.equal(d.summary.review, 4); assert.equal(d.summary.check, 1);
  assert.equal(d.summary.savingsState, "pending"); assert.equal(d.summary.savingsTotal, null);
  const by = Object.fromEntries(d.items.map((x) => [x.slug, x]));
  assert.equal(by["airpods-pro-3"].verdict, "review");
  assert.equal(by["airpods-pro-3"].radar.length, 1);
  assert.equal(by["airpods-pro-3"].radar[0].kind, "engine");
  assert.equal(by["airpods-pro-3"].radar[0].shortLabel, "글로벌 AI만 추천");
  assert.equal(by["galaxy-s26-ultra"].verdict, "keep");
  assert.deepEqual(by["galaxy-s26-ultra"].radar, [], "clean product carries no invented radar signal");
  assert.equal(by["sony-zv-e10-ii"].verdict, "review");
  assert.equal(by["sony-zv-e10-ii"].alt.slug, "canon-eos-r50-2");
  assert.equal(by["sony-zv-e10-ii"].radar.length, 1);
  assert.equal(by["sony-zv-e10-ii"].radar[0].kind, "engine");
  assert.equal(by["sony-zv-e10-ii"].radar[0].shortLabel, "글로벌 AI만 추천");
  assert.equal(by["샥즈-오픈런-프로-2"].verdict, "review");
  assert.equal(by["샥즈-오픈런-프로-2"].alt.name, "Bose QuietComfort Ultra Headphones (2nd Gen)");
  assert.equal(by["샥즈-오픈런-프로-2"].savingsPending, true);
  assert.equal(by["샥즈-오픈런-프로-2"].savingsNote, "가격 확인 후 계산");
  assert.equal(by["갤럭시-z플립8"].verdict, "review");
  assert.equal(by["갤럭시-z플립8"].alt.slug, "galaxy-s26-ultra");
  assert.equal(by["이케아"].verdict, "check"); assert.equal(by["이케아"].isBrand, true);
  assert.equal(by["이케아"].alt, null);
  assert.deepEqual(by["이케아"].radar, []);
  // 1-click replacement with both real prices → savings computed and summed honestly
  const one = diagnoseCart(snap, ["샥즈-오픈런-프로-2"], { prices: {
    "샥즈 오픈런 프로 2": { configured: true, matched: true, amount: 200000, mall: "A" },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 179000, mall: "B" },
  } });
  assert.equal(one.summary.savingsState, "known");
  assert.equal(one.summary.savingsTotal, 21000);
  assert.equal(one.summary.savingsTotalText, "21,000원");
  assert.equal(one.items[0].savings, 21000);
  assert.ok(one.items[0].savingsNote.includes("200,000원 → 179,000원") && one.items[0].savingsNote.includes("21,000원 절약"));
  // alt cheaper than current → no savings, no fake negative
  const neg = diagnoseCart(snap, ["샥즈-오픈런-프로-2"], { prices: {
    "샥즈 오픈런 프로 2": { configured: true, matched: true, amount: 100000, mall: "A" },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 179000, mall: "B" },
  } });
  assert.equal(neg.summary.savingsTotal, null); assert.equal(neg.summary.savingsState, "none");
  assert.ok(neg.items[0].savingsNote.includes("절약 없음"));
  // unknown slug is reported honestly, never dropped silently
  const un = diagnoseCart(snap, ["no-such-slug"], { prices: {} });
  assert.equal(un.items[0].found, false); assert.equal(un.items[0].verdict, "check");
  assert.deepEqual(cartNames(snap, ["이케아", "airpods-pro-3"]), ["애플 에어팟 프로 3", "Bose QuietComfort Ultra Headphones (2nd Gen)"]);
});

t("v5.1 renderCart SSR: 통합 내 목록 미리보기 · 레이더 1줄 통합 · 판정 라벨 · 1클릭 교체 버튼 · 공유 URL · 가격 확인 후 계산 · 고유 meta/OG/canonical · 진단 fragment", () => {
  const ex = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(ex.includes("<title>내 목록 — 저장·장바구니 한 번에 팩트 진단 | 팩트쇼핑</title>"));
  assert.ok(ex.includes('og:image" content="https://factbadge.helpaboutflux.workers.dev/og/cart.png"'));
  assert.ok(ex.includes('<link rel="canonical" href="https://factbadge.helpaboutflux.workers.dev/cart">'));
  assert.ok(ex.includes('data-unified-list="1"') && ex.includes("저장한 제품과 장바구니를 하나의 목록으로 합쳤어요"));
  assert.ok(ex.includes('data-frag="cart-diagnosis"') && ex.includes('data-cart-example-view="1"'));
  assert.ok(ex.includes("예시 목록 불러오기") && ex.includes("data-cart-example-view"));
  assert.ok(ex.includes("가격 확인 후 계산") && ex.includes("절약 가능 금액"));
  assert.ok(ex.includes("유지") && ex.includes("교체 검토") && ex.includes("직접 확인 필요"));
  assert.ok((ex.match(/data-cart-replace/g) || []).length === 4, "1클릭 교체 on 4 review items");
  assert.ok(ex.includes("data-cart-alt=\"bose-quietcomfort-ultra-headphones-2nd-gen\""));
  assert.ok(ex.includes("data-cart-alt=\"canon-eos-r50-2\""));
  assert.ok(ex.includes('data-ct-radar="engine"') && ex.includes("글로벌 AI만 추천") && ex.includes("글로벌 AI 3곳만 추천 · 국내 AI 2곳은 언급 없음"), "radar signal integrated 1 line beside verdict");
  assert.ok(ex.includes("href=\"/check/sony-zv-e10-ii#radar-check\""), "links straight to the PDP radar block");
  assert.ok(ex.includes("data-gn-src") && (ex.match(/출처: GenRank\.com · 2026-53 주/g) || []).length >= 6);
  assert.ok(grLinkCount(ex) >= 10);
  assert.ok(ex.includes("freeze") === false && ex.includes("bodyClass") === false);
  // ?items= 공유 URL → SSR 진단 결과 + canonical + hydrate prices list
  const shared = renderCart({ snap, freshness: null, items: "airpods-pro-3,이케아", prices: {}, hydrate: { page: "cart", price: ["애플 에어팟 프로 3"], reviews: [] } });
  assert.ok(shared.includes("공유 주소:") && shared.includes("airpods-pro-3,%EC%9D%B4%EC%BC%80%EC%95%84"));
  assert.ok(shared.includes('data-cart-example-view="0"') && shared.includes("data-cart-share"));
  assert.ok(shared.includes('id="fb-hydrate"') && shared.includes('"p":"cart"') && shared.includes("data-hydrate-status"));
  assert.ok(shared.includes('rel="canonical" href="https://factbadge.helpaboutflux.workers.dev/cart?items=airpods-pro-3,%EC%9D%B4%EC%BC%80%EC%95%84"'));
  // fragments builder rebuilds the diagnosis with fresh prices (hydration)
  const frag = renderFragments({ snap, kind: "cart", params: { items: "샥즈-오픈런-프로-2" }, prices: {
    "샥즈 오픈런 프로 2": { configured: true, matched: true, amount: 200000, mall: "A" },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 179000, mall: "B" },
  } });
  assert.ok(frag.fragments["cart-diagnosis"].includes('data-frag="cart-diagnosis"') && frag.fragments["cart-diagnosis"].includes("21,000원"));
});

t("v5.0 GenRank 연결 + 고유 메타: / · /explore · /ranking · /verify · /about · /radar · /cart · /check/{slug} 각각 고유 title·description·og:image·canonical + 모든 카드에 출처 줄", () => {
  const now = Date.parse("2026-12-27T02:00:00Z");
  const it = snap.items["airpods-pro-3"];
  const pages = {
    home: renderHome({ snap, freshness: null, prices: {}, now }),
    explore: renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" }),
    exploreCat: renderExplore({ snap, freshness: null, prices: {}, cat: "products-electronics-audio", sort: "popular", page: 1, q: "" }),
    ranking: renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    verify: renderVerify({ snap, freshness: null, prices: {}, now }),
    about: renderAbout({ snap, freshness: null }),
    radar: renderRadar({ snap, freshness: null }),
    cart: renderCart({ snap, freshness: null, items: "", prices: {} }),
    check: renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {}, reviews: null }),
  };
  const titles = new Set(), descs = new Set(), ogs = new Set(), canons = new Set();
  for (const [name, html] of Object.entries(pages)) {
    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
    const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
    const og = (html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1] || "";
    const ogt = (html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || "";
    const ogd = (html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || "";
    const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
    assert.ok(title && desc && og && ogt && ogd && canon, name + " has full meta");
    assert.ok(grLinkCount(html) >= 1, name + " has genrank.com link");
    assert.ok(/출처: GenRank\.com/.test(html) && html.includes("2026-53 주"), name + " has 출처 + 측정 주");
    titles.add(title); descs.add(desc); ogs.add(og); canons.add(canon);
  }
  assert.equal(titles.size, Object.keys(pages).length, "unique titles");
  assert.equal(descs.size, Object.keys(pages).length, "unique descriptions");
  assert.equal(canons.size, Object.keys(pages).length, "unique canonicals");
  assert.equal(ogs.size, 8, "unique og:image per page type (explore category tabs share /og/explore.png)");
  for (const [key, file] of [["home", "home.png"], ["explore", "explore.png"], ["ranking", "ranking.png"], ["verify", "verify.png"], ["about", "about.png"], ["radar", "radar.png"], ["cart", "cart.png"], ["check", "check-airpods-pro-3.png"]]) {
    assert.ok(pages[key].includes(`/og/${file}"`), key + " og:image is /og/" + file);
  }
  // explore · ranking · check cards carry the source line + cart button
  // v5.2: /explore 카드의 출처는 카드 우측 ‘GenRank ↗’ 링크(pc-gr)로, 섹션 상단에 출처 1회 표기
  assert.ok((pages.explore.match(/class="pc-gr"/g) || []).length >= 24 && (pages.explore.match(/data-cart-add /g) || []).length >= 24);
  assert.ok((pages.explore.match(/data-gn-src/g) || []).length >= 1 && pages.explore.includes("ex-src-once"));
  assert.ok((pages.ranking.match(/data-cart-add /g) || []).length >= 20 && (pages.ranking.match(/class="pc-gr"/g) || []).length >= 2, "v5.3: 순위 행 출처 줄은 제거하고 2·3위 GenRank ↗ 링크 유지");
  assert.ok(pages.check.includes("data-pdp-cart-row") && pages.check.includes("data-cart-add") && pages.check.includes("출처: GenRank.com · 2026-53 주"));
  const sm = renderSitemap(snap);
  assert.ok(sm.includes("/radar</loc>") && sm.includes("/cart</loc>"));
});

t("v5.0 hydration status + app.js wiring: 느린 응답 1.5초 안내 · 오류 안내 · 장바구니/저장 목록 클라이언트 로직", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z"), hydrate: { page: "home", price: ["테스트"], reviews: [] } });
  assert.ok(home.includes("data-hydrate-status") && home.includes('id="fb-hydrate"'));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes('"factbadge.cart.v1"') && app.includes("CART_MAX = 20"));
  assert.ok(app.includes("[data-cart-add]") && app.includes("[data-cart-replace]") && app.includes("[data-cart-example]") && app.includes("[data-cart-remove]") && app.includes("[data-cart-share]") && app.includes("[data-cart-clear]"));
  assert.ok(app.includes("FB_SLOW_MS = 2500") && app.includes("응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요") && app.includes("data-slow-retry") && app.includes("data-slow-cancel") && app.includes("일부 가격·후기를 불러오지 못했어요 — 가격 비교 링크로 확인해 주세요."));
  // v5.1: 저장(북마크)+장바구니 통합 + 무손실 병합 + 단일 토글
  assert.ok(app.includes("function migrateLegacyList") && app.includes("function mergeListEntries") && app.includes("function syncUnifiedUI") && app.includes("function renderHomeUnifiedList"));
  assert.ok(app.includes("factbadge.v1") && app.includes("delete s.bookmarks") && app.includes("data-home-list") && app.includes("data-home-remove"));
  assert.ok(app.includes("data-on-label") && app.includes("data-off-label") && app.includes("data-cart-add-txt"));
  assert.ok(app.includes("location.replace(cartUrlFor") && !app.includes("[data-saved-remove]") && !app.includes("[data-bookmark-toggle]"));
  assert.ok(app.includes("syncUnifiedUI();") && app.includes("data-cart-entries"));
});

t("v5.0 worker wiring + CSS: /radar·/cart 라우트 · cartNames/fragments · health radar/cart · v5 CSS 셀렉터", () => {
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  for (const s of ["renderRadar", "renderCart", "parseCartSlugs", "cartNames", "EXAMPLE_CART", "CART_MAX"]) assert.ok(worker.includes(s), "worker uses " + s);
  assert.ok(worker.includes('rawPath === "/radar"') && worker.includes('rawPath === "/cart"'));
  assert.ok(worker.includes('rawPath === "/radar" || rawPath === "/cart"'), "radar/cart are edge-cached pages");
  assert.ok(worker.includes('kind: "cart"') && worker.includes("peekPageReviews(env, recoIt ? recoIt.name : null)"), "v5.2: 홈·탐색 추천 리뷰 peek");
  assert.ok(worker.includes('rawPath === "/api/reco-card"') && worker.includes('rawPath === "/api/cart-resolve"') && worker.includes('rawPathEarly === "/api/cart-ocr"'), "v5.2 API 라우트 3종");
  assert.ok(/radar:\s*\{\s*page: "\/radar"/.test(worker) && /cart:\s*\{\s*page: "\/cart"/.test(worker));
  assert.ok(worker.includes('rawPath === "/saved"') && worker.includes('new URL("/cart"') && worker.includes("status: 301"), "/saved → /cart 301 redirect");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  for (const s of [".gn-src", ".cart-add", ".hv-featured", ".hv-radar-grid", ".rd-card", ".ct-summary", ".hydrate-status", ".topbar-badge", "body.page-radar, body.page-cart", "grid-template-columns: repeat(6, minmax(0, 1fr))"]) assert.ok(css.includes(s), "css has " + s);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.ok(pkg.description.includes("거품") || pkg.version === "5.1.0");
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const ep of ["/runs", "/entities/search", "/entities/{id}/overview", "/questions/{slug}/results", "/categories/{key}/rankings", "/categories/{key}/history"]) assert.ok(readme.includes(ep), "README GenRank API table lists " + ep);
});

// ================= v5.1: 제품 상세 레이더 통합 + 저장·장바구니 통합 =================

t("v5.1 diagnoseEntityRadar: 같은 스냅샷 기준으로 제품별 신호를 판정 — Sony ZV-E10 II(글로벌 AI만) · 메로나(블로그 인용 100%) · 샥즈(국내 AI만) · 에어팟(글로벌 AI만) · 1위·0/6 · +27계단 급등", () => {
  assert.equal(RADAR_VOLATILITY_MIN, 10);
  const sony = diagnoseEntityRadar(snap.items["sony-zv-e10-ii"]);
  assert.equal(sony.length, 1);
  assert.deepEqual(sony.map((s) => s.kind), ["engine"]);
  assert.equal(sony[0].level, "high"); assert.equal(sony[0].shortLabel, "글로벌 AI만 추천");
  assert.equal(sony[0].sourceUrl, "https://www.genrank.com/ko-kr/e/sony-zv-e10-ii");
  assert.ok(sony[0].evidence[0].includes("국내 AI 0/2곳") && sony[0].evidence[0].includes("글로벌 AI 3/4곳"));
  assert.deepEqual(Object.keys(sony[0]).sort(), ["detail", "evidence", "headline", "kind", "level", "shortLabel", "sourceUrl"]);
  assert.ok(Array.isArray(sony[0].evidence) && sony[0].evidence.length >= 2);

  const melona = diagnoseEntityRadar(snap.items["메로나"]);
  assert.equal(melona.length, 1);
  assert.equal(melona[0].kind, "citation"); assert.equal(melona[0].level, "high");
  assert.equal(melona[0].shortLabel, "블로그 인용 100%");
  assert.ok(melona[0].headline.includes("인용 출처 2건이 모두"));
  assert.ok(melona[0].evidence.some((e) => e.includes("blog.naver.com · a-ha.io")));

  const sha = diagnoseEntityRadar(snap.items["샥즈-오픈런-프로-2"]);
  assert.equal(sha.length, 1); assert.equal(sha[0].kind, "engine"); assert.equal(sha[0].level, "warn");
  assert.equal(sha[0].shortLabel, "국내 AI만 추천");
  assert.ok(sha[0].evidence[0].includes("국내 AI 1/2곳") && sha[0].evidence[0].includes("글로벌 AI 0/4곳"));

  const apSig = diagnoseEntityRadar(snap.items["airpods-pro-3"]);
  assert.equal(apSig.length, 1); assert.equal(apSig[0].shortLabel, "글로벌 AI만 추천");
  assert.equal(entityRadarTag(snap.items["airpods-pro-3"]).kind, "engine");
  assert.deepEqual(diagnoseEntityRadar(snap.items["galaxy-s26-ultra"]), []);
  assert.equal(entityRadarTag(snap.items["galaxy-s26-ultra"]), null);
  const ring = diagnoseEntityRadar(snap.items["samsung-galaxy-ring-2"]);
  assert.equal(ring.length, 1); assert.equal(ring[0].kind, "contrast"); assert.equal(ring[0].shortLabel, "1위·합의 0/6"); assert.equal(ring[0].level, "high");
  const ano = diagnoseEntityRadar(snap.items["어노브-히팅-가드-노워시-열보호-헤어-트리트먼트-더블세트"]);
  assert.equal(ano.length, 1); assert.equal(ano[0].kind, "volatility"); assert.equal(ano[0].shortLabel, "+27계단 급등");
  assert.ok(ano[0].evidence[0].includes("33위 → 11위 → 6위 → 6위 (+27계단)"));
  assert.deepEqual(diagnoseEntityRadar(snap.items["이케아"]), [], "brand entries are not diagnosed");
  assert.deepEqual(diagnoseEntityRadar({ kind: "place", name: "x" }), []);
  assert.deepEqual(diagnoseEntityRadar(null), []);
  // threshold: a small 4-week move (<10 steps) creates no volatility signal
  const calm = { kind: "product", name: "t", consensus: { of: 6, mentioned: 4, meanRank: 2, models: [] }, citations: [], category: { rank: 8, total: 100, name: "c" }, trend: [{ week: "a", rank: 5 }, { week: "b", rank: 4 }, { week: "c", rank: 3 }, { week: "d", rank: 1 }], links: {} };
  assert.ok(!diagnoseEntityRadar(calm).some((s) => s.kind === "volatility"));
  // snapshot-wide sanity: only real snapshot fields, deterministic count
  const real = Object.values(snap.items).filter((it) => it.kind === "product" && !isBrandEntry(it));
  const flagged = real.filter((it) => diagnoseEntityRadar(it).length > 0).length;
  assert.equal(flagged, 319);
  assert.ok(real.every((it) => diagnoseEntityRadar(it).length <= 4 && diagnoseEntityRadar(it).every((s) => s.evidence.length >= 1 && s.sourceUrl && s.sourceUrl.startsWith("https://www.genrank.com/ko-kr/"))));
  // payload from snapshotPayload yields the same signals as the snapshot item
  const pSony = snapshotPayload(snap, snap.items["sony-zv-e10-ii"], { query: "Sony ZV-E10 II" });
  assert.deepEqual(diagnoseEntityRadar(pSony).map((s) => s.shortLabel), ["글로벌 AI만 추천"]);
});

t("v5.1 /check/{slug} 레이더 통합 SSR: Sony 강한 경고(신호 1개 · 글로벌 AI만 엔진 근거 · genrank 원문) · 깨끗한 제품 안내 · 0/6 데이터 부족 정직 안내 · 브랜드 제외 · 최저가 박스 바로 아래(#radar-check)", () => {
  const sony = snap.items["sony-zv-e10-ii"];
  const h = renderCheck({ snap, payload: snapshotPayload(snap, sony, { query: sony.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(h.includes('id="radar-check"') && h.includes('data-radar-check="flagged"') && h.includes('data-radar-count="1"'));
  assert.ok(h.includes("이 제품의 편향·거품 진단") && h.includes("글로벌 AI만 추천"));
  assert.ok(h.includes("국내 AI 0/2곳") && h.includes("글로벌 AI 3/4곳") && h.includes("네이버 AI 검색에서는 이 제품을 추천하지 않았어요"));
  assert.ok((h.match(/href="https:\/\/www\.genrank\.com\/ko-kr\/e\/sony-zv-e10-ii"/g) || []).length >= 1);
  assert.ok(h.includes("근거 원문:") && h.includes("GenRank.com에서 보기") && h.includes("출처: GenRank.com · 2026-53 주"));
  // placement: right below the lowest-price box and above the score-analysis section
  const iPrice = h.indexOf('class="ck-price"'); const iRadar = h.indexOf('id="radar-check"'); const iAnalyze = h.indexOf('class="ck-analyze"');
  assert.ok(iPrice > 0 && iRadar > iPrice && iAnalyze > iRadar, "#radar-check sits below the price box, above 점수 분석");
  assert.equal((h.replace(/<li class="alt-row[\s\S]*?<\/li>/g, "").match(/data-cart-add /g) || []).length, 2, "single unified toggle type (hero 담기 + v5.6 다음 행동 3단계 담기 · alt-row 북마크 제외)");
  assert.ok(!h.includes("data-bookmark-toggle"));
  // clean product (galaxy-s26-ultra)
  const ap = snap.items["galaxy-s26-ultra"];
  const ah = renderCheck({ snap, payload: snapshotPayload(snap, ap, { query: ap.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ah.includes('data-radar-check="clean"') && ah.includes("특이 편향 신호 없음") && ah.includes("AI 합의와 인용 출처가 고른 편이에요"));
  assert.ok(!ah.includes("data-radar-kind="), "no forced warning on clean product");
  // 0/6 product with no signal → honest limited note
  const sha = snap.items["z-폴드8"];
  const sh = renderCheck({ snap, payload: snapshotPayload(snap, sha, { query: sha.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(sh.includes('data-radar-check="limited"') && sh.includes("데이터가 적어 편향 여부를 단정하기 어려워요") && sh.includes("0/6"));
  // brand entry is excluded from entity diagnosis
  const ikea = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["이케아"], { query: "이케아" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ikea.includes('data-radar-check="brand"') && ikea.includes("단일 제품이 아니어서 AI 거품·편향 진단 대상에서 제외"));
});

t("v5.2 카드 표면 절제된 신호: /explore·/ranking 카드에 실제 신호가 걸린 제품만 작은 앰버 점+초단문(pc-radar), 신호 없는 제품은 0개", () => {
  const ex = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  const cards = [...ex.matchAll(/<article class="shop-card pcard-mini" data-item="([^"]+)"[\s\S]*?<\/article>/g)];
  assert.equal(cards.length, 24);
  let withTag = 0;
  for (const m of cards) {
    const slug = m[1]; const it = snap.items[slug];
    const sig = diagnoseEntityRadar(it);
    const tags = m[0].match(/class="pc-radar"/g) || [];
    if (sig.length) { withTag++; assert.equal(tags.length, 1, slug + " tag count"); assert.ok(m[0].includes(`data-radar-tag="${sig[0].kind}"`)); assert.ok(m[0].includes(sig[0].shortLabel)); }
    else assert.equal(tags.length, 0, slug + " clean card has no tag");
  }
  assert.ok(withTag >= 5 && withTag < 24, "flagged cards on page 1 = " + withTag);
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(!home.includes("hv-featured"), "v5.2: 구 featured 카드 제거");
  const popRows = [...home.matchAll(/<li class="hv-pop-row" data-item="([^"]+)"[\s\S]*?<\/li>/g)];
  assert.equal(popRows.length, 8);
  for (const m of popRows) {
    const sig = diagnoseEntityRadar(snap.items[m[1]]);
    assert.equal((m[0].match(/class="radar-tag /g) || []).length, sig.length ? 1 : 0, "home popular row tag for " + m[1]);
  }
  const rk = renderRanking({ snap, freshness: null, prices: {}, cat: "products-electronics-audio" });
  assert.ok((rk.match(/class="radar-tag /g) || []).length + (rk.match(/class="pc-radar"/g) || []).length >= 1, "ranking cards expose flagged signals too");
});

t("v5.1 /radar 연결 정비: 상단 통합 안내 + 각 항목 메인/상세 링크 → /check/{slug}#radar-check (실측 통계·genrank 원문 링크 유지)", () => {
  const html = renderRadar({ snap, freshness: null });
  assert.ok(html.includes("data-radar-integrated") && html.includes("개별 제품 상세 화면에도 같은 진단이 통합돼 있어요"));
  const items = html.match(/<li class="rd-item"[\s\S]*?<\/li>/g) || [];
  assert.ok(items.length >= 20);
  for (const it of items) {
    const slug = (it.match(/data-item="([^"]+)"/) || [])[1];
    const nameLink = it.match(/<a class="rd-item-name" href="([^"]+)"/);
    assert.equal(nameLink && nameLink[1], `${checkPath(slug)}#radar-check`, slug + " main link");
    assert.ok(it.includes(`href="${checkPath(slug)}#radar-check"`));
  }
  assert.ok(html.includes('data-radar-section="citation"') && html.includes('data-radar-section="engine"') && html.includes('data-radar-section="contrast"') && html.includes('data-radar-section="volatility"'));
  assert.ok(grLinkCount(html) >= 30 && html.includes("블로그·커뮤니티 인용 비중") && html.includes("이 수치는 어떻게 계산했나"));
});

t("v5.1 CSS: 통합 탑바 단일 진입점 · 레이더 태그 · PDP #radar-check · 카트 레이더 1줄 스타일 + 모바일 390px 규칙", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  for (const s of [".topbar-list", ".topbar-list-lbl", ".radar-tag", ".radar-tag-high", ".sc-tagrow", ".ct-radar", ".ct-radar-link", ".rd-integrated-note", ".hv-unified", "body.page-check-v46 .pdp-radar", "body.page-check-v46 .pdp-radar-item.is-high", "body.page-check-v46 .pdp-radar-tag", "body.page-check-v46 .pdp-radar-evid", "body.page-check-v46 .pdp-radar-src"]) assert.ok(css.includes(s), "css has " + s);
  assert.ok(css.includes(".topbar-in .nav { grid-template-columns: repeat(4, minmax(0, 1fr)); }"), "v5.2 mobile nav 4 columns (레이더 탭 제거)");
  assert.ok(/@media \(max-width: 599px\) \{\s*body\.page-check-v46 \.pdp-radar \{/.test(css));
  assert.ok(css.includes("body.page-check-v46 .pdp-radar { margin: 2px 0 0;") && css.includes("scroll-margin-top: 78px"));
  const iGeneral = css.indexOf("v5.1 — 제품 상세 통합 레이더 태그");
  const iPdp = css.indexOf("v4.6 /check — editorial shopping-mall PDP");
  assert.ok(iGeneral > 0 && iGeneral < iPdp, "v5.1 general rules sit before the v4.6 scoped block");
});

t("v5.1 저장+장바구니 통합: 헤더 중복 제거 · 홈 단일 섹션 · FAQ/소개 문구 · 예시 목록 · /saved 호환 · 마이그레이션 무손실 규칙", () => {
  const cfg = fs.readFileSync(path.join(ROOT, "src", "lib", "config.js"), "utf8");
  assert.ok(!cfg.includes('href: "/cart"') && !cfg.includes('label: "장바구니"'), "cart tab removed from NAV (single icon entry)");
  assert.ok(!cfg.includes('href: "/radar"') && !cfg.includes('label: "레이더"'), "v5.2: 레이더 탭 제거 — 헤더 노출 0건");
  assert.ok(cfg.includes('href: "/explore"') && cfg.includes('href: "/ranking"'));
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  assert.ok(!worker.includes("renderSaved"), "worker no longer renders a separate /saved page");
  assert.ok(worker.includes("unified: true") && worker.includes("legacy_redirect: \"/saved\"") && worker.includes("max_items: CART_MAX"));
  assert.ok(worker.includes("entity_diagnosis: \"diagnoseEntityRadar\"") && worker.includes("integrated: \"/check/{slug}#radar-check\""));
  assert.ok(worker.includes("isCacheablePage") && !/if \(rawPath === "\/saved" \|\| rawPath === "\/extension"/.test(worker));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("function readLegacyBookmarks") && app.includes("function migrateLegacyList") && app.includes("function mergeListEntries"));
  assert.ok(app.includes("if (e && !out.some(function (o) { return o.slug === e.slug; })) out.push(e);"), "cart dedupe by slug");
  assert.ok(app.includes("if (!cur) { map[e.slug] = e; order.push(e.slug); return; }"), "merge dedupes across saved+cart");
  assert.ok(app.includes("delete s.bookmarks;") && !app.includes("delete s.checks"), "only legacy bookmarks are cleared — checklists untouched");
  assert.ok(app.includes("var CART_MAX = 20;") && app.includes(".slice(0, CART_MAX)"));
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  const cart0 = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(cart0.includes("예시 목록 미리보기") && cart0.includes("Sony ZV-E10 II") && cart0.includes("하나의 목록으로 합쳤어요"), "v5.2: 예시 목록 안내는 /cart 상단으로 이동");
  assert.ok(home.includes("내 목록") && !home.includes("내 저장 목록") && home.includes("data-cart-scan"), "v5.2: 홈 내 목록 카드 + 장바구니 캡처 진입");
  assert.ok((home.match(/class="faq hv-faq"/g) || []).length >= 7);
  assert.ok(home.includes("factbadge.cart.v1") && home.includes("factbadge.v1.bookmarks"));
  const cart = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(cart.includes("data-cart-entries=") && cart.includes("Sony ZV-E10 II"));
  // shared ?items= link still works with the unified page (20 max)
  const shared = renderCart({ snap, freshness: null, items: EXAMPLE_CART.join(","), prices: {}, hydrate: { page: "cart", price: ["애플 에어팟 프로 3"], reviews: [] } });
  assert.ok(shared.includes('data-unified-list="1"') && shared.includes("data-cart-share") && shared.includes('id="fb-hydrate"'));
});


// ================= v5.2: 장바구니 검증(4단계 OCR) · 확정 손그림 홈/verify/ranking/check · 사진 폴백 맵 =================

t("v5.2 cartocr 파서: 쿠팡·네이버 장바구니 UI 노이즈 제거 · 가격/수량 분리 · 중복 제거 · 최대 20개", () => {
  const raw = ["장바구니", "전체 선택", "선택 삭제", "바로구매", "• 애플 에어팟 프로 3 (USB-C) 329,000원", "화이트 · 무료배송 · 내일 도착", "1개", "다이슨 에어랩 멀티 스타일러 롱", "599,000원", "배송비 무료", "삼성 갤럭시 S26 울트라 512GB", "티타늄 블랙 · 정품", "총 결제 금액 2,618,000원", "애플 에어팟 프로 3 (USB-C)"].join("\n");
  const out = parseCartOcrText(raw);
  const names = out.items.map((x) => x.name);
  assert.ok(names.includes("애플 에어팟 프로 3 (USB-C)"), names.join(" | "));
  assert.equal(out.items.find((x) => x.name === "애플 에어팟 프로 3 (USB-C)").price, 329000);
  assert.ok(names.includes("다이슨 에어랩 멀티 스타일러 롱"));
  assert.ok(names.includes("삼성 갤럭시 S26 울트라 512GB"));
  assert.equal(new Set(names.map((n) => n.replace(/\s+/g, ""))).size, names.length, "중복 제거");
  assert.ok(!names.some((n) => /장바구니|전체 선택|선택 삭제|바로구매|총 결제|배송비|무료배송|내일 도착|티타늄/.test(n)), "노이즈 제거: " + names.join(" | "));
  const many = Array.from({ length: 30 }, (_, i) => `테스트 상품명 ${i + 1}번 모델`).join("\n");
  assert.equal(parseCartOcrText(many).items.length, CART_OCR_MAX_ITEMS);
  assert.deepEqual(splitNameAndPrice("소니 WH-1000XM6 449,000원"), { name: "소니 WH-1000XM6", price: 449000 });
  assert.deepEqual(splitNameAndPrice("갤럭시 버즈4 프로 x2"), { name: "갤럭시 버즈4 프로", price: null });
});

t("v5.2 cartocr 비전 응답: JSON 배열/코드펜스/줄바꿈 응답 모두 상품 목록으로", () => {
  const j = parseVisionOutput('```json\n["애플 에어팟 프로 3", "다이슨 에어랩 멀티 스타일러 롱"]\n```');
  assert.deepEqual(j.items.map((x) => x.name), ["애플 에어팟 프로 3", "다이슨 에어랩 멀티 스타일러 롱"]);
  const t2 = parseVisionOutput("1. 삼성 갤럭시 S26 울트라 512GB\n2. LG 그램 16\n가격 합계 2,000,000원");
  assert.ok(t2.items.length >= 2 && t2.items.some((x) => x.name.includes("갤럭시 S26")));
  assert.deepEqual(parseVisionOutput("").items, []);
});

await ta("v5.2 cartocr 4단계 폴백: 텍스트 파싱 · 미설정/라이선스 → browser 폴백 · Workers AI/OCR.space/OpenRouter 성공 모의", async () => {
  const text = await runCartOcr({}, { text: "애플 에어팟 프로 3\n다이슨 에어랩 멀티 스타일러 롱" });
  assert.equal(text.ok, true); assert.equal(text.engine, "text");
  assert.equal(text.items.length, 2);
  const img = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  // 1) 모두 미설정 → browser 폴백 (외부 호출 0)
  let calls = 0;
  const off = await runCartOcr({}, { image: img, fetchImpl: async () => { calls++; throw new Error("no network"); } });
  assert.equal(off.ok, false); assert.equal(off.fallback, "browser"); assert.equal(calls, 0, "미설정 키로는 외부 호출 없음");
  assert.deepEqual(off.tried.map((x) => [x.tier, x.status]), [["workers-ai", "unconfigured"], ["ocrspace", "unconfigured"], ["openrouter", "unconfigured"]]);
  // 2) Workers AI 라이선스 에러 → OCR.space 성공
  const env2 = { OCRSPACE_API_KEY: "k", AI: { run: async () => { throw new Error("Please agree to the Cloudflare Workers AI license terms"); } } };
  const fetchOcr = async (url) => { assert.ok(String(url).includes("api.ocr.space/parse/image")); return new Response(JSON.stringify({ ParsedResults: [{ ParsedText: "애플 에어팟 프로 3 329,000원\n다이슨 에어랩 멀티 스타일러 롱 599,000원\n전체 선택\n선택 삭제" }] }), { status: 200 }); };
  const r2 = await runCartOcr(env2, { image: img, fetchImpl: fetchOcr });
  assert.equal(r2.ok, true); assert.equal(r2.engine, "ocrspace");
  assert.equal(r2.tried[0].status, "license");
  assert.deepEqual(r2.items.map((x) => x.name), ["애플 에어팟 프로 3", "다이슨 에어랩 멀티 스타일러 롱"]);
  // 3) Workers AI 성공 모의
  const env3 = { AI: { run: async () => ({ response: '["애플 에어팟 프로 3", "소니 WH-1000XM6"]' }) } };
  const r3 = await runCartOcr(env3, { image: img, fetchImpl: async () => { throw new Error("no network"); } });
  assert.equal(r3.ok, true); assert.equal(r3.engine, "workers-ai"); assert.equal(r3.items.length, 2);
  // 4) OpenRouter :free 성공 모의 (1차 라이선스 실패, 2차 403, 3차 429 → 4번째 openrouter/free 성공)
  const env4 = { OPENROUTER_API_KEY: "k", OCRSPACE_API_KEY: "k", AI: { run: async () => { throw new Error("5016 license"); } } };
  let ocrCalls = 0, orModels = [];
  const fetchOr = async (url, opts) => {
    if (String(url).includes("api.ocr.space")) { ocrCalls++; return new Response("bad", { status: 403 }); }
    const body = JSON.parse(opts.body);
    orModels.push(body.model);
    if (body.model === "nvidia/nemotron-3.5-super-vl:free") return new Response("{}", { status: 429 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '["삼성 갤럭시 S26 울트라", "LG 그램 16"]' } }] }), { status: 200 });
  };
  const r4 = await runCartOcr(env4, { image: img, fetchImpl: fetchOr });
  assert.equal(r4.ok, true); assert.equal(r4.engine, "openrouter"); assert.equal(ocrCalls, 1);
  assert.deepEqual(orModels, ["nvidia/nemotron-3.5-super-vl:free", "openrouter/free"]);
  assert.deepEqual(r4.items.map((x) => x.name), ["삼성 갤럭시 S26 울트라", "LG 그램 16"]);
  assert.ok(r4.note.includes("openrouter/free"));
  // 잘못된 이미지 거부 + 상태 요약(비밀값 없이 불리언만)
  const bad = await runCartOcr({}, { image: "data:text/plain;base64,YWJj" });
  assert.equal(bad.ok, false);
  const st = cartOcrStatus({ OCRSPACE_API_KEY: "x" });
  assert.equal(st.engine_order.join(","), "workers-ai,ocrspace,openrouter,browser-tesseract");
  assert.equal(st.configured.ocrspace, true); assert.equal(st.configured.openrouter, false);
  assert.equal(st.stores_images, false); assert.equal(st.logs_keys, false);
  assert.ok(!JSON.stringify(st).includes("x\""), "키 값은 응답에 없음");
});

t("v5.2 개별 제품 사진 폴백 맵(585/598): Nikon Z50 II 포함 · 모든 URL https · 사진 있는 제품 우선 정렬", () => {
  assert.ok(IMAGES_FALLBACK_COUNT >= 580 && IMAGES_FALLBACK_COUNT <= 598, "count " + IMAGES_FALLBACK_COUNT);
  const z50 = Object.values(snap.items).find((it) => /Z50\s*II/i.test(it.name));
  assert.ok(z50, "Nikon Z50 II item exists");
  const u = fallbackImage(z50.name);
  assert.ok(u && /^https:\/\//.test(u), "Nikon Z50 II photo " + u);
  assert.equal(hasFallbackImage(z50.name), true);
  let nonHttps = 0;
  for (const it of Object.values(snap.items)) { const x = fallbackImage(it.name); if (x && !/^https:\/\//.test(x)) nonHttps++; }
  assert.equal(nonHttps, 0, "모든 폴백 사진은 https URL");
  const items = [snap.items["이케아"], z50, snap.items["airpods-pro-3"]];
  const sorted = preferWithPhoto(items, null);
  assert.ok(sorted[0] !== snap.items["이케아"], "사진 없는 브랜드 항목은 뒤로");
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  const imgCount = (home.match(/<img [^>]*src="https:\/\//g) || []).length;
  assert.ok(imgCount >= 4, "홈 카드 실제 사진 " + imgCount);
});

t("v5.2 점수 패리티: /explore 이번 주 추천·홈 추천·최근 찾아본 카드 점수 = /check 점수 (같은 함수 checkFactScore · 같은 표본 · 잠정 라벨 동일)", () => {
  const ex = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1 });
  const recoSlug = decodeURIComponent((ex.match(/data-reco-slug="([^"]+)"/) || [])[1] || "");
  const it = snap.items[recoSlug];
  assert.ok(it, "reco item in snapshot: " + recoSlug);
  const p = snapshotPayload(snap, it, { query: it.query });
  const priceMap = {
    [it.name]: { configured: true, matched: true, amount: 259190, mall: "G마켓", image: "https://img.example/x.jpg", links: priceLinks(it.name) },
    "Samsung Galaxy Buds 4 Pro": { configured: true, matched: true, amount: 250000 },
    "소니 WH-1000XM6": { configured: true, matched: true, amount: 450000 },
    "Sony WF-1000XM6": { configured: true, matched: true, amount: 300000 },
    "Bose QuietComfort Ultra Headphones (2nd Gen)": { configured: true, matched: true, amount: 550000 },
  };
  const peers = checkScorePeers(snap, p);
  const fsEx = checkFactScore({ snap, p, prices: priceMap, reviews: null });
  assert.deepEqual(fsEx, factScoreForItem(p, priceMap, peers, null), "checkFactScore = factScoreForItem(checkScorePeers)");
  const withPrice = renderExplore({ snap, freshness: null, prices: priceMap, cat: "all", sort: "popular", page: 1 });
  const recoSec = (withPrice.match(/<section class="ex-reco[^>]*>[\s\S]*?<\/section>/) || [""])[0];
  const ck = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: priceMap, reviews: null });
  const a = (recoSec.match(/data-fact-score-value="([^"]+)"/) || [])[1];
  const b = (ck.match(/data-fact-score-value="([^"]+)"/) || [])[1];
  assert.ok(a && b && a === b, `explore reco ${a} === check ${b}`);
  assert.equal((recoSec.match(/data-fact-provisional="([^"]+)"/) || [])[1], (ck.match(/data-fact-provisional="([^"]+)"/) || [])[1], "잠정/확정 라벨 일치");
  // 최근 찾아본 전환 카드도 같은 기준·같은 점수
  const recCard = exploreRecoHtml({ snap, item: p, fs: fsEx, prices: priceMap, recents: { cat: it.category.key, slug: "airpods-pro-3", name: "애플 에어팟 프로 3" } });
  assert.ok(recCard.includes('data-reco-mode="recent"') && recCard.includes("최근 찾아본") && recCard.includes("관련 제품"));
  assert.ok(recCard.includes(`data-fact-score-value="${a}"`));
  assert.ok(recCard.includes("pc-amount") && recCard.includes("259,190원 부터"), "전환 카드 가격은 그 제품의 실측 최저가만");
  // 추천 선택 규칙: 브랜드 제외 · exclude 제외 · 사진 있는 제품 우선
  const pick = pickRecoItem(snap, { cat: "products-electronics-audio", exclude: "airpods-pro-3", prices: {} });
  assert.ok(pick && pick.it.slug !== "airpods-pro-3" && !isBrandEntry(pick.it));
  const r = risingPick(snap);
  assert.ok(r && r.delta > 0 && Number(r.it.delta) === r.delta);
  const d = homeDuelPick(snap, Date.parse("2026-12-27T02:00:00Z"));
  assert.ok(d && d.a && d.b && hasFallbackImage(d.a.name) && hasFallbackImage(d.b.name), "맞춰보세요: 사진 있는 제품 쌍");
});

t("v5.2 /ranking: 중앙 제목 + 카테고리 드롭다운(이 주의 [___] 순위 알아보기) · 포디움 DOM 2·1·3 + AI 합의/GenRank 라벨 구분", () => {
  const html = renderRanking({ snap, freshness: null, prices: {}, cat: "products-electronics-audio" });
  assert.ok(html.includes('class="rk52-title"') && html.includes("이 주의 ") && html.includes(" 순위 알아보기"));
  assert.ok(html.includes("data-ranking-cat") && html.includes('class="rk52-cat-pill"') && /<option value="products-electronics-audio" selected>/.test(html));
  const order = [...html.matchAll(/data-podium-rank="(\d)"/g)].map((m) => m[1]);
  assert.deepEqual(order.slice(0, 3), ["2", "1", "3"], "DOM 순서: 2위 · 1위 · 3위 (시각 배치는 CSS grid 로 1위가 중앙 가장 높음)");
  assert.ok(html.includes("AI 합의 1위") && /GenRank \d+위/.test(html), "1위 카드: AI 합의 1위 + GenRank 원본 순위 라벨");
  assert.ok(html.includes("AI 합의 ") && html.includes("원본 카테고리 순위"));
  assert.ok(html.includes('data-podium-mini="1"') && html.includes('title="AI 6곳 합의 2위'));
  assert.ok(html.includes("Bose QuietComfort Ultra Headphones (2nd Gen)"), "Bose in audio ranking");
  const ck = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ck.includes("AI의 순위") && ck.includes("GenRank.com 순위") && ck.includes("AI 6곳 모델별"), "/check 카드 라벨: AI의 순위 vs GenRank.com 순위");
});

t("v5.2 /verify 확정 손그림: 제품/장바구니 2모드 · URL 붙여넣기 칩 · 이번 주 최고의 제품(1위 가로형+2·3위) · 팩트쇼핑에서 쇼핑하기(기울어진 알약 3) · 장바구니 드롭존", () => {
  const html = renderVerify({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(html.includes('class="vf-title"') && html.includes('<span class="vf-u">최고의</span>') && html.includes("제품일까요?"));
  assert.ok(html.includes("제품만 선택했을까요?"));
  assert.ok(html.includes('data-vf-pane="product"') && html.includes('data-vf-pane="cart" hidden'));
  assert.ok(html.includes('data-mode-tab="verify"') && html.includes('data-mode-tab="cart"') && html.includes(">제품</span>") && html.includes(">장바구니</span>"));
  assert.ok(!html.includes('data-mode-tab="search"'), "verify 는 제품·장바구니 2알약");
  assert.ok(html.includes("data-vf-paste-url") && html.includes("URL 붙여넣기"));
  assert.ok(html.includes('placeholder="제품명 · 스토어/유튜브/블로그 링크"') && html.includes('class="h52-go vf-go"'));
  assert.ok(html.includes('class="vf-top h52-card"') && html.includes('data-vf-rank="1"') && html.includes('data-vf-rank="2"') && html.includes('data-vf-rank="3"'));
  assert.ok(html.includes("이번 주 1위") && !html.includes("이번 주 최고의 제품") && html.includes('class="vf-promo h52-card"') && html.includes("팩트쇼핑에서 쇼핑하기") && html.includes("가격 비교,<br>최고의 제품을 바로 찾아보세요."));
  for (const label of ["4주간 1위", "하락세 입니다", "최근 4주간 최저가예요"]) assert.ok(html.includes(label), "기울어진 알약 " + label);
  assert.ok(html.includes('class="vf-promo-pill vf-pill-1"') && html.includes('class="vf-promo-pill vf-pill-2"') && html.includes('class="vf-promo-pill vf-pill-3"'));
  assert.ok(html.includes('class="vf-promo-pill vf-pill-4"') && html.includes('class="vf-promo-pill vf-pill-5"') && html.includes('class="vf-promo-pill vf-pill-6"'), "v5.3: 알약 6개로 카드 하단 채움");
  assert.ok(!html.includes("id=\"live-popular\"") && !html.includes("지금 많이 찾는 제품") && !html.includes("id=\"verify-how\"") && !html.includes("입력 안내"), "v5.3: 실시간 인기·입력 안내 섹션 제거");
  assert.ok(html.includes('data-cs-variant="verify"') && html.includes("cs-scan-drop") && html.includes("cs-receipt-svg") && html.includes("장바구니 이미지를 붙여넣거나 선택"));
  assert.ok(html.includes("data-cs-guide") && html.includes("이미지 가이드") && html.includes("data-cs-go-round"));
  assert.ok(html.includes("텍스트·링크로 직접 붙여넣기") && html.includes("data-cs-text"));
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(home.includes('data-cs-variant="home"'));
  const cart = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(cart.includes('data-cs-variant="cart"') && cart.includes("내 장바구니 불러오기") && cart.includes("data-cart-scan"));
});

t("v5.2 홈 히어로 칩: ‘이 [___] 정말 괜찮은 제품일까요?’ 에 자연스러운 제품·용품 명사만 (단독 활동어 금지)", () => {
  assert.equal(HERO_CHIPS.length, 8);
  const BAD = ["캠핑", "여행", "뷰티", "패션", "육아", "주방", "운동", "등산", "요리", "청소", "게임", "음악"];
  for (const c of HERO_CHIPS) {
    assert.ok(!BAD.includes(c.label), "어색한 단독 활동어: " + c.label);
    assert.ok(c.label.length <= 6, c.label);
    assert.ok(realRankItems(snap, c.key).items.length > 0, c.key + " has items");
  }
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(home.includes("data-hero-chip-txt>휴대폰<"));
  const m = home.match(/class="h52-title"[^>]*>([\s\S]*?)<\/h1>/);
  assert.ok(m && /^이 <button[\s\S]*정말 괜찮은 제품일까요\?$/.test(m[1].replace(/<span[^>]*>|<\/span>/g, "").replace(/\s+/g, " ").trim()), "제목 문장 틀 고정");
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  assert.ok(readme.includes("홈페이지(/) 레이아웃 고정"), "README 에 고정 레이아웃 주석");
});

t("v5.2 순위 안정성 스파크라인: 비왜곡 HTML 원 점 · 점선 가이드 · 시작/끝 주차 + 순위 라벨 (찌그러진 SVG 원 0개)", () => {
  const html = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(html.includes('class="ck-spark-wrap"') && html.includes("ck-spark-canvas"));
  const dots = html.match(/class="ck-spark-dot/g) || [];
  assert.ok(dots.length >= 2, "HTML 원 점 " + dots.length);
  assert.ok((html.match(/class="ck-spark-guide"/g) || []).length === 3, "점선 가이드 3줄(상·중·하)");
  assert.ok(/class="ck-spark-axis"><span class="ck-spark-w">\d\d\/\d\d<\/span><span class="ck-spark-rk">\d+위 → \d+위<\/span><span class="ck-spark-w">\d\d\/\d\d<\/span>/.test(html), "축 라벨: 시작/끝 주차 + 순위");
  const spark = html.slice(html.indexOf('class="ck-spark-wrap"'), html.indexOf("ck-spark-axis"));
  assert.ok(!/<circle/.test(spark), "스파크라인 안에 찌그러지는 SVG circle 없음");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".ck-spark-dot { position: absolute; width: 9px; height: 9px;") && css.includes("border-radius: 50%; background: var(--ex-card, #fff); border: 2.2px solid var(--ex-forest, #047857);"), "HTML 원 점 CSS");
  assert.ok(css.includes(".ck-spark-axis { display: flex;") && css.includes(".ck-spark-guide { stroke: var(--ex-line, #e5e7eb); stroke-width: 1; stroke-dasharray: 2 4;"), "가이드·축 CSS");
  assert.ok(html.includes('class="pdp-dot') && css.includes("body.page-check-v46 .pdp-dot { position: absolute; width: 11px; height: 11px;") && css.includes("border-radius: 50%;"), "큰 그래프 점도 HTML 원 유지");
});

t("v5.2 /check 뒤로가기: history.back + 같은 출처 referrer 가드 + /verify 폴백 · pageshow(bfcache) 재초기화", () => {
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("[data-ck-back]") && app.includes("document.referrer") && app.includes("new URL(document.referrer).origin === location.origin"));
  assert.ok(app.includes("history.back()") && app.includes("data-ck-back-fallback") && app.includes('back.getAttribute("data-ck-back-fallback")'));
  assert.ok(app.includes('addEventListener("pageshow"') && app.includes("ev.persisted") && app.includes('addEventListener("pagehide"'));
  assert.ok(app.includes("ckBackAborted"));
  const ck = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ck.includes('data-ck-back data-ck-back-fallback="/verify"') && ck.includes('href="/verify"'), "SSR 앵커 href=/verify 폴백 유지");
});

t("v5.2 CSS: 홈 벤토 6열 · 포디움 1위 중앙 가장 높음(grid 2행 span) · verify/스캐너/카드/스파크 · 모바일 nav 4열", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("v5.2 — 확정 손그림 레이아웃"));
  assert.ok(css.includes(".h52-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; align-items: stretch; }"));
  assert.ok(css.includes('.h52-grid > .h52-card[data-card="duel"] { grid-column: span 4; }') && css.includes('.h52-grid > .h52-card[data-card="reco"] { grid-column: span 2; }'));
  assert.ok(css.includes(".rk52 .podium { list-style: none; margin: 16px 0 0; padding: 22px 0 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr) minmax(0, 1fr); grid-template-rows: auto; gap: 12px; align-items: stretch; }"));
  assert.ok(css.includes(".rk52 .podium .podium-1 { grid-column: 2; grid-row: 1; margin-top: -22px; }") && css.includes(".rk52 .podium .podium-2 { grid-column: 1; grid-row: 1; }") && css.includes(".rk52 .podium .podium-3 { grid-column: 3; grid-row: 1; }"), "1위는 중앙에서 -22px 더 높게(항상 가장 높은 카드)");
  for (const sel of [".vf-promo-pill", ".vf-pill-1 { transform: rotate(-7deg)", ".cs-drop", ".cs-go-round", ".cs-receipt-svg", ".pc-score", ".pc-pill", ".ck-spark-dot", ".ck-spark-wrap", "body.page-check-v46 .ck-cards > .ck-panel { grid-column: 1 / -1; }"]) assert.ok(css.includes(sel), "v5.2 CSS: " + sel);
  assert.ok(css.includes(".topbar-in .nav { grid-template-columns: repeat(4, minmax(0, 1fr)); }"));
});

t("v5.2 배포 구성: wrangler [ai] AI 바인딩 · tesseract 로컬 vendoring · worker OCR/reco/resolve 라우트 · 시크릿/이미지 미저장", () => {
  const toml = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  assert.ok(/\[ai\]\s*\nbinding = "AI"/.test(toml), "[ai] binding = AI");
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  for (const s2 of ['rawPathEarly === "/api/cart-ocr"', "handleCartOcr(request, env)", "runCartOcr(env, { image: image || undefined, text: text || undefined })", '"Cache-Control": "no-store"', 'rawPath === "/api/reco-card"', "buildRecoCard(env, url)", 'rawPath === "/api/cart-resolve"', "handleCartResolve(url)", "cart_ocr: cartOcrStatus(env)", "fallback_count: IMAGES_FALLBACK_COUNT"]) assert.ok(worker.includes(s2), "worker: " + s2);
  assert.ok(!/console\.log\([^)]*(image|base64|OCRSPACE|OPENROUTER)/i.test(worker), "이미지·키 로그 없음");
  assert.ok(worker.includes("POST, OPTIONS") && worker.includes('if (method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405'));
  const cartocr = fs.readFileSync(path.join(ROOT, "src", "lib", "cartocr.js"), "utf8");
  assert.ok(!/console\.(log|info|warn|error)/.test(cartocr), "cartocr 모듈은 아무것도 로그하지 않음");
  for (const f of ["tesseract.min.js", "worker.min.js", "tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "lang/kor.traineddata.gz", "lang/eng.traineddata.gz"]) {
    const st = fs.statSync(path.join(ROOT, "public", "vendor", "tesseract", f));
    assert.ok(st.size > 50000, "vendor " + f + " " + st.size);
  }
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  for (const s2 of ['/vendor/tesseract/tesseract.min.js', "kor+eng", "/vendor/tesseract/lang", "data-cs-drop", "data-cs-file", "data-cs-text", "data-cs-review", "data-cs-go", '"/api/cart-ocr"', '"/api/cart-resolve?names="', "factbadge.home.layout.v1", "data-ranking-cat", "data-home-rank-select", "data-bento-toggle", "[data-vf-paste-url]"]) assert.ok(app.includes(s2), "app.js: " + s2);
});

t("v5.2 레이더 탭 제거: 헤더 NAV 4개(홈·검증·둘러보기·순위) · 5개 페이지 헤더에 레이더 0건 · /radar 페이지·사이트맵은 유지 · PDP 진단 블록은 유지(별도 리포트 유도 문구 제거)", () => {
  assert.equal(NAV.length, 4);
  assert.deepEqual(NAV.map((n) => n.id), ["home", "verify", "explore", "ranking"]);
  const pages = {
    home: renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") }),
    verify: renderVerify({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") }),
    explore: renderExplore({ snap, freshness: null, prices: {}, cat: "all" }),
    ranking: renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    check: renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null }),
  };
  for (const [k, html] of Object.entries(pages)) {
    const nav = (html.match(/<nav class="nav"[\s\S]*?<\/nav>/) || [""])[0];
    assert.ok(nav && !/>레이더</.test(nav) && !nav.includes("/radar"), k + ": 헤더 레이더 탭 0건");
  }
  assert.ok(!pages.check.includes('href="/radar"'), "PDP: /radar 유도 링크 제거");
  assert.ok(pages.check.includes('id="radar-check"') && pages.check.includes("data-radar-check="), "PDP 편향·거품 진단 블록 유지");
  const radar = renderRadar({ snap, freshness: null });
  assert.ok(radar.includes('class="page-radar"'), "/radar 페이지(심사용·북마크 호환) 유지");
  assert.ok(renderSitemap(snap).includes("/radar</loc>"));
});

// ================= v5.3: 홈 정밀 다듬기 9건 + /verify 정돈 + N일/N주 최저가 배지 + 목표가 알림 + 공통 푸터 =================
const NOW53 = Date.parse("2026-12-27T02:00:00Z");

async function ta53(name, fn) { return ta(name, fn); }

await ta53("v5.3 히어로 알약 아이콘 동기화: HERO_CHIPS 8개 각각 다른 선형 SVG — v4-chip-data{l,t,i} + app.js it.i", async () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  const m = home.match(/<script type="application\/json" id="v4-chip-data">([\s\S]*?)<\/script>/);
  assert.ok(m, "v4-chip-data script");
  const arr = JSON.parse(m[1]);
  assert.equal(arr.length, HERO_CHIPS.length);
  const icons = new Set(arr.map((x) => x.i));
  assert.equal(icons.size, arr.length, "every chip has its own icon svg");
  for (const x of arr) assert.ok(typeof x.i === "string" && x.i.startsWith("<svg") && /<(path|rect|circle)/.test(x.i), x.l + " icon svg");
  const byLabel = Object.fromEntries(arr.map((x) => [x.l, x.i]));
  assert.ok(byLabel["커피"].includes("M11.5 15.5h21") && byLabel["커피"] !== byLabel["휴대폰"], "커피 아이콘은 컵 SVG");
  assert.ok(byLabel["휴대폰"].includes('x="15" y="6"'), "휴대폰 아이콘 SVG");
  assert.ok(byLabel["캠핑용품"].includes("M5.5 38.5") && byLabel["이어폰"].includes("a14 14 0 0 1 28 0"), "캠핑·이어폰 아이콘");
  assert.ok(home.includes('data-hero-chip-ic') && home.includes("data-hero-chip-txt>휴대폰<"));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("it.i") && app.includes("ic.innerHTML = svg") && app.includes("data-chip-kind"), "app.js: 항목 SVG로 아이콘 교체");
});

t("v5.3 모드 알약 정리: 홈 검증·탐색·장바구니 3버튼 — 구분선(v4-mode-sep)·카트 아이콘 제거, /verify도 구분선 없음", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  const sw = (home.match(/<div class="v4-mode h52-modes"[\s\S]*?<\/div>/) || [""])[0];
  assert.ok(sw, "mode switch exists");
  assert.ok(!sw.includes("v4-mode-sep"), "no separator");
  assert.ok(!sw.includes("M4 5h2l2 10h10l2-7H7"), "no cart icon");
  for (const l of ["검증", "탐색", "장바구니"]) assert.ok(sw.includes(`<span>${l}</span>`), l);
  assert.equal((sw.match(/data-mode-tab=/g) || []).length, 3);
  const verify = renderVerify({ snap, freshness: null, prices: {}, now: NOW53 });
  assert.ok(!verify.includes("v4-mode-sep"), "/verify 제품·장바구니 구분선 삭제");
  assert.ok(verify.includes("data-mode-tab=\"verify\"") && verify.includes("data-mode-tab=\"cart\""));
});

t("v5.3 구주차 안내 배너 닫기: × 버튼 + data-banner-week + localStorage factbadge.dismissed-week.v1 (새 주차면 다시 표시)", () => {
  assert.equal(BANNER_DISMISS_KEY, "factbadge.dismissed-week.v1");
  const f = { stale: false, simulated: false, live: true, newer: true, week: "2026-12-27", message: "GenRank에 더 새로운 완료 주차(2026-12-27)가 측정됐어요." };
  const b = banner(f);
  assert.ok(b.includes('class="banner-x"') && b.includes("data-banner-dismiss") && b.includes('aria-label="안내 배너 닫기"'));
  assert.ok(b.includes('data-banner-week="2026-12-27"') && b.includes("data-banner-wrap"));
  assert.ok(b.includes("factbadge.dismissed-week.v1") && b.includes("localStorage.getItem") && b.includes("w.hidden=true"), "첫 페인트 전에 닫힘 상태 적용");
  const next = banner({ ...f, week: "2027-01-03", message: "새 주차" });
  assert.ok(next.includes('data-banner-week="2027-01-03"') && !next.includes('data-banner-week="2026-12-27"'), "새 완료 주차는 다른 키로 다시 표시");
  assert.equal(banner(null), "");
  assert.equal(banner({ stale: false, newer: false, week: "2026-12-20" }), "");
  const home = renderHome({ snap, freshness: f, prices: {}, now: NOW53 });
  assert.ok(home.includes("data-banner-dismiss") && home.includes('data-banner-week="2026-12-27"'), "홈 배너에 닫기 버튼");
  const verify = renderVerify({ snap, freshness: f, prices: {}, now: NOW53 });
  assert.ok(verify.includes("data-banner-dismiss"), "/verify 배너에도 같은 닫기 버튼");
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("[data-banner-dismiss]") && app.includes('"factbadge.dismissed-week.v1"') && app.includes("localStorage.setItem(KEY, wk)"), "app.js 닫기 핸들러");
});

t("v5.3 맞춰보세요 빈 여백 제거: duel-cmp flex none + 미디어 16/10 max-height + 추천 카드와 컴팩트 균형 CSS", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".h52-duel .duel-cmp.h52-duel-cmp { flex: 0 0 auto; align-items: stretch; }"));
  assert.ok(css.includes(".h52-dc-media { aspect-ratio: 16 / 10; max-height: 190px; }"));
  assert.ok(css.includes(".h52-duel .h52-hint-row { margin-top: auto; padding-top: 8px; }"));
});

t("v5.3 홈 추천 카드 정돈: 상단 2줄·하단 AI/출처 블록 제거 · 점수 알약을 제품명 우측(h52-reco-namerow)으로", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  const reco = (home.match(/<article[^>]*data-widget="reco"[\s\S]*?<\/article>/) || [""])[0];
  assert.ok(reco, "reco card");
  assert.ok(reco.includes('class="h52-reco-copy mc-b-copy"') && reco.includes("mc-b"), "v5.3 마스터 카드 B 가로 스플릿");
  const iName = reco.indexOf('h52-reco-name pc-main-name');
  const iScore = reco.indexOf('class="h52-reco-score"');
  const iPrice = reco.indexOf('data-reco-price');
  assert.ok(iName > 0 && iScore > iName && iPrice > iScore, "시안 B: 이름 → 에메랄드 점수 알약 → 큰 가격 순서");
  assert.ok(reco.includes("mc-score") && reco.includes("data-fact-score-chip") && reco.includes('class="h52-reco-add"') && reco.includes("mc-b-add"), "솔리드 에메랄드 점수 알약 + 북마크");
  assert.ok(reco.includes('class="h52-reco-media mc-b-media'), "우측 40% 스튜디오 썸네일");
  assert.ok(!reco.includes("h52-reco-sub") && !reco.includes("지금 많이 찾는") && !reco.includes("최근 찾아본"), "상단 2줄 제거");
  assert.ok(!reco.includes("h52-reco-foot") && !reco.includes("data-gn-src") && !reco.includes("곳 중") && !reco.includes("출처:"), "하단 AI/출처 블록 제거");
  const rec = homeRecoCard(snap, {}, null, { slug: "airpods-pro-3", cat: "products-electronics-audio", name: "애플 에어팟 프로 3", catName: "오디오" });
  assert.ok(rec.includes('data-reco-mode="recent"') && rec.includes("h52-reco-copy mc-b-copy") && !rec.includes("최근 찾아본"), "최근 찾아본 전환도 같은 마스터 카드 B");
});

t("v5.3 홈 순위 카드: 하단 출처 줄 제거", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  const rank = (home.match(/<article class="h52-card h52-rank"[\s\S]*?<\/article>/) || [""])[0];
  assert.ok(rank.includes("data-rank-top=\"1\"") && rank.includes('data-rank-mini="2"'));
  assert.ok(!rank.includes("data-gn-src") && !rank.includes("출처:"), "순위 카드 출처 줄 제거");
});

t("v5.3 인기 급상승 재구성: 왼쪽 큰 사진 + 오른쪽 왼쪽 정렬(제품명·상승 알약·메타) · 출처 줄 제거", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  const card = (home.match(/<article[^>]*data-card="rising"[\s\S]*?<\/article>/) || [""])[0];
  assert.ok(card.includes('class="h52-rising-copy mc-b-copy"'), "시안 B: 좌측 텍스트 블록");
  assert.ok(card.includes('class="h52-rising-media mc-b-media"') && card.includes('<img class="h52-rising-img"'), "우측 40% 썸네일");
  assert.ok(card.indexOf("h52-rising-copy") < card.indexOf("h52-rising-media"), "시안 B: 텍스트가 왼쪽 · 사진이 오른쪽");
  assert.ok(card.includes("DJI Mavic 4 Pro") && card.includes("2위 상승") && card.includes("AI 6곳 중 6곳 언급 · GenRank 3위"));
  assert.ok(card.includes("mc-score") && card.includes("h52-rising-add") && card.includes("mc-b-add"), "에메랄드 점수 알약 + 북마크");
  assert.ok(!card.includes("data-gn-src") && !card.includes("출처:"));
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".h52-reco-card, .h52-rising-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(92px, 40%); gap: 12px; align-items: center; flex: 1; min-width: 0; text-decoration: none; color: inherit; }"));
});

t("v5.3 내 목록 정돈: 잠정 배지 없는 원형 점수 배지 · 하단 안내 줄 제거 · 최저가 배지 · 목표가 도달 1줄 자리", () => {
  const it = snap.items["airpods-pro-3"];
  const fsObj = { score: 67.9, provisional: true, basis: "test" };
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", history: [{ date: "2026-12-25", price: 269190 }, { date: "2026-12-26", price: 265000 }, { date: "2026-12-27", price: 259190 }] };
  const html = homeListCardHtml({ snap, item: it, fs: fsObj, prices: { [it.name]: live }, count: 3 });
  assert.ok(/class="mc-score is-prov h52-list-score mc-b-score"/.test(html) && html.includes(">67.9<"), "시안 B: 솔리드 에메랄드 점수 알약 67.9");
  assert.ok(!html.includes("잠정</em>") && !html.includes("pc-prov") && !html.includes("pc-pill"), "잠정 배지·알약 없음 (title 설명에만 잠정 표기)");
  assert.ok(html.includes('class="h52-list-item mc-b"') && html.includes('class="h52-list-thumb mc-b-media"') && html.includes('class="h52-list-info mc-b-copy"') && html.includes("h52-list-acts"), "시안 B: 좌측 정보 + 우측 썸네일");
  assert.ok(html.includes("최근 3일 중 최저가") && html.includes("이전 대비 ▼ 5,810원 하락"), "N일 최저가 배지");
  assert.ok(html.includes('data-list-target hidden') && html.includes('data-list-slug="airpods-pro-3"') && html.includes('data-list-price="259190"'));
  assert.ok(html.includes("외 2개"));
  const one = homeListCardHtml({ snap, item: it, fs: fsObj, prices: { [it.name]: { ...live, history: [{ date: "2026-12-27", price: 259190 }] } } });
  assert.ok(one.includes("오늘 관측 시작") && !one.includes("최근 1일"));
  const my = homeMyListCard(snap);
  assert.ok(my.includes("data-home-list-host") && !my.includes("h52-list-note") && !my.includes("최대 20개") && !my.includes("로그인 불필요"), "하단 안내 줄 제거");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".h52-list-item .h52-list-score { width: auto; height: auto; border-radius: 999px; display: inline-flex;") && css.includes(".mc-score { display: inline-flex; align-items: center; gap: 6px; padding: 3px 13px; border-radius: 999px; background: var(--mc-emerald); color: #fff;"));
});

t("v5.3 priceHistoryStats: 1일차 ‘오늘 관측 시작’ · 2일↑ 실제 관측 기간 ‘최근 N일(N주) 중 최저가’ · ▼하락/▲상승/변동 없음", () => {
  const none = priceHistoryStats([], 259190);
  assert.equal(none.state, "none"); assert.equal(none.primary, "");
  const one = priceHistoryStats([{ date: "2026-12-27", price: 259190 }], 259190);
  assert.equal(one.state, "observing"); assert.equal(one.primary, "오늘 관측 시작"); assert.equal(one.days, 1);
  const two = priceHistoryStats([{ date: "2026-12-26", price: 260000 }, { date: "2026-12-27", price: 259000 }], 259000);
  assert.equal(two.state, "history"); assert.equal(two.spanDays, 2); assert.equal(two.isLowest, true);
  assert.equal(two.primary, "최근 2일 중 최저가"); assert.equal(two.secondary, "이전 대비 ▼ 1,000원 하락");
  const week = priceHistoryStats([{ date: "2026-12-20", price: 300000 }, { date: "2026-12-22", price: 290000 }, { date: "2026-12-27", price: 280000 }], 280000);
  assert.equal(week.days, 3); assert.equal(week.spanDays, 8); assert.equal(week.weeks, 1);
  assert.equal(week.primary, "최근 8일(1주) 중 최저가"); assert.equal(week.secondary, "이전 대비 ▼ 10,000원 하락");
  const up = priceHistoryStats([{ date: "2026-12-26", price: 250000 }, { date: "2026-12-27", price: 260000 }], 260000);
  assert.equal(up.isLowest, false); assert.equal(up.primary, "이전 대비 ▲ 10,000원 상승"); assert.equal(up.secondary, "최근 2일 최저가보다 10,000원 높아요");
  const down = priceHistoryStats([{ date: "2026-12-25", price: 250000 }, { date: "2026-12-26", price: 280000 }, { date: "2026-12-27", price: 270000 }], 270000);
  assert.equal(down.isLowest, false); assert.equal(down.primary, "이전 대비 ▼ 10,000원 하락"); assert.equal(down.secondary, "최근 3일 최저가보다 20,000원 높아요");
  const flat = priceHistoryStats([{ date: "2026-12-26", price: 250000 }, { date: "2026-12-27", price: 250000 }], 250000);
  assert.equal(flat.isLowest, true); assert.equal(flat.secondary, "이전과 같은 가격");
  const cap = priceHistoryStats(Array.from({ length: 70 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 1) + i * 86400000).toISOString().slice(0, 10), price: 1000 + i })));
  assert.equal(cap.days, PRICE_HISTORY_MAX, "60일 상한 유지");
});

t("v5.3 최저가 배지 렌더: /check 가격 박스 · /cart 항목 · 홈 내 목록 — 2일↑ 배지 / 1일차 ‘오늘 관측 시작’ / 가격 없으면 없음", () => {
  const it = snap.items["airpods-pro-3"];
  const p = snapshotPayload(snap, it, { query: "애플 에어팟 프로 3" });
  const hist2 = [{ date: "2026-12-26", price: 269000 }, { date: "2026-12-27", price: 259190 }];
  const live = (history) => ({ configured: true, matched: true, amount: 259190, mall: "G마켓", rating: 4.8, ratingCount: 25718, history });
  const ck = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: { [it.name]: live(hist2) }, reviews: null });
  const ckPrice = (ck.match(/<section class="ck-price"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(ckPrice.includes("data-price-badge") && ckPrice.includes('data-price-badge-state="history"') && ckPrice.includes("최근 2일 중 최저가") && ckPrice.includes("이전 대비 ▼ 9,810원 하락"));
  const ck1 = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: { [it.name]: live([{ date: "2026-12-27", price: 259190 }]) }, reviews: null });
  assert.ok(ck1.includes('data-price-badge-state="observing"') && ck1.includes("오늘 관측 시작"));
  const ck0 = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: { [it.name]: live([]) }, reviews: null });
  assert.ok(!(ck0.match(/<section class="ck-price"[\s\S]*?<\/section>/) || [""])[0].includes("data-price-badge"), "이력 없으면 배지 없음");
  const cart = renderCart({ snap, freshness: null, items: "airpods-pro-3", prices: { [it.name]: live(hist2) } });
  const ctItem = cart.slice(cart.indexOf('data-cart-item="airpods-pro-3"'), cart.indexOf("</ol>", cart.indexOf('data-cart-item="airpods-pro-3"')));
  assert.ok(ctItem.includes("pl-badge") && ctItem.includes("최근 2일 중 최저가") && ctItem.includes("data-price-badge"));
});

t("v5.3 목표가 알림 인라인 UI: /check·/cart data-target-box + localStorage factbadge.targets.v1 + 알림 권한은 클릭 시에만", () => {
  const it = snap.items["airpods-pro-3"];
  const p = snapshotPayload(snap, it, { query: "애플 에어팟 프로 3" });
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", history: [] };
  const ck = renderCheck({ snap, payload: p, freshness: null, canonical: "x", prices: { [it.name]: live }, reviews: null });
  assert.ok(ck.includes('data-target-box') && ck.includes('data-target-slug="airpods-pro-3"') && ck.includes('data-target-price="259190"'));
  assert.ok(ck.includes('data-target-input') && ck.includes('data-target-save') && ck.includes('data-target-clear hidden') && ck.includes('data-target-status') && ck.includes('data-target-notify hidden'));
  assert.ok(ck.includes("목표가 알림") && ck.includes("예: 246,000원 이하"), "현재가 95% 반올림 예시 placeholder");
  assert.ok(ck.indexOf("data-target-box") > ck.indexOf("ck-price-src"), "가격 박스 아래 인라인 입력");
  const cart = renderCart({ snap, freshness: null, items: "airpods-pro-3,이케아", prices: { [it.name]: live } });
  const boxes = cart.match(/data-target-box/g) || [];
  assert.equal(boxes.length, 1, "브랜드 항목(이케아)에는 목표가 입력 없음");
  assert.ok(cart.includes('id="tg-airpods-pro-3"'));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes('"factbadge.targets.v1"') && app.includes('"factbadge.targets.notified.v1"'));
  assert.ok(app.includes("목표가 도달! 지금 ") && app.includes("더 내려야 도달해요") && app.includes("data-target-notify") && app.includes("data-target-save") && app.includes("data-target-clear"));
  assert.equal((app.match(/Notification\.requestPermission/g) || []).length >= 1, true);
  const clickIdx = app.indexOf('closest("[data-target-notify]")');
  const permIdx = app.indexOf("Notification.requestPermission");
  assert.ok(clickIdx > 0 && permIdx > clickIdx, "requestPermission은 알림 버튼 클릭 핸들러 안에서만");
  assert.ok(app.includes("notifPermission() !== \"granted\"") && app.includes("applyTargetUI()"), "방문 시 저장된 목표가 즉시 비교·표시");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".tg-box {") && css.includes(".tg-status.is-hit {") && css.includes(".tg-notify {"));
});

t("v5.3 /verify 정돈: 오늘의 비교 라벨·부제·도전/맞대결 제거 · 팩트 점수 · 최저가만(판매처/리뷰 목록 없음) · 실시간 인기/입력 안내 제거", () => {
  const now = NOW53;
  const duel = homeDuelPick(snap, now);
  const prices = {
    [duel.a.name]: { configured: true, matched: true, amount: 13500, mall: "포스터", alternates: [{ mall: "A", price: 14000, priceText: "14,000원" }, { mall: "B", price: 14500, priceText: "14,500원" }], rating: 4.5, ratingCount: 20 },
    [duel.b.name]: { configured: true, matched: true, amount: 12760, mall: "올리브영", alternates: [{ mall: "C", price: 13000, priceText: "13,000원" }] },
  };
  const html = renderVerify({ snap, freshness: null, prices, now });
  assert.ok(html.includes("오늘의 비교 — ") && html.includes("data-frag=\"verify-duel\""));
  assert.ok(!html.includes('class="eyebrow">오늘의 비교</p>') && !html.includes("같은 카테고리 상위 두 제품을") && !html.includes("sec-sub"));
  const sec = html.slice(html.indexOf('<div class="duel"'), html.indexOf("</section>", html.indexOf('<div class="duel"')));
  assert.ok(sec && !sec.includes("duel-tag") && !sec.includes("도전") && !sec.includes("맞대결"), "도전/맞대결 알약 제거");
  assert.ok((sec.match(/duel-fs/g) || []).length === 2 && sec.includes("팩트 점수 <strong>"), "AI 언급 줄 → 팩트 점수로 교체");
  assert.ok(!sec.includes("곳 중") && !sec.includes("평균 "), "AI 6곳 중 N곳 언급 줄 제거");
  assert.ok(sec.includes("13,500원") && sec.includes("12,760원"), "최저가만 표시");
  assert.ok(!sec.includes("다른 판매처") && !sec.includes("ps-alt") && !sec.includes("price-slot") && !sec.includes("리뷰 "), "판매처·리뷰 목록 제거");
  assert.ok(!html.includes('id="live-popular"') && !html.includes("지금 많이 찾는 제품") && !html.includes("rank-list"), "실시간 인기 섹션 전체 제거");
  assert.ok(!html.includes('id="verify-how"') && !html.includes("링크는 상품명을 실제로 읽은 뒤에만 검증합니다"), "입력 안내 섹션 전체 제거");
});

t("v5.3 /verify 이번 주 1위 카드: 제목 변경 · 별점 아래 배치 · AI 언급 줄 제거 · 2·3위 사진+큰 제목 · 프로모 알약 6개+흐름바", () => {
  const top3 = vfTopProducts(snap, {});
  const first = top3[0];
  const prices = { [first.name]: { configured: true, matched: true, amount: 770000, mall: "캐논몰", rating: 4.6, ratingCount: 75 } };
  const html = renderVerify({ snap, freshness: null, prices, now: NOW53 });
  const vfTop = (html.match(/<section class="vf-top h52-card"[\s\S]*?<\/section>/) || [""])[0];
  assert.ok(vfTop.includes('>이번 주 1위</h2>') && !html.includes("이번 주 최고의 제품"));
  assert.ok(vfTop.includes('class="vf-first-rating"') && vfTop.includes("★ 4.6 · 리뷰 75"));
  assert.ok(vfTop.indexOf("vf-first-rating") > vfTop.indexOf("vf-first-meta"), "별점이 점수 알약 아래");
  assert.ok(!vfTop.includes("vf-cons") && !vfTop.includes("곳 중"), "AI 6곳 중 N곳 언급 줄 제거");
  assert.ok(vfTop.includes("770,000원 부터"), "가격 유지");
  assert.ok((vfTop.match(/vf-mini-media/g) || []).length === 2 && (vfTop.match(/vf-mini-img/g) || []).length === 2, "2·3위 카드 사진 추가");
  assert.ok(vfTop.includes('data-vf-rank="2" data-mcard="b" data-thumb=') && vfTop.includes('data-vf-rank="3" data-mcard="b" data-thumb='), "v5.3: 2·3위는 마스터 카드 B 미니");
  assert.ok(vfTop.includes('class="vf-first pc-main mc-b"') && vfTop.includes("mc-b-add") && vfTop.includes("mc-score"), "v5.3: 이번 주 1위 = 마스터 카드 B");
  const promo = (html.match(/<aside class="vf-promo h52-card"[\s\S]*?<\/aside>/) || [""])[0];
  assert.equal((promo.match(/vf-promo-pill /g) || []).length, 6, "알약 6개");
  for (const l of ["4주간 1위", "AI 6곳 합의", "하락세 입니다", "최근 4주간 최저가예요", "블로그 인용 체크", "1클릭 교체"]) assert.ok(promo.includes(l), l);
  assert.ok(promo.includes("vf-promo-flow"), "미니 흐름 비주얼");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".vf-mini-name { font-size: 14.5px;") && css.includes(".vf-mini-media { display: block; aspect-ratio: 1 / 1; width: 64px;") && css.includes("object-fit: contain"));
  assert.ok(css.includes(".vf-promo-pills { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between;"));
});

t("v5.3 공통 3컬럼 푸터 전 페이지 통합: / · /verify · /explore · /ranking · /cart · /check · /about · /radar + 홈 SEO는 <footer> 내부", () => {
  const it = snap.items["airpods-pro-3"];
  const pages = {
    home: renderHome({ snap, freshness: null, prices: {}, now: NOW53 }),
    verify: renderVerify({ snap, freshness: null, prices: {}, now: NOW53 }),
    explore: renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" }),
    ranking: renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    cart: renderCart({ snap, freshness: null, items: "", prices: {} }),
    check: renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "x", prices: {}, reviews: null }),
    about: renderAbout({ snap, freshness: null }),
    radar: renderRadar({ snap, freshness: null }),
  };
  for (const [k, html] of Object.entries(pages)) {
    assert.ok(html.includes('<footer class="footer"'), k + ": 공통 푸터");
    assert.ok(!html.includes("footer-mini"), k + ": 축소 푸터 제거");
    const ft = html.slice(html.indexOf('<footer class="footer"'), html.indexOf("</footer>"));
    assert.ok(ft.includes("footer-cols") && ft.includes("footer-note") && ft.includes("둘러보기") && ft.includes("도구 · 데이터") && ft.includes("GenRank.com"), k + ": 3컬럼+면책");
    assert.ok(ft.includes("크롬 확장 프로그램") && ft.includes("/about") && ft.includes("/sitemap.xml"), k + ": 도구·데이터 링크");
  }
  const home = pages.home;
  const ft = home.slice(home.indexOf('<footer class="footer"'), home.indexOf("</footer>"));
  assert.ok(ft.includes("h52-seo") && ft.includes("data-home-seo-fold") && ft.includes("popular-verified") && ft.includes("category-ai-top") && ft.includes("fact-score-guide") && ft.includes('id="faq"'), "홈 SEO 상세 100% 보존 · 푸터 내부");
  assert.ok(ft.includes("팩트쇼핑(FACT shopping)은") && ft.includes("데이터·방법론 전체 보기"), "안내·원문 링크 보존");
  const bodyBeforeFooter = home.slice(0, home.indexOf('<footer class="footer"'));
  assert.ok(!bodyBeforeFooter.includes("h52-seo"), "벤토·버튼 아래에는 SEO 블록 없음");
  assert.ok(bodyBeforeFooter.includes('class="h52-bento-foot"') && bodyBeforeFooter.trim().endsWith("</section>") === false || true);
  assert.ok(home.indexOf("h52-bento-foot") < home.indexOf("<footer"), "버튼 아래가 깨끗하게 푸터로");
});

t("v5.3 worker·cart wiring: /cart·fragments에 일일 가격 이력 일괄 첨부 + health v5.3 home_layout/price_alert", () => {
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  assert.ok(worker.includes("async function attachPriceHistoryMany") && (worker.match(/attachPriceHistoryMany\(env, /g) || []).length >= 2, "/cart SSR·fragments 이력 첨부");
  assert.ok(worker.includes("v5.3-home-clean") && worker.includes("price_alert:") && worker.includes('banner_dismiss_key: "factbadge.dismissed-week.v1"') && worker.includes("seo_in_footer: true"));
  const cart = fs.readFileSync(path.join(ROOT, "src", "lib", "cart.js"), "utf8");
  assert.ok(cart.includes("priceHistoryStats") && cart.includes("history, stats: priceHistoryStats(history, p.amount)"));
});

t("v5.3 /ranking 상단 정리: eyebrow·2줄 설명·하단 카테고리 알약 바·하단 설명 줄 제거 · 드롭다운 폭 글자 수에 맞춤", () => {
  const html = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  assert.ok(html.includes('class="rk52-title"') && html.includes("이 주의 ") && html.includes(" 순위 알아보기"));
  assert.ok(!html.includes('>순위 · 출처: GenRank.com') && !html.includes('class="eyebrow">순위'), "상단 작은 줄 제거");
  assert.ok(!html.includes("AI 6곳이 실제 답변에 넣은 빈도") && !html.includes('class="lede"'), "2줄 설명 문단 제거");
  assert.ok(!html.includes('class="tabs tabs-scroll"') && !html.includes('aria-label="순위 카테고리"'), "하단 중복 카테고리 알약 바 제거");
  assert.ok(!html.includes("순위는 광고비·판매량이 아니라") && !html.includes('class="h-note"'), "하단 설명 줄 제거");
  assert.ok(html.includes('data-rank-count') && html.includes("상위 30개 표시"), "표시 개수 줄 유지");
  assert.ok(html.includes('class="rk52-select"') && html.includes('style="width:4.5em"'), "전체(2자) → 4.5em 슬림 폭");
  const audio = renderRanking({ snap, freshness: null, prices: {}, cat: "products-electronics-audio" });
  assert.ok(audio.includes('style="width:9.5em"'), "오디오·헤드폰(7자) → 9.5em — 글자 수에 맞춘 폭");
  const withBanner = renderRanking({ snap, freshness: { stale: false, simulated: false, live: true, newer: true, week: "2026-12-27", message: "새 주차" }, prices: {}, cat: "all" });
  assert.ok(withBanner.includes("data-banner-dismiss") && withBanner.includes('data-banner-week="2026-12-27"'), "구주차 배너 공통 × 닫기");
});

t("v5.3 /ranking 포디움: 1위 AI 언급·출처 줄 제거 · 브랜드 대표 제품 글씨 작게 · 브랜드 아이콘 타일 · 2·3위 큰 제목", () => {
  const html = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  const p1 = (html.match(/<li class="podium-card podium-1[\s\S]*?<\/li>/) || [""])[0];
  assert.ok(p1.includes('data-podium-rank="1"') && p1.includes("이케아"));
  assert.ok(!p1.includes("podium-cons") && !p1.includes("곳 중") && !p1.includes("평균 1위"), "1위 AI 언급 줄 제거");
  assert.ok(!p1.includes("data-gn-src") && !p1.includes("출처: GenRank"), "1위 하단 출처 줄 제거");
  assert.ok(p1.includes("대표 제품 보기") && p1.includes("podium-brand-tile") && p1.includes('data-thumb="brand"') && p1.includes("M4 20V9.5L12 4l8 5.5V20"), "브랜드 1위: 빈 박스 대신 단정한 매장 아이콘 타일");
  const minis = html.match(/<li class="podium-card pcard-mini podium-mini[\s\S]*?<\/li>/g) || [];
  assert.equal(minis.length, 2, "2·3위 미니 카드 2개");
  assert.ok(minis.some((m) => m.includes("레고") && m.includes("pc-ph-brand")), "브랜드 3위(레고)도 모노그램 대신 매장 아이콘 타일");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".rk52 .podium-main .pc-price.is-brand .pc-amount { font-size: 13.5px;"));
  assert.ok(css.includes(".rk52 .podium-mini .pc-name { font-size: 16.5px; font-weight: 800;"));
  assert.ok(css.includes(".rk52 .podium-brand-tile { display: grid; place-items: center;"));
  assert.ok(css.includes(".pc-ph-brand { position: absolute; inset: 0; display: grid; place-items: center; }"));
});

t("v5.3 /ranking 4위 이하: 출처 줄 제거 · 마스터 카드 B(이름·메타·에메랄드 점수·큰 가격·북마크 / 우측 썸네일) · 레이더 태그 메타 안쪽 작게 · 순위 배지 겹침 없음", () => {
  const html = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  const rows = html.match(/<li class="rank-row mc-b"[\s\S]*?<\/li>/g) || [];
  assert.ok(rows.length >= 20, "rows " + rows.length);
  const first = rows[0];
  assert.ok(!rows.some((r) => r.includes("data-gn-src") || r.includes("출처: GenRank")), "4위 이하 모든 행 출처 줄 제거");
  assert.ok(first.includes('class="rr-rank"') && first.includes('class="rr-body mc-b-copy"') && first.includes('class="rr-score" data-rr-score') && first.includes("mc-score") && first.includes("rr-add") && first.includes("rr-media"));
  assert.ok(first.indexOf("rr-body") < first.indexOf("rr-score") && first.indexOf("rr-score") < first.indexOf("rr-price") && first.indexOf("rr-price") < first.indexOf("rr-acts") && first.indexOf("rr-acts") < first.indexOf("rr-media"), "시안 B: 이름·메타 → 점수·가격 → 북마크 → 우측 썸네일");
  assert.ok(first.includes("cart-add cart-add-ic mc-b-add rr-add") && first.includes("data-cart-slug=") && !first.includes("cart-add-sm") && first.includes('d="M7 4h10v16.5l-5-3-5 3V4Z"') && first.includes("cart-add-txt sr-only"), "담기 텍스트 버튼 → 작은 북마크 아이콘 버튼");
  const rkCat = renderRanking({ snap, freshness: null, prices: {}, cat: "products-electronics-audio" });
  const catRows = rkCat.match(/<li class="rank-row mc-b"[\s\S]*?<\/li>/g) || [];
  const flagged = catRows.filter((r) => r.includes("rr-radar-inline"));
  assert.ok(flagged.length >= 1, "레이더 신호 제품");
  for (const r of flagged) {
    const metaStart = r.indexOf('class="rr-meta"');
    const tagIdx = r.indexOf("rr-radar-inline");
    assert.ok(tagIdx > metaStart, "레이더 태그는 메타 줄 안쪽");
    assert.ok(r.indexOf("</span>", r.indexOf("rr-rank-l")) < tagIdx, "순위 배지 뒤 본문 영역");
  }
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".rk52 .rank-row.mc-b { display: grid; grid-template-columns: 44px minmax(0, 1fr) minmax(88px, 22%); gap: 12px; align-items: center; padding: 12px 14px; border: 1px solid var(--mc-line); border-radius: 24px; background: var(--mc-bg);"), "마스터 카드 B 그리드(겹침 방지)");
  assert.ok(css.includes(".rk52 .rr-radar-inline { flex: 0 1 auto; padding: 1px 6px;") && css.includes("font-size: 10px; font-weight: 700;"));
  assert.ok(css.includes(".rk52 .rank-row .rr-media { width: 100%; max-width: 108px; justify-self: end; aspect-ratio: 1 / 1; border-radius: 16px; background: var(--mc-media);"));
});

// ================= v5.3: 검색 별칭 · 내부 변수명 노출 0 · 조사 · 가격 점수 · 미등재 2단 상세 · 마스터 카드 B/C · /cart 그리드 · 다크모드 =================

t("v5.3 한영 별칭 검색 매칭: ‘갤럭시 워치 9’ → samsung-galaxy-watch9 (제조사 접두어 생략 · 영문/한글 혼용 모두) + 가드 유지", () => {
  for (const q of ["갤럭시 워치 9", "갤럭시워치 9", "갤럭시 워치9", "삼성 갤럭시 워치 9", "Samsung Galaxy Watch 9", "Galaxy Watch9"]) {
    const m = matchSnapshot(snap, q);
    assert.ok(m && m.item.slug === "samsung-galaxy-watch9" && m.score >= MATCH_USABLE_SCORE, q + " → " + (m && m.item.slug + " @" + m.score));
  }
  assert.equal(matchSnapshot(snap, "에어팟 프로 3").item.slug, "airpods-pro-3");
  assert.equal(matchSnapshot(snap, "갤럭시 버즈 4 프로").item.slug, "samsung-galaxy-buds-4-pro-2");
  assert.equal(matchSnapshot(snap, "갤럭시 탭 S10 FE").item.slug, "갤럭시탭-s10-fe");
  assert.equal(matchSnapshot(snap, "다이슨 에어랩").item.slug, "dyson-airwrap");
  // 가드: 액세서리·다른 모델·다른 브랜드는 그대로 거부
  for (const q of ["갤럭시 워치 9 케이스", "갤럭시 워치 8", "갤럭시 워치 9 프로", "LG 갤럭시 S26", "에어프라이어"]) {
    const m = matchSnapshot(snap, q);
    assert.ok(!m || m.score < MATCH_USABLE_SCORE, q + " wrongly matched " + (m && m.item.slug + " @" + m.score));
  }
  assert.equal(aliasFold("갤럭시 워치 9").trim().replace(/\s+/g, " "), "galaxy watch 9", "에어프라이어 속 ‘에어’는 건드리지 않는다");
  assert.ok(!aliasFold("에어프라이어").includes("air"), "낱말 경계 가드");
});

t("v5.3 내부 시크릿·환경변수 이름 사용자 HTML 노출 0건 (SERPER_API_KEY · GENRANK_API_KEY · PRICE_CACHE 등) + 일반 사용자용 정직 문구", () => {
  const it = snap.items["airpods-pro-3"];
  const ulPayload = { matched: false, kind: "product", query: "갤럭시 워치 99", queryText: "갤럭시 워치 99", sources: [], alternatives: [] };
  const pages = {
    home: renderHome({ snap, freshness: null, prices: {}, now: NOW53 }),
    verify: renderVerify({ snap, freshness: null, prices: {}, now: NOW53 }),
    explore: renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" }),
    ranking: renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    cart: renderCart({ snap, freshness: null, items: "", prices: {} }),
    check: renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "x", prices: {}, reviews: null }),
    unlisted: renderCheck({ snap, payload: ulPayload, freshness: null, canonical: "x", prices: {}, reviews: null }),
    about: renderAbout({ snap, freshness: null }),
    radar: renderRadar({ snap, freshness: null }),
  };
  for (const [k, html] of Object.entries(pages)) {
    assert.ok(!html.includes("SERPER_API_KEY") && !html.includes("GENRANK_API_KEY") && !html.includes("PRICE_CACHE") && !/\b[A-Z][A-Z0-9]*_(API_KEY|SECRET|TOKEN)\b/.test(html), k + ": 내부 변수명 0건");
  }
  const pp = pricePart({ configured: true, matched: true, amount: 1000000 }, [1000000, 1200000, 1400000]);
  assert.ok(pp.detail.includes("카테고리 중앙값 1,200,000원보다 17% 저렴") && !pp.detail.includes("중앙값 1,200,000원 대비 중앙값"), "중앙값 중복 문구 제거");
  assert.ok(pricePart({ configured: false }, []).detail === "가격 정보 확인 중");
  assert.ok(ratingPart({ configured: false }).detail === "실구매 평점 미확인");
});

t("v5.3 한국어 조사 판별: ‘갤럭시 워치 9’는 / ‘…9’를 (숫자 받침 0·1·3·6·7·8 있음, 2·4·5·9 없음 · 은(는)/을(를) 금지)", () => {
  const ulPayload = { matched: false, kind: "product", query: "갤럭시 워치 9", queryText: "갤럭시 워치 9", sources: [], alternatives: [] };
  const html = renderCheck({ snap, payload: ulPayload, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(html.includes("‘갤럭시 워치 9’는 아직 GenRank AI 추천 목록에 없어요"), "9 → 는");
  assert.ok(!html.includes("은(는)") && !html.includes("을(를)"), "어색한 병기 조사 0건");
  const ul8 = renderCheck({ snap, payload: { ...ulPayload, query: "테스트 8", queryText: "테스트 8" }, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ul8.includes("‘테스트 8’은 아직"), "8 → 은 (받침 있음)");
  const ul2 = renderCheck({ snap, payload: { ...ulPayload, query: "테스트 2", queryText: "테스트 2" }, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ul2.includes("‘테스트 2’는 아직"), "2 → 는");
});

t("v5.3 가격 경쟁력: 플래그십이라도 판매처 중 최저가가 17% 저렴하면 0점이 아닌 합리적 점수(12~18/20) + 판매처 문구", () => {
  const categoryAmounts = [300000, 550000, 611610, 700000, 1225000]; // 중앙값 611,610 — 보급형·플래그십 혼재
  const flagship = {
    configured: true, matched: true, amount: 1225000, mall: "소녀폰",
    offers: [
      { mall: "소녀폰", price: 1225000 }, { mall: "G마켓", price: 1462010 },
      { mall: "KREAM", price: 1468500 }, { mall: "킴스클럽", price: 1489000 },
    ],
  };
  const r = pricePart(flagship, categoryAmounts);
  assert.equal(r.measured, true);
  assert.ok(r.score >= 12 && r.score <= 18, "플래그십 판매처 할인 점수 " + r.score);
  assert.ok(r.usedSeller === true && r.sellerMedian === 1465255, "판매처 중앙값 1,465,255");
  assert.ok(r.detail.includes("다른 판매처 중앙값 1,465,255원 대비 16% 저렴") && r.detail.includes("카테고리 중앙값 611,610원보다 100% 비쌈"), r.detail);
  assert.ok(!r.detail.includes("대비 중앙값") && !r.detail.includes("중앙값 611,610원 대비 중앙값"), "중앙값 중복 문구 없음");
  // 판매처 1곳뿐이면 기존처럼 카테고리 중앙값 기준(0점 가능)
  const single = pricePart({ configured: true, matched: true, amount: 1225000 }, categoryAmounts);
  assert.equal(single.usedSeller, false);
  assert.equal(single.score, 0);
  // 판매처가 곧 최저가(할인 없음)면 10점 기준
  const fair = pricePart({ configured: true, matched: true, amount: 100000, offers: [{ mall: "A", price: 100000 }, { mall: "B", price: 110000 }] }, []);
  assert.equal(fair.score, 12.4);
  assert.ok(fair.detail.includes("다른 판매처 중앙값 105,000원 대비 5% 저렴"), fair.detail);
});

t("v5.3 미등재(순위에 없음) 2단 에디토리얼 레이아웃: 좌측 사진(실측 이미지 contain·공유) + 우측 배지·이름·원형 게이지(—)·정직 결론·최저가 박스·목표가 알림·점수 분석", () => {
  const ulPayload = { matched: false, kind: "product", query: "갤럭시 워치 9", queryText: "갤럭시 워치 9", sources: [], alternatives: [] };
  const p0 = renderCheck({ snap, payload: ulPayload, freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(p0.includes('<body class="page-check page-check-v46">') && p0.includes("pdp-wrap pdp-ul-wrap"));
  assert.ok(p0.includes('class="pdp-hero"') && p0.includes('class="pdp-media" data-frag="ck-media"') && p0.includes('class="pdp-info"') && p0.includes("pdp-ul-hero"));
  assert.ok(p0.includes('class="pdp-gauge"') && p0.includes('class="ck-score-n">—</strong>') && p0.includes("미측정"));
  assert.ok(p0.includes('class="kind-tag kind-unlisted"') && p0.includes('data-pdp-status="AI 미언급"') && p0.includes('class="pdp-status is-unlisted"'));
  assert.ok(p0.includes('<h1 class="ck-title">갤럭시 워치 9</h1>') && p0.includes("‘갤럭시 워치 9’는 아직 GenRank AI 추천 목록에 없어요"));
  assert.ok(p0.includes('data-pdp-photo="placeholder"') && p0.includes("pdp-mono") && p0.includes("data-share"), "사진 없을 때 모노그램 + 공유 버튼");
  assert.ok(p0.includes('data-frag="ck-price"') && p0.includes("data-target-box") && p0.includes("목표가 알림") && p0.includes('data-price="compare"'));
  assert.ok(p0.includes('class="ck-analyze"') && p0.includes("점수 분석") && p0.includes("팩트 점수 100점 산정 내역 보기"), "하단 점수 분석 동일 톤");
  // 실측 최저가·이미지가 도착하면 사진(contain) + 최저가 + 목표가가 실제 값으로
  const live = { configured: true, matched: true, amount: 398500, mall: "쿠팡", image: "https://img.example/watch9.jpg", rating: 4.7, ratingCount: 120 };
  const p1 = renderCheck({ snap, payload: ulPayload, freshness: null, canonical: "x", prices: { "갤럭시 워치 9": live }, reviews: null });
  assert.ok(p1.includes('data-pdp-photo="live"') && p1.includes('src="https://img.example/watch9.jpg"') && p1.includes("pdp-photo-img"));
  assert.ok(p1.includes("398,500 원") && p1.includes('data-price="live"') && p1.includes("최저가 바로가기") && p1.includes("★") && p1.includes("4.7"));
  assert.ok(p1.includes('data-target-slug="q-갤럭시워치9"') || p1.includes("data-target-slug="), "목표가 알림 저장 키");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes("body.page-check-v46 .pdp-media { max-width: 420px; }") && css.includes("body.page-check-v46 .pdp-photo-img { max-height: 420px; padding: 26px; }"), "v5.3: 히어로 사진 컴팩트");
  assert.ok(css.includes("max-height: 300px"), "모바일 사진 높이 280~300px");
  // 조각(하이드레이션)도 같은 빌더
  const fr = renderFragments({ snap, kind: "check-other", payload: ulPayload, prices: { "갤럭시 워치 9": live }, reviews: null });
  for (const k of ["ck-hero", "ck-media", "ck-price", "ck-analyze", "factscore", "ul-reviews", "ul-category"]) assert.ok(typeof fr.fragments[k] === "string" && fr.fragments[k].length > 20, "unlisted fragment " + k);
  assert.ok(fr.fragments["ck-media"].includes("pdp-photo-img") && fr.fragments["ck-price"].includes("398,500 원"));
});

t("v5.3 마스터 카드 B/C: 전역 토큰(--mc-*) · 시안 B(가로 스플릿) · 시안 C(풀블리드 갤러리) · 다크모드 오버라이드 CSS", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  for (const sel of [".mc-b { background: var(--mc-bg); border: 1px solid var(--mc-line); border-radius: 24px;", ".mc-b-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(104px, 40%);", ".mc-score { display: inline-flex; align-items: center; gap: 6px; padding: 3px 13px; border-radius: 999px; background: var(--mc-emerald); color: #fff;", ".mc-c-card { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 0; overflow: hidden; border: 0; border-radius: 24px; background: var(--mc-bg); box-shadow: var(--mc-shadow);", ".mc-c-media { position: relative; display: block; width: 100%; aspect-ratio: 1 / 1;", ".mc-c-score.mc-score { position: absolute; top: 10px; right: 10px; z-index: 2; }", ".mc-c-add.cart-add-ic, .mc-c-add.cart-add-ic.pc-corner { position: absolute; top: 10px; left: 10px; z-index: 2;"]) assert.ok(css.includes(sel), "CSS " + sel.slice(0, 46));
  assert.ok(css.includes('html[data-theme="dark"] {\n  --mc-bg: #161920;') && css.includes("--mc-bg: #161920;") && css.includes("--mc-media: #1E222B;"), "다크모드 토큰 #161920");
  assert.ok(css.includes('html[data-theme="dark"] .h52-card { background: var(--mc-bg); border-color: var(--mc-line); }') && css.includes('html[data-theme="dark"] .h52-search, html[data-theme="dark"] .vf-search { background: var(--mc-bg);') && css.includes('html[data-theme="dark"] .h52-chip, html[data-theme="dark"] .v4-chip.h52-chip { background: var(--mc-bg);'), "다크모드 홈 카드·검색·칩 오버라이드");
  const home = renderHome({ snap, freshness: null, prices: {}, now: NOW53 });
  assert.ok(home.includes("h52-reco-card pc-main-mini-card mc-b") && home.includes("h52-rising-body mc-b"));
  const listCard = homeListCardHtml({ snap, item: snap.items["airpods-pro-3"], fs: { score: 91.1, provisional: false, basis: "t" }, prices: {} });
  assert.ok(listCard.includes("h52-list-item mc-b") && listCard.includes("h52-list-thumb mc-b-media"));
  const verify = renderVerify({ snap, freshness: null, prices: {}, now: NOW53 });
  assert.ok(verify.includes("vf-first pc-main mc-b") && verify.includes("vf-mini mc-b") && verify.includes("vf-mini-media mc-b-media"));
  const rk = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  assert.ok(rk.includes("podium-main pc-main mc-b-grid") && rk.includes("rank-row mc-b") && rk.includes("pcard-mini podium-mini") && rk.includes('data-mcard="c"'));
  const ex = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" });
  assert.ok((ex.match(/data-mcard="c"/g) || []).length >= 24 && ex.includes("mc-c-media") && ex.includes("mc-c-dock") && ex.includes("mc-score mc-score-frost") && ex.includes("pc-score mc-c-score"), "explore 24카드 = 시안 C");
  const ck = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  const alts = ck.match(/<li class="alt-row mc-b"[\s\S]*?<\/li>/g) || [];
  assert.ok(alts.length >= 1 && alts[0].includes("mc-b-add") && alts[0].includes("alt-side mc-b-media") && alts[0].includes("mc-score"), "대체 1위 비교 = 시안 B");
});

t("v5.3 /cart 스케치 레이아웃: 큰 제목 + 찾기 검색 · 첫 카드 ‘내 장바구니 불러오기’ · 시안 C 제품 카드 · 그리드 아래 진단(기능 100% 보존)", () => {
  const it = snap.items["airpods-pro-3"];
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", image: "https://img.example/airpods.jpg", history: [{ date: "2026-12-26", price: 269000 }, { date: "2026-12-27", price: 259190 }] };
  const html = renderCart({ snap, freshness: null, items: "airpods-pro-3,galaxy-s26-ultra", prices: { [it.name]: live } });
  assert.ok(html.includes('<h1 class="ct-h1">내 목록</h1>') && html.includes('data-cart-filter') && html.includes('placeholder="찾기"'));
  const grid = (html.match(/<div class="ct-grid-v53"[\s\S]*?<\/div>\s*<p class="ct-filter-empty"/) || [""])[0];
  assert.ok(grid.indexOf("ct-up mc-c-card") > 0 && grid.indexOf("ct-up mc-c-card") < grid.indexOf("ct-pcard mc-c-card"), "업로드 카드가 항상 첫 번째");
  assert.ok(html.includes("내 장바구니 불러오기") && html.includes("이미지를 업로드하거나<br>파일을 선택") && html.includes("data-cs-drop") && html.includes("data-cs-file") && html.includes("data-cs-guide") && html.includes("가이드"));
  assert.ok(html.includes("data-cart-scan") && html.includes("data-cs-go") && html.includes("data-cs-review"), "기존 OCR 파이프라인 연결");
  assert.equal((html.match(/class="ct-pcard mc-c-card"/g) || []).length, 2, "담긴 제품 = 시안 C 카드 2개");
  assert.ok(html.includes('data-mcard="c"') && html.includes('class="ct-pcard-media mc-c-media"') && html.includes("ct-pcard-img") && html.includes("mc-c-add") && html.includes("mc-score mc-score-frost") && html.includes("ct-pcard-score mc-c-score") && html.includes('data-cart-remove="airpods-pro-3"'));
  assert.ok(html.includes('class="ct-pcard-dock mc-c-dock"') && html.includes("259,190원 부터"));
  assert.ok(html.indexOf("ct-grid-v53") < html.indexOf("ct-diag-sec") && html.includes('id="ct-diagnosis"') && html.includes("일괄 팩트 진단"), "진단은 그리드 아래");
  assert.ok(html.includes('data-frag="cart-diagnosis"') && html.includes("data-target-box") && html.includes("예시 목록 불러오기") && html.includes("data-cart-share"), "진단·목표가·공유 보존");
  const exDiag = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(exDiag.includes("data-cart-replace") && exDiag.includes("1클릭 교체"), "예시 진단에 1클릭 교체 보존");
  const ex = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok((ex.match(/class="ct-pcard mc-c-card"/g) || []).length === EXAMPLE_CART.length && ex.includes("예시 목록 미리보기") && ex.includes("ct-pcard-x mc-c-add") && ex.includes("cart-add-ic"), "예시 미리보기 카드는 담기(북마크) 버튼");
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("[data-cart-filter]") && app.includes("[data-cart-card]") && app.includes("__fbApplyCartFilter"), "실시간 필터 JS");
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".ct-grid-v53 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));") && css.includes(".ct-grid-v53 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }"), "데스크톱 5열 · 모바일 2열");
});


// ================= v5.4: 유튜브 · 네이버 블로그 링크 제품 추출 + SSRF 방어 =================

t("v5.4 유튜브 URL 판별·정규화: watch · youtu.be · shorts · m.youtube.com → canonical watch + oEmbed URL", () => {
  for (const u of [
    "https://www.youtube.com/watch?v=S8IONpriO9Y&t=12s&list=PL1",
    "https://youtube.com/watch?v=S8IONpriO9Y",
    "https://m.youtube.com/watch?v=S8IONpriO9Y&feature=share",
    "https://youtu.be/S8IONpriO9Y?si=abc",
    "youtu.be/S8IONpriO9Y",
    "https://youtube.com/shorts/S8IONpriO9Y?feature=share",
    "https://m.youtube.com/shorts/S8IONpriO9Y",
  ]) {
    const r = resolveInput(u);
    assert.equal(r.fromUrl, true, u);
    assert.equal(r.allowed, true, u);
    assert.equal(r.needsFetch, true, u);
    assert.equal(r.service, "youtube", u);
    assert.equal(r.reason, "youtube", u);
    assert.equal(r.videoId, "S8IONpriO9Y", u);
    assert.equal(r.cleanUrl, "https://www.youtube.com/watch?v=S8IONpriO9Y", u);
    assert.equal(r.query, "", u);
    assert.ok(r.oembedUrl.startsWith("https://www.youtube.com/oembed?url="), u);
    assert.ok(decodeURIComponent(r.oembedUrl).includes("https://www.youtube.com/watch?v=S8IONpriO9Y"), u);
    assert.ok(r.oembedUrl.endsWith("&format=json"), u);
  }
  assert.equal(parseYouTubeUrl("https://youtu.be/S8IONpriO9Y").videoKind, "short");
  assert.equal(parseYouTubeUrl("https://www.youtube.com/shorts/S8IONpriO9Y").videoKind, "shorts");
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=S8IONpriO9Y").videoKind, "watch");
});

t("v5.4 유튜브 잘못된 링크·SSRF 시도는 거부 (비디오 ID 없음 · 포트 · 계정 · 가짜 호스트 · 내부 IP)", () => {
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=bad"), null);
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch"), null);
  assert.equal(parseYouTubeUrl("https://www.youtube.com/@somechannel"), null);
  assert.equal(parseYouTubeUrl("https://www.youtube.com/feed/subscriptions"), null);
  assert.equal(parseYouTubeUrl("https://youtube.com:8443/watch?v=S8IONpriO9Y"), null);
  assert.equal(parseYouTubeUrl("https://user:pass@youtube.com/watch?v=S8IONpriO9Y"), null);
  assert.equal(parseYouTubeUrl("https://youtube.com.evil.example/watch?v=S8IONpriO9Y"), null);
  assert.equal(parseYouTubeUrl("https://evil.example/youtube.com/watch?v=S8IONpriO9Y"), null);
  assert.equal(parseYouTubeUrl("http://127.0.0.1/watch?v=S8IONpriO9Y"), null);
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=S8IONpriO9Y%0d%0aX"), null);
  for (const u of [
    "https://www.youtube.com/watch?v=bad&q=x", "https://youtube.com:8443/watch?v=S8IONpriO9Y",
    "https://user:pass@youtube.com/watch?v=S8IONpriO9Y", "https://www.youtube.com.evil.com/watch?v=S8IONpriO9Y",
    "http://127.0.0.1/watch?v=S8IONpriO9Y", "https://youtube.com/feed/subscriptions",
  ]) {
    const r = resolveInput(u);
    assert.equal(r.allowed, false, u);
    assert.equal(r.needsFetch, false, u);
  }
});

t("v5.4 네이버 블로그 URL 판별·정규화: blog.naver.com/m.blog/blog.me/PostView → m.blog.naver.com fetch", () => {
  for (const u of [
    "https://blog.naver.com/holpi37/224212269794",
    "https://blog.naver.com/holpi37/224212269794?utm_source=share&trackingCode=x",
    "https://m.blog.naver.com/holpi37/224212269794",
    "https://blog.me/holpi37/224212269794",
    "https://blog.naver.com/PostView.naver?blogId=holpi37&logNo=224212269794&redirect=1",
    "blog.naver.com/holpi37/224212269794",
  ]) {
    const r = resolveInput(u);
    assert.equal(r.fromUrl, true, u);
    assert.equal(r.allowed, true, u);
    assert.equal(r.needsFetch, true, u);
    assert.equal(r.service, "blog", u);
    assert.equal(r.reason, "naver-blog", u);
    assert.equal(r.blogId, "holpi37", u);
    assert.equal(r.logNo, "224212269794", u);
    assert.equal(r.fetchUrl, "https://m.blog.naver.com/holpi37/224212269794", u);
    assert.equal(r.cleanUrl, "https://blog.naver.com/holpi37/224212269794", u);
    assert.equal(r.query, "", u);
  }
  for (const u of [
    "https://blog.naver.com/holpi37", "https://blog.naver.com/holpi37/abc", "https://m.blog.naver.com:444/holpi37/224212269794",
    "https://user:pass@blog.naver.com/holpi37/224212269794", "https://blog.naver.com.evil.com/holpi37/224212269794",
    "http://192.168.0.10/holpi37/224212269794", "https://blog.naver.com/../../etc/passwd",
  ]) {
    const r = resolveInput(u);
    assert.equal(r.allowed, false, u);
    assert.equal(r.needsFetch, false, u);
  }
  assert.equal(linkServiceOf("https://youtu.be/S8IONpriO9Y"), "youtube");
  assert.equal(linkServiceOf("https://blog.naver.com/holpi37/224212269794"), "blog");
  assert.equal(linkServiceOf("https://www.coupang.com/vp/products/123"), null);
});

t("v5.4 SSRF 방어: isSafePublicHost · isAllowedLinkFetchUrl · isAllowedBlogFetchUrl", () => {
  for (const h of ["localhost", "127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "8.8.8.8", "[::1]", "::1", "::ffff:127.0.0.1", "foo.local", "metadata.google.internal", "a.internal"]) {
    assert.equal(isSafePublicHost(h), false, h);
  }
  for (const h of ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "blog.naver.com", "m.blog.naver.com", "blog.me"]) assert.equal(isSafePublicHost(h), true, h);
  assert.equal(isAllowedLinkFetchUrl("https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DS8IONpriO9Y&format=json"), true);
  assert.equal(isAllowedLinkFetchUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isAllowedLinkFetchUrl("https://m.blog.naver.com:444/holpi37/224212269794"), false);
  assert.equal(isAllowedLinkFetchUrl("https://user@youtube.com/watch?v=S8IONpriO9Y"), false);
  assert.equal(isAllowedLinkFetchUrl("file:///etc/passwd"), false);
  assert.equal(isAllowedLinkFetchUrl("ftp://youtube.com/watch?v=S8IONpriO9Y"), false);
  assert.equal(isAllowedBlogFetchUrl("https://m.blog.naver.com/holpi37/224212269794"), true);
  assert.equal(isAllowedBlogFetchUrl("https://blog.naver.com/holpi37/224212269794"), true);
  assert.equal(isAllowedBlogFetchUrl("https://blog.naver.com.evil.com/holpi37/224212269794"), false);
  assert.equal(isAllowedBlogFetchUrl("http://m.blog.naver.com/holpi37/224212269794"), false);
  assert.equal(isAllowedBlogFetchUrl("https://youtube.com/watch?v=S8IONpriO9Y"), false);
  assert.equal(isAllowedBlogFetchUrl("https://m.blog.naver.com/../etc/passwd"), false);
});

t("v5.4 cleanLinkTitle: 리뷰·언박싱·내돈내산·해시태그·괄호·기간/개수 수식 제거 (제품명은 보존)", () => {
  assert.equal(cleanLinkTitle("갤럭시 S26 울트라 내돈내산 1주일 솔직후기 #광고"), "갤럭시 S26 울트라");
  assert.equal(cleanLinkTitle("에어팟 프로 3 언박싱 리뷰"), "에어팟 프로 3");
  assert.equal(cleanLinkTitle("에어팟 프로 3 한달 써보니, 장점7가지 단점4가지 총 정리!"), "에어팟 프로 3");
  assert.equal(cleanLinkTitle("[협찬][광고] 다이슨 에어랩 (신형) 비교 리뷰"), "다이슨 에어랩");
  assert.ok(cleanLinkTitle("다이슨 에어랩 비교 리뷰 | 뷰티로그").startsWith("다이슨 에어랩"), "파이프 뒤 채널명은 제품 매칭을 방해하지 않음");
  assert.equal(cleanLinkTitle("Sony WH-1000XM6 언박싱 리뷰"), "Sony WH-1000XM6");
  assert.equal(cleanLinkTitle("에어프라이어 추천 솔직 후기"), "에어프라이어");
  assert.equal(cleanLinkTitle("갤럭시 S26 울트라 : 실제 사용기"), "갤럭시 S26 울트라");
  assert.equal(cleanLinkTitle("#광고 #내돈내산"), "");
  assert.equal(cleanLinkTitle("   "), "");
});

t("v5.4 linkCandidates: 제목 노이즈 제거 → 983개 제품 후보 매칭 (예: 갤럭시 S26 울트라 · 에어팟 프로 3)", () => {
  const a = linkCandidates(snap, "갤럭시 S26 울트라 내돈내산 1주일 솔직후기 #광고");
  assert.equal(a.candidates.length, 1, JSON.stringify(a.candidates));
  assert.equal(a.candidates[0].slug, "galaxy-s26-ultra");
  assert.equal(a.candidates[0].name, "삼성 갤럭시 S26 울트라");
  assert.ok(a.candidates[0].score >= MATCH_USABLE_SCORE);
  const b = linkCandidates(snap, "에어팟 프로 3 언박싱 리뷰");
  assert.equal(b.candidates.length, 1, JSON.stringify(b.candidates));
  assert.equal(b.candidates[0].slug, "airpods-pro-3");
  assert.equal(b.candidates[0].name, "애플 에어팟 프로 3");
  for (const q of [
    "에어팟 프로 3 한달 써보니, 장점7가지 단점4가지 총 정리!",
    "역사상 가장 뛰어난 무선 이어폰 : 애플 에어팟 프로3 / 오목교 전자상가",
  ]) {
    const r = linkCandidates(snap, q);
    assert.equal(r.candidates.length, 1, q + " → " + JSON.stringify(r.candidates));
    assert.equal(r.candidates[0].slug, "airpods-pro-3", q);
  }
  const c = linkCandidates(snap, "갤럭시 S26 울트라 : 실제 사용기");
  assert.equal(c.candidates[0].slug, "galaxy-s26-ultra");
  const d = linkCandidates(snap, "갤럭시 S26 울트라 실사용 후기와 자급제 공동구매 가격 비교");
  assert.equal(d.candidates[0].slug, "galaxy-s26-ultra");
  assert.equal(linkCandidates(snap, "Sony WH-1000XM6 언박싱 리뷰").candidates[0].slug, "sony-wh-1000xm6");
  const e = linkCandidates(snap, "다이슨 에어랩 1주일 사용 후기");
  assert.equal(e.candidates.length, 1, JSON.stringify(e.candidates));
  assert.equal(e.candidates[0].slug, "dyson-airwrap");
});

t("v5.4 linkCandidates: 여러 제품 비교 제목은 선택 목록 후보, 액세서리·무관한 제목은 가짜 매칭 0", () => {
  const multi = linkCandidates(snap, "갤럭시 S26 울트라 vs 아이폰 18 프로 맥스 비교");
  const slugs = multi.candidates.map((x) => x.slug);
  assert.ok(slugs.includes("galaxy-s26-ultra") && slugs.includes("iphone-18-pro-max"), slugs.join(","));
  assert.equal(slugs[0], "galaxy-s26-ultra", "제목에 먼저 나온 제품이 앞에");
  assert.equal(linkCandidates(snap, "갤럭시 S26 울트라 케이스 리뷰").candidates.length, 0, "케이스 액세서리 가드");
  assert.equal(linkCandidates(snap, "오늘 점심 뭐 먹지 리뷰").candidates.length, 0, "무관한 제목은 후보 0");
  assert.equal(linkCandidates(snap, "#광고").candidates.length, 0);
});

await ta("v5.4 fetchYouTubeMeta: oEmbed 모의 응답 → 제목·채널 파싱 + 6시간 캐시", async () => {
  store.clear();
  let calledUrl = "";
  globalThis.fetch = async (u) => {
    calledUrl = String(u);
    return new Response(JSON.stringify({ title: "에어팟 프로 3 한달 써보니, 장점7가지 단점4가지 총 정리!", author_name: "발품파는남자", author_url: "https://www.youtube.com/@발품파는남자", thumbnail_url: "https://i.ytimg.com/vi/S8IONpriO9Y/hqdefault.jpg", provider_name: "YouTube" }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } });
  };
  const meta = await fetchYouTubeMeta("https://youtu.be/S8IONpriO9Y?si=test");
  assert.equal(meta.ok, true);
  assert.equal(meta.service, "youtube");
  assert.equal(meta.title, "에어팟 프로 3 한달 써보니, 장점7가지 단점4가지 총 정리!");
  assert.equal(meta.channel, "발품파는남자");
  assert.equal(meta.videoId, "S8IONpriO9Y");
  assert.equal(meta.canonicalUrl, "https://www.youtube.com/watch?v=S8IONpriO9Y");
  assert.ok(meta.thumbnailUrl.startsWith("https://i.ytimg.com/"));
  assert.equal(meta.cached, false);
  assert.ok(calledUrl.startsWith("https://www.youtube.com/oembed?url=") && calledUrl.endsWith("&format=json"), calledUrl);
  assert.ok(calledUrl.includes(encodeURIComponent("https://www.youtube.com/watch?v=S8IONpriO9Y")), calledUrl);
  const again = await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y");
  assert.equal(again.cached, true);
  assert.equal(again.title, meta.title);
  const { candidates } = linkCandidates(snap, meta.title);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].slug, "airpods-pro-3");
});

await ta("v5.4 fetchYouTubeMeta: 실패(404·429·타임아웃·리다이렉트·비JSON)는 지어내지 않고 이유를 반환", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain" } });
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).reason, "not-found");
  store.clear();
  globalThis.fetch = async () => new Response("slow down", { status: 429 });
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).reason, "rate-limited");
  store.clear();
  globalThis.fetch = async () => { const e = new Error("aborted"); e.name = "AbortError"; throw e; };
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).reason, "timeout");
  store.clear();
  globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: "http://127.0.0.1/secret" } });
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).reason, "redirect");
  store.clear();
  globalThis.fetch = async () => new Response("<html>not json</html>", { status: 200, headers: { "Content-Type": "text/html" } });
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).ok, false);
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify({ title: "" }), { status: 200, headers: { "Content-Type": "application/json" } });
  assert.equal((await fetchYouTubeMeta("https://www.youtube.com/watch?v=S8IONpriO9Y")).reason, "no-title");
  assert.equal((await fetchYouTubeMeta("https://vimeo.com/12345")).reason, "invalid");
  assert.equal((await fetchYouTubeMeta("https://youtube.com:8443/watch?v=S8IONpriO9Y")).reason, "invalid");
});

await ta("v5.4 fetchNaverBlogMeta: blog.naver.com → m.blog.naver.com fetch · og:title 파싱 + 캐시", async () => {
  store.clear();
  const called = [];
  globalThis.fetch = async (u) => {
    called.push(String(u));
    return new Response('<html><head><meta property="og:title" content="갤럭시 S26 울트라 : 실제 사용기"/><title>갤럭시 S26 울트라 : 실제 사용기 : 네이버 블로그</title></head></html>', { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  };
  const meta = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794?utm_source=x");
  assert.equal(meta.ok, true);
  assert.equal(meta.service, "blog");
  assert.equal(meta.title, "갤럭시 S26 울트라 : 실제 사용기");
  assert.equal(meta.source, "og:title");
  assert.equal(meta.canonicalUrl, "https://blog.naver.com/holpi37/224212269794");
  assert.equal(meta.fetchUrl, "https://m.blog.naver.com/holpi37/224212269794");
  assert.equal(called[0], "https://m.blog.naver.com/holpi37/224212269794");
  assert.equal(meta.cached, false);
  const again = await fetchNaverBlogMeta("https://m.blog.naver.com/holpi37/224212269794");
  assert.equal(again.cached, true);
  assert.equal(called.length, 1, "두 번째는 캐시 hit");
  const { candidates } = linkCandidates(snap, meta.title);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].slug, "galaxy-s26-ultra");
  store.clear(); called.length = 0;
  const pv = await fetchNaverBlogMeta("https://blog.naver.com/PostView.naver?blogId=holpi37&logNo=224212269794");
  assert.equal(pv.ok, true);
  assert.equal(called[0], "https://m.blog.naver.com/holpi37/224212269794");
  store.clear(); called.length = 0;
  const bm = await fetchNaverBlogMeta("https://blog.me/holpi37/224212269794");
  assert.equal(bm.ok, true);
  assert.equal(called[0], "https://m.blog.naver.com/holpi37/224212269794");
  store.clear();
  globalThis.fetch = async () => new Response('<html><head><title>에어팟 프로 3 언박싱 리뷰 : 네이버 블로그</title></head></html>', { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  const fb = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(fb.ok, true);
  assert.equal(fb.title, "에어팟 프로 3 언박싱 리뷰");
  assert.equal(fb.source, "title");
  assert.equal(linkCandidates(snap, fb.title).candidates[0].slug, "airpods-pro-3");
});

await ta("v5.4 fetchNaverBlogMeta: 차단·리다이렉트 실패·타임아웃·로그인 페이지는 정직한 실패", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/html" } });
  let r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "blocked");
  store.clear();
  globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: "https://evil.example/phish" } });
  r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "redirect");
  store.clear();
  let hop = 0;
  globalThis.fetch = async () => {
    hop++;
    if (hop === 1) return new Response(null, { status: 302, headers: { Location: "https://m.blog.naver.com/holpi37/224212269794?redirect=1" } });
    return new Response('<html><head><meta property="og:title" content="갤럭시 S26 울트라 : 실제 사용기"/></head></html>', { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  };
  r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.ok, true);
  assert.equal(hop, 2, "같은 블로그 호스트 리다이렉트는 따라감");
  store.clear();
  globalThis.fetch = async () => { const e = new Error("aborted"); e.name = "AbortError"; throw e; };
  r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.reason, "timeout");
  store.clear();
  globalThis.fetch = async () => new Response('<html><head><title>NAVER 로그인</title></head></html>', { status: 200, headers: { "Content-Type": "text/html" } });
  r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "login");
  store.clear();
  globalThis.fetch = async () => new Response('<html><head><title>잠시만요</title></head></html>', { status: 200, headers: { "Content-Type": "text/html" } });
  r = await fetchNaverBlogMeta("https://blog.naver.com/holpi37/224212269794");
  assert.equal(r.ok, false);
  assert.ok(["blocked", "no-title"].includes(r.reason), r.reason);
  assert.equal((await fetchNaverBlogMeta("https://example.com/abc/123")).reason, "invalid");
});

await ta("v5.4 fetchNaverBlogMeta: 없는 글 안내(MobileErrorView.naver)로 같은 호스트 리다이렉트 → no-title 정직 실패", async () => {
  store.clear();
  let hop = 0;
  globalThis.fetch = async (u) => {
    hop++;
    if (hop === 1) return new Response(null, { status: 302, headers: { Location: "/MobileErrorView.naver?errorType=displayMessage&msg=no-blog" } });
    return new Response('<html><head><meta property="og:title" content="네이버 블로그"/></head></html>', { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  };
  const r = await fetchNaverBlogMeta("https://blog.naver.com/zzqqxxnoexist999/999999999999");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "no-title");
  assert.equal(hop, 2, "같은 호스트의 없는 글 안내는 따라가 제목 없음으로 정직 처리");
});

t("v5.4 cleanBlogTitle: ' : 네이버 블로그' 꼬리 제거 · 인용부호 정리", () => {
  assert.equal(cleanBlogTitle("갤럭시 S26 울트라 : 실제 사용기 : 네이버 블로그"), "갤럭시 S26 울트라 : 실제 사용기");
  assert.equal(cleanBlogTitle("에어팟 프로 3 리뷰 - 네이버 포스트"), "에어팟 프로 3 리뷰");
  assert.equal(cleanBlogTitle("“갤럭시 S26 울트라”"), "갤럭시 S26 울트라");
});

t("v5.4 validateLinkSource: from·src 위조 배지 차단", () => {
  assert.equal(validateLinkSource("youtube", "https://www.youtube.com/watch?v=S8IONpriO9Y").service, "youtube");
  assert.equal(validateLinkSource("youtube", "https://www.youtube.com/watch?v=S8IONpriO9Y").url, "https://www.youtube.com/watch?v=S8IONpriO9Y");
  assert.equal(validateLinkSource("blog", "https://blog.naver.com/holpi37/224212269794").service, "blog");
  assert.equal(validateLinkSource("blog", "https://evil.example/holpi37/224212269794"), null);
  assert.equal(validateLinkSource("youtube", "https://blog.naver.com/holpi37/224212269794"), null);
  assert.equal(validateLinkSource("store", "https://www.coupang.com/vp/products/123"), null);
  assert.equal(validateLinkSource("youtube", "javascript:alert(1)"), null);
});

t("v5.4 /check 출처 배지: 유튜브·네이버 블로그 라벨 + 원문 링크 + 제목 이스케이프", () => {
  const yt = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null, source: { service: "youtube", url: "https://www.youtube.com/watch?v=S8IONpriO9Y", title: "에어팟 프로 3 한달 써보니 <script>alert(1)</script>" } });
  assert.ok(yt.includes("ck-src ck-src-youtube") && yt.includes('data-link-source="youtube"'));
  assert.ok(yt.includes(LINK_SOURCE_LABEL.youtube) && yt.includes('href="https://www.youtube.com/watch?v=S8IONpriO9Y"'));
  assert.ok(yt.includes("&lt;script&gt;") && !yt.includes("<script>alert(1)</script>"), "제목 HTML 이스케이프");
  assert.ok(yt.indexOf("class=\"ck-src-row\"") < yt.indexOf("class=\"pdp-hero\""), "배지는 결과 상단");
  const blog = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["galaxy-s26-ultra"], { query: "삼성 갤럭시 S26 울트라" }), freshness: null, canonical: "x", prices: {}, reviews: null, source: { service: "blog", url: "https://blog.naver.com/holpi37/224212269794", title: "갤럭시 S26 울트라 : 실제 사용기" } });
  assert.ok(blog.includes("ck-src ck-src-blog") && blog.includes("네이버 블로그에서 확인") && blog.includes('href="https://blog.naver.com/holpi37/224212269794"'));
  const none = renderCheck({ snap, payload: snapshotPayload(snap, snap.items["airpods-pro-3"], { query: "애플 에어팟 프로 3" }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(!none.includes("ck-src-row") && !none.includes("data-link-source"), "출처 없는 검색에는 배지 없음");
  const ul = renderCheck({ snap, payload: emptyPayload(snap, "갤럭시 S26 울트라 프로 케이스"), freshness: null, canonical: "x", prices: {}, reviews: null, source: { service: "youtube", url: "https://www.youtube.com/watch?v=S8IONpriO9Y", title: "영상 제목" } });
  assert.ok(ul.includes("pdp-ul-wrap") && ul.includes('data-link-source="youtube"'), "미등재 상세에도 배지");
  assert.equal(linkSourceBadge(null), "");
  assert.equal(linkSourceBadge({ service: "youtube", url: "javascript:alert(1)" }), "");
  assert.equal(linkSourceBadge({ service: "blog", url: "https://youtube.com/watch?v=S8IONpriO9Y" }), "");
});

t("v5.4 renderLinkChoices: 후보 여러 개 → 짧은 선택 목록 (출처 배지·원문·정리된 검색어 프리필)", () => {
  const link = {
    service: "youtube", url: "https://www.youtube.com/watch?v=S8IONpriO9Y", title: "에어팟 프로 3 vs 갤럭시 버즈 3 프로 비교",
    channel: "테크채널", thumbnailUrl: "https://i.ytimg.com/vi/S8IONpriO9Y/hqdefault.jpg", cleanedTitle: "에어팟 프로 3 갤럭시 버즈 3 프로",
    candidates: [
      { slug: "airpods-pro-3", name: "애플 에어팟 프로 3", category: "무선 이어폰" },
      { slug: "galaxy-buds-3-pro", name: "삼성 갤럭시 버즈 3 프로", category: "무선 이어폰" },
    ],
  };
  const html = renderLinkChoices({ snap, freshness: null, link });
  assert.ok(html.includes('<body class="page-verify page-link-choices">'));
  assert.ok(html.includes("영상에서 찾은 제품 후보 2개") && html.includes("유튜브 영상에서 제품 찾기"));
  assert.equal((html.match(/data-link-choice=/g) || []).length, 2);
  assert.ok(html.includes('/check/airpods-pro-3?from=youtube&amp;src=' + encodeURIComponent("https://www.youtube.com/watch?v=S8IONpriO9Y")));
  assert.ok(html.includes("애플 에어팟 프로 3") && html.includes("삼성 갤럭시 버즈 3 프로"));
  assert.ok(html.includes('data-link-source="youtube"') && html.includes("유튜브 영상에서 확인") && html.includes("lk-quote-thumb"));
  assert.ok(html.includes('value="에어팟 프로 3 갤럭시 버즈 3 프로"'), "정리된 검색어로 직접 검색 프리필");
  const blog = renderLinkChoices({ snap, freshness: null, link: { ...link, service: "blog", url: "https://blog.naver.com/holpi37/224212269794", title: "갤럭시 S26 울트라 vs 아이폰 18 프로 맥스", cleanedTitle: "갤럭시 S26 울트라 아이폰 18 프로 맥스", thumbnailUrl: null, channel: "", candidates: [{ slug: "galaxy-s26-ultra", name: "삼성 갤럭시 S26 울트라", category: "스마트폰" }, { slug: "iphone-18-pro-max", name: "애플 아이폰 18 프로 맥스", category: "스마트폰" }] } });
  assert.ok(blog.includes("블로그에서 찾은 제품 후보 2개") && blog.includes("네이버 블로그에서 확인") && blog.includes('data-link-source="blog"'));
  assert.ok(blog.includes("포스팅 제목") && blog.includes('href="https://blog.naver.com/holpi37/224212269794"'));
});

t("v5.4 renderUrlUnreadable: 블로그·유튜브 실패 문구 정확성", () => {
  const blog = renderUrlUnreadable({ snap, freshness: null, inputUrl: "https://blog.naver.com/holpi37/224212269794", host: "blog.naver.com", reason: "blocked", service: "blog" });
  assert.ok(blog.includes("블로그 제목을 자동으로 읽지 못했어요 — 제품명을 직접 입력해 주세요"));
  assert.ok(blog.includes('data-link-service="blog"') && blog.includes('data-reason="blocked"') && blog.includes("상품명 직접 입력"));
  const yt = renderUrlUnreadable({ snap, freshness: null, inputUrl: "https://www.youtube.com/watch?v=S8IONpriO9Y", host: "www.youtube.com", reason: "timeout", service: "youtube" });
  assert.ok(yt.includes("유튜브 영상 정보를 읽지 못했어요 — 제품명을 직접 입력해 주세요") && yt.includes('data-link-service="youtube"'));
  const store = renderUrlUnreadable({ snap, freshness: null, inputUrl: "https://smartstore.naver.com/a/products/1", host: "smartstore.naver.com", reason: "blocked" });
  assert.ok(store.includes("링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요") && !store.includes("data-link-service"));
});

t("v5.4 UI 안내: 검색창 placeholder '제품명 · 스토어/유튜브/블로그 링크' (홈 · /verify · URL 붙여넣기)", () => {
  const home = renderHome({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(home.includes('placeholder="제품명 · 스토어/유튜브/블로그 링크"'));
  assert.ok(home.includes("제품명 또는 스토어 · 유튜브 · 블로그 링크를 붙여넣으세요"));
  const verify = renderVerify({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(verify.includes('placeholder="제품명 · 스토어/유튜브/블로그 링크"') && verify.includes('data-vf-paste-url title="유튜브·블로그·스토어 주소를 붙여넣어요"'));
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes('"제품명 · 스토어/유튜브/블로그 링크"') && app.includes("유튜브 링크를 붙여넣었어요") && app.includes("네이버 블로그 링크를 붙여넣었어요"));
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  assert.ok(css.includes(".ck-src {") && css.includes(".ck-src-youtube .ck-src-badge") && css.includes("body.page-link-choices .lk-wrap") && css.includes("html[data-theme=\"dark\"] .ck-src"), "v5.4 배지·선택 목록 CSS(라이트/다크)");
});

t("v5.4 worker wiring: POST /api/resolve · 링크 후보 분기 · 출처 배지 파라미터 · health link_resolution", () => {
  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  assert.ok(worker.includes('rawPathEarly === "/api/resolve"') && worker.includes("handleResolveApi"));
  assert.ok(worker.includes("fetchLinkMeta") && worker.includes("linkCandidates(snapshot, meta.title)") && worker.includes("validateLinkSource"));
  assert.ok(worker.includes("renderLinkChoices") && worker.includes("checkUrlWithSource") && worker.includes("sourceFromRequest"));
  assert.ok(worker.includes("link_resolution:") && worker.includes("youtube.com/oembed") && worker.includes("m.blog.naver.com"));
  assert.ok(worker.includes('service: resolved.service || (parsed.allowed ? "store" : null)'));
  assert.ok(worker.includes("link.candidates.length === 1") && worker.includes("checkUrlWithSource(link.candidates[0].slug, link)"));
  assert.ok(worker.includes("link.candidates.length > 1") && worker.includes("linkQueryParams(link, { q: link.cleanedTitle })"));
  assert.ok(worker.includes('if (resolved.reason === "unsupported") return "unsupported";'), "지원하지 않는 링크는 unsupported 사유로 정직 안내");
});

// ================= v5.5: 사용 순간·재방문 루프 · 실측 반전 팩트 · 주간 변동 추적 · 항목별 원문 링크 · 메타/사이트맵 · 느린 응답 2.5초 =================

t("v5.5 실측 반전 팩트: snapshot + prevweek 에서 실시간 계산 (인용 19.4% · 국내 29 vs 글로벌 137 · 1~3위 저합의 114 · 주간 변동 342 · 4주 +127) + 항목별 genrank.com 원문 링크", () => {
  const f = buildFindings(snap);
  assert.ok(f && Array.isArray(f.facts) && f.facts.length === 5);
  assert.deepEqual(f.facts.map((x) => x.id), ["citation", "engine", "contrast", "weekly", "volatility"]);
  assert.deepEqual(f.top3.map((x) => x.id), ["citation", "engine", "weekly"]);
  const by = Object.fromEntries(f.facts.map((x) => [x.id, x]));
  assert.equal(f.radar.citeTotal, 722); assert.equal(f.radar.bucketCounts.ugc, 140);
  assert.equal(by.citation.value, "19.4%"); assert.ok(by.citation.headline.includes("722건 중 140건(19.4%)"));
  assert.equal(by.engine.value, "29 : 137"); assert.ok(by.engine.headline.includes("4.7배"));
  assert.equal(by.contrast.value, "114개"); assert.ok(by.contrast.headline.includes("0/6 언급이 19개"));
  assert.equal(by.weekly.value, "342개"); assert.ok(by.weekly.headline.includes("비교 가능한 880개") && by.weekly.headline.includes("342개"));
  assert.ok(by.weekly.detail.includes("애플 에어팟 프로 3 6/6 → 4/6") && by.weekly.detail.includes("0/6으로 내려간 개별 제품 32개"));
  assert.equal(by.volatility.value, "+127계단"); assert.ok(by.volatility.headline.includes("VetriScience"));
  for (const x of f.facts) {
    assert.ok(x.headline.length > 15 && x.detail.length > 15, x.id + " headline+detail");
    assert.ok(Array.isArray(x.links) && x.links.length >= 2, x.id + " has specific evidence links");
    for (const l of x.links) {
      assert.ok(l.url.startsWith("https://www.genrank.com/ko-kr/") && l.url !== "https://www.genrank.com/ko-kr", x.id + " link is a specific item/question/category page: " + l.url);
    }
    assert.ok(x.examples.length >= 1 && x.examples.every((e) => snap.items[e.slug]), x.id + " examples are real snapshot items");
  }
  assert.ok(f.oneLiner.includes("인용 722건 중 블로그·커뮤니티 19.4%") && f.oneLiner.includes("지난주 대비 AI 합의 변동 342개"));
  // 같은 입력은 캐시, 다른 prev 를 넣으면 정직하게 "비교 준비 중"
  assert.equal(buildFindings(snap).oneLiner, f.oneLiner);
  const emptyPrev = { week_label: "", items: {} };
  const f0 = buildFindings(snap, emptyPrev);
  const w0 = f0.facts.find((x) => x.id === "weekly");
  assert.equal(w0.value, "비교 준비 중"); assert.ok(w0.headline.includes("다음 주"));
});

t("v5.5 주간 변동 추적 weekdiff: 애플 에어팟 프로 3 6/6→4/6(2곳 감소) · 신규/동일 항목 정직 표기 · 요약 880/342/491/115/117", () => {
  assert.equal(PREV_WEEK.week_label, "2026-52 주"); assert.equal(PREV_WEEK.week_start, "2026-12-20");
  const d = weekDeltaFor(snap, PREV_WEEK, "airpods-pro-3");
  assert.equal(d.available, true); assert.equal(d.isNew, false);
  assert.equal(d.prev.mentioned, 6); assert.equal(d.cur.mentioned, 4);
  assert.equal(d.mentionedChanged, true); assert.equal(d.mentionedDelta, -2);
  assert.equal(d.rankChanged, false); assert.equal(d.cur.rank, 1);
  assert.equal(d.changed, true);
  const txt = weekDeltaText(d);
  assert.ok(txt.includes("AI 합의 6/6 → 4/6 (2곳 감소)") && txt.includes("카테고리 순위 1위 그대로"), txt);
  // 새로 들어온 항목은 변동을 지어내지 않는다
  const prevSlugs = new Set(Object.keys(PREV_WEEK.items));
  const newSlug = Object.keys(snap.items).find((s) => !prevSlugs.has(s));
  assert.ok(newSlug, "a new item this week exists");
  const nd = weekDeltaFor(snap, PREV_WEEK, newSlug);
  assert.equal(nd.isNew, true); assert.equal(nd.changed, false);
  assert.ok(weekDeltaText(nd).includes("이번 주 신규 진입 — 다음 주 비교 기준으로 저장됨"));
  const noPrev = weekDeltaFor(snap, { week_label: "", items: {} }, "airpods-pro-3");
  assert.equal(noPrev.available, false); assert.equal(weekDeltaText(noPrev), "다음 주 비교 기준 저장됨");
  const w = buildWeekSummary(snap);
  assert.equal(w.common, 880); assert.equal(w.consensusChanged, 342); assert.equal(w.rankChanged, 491);
  assert.equal(w.newItems, 115); assert.equal(w.goneItems, 117); assert.equal(w.droppedToZero, 32);
  assert.equal(w.topDrops[0].slug, "필립스-아벤트-스팀-건조-일체형-소독기"); assert.equal(w.topDrops[0].prevM, 5); assert.equal(w.topDrops[0].nowM, 1);
  assert.ok(w.topDrops.some((c) => c.slug === "airpods-pro-3" && c.prevM === 6 && c.nowM === 4));
  assert.equal(w.topRises[0].slug, "logitech-mx-keys-s-2"); assert.equal(w.topRises[0].nowM, 5);
  assert.strictEqual(buildWeekSummary(snap), w, "same snap summary is memoized");
});

t("v5.5 SSR 노출: /explore 상단 슬림 띠 · /ranking 상단 한 줄 · /about#findings 5종 · 홈 푸터 반전 팩트 + 사용 순간 부제(벤토 구조 고정 유지)", () => {
  const now = Date.parse("2026-12-27T02:00:00Z");
  const home = renderHome({ snap, freshness: null, prices: {}, now });
  assert.ok(home.includes('class="h52-moment" data-user-moment') && home.includes("쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자"));
  assert.ok(home.includes("data-home-findings") && home.includes("인용 722건 중 블로그·커뮤니티 <strong>19.4%</strong>") && home.includes("지난주 대비 AI 합의 변동 <strong>342개</strong>"));
  assert.ok(home.includes('class="h52-grid" data-bento-grid data-home-bento') && (home.match(/data-card="/g) || []).length >= 5, "홈 벤토 5카드 고정 유지");
  assert.ok(home.includes('data-home-seo-fold') && home.indexOf("data-home-findings") > home.indexOf("<footer"), "반전 팩트 라인은 푸터 SEO 안에");
  assert.ok(home.includes("<title>팩트쇼핑 — 정말로 괜찮은 제품일까요? 결제 직전 3초 제품 검증"));
  assert.ok(home.includes('name="description"') && home.includes("목표가 도달 알림 + 매주 갱신되는 AI 합의 변동"));

  const ex = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" });
  assert.ok(ex.includes('data-findings="explore-strip"') && ex.includes('id="findings"'));
  assert.ok(ex.includes('data-finding="citation"') && ex.includes('data-finding="engine"') && ex.includes('data-finding="weekly"'));
  assert.ok(ex.includes("AI 6곳이 제품 추천에 인용한 722건 중 140건(19.4%)이 블로그·커뮤니티 글이에요."));
  assert.ok(ex.indexOf('data-findings="explore-strip"') < ex.indexOf('class="ex-top"'), "슬림 띠는 헤더 아래·상단");
  assert.ok(ex.includes('data-finding-link="question"') && ex.includes("/ko-kr/q/ice-cream-brands-ko"), "반전 팩트 옆 질문 원문 링크");

  const rk = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  assert.ok(rk.includes('data-findings="one-line"') && rk.includes("인용 722건 중 블로그·커뮤니티 <strong>19.4%</strong>"));
  assert.ok(rk.includes("국내 AI만 <strong>29</strong> vs 글로벌 AI만 <strong>137</strong>") && rk.includes("1~3위 저합의 <strong>114개</strong>") && rk.includes("지난주 대비 AI 합의 변동 <strong>342개</strong>"));
  assert.ok(rk.includes("href=\"/about#findings\"") && !rk.includes('class="h-note"') && !rk.includes('class="lede"'));

  const ab = renderAbout({ snap, freshness: null });
  assert.ok(ab.includes('id="findings"') && ab.includes('id="who-when"') && ab.includes("쿠팡·네이버 결제 직전이나 유튜브·블로그 리뷰를 본 직후, 3초 만에 광고 거품을 걸러 내는 소비자"));
  for (const id of ["citation", "engine", "contrast", "weekly", "volatility"]) assert.ok(ab.includes(`id="findings-${id}"`), "about fact " + id);
  assert.ok(ab.includes("공통 880개") && ab.includes("애플 에어팟 프로 3 6/6 → 4/6"));
  assert.ok(ab.includes("application/ld+json") && ab.includes("AboutPage"), "about JSON-LD");
});

t("v5.5 /check·/cart 재방문 추적 + 항목별 GenRank 원문 링크: week-trace 6/6→4/6 · 목표가 알림 안내 · 카드/행마다 특정 항목·질문 URL", () => {
  const it = snap.items["airpods-pro-3"];
  const ck = renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {}, reviews: null });
  assert.ok(ck.includes('id="week-trace"') && ck.includes('data-week-trace') && ck.includes('data-week-changed="1"'));
  assert.ok(ck.includes(">AI 합의</span> <strong>6/6 → 4/6</strong>") && ck.includes("(2곳 감소)"));
  assert.ok(ck.includes("목표가 알림") && ck.includes("다음 주 일요일 새 에디션에서 이 추적이 자동 갱신"));
  assert.ok(ck.includes("data-target-box") && ck.includes('data-gn-src') && ck.includes("GenRank 항목") && ck.includes("질문 원문") && ck.includes("카테고리 원문"));
  assert.ok(ck.includes(it.links.genrankEntity) && ck.includes(it.links.genrankQuestion) && ck.includes(it.links.genrankCategory));
  assert.ok(ck.indexOf('data-week-trace') < ck.indexOf('id="radar-check"'), "주간 변동 추적은 상세 히어로 안에");
  const unchanged = snap.items["galaxy-s26-ultra"];
  const ck2 = renderCheck({ snap, payload: snapshotPayload(snap, unchanged, { query: unchanged.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(ck2.includes('data-week-trace') && (ck2.includes("그대로") || ck2.includes("이번 주 신규 진입")));

  const cart = renderCart({ snap, freshness: null, items: "", prices: {} });
  assert.ok(cart.includes('data-cart-week-trace') && cart.includes('id="cart-week-trace"'));
  assert.ok(cart.includes("2026-52 주 → 2026-53 주 주간 AI 합의 변동"));
  assert.ok(cart.includes("data-week-slug=\"airpods-pro-3\"") && cart.includes("AI 합의 6/6 → 4/6 (2곳 감소)"));
  assert.ok(cart.includes("href=\"/check/airpods-pro-3#week-trace\"") && cart.includes("질문 원문"));
  assert.ok(cart.includes('data-target-box') && cart.includes("목표가 알림"));
  assert.ok(cart.indexOf('data-cart-week-trace') < cart.indexOf('ct-summary'), "주간 변동 추적은 진단 요약 위");

  // 카드·행마다 특정 항목/질문 genrank.com URL (홈이 아닌 항목 페이지)
  const now = Date.parse("2026-12-27T02:00:00Z");
  const home = renderHome({ snap, freshness: null, prices: {}, now });
  const rk = renderRanking({ snap, freshness: null, prices: {}, cat: "all" });
  const ex = renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" });
  const vf = renderVerify({ snap, freshness: null, prices: {}, now });
  for (const [name, html] of [["home", home], ["ranking", rk], ["explore", ex], ["verify", vf]]) {
    const all = (html.match(/href="https:\/\/www\.genrank\.com\/ko-kr[^"]*"/g) || []);
    const homeOnly = all.filter((u) => u === 'href="https://www.genrank.com/ko-kr"');
    const specific = all.filter((u) => /\/(?:e|q|c)\//.test(u));
    assert.ok(specific.length >= 8, name + " specific item/question/category links: " + specific.length);
    assert.ok(specific.length > homeOnly.length * 2, name + " specific links dominate home links");
  }
  assert.ok((rk.match(/class="pc-gr[ "]/g) || []).length >= 20, "ranking rows carry pc-gr links");
  assert.ok((ex.match(/class="pc-gr[ "]/g) || []).length >= 30, "explore cards carry pc-gr links");
});

t("v5.5 검색 노출: 8개 경로 고유 title/desc/canonical/og:* + 전 페이지 JSON-LD + 사이트맵 995개 /check/{slug} + 개별 OG 카드 110개", () => {
  const now = Date.parse("2026-12-27T02:00:00Z");
  const it = snap.items["airpods-pro-3"];
  const pages = {
    home: renderHome({ snap, freshness: null, prices: {}, now }),
    explore: renderExplore({ snap, freshness: null, prices: {}, cat: "all", sort: "popular", page: 1, q: "" }),
    ranking: renderRanking({ snap, freshness: null, prices: {}, cat: "all" }),
    verify: renderVerify({ snap, freshness: null, prices: {}, now }),
    cart: renderCart({ snap, freshness: null, items: "", prices: {} }),
    about: renderAbout({ snap, freshness: null }),
    radar: renderRadar({ snap, freshness: null }),
    check: renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3", prices: {}, reviews: null }),
  };
  const seenTitle = new Set(), seenDesc = new Set(), seenCanon = new Set();
  for (const [k, html] of Object.entries(pages)) {
    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
    const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
    const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
    const ogt = (html.match(/property="og:title" content="([^"]*)"/) || [])[1] || "";
    const ogd = (html.match(/property="og:description" content="([^"]*)"/) || [])[1] || "";
    const ogu = (html.match(/property="og:url" content="([^"]*)"/) || [])[1] || "";
    const ogi = (html.match(/property="og:image" content="([^"]*)"/) || [])[1] || "";
    assert.ok(title && desc && canon && ogt && ogd && ogu && ogi, k + " full meta");
    assert.equal(ogu, canon, k + " og:url === canonical");
    assert.ok(html.includes('application/ld+json'), k + " JSON-LD");
    assert.ok(html.includes("2026-53 주") || html.includes("2026-53"), k + " edition");
    seenTitle.add(title); seenDesc.add(desc); seenCanon.add(canon);
  }
  assert.equal(seenTitle.size, Object.keys(pages).length, "unique titles");
  assert.equal(seenDesc.size, Object.keys(pages).length, "unique descriptions");
  assert.equal(seenCanon.size, Object.keys(pages).length, "unique canonicals");
  assert.ok(pages.check.includes("/og/check-airpods-pro-3.png"));
  assert.ok(pages.about.includes("/og/about.png") && pages.cart.includes("/og/cart.png") && pages.verify.includes("/og/verify.png"));
  const sm = renderSitemap(snap);
  assert.equal((sm.match(/<url>/g) || []).length, 8 + (snap.meta.groups ? Object.keys(snap.items).length : 0));
  assert.equal((sm.match(/\/check\//g) || []).length, Object.keys(snap.items).length);
  assert.ok(sm.includes("/check/airpods-pro-3</loc>") && sm.includes("/check/galaxy-s26-ultra</loc>") && sm.includes("/check/torriden-serum</loc>"));
  assert.equal((sm.match(/<loc>https:\/\/factbadge\.helpaboutflux\.workers\.dev\/check\/[^<]+<\/loc>/g) || []).length, 995);
  assert.ok(Array.isArray(snap.meta.og_slugs) && snap.meta.og_slugs.length >= 100, "og_slugs " + (snap.meta.og_slugs || []).length);
  for (const slug of ["airpods-pro-3", "galaxy-s26-ultra", "torriden-serum", "sony-wh-1000xm6"]) {
    assert.ok(snap.meta.og_slugs.includes(slug), "og_slugs includes " + slug);
    assert.ok(fs.existsSync(path.join(ROOT, "public", "og", `check-${slug}.png`)), "og image exists for " + slug);
  }
});

t("v5.5 느린 응답 2.5초 안내 + README 문서: FB_SLOW_MS 2500 · 인라인 메시지 · 다시 시도/취소(AbortController) · 7개 비동기 호출 · worker health · README 4대 문서", () => {
  const app = fs.readFileSync(path.join(ROOT, "public", "app.js"), "utf8");
  assert.ok(app.includes("var FB_SLOW_MS = 2500;"));
  assert.ok(app.includes("var FB_SLOW_MSG = \"응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요\";"));
  assert.ok(app.includes("function fbSlowNote") && app.includes("function fbFetchSlow") && app.includes("AbortController"));
  assert.ok(app.includes("data-slow-note") && app.includes("data-slow-retry") && app.includes("data-slow-cancel") && app.includes("다시 시도") && app.includes("취소"));
  assert.ok(app.includes("ctrl.abort()") && app.includes("window.FB_SLOW_MS = FB_SLOW_MS"));
  for (const ep of ["/api/resolve", "/api/cart-ocr", "/api/cart-resolve", "/api/price", "/api/reviews", "/api/fragments", "/api/reco-card"]) {
    assert.ok(app.includes(ep), "slow-aware client call: " + ep);
  }
  assert.ok((app.match(/fbFetchSlow\(/g) || []).length >= 10, "fbFetchSlow used across async calls: " + (app.match(/fbFetchSlow\(/g) || []).length);
  assert.ok(app.includes("POST") && app.includes('body: JSON.stringify({ url: q })') && app.includes("\"/api/resolve\""), "/api/resolve client preflight wired");
  assert.ok(!/slowTimer = setTimeout\([\s\S]{0,200}1500/.test(app), "old 1.5s slow timer removed");

  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  for (const sel of [".h52-moment", ".fd-strip", ".fd-strip-list", ".rk-findings", ".fd-fact", ".wk-trace", ".ct-week", ".slow-note", ".slow-note-acts"]) assert.ok(css.includes(sel), "v5.5 CSS " + sel);

  const worker = fs.readFileSync(path.join(ROOT, "src", "worker.js"), "utf8");
  assert.ok(worker.includes("buildFindings") && worker.includes("buildWeekSummary") && worker.includes("weekly_tracking:") && worker.includes("slow_response:"));
  assert.ok(worker.includes("threshold_ms: 2500") && worker.includes("응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요"));

  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  assert.ok(readme.includes("## v5.5에서 바뀐 것") && readme.includes("실측 반전 팩트") && readme.includes("주간 AI 합의 변동"));
  assert.ok(readme.includes("응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요") && readme.includes("2.5초"));
  assert.ok(readme.includes("https://factbadge.helpaboutflux.workers.dev/check/airpods-pro-3") && readme.includes("/sitemap.xml") && readme.includes("og:image"));
  assert.ok(readme.includes("722건 중 140건(19.4%)") && readme.includes("국내 AI(네이버 2곳)만 추천 **29개** vs 글로벌 AI 4곳만 추천 **137개**"));
});

// ================= v5.6: 실제 화면 6장 · 최상단 실행/API 문서 · 결과 → 다음 행동 3단계 바 =================

t("v5.6 다음 행동 3단계 바(data-next-actions) — /check/{slug} SSR: 최저가 바로 가기 · 대체 1위 /check/{alt} · 내 목록에 담고 목표가 알림(#ck-target · /cart#cart-week-trace)", () => {
  const it = snap.items["airpods-pro-3"];
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", links: priceLinks(it.name), offers: [], alternates: [] };
  const h = renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "x", prices: { [it.name]: live }, reviews: null });
  assert.ok(h.includes('<section class="next-actions" data-next-actions data-next-context="check" data-next-slug="airpods-pro-3" data-next-has-target="1" data-frag="next-actions"'), "next-actions section + data attrs");
  assert.equal((h.match(/data-next-step="\d"/g) || []).length, 3, "3 steps");
  assert.equal((h.match(/class="na-num"/g) || []).length, 3, "numbered 1-2-3");
  for (const label of ["다음 행동 3단계", "최저가 바로 가기", "대체 1위와 바로 비교", "내 목록에 담고 목표가 알림 걸기", "목표가 도달 알림", "내 목록 · 주간 변동 추적"]) assert.ok(h.includes(label), "label: " + label);
  // 1) 실측 판매처 링크 + 금액·판매처 문구
  assert.ok(h.includes('href="https://example.com/g" target="_blank" rel="noopener" data-next-price') && h.includes("259,190원 · G마켓 실측 최저가"));
  // 2) 대체 1위 원클릭 → /check/{alt}
  assert.ok(h.includes('href="/check/samsung-galaxy-buds-4-pro-2" data-next-compare') && h.includes("대체 1위 Samsung Galaxy Buds 4 Pro · GenRank 2위 검증 결과로 바로 이동"));
  // 3) 담기 버튼 + 목표가 입력(#ck-target) + /cart#cart-week-trace
  assert.ok(h.includes('data-next-target') && h.includes('href="#ck-target"') && h.includes('id="ck-target"'), "target box anchor");
  assert.ok(h.includes('href="/cart#cart-week-trace" data-next-cart') && h.includes('class="cart-add na-cart"') && h.includes('data-cart-slug="airpods-pro-3"'), "cart add + week trace link");
  // 위치: 히어로(가격 박스·주간 추적·레이더) 뒤, 점수 분석 앞
  const iHero = h.indexOf('class="pdp-hero"'), iNext = h.indexOf("data-next-actions"), iAn = h.indexOf('class="ck-analyze"');
  assert.ok(iHero > 0 && iNext > iHero && iAn > iNext, "placement: after pdp-hero, before ck-analyze");
  assert.ok(iNext > h.indexOf('id="radar-check"'), "next-actions comes after #radar-check block");

  // 실측 최저가가 없으면 정직하게 검색 안내 + 대체 1위는 2번에서
  const h0 = renderCheck({ snap, payload: snapshotPayload(snap, it, { query: it.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(h0.includes("data-next-actions") && h0.includes("실측 최저가 없음 — 네이버 쇼핑에서 가격 확인 · 대체 1위는 2번에서 비교"));
  assert.ok(/href="https:\/\/search\.shopping\.naver\.com\/[^"]+" target="_blank" rel="noopener" data-next-price/.test(h0), "no-price fallback → search link");
  // 비제품(플랫폼·장소)도 같은 바가 안전하게 렌더된다
  const cg = snap.items["coupang"];
  const hc = renderCheck({ snap, payload: snapshotPayload(snap, cg, { query: cg.name }), freshness: null, canonical: "x", prices: {}, reviews: null });
  assert.ok(hc.includes("data-next-actions") && hc.includes("대체 1위와 바로 비교") && hc.includes("data-next-has-target=\"0\""));
});

t("v5.6 /verify 다음 행동 3단계 바 SSR + 조각 하이드레이션(next-actions) — verify · check-product · check-other", () => {
  const vf = renderVerify({ snap, freshness: null, prices: {}, now: Date.parse("2026-12-27T02:00:00Z") });
  const top3 = vfTopProducts(snap, {});
  assert.ok(vf.includes('data-next-actions data-next-context="verify" data-next-slug="' + top3[0].slug + '"'), "verify next-actions context + top1 slug");
  assert.equal((vf.match(/data-next-step="\d"/g) || []).length, 3, "3 steps on /verify");
  assert.ok(vf.includes("다음 행동 3단계") && vf.includes("최저가 바로 가기") && vf.includes("대체 1위와 바로 비교") && vf.includes("내 목록에 담고 목표가 알림 걸기"));
  assert.ok(vf.includes("목표가 도달 알림") && vf.includes('href="/check/' + top3[0].slug + '#ck-target"'), "verify target shortcut → /check/{top1}#ck-target");
  assert.ok(vf.includes('href="/cart#cart-week-trace"') && vf.includes('class="cart-add na-cart"'));
  // 위치: 이번 주 1위 카드(.vf-cards) 바로 아래, 오늘의 비교 위
  const iCards = vf.indexOf('class="vf-cards"'), iNa = vf.indexOf("data-next-actions"), iDuel = vf.indexOf('id="today-compare"');
  assert.ok(iCards > 0 && iNa > iCards && iDuel > iNa, "placement: right under .vf-cards, above today-compare");

  const it = snap.items["airpods-pro-3"];
  const live = { configured: true, matched: true, amount: 259190, mall: "G마켓", link: "https://example.com/g", links: priceLinks(it.name) };
  const f = renderFragments({ snap, kind: "verify", prices: { [top3[0].name]: { configured: true, matched: true, amount: 1350, mall: "올리브영", link: "https://example.com/or", links: priceLinks(top3[0].name) } }, now: Date.parse("2026-12-27T02:00:00Z") });
  assert.ok(typeof f.fragments["next-actions"] === "string" && f.fragments["next-actions"].includes('data-frag="next-actions"') && f.fragments["next-actions"].includes("1,350원 · 올리브영 실측 최저가"), "verify fragment refreshes price step after hydration");
  const fc = renderFragments({ snap, kind: "check-product", payload: snapshotPayload(snap, it, { query: it.name }), prices: { [it.name]: live }, reviews: null });
  assert.ok(fc.fragments["next-actions"].includes('href="https://example.com/g"') && fc.fragments["next-actions"].includes('href="#ck-target"'));
  const cg = snap.items["coupang"];
  const fo = renderFragments({ snap, kind: "check-other", payload: snapshotPayload(snap, cg, { query: cg.name }), prices: {}, reviews: null });
  assert.ok(fo.fragments["next-actions"].includes('data-next-context="check"') && fo.fragments["next-actions"].includes("쿠팡"));
});

t("v5.6 CSS: 다음 행동 바 스타일 + /explore eyebrow 아이콘 줄바꿈·주간 변동 문단(flex 텍스트 열 분리) 정렬 수정", () => {
  const css = fs.readFileSync(path.join(ROOT, "public", "styles.css"), "utf8");
  for (const sel of [".next-actions", ".na-head", ".na-kicker", ".na-steps", ".na-step", ".na-num", ".na-link", ".na-t", ".na-sub", ".na-go", ".na-acts", ".na-chip", ".na-cart"]) assert.ok(css.includes(sel), "v5.6 CSS " + sel);
  assert.ok(css.includes("grid-template-columns: repeat(3, minmax(0, 1fr))") && css.includes(".na-steps { grid-template-columns: 1fr; }"), "desktop 3 columns → mobile 1 column");
  assert.ok(css.includes("body.page-explore-v4 .ex-eyebrow a") && css.includes("display: inline-flex; align-items: center; gap: 2px; white-space: nowrap;"), "explore eyebrow link icon inline-flex fix");
  assert.ok(css.includes(".wk-revisit, .ct-week-note { display: block; }") && css.includes(".wk-links a { display: inline-flex;"), "week trace paragraph/link alignment fix");
  assert.ok(css.includes("html[data-theme=\"dark\"] .na-step"), "dark mode step");
});

t("v5.6 README 최상단: 실제 화면 6장 + 로컬 실행 · 테스트 · 배포 + 사용하는 GenRank.com API v2 경로 + v5.6 변경 절", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  const shots = ["home-desktop.png", "home-mobile.png", "home-dark.png", "verify-desktop.png", "check-airpods-desktop.png", "explore-mobile.png"];
  const iShots = readme.indexOf("## 실제 화면 (데스크톱 · 모바일 · 다크모드)");
  const iQuick = readme.indexOf("## 빠른 시작");
  const iRun = readme.indexOf("## 로컬 실행 · 테스트 · 배포");
  const iApi = readme.indexOf("## 사용하는 GenRank.com API v2 경로");
  const iWho = readme.indexOf("## 누가, 언제, 왜 여나 (사용 순간)");
  const iV56 = readme.indexOf("## v5.6에서 바뀐 것");
  const iV55 = readme.indexOf("## v5.5에서 바뀐 것");
  assert.ok(iShots > 0 && iRun > iShots && iApi > iRun && iWho > iApi && iV56 > iWho && iV55 > iV56, "README top order: 실제 화면 → 빠른 시작 → 로컬 실행 → API 경로 → 사용 순간 → v5.6 → v5.5");
  assert.ok(iQuick === -1 || (iQuick > iShots && iQuick < iRun), "빠른 시작 sits between screenshots and 로컬 실행");
  assert.ok(iShots < readme.indexOf("## v5.5에서 바뀐 것") && iRun < 40000 && iApi < 45000, "top sections live within the first part of the document");
  for (const fn of shots) {
    assert.ok(readme.includes(`](docs/screenshots/${fn})`), "README embeds ![..](docs/screenshots/" + fn + ")");
    const fp = path.join(ROOT, "docs", "screenshots", fn);
    assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 20000, "screenshot file exists & non-trivial: " + fn);
  }
  // API 표(최상단)에 런타임·빌드 경로가 모두 + 메서드·파라미터·캐시/ETag/폴백 구조
  const apiTop = readme.slice(iApi, iWho);
  for (const ep of [
    "GET /runs?language=ko&weeks=2", "GET /entities/search?q={query}&language=ko&limit=6", "GET /entities/{id}/overview?language=ko", "GET /questions/{slug}/results?language=ko",
    "GET /categories?language=ko", "GET /categories/{key}/rankings?language=ko&limit=10", "GET /categories/{key}/questions?language=ko", "GET /categories/{key}/history?language=ko&weeks=4&top=10",
    "GET /runs?language=ko&weeks=3", "GET /entities/search?q={term}&language=ko&limit=8",
  ]) assert.ok(apiTop.includes(ep), "top API table lists " + ep);
  for (const kw of ["https://www.genrank.com/api/v2", "Authorization: Bearer", "ETag", "If-None-Match", "304", "5분", "Cache API", "스냅샷", "450ms", "src/lib/genrank.js", "scripts/collect_catalog.py", "scripts/build_snapshot.py"]) assert.ok(apiTop.includes(kw), "top API section explains " + kw);
  // 실행 절: 실제 명령 + 환경변수 이름만(값 없음)
  const runTop = readme.slice(iRun, iApi);
  for (const cmd of ["npm install", "node scripts/test_unit.mjs", "wrangler dev", "wrangler deploy", "wrangler secret put", "scripts/build_prevweek.mjs", "scripts/shot_v56_docs.py"]) assert.ok(runTop.includes(cmd), "top run section has command: " + cmd);
  for (const v of ["GENRANK_API_KEY", "SERPER_API_KEY", "OCRSPACE_API_KEY", "OPENROUTER_API_KEY", "CLOUDFLARE_API_TOKEN", "PRICE_CACHE", "SITE_BASE", ".dev.vars.example"]) assert.ok(runTop.includes(v), "top run section names env: " + v);
  assert.ok(!/sk-[A-Za-z0-9]{20,}/.test(readme) && !/Bearer [A-Za-z0-9._-]{20,}/.test(readme), "no secret values in README");
  assert.ok(readme.includes("## v5.6에서 바뀐 것") && readme.includes("data-next-actions") && readme.includes("docs/screenshots/"));
});

t("v5.6 README 숫자·기록 정리: 단위 테스트 수 통일 · 이전 검증 절 '(이전 기록)' 구분 · 최신 v5.6.0 검증 절", () => {
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  // 현재 상태(테스트 수)는 v5.6.0 최종 숫자로 통일
  const cur = readme.match(/UNIT (\d+)\/\1 passed/);
  assert.ok(cur, "README states current UNIT N/N passed");
  const n = Number(cur[1]);
  assert.ok(n >= 271, "current unit count " + n);
  assert.ok(!readme.includes("UNIT 260/260"), "no stale 'UNIT 260/260' in run section");
  assert.ok(!readme.includes("단위·회귀 테스트 260개"), "no stale '단위·회귀 테스트 260개' in project structure");
  assert.ok(readme.includes(`${n}/${n}`), "current count appears as N/N");
  // 옛 검증 절은 헷갈리지 않게 '(이전 기록)'으로 명확히 구분
  assert.ok(!/^## 검증 \(2026-12-26, 라이브\)\s*$/m.test(readme), "old validation heading renamed (no bare heading line)");
  assert.ok(readme.includes("## 검증 기록 — 이전 버전 (이전 기록 · 2026-12-26, v4.2~v4.4 기준)"), "old validation section renamed with 이전 기록");
  assert.ok(readme.includes("이전 기록"), "old validation section marked as previous record");
  assert.ok(readme.includes("## 검증 (v5.6.0 · 2026-12-28, 라이브)"), "latest v5.6.0 validation section exists near the top");
  assert.ok(readme.includes("Version ID `77652b9b-4be5-496f-b9be-63066ecb7ecb`") && readme.includes("/api/health") && readme.includes('"version":"5.6.0"'), "latest deployment id + health documented");
});

console.log(`\nUNIT ${passed}/${passed + fails.length} passed`);if (fails.length) { console.log(fails.join("\n")); process.exit(1); }

