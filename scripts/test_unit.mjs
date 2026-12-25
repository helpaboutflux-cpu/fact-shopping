#!/usr/bin/env node
// Unit + regression tests for 팩트쇼핑 core logic (no network, mocked fetch/caches).
// Run: node scripts/test_unit.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  norm, cleanQuery, looksLikeUrl, extractFromUrl, resolveInput, matchSnapshot, MATCH_USABLE_SCORE,
  dailyDuel, rankItems, exploreItems, filterItems, productItems, categoriesOf, categoryTabs,
  sortProducts, checkPath, consensusScore,
} from "../src/lib/data.js";
import { extractTitleFromHtml, cleanPageTitle, judgeTitle, sellerFromUrl, fetchPageMeta } from "../src/lib/urlmeta.js";
import { lookupPrice, priceLinks, formatWon, pickBestOffers, priceConfigured } from "../src/lib/price.js";
import { conclusionFor } from "../src/lib/payload.js";
import { pickEntity } from "../src/lib/genrank.js";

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
      store.set(k, { body, headers: { "Content-Type": "application/json" }, exp: m ? Date.now() + Number(m[1]) * 1000 : null });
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
  "singlegadget", "12990038046", "애플워치 11", "갤럭시워치 9", "에어팟 프로 3 케이스",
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
  for (const q of ["갤럭시", "에어팟", "아이폰", "다이슨", "삼성"]) {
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

// ---------- price (Naver Shopping Search Open API) ----------
t("formatWon + priceLinks", () => {
  assert.equal(formatWon(1450000), "1,450,000원");
  assert.equal(formatWon(0), null);
  const l = priceLinks("삼성 갤럭시 S26 울트라");
  assert.ok(l.naver.startsWith("https://search.shopping.naver.com/search/all?query="));
  assert.ok(l.danawa.startsWith("https://search.danawa.com/dsearch.php?query="));
  assert.ok(l.naver.includes(encodeURIComponent("삼성 갤럭시 S26 울트라")));
});

t("pickBestOffers excludes accessories/used and picks the true lowest", () => {
  const items = [
    { title: "<b>삼성</b> 갤럭시 S26 울트라 512GB 자급제", lprice: "1450000", mallName: "네이버쇼핑", link: "https://a" },
    { title: "갤럭시 S26 울트라 케이스", lprice: "9900", mallName: "케이스몰", link: "https://b" },
    { title: "삼성 갤럭시 S26 울트라 중고 A급", lprice: "900000", mallName: "중고몰", link: "https://c" },
    { title: "삼성전자 갤럭시 S26 울트라 256GB", lprice: "1200000", mallName: "쿠팡", link: "https://d" },
  ];
  const offers = pickBestOffers(items, "삼성 갤럭시 S26 울트라");
  assert.equal(offers.length, 2);
  assert.equal(offers[0].price, 1200000);
  assert.equal(offers[0].mall, "쿠팡");
  assert.equal(offers[0].title, "삼성전자 갤럭시 S26 울트라 256GB");
});

await ta("lookupPrice unconfigured → configured:false, amount null, compare links (no fake numbers)", async () => {
  const p = await lookupPrice({}, "삼성 갤럭시 S26 울트라");
  assert.equal(p.configured, false);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.ok(p.links.naver.includes("search.shopping.naver.com"));
});

await ta("lookupPrice configured → lowest price + mall + 5-min cache hit", async () => {
  store.clear();
  let calls = 0;
  globalThis.fetch = async (u, init) => {
    calls++;
    assert.ok(String(u).startsWith("https://openapi.naver.com/v1/search/shop.json?query="));
    assert.equal(init.headers["X-Naver-Client-Id"], "cid");
    assert.equal(init.headers["X-Naver-Client-Secret"], "csec");
    return new Response(JSON.stringify({ items: [
      { title: "<b>삼성</b> 갤럭시 S26 울트라 512GB", lprice: "1450000", mallName: "네이버쇼핑", link: "https://naver.example/1", image: "https://shopping-phinf.pstatic.net/main_1.jpg" },
      { title: "삼성 갤럭시 S26 울트라 케이스", lprice: "9900", mallName: "케이스몰", link: "https://case.example" },
      { title: "삼성전자 갤럭시 S26 울트라 256GB", lprice: "1200000", mallName: "쿠팡", link: "https://coupang.example/1", image: "https://shopping-phinf.pstatic.net/main_2.jpg" },
    ] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const env = { NAVER_CLIENT_ID: "cid", NAVER_CLIENT_SECRET: "csec" };
  assert.equal(priceConfigured(env), true);
  const p1 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p1.configured, true);
  assert.equal(p1.matched, true);
  assert.equal(p1.amount, 1200000);
  assert.equal(p1.amountText, "1,200,000원");
  assert.equal(p1.mall, "쿠팡");
  assert.equal(p1.offers.length, 2);
  assert.equal(p1.image, "https://shopping-phinf.pstatic.net/main_2.jpg");
  assert.equal(p1.offers[0].image, "https://shopping-phinf.pstatic.net/main_2.jpg");
  assert.equal(p1.cached, false);
  const p2 = await lookupPrice(env, "삼성 갤럭시 S26 울트라");
  assert.equal(p2.cached, true);
  assert.equal(p2.amount, 1200000);
  assert.equal(calls, 1, "second call should be served from the 5-min cache");
});

await ta("lookupPrice configured but only accessories → matched:false (honest compare link)", async () => {
  store.clear();
  globalThis.fetch = async () => new Response(JSON.stringify({ items: [
    { title: "갤럭시 S26 울트라 케이스", lprice: "9900", mallName: "케이스몰" },
    { title: "갤럭시 S26 울트라 필름", lprice: "5000", mallName: "필름몰" },
  ] }), { status: 200, headers: { "Content-Type": "application/json" } });
  const p = await lookupPrice({ NAVER_CLIENT_ID: "cid", NAVER_CLIENT_SECRET: "csec" }, "삼성 갤럭시 S26 울트라");
  assert.equal(p.configured, true);
  assert.equal(p.matched, false);
  assert.equal(p.amount, null);
  assert.ok(p.note.includes("정확히 일치"));
});

await ta("lookupPrice API error → honest fallback, no throw", async () => {
  store.clear();
  globalThis.fetch = async () => new Response("unauthorized", { status: 401 });
  const p = await lookupPrice({ NAVER_CLIENT_ID: "cid", NAVER_CLIENT_SECRET: "bad" }, "애플 에어팟 프로 3");
  assert.equal(p.configured, true);
  assert.equal(p.matched, false);
  assert.equal(p.error, "HTTP 401");
});

// ---------- conclusion badges ----------
t("conclusion badges cover good / compare / caution / neutral", () => {
  const get = (slug) => conclusionFor({ consensus: snap.items[slug].consensus, category: snap.items[slug].category });
  assert.equal(get("airpods-pro-3").tone, "good");
  assert.equal(get("airpods-pro-3").label, "추천 신뢰 높음");
  assert.ok(get("airpods-pro-3").sub.includes("믿고 볼 후보"));
  assert.equal(get("seoul-forest").tone, "compare");
  assert.equal(get("seoul-forest").label, "대체 1위와 비교 추천");
  assert.equal(get("laneige-neo-cushion").tone, "caution");
  assert.ok(get("laneige-neo-cushion").label.includes("AI 언급 적음"));
  assert.ok(get("laneige-neo-cushion").sub.includes("광고·후기 주의"));
  assert.equal(get("dyson-airwrap").tone, "neutral");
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

console.log(`\nUNIT ${passed}/${passed + fails.length} passed`);
if (fails.length) { console.log(fails.join("\n")); process.exit(1); }
