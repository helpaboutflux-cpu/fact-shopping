// Snapshot lookups, strict query matching, safe URL parsing, ranking helpers for 팩트쇼핑.
import { SITE, SORTS, GROUP_LABEL } from "./config.js";
import { isBrandEntry, isBrandName } from "./brands.js";
import { parseYouTubeUrl, parseNaverBlogUrl, cleanLinkTitle } from "./linkurl.js";
export { cleanLinkTitle };

export { isBrandEntry, isBrandName };

export function norm(s) {
  return String(s || "").normalize("NFKC").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, "");
}

// v5.3: 한영 별칭 정규화 — ‘갤럭시 워치 9’처럼 한국어로 쓴 질의가 ‘Samsung Galaxy Watch9’ 제품명과
// 같은 표준형으로 비교되도록 브랜드·모델 단어를 영문 제품명 쪽으로 맞춘다.
// (제조사 접두어 생략은 아래 matchSnapshot 의 브랜드 접두어 허용 로직과 함께 동작한다.)
export const ALIAS_MAP = [
  ["갤럭시워치", "galaxywatch"], ["갤럭시버즈", "galaxybuds"], ["갤럭시탭", "galaxytab"], ["애플워치", "applewatch"], ["갤럭시북", "galaxybook"],
  ["에어팟", "airpods"], ["아이폰", "iphone"], ["아이패드", "ipad"], ["맥북", "macbook"], ["애플펜슬", "applepencil"],
  ["갤럭시", "galaxy"], ["삼성전자", "samsung"], ["삼성", "samsung"], ["애플", "apple"], ["프로맥스", "promax"],
  ["소니", "sony"], ["캐논", "canon"], ["니콘", "nikon"], ["다이슨", "dyson"], ["보스", "bose"], ["샤오미", "xiaomi"], ["레드미", "redmi"], ["포코", "poco"],
  ["구글", "google"], ["픽셀", "pixel"], ["나이키", "nike"], ["아디다스", "adidas"], ["로지텍", "logitech"], ["앤커", "anker"], ["필립스", "philips"], ["레노버", "lenovo"], ["에이수스", "asus"], ["엘지", "lg"],
  ["이케아", "ikea"], ["레고", "lego"], ["하기스", "huggies"], ["스타벅스", "starbucks"], ["지샥", "gshock"], ["뉴발란스", "newbalance"], ["언더아머", "underarmour"], ["컨버스", "converse"],
];
// 짧은 모델 단어는 낱말 경계에서만 바꾼다 — ‘에어프라이어’ 속 ‘에어’, ‘프로젝터’ 속 ‘프로’를 건드리지 않도록.
export const ALIAS_WORDS = [
  ["워치", "watch"], ["버즈", "buds"], ["탭", "tab"], ["울트라", "ultra"], ["프로", "pro"], ["맥스", "max"], ["플러스", "plus"], ["미니", "mini"],
  ["에어", "air"], ["라이트", "lite"], ["폴드", "fold"], ["플립", "flip"], ["노트", "note"], ["에디션", "edition"],
];

/** 한영 별칭을 영문 제품명 표기로 바꾼 비교용 문자열(공백 유지). */
export function aliasFold(s) {
  let t = String(s || "").normalize("NFKC").toLowerCase();
  for (const [ko, en] of ALIAS_MAP) {
    if (t.indexOf(ko) === -1) continue;
    t = t.split(ko).join(" " + en + " ");
  }
  for (const [ko, en] of ALIAS_WORDS) {
    if (t.indexOf(ko) === -1) continue;
    t = t.replace(new RegExp("(?<![\\uac00-\\ud7a3])" + ko + "(?![\\uac00-\\ud7a3])", "g"), " " + en + " ");
  }
  return t;
}

/** 한영 별칭까지 반영한 정규화 (norm(aliasFold(s))). */
export function aliasNorm(s) {
  return norm(aliasFold(s));
}

export function tokens(s) {
  return String(s || "").normalize("NFKC").toLowerCase()
    .split(/[\s,/+|·()[\]{}<>"'~!?:;.,\-_=&#%]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 || /^\d+$/.test(t));
}

const SITE_TAILS = [
  /\s*[-|:]\s*쿠팡!?.*$/i, /\s*[-|:]\s*네이버\s*쇼핑.*$/i, /\s*[-|:]\s*네이버\s*지도.*$/i,
  /\s*[-|:]\s*카카오맵.*$/i, /\s*[-|:]\s*네이버.*$/i, /\s*[-|:]\s*쿠팡(\.com)?.*$/i,
  /\s*:\s*네이버\s*쇼핑.*$/i, /\s*:\s*네이버\s*지도.*$/i, /\s*[-|]\s*다나와.*$/i,
  /\s*[-|]\s*G마켓.*$/i, /\s*[-|]\s*11번가.*$/i, /\s*[-|:]\s*스마트스토어.*$/i,
  /\s*[-|:]\s*SSG\.?COM.*$/i, /\s*[-|:]\s*올리브영.*$/i, /\s*[-|:]\s*무신사.*$/i,
  /\s*[-|:]\s*마켓컬리.*$/i, /\s*[-|:]\s*롯데온.*$/i, /\s*[-|:]\s*위메프.*$/i, /\s*[-|:]\s*티몬.*$/i,
];
const NOISE = [
  /\[[^\]]{0,30}\]/g, /무료배송/g, /로켓배송/g, /로켓직구/g, /특가/g, /세일/g, /할인/g, /최저가/g,
  /정품/g, /당일배송/g, /새벽배송/g, /리뷰\s*\d+/g, /\d+%\s*할인/g, /N\s*Pay/g, /N\s*포인트/g,
];

export function cleanQuery(raw) {
  let s = String(raw || "").replace(/[\u0000-\u001f\u007f]/g, " ").normalize("NFKC");
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  s = s.replace(/\s+/g, " ").trim();
  for (const re of NOISE) s = s.replace(re, " ");
  s = s.replace(/\s+/g, " ").trim();
  for (const re of SITE_TAILS) s = s.replace(re, "");
  s = s.replace(/[\"'“”‘’]+/g, "").trim();
  if (s.length > 90) s = s.slice(0, 90).trim();
  return s;
}

export function looksLikeUrl(s) {
  const t = String(s || "").trim();
  return /^https?:\/\//i.test(t) || /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|co\.kr|net|kr|shop|store|me|be)(\/|\?|$)/i.test(t);
}

// ---------- URL parsing (never turn a seller slug or numeric id into a product name) ----------

// Tracking / affiliate parameters removed before we keep or fetch a URL.
const TRACKING_PATTERNS = [
  /^utm_/i, /^napm$/i, /^ct$/i, /^nl-[a-z0-9_-]+$/i, /^n_[a-z0-9_]+$/i, /^fbclid$/i, /^gclid$/i, /^gbraid$/i,
  /^wbraid$/i, /^yclid$/i, /^msclkid$/i, /^twclid$/i, /^igshid$/i, /^spm$/i, /^srsltid$/i, /^mc_[a-z0-9_]+$/i,
  /^ref$/i, /^referer$/i, /^referrer$/i, /^tr$/i, /^src$/i, /^from$/i, /^frm$/i, /^channel$/i, /^aff(?:iliate)?\w*$/i,
  /^_ga.*$/i, /^gad_source$/i, /^share\w*$/i, /^sns\w*$/i, /^partner$/i, /^clickid$/i, /^cid$/i, /^icid$/i,
];

// Only these shopping / map hosts are fetched for og:title (anything else is refused — no SSRF, no guessing).
const SHOP_HOST_PATTERNS = [
  /^(?:m\.)?smartstore\.naver\.com$/, /^(?:m\.)?brand\.naver\.com$/, /^(?:search\.)?shopping\.naver\.com$/,
  /^(?:www\.|m\.|rp\.m\.)?coupang\.com$/, /^(?:www\.|m\.)?11st\.co\.kr$/, /^(?:www\.|item\.|browse\.)?gmarket\.co\.kr$/,
  /^(?:www\.)?auction\.kr$/, /^(?:www\.|emart\.)?ssg\.com$/, /^(?:www\.)?kurly\.com$/, /^(?:www\.|m\.)?musinsa\.com$/,
  /^(?:www\.)?oliveyoung\.co\.kr$/, /^(?:www\.|prod\.)?danawa\.com$/, /^(?:www\.)?lotteon\.com$/,
  /^(?:www\.)?wemakeprice\.com$/, /^(?:www\.)?tmon\.co\.kr$/, /^(?:www\.)?akmall\.com$/, /^(?:www\.)?cjonstyle\.com$/,
  /^(?:www\.)?able-on\.com$/,
];
const MAP_HOST_PATTERNS = [/^(?:m\.)?map\.naver\.com$/, /^(?:www\.)?map\.kakao\.com$/, /^place\.map\.kakao\.com$/];
// v5.4: 유튜브 · 네이버 블로그 (허용 호스트만 — 내부 IP·다른 호스트는 절대 fetch 하지 않음)
const YOUTUBE_HOST_PATTERNS = [/^(?:www\.|m\.)?youtube\.com$/, /^youtu\.be$/];
const BLOG_HOST_PATTERNS = [/^(?:m\.)?blog\.naver\.com$/, /^blog\.me$/];

const QUERY_PARAMS = ["query", "q", "search", "keyword", "kw", "search_query", "queryText", "searchKeyword"];

export function hostKind(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (!h) return null;
  if (SHOP_HOST_PATTERNS.some((re) => re.test(h))) return "shop";
  if (MAP_HOST_PATTERNS.some((re) => re.test(h))) return "map";
  if (YOUTUBE_HOST_PATTERNS.some((re) => re.test(h))) return "youtube";
  if (BLOG_HOST_PATTERNS.some((re) => re.test(h))) return "blog";
  return null;
}

export function cleanUrl(u) {
  const x = new URL(u.toString());
  const keep = new URLSearchParams();
  for (const [k, v] of x.searchParams) {
    if (TRACKING_PATTERNS.some((re) => re.test(k))) continue;
    keep.append(k, v);
  }
  x.search = keep.toString();
  x.hash = "";
  return x.toString();
}

function decodeSeg(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

// Pull a search query or a fetchable product URL out of a pasted link.
export function extractFromUrl(input) {
  let raw = String(input || "").trim();
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  let u;
  try { u = new URL(raw); } catch { return { query: "", host: "", url: raw, cleanUrl: "", needsFetch: false, allowed: false, reason: "invalid" }; }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const clean = cleanUrl(u);
  const kind = hostKind(u.hostname.toLowerCase());
  // 0) v5.4: 유튜브 · 네이버 블로그 링크 — 영상/포스팅 제목을 무료 API(oEmbed·og:title)로 읽어 제품을 찾습니다.
  //    (계정정보·명시 포트가 있거나 영상/글 주소가 아니면 allowed:false — 아무것도 fetch 하지 않음)
  if (kind === "youtube") {
    const yt = parseYouTubeUrl(u.toString());
    if (!yt) return { query: "", host, url: raw, cleanUrl: clean, needsFetch: false, allowed: false, reason: "unsupported", service: "youtube" };
    return {
      query: "", host, url: raw, cleanUrl: yt.canonicalUrl, needsFetch: true, allowed: true, reason: "youtube",
      service: "youtube", videoId: yt.videoId, videoKind: yt.videoKind, fetchUrl: yt.canonicalUrl, oembedUrl: yt.oembedUrl,
    };
  }
  if (kind === "blog") {
    const bg = parseNaverBlogUrl(u.toString());
    if (!bg) return { query: "", host, url: raw, cleanUrl: clean, needsFetch: false, allowed: false, reason: "unsupported", service: "blog" };
    return {
      query: "", host, url: raw, cleanUrl: bg.canonicalUrl, needsFetch: true, allowed: true, reason: "naver-blog",
      service: "blog", blogId: bg.blogId, logNo: bg.logNo, fetchUrl: bg.fetchUrl,
    };
  }
  // 1) Search-result URLs carry the search query in a parameter.
  for (const k of QUERY_PARAMS) {
    const v = u.searchParams.get(k);
    if (v && v.trim().length >= 2) {
      return { query: cleanQuery(v), host, url: raw, cleanUrl: clean, needsFetch: false, allowed: true, reason: "query-param" };
    }
  }
  // 2) Map links: a /search/<place> path is a readable place name.
  if (kind === "map") {
    const segs = u.pathname.split("/").map(decodeSeg).filter(Boolean);
    for (let i = 0; i < segs.length; i++) {
      if (/^(search|검색)$/i.test(segs[i]) && segs[i + 1] && !/^\d+$/.test(segs[i + 1])) {
        const cand = segs.slice(i + 1).join(" ").replace(/\s+/g, " ").trim();
        if (cand.length >= 2) {
          return { query: cleanQuery(cand), host, url: raw, cleanUrl: clean, needsFetch: false, allowed: true, reason: "map-search" };
        }
      }
    }
    return { query: "", host, url: raw, cleanUrl: clean, needsFetch: true, allowed: true, reason: "map" };
  }
  // 3) Shopping-mall links (smartstore/{seller}/products/{id}, coupang/vp/products/{id}, …):
  //    NEVER use the seller slug or numeric id as a product name. The Worker fetches og:title instead.
  if (kind === "shop") {
    return { query: "", host, url: raw, cleanUrl: clean, needsFetch: true, allowed: true, reason: "product-detail" };
  }
  // 4) Any other host: do not fetch and do not guess a name from the path.
  return { query: "", host, url: raw, cleanUrl: clean, needsFetch: false, allowed: false, reason: "host" };
}

// Resolve user input (name or URL) to { query, url, host, … }.
export function resolveInput(input) {
  const s = String(input || "").trim();
  if (!s) return { query: "", host: "", url: "", cleanUrl: "", fromUrl: false, needsFetch: false, allowed: false, reason: "empty" };
  if (looksLikeUrl(s)) {
    const r = extractFromUrl(s);
    return { ...r, fromUrl: true };
  }
  return { query: cleanQuery(s), host: "", url: "", cleanUrl: "", fromUrl: false, needsFetch: false, allowed: false, reason: "text" };
}

// ---------- snapshot lookups ----------

// v4.2: snapshot.json(3.19MB, 983개 제품)을 요청마다 filter/sort/map 하지 않도록
// 모듈 최초 1회만 파싱·인덱싱한다(WeakMap keyed by snapshot object).
const _IDX = new WeakMap();

export function snapshotIndex(snap) {
  let ix = _IDX.get(snap);
  if (ix) return ix;
  const items = Object.values((snap && snap.items) || {});
  const products = items.filter((it) => it && it.kind === "product");
  const realProducts = products.filter((it) => !isBrandEntry(it));
  const byCategory = new Map();
  const byCategoryReal = new Map();
  const byGroup = new Map();
  const byGroupReal = new Map();
  for (const it of products) {
    const k = it.category && it.category.key;
    if (k) {
      let a = byCategory.get(k); if (!a) { a = []; byCategory.set(k, a); } a.push(it);
    }
    if (it.group) { let g = byGroup.get(it.group); if (!g) { g = []; byGroup.set(it.group, g); } g.push(it); }
  }
  for (const it of realProducts) {
    const k = it.category && it.category.key;
    if (k) {
      let a = byCategoryReal.get(k); if (!a) { a = []; byCategoryReal.set(k, a); } a.push(it);
    }
    if (it.group) { let g = byGroupReal.get(it.group); if (!g) { g = []; byGroupReal.set(it.group, g); } g.push(it); }
  }
  ix = {
    items, products, realProducts, byCategory, byCategoryReal, byGroup, byGroupReal,
    sortedAll: null, sortedAllReal: null,
    sortCache: new Map(),     // `${tabId}|${sortId}` → sorted array (all products)
    rankCache: new Map(),     // tabId → { tab, items, total }
    realRankCache: new Map(), // tabId → { tab, items, total, realOnly }
    tabs: null,
    duelCache: new Map(),
    matchCache: new Map(),
    pre: new Map(),           // slug → precomputed match metadata
  };
  _IDX.set(snap, ix);
  return ix;
}

export function itemsList(snap) {
  return snapshotIndex(snap).items;
}

export function getItem(snap, slug) {
  return (snap.items || {})[slug] || null;
}

export function groupsOf(snap) {
  return ((snap.meta && snap.meta.groups) || []).filter((g) => (g.items || []).length);
}

/** 실제 개별 제품만 (순수 브랜드명 항목 제외). */
export function realProductItems(snap) {
  return snapshotIndex(snap).realProducts;
}

// Accessory / used modifiers: a query for a phone case must never map to the phone itself.
export const GUARD_WORDS = /(케이스|필름|강화유리|거치대|커버|파우치|호환|악세서리|액세서리|부품|리퍼비시|리퍼|중고|중고품|전시품|반품|리필|스트랩|충전기|케이블|어댑터|보호필름)/;

export function queryHasUnguardedModifier(query, name) {
  return GUARD_WORDS.test(String(query || "")) && !GUARD_WORDS.test(String(name || ""));
}

// Spec / color / generic tokens that do not change which product a query names.
const SPEC_TOKEN = /^(?:\d+(?:gb|tb|g|kg|mg|ml|l|mm|cm|m|w|kw|mah|v|hz|인치|세대|차|개|매|입|팩|개입|세트|p|장|롤|매입)|5g|lte|4g|wifi|wi-fi|블루투스|자급제|정품|국내|국내정품|병행|병행수입|색상|컬러|옵션|선택|단품|기획|세트|리미티드|에디션|신형|최신|2024|2025|2026|2027|블랙|화이트|실버|그레이|핑크|블루|네이비|베이지|카키|브라운|레드|옐로우|골드|퍼플|그린|민트|아이보리|로즈|코랄)$/i;

// Model modifiers change which product a name refers to: "갤럭시 S26" is not "갤럭시 S26 울트라".
const MODEL_MODIFIER = /^(?:울트라|ultra|프로|pro|맥스|max|프로맥스|promax|플러스|plus|미니|mini|에어|air|라이트|lite|se|fe|플립|flip|폴드|fold|노트|note|슬림|slim|에디션|edition)$/i;

// Brand lexicon: a query that names one brand must NEVER resolve to another brand's product.
// ("샤오미 18 프로맥스" must not jump to "애플 아이폰 18 프로 맥스"; "LG 갤럭시 S26" must not jump to 삼성.)
export const BRAND_GROUPS = [
  { key: "apple", words: ["애플", "아이폰", "iphone", "아이패드", "ipad", "애플워치", "에어팟", "airpods", "맥북", "macbook", "apple"] },
  { key: "samsung", words: ["삼성", "삼성전자", "갤럭시", "galaxy", "samsung", "갤럭시워치", "갤럭시버즈", "비스포크"] },
  { key: "xiaomi", words: ["샤오미", "xiaomi", "레드미", "redmi", "포코", "poco"] },
  { key: "lg", words: ["lg", "엘지"] },
  { key: "google", words: ["구글", "google", "픽셀", "pixel"] },
  { key: "sony", words: ["소니", "sony", "플레이스테이션", "playstation"] },
  { key: "dyson", words: ["다이슨", "dyson"] },
  { key: "nike", words: ["나이키", "nike"] },
  { key: "adidas", words: ["아디다스", "adidas"] },
  { key: "oppo", words: ["오포", "oppo"] },
  { key: "vivo", words: ["비보", "vivo"] },
  { key: "huawei", words: ["화웨이", "huawei"] },
  { key: "oneplus", words: ["원플러스", "oneplus"] },
  { key: "motorola", words: ["모토로라", "motorola"] },
  { key: "lenovo", words: ["레노버", "lenovo"] },
  { key: "asus", words: ["에이수스", "asus"] },
  { key: "msi", words: ["msi"] },
  { key: "dell", words: ["dell"] },
  { key: "hp", words: ["hp"] },
  { key: "bose", words: ["bose"] },
  { key: "jbl", words: ["jbl"] },
  { key: "anker", words: ["앤커", "anker"] },
  { key: "dji", words: ["dji"] },
];

const BRAND_WORD_NORMS = new Set(BRAND_GROUPS.flatMap((g) => g.words.map((w) => norm(w))).filter(Boolean));

/** Which brand groups a piece of text mentions (Korean · English · romanized). */
export function brandKeys(text) {
  const t = String(text || "").normalize("NFKC").toLowerCase();
  const toks = tokens(t).map(norm).filter(Boolean);
  const keys = new Set();
  if (!toks.length) return keys;
  for (const g of BRAND_GROUPS) {
    for (const w of g.words) {
      const nw = norm(w);
      if (!nw) continue;
      const hit = toks.some((tk) => {
        if (tk === nw) return true;
        if (!tk.startsWith(nw)) return false;
        // Only glued model suffixes count: 샤오미18프로맥스 · 갤럭시s26 · iphone18promax (not 보스턴 / 애플리케이션).
        const rest = tk.slice(nw.length);
        return /^[0-9a-z]/.test(rest);
      });
      if (hit) { keys.add(g.key); break; }
    }
  }
  return keys;
}

/** True when both texts name brands and those brand sets differ (e.g. 샤오미 vs 애플; LG+갤럭시 vs 갤럭시). */
export function brandConflict(a, b) {
  const ka = a instanceof Set ? a : brandKeys(a);
  const kb = b instanceof Set ? b : brandKeys(b);
  if (!ka.size || !kb.size) return false;
  if (ka.size !== kb.size) return true;
  for (const k of ka) if (!kb.has(k)) return true;
  return false;
}

function sharedBrand(a, b) {
  // Same brand set required: every brand the query names must also be on the candidate (and vice versa).
  if (a.size !== b.size) return false;
  for (const k of a) if (!b.has(k)) return false;
  return true;
}

// Leftover tokens of `text` that are not already inside `coveredNorm` must be harmless
// (size/spec/color for a longer query; spec or the candidate's own brand prefix for a longer name).
function harmlessExtraTokens(text, coveredNorm, mode) {
  for (const tk of tokens(text)) {
    const n = norm(tk);
    if (!n) continue;
    if (coveredNorm.includes(n)) continue;
    if (SPEC_TOKEN.test(tk) || SPEC_TOKEN.test(n)) continue;
    if (mode === "name" && BRAND_WORD_NORMS.has(n)) continue; // "삼성 갤럭시 S26 울트라" ⊃ "갤럭시 S26 울트라"
    return false;
  }
  return true;
}

// A snapshot match is only trusted for redirect / fallback when it clears this bar.
export const MATCH_USABLE_SCORE = 0.8;

// Precomputed per-item metadata for matchSnapshot/suggestItems (computed once per snapshot).
// Removes ~983 × N norm()/tokens()/brandKeys() calls from every /check?q= request.
function matchPre(ix, it) {
  let p = ix.pre.get(it.slug);
  if (p) return p;
  const primaryNames = [it.name, it.entityName, it.query].filter(Boolean);
  const aliasNames = Array.isArray(it.aliases) ? it.aliases : [];
  const allNames = [...primaryNames, ...aliasNames];
  // v5.3: 모든 이름을 한영 별칭 표준형(fold)으로도 보관 — ‘갤럭시 워치 9’ ↔ ‘Samsung Galaxy Watch9’
  const allFolded = allNames.map((nm) => aliasFold(nm));
  const allJoined = [...allNames, ...allFolded].join(" ");
  const tokenSets = [];
  for (const nm of allFolded) {
    const ntSet = new Set(tokens(nm).map(norm).filter(Boolean));
    if (ntSet.size) tokenSets.push(ntSet);
  }
  p = {
    it, primaryNames, aliasNames, allNames, allFolded, allJoined,
    primaryNorms: primaryNames.map((nm) => aliasNorm(nm)),
    aliasNorms: aliasNames.map((nm) => aliasNorm(nm)),
    allNorms: allFolded.map((nm) => norm(nm)).filter(Boolean),
    brands: brandKeys(allJoined),
    tokenSets,
    hay: norm(allNames.join(" ")),
    foldHay: norm(allFolded.join(" ")),
    lowerSlug: String(it.slug || "").toLowerCase(),
  };
  ix.pre.set(it.slug, p);
  return p;
}

// Find the snapshot item that best fits a free-text product/place name.
// Strict by design: exact names/aliases, guarded containment, or all-token coverage.
export function matchSnapshot(snap, rawQuery) {
  if (looksLikeUrl(rawQuery)) return null;
  const ix = snapshotIndex(snap);
  const memoKey = String(rawQuery == null ? "" : rawQuery);
  const cached = ix.matchCache.get(memoKey);
  if (cached !== undefined) return cached.v;
  const q = cleanQuery(rawQuery);
  const qFold = aliasFold(q);
  const nq = norm(qFold);
  if (!q || !nq) { if (ix.matchCache.size < 200) ix.matchCache.set(memoKey, { v: null }); return null; }
  // exact slug fast path
  const exactSlug = (snap.items || {})[q.toLowerCase()];
  const qt = tokens(qFold).map((raw) => ({ raw, n: norm(raw) })).filter((t) => t.n);
  const lower = q.toLowerCase();
  const qBrands = brandKeys(q);
  const qNormSet = new Set(qt.map((x) => x.n));
  let best = null;
  for (const it of ix.items) {
    let score = 0;
    let how = "";
    if (it.slug === lower) { score = 1; how = "slug"; }
    const p = matchPre(ix, it);
    if (queryHasUnguardedModifier(q, p.allJoined)) continue;
    // Brand conflict guard: "샤오미 18 프로맥스" must never match "애플 아이폰 18 프로 맥스".
    if (qBrands.size && p.brands.size && !sharedBrand(qBrands, p.brands)) continue;
    if (!score) {
      if (p.primaryNorms.some((n) => n === nq)) { score = 1; how = "name"; }
      else if (p.aliasNorms.some((n) => n === nq)) { score = 0.98; how = "alias"; }
    }
    // guarded containment of the full normalized string
    if (!score) {
      let cBest = 0;
      for (let i = 0; i < p.allNorms.length; i++) {
        const nn = p.allNorms[i];
        const short = Math.min(nn.length, nq.length);
        const long = Math.max(nn.length, nq.length);
        if (short < 4) continue;
        if (!(nn.includes(nq) || nq.includes(nn))) continue;
        const ratio = short / long;
        if (ratio < 0.6) continue;
        const ok = nq.includes(nn) ? harmlessExtraTokens(qFold, nn, "query") : harmlessExtraTokens(p.allFolded[i], nq, "name");
        if (!ok) continue;
        // 제조사 접두어만 빠진 경우(예: ‘갤럭시 워치 9’ vs ‘Samsung Galaxy Watch9’)는 더 짧은 비율도 허용한다.
        const prefixOnly = !nq.includes(nn) && harmlessExtraTokens(p.allFolded[i], nq, "name");
        const ratioBase = prefixOnly ? 0.4 : 0.6;
        if (ratio < ratioBase) continue;
        cBest = Math.max(cBest, 0.8 + Math.min(0.08, (ratio - ratioBase) * 0.25));
      }
      if (cBest) { score = cBest; how = "contain"; }
    }
    // token coverage: every distinctive query token must exist in one candidate name,
    // and the candidate must not add a model modifier the query never asked for.
    if (qt.length) {
      let tBest = 0;
      for (const ntSet of p.tokenSets) {
        let extraModifier = false;
        for (const tn of ntSet) {
          if (qNormSet.has(tn) || nq.includes(tn)) continue;
          if (MODEL_MODIFIER.test(tn)) { extraModifier = true; break; }
        }
        if (extraModifier) continue;
        let matched = 0;
        let distinctive = 0;
        let bad = false;
        for (const t of qt) {
          const isSpec = SPEC_TOKEN.test(t.raw) || SPEC_TOKEN.test(t.n);
          if (!isSpec) distinctive++;
          if (ntSet.has(t.n)) matched++;
          else if (!isSpec) { bad = true; break; }
        }
        if (bad || matched === 0 || distinctive === 0) continue;
        const ratio = matched / Math.max(1, ntSet.size);
        const base = distinctive >= 2 ? 0.8 : 0.7;
        tBest = Math.max(tBest, base + Math.min(0.08, ratio * 0.09));
      }
      if (tBest > score) { score = tBest; how = "token"; }
    }
    if (score && (!best || score > best.score)) best = { item: it, how, score: Math.min(1, Math.round(score * 1000) / 1000) };
  }
  const result = best || (exactSlug ? null : null);
  if (ix.matchCache.size < 200) ix.matchCache.set(memoKey, { v: result });
  return result;
}

// v5.4: 유튜브 · 네이버 블로그 제목에서 제품 후보 찾기.
//  - 먼저 제목 노이즈(리뷰·언박싱·광고·해시태그·괄호·기간/개수 수식 등)를 cleanLinkTitle 로 정리하고,
//  - 제목 전체가 제품명과 정확히 맞으면 matchSnapshot 결과를, 아니면
//    제품 이름의 핵심 토큰(브랜드·용량/색상 스펙 제외)이 모두 제목 안에 있는 제품을 후보로 모읍니다.
//  - 예: "에어팟 프로 3 한달 써보니, 장점7가지 단점4가지 총 정리!" → 애플 에어팟 프로 3
//  - 없는 제품은 억지로 맞추지 않습니다(후보 0개).
const GENERIC_MODEL_TOKENS = new Set([
  "pro", "max", "ultra", "plus", "mini", "air", "lite", "se", "fe", "note", "fold", "flip", "edition",
  "watch", "buds", "tab", "pad", "book", "phone", "case", "band", "box", "set",
]);

export function linkCandidates(snap, rawTitle, { limit = 5 } = {}) {
  const cleanedTitle = cleanLinkTitle(rawTitle);
  if (!cleanedTitle) return { cleanedTitle: "", candidates: [] };
  const ix = snapshotIndex(snap);
  const titleFold = aliasFold(cleanedTitle);
  const titleToks = new Set(tokens(titleFold).map(norm).filter(Boolean));
  const titleNorm = norm(titleFold);
  const titleFoldLower = titleFold.toLowerCase();
  const titleBrands = brandKeys(cleanedTitle);
  const hasTitleToken = (tk) => titleToks.has(tk) || (tk.length >= 3 && !/^\d+$/.test(tk) && titleNorm.includes(tk));
  const matched = [];
  for (const it of ix.items) {
    if (!it || it.kind !== "product" || isBrandEntry(it)) continue;
    const p = matchPre(ix, it);
    if (queryHasUnguardedModifier(cleanedTitle, p.allJoined)) continue;
    // 제목에 비교 대상 브랜드가 여러 개 있어도 되지만, 제품의 브랜드는 반드시 제목에 있어야 합니다.
    if (titleBrands.size && p.brands.size) {
      let brandOk = true;
      for (const k of p.brands) if (!titleBrands.has(k)) { brandOk = false; break; }
      if (!brandOk) continue;
    }
    let best = 0, bestHow = "", bestReq = null, bestPos = 1e9;
    for (let i = 0; i < p.allFolded.length; i++) {
      const nm = p.allFolded[i];
      const nmToks = [...new Set(tokens(nm).map(norm).filter(Boolean))];
      if (!nmToks.length) continue;
      const req = nmToks.filter((tk) => !BRAND_WORD_NORMS.has(tk) && !SPEC_TOKEN.test(tk));
      if (!req.length) continue;
      const strong = req.filter((tk) => !GENERIC_MODEL_TOKENS.has(tk));
      if (!strong.length) continue;
      let ok = true;
      for (const tk of req) if (!hasTitleToken(tk)) { ok = false; break; }
      if (!ok) continue;
      const nameNorm = norm(nm);
      const phrase = nameNorm.length >= 4 && titleNorm.includes(nameNorm);
      const ratio = req.length / Math.max(1, nmToks.length);
      const score = phrase ? 0.98 : Math.min(0.95, 0.8 + Math.min(0.1, ratio * 0.1) + (strong.some((tk) => /\d/.test(tk)) ? 0.02 : 0));
      if (score > best) {
        best = score; bestHow = phrase ? "phrase" : "tokens"; bestReq = req;
        // 제목에서 이 제품의 핵심 토큰이 가장 먼저 나오는 위치 — 비교 영상에서 언급 순서대로 정렬하기 위함
        bestPos = Math.min(...req.map((tk) => { const k = titleFoldLower.indexOf(tk); return k < 0 ? 1e9 : k; }));
      }
    }
    if (best) matched.push({ item: it, score: Math.round(best * 1000) / 1000, how: bestHow, req: bestReq, pos: bestPos });
  }
  // 더 구체적인 제품이 제목에 들어 있으면, 핵심 토큰이 그 일부(또는 같은데 점수가 더 낮은) 후보는 뺍니다
  // (예: '에어팟 프로' ⊂ '에어팟 프로 3', '다이슨 에어랩' 문구 일치 > '다이슨 에어랩 i.d' 토큰 일치).
  const specific = matched.filter((c) => !matched.some((o) => o !== c && c.req.every((tk) => o.req.includes(tk)) && (c.req.length < o.req.length || o.score > c.score)));
  const direct = matchSnapshot(snap, cleanedTitle);
  const directSlug = direct && direct.item && direct.score >= MATCH_USABLE_SCORE ? direct.item.slug : null;
  specific.sort((a, b) =>
    ((b.item.slug === directSlug) ? 1 : 0) - ((a.item.slug === directSlug) ? 1 : 0) ||
    (b.score - a.score) ||
    (a.pos - b.pos) ||
    (b.req.length - a.req.length) ||
    ((b.item.name || "").length - (a.item.name || "").length) ||
    (a.item.slug < b.item.slug ? -1 : 1));
  const seen = new Set();
  const candidates = [];
  for (const c of specific) {
    if (seen.has(c.item.slug)) continue;
    seen.add(c.item.slug);
    candidates.push({
      slug: c.item.slug, name: c.item.name, kind: c.item.kind,
      category: (c.item.category && c.item.category.name) || "",
      categoryKey: (c.item.category && c.item.category.key) || "",
      score: c.score, how: c.how,
    });
    if (candidates.length >= limit) break;
  }
  return { cleanedTitle, candidates };
}

// Given a product name that is NOT in the 983-item snapshot, guess the closest shopping category
// so the "not listed" screen can still show that category's real AI 6/6 top 1-3.
export function inferUnlistedCategory(snap, rawQuery) {
  const q = cleanQuery(rawQuery);
  if (!q) return null;
  const cats = categoriesOf(snap);
  for (const [re, key] of UNLISTED_CATEGORY_HINTS) {
    const c = cats.find((x) => x.key === key);
    if (c && re.test(q)) return c;
  }
  const sug = suggestItems(snap, q, 1)[0];
  if (sug && sug.category) {
    const c = cats.find((x) => x.key === sug.category.key);
    if (c) return c;
  }
  return null;
}

/** Category top 1-3 (real GenRank consensus) for the "not listed" screen. */
export function unlistedRecommendations(snap, rawQuery, limit = 3) {
  const category = inferUnlistedCategory(snap, rawQuery);
  if (!category) return { category: null, items: suggestItems(snap, rawQuery, limit) };
  const rk = rankItems(snap, category.key);
  return { category, items: (rk.items || []).slice(0, limit) };
}

export function suggestItems(snap, rawQuery, limit = 4) {
  const qt = tokens(cleanQuery(rawQuery)).map(norm).filter(Boolean);
  if (!qt.length) return [];
  const ix = snapshotIndex(snap);
  const scored = [];
  for (const it of ix.items) {
    const hay = matchPre(ix, it).hay;
    let s = 0;
    for (const t of qt) { if (hay.includes(t)) s += 1; else if (t.length >= 2 && hay.includes(t.slice(0, 2))) s += 0.3; }
    if (it.kind === "place" && qt.some((t) => /동|역|카페|맛집|명소|공원|해변|타워|궁/.test(t))) s += 0.4;
    if (s > 0) scored.push({ it, s });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.it);
}

// ---------- ranking helpers (all from snapshot consensus, never invented) ----------

export function productItems(snap) {
  return snapshotIndex(snap).products;
}

export function categoriesOf(snap) {
  return ((snap.meta && snap.meta.categories) || []).slice();
}

export function checkPath(slug) {
  return `/check/${encodeURIComponent(String(slug || ""))}`;
}

// keyword → category hints for products missing from the snapshot (checked in order).
const UNLISTED_CATEGORY_HINTS = [
  [/(스마트폰|휴대폰|핸드폰|아이폰|iphone|갤럭시\s?[sz]|프로\s?맥스|프로맥스|샤오미|레드미|redmi|픽셀\s?\d|플립|폴드|폴더블)/i, "products-electronics-phones"],
  [/(노트북|맥북|macbook|그램|컴퓨터|데스크탑|데스크톱|모니터|xps|씽크패드|thinkpad)/i, "products-electronics-computers"],
  [/(헤드폰|이어폰|헤드셋|에어팟|airpods|버즈|오디오|스피커|사운드바)/i, "products-electronics-audio"],
  [/(카메라|미러리스|dslr|캠코더|액션캠|삼각대)/i, "products-electronics-cameras"],
  [/(스마트워치|애플워치|갤럭시워치|워치|스마트밴드)/i, "products-electronics-wearables"],
  [/(게이밍|그래픽카드|키보드|마우스|게임패드|콘솔)/i, "products-electronics-gaming"],
  [/(공유기|와이파이\s?공유기|라우터|모뎀)/i, "products-electronics-networking"],
  [/(보조배터리|충전기|케이블|멀티탭)/i, "products-electronics-power"],
  [/(SSD|SD카드|외장하드|USB\s?메모리|메모리카드)/i, "products-electronics-storage"],
  [/(전자책|이북리더|킨들)/i, "products-electronics-ereaders"],
  [/(드론|액션캠|짐벌)/i, "products-electronics-drones"],
  [/(프로젝터|빔프로젝터|홈시어터)/i, "products-electronics-projectors"],
  [/(TV|텔레비전|모니터)/i, "products-electronics-tvs"],
  [/(커피머신|에스프레소\s?머신|캡슐커피머신)/i, "products-home-coffee-machines"],
  [/(청소기|로봇청소기|핸디청소기|무선청소기)/i, "products-home-vacuums"],
  [/(공기청정기|냉난방|가습기|제습기|에어컨)/i, "products-home-air"],
  [/(매트리스|침대)/i, "products-home-mattresses"],
  [/(소파|책상|의자|가구)/i, "products-home-furniture"],
  [/(조명|스탠드\s?램프)/i, "products-home-lighting"],
  [/(선크림|선\s?크림|썬크림|썬스틱|자외선\s?차단)/i, "products-beauty-suncare"],
  [/(세럼|앰플|에센스)/i, "products-beauty-serum"],
  [/(크림|로션|모이스처)/i, "products-beauty-moisturizer"],
  [/(토너|스킨\s?패드)/i, "products-beauty-toner"],
  [/(클렌징|클렌저|폼클렌징)/i, "products-beauty-cleansing"],
  [/(마스크팩|시트마스크)/i, "products-beauty-masks"],
  [/(립스틱|틴트|립글로스)/i, "products-beauty-lip"],
  [/(쿠션|파운데이션|컨실러|베이스\s?메이크업)/i, "products-beauty-base-makeup"],
  [/(향수|퍼퓸)/i, "products-beauty-fragrance"],
  [/(드라이기|헤어드라이어|고데기|에어랩|뷰티\s?디바이스)/i, "products-beauty-devices"],
  [/(샴푸|트리트먼트|헤어\s?토닉)/i, "products-beauty-haircare"],
  [/(비타민|영양제|유산균|오메가\s?3|루테인)/i, "products-health-vitamins"],
  [/(마사지|안마|마사지건)/i, "products-health-massage"],
  [/(신발|스니커즈|운동화|러닝화)/i, "products-fashion-shoes"],
  [/(가방|핸드백|지갑|백팩)/i, "products-fashion-bags"],
  [/(캐리어|여행가방)/i, "products-fashion-luggage"],
  [/(손목시계|시계)/i, "products-fashion-watches"],
  [/(선글라스|안경)/i, "products-fashion-eyewear"],
  [/(라면|컵라면|간편식|즉석밥)/i, "products-food-instant"],
  [/(원두|커피|캡슐)/i, "products-food-coffee"],
  [/(강아지|개사료|견사료)/i, "products-pets-dog-food"],
  [/(고양이|냥이|묘사료)/i, "products-pets-cat-food"],
  [/(캠핑|텐트|등산)/i, "products-sports-camping"],
  [/(자전거|사이클)/i, "products-sports-cycling"],
  [/(골프)/i, "products-sports-golf"],
  [/(유모차|카시트)/i, "products-baby-strollers"],
];

export function consensusKey(it) {
  const cs = it.consensus || {};
  return {
    mentioned: cs.mentioned ?? -1,
    mean: cs.meanRank ?? 99,
    catRank: (it.category && it.category.rank) ?? 999,
    score: (it.category && it.category.score) ?? 0,
  };
}

function slugCmp(a, b) {
  const x = String((a && a.slug) || "");
  const y = String((b && b.slug) || "");
  return x < y ? -1 : x > y ? 1 : 0;
}

// 인기순: 언급 수 → 평균 순위 → GenRank 카테고리 순위 → 점수
// Allocation-free (hot path: sorted 5× per /explore render — workerd free plan has a 10ms CPU budget).
export function compareByConsensus(a, b) {
  const ca = (a && a.consensus) || null, cb = (b && b.consensus) || null;
  const ma = ca ? (ca.mentioned ?? -1) : -1, mb = cb ? (cb.mentioned ?? -1) : -1;
  if (mb !== ma) return mb - ma;
  const ra = ca ? (ca.meanRank ?? 99) : 99, rb = cb ? (cb.meanRank ?? 99) : 99;
  if (ra !== rb) return ra - rb;
  const ka = a && a.category ? (a.category.rank ?? 999) : 999, kb = b && b.category ? (b.category.rank ?? 999) : 999;
  if (ka !== kb) return ka - kb;
  const sa = a && a.category ? (a.category.score ?? 0) : 0, sb = b && b.category ? (b.category.score ?? 0) : 0;
  if (sb !== sa) return sb - sa;
  return slugCmp(a, b);
}

// 합의 점수: 언급 수(0~6)와 평균 순위를 함께 본 값 (언급 수 × 10 − 평균 순위). 언급이 없으면 -999.
export function consensusScore(it) {
  const cs = (it && it.consensus) || {};
  const m = cs.mentioned ?? 0;
  if (!m || cs.meanRank === null || cs.meanRank === undefined) return -999;
  return m * 10 - cs.meanRank;
}

// AI 합의 높은 순: 합의 점수(언급 수 × 10 − 평균 순위) → 1순위 수 → 언급 수 → 평균 순위
export function compareByBestConsensus(a, b) {
  const ka = (a && a.consensus) || null, kb = (b && b.consensus) || null;
  const sa = consensusScore(a), sb = consensusScore(b);
  if (sb !== sa) return sb - sa;
  const r1a = ka ? (ka.rank1 ?? 0) : 0, r1b = kb ? (kb.rank1 ?? 0) : 0;
  if (r1b !== r1a) return r1b - r1a;
  const ma = ka ? (ka.mentioned ?? 0) : 0, mb = kb ? (kb.mentioned ?? 0) : 0;
  if (mb !== ma) return mb - ma;
  const ra = ka ? (ka.meanRank ?? 99) : 99, rb = kb ? (kb.meanRank ?? 99) : 99;
  if (ra !== rb) return ra - rb;
  return slugCmp(a, b);
}

function deltaVal(it) {
  if (it.delta === null || it.delta === undefined) return -1;
  return it.delta;
}

// 급상승순: 지난주 대비 상승 폭(delta) → 인기순
export function compareByTrending(a, b) {
  const da = deltaVal(a);
  const db = deltaVal(b);
  return (db - da) || compareByConsensus(a, b);
}

export function sortProducts(items, sortId = "popular") {
  const list = (items || []).slice();
  const id = sortId === "consensus" || sortId === "trending" ? sortId : "popular";
  if (id === "consensus") list.sort(compareByBestConsensus);
  else if (id === "trending") list.sort(compareByTrending);
  else list.sort(compareByConsensus);
  return list;
}

function sortedAll(ix) {
  if (!ix.sortedAll) ix.sortedAll = ix.products.slice().sort(compareByConsensus);
  return ix.sortedAll;
}
function sortedAllReal(ix) {
  if (!ix.sortedAllReal) ix.sortedAllReal = ix.realProducts.slice().sort(compareByConsensus);
  return ix.sortedAllReal;
}

// Rank / explore tabs: `전체` + every collected real shopping category from the snapshot (never place/platform).
export function categoryTabs(snap) {
  const ix = snapshotIndex(snap);
  if (ix.tabs) return ix.tabs;
  const cats = categoriesOf(snap);
  ix.tabs = [
    { id: "all", label: "전체", name: "전체", title: "이주의 인기 제품 순위", count: ix.products.length },
    ...cats.map((c) => ({
      id: c.key, label: c.label || c.name, name: c.name, group: c.group,
      title: `이주의 ${c.name} 순위`, count: c.count,
    })),
  ];
  return ix.tabs;
}

export function tabById(tabs, id) {
  return tabs.find((t) => t.id === id) || tabs[0];
}

export function filterItems(snap, tab) {
  const ix = snapshotIndex(snap);
  if (!tab || tab.id === "all") return sortedAll(ix).slice();
  return (ix.byCategory.get(tab.id) || []).slice().sort(compareByConsensus);
}

// Group-level filter (`group:<group id>`, e.g. group:electronics) spans every category in that GenRank group.
export function groupTab(snap, gid) {
  const id = String(gid || "");
  const name = GROUP_LABEL[id] || id;
  const ix = snapshotIndex(snap);
  const count = (ix.byGroup.get(id) || []).length;
  return { id: "group:" + id, label: name, name, group: id, title: name, count, isGroup: true };
}

// Memoised ranking: index built once per snapshot → O(1) per request after the first.
export function rankItems(snap, tabId = "all") {
  const ix = snapshotIndex(snap);
  const key = String(tabId || "all");
  const hit = ix.rankCache.get(key);
  if (hit) return hit;
  let out;
  if (key.startsWith("group:")) {
    const tab = groupTab(snap, key.slice(6));
    const all = (ix.byGroup.get(tab.group) || []).slice().sort(compareByConsensus);
    out = { tab, items: all.slice(0, 40), total: all.length };
  } else {
    const tabs = categoryTabs(snap);
    const tab = tabById(tabs, key);
    const all = tab.id === "all" ? sortedAll(ix) : (ix.byCategory.get(tab.id) || []).slice().sort(compareByConsensus);
    const limit = tab.id === "all" ? 30 : 40;
    out = { tab, items: all.slice(0, limit), total: all.length };
  }
  if (ix.rankCache.size < 300) ix.rankCache.set(key, out);
  return out;
}

/**
 * Ranking of REAL individual products only (pure brand entries excluded) — used by
 * home 순위/추천/오늘의 비교 · explore 인기 순위 4열/캐러셀/추천 · verify 실시간 인기.
 * When a category contains no individual products at all, falls back to its full list (`realOnly:false`)
 * so category tabs never go blank (brand slots are honest anyway).
 */
export function realRankItems(snap, tabId = "all", { fallback = true } = {}) {
  const ix = snapshotIndex(snap);
  const key = String(tabId || "all");
  const cacheKey = (fallback ? "r:" : "s:") + key;
  const hit = ix.realRankCache.get(cacheKey);
  if (hit) return hit;
  let out;
  if (key.startsWith("group:")) {
    const tab = groupTab(snap, key.slice(6));
    const all = (ix.byGroupReal.get(tab.group) || []).slice().sort(compareByConsensus);
    out = { tab, items: all.slice(0, 40), total: all.length, realOnly: true };
  } else {
    const tabs = categoryTabs(snap);
    const tab = tabById(tabs, key);
    const all = tab.id === "all" ? sortedAllReal(ix) : (ix.byCategoryReal.get(tab.id) || []).slice().sort(compareByConsensus);
    const limit = tab.id === "all" ? 30 : 40;
    out = { tab, items: all.slice(0, limit), total: all.length, realOnly: true };
  }
  if (!out.items.length && fallback) {
    const full = rankItems(snap, key);
    out = { ...full, realOnly: false };
  }
  if (ix.realRankCache.size < 300) ix.realRankCache.set(cacheKey, out);
  return out;
}

export const EXPLORE_PAGE_SIZE = 24;

// Sorted product list per (tab, sort) — built once per snapshot and shared by every page request.
function exploreBase(snap, tab, sortId) {
  const ix = snapshotIndex(snap);
  const sid = sortId === "consensus" || sortId === "trending" ? sortId : "popular";
  const key = `${tab.id}|${sid}`;
  const hit = ix.sortCache.get(key);
  if (hit) return hit;
  let base;
  if (tab.id === "all") base = ix.products;
  else if (tab.isGroup) base = ix.byGroup.get(tab.group) || [];
  else base = ix.byCategory.get(tab.id) || [];
  const cmp = sid === "consensus" ? compareByBestConsensus : sid === "trending" ? compareByTrending : compareByConsensus;
  // v4.5 shopping-mall catalog: real individual products first, pure brand entries after.
  // Brand entries stay in the catalog (same total + pagination, brand slot on their card) but no
  // longer displace photo-bearing products on the first shopping rows; search still finds them.
  const real = [];
  const brand = [];
  for (const it of base) (isBrandEntry(it) ? brand : real).push(it);
  const arr = [...real.sort(cmp), ...brand.sort(cmp)];
  if (ix.sortCache.size < 400) ix.sortCache.set(key, arr);
  return arr;
}

export function exploreItems(snap, tabId = "all", sortId = "popular", page = 1, q = "") {
  const idStr = String(tabId || "");
  const sort = SORTS.find((s) => s.id === sortId) || SORTS[0];
  let tab;
  if (idStr.startsWith("group:")) tab = groupTab(snap, idStr.slice(6));
  else tab = tabById(categoryTabs(snap), tabId);
  let all = exploreBase(snap, tab, sort.id);
  const query = cleanQuery(q || "");
  if (query) {
    const qt = tokens(query).map(norm).filter(Boolean);
    if (qt.length) {
      const ix = snapshotIndex(snap);
      all = all.filter((it) => {
        const hay = matchPre(ix, it).hay;
        return qt.every((t) => hay.includes(t));
      });
    } else {
      // v4.8 fix: a query with no indexable token (punctuation / jamo-only like "!!!" · "ㅁㄴㅇㄹ")
      // used to skip the filter and report the whole 983-product catalog as its search results → now 0.
      all = [];
    }
  }
  const total = all.length;
  const pages = Math.max(1, Math.ceil(total / EXPLORE_PAGE_SIZE));
  const p = Math.min(Math.max(1, Number(page) || 1), pages);
  const items = all.slice((p - 1) * EXPLORE_PAGE_SIZE, p * EXPLORE_PAGE_SIZE);
  return { tab, sort, sortId: sort.id, items, total, page: p, pages, pageSize: EXPLORE_PAGE_SIZE, q: query };
}

/** One-line recommendation reason derived ONLY from the real 4-week snapshot trend / category rank. */
export function recoBasis(item) {
  if (!item) return "";
  const t = (item.trend || []).filter((x) => x && Number.isFinite(Number(x.rank)) && Number(x.rank) > 0).slice(-4);
  const n = t.length;
  if (n >= 2) {
    const ranks = t.map((x) => Number(x.rank));
    const first = ranks[0];
    const last = ranks[n - 1];
    const best = Math.min(...ranks);
    if (ranks.every((r) => r === 1)) return `최근 ${n}주 연속 1위예요`;
    if (ranks.every((r) => r === first)) return `최근 ${n}주 내내 ${first}위예요`;
    if (last === 1) return `최근 ${n}주 사이 1위에 올랐어요`;
    if (last === best) return `최근 ${n}주 최고 ${best}위예요`;
    if (last < first) return `최근 ${n}주 ${first}위 → ${last}위로 올랐어요`;
    if (last > first) return `최근 ${n}주 ${first}위 → ${last}위예요`;
    const mean = Math.round((ranks.reduce((a, b) => a + b, 0) / n) * 10) / 10;
    return `최근 ${n}주 평균 ${mean}위예요`;
  }
  if (item.category && item.category.rank) return `${item.category.name} ${item.category.rank}위예요`;
  return item.category && item.category.name ? `${item.category.name} 추천 제품이에요` : "";
}

// Same-category, snapshot-measured matchups for “오늘의 대결 / 오늘의 비교” — real shopping products only.
export const DUELS = [
  ["coupang", "musinsa"],
  ["kurly", "baemin"],
  ["airpods-pro-3", "sony-wh-1000xm6"],
  ["seoul-forest", "n-seoul-tower"],
  ["galaxy-s26-ultra", "iphone-18-pro-max"],
  ["dyson-v15", "lg-cordzero-a9"],
  ["laneige-neo-cushion", "espoir-cushion"],
  ["seongsu-cafe-street", "seoul-forest"],
  ["musinsa-standard", "nike-pegasus-41"],
  ["라운드랩-자작나무-수분-선크림", "구달-맑은-어성초-진정-수분-선크림"],
  ["로보락-s10-maxv-ultra", "lg전자-코드제로-a5"],
  ["breville-barista-express", "breville-bambino-plus-2"],
  ["아이오페-레티놀-슈퍼-바운스-세럼", "torriden-serum"],
  ["정샘물-에센셜-스킨-누더-쿠션", "헤라-블랙-쿠션"],
  ["갤럭시탭-s10-fe", "삼성-갤럭시-a37"],
  ["shin-ramyun", "불닭볶음면"],
  ["nike-pegasus-41", "아식스-노바블라스트5"],
  ["musinsa-standard", "리바이스"],
];

export function dailyDuel(snap, now = Date.now()) {
  const ix = snapshotIndex(snap);
  const kstDay = Math.floor((now + 9 * 3600 * 1000) / 86400000);
  const hit = ix.duelCache.get(kstDay);
  if (hit) return hit;
  let out = null;
  for (let i = 0; i < DUELS.length; i++) {
    const idx = (kstDay + i) % DUELS.length;
    const [aSlug, bSlug] = DUELS[idx];
    const a = getItem(snap, aSlug);
    const b = getItem(snap, bSlug);
    // Only real individual products — pure brand entries (무신사 스탠다드 · 리바이스 …) never duel.
    if (a && b && a.kind === "product" && b.kind === "product" && !isBrandEntry(a) && !isBrandEntry(b)) {
      const sameCat = a.category && b.category && a.category.key === b.category.key;
      out = { a, b, index: idx, sameCategory: sameCat, categoryName: sameCat ? a.category.name : null };
      break;
    }
  }
  if (!out) {
    const top = realRankItems(snap, "all").items.slice(0, 2);
    out = { a: top[0], b: top[1], index: 0, sameCategory: false, categoryName: null };
  }
  if (ix.duelCache.size > 40) ix.duelCache.clear();
  ix.duelCache.set(kstDay, out);
  return out;
}

export function deltaText(delta) {
  if (delta === null || delta === undefined) return { cls: "flat", text: "신규" };
  if (delta > 0) return { cls: "up", text: `▲ ${delta}계단 상승` };
  if (delta < 0) return { cls: "down", text: `▼ ${-delta}계단 하락` };
  return { cls: "flat", text: "지난주와 같음" };
}

export function pct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function grEntityUrl(slug) {
  return `${SITE.grBase}/e/${encodeURIComponent(slug)}`;
}
export function grQuestionUrl(slug) {
  return `${SITE.grBase}/q/${encodeURIComponent(slug)}`;
}
export function grCategoryUrl(key) {
  return `${SITE.grBase}/c/${encodeURIComponent(key)}`;
}

export function rankLabel(rank) {
  if (rank === null || rank === undefined) return "언급 없음";
  return `${rank}위`;
}

export function mapSearchUrl(name) {
  return `https://map.naver.com/p/search/${encodeURIComponent(String(name || "").trim())}`;
}

// Related snapshot items for the bottom of a verification result.
export function relatedChecks(snap, p, limit = 4) {
  const cur = p.slug ? getItem(snap, p.slug) : null;
  const kind = p.kind || "product";
  let pool = itemsList(snap).filter((it) => it.slug !== p.slug && it.kind === kind);
  if (cur) {
    const sameCat = pool.filter((it) => it.group === cur.group);
    pool = sameCat.concat(pool.filter((it) => it.group !== cur.group));
  } else if (p.category?.key) {
    pool.sort((a, b) => (a.category?.key === p.category.key ? -1 : 0) - (b.category?.key === p.category.key ? -1 : 0));
  }
  return pool.slice(0, limit);
}
