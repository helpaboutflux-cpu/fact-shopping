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
import { cleanQuery, norm, tokens, brandConflict, BRAND_GROUPS } from "./data.js";
import { isBrandName } from "./brands.js";

const CACHE_ORIGIN = "https://cache.factshop.internal";
const CACHE_VERSION = "v7"; // v7: 2026-12-26 adds 키트/한쪽구매/단품 accessory wording to the title filter

// v4.2: isolate-memory LRU (15m, bounded) — avoids Cache API / KV round-trips for hot requests.
// Only configured, non-error results are stored (never unconfigured stubs or API errors).
const MEM_TTL_MS = 15 * 60 * 1000;
const MEM_MAX = 500;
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
  memStore.set(k, { exp: Date.now() + Math.min((Number(ttlSec) || PRICE_NOT_FOUND_TTL) * 1000, MEM_TTL_MS), v });
}
export function clearPriceMemCache() { memStore.clear(); }

export const PRICE_TTL = 259200;          // 72h — matched results (Cache API + KV)
export const PRICE_NOT_FOUND_TTL = 1800;  // 30m — successful response but no exact product match
export const PRICE_HISTORY_VERSION = "v1";
export const PRICE_HISTORY_MAX = 60;      // keep at most 60 daily snapshots (~60 days)
export const PRICE_HISTORY_TTL = 60 * 24 * 3600 + 3600; // 60 days (+1h margin) — KV TTL of one product's history
export const PRICE_HISTORY_PREFIX = `pricehist:${PRICE_HISTORY_VERSION}:`;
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
  else if (legacyNaverEnv(env)) note = `가격 정보를 확인 중이에요. ${LEGACY_NAVER_NOTE}`;
  else note = "가격 정보를 확인 중이에요. 지금은 가격 비교 링크로 보여 드려요.";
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

/**
 * Pure brand name query (이케아 · 나이키 · 애플 …) → no Serper call at all.
 * A brand is not one product, so a single “lowest price” would be a wrong match (e.g. 이케아 → 2,500원 물조리개).
 * Returns { ok:true, isBrand:true, lowest:null, … } immediately (0 credits).
 */
export function brandPrice(name, env, extra = {}) {
  const q = String(name || "").trim();
  return {
    ...fallbackPrice(q, env, {
      isBrand: true, brand: true, lowest: null,
      note: "브랜드명은 단일 제품이 아니어서 최저가를 조회하지 않아요. 공식몰이나 대표 제품을 검색해 보세요.",
    }),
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

export const ACCESSORY_WORDS = [
  "케이스", "필름", "강화유리", "거치대", "커버", "파우치", "호환", "악세서리", "액세서리", "부품",
  "스트랩", "충전기", "케이블", "어댑터", "보호필름", "리필", "범퍼",
  // phone/tablet case & decal wording seen in Google Shopping titles (e.g. "사피아노 카드포켓 다이어리 갤럭시S26울트라")
  "다이어리", "카드포켓", "지갑형", "액정보호", "프라이버시", "키스킨", "링홀더", "그립톡", "데칼", "풀커버",
  // earbud tips / small accessories ("폼팁", "이어팁" …)
  "폼팁", "이어팁", "이어패드", "이어쿠션", "메모리폼", "젤팁", "실리콘팁", "클리너", "보관함", "슬리브",
  "a급", "s급", "b급",
  // replacement parts / rental listings (e.g. "V11 V15 무선청소기 헤파 필터 교체용", "코드제로 렌탈")
  "필터", "먼지통", "교체용", "교체", "렌탈", "리스", "브러시", "배터리팩", "키링",
  "키트", "홈클리닝", "한쪽구매", "한쪽", "오른쪽 단품", "왼쪽 단품", "컴플리트",
  // v4.5: screen-protector / game-key-card listings that leaked through with Korean-only guards
  // (e.g. "갤럭시탭S10 FE … 액정1매 후면1매", "Switch 2 … game-key Card")
  "액정", "게임키",
];
// English accessory / consumable wording (word-boundary so "standard" is not "stand").
const ACCESSORY_EN_RE = /\b(?:case|cover|protector|screen\s+protector|tempered(?:\s+glass)?|film|charger|cable|adapter|holder|strap|mount|sleeve|ear\s?tips?|keycaps?|replacement|game[- ]?key|game\s+key)\b/i;
export const USED_WORDS = ["중고", "리퍼", "리퍼비시", "반품", "전시", "전시품", "개봉"];
// Secondhand / refurb marketplaces show up as the mall (source) name — exclude them too unless the query asks for it.
export const USED_MALL_WORDS = ["중고", "세컨", "리퍼", "번개", "당근", "전시", "반품"];
// v5.2: 휴대폰 요금제·번호이동·기기변경 유인용 ‘특가폰’ 상품은 실제 기기 가격이 아니라 요금제 조건 가격입니다.
// (예: 갤럭시 S26 울트라 “450,185원 · 싼올레폰 오늘에 특가폰 안내”→ 실제 자급제 최저가 ~135만원)
export const PLAN_BAIT_WORDS = ["특가폰", "알뜰폰", "휴대폰싸게", "싸게사는", "번호이동", "기기변경", "기변", "요금제", "공시지원", "선택약정", "약정", "일시납", "공짜폰", "공짜", "위약금", "유지조건"];
function isPlanBait(text, guardQ) {
  const t = String(text || "");
  if (!t) return false;
  for (const w of PLAN_BAIT_WORDS) if (t.includes(w) && !guardQ.includes(w)) return true;
  if (/(^|\s)무료\s*$/.test(t) && !guardQ.includes("무료")) return true;
  return false;
}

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

// Same-brand spelling aliases only (애플↔apple) — NOT product-line words like 에어팟, so a case listing
// titled "에어팟 프로3 …" can never pass as "애플 에어팟 프로 3".
const BRAND_ALIASES = [
  ["애플", "apple"], ["삼성", "samsung"], ["엘지", "lg"], ["구글", "google"], ["소니", "sony"],
  ["다이슨", "dyson"], ["나이키", "nike"], ["아디다스", "adidas"], ["샤오미", "xiaomi"], ["레노버", "lenovo"],
  ["캐논", "canon"], ["보스", "bose"], ["앤커", "anker"], ["로지텍", "logitech"], ["필립스", "philips"],
  // v4.5: more Korean↔English brand spellings that Google Shopping titles commonly mix.
  ["가민", "garmin"], ["젠하이저", "sennheiser"], ["후지필름", "fujifilm"], ["니콘", "nikon"],
  ["샥즈", "shokz"], ["파나소닉", "panasonic"], ["아식스", "asics"], ["뉴발란스", "newbalance"],
  ["푸마", "puma"], ["허먼밀러", "hermanmiller"], ["브라운", "braun"], ["테팔", "tefal"],
];

// v4.5: model-word / generation aliases (Korea↔English product wording, abbreviations).
// These are the SAME product word in another spelling — never a different model tier by themselves.
const WORD_ALIASES = [
  ["울트라", "ultra"], ["프로", "pro"], ["플러스", "plus"], ["미니", "mini"], ["맥스", "max"], ["라이트", "lite"],
  ["갤럭시", "galaxy"], ["에어팟", "airpods"], ["아이폰", "iphone"], ["아이패드", "ipad"],
  ["워치", "watch"], ["버즈", "buds"], ["맥북", "macbook"], ["스탠다드", "standard"],
  ["quietcomfort", "qc"], ["이어버드", "earbuds"], ["이어폰", "earphone", "earphones"],
  ["헤드폰", "headphone", "headphones"], ["헤드셋", "headset"], ["포러너", "forerunner"],
  ["2세대", "2ndgen"], ["1세대", "1stgen"], ["3세대", "3rdgen"], ["4세대", "4thgen"],
];

const ALIAS_MAP = new Map();
for (const group of [...BRAND_ALIASES, ...WORD_ALIASES]) {
  const ns = group.map(norm).filter(Boolean);
  for (const n of ns) ALIAS_MAP.set(n, [...new Set([...(ALIAS_MAP.get(n) || [n]), ...ns])]);
}

// Brand tokens (삼성 · apple · 갤럭시 · 에어팟 …) may be omitted by a store title when every model
// token is present (e.g. "갤럭시 버즈4 프로" for "Samsung Galaxy Buds 4 Pro").
const BRAND_TOKEN_SET = new Set();
for (const g of BRAND_GROUPS) for (const w of g.words) BRAND_TOKEN_SET.add(norm(w));
for (const pair of BRAND_ALIASES) for (const w of pair) BRAND_TOKEN_SET.add(norm(w));

function tokenVariants(t) {
  return ALIAS_MAP.get(t) || [t];
}

// "2nd Gen" / "3rd generation" → "2세대" / "3세대" so the token variants line up with Korean titles.
function queryText(q) {
  return String(q || "").normalize("NFKC")
    .replace(/\b(\d+)(?:st|nd|rd|th)\s*gen(?:eration)?\b/gi, "$1세대");
}

/**
 * Does an offer title really name this query? (accessory / used / rental / brand-conflict guarded)
 *  - every query token must appear (same-word Korean↔English aliases allowed), or
 *  - only the brand token(s) are missing while EVERY model token matched (2+ of them).
 * opts.guardQuery: the original product name (accessory words the name itself contains are allowed).
 * opts.requiredDigits: digits from a stripped bracket (e.g. “(Garmin Forerunner 165)” → 165) that must appear.
 */
export function offerTitleMatches(title, query, opts = {}) {
  if (!title) return false;
  const nt = String(title).toLowerCase();
  const guardQ = String(opts.guardQuery ?? query ?? "").toLowerCase();
  for (const w of ACCESSORY_WORDS) if (nt.includes(w) && !guardQ.includes(w)) return false;
  if (ACCESSORY_EN_RE.test(nt) && !ACCESSORY_EN_RE.test(guardQ)) return false;
  for (const w of USED_WORDS) if (nt.includes(w) && !guardQ.includes(w)) return false;
  if (isPlanBait(nt, guardQ)) return false; // v5.2: 요금제·번호이동 유인 상품 제외
  // Brand conflict guard — a Xiaomi query must never accept an iPhone listing (and vice versa).
  if (brandConflict(query, title)) return false;
  if (opts.guardQuery && opts.guardQuery !== query && brandConflict(opts.guardQuery, title)) return false;
  const tnorm = norm(title);
  if (Array.isArray(opts.requiredDigits) && opts.requiredDigits.length) {
    if (!opts.requiredDigits.every((d) => tnorm.includes(String(d)))) return false;
  }
  const qt = tokens(queryText(query)).map(norm).filter(Boolean);
  if (!qt.length) return false;
  let matched = 0, nonBrand = 0, nonBrandMatched = 0, brandMissing = 0;
  for (const t of qt) {
    const hit = tokenVariants(t).some((v) => tnorm.includes(v));
    if (hit) matched++;
    if (BRAND_TOKEN_SET.has(t)) { if (!hit) brandMissing++; }
    else { nonBrand++; if (hit) nonBrandMatched++; }
  }
  if (matched === qt.length) return true;
  if (brandMissing > 0 && nonBrand >= 2 && nonBrandMatched === nonBrand) return true;
  return false;
}

function offerMallAllowed(raw, guardQ) {
  const mallName = String(raw.source || raw.mallName || raw.mall_name || "Google Shopping").trim() || "Google Shopping";
  const ml = mallName.toLowerCase();
  for (const w of USED_MALL_WORDS) if (ml.includes(w) && !guardQ.includes(w)) return null;
  if (isPlanBait(ml, guardQ) || ml.includes("안내")) return null; // v5.2: “○○ 특가폰 안내” 같은 판매처명 제외
  return mallName;
}

function validImageUrl(u) {
  const s = String(u || "").trim();
  return /^https?:\/\//i.test(s) ? s : null;
}

function parseOffer(raw, query, opts = {}) {
  if (!raw || typeof raw !== "object") return null;
  const price = parseKrwPrice(raw.price) ?? parseKrwPrice(raw.lprice) ?? parseKrwPrice(raw.hprice);
  if (!price || price < 500) return null; // v5.2: 100원·1,000원 같은 번호이동 유인 가격은 실제 상품가가 아님
  const rawMall = String(raw.source || raw.mallName || raw.mall_name || "").trim();
  if (rawMall && (isPlanBait(rawMall, String(opts.guardQuery ?? query ?? "").toLowerCase()) || rawMall.includes("안내"))) return null;
  const title = cleanOfferTitle(raw.title);
  if (!title) return null;
  const guardQ = String(opts.guardQuery ?? query ?? "").toLowerCase();
  const mallName = offerMallAllowed(raw, guardQ);
  if (!mallName) return null;
  if (!offerTitleMatches(title, query, opts)) return null;
  const rating = numOrNull(raw.rating);
  const ratingCount = numOrNull(raw.ratingCount);
  const qt = tokens(queryText(query)).map(norm).filter(Boolean);
  return {
    price, priceText: formatWon(price), title,
    mall: mallName,
    link: raw.link || raw.productLink || null,
    image: validImageUrl(raw.imageUrl || raw.image || raw.thumbnail || raw.thumbnailUrl),
    rating: rating !== null && rating > 0 ? rating : null,
    ratingCount: ratingCount !== null && ratingCount >= 0 ? Math.round(ratingCount) : null,
    delivery: deliveryText(raw.delivery),
    merchantOffers: raw.offers !== undefined && raw.offers !== null && typeof raw.offers !== "object" ? String(raw.offers) : null,
    productId: raw.productId || null,
    position: numOrNull(raw.position),
    score: qt.length ? 1 : 0,
  };
}

/** Pick offers whose title really names the queried product (no cases/used goods), lowest first. */
export function pickBestOffers(items, query, opts = {}) {
  const accepted = [];
  for (const raw of items || []) {
    const o = parseOffer(raw, query, opts);
    if (o) accepted.push(o);
  }
  accepted.sort((a, b) => a.price - b.price || b.score - a.score || (a.position ?? 99) - (b.position ?? 99));
  return accepted;
}

/**
 * v4.5: photo-only match. When the strict price filter rejects every offer (e.g. the price field is
 * not a KRW number) we still accept the SAME product's Google Shopping thumbnail — same title guard
 * (accessories / used / rental / brand-conflict excluded), no price involved → no invented number.
 */
export function pickProductImage(items, query, opts = {}) {
  const guardQ = String(opts.guardQuery ?? query ?? "").toLowerCase();
  const cands = [];
  (items || []).forEach((raw, i) => {
    if (!raw || typeof raw !== "object") return;
    const title = cleanOfferTitle(raw.title);
    if (!title) return;
    const img = validImageUrl(raw.imageUrl || raw.image || raw.thumbnail || raw.thumbnailUrl);
    if (!img) return;
    const mall = offerMallAllowed(raw, guardQ);
    if (!mall) return;
    if (!offerTitleMatches(title, query, opts)) return;
    cands.push({ image: img, mall, title, link: raw.link || raw.productLink || null, position: numOrNull(raw.position) ?? (i + 1) });
  });
  if (!cands.length) return null;
  cands.sort((a, b) => a.position - b.position);
  return cands[0];
}

const FALLBACK_NOISE = /(?:^|\s)(?:시리즈|계열|라인|신제품|최신형|국내정품|정품|공식몰|공식)(?=\s|$)/g;

/**
 * v4.5: one simplified second Serper query when the full product name matched nothing —
 * drops bracket notes / generic suffix words ("… 시리즈", "정품") but keeps 2+ tokens and
 * carries any 2+ digit model number from the removed bracket as requiredDigits.
 * Returns null when there is nothing meaningful to simplify.
 */
export function fallbackShoppingQuery(rawName) {
  const orig = cleanQuery(rawName);
  if (!orig) return null;
  const removed = [];
  let s = orig.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, (m) => { removed.push(m); return " "; });
  s = s.replace(FALLBACK_NOISE, " ").replace(/\s+/g, " ").trim();
  if (!s || norm(s) === norm(orig)) return null;
  if (tokens(s).length < 2) return null;
  const digits = [];
  for (const m of removed.join(" ").matchAll(/\d{2,}/g)) digits.push(m[0]);
  return { query: s, requiredDigits: [...new Set(digits)] };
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
  // v4.2: Cache API + KV in parallel. KV (free tier: 1,000 writes/day) only stores durable matches (≥1h);
  // short negative entries (30m) live in Cache API + isolate memory only.
  const jobs = [cachePut(name, obj, ttl)];
  if (ttl >= 3600) jobs.push(kvPut(env, name, obj, ttl));
  await Promise.all(jobs);
}

// ---------- v4.8: daily lowest-price history (free KV `PRICE_CACHE`, 1 snapshot/day, max 60 days) ----------
// The 72h price cache tells today's lowest price; this small list keeps one snapshot per KST day
// so /check/{slug} can draw the real 최저가 흐름 curve once 2+ days are recorded. No cron, no paid DB:
// a snapshot is appended only when a product's price is actually looked up/served, at most 1 KV write
// per product per day (same-day duplicates are skipped). Never invents a price: only live matched amounts.

/** KST calendar day key (YYYY-MM-DD) for a timestamp. */
export function kstDateKey(nowMs = Date.now()) {
  const t = Number(nowMs);
  const ms = Number.isFinite(t) && t > 0 ? t : Date.now();
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Clean, de-duplicate (one entry per date) and cap a stored history list, oldest → newest. */
export function normalizePriceHistory(raw, max = PRICE_HISTORY_MAX) {
  let arr = raw;
  if (typeof arr === "string") { try { arr = JSON.parse(arr); } catch { arr = []; } }
  if (!Array.isArray(arr)) return [];
  const byDate = new Map();
  for (const h of arr) {
    if (!h || typeof h !== "object") continue;
    const date = String(h.date || h.at || "").slice(0, 10);
    const price = Math.round(Number(h.price ?? h.amount ?? h.lowest));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(price) || price <= 0) continue;
    const storeRaw = h.store ?? h.mall ?? null;
    const store = storeRaw ? String(storeRaw).slice(0, 60) : null;
    byDate.set(date, { date, price, store });
  }
  return [...byDate.values()]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-Math.max(1, max));
}

function priceHistoryKey(name) {
  return `${PRICE_HISTORY_PREFIX}${norm(name) || "empty"}`;
}

/** Read one product's stored daily price history (KV only; [] when absent/unavailable). */
export async function readPriceHistory(env, rawName) {
  const kv = env && env.PRICE_CACHE;
  if (!kv || typeof kv.get !== "function") return [];
  const name = cleanQuery(rawName);
  if (!name) return [];
  try {
    const raw = await kv.get(priceHistoryKey(name));
    return raw ? normalizePriceHistory(raw) : [];
  } catch { return []; }
}

/**
 * Append today's (KST) lowest-price snapshot for a product when it is not stored yet.
 * Returns the full stored list (oldest → newest). Only a live matched amount is ever recorded;
 * same-day duplicates are skipped so each product costs at most 1 KV write per day.
 */
export async function recordPriceHistory(env, rawName, price, opts = {}) {
  const kv = env && env.PRICE_CACHE;
  const name = cleanQuery(rawName);
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function" || !name) return [];
  const stored = await readPriceHistory(env, name);
  const amount = Math.round(Number(price && (price.amount ?? price.price)));
  const live = !!(price && price.matched && !price.isBrand && Number.isFinite(amount) && amount > 0);
  if (!live) return stored;
  const date = opts.date || kstDateKey(opts.now);
  if (stored.some((h) => h.date === date)) return stored;
  const store = price.mall ? String(price.mall).slice(0, 60) : (price.store ? String(price.store).slice(0, 60) : null);
  const next = normalizePriceHistory([...stored, { date, price: amount, store }]);
  try { await kv.put(priceHistoryKey(name), JSON.stringify(next), { expirationTtl: PRICE_HISTORY_TTL }); }
  catch { /* history is a bonus — never break a price response */ }
  return next;
}

/**
 * v4.8 — attach `history: [{ date, price, store }]` to a price object.
 * • live matched price → records today's snapshot if missing (dedupe) and returns the full list.
 * • opts.includeStored (check pages / fragments) → also returns stored history when the current
 *   price lookup missed (the chart can still show genuinely recorded past snapshots).
 * • brand / unconfigured without includeStored → history stays [] (no KV read, no write).
 */
export async function withPriceHistory(env, price, rawName, opts = {}) {
  const base = price && typeof price === "object" ? price : {};
  const prev = Array.isArray(base.history) ? normalizePriceHistory(base.history) : [];
  const name = rawName || base.query || "";
  if (!name || base.isBrand || isBrandName(name)) return { ...base, history: prev };
  const live = !!(base.matched && !base.isBrand && Number(base.amount) > 0);
  if (!live && !opts.includeStored) return { ...base, history: prev };
  const date = opts.date || kstDateKey(opts.now);
  // Fast path: this response already carries today's snapshot (fresh lookup / just-recorded mem hit).
  if (live && prev.some((h) => h.date === date && h.price === Math.round(Number(base.amount)))) return { ...base, history: prev };
  const history = await recordPriceHistory(env, name, base, opts);
  return { ...base, history };
}

// ---------- v5.3: N일/N주 최저가 자동 배지 (실제 관측 이력만 사용 · 거짓 숫자 금지) ----------
// state: "none"(이력 없음) · "observing"(1일차 — “오늘 관측 시작”) · "history"(2일 이상 — 실제 관측 기간 기준)
// primary: “최근 N일(N주) 중 최저가” / “이전 대비 ▼ X원 하락” / “이전 대비 ▲ X원 상승” / “이전과 같은 가격”
// secondary: 하락폭 보조줄 또는 최저가 대비 차이. 실제 기록된 일일 최저가 스냅샷만 비교합니다.
export function priceHistoryStats(rawHistory, currentAmount = null, opts = {}) {
  const list = normalizePriceHistory(Array.isArray(rawHistory) ? rawHistory : []);
  const amountNum = Number(currentAmount);
  const hasCur = Number.isFinite(amountNum) && amountNum > 0;
  const base = { state: "none", days: 0, spanDays: 0, weeks: 0, current: hasCur ? Math.round(amountNum) : null, lowest: null, highest: null, prev: null, diff: null, isLowest: false, primary: "", secondary: "", label: "" };
  if (!list.length) return base;
  const last = list[list.length - 1];
  const first = list[0];
  const cur = hasCur ? Math.round(amountNum) : last.price;
  const prices = list.map((h) => h.price);
  if (!prices.includes(cur)) prices.push(cur);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const d0 = Date.parse(`${first.date}T00:00:00Z`);
  const d1 = Date.parse(`${last.date}T00:00:00Z`);
  const spanDays = Math.max(list.length, Math.round((d1 - d0) / 86400000) + 1);
  const weeks = Math.max(1, Math.round(spanDays / 7));
  const days = list.length;
  if (days < 2) {
    const primary = "오늘 관측 시작";
    return { ...base, state: "observing", days, spanDays, weeks, current: cur, lowest, highest, isLowest: true, primary, secondary: "내일부터 이전 기록과 비교해요", label: primary };
  }
  // 비교 기준: 오늘(현재) 값이 마지막 기록과 다르면 마지막 기록이 직전값, 같으면 그 전날 기록이 직전값.
  let prev;
  if (cur !== last.price) prev = last.price;
  else prev = list[list.length - 2].price;
  const diff = cur - prev;
  const isLowest = cur <= lowest;
  const period = spanDays >= 7 ? `최근 ${spanDays}일(${weeks}주)` : `최근 ${spanDays}일`;
  const won = (n) => formatWon(Math.abs(n)) || `${Math.abs(n)}원`;
  const diffTxt = diff < 0 ? `이전 대비 ▼ ${won(diff)} 하락` : diff > 0 ? `이전 대비 ▲ ${won(diff)} 상승` : "이전과 같은 가격";
  const aboveLow = cur - lowest;
  let primary, secondary;
  if (isLowest) {
    primary = `${period} 중 최저가`;
    secondary = diff < 0 ? diffTxt : (diff === 0 ? "이전과 같은 가격" : "");
  } else if (diff < 0) {
    primary = diffTxt;
    secondary = `${period} 최저가보다 ${won(aboveLow)} 높아요`;
  } else if (diff > 0) {
    primary = diffTxt;
    secondary = `${period} 최저가보다 ${won(aboveLow)} 높아요`;
  } else {
    primary = `${period} 변동 없음`;
    secondary = `${period} 최저가보다 ${won(aboveLow)} 높아요`;
  }
  return { ...base, state: "history", days, spanDays, weeks, current: cur, lowest, highest, prev, diff, isLowest, primary, secondary, label: primary, diffTxt };
}

/** v4.5: a cached entry written under an older guard is re-checked on read — if its title is an
 * accessory/other-brand listing by today's rules, ignore the cache so the next lookup heals it. */
function cachedEntryValid(name, e) {
  if (!e || !e.configured || e.error) return true;
  const guardQ = String(name || "").toLowerCase();
  if (e.mall) for (const w of USED_MALL_WORDS) if (String(e.mall).toLowerCase().includes(w) && !guardQ.includes(w)) return false;
  if (e.mall && (isPlanBait(String(e.mall), guardQ) || String(e.mall).includes("안내"))) return false;
  if (e.title && isPlanBait(String(e.title).toLowerCase(), guardQ)) return false;
  if (e.matched && e.amount !== null && e.amount !== undefined && Number(e.amount) < 500) return false;
  if (e.matched) return !!e.title && offerTitleMatches(e.title, name);
  if (e.imageOnly && e.imageSource && e.imageSource.title) return offerTitleMatches(e.imageSource.title, name);
  return true;
}

/**
 * v4.2 — cache-only peek (never calls Serper): isolate memory → Cache API + KV (parallel).
 * Used by SSR so HTML is never blocked by an external API call.
 */
export async function peekPrice(env, rawName) {
  const name = cleanQuery(rawName);
  if (!name) return null;
  if (isBrandName(name)) return brandPrice(name, env);
  if (!priceConfigured(env)) return null;
  const m = memGet(name);
  if (m && cachedEntryValid(name, m)) return { ...m, cached: true, cacheSource: "mem" };
  // v4.5: Cache API and KV in parallel — halves SSR peek latency so more cached photos land in the
  // first HTML paint inside the SSR budget.
  const [apiHit, kvHit] = await Promise.all([cacheGet(name), kvGet(env, name)]);
  const hit = (apiHit && cachedEntryValid(name, apiHit)) ? apiHit : (kvHit && cachedEntryValid(name, kvHit)) ? kvHit : null;
  if (hit) { memSet(name, hit, hit.cacheTtlSeconds || PRICE_NOT_FOUND_TTL); return { ...hit, cached: true, cacheSource: hit === apiHit ? "cache-api" : "kv" }; }
  return null;
}

/**
 * v4.2 — peek a batch of names with a time budget. Returns { prices, missing }.
 * `missing` lists the names that need client-side /api/price hydration (never awaited in SSR).
 */
export async function peekPrices(env, names, opts = {}) {
  const out = {};
  const uniq = [...new Set((names || []).map((n) => String(n || "").trim()).filter(Boolean))].slice(0, opts.limit || 40);
  if (!uniq.length) return { prices: out, missing: [] };
  if (!priceConfigured(env)) {
    // API key absent → client hydration could not do better; keep honest compare slots without hydration.
    return { prices: out, missing: [] };
  }
  const settled = new Set();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 250;
  let timer = null;
  const tasks = uniq.map(async (n) => {
    try {
      const v = await peekPrice(env, n);
      if (v) out[n] = v;
    } catch { /* treat as miss */ }
    settled.add(n);
  });
  await Promise.race([
    Promise.all(tasks),
    new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); }),
  ]);
  clearTimeout(timer);
  // Brand names never need hydration (no price lookup by design).
  const missing = uniq.filter((n) => !out[n] && !isBrandName(n));
  return { prices: out, missing };
}

/** v4.2 — memory-aware lookup for /api/price: mem → lookupPrice (Cache API/KV/Serper) → mem. */
export async function lookupPriceFast(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return lookupPrice(env, rawName, opts);
  if (!opts.noCache) {
    const m = memGet(name);
    if (m && cachedEntryValid(name, m)) return { ...m, cached: true, cacheSource: "mem" };
  }
  const res = await lookupPrice(env, rawName, opts);
  if (res && res.configured && !res.error) memSet(name, res, res.cacheTtlSeconds || (res.matched ? PRICE_TTL : PRICE_NOT_FOUND_TTL));
  return res;
}

/** One Serper Google Shopping POST. Never throws; returns { ok:true, data } or an honest error object. */
async function serperShopping(apiKey, q, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(SERPER_ENDPOINT, {
      method: "POST",
      headers: { "X-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ q, gl: "kr", hl: "ko", num: 10 }),
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = !!(e && (e.name === "AbortError" || controller.signal.aborted));
    return {
      ok: false, error: aborted ? "timeout" : "network", retryable: true,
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
    return { ok: false, error: `HTTP ${res.status}`, httpStatus: res.status, retryable: res.status === 429 || res.status >= 500, note };
  }
  let data = null;
  try { data = await res.json(); } catch { /* handled below */ }
  if (!data || !Array.isArray(data.shopping)) {
    return { ok: false, error: "parse", note: "Serper.dev Google Shopping 응답을 해석하지 못해 가격 비교 링크로 표시해요." };
  }
  return { ok: true, data };
}

/**
 * Look up the lowest Google Shopping (Serper.dev) price for a product name.
 * 72h Cache API + KV cache. Never throws; falls back to compare links on any failure.
 * v4.5: stricter brand-conflict guard kept, Korean↔English spelling aliases added, one simplified
 * fallback query on a miss, and a photo-only result (imageOnly:true, no price) when only the
 * thumbnail of the exact same product is available.
 */
export async function lookupPrice(env, rawName, opts = {}) {
  const name = cleanQuery(rawName);
  if (!name) return fallbackPrice("", env, { note: "가격을 조회할 상품명이 비어 있어요." });
  // Pure brand name → never spend a Serper credit on a single “lowest price”.
  if (isBrandName(name)) return brandPrice(name, env);
  if (!priceConfigured(env)) return fallbackPrice(name, env);

  if (!opts.noCache) {
    const [kvHit, apiHit] = await Promise.all([kvGet(env, name), cacheGet(name)]);
    const cand = kvHit || apiHit;
    const hit = cand && cachedEntryValid(name, cand) ? cand : null;
    if (hit) return { ...hit, cached: true, cacheSource: kvHit ? "kv" : "cache-api" };
  }

  const apiKey = String(env.SERPER_API_KEY).trim();
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : SERPER_TIMEOUT_MS;
  const first = await serperShopping(apiKey, name, timeoutMs);
  if (!first.ok) {
    const out = { ...fallbackPrice(name, env), error: first.error, retryable: !!first.retryable, note: first.note, serperCalls: 1 };
    if (first.httpStatus) out.httpStatus = first.httpStatus;
    return out;
  }

  const primaryItems = first.data.shopping;
  let offers = pickBestOffers(primaryItems, name);
  let usedQuery = name;
  let usedItems = primaryItems;
  let extraItems = [];
  let fallbackInfo = null;
  let serperCalls = 1;

  if (!offers.length) {
    // One simplified second query (bracket notes / generic suffix words removed → 1 extra credit).
    fallbackInfo = fallbackShoppingQuery(name);
    if (fallbackInfo) {
      serperCalls++;
      const second = await serperShopping(apiKey, fallbackInfo.query, timeoutMs);
      if (second.ok) {
        extraItems = second.data.shopping;
        const o2 = pickBestOffers(extraItems, fallbackInfo.query, { guardQuery: name, requiredDigits: fallbackInfo.requiredDigits });
        if (o2.length) { offers = o2; usedQuery = fallbackInfo.query; usedItems = extraItems; }
      }
    }
  }

  if (offers.length) {
    const best = offers[0];
    const alternates = pickAlternateSellers(offers, 3).map(publicOffer);
    // v4.8: record today's lowest-price snapshot in the free KV history (no-op without KV / same day).
    // The cached object itself stays history-free — history is attached fresh on every read instead.
    const imgOffer = best.image ? best : (offers.find((o) => o.image) || null);
    const image = imgOffer ? imgOffer.image : null;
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
      resultCount: usedItems.length, fetchedAt: new Date().toISOString(), note: null,
      cacheTtlSeconds: PRICE_TTL,
      usedQuery, imageOnly: false, serperCalls,
      imageSource: image && imgOffer ? { mall: imgOffer.mall, title: imgOffer.title, link: imgOffer.link || null } : null,
    };
    await writeCache(env, name, out, PRICE_TTL);
    // Returned object carries the history; the cached copy above stays history-free (attached fresh on read).
    try { out.history = await recordPriceHistory(env, name, out); } catch { out.history = []; }
    return out;
  }

  // No price passed the strict guard → still fill the photo from an exact same-product thumbnail.
  // Never invents a price; cached 72h so the same query is not paid for again.
  let img = pickProductImage(primaryItems, name);
  let imgUsedQuery = name;
  if (!img && extraItems.length && fallbackInfo) {
    img = pickProductImage(extraItems, fallbackInfo.query, { guardQuery: name, requiredDigits: fallbackInfo.requiredDigits });
    if (img) imgUsedQuery = fallbackInfo.query;
  }
  if (img) {
    const out = {
      ...fallbackPrice(name, env),
      configured: true, matched: false,
      source: PRICE_SOURCE_LABEL, cacheTtlSeconds: PRICE_TTL,
      fetchedAt: new Date().toISOString(), resultCount: primaryItems.length + extraItems.length,
      image: img.image, imageOnly: true, usedQuery: imgUsedQuery, serperCalls,
      imageSource: { mall: img.mall, title: img.title, link: img.link || null },
      note: "가격은 일치하는 상품을 찾지 못했지만, 같은 제품의 상품 사진만 Google Shopping에서 가져왔어요. 가격은 비교 링크에서 확인하세요.",
    };
    await writeCache(env, name, out, PRICE_TTL);
    return out;
  }

  const fb = {
    ...fallbackPrice(name, env),
    source: PRICE_SOURCE_LABEL, cacheTtlSeconds: PRICE_NOT_FOUND_TTL,
    fetchedAt: new Date().toISOString(), resultCount: primaryItems.length + extraItems.length,
    imageOnly: false, imageSource: null, usedQuery: null, serperCalls,
  };
  await writeCache(env, name, fb, PRICE_NOT_FOUND_TTL);
  return fb;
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
