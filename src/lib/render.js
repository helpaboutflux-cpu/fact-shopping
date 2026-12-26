// Server-side renderer for 팩트쇼핑 (FACT shopping) — white · warm gray · ink · verified deep green · restrained blue/amber.
import { SITE, NAV, EXT_SITES, KIND_LABEL, QUESTIONS_FAQ, GROUP_LABEL, SORTS } from "./config.js";
import { icon, brandIcon } from "./icons.js";
import { esc } from "./util.js";
import {
  deltaText, pct, grEntityUrl, grQuestionUrl, grCategoryUrl, getItem, itemsList, productItems, categoriesOf,
  categoryTabs, checkPath, sortProducts, rankItems, exploreItems, tabById, dailyDuel, mapSearchUrl, relatedChecks,
  unlistedRecommendations,
} from "./data.js";
import { priceLinks, formatWon, reviewLinks } from "./price.js";
import {
  factScoreForItem, factScoreForUnlisted, priceAmountsForCategory,
  FACT_SCORE_VERSION, FACT_SCORE_WEIGHTS, FACT_SCORE_PART_ORDER, FACT_SCORE_TOTAL,
} from "./score.js";

export { esc };

const OG_DEFAULT = `${SITE.base}/og/home.png`;

function metaDesc(s, n = 158) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).trim() + "…";
}

// Korean particle picker (받침 유무) — keeps ‘샤오미 18 프로맥스’는 / ‘에어랩’은 natural.
function josaKo(word, kind = "은는") {
  const t = String(word || "").trim();
  const ch = t[t.length - 1];
  const pair = kind === "을를" ? ["를", "을"] : ["는", "은"];
  if (!ch) return pair[1] + "(" + pair[0] + ")";
  const code = ch.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return pair[1] + "(" + pair[0] + ")";
  const hasBatchim = (code - 0xac00) % 28 !== 0;
  return hasBatchim ? pair[1] : pair[0];
}

function topbar(active) {
  const links = NAV.map((n) => `<a href="${n.href}"${n.id === active ? ' class="is-on" aria-current="page"' : ""}>${esc(n.label)}</a>`).join("");
  return `<header class="topbar"><div class="wrap topbar-in">
    <a class="brand" href="/" aria-label="팩트쇼핑 홈"><span class="brand-mark">${brandIcon(20)}</span><span class="brand-text"><span class="brand-name">팩트쇼핑</span><span class="brand-en">FACT shopping</span></span></a>
    <nav class="nav" aria-label="주요 메뉴">${links}</nav>
  </div></header>`;
}

function footer(snap) {
  const m = snap.meta;
  return `<footer class="footer"><div class="wrap footer-in">
    <div class="footer-brand">
      <a class="brand brand-sm" href="/"><span class="brand-mark">${brandIcon(18)}</span><span class="brand-name">팩트쇼핑</span><span class="brand-en">FACT shopping</span></a>
      <p>광고가 아니라 AI 6곳의 합의와 인용 출처로 고르는 제품 검증. 최저가는 연결된 경우에만 표시합니다.</p>
    </div>
    <div class="footer-cols">
      <div><p class="f-h">둘러보기</p><a href="/">팩트쇼핑 홈</a><a href="/verify">제품 검증</a><a href="/explore">둘러보기</a><a href="/ranking">순위</a></div>
      <div><p class="f-h">도구 · 데이터</p><a href="/extension">크롬 확장 프로그램</a><a href="/about">데이터·방법론</a><a href="/sitemap.xml">사이트맵</a><p class="f-plain">출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a></p><p class="f-plain">${esc(m.edition_label)}</p><p class="f-plain">방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}</p></div>
    </div>
    <p class="footer-note">팩트쇼핑은 GenRank.com의 공식 앱이 아닌 별도 도구입니다. 모든 순위·인용은 GenRank.com API v2 실측값을 출처와 함께 인용합니다. 최저가·판매처·상품 이미지는 Serper.dev Google Shopping이 설정된 경우에만 표시하며(72시간 캐시), 설정되지 않았거나 결과가 없으면 숫자를 지어내지 않고 ‘가격 비교’ 링크만 보여 줍니다. 개인 기록(체크리스트)은 이 브라우저에만 저장됩니다.</p>
  </div></footer>`;
}

function layout({ snap, title, description, canonical, ogImage, ogType = "website", active, body, jsonLd = null, bodyClass = "" }) {
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : "";
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(metaDesc(description))}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="팩트쇼핑 (FACT shopping)">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(metaDesc(description))}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(metaDesc(description))}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="theme-color" content="#047857">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
${ld}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
<a class="skip" href="#main">본문으로 건너뛰기</a>
${topbar(active)}
<main id="main">${body}</main>
${footer(snap)}
<script src="/app.js" defer></script>
</body>
</html>`;
}

// ---------- shared pieces ----------

export function searchForm(snap, { value = "", id = "q", placeholder = "제품명 또는 스토어 링크 입력", button = "검증하기", quick = true } = {}) {
  const base = ["galaxy-s26-ultra", "airpods-pro-3", "torriden-serum", "shin-ramyun"];
  const extras = rankItems(snap, "all").items.filter((it) => !base.includes(it.slug)).slice(0, 2).map((it) => it.slug);
  const popular = [...base, ...extras].map((s) => getItem(snap, s)).filter((it) => it && it.kind === "product");
  const chips = popular.map((it) => `<a class="chip" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>`).join("");
  return `<form class="search" action="/check" method="get" role="search" data-search-form>
    <label class="sr-only" for="${id}">${esc(placeholder)}</label>
    <span class="search-ic">${icon("search", "", 19)}</span>
    <input id="${id}" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(placeholder)}" value="${esc(value)}" required maxlength="400">
    <button class="btn btn-ok" type="submit">${esc(button)}</button>
  </form>
  ${quick ? `<div class="quick" aria-label="많이 찾는 제품"><span class="quick-label">많이 찾는 제품</span>${chips}</div>` : ""}`;
}

export function banner(freshness, simQuery = "") {
  if (!freshness) return "";
  if (!freshness.stale && !freshness.newer) return "";
  const isWarn = freshness.stale;
  const ico = isWarn ? icon("alert", "", 17) : icon("info", "", 17);
  const clear = freshness.simulated && simQuery ? ` <a class="banner-link" href="?">시뮬레이션 끄기</a>` : "";
  return `<div class="wrap"><div class="banner ${isWarn ? "banner-warn" : "banner-info"}" role="status" data-fallback-banner>${ico}<span>${esc(freshness.message || "")}${clear}</span></div></div>`;
}

// Price / info slots -------------------------------------------------------

function priceEntry(prices, name) {
  if (prices && prices[name]) return prices[name];
  return { configured: false, matched: false, query: name, links: priceLinks(name) };
}

function priceErrorLabel(p) {
  const e = String(p.error || "");
  if (e === "timeout") return "가격 응답 지연 · 링크로 대체";
  if (e === "network") return "가격 서비스 연결 실패 · 링크로 대체";
  if (e === "HTTP 429") return "가격 요청 한도 초과 · 링크로 대체";
  if (/^HTTP 5/.test(e)) return "가격 서비스 오류 · 링크로 대체";
  if (/^HTTP (401|403)/.test(e)) return "가격 인증 오류 · 링크로 대체";
  if (e === "parse") return "가격 응답 해석 실패 · 링크로 대체";
  return "가격 조회 실패 · 링크로 대체";
}

function priceMetaLine(p) {
  const bits = [];
  if (p.rating) bits.push(`평점 ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (리뷰 ${Number(p.ratingCount).toLocaleString("ko-KR")})` : ""}`);
  if (p.delivery) bits.push(String(p.delivery));
  return bits.length ? `<span class="ps-rating">${esc(bits.join(" · "))}</span>` : "";
}

export function priceSlot(price, { size = "" } = {}) {
  const p = price || {};
  const links = p.links || priceLinks(p.query || "");
  if (p.configured && p.matched && p.amount) {
    const amount = formatWon(p.amount) || p.amountText || "";
    const alts = (p.alternates || []).filter((a) => a && a.mall && a.price).slice(0, 3);
    const sub = alts.length
      ? `${p.mall || "Google Shopping"} · 다른 판매처 ${alts.length}곳`
      : `${p.mall || "Google Shopping"}`;
    const altLine = alts.length
      ? `<span class="ps-alt ps-alts">${alts.map((a) => `<a href="${esc(a.link || links.naver)}" target="_blank" rel="noopener" title="${esc(a.title || a.mall)} ${esc(a.priceText || formatWon(a.price) || "")}">${esc(a.mall)} ${esc(a.priceText || formatWon(a.price) || "")}</a>`).join(" · ")}</span>`
      : `<span class="ps-alt"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>`;
    return `<div class="price-slot price-live ${size}" data-slot="price" data-price="live" data-price-amount="${esc(p.amount)}">
      <a class="ps-link" href="${esc(p.link || links.naver)}" target="_blank" rel="noopener">
        <span class="ps-head"><span class="ps-kicker">${icon("tag", "", 12)} 최저가</span>${icon("arrowUpRight", "", 13)}</span>
        <strong class="ps-amount">${esc(amount)}</strong>
        <span class="ps-mall">${esc(sub)}</span>
        ${priceMetaLine(p)}
      </a>
      ${altLine}
    </div>`;
  }
  const noteLine = p.error ? `<span class="ps-note">${esc(priceErrorLabel(p))}</span>` : "";
  return `<div class="price-slot price-compare ${size}" data-slot="price" data-price="compare" data-price-q="${esc(p.query || "")}"${p.error ? ` data-price-error="${esc(p.error)}"` : ""}>
    <a class="ps-link" href="${esc(links.naver)}" target="_blank" rel="noopener" title="네이버 쇼핑에서 정확한 상품명으로 최저가 확인">
      <span class="ps-head"><span class="ps-kicker">${icon("tag", "", 12)} 가격</span>${icon("arrowUpRight", "", 13)}</span>
      <strong class="ps-amount">가격 비교</strong>
    </a>
    <span class="ps-alt"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>
    ${noteLine}
  </div>`;
}

// ---------- 팩트 점수 (100점 만점) ----------

function factScoreBlock(fs) {
  if (!fs || fs.score === null || fs.score === undefined) return "";
  const prov = !!fs.provisional;
  const parts = FACT_SCORE_PART_ORDER.map((k) => {
    const p = fs.parts[k];
    const pctW = p.measured && p.max ? Math.round((Number(p.score) / p.max) * 100) : 0;
    return `<li class="fs-part${p.measured ? "" : " is-off"}" data-fs-part="${k}" data-fs-score="${p.score === null || p.score === undefined ? "" : esc(String(p.score))}" data-fs-max="${p.max}" data-fs-measured="${p.measured ? "1" : "0"}">
      <span class="fs-part-head"><span class="fs-part-label">${esc(p.label)}</span><span class="fs-part-val">${p.measured ? `${esc(String(p.score))}<small>/${p.max}</small>` : `미측정<small>/${p.max}</small>`}</span></span>
      <span class="fs-bar" aria-hidden="true"><i style="width:${pctW}%"></i></span>
      <span class="fs-part-detail">${esc(p.detail)}</span>
    </li>`;
  }).join("");
  return `<div class="fact-score" data-fact-score data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${prov ? "1" : "0"}" data-fact-measured-max="${fs.measuredMax}" data-fact-version="${esc(fs.version)}" aria-label="팩트 점수 ${esc(String(fs.score))}점">
    <div class="fs-head">
      <p class="kicker">팩트 점수 <span class="fs-ver">v${esc(fs.version)}</span></p>
      <p class="fs-total"><strong class="fs-score">${esc(String(fs.score))}</strong><span class="fs-of">/${FACT_SCORE_TOTAL}</span>${prov ? `<span class="fs-prov" title="측정 가능한 항목만으로 100점 환산한 잠정 점수">잠정</span>` : ""}<span class="fs-band">${esc(fs.band.label)}</span></p>
      <p class="fs-basis">${esc(fs.basis)}</p>
    </div>
    <ul class="fs-parts">${parts}</ul>
  </div>`;
}

function factScoreChip(fs) {
  if (!fs || fs.score === null || fs.score === undefined) return "";
  return `<span class="fs-chip${fs.provisional ? " is-prov" : ""}" data-fact-score-chip data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${fs.provisional ? "1" : "0"}" title="${esc(fs.basis)}">팩트 점수 <strong>${esc(String(fs.score))}</strong>${fs.provisional ? " 잠정" : ""}</span>`;
}

function nonPriceSlot(it) {
  if (it.kind === "place") {
    return `<a class="info-slot" href="${esc(mapSearchUrl(it.name))}" target="_blank" rel="noopener" data-slot="map">${icon("mapPin", "", 14)}<span>지도에서 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
  }
  if (it.kind === "platform") {
    const web = it.website ? String(it.website).replace(/^https?:\/\//, "") : "";
    const href = web ? `https://${web}` : `https://search.naver.com/search.naver?query=${encodeURIComponent(it.name)}`;
    return `<a class="info-slot" href="${esc(href)}" target="_blank" rel="noopener" data-slot="site">${icon("store", "", 14)}<span>서비스 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
  }
  return `<a class="info-slot" href="https://search.naver.com/search.naver?query=${encodeURIComponent(it.name)}" target="_blank" rel="noopener" data-slot="search">${icon("search", "", 14)}<span>네이버에서 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
}

export function slotFor(item, prices, { size = "" } = {}) {
  if (!item) return "";
  if (item.kind === "product") return priceSlot(priceEntry(prices, item.name), { size });
  return nonPriceSlot(item);
}

function consensusPill(it) {
  const cs = it.consensus || {};
  const of = cs.of || 6;
  const m = cs.mentioned ?? 0;
  const mean = cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : "";
  const dots = Array.from({ length: of }, (_, i) => `<i${i < m ? ' class="on"' : ""}></i>`).join("");
  return `<span class="cons-pill"><span class="cons-dots" aria-hidden="true">${dots}</span><span class="cons-txt">AI ${of}곳 중 ${m}곳 언급${mean}</span></span>`;
}

function itemCard(it, prices, { rank } = {}) {
  return `<article class="item-card" data-item="${esc(it.slug)}" data-kind="${esc(it.kind)}">
    <div class="ic-top">
      ${rank ? `<span class="ic-rank">${rank}위</span>` : ""}
      <span class="ic-cat">${esc(KIND_LABEL[it.kind] || "제품")} · ${esc(it.category?.name || "")}</span>
    </div>
    <h3 class="ic-name"><a class="ic-link" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
    <div class="ic-cons">${consensusPill(it)}</div>
    <div class="ic-foot">
      ${slotFor(it, prices, { size: "ps-sm" })}
      <a class="ic-go" href="${esc(checkPath(it.slug))}" aria-label="${esc(it.name)} 검증 결과 보기">검증 ${icon("arrowRight", "", 13)}</a>
    </div>
  </article>`;
}

function widgetRankList(items, prices) {
  return `<ol class="wrank">${items.map((it, i) => {
    const cs = it.consensus || {};
    return `<li class="wrank-row" data-item="${esc(it.slug)}">
      <span class="wrank-n">${i + 1}</span>
      <div class="wrank-body">
        <a class="wrank-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
        <span class="wrank-cons">AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳 언급 · 평균 ${cs.meanRank ?? "-"}위</span>
      </div>
      ${slotFor(it, prices, { size: "ps-xs" })}
    </li>`;
  }).join("")}</ol>`;
}

function widgetExplore(it, prices) {
  if (!it) return "";
  return `<article class="wexplore" data-item="${esc(it.slug)}">
    <div class="wexplore-top"><span class="wexplore-rank">${icon("trophy", "", 13)} 1위</span><span class="ic-cat">${esc(it.category?.name || "")}</span></div>
    <h3 class="wexplore-name"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
    <div class="ic-cons">${consensusPill(it)}</div>
    <div class="wexplore-foot">${slotFor(it, prices, { size: "ps-sm" })}<a class="ic-go" href="${esc(checkPath(it.slug))}">검증 ${icon("arrowRight", "", 13)}</a></div>
  </article>`;
}

function duelHtml(duel, prices) {
  const { a, b } = duel;
  const side = (it, tag) => `<div class="duel-side" data-duel-side="${esc(it.slug)}">
      <span class="duel-tag">${tag}</span>
      <a class="duel-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
      <span class="duel-meta">${esc(it.category?.name || "")}${it.category?.rank ? ` · ${it.category.rank}위` : ""}</span>
      <span class="duel-cons">${consensusPill(it)}</span>
      <span class="duel-slot">${slotFor(it, prices, { size: "ps-sm" })}</span>
    </div>`;
  return `<div class="duel" data-duel="${esc(a.slug)}-${esc(b.slug)}">
    ${side(a, "도전")}
    <span class="duel-vs" aria-hidden="true">VS</span>
    ${side(b, "맞대결")}
  </div>`;
}

function rankRow(it, prices, rank, peers = []) {
  const cs = it.consensus || {};
  return `<li class="rank-row" data-item="${esc(it.slug)}">
    <span class="rr-rank">${rank}</span>
    <div class="rr-body">
      <a class="rr-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
      <span class="rr-meta">${esc(it.category?.name || "")} · AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳 언급${cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : ""}</span>
      <span class="rr-scores">${factScoreChip(factScoreForItem(it, prices, peers))}</span>
    </div>
    ${slotFor(it, prices, { size: "ps-sm" })}
  </li>`;
}

function podiumHtml(items, prices) {
  const top = items.slice(0, 3);
  const rest = items.slice(3);
  const order = [top[1], top[0], top[2]].filter(Boolean); // DOM order: 2위 · 1위 · 3위
  const cards = order.map((it) => {
    const rank = top.indexOf(it) + 1;
    return `<li class="podium-card podium-${rank}" data-podium-rank="${rank}" data-item="${esc(it.slug)}">
      <div class="podium-head">
        <span class="podium-rank"><span class="pr-n">${rank}</span><span class="pr-w">위</span></span>
        <span class="podium-cat">${esc(it.category?.name || "")}${it.category?.rank ? ` ${it.category.rank}위` : ""}</span>
      </div>
      <h3 class="podium-name"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
      <div class="podium-cons">${consensusPill(it)}</div>
      <div class="podium-score">${factScoreChip(factScoreForItem(it, prices, items))}</div>
      <div class="podium-slot">${slotFor(it, prices, { size: "ps-sm" })}</div>
      <a class="podium-go" href="${esc(checkPath(it.slug))}">검증 결과 보기 ${icon("arrowRight", "", 13)}</a>
    </li>`;
  }).join("");
  const restRows = rest.map((it, i) => rankRow(it, prices, top.length + i + 1, items)).join("");
  return `<ol class="podium" aria-label="상위 3위 시상대">${cards}</ol>${restRows ? `<div class="rank-rest"><h3 class="rank-rest-h">4위 이하</h3><ol class="rank-list">${restRows}</ol></div>` : ""}`;
}

// ---------- verdict pieces ----------

function deltaEl(delta) {
  const d = deltaText(delta);
  const ico = d.cls === "up" ? icon("up", "", 14) : d.cls === "down" ? icon("down", "", 14) : icon("minus", "", 14);
  const text = d.cls === "flat" && d.text === "신규" ? "이번 주 신규" : d.text.replace(/^[▲▼]\s*/, "");
  return `<span class="delta delta-${d.cls}">${ico}${esc(text)}</span>`;
}

function modelRows(consensus) {
  if (!consensus || !Array.isArray(consensus.models) || !consensus.models.length) return "";
  const rows = consensus.models.map((m) => {
    const none = m.rank === null || m.rank === undefined;
    return `<li class="model-row${none ? " is-none" : ""}"><span class="m-name">${esc(m.name)}<em>${esc(m.provider || "")}</em></span><span class="m-rank">${none ? "언급 없음" : m.rank === 1 ? "1위" : `${m.rank}위`}</span></li>`;
  }).join("");
  return `<ul class="models" aria-label="AI 6곳별 순위">${rows}</ul>`;
}

function citationLine(p) {
  const c = p.citation;
  if (c) {
    return `<p class="kicker">인용 출처 1줄</p>
      <a class="cite-main" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(c.domain)}</span><span class="cite-title">${esc(c.title && c.title !== c.domain ? c.title : "AI 답변이 인용한 페이지")}</span>${icon("external", "", 15)}</a>
      <p class="cite-sub">${esc(c.model || "AI")} 답변${c.modelRank ? `의 ${c.modelRank}위 항목` : ""}이 이 페이지를 근거로 인용했어요.</p>`;
  }
  if (p.sources && p.sources.length) {
    const s = p.sources[0];
    return `<p class="kicker">인용 출처 1줄</p>
      <a class="cite-main" href="https://${esc(s.domain)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(s.domain)}</span><span class="cite-title">AI 답변 ${s.answers || 0}건이 인용한 도메인 ${icon("external", "", 15)}</span></a>
      <p class="cite-sub">답변별 인용 URL이 이번 호출에 포함되지 않아 인용 도메인으로 표시했어요.</p>`;
  }
  return `<p class="kicker">인용 출처 1줄</p><p class="cite-empty">이 항목이 상위에 오른 답변에서 인용 URL을 찾지 못했어요.</p>`;
}

function citationsMore(p) {
  const rest = (p.citations || []).slice(1);
  if (!rest.length) return "";
  const rows = rest.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(c.domain)}</span><span class="cite-title">${esc(c.title || c.domain)}</span>${icon("external", "", 14)}</a><span class="cite-by">${esc(c.model || "")}${c.modelRank ? ` · ${c.modelRank}위` : ""}</span></li>`).join("");
  return `<details class="more"><summary>인용 출처 더 보기 <span>${(p.citations || []).length}건</span></summary><ul class="cite-list">${rows}</ul></details>`;
}

function sourcesLine(p) {
  if (!p.sources || !p.sources.length) return "";
  const chips = p.sources.map((s) => `<span class="src-chip"><span>${esc(s.domain)}</span><em>${s.answers || 0}건</em></span>`).join("");
  return `<div class="sources"><p class="kicker">AI 답변들이 많이 인용한 도메인</p><div class="src-chips">${chips}</div></div>`;
}

function sourceLine(p) {
  const links = [];
  if (p.links?.genrankEntity) links.push(`<a href="${esc(p.links.genrankEntity)}" target="_blank" rel="noopener">GenRank 항목 ${icon("arrowUpRight", "", 13)}</a>`);
  if (p.links?.genrankQuestion) links.push(`<a href="${esc(p.links.genrankQuestion)}" target="_blank" rel="noopener">질문 원문 ${icon("arrowUpRight", "", 13)}</a>`);
  if (p.links?.genrankCategory) links.push(`<a href="${esc(p.links.genrankCategory)}" target="_blank" rel="noopener">카테고리 원문 ${icon("arrowUpRight", "", 13)}</a>`);
  return `<div class="source-line"><div class="source-left"><span class="src-badge">출처: GenRank.com</span><span class="src-meta">${esc(p.editionLabel || "")}${p.methodologyVersion ? ` · 방법론 v${esc(p.methodologyVersion)}` : ""}${p.stale ? " · 폴백 스냅샷" : ""}</span></div><div class="source-links">${links.join("")}</div></div>`;
}

export function verdictCard(p) {
  const c = p.category || {};
  const cs = p.consensus;
  const q = p.question;
  const qMeta = q ? `<p class="verdict-q"><span class="q-ic">${icon("quote", "", 18)}</span><span class="q-text">“${esc(q.text)}”</span><span class="q-meta">최근 4주 답변${q.inclusionRate4w !== null && q.inclusionRate4w !== undefined ? ` · 포함률 ${pct(q.inclusionRate4w)}%` : ""}${q.meanRank ? ` · 평균 ${q.meanRank}위` : ""}</span></p>` : "";
  const consensusBlock = cs ? `
      <div class="verdict-consensus">
        <p class="kicker">AI 6곳 합의</p>
        <p class="consensus-line"><strong>${cs.mentioned}곳</strong>이 답에 넣음${cs.meanRank ? ` <span>· 평균 ${cs.meanRank}위</span>` : ""}${cs.rank1 !== null && cs.rank1 !== undefined && cs.rank1 > 0 ? ` <span>· 1순위 ${cs.rank1}곳</span>` : ""}</p>
        ${modelRows(cs)}
      </div>` : `<div class="verdict-consensus"><p class="kicker">AI 6곳 합의</p><p class="consensus-line consensus-empty">이번 호출에서 6곳 답변 데이터를 불러오지 못했어요.</p></div>`;
  return `<article class="verdict" data-result>
    <div class="verdict-top">
      <div class="verdict-rank">
        <p class="kicker">GenRank 카테고리 순위 · ${esc(c.name || "")}</p>
        <p class="rank-line"><span class="rank-num">${esc(c.rank)}</span><span class="rank-of"><strong>위</strong> / ${esc(c.total)}개 중</span></p>
        <p class="rank-delta">${deltaEl(p.delta)}${p.prevRank !== null && p.prevRank !== undefined ? `<span class="prev">지난주 ${esc(p.prevRank)}위</span>` : ""}</p>
        ${p.trend && p.trend.length >= 2 ? `<p class="rank-trend">최근 4주 ${p.trend.map((x) => `${esc(x.rank)}위`).join(" → ")}</p>` : ""}
      </div>
      ${consensusBlock}
    </div>
    ${qMeta}
    <div class="cite-block">${citationLine(p)}${citationsMore(p)}</div>
    ${sourcesLine(p)}
    ${sourceLine(p)}
  </article>`;
}

function trendPanel(p) {
  const t = p.trend || [];
  if (t.length < 2) return "";
  const max = Math.max(...t.map((x) => x.rank || 1));
  const cells = t.map((x, i) => {
    const last = i === t.length - 1;
    const h = Math.max(8, Math.round(46 - ((x.rank || max) / Math.max(1, max)) * 34));
    return `<li class="trend-cell${last ? " is-now" : ""}"><span class="trend-bar" style="height:${last ? 46 : h}px" aria-hidden="true"></span><span class="trend-rank">${esc(x.rank)}위</span><span class="trend-week">${esc(String(x.week || "").slice(5).replace("-", "."))}</span></li>`;
  }).join("");
  const span = t.length >= 4 ? "최근 4주" : t.length === 3 ? "최근 3주" : "지난 에디션";
  return `<section class="panel panel-trend" aria-label="최근 순위 변화">
    <h3>${esc(p.category?.name || "")} 순위 변화 <span class="h-note">${esc(span)}</span></h3>
    <ol class="trend">${cells}</ol>
    <p class="h-note">주간 에디션마다 다시 측정된 GenRank 카테고리 순위입니다(전체 ${esc(p.category?.total)}개 중).</p>
  </section>`;
}

// ---------- check page: conclusion + todo card ----------

function findAltItem(snap, a) {
  return itemsList(snap).find((x) => x.entitySlug === a.slug || x.entityName === a.name || x.name === a.name) || null;
}

function altHref(snap, a) {
  const it = findAltItem(snap, a);
  if (it) return { href: checkPath(it.slug), internal: true, item: it };
  return { href: grEntityUrl(a.slug), internal: false, item: null };
}

function todoFor(p, prices) {
  const price = priceEntry(prices, p.name);
  if (p.kind === "place") {
    return {
      label: "지도 · 후기 확인", href: mapSearchUrl(p.name), note: "네이버 지도에서 위치와 최근 후기를 확인하세요.",
      slot: nonPriceSlot({ kind: "place", name: p.name }), slotLabel: "위치",
    };
  }
  if (p.kind === "platform" || p.kind === "brand") {
    const web = p.website ? String(p.website).replace(/^https?:\/\//, "") : "";
    const href = web ? `https://${web}` : `https://search.naver.com/search.naver?query=${encodeURIComponent(p.name)}`;
    return {
      label: p.kind === "platform" ? "서비스 · 후기 확인" : "매장 · 후기 확인", href,
      note: "공식 사이트와 최근 후기를 확인하세요.",
      slot: nonPriceSlot({ kind: p.kind, name: p.name, website: web }), slotLabel: "정보",
    };
  }
  const live = !!(price.configured && price.matched && price.amount);
  const altN = (price.alternates || []).length;
  const note = live
    ? `최저가 ${formatWon(price.amount)} · ${price.mall || "Google Shopping"}${altN ? ` 외 판매처 ${altN}곳` : (price.offers && price.offers.length > 1 ? ` 외 ${price.offers.length - 1}곳` : "")}`
    : "가격 비교 링크로 이동해요 · 가격 숫자는 Serper.dev Google Shopping 최저가가 연결될 때만 표시합니다.";
  return {
    label: "최저가 · 실구매 후기 확인",
    href: live ? (price.link || price.links.naver) : price.links.naver,
    note, slot: priceSlot(price, { size: "ps-lg" }), slotLabel: "최저가",
  };
}

const TONE_ICON = { good: "shieldCheck", compare: "compare", caution: "alert", neutral: "info", none: "info" };

function conclusionCard(p, prices, fs = null) {
  const c = p.conclusion || { tone: "none", label: "AI 합의 데이터 없음", sub: "직접 확인 필요", reason: "", hint: "" };
  const todo = todoFor(p, prices);
  const liveIcon = TONE_ICON[c.tone] || "info";
  return `<section class="conclusion tone-${esc(c.tone)}" data-conclusion data-tone="${esc(c.tone)}" aria-label="3초 결론과 바로 할 일">
    <div class="conclusion-top">
      <div class="conclusion-main">
        <p class="kicker">3초 결론</p>
        <p class="conclusion-badge"><span class="cb-ic">${icon(liveIcon, "", 20)}</span><strong class="cb-label">${esc(c.label)}</strong><span class="cb-sub">${esc(c.sub || "")}</span></p>
        <p class="conclusion-reason">${esc(c.reason || "")}</p>
        ${c.hint ? `<p class="conclusion-hint">${esc(c.hint)}</p>` : ""}
      </div>
      <div class="conclusion-price">
        <p class="kicker">${esc(todo.slotLabel)}</p>
        ${todo.slot}
        <p class="conclusion-note">${esc(todo.note)}</p>
      </div>
    </div>
    ${factScoreBlock(fs)}
    <div class="todo-row" aria-label="바로 할 일">
      <a class="todo-btn todo-compare" href="#alts" data-todo="compare"><span class="todo-n">1</span><span class="todo-t">대체 1위와 비교</span>${icon("compare", "", 17)}</a>
      <a class="todo-btn todo-price" href="${esc(todo.href)}" target="_blank" rel="noopener" data-todo="price"><span class="todo-n">2</span><span class="todo-t">${esc(todo.label)}</span>${icon("arrowUpRight", "", 17)}</a>
      <a class="todo-btn todo-check" href="#checklist" data-todo="check"><span class="todo-n">3</span><span class="todo-t">구매 전 체크 저장</span>${icon("bookmarkCheck", "", 17)}</a>
    </div>
  </section>`;
}

function altSlot(snap, p, a, prices) {
  const it = findAltItem(snap, a);
  if (it) return slotFor(it, prices, { size: "ps-sm" });
  if (p.kind === "product") return priceSlot(priceEntry(prices, a.name), { size: "ps-sm" });
  if (p.kind === "place") return nonPriceSlot({ kind: "place", name: a.name });
  if (p.kind === "platform") return nonPriceSlot({ kind: "platform", name: a.name });
  return nonPriceSlot({ kind: "brand", name: a.name });
}

function actionSections(snap, p, prices) {
  const checklist = p.checklist || [];
  const ckKey = p.slug || p.query;
  const alts = (p.alternatives || []).slice(0, 4).map((a, i) => {
    const { href, internal } = altHref(snap, a);
    const metaBits = [];
    if (a.score !== null && a.score !== undefined) metaBits.push(`GenRank 점수 ${a.score}`);
    if (a.prevRank !== null && a.prevRank !== undefined) metaBits.push(`지난주 ${a.prevRank}위`);
    if (a.answers) metaBits.push(`${a.answers}개 답변에서 함께 언급`);
    const tag = internal ? "판독 카드" : "GenRank";
    return `<li class="alt-row" data-alt="${esc(a.slug || a.name)}">
      <span class="alt-rank">${esc(a.rank ?? i + 1)}</span>
      <div class="alt-body"><p class="alt-name">${esc(a.name)}</p><p class="alt-meta">${esc(metaBits.join(" · "))}</p></div>
      <div class="alt-side">
        ${altSlot(snap, p, a, prices)}
        <a class="alt-link" href="${esc(href)}"${internal ? "" : ' target="_blank" rel="noopener"'}>${tag} ${icon(internal ? "arrowRight" : "arrowUpRight", "", 14)}</a>
      </div>
    </li>`;
  }).join("");
  const checks = checklist.map((c, i) => `<li><label class="check"><input type="checkbox" data-check-index="${i}" data-check-key="${esc(ckKey)}"><span class="box" aria-hidden="true">${icon("check", "", 14)}</span><span class="check-text">${esc(c)}</span></label></li>`).join("");
  return `<section class="sec-next" id="next">
    <div class="sec-head"><p class="eyebrow">결과 뒤에 이어서</p><h2>대체 1위를 비교하고, 사기 전에 체크하세요.</h2></div>
    <div class="action-grid">
      <div class="panel panel-alts" id="alts">
        <h3>대체 1위 비교 <span class="h-note">${p.alternativeKind === "category" ? "같은 카테고리 상위 후보" : "함께 언급된 대안"}</span></h3>
        <ol class="alts">${alts || `<li class="alt-empty">대안 후보를 찾지 못했어요.</li>`}</ol>
      </div>
      <div class="panel panel-check" id="checklist">
        <h3>구매 전 체크리스트 <span class="h-note" data-check-progress>0 / ${checklist.length}</span></h3>
        <ul class="checks" data-checklist data-key="${esc(ckKey)}" data-total="${checklist.length}">${checks}</ul>
        <p class="h-note">체크 상태는 이 브라우저(localStorage)에만 저장되고 서버로 보내지 않습니다.</p>
      </div>
    </div>
    <div class="action-row">
      <button class="btn btn-ink" type="button" data-share data-share-title="${esc(p.name)}">${icon("link", "", 17)} 공유 링크 복사</button>
      <a class="btn btn-ghost" href="${esc(p.links?.genrankEntity || SITE.grBase)}" target="_blank" rel="noopener">${icon("external", "", 16)} GenRank 원문 확인</a>
      <a class="btn btn-ghost" href="${SITE.zip}" download>${icon("puzzle", "", 16)} 크롬 확장 내려받기</a>
    </div>
  </section>`;
}

// ---------- extension simulator (kept on /extension) ----------

function simPopover(p) {
  const cs = p.consensus || {};
  const alt = (p.alternatives || [])[0];
  const c = p.citation;
  const cite = c
    ? `<a class="fb-pop-cite" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(c.domain)}</span><span class="fb-pop-title">${esc(c.title || c.domain)}</span></a>`
    : `<p class="fb-pop-cite"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc((p.sources || [])[0]?.domain || "GenRank.com")}</span></p>`;
  return `<div class="fb-pop" hidden role="dialog" aria-label="${esc(p.name)} 판독 요약">
      <div class="fb-pop-head"><span class="fb-pop-mark">${brandIcon(15)}</span><strong>${esc(p.category.name)} ${esc(p.category.rank)}위</strong><span class="fb-pop-of">/ ${esc(p.category.total)}</span></div>
      <p class="fb-pop-cons">AI ${cs.of || 6}곳 중 <strong>${cs.mentioned ?? 0}곳</strong>이 답에 넣음${cs.meanRank ? ` · 평균 ${cs.meanRank}위` : ""}</p>
      ${p.citation ? `<a class="fb-pop-cite" href="${esc(p.citation.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(p.citation.domain)}</span>${p.citation.title && p.citation.title !== p.citation.domain ? `<span class="fb-pop-title">${esc(p.citation.title)}</span>` : ""}</a>` : cite}
      ${alt ? `<p class="fb-pop-alt"><span class="fb-pop-lbl">대체</span> ${esc(alt.name)}${alt.rank ? ` <em>${esc(alt.rank)}위</em>` : ""}</p>` : ""}
      <div class="fb-pop-foot"><span class="fb-pop-src">출처: GenRank.com · ${esc(p.weekLabel || "")}</span><a href="${esc(p.page)}">판독 카드 ${icon("arrowRight", "", 13)}</a><a href="${esc(p.links?.genrankEntity || SITE.grBase)}" target="_blank" rel="noopener">GenRank ${icon("arrowUpRight", "", 12)}</a></div>
    </div>`;
}

function simBadge(p, key) {
  const label = p.category ? `AI 합의 ${p.category.rank}위 · 출처 보기` : "출처 보기";
  return `<button class="fb-badge" type="button" data-badge-key="${key}" aria-expanded="false" aria-label="${esc(p.name)} 판독 배지: ${esc(label)}"><span class="fb-badge-ic">${brandIcon(13)}</span><span class="fb-badge-txt">${esc(label)}</span></button>`;
}

function simulator(snap, { id = "simulator" } = {}) {
  const prod = getItem(snap, "airpods-pro-3");
  const beauty = getItem(snap, "galaxy-s26-ultra");
  const place = getItem(snap, "seongsu-cafe-street");
  if (!prod || !beauty || !place) return "";
  const make = (name, item, cls, extra) => {
    const p = { ...item, page: checkPath(item.slug), weekLabel: snap.meta.week_label, alternatives: item.alternatives, citation: item.citations[0], consensus: item.consensus, category: item.category, sources: item.sources, links: item.links };
    return `${extra}
    <div class="mock ${cls}">
      <div class="mock-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mock-url">${esc(cls === "mock-map" ? "map.kakao.com/place · 지도 앱 예시 화면" : cls === "mock-naver" ? "shopping.naver.com · 네이버 쇼핑 예시 화면" : "coupang.com · 쿠팡 예시 화면")}</span></div>
      ${cls === "mock-map" ? `<div class="mock-map-body"><div class="mock-map-canvas" aria-hidden="true"><span class="mock-road r1"></span><span class="mock-road r2"></span><span class="mock-pin">${icon("mapPin", "", 26)}</span><span class="mock-map-lbl">지도 영역 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">장소 · ${esc(item.category.name)}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, name)}</h3><p class="mock-meta">주소·영업시간은 지도 앱에서 확인</p><p class="mock-adline"><span class="ad-tag">광고</span> 협찬 장소보다 먼저 보는 6곳 합의</p></div></div>`
      : `<div class="mock-ad"><span class="ad-tag">광고</span> 오늘의 추천 상품 · 광고 영역</div>
        <div class="mock-body"><div class="mock-thumb" aria-hidden="true">${cls === "mock-naver" ? icon("spark", "", 44) : icon("cart", "", 44)}<span>상품 이미지 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">${cls === "mock-naver" ? "브랜드 · 무료배송" : "로켓배송 · 무료배송"}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, name)}</h3><p class="mock-meta">가격·재고·리뷰는 판매처에서 확인</p><div class="mock-cta"><span class="mock-btn">장바구니</span><span class="mock-btn mock-btn-ghost">바로구매</span></div></div></div>`}
      ${simPopover(p)}
    </div>`;
  };
  return `<div class="sim" data-sim id="${id}">
    <div class="sim-tabs" role="tablist" aria-label="확장 배지 시뮬레이터 화면 선택">
      <button class="sim-tab is-on" type="button" role="tab" aria-selected="true" data-sim-tab="coupang">쿠팡 상품</button>
      <button class="sim-tab" type="button" role="tab" aria-selected="false" data-sim-tab="naver">네이버 쇼핑</button>
      <button class="sim-tab" type="button" role="tab" aria-selected="false" data-sim-tab="map">지도 장소</button>
    </div>
    <div class="sim-stage">
      <div class="sim-pane" data-sim-pane="coupang">${make("coupang", prod, "mock-coupang", "")}</div>
      <div class="sim-pane" data-sim-pane="naver" hidden>${make("naver", beauty, "mock-naver", "")}</div>
      <div class="sim-pane" data-sim-pane="map" hidden>${make("map", place, "mock-map", "")}</div>
    </div>
    <p class="sim-note">${icon("info", "", 15)}<span>실제 확장 프로그램은 이 배지를 쿠팡·네이버 쇼핑의 <strong>상품명 옆</strong>, 네이버 지도·카카오맵의 <strong>장소명 옆</strong>에 조용히 붙입니다. 배지를 누르면 인용 출처 1줄과 대체 1위가 열립니다. 위 가격·주소 자리는 시뮬레이터용 예시이고, 순위·인용은 실제 GenRank.com ${esc(snap.meta.week_label)} 데이터입니다.</span></p>
  </div>`;
}

// ---------- pages ----------

export function renderHome({ snap, freshness, simQuery = "", prices = {}, now = Date.now() }) {
  const m = snap.meta;
  const duel = dailyDuel(snap, now);
  const top3 = rankItems(snap, "all").items.slice(0, 3);
  const exploreTop = top3[0];
  const steps = [
    { n: "01", ico: "search", t: "제품명 또는 스토어 링크 입력", d: "‘갤럭시 S26 울트라’처럼 입력하거나 스마트스토어·쿠팡 상품 링크를 그대로 붙여넣으세요. 링크에서 실제 상품명을 안전하게 읽어 옵니다." },
    { n: "02", ico: "shieldCheck", t: "AI 6곳 합의 + 인용 출처 + 최저가", d: "GenRank.com이 매주 측정한 AI 6곳의 답변에서 몇 곳이 넣었는지, 어떤 페이지를 인용했는지, 최저가는 얼마인지 한 화면에 보여 줍니다." },
    { n: "03", ico: "bookmarkCheck", t: "대체 1위 비교 · 구매 전 체크 저장", d: "3초 결론과 바로 할 일 3가지를 보고, 같은 카테고리 대체 1위와 비교한 뒤 체크리스트를 남겨 두세요." },
  ].map((s) => `<li class="step"><span class="step-n">${s.n}</span><span class="step-ic">${icon(s.ico, "", 22)}</span><h3>${s.t}</h3><p>${s.d}</p></li>`).join("");

  const body = `
  <section class="hero hero-home">
    <div class="wrap hero-in">
      <p class="eyebrow">GenRank.com API v2 실측 · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}</p>
      <h1>오늘은 무엇을 찾아볼까요?</h1>
      <p class="lede">제품명이나 스토어 링크를 붙여넣으면 <strong>AI 6곳 합의 순위 · 인용 출처 1줄 · 최저가 비교</strong>까지 한 화면에 확인해요. 광고는 없습니다.</p>
      ${searchForm(snap, { placeholder: "제품명 또는 스토어 링크 입력", button: "검증하기" })}
    </div>
  </section>
  ${banner(freshness, simQuery)}
  <section class="band band-widgets" id="today">
    <div class="wrap">
      <div class="widgets">
        <section class="widget widget-duel" data-widget="duel">
          <div class="widget-head"><p class="kicker">오늘의 대결${duel.categoryName ? ` · ${esc(duel.categoryName)}` : ""}</p><a class="widget-more" href="/verify#today-compare">제품 검증 ${icon("arrowRight", "", 13)}</a></div>
          <h2 class="widget-title">오늘의 대결</h2>
          ${duelHtml(duel, prices)}
        </section>
        <section class="widget widget-rank" data-widget="ranking">
          <div class="widget-head"><p class="kicker">순위 · ${esc(m.week_label)}</p><a class="widget-more" href="/ranking">순위 전체 ${icon("arrowRight", "", 13)}</a></div>
          <h2 class="widget-title">이주의 인기 제품 1·2·3위</h2>
          ${widgetRankList(top3, prices)}
        </section>
        <section class="widget widget-explore" data-widget="explore">
          <div class="widget-head"><p class="kicker">둘러보기</p><a class="widget-more" href="/explore">더 둘러보기 ${icon("arrowRight", "", 13)}</a></div>
          <h2 class="widget-title">대표 인기 제품</h2>
          ${widgetExplore(exploreTop, prices)}
        </section>
      </div>
    </div>
  </section>
  <section class="sec" id="how">
    <div class="wrap">
      <div class="sec-head"><p class="eyebrow">이렇게 검증합니다</p><h2>검색 결과가 아니라, 사기 전에 확인하는 순위.</h2></div>
      <ol class="steps">${steps}</ol>
    </div>
  </section>
  <section class="band band-ext" id="extension">
    <div class="wrap ext-band">
      <div>
        <p class="eyebrow">크롬 확장 프로그램 · Manifest V3 · v${esc(SITE.extVersion)}</p>
        <h2>쇼핑몰 상품명 옆에 AI 6곳 합의 순위 배지.</h2>
        <p class="sec-sub">쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 배지가 조용히 붙습니다. 누르면 인용 출처 1줄과 대체 1위가 열립니다.</p>
      </div>
      <div class="data-links">
        <a class="btn btn-ok" href="${SITE.zip}" download>${icon("download", "", 17)} 크롬 확장 내려받기 <span class="btn-sub">.zip</span></a>
        <a class="btn btn-ghost" href="/extension">설치 방법 보기 ${icon("arrowRight", "", 14)}</a>
      </div>
    </div>
  </section>
  <section class="band band-data" id="data">
    <div class="wrap data-note">
      <div>
        <p class="eyebrow">데이터 기준</p>
        <h2>출처: GenRank.com · ${esc(m.edition_label)}</h2>
        <p class="sec-sub">GenRank.com이 한국어 색인에서 매주 측정하는 AI 6곳(Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing)의 답변을 집계한 값입니다. 방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}.</p>
      </div>
      <div class="data-links"><a class="btn btn-ghost" href="/about">데이터·방법론 자세히</a><a class="btn btn-ghost" href="${SITE.grApiPage}" target="_blank" rel="noopener">GenRank 데이터 API ${icon("arrowUpRight", "", 14)}</a></div>
    </div>
  </section>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebApplication", name: "팩트쇼핑 (FACT shopping)", url: SITE.base, applicationCategory: "ShoppingApplication",
    operatingSystem: "Web", description: SITE.description,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
    publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({
    snap,
    title: "팩트쇼핑 — 정말로 괜찮은 제품일까요? AI 6곳 합의 순위 · 인용 출처 · 최저가 비교",
    description: SITE.description,
    canonical: `${SITE.base}/`, ogImage: `${SITE.base}/og/home.png`, active: "home", body, jsonLd, bodyClass: "page-home",
  });
}

export function renderVerify({ snap, freshness, simQuery = "", prices = {}, now = Date.now() }) {
  const m = snap.meta;
  const duel = dailyDuel(snap, now);
  const top5 = rankItems(snap, "all").items.slice(0, 5);
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head page-head-verify">
      <p class="eyebrow">제품 검증 · GenRank.com API v2 실측 · ${esc(m.edition_label)}</p>
      <h1>정말로 괜찮은 제품일까요?</h1>
      <p class="lede">스토어 링크 또는 제품명을 붙여넣으면 AI 6곳 합의 순위·인용 출처 1줄·최저가 비교까지 한 화면에서 확인해요. 결과 맨 위에서 <strong>3초 결론</strong>과 <strong>바로 할 일</strong>을 알려 드립니다.</p>
      ${searchForm(snap, { id: "q", placeholder: "스토어 링크 또는 제품명 입력", button: "검증하기" })}
    </header>
    <section class="verify-sec" id="today-compare">
      <div class="sec-head"><p class="eyebrow">오늘의 비교</p><h2>오늘의 비교 — ${esc(duel.a.name)} vs ${esc(duel.b.name)}</h2><p class="sec-sub">같은 카테고리 상위 두 제품을 AI 6곳 합의와 가격으로 나란히 비교합니다.${duel.categoryName ? ` · ${esc(duel.categoryName)}` : ""}</p></div>
      <div class="duel-wrap">${duelHtml(duel, prices)}</div>
    </section>
    <section class="verify-sec" id="live-popular">
      <div class="sec-head"><p class="eyebrow">실시간 인기</p><h2>지금 많이 찾는 제품</h2><p class="sec-sub">이번 주 에디션(${esc(m.week_label)}) AI 6곳 합의 기준 상위 제품입니다.</p></div>
      <ol class="rank-list">${top5.map((it, i) => rankRow(it, prices, i + 1)).join("")}</ol>
    </section>
    <section class="verify-sec" id="verify-how">
      <div class="sec-head"><p class="eyebrow">입력 안내</p><h2>링크는 상품명을 실제로 읽은 뒤에만 검증합니다.</h2></div>
      <div class="grid-2">
        <div class="panel"><h3>스토어 링크</h3><p>스마트스토어·브랜드스토어·쿠팡·11번가 등 상품 링크에서 추적 파라미터를 지우고 <code>og:title</code>을 읽어 실제 상품명을 확인합니다. 판매자 아이디를 상품명으로 쓰지 않습니다.</p></div>
        <div class="panel"><h3>읽지 못하면 정직하게</h3><p>쇼핑몰이 자동 조회를 막거나 4초 안에 응답하지 않으면 엉뚱한 상품으로 보내지 않고 “상품명을 직접 입력해 주세요” 화면을 띄웁니다.</p></div>
      </div>
    </section>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: "제품 검증 — 팩트쇼핑", description: "스토어 링크나 제품명으로 AI 6곳 합의 순위·인용 출처·최저가를 확인하는 제품 검증 페이지.", url: `${SITE.base}/verify`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
  };
  return layout({
    snap,
    title: "제품 검증 — 정말로 괜찮은 제품일까요? | 팩트쇼핑",
    description: "스토어 링크 또는 제품명을 넣으면 AI 6곳 합의 순위·인용 출처 1줄·최저가 비교와 3초 결론, 바로 할 일 3가지를 한 화면에 보여 줍니다.",
    canonical: `${SITE.base}/verify`, ogImage: `${SITE.base}/og/home.png`, active: "verify", body, jsonLd, bodyClass: "page-verify",
  });
}

const GROUP_ICON = {
  electronics: "bolt", home: "storefront", fashion: "store", beauty: "spark", health: "shieldCheck",
  food: "cart", baby: "store", pets: "compass", sports: "trophy", office: "list",
};

function shopThumb(it, price) {
  const live = !!(price && price.configured && price.matched && price.image);
  if (live) {
    return `<img class="sc-img" src="${esc(price.image)}" alt="${esc(it.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  const ch = Array.from(String(it.name || "?").trim())[0] || "?";
  return `<span class="sc-ph" aria-hidden="true"><span class="sc-mono">${esc(ch)}</span>${icon(GROUP_ICON[it.group] || "bagCheck", "sc-ph-ic", 26)}</span>`;
}

function shopCard(it, prices, peers = []) {
  const price = priceEntry(prices, it.name);
  const live = !!(price.configured && price.matched && price.image);
  const cs = it.consensus || {};
  const of = cs.of || 6;
  const mentioned = cs.mentioned ?? 0;
  const href = checkPath(it.slug);
  return `<article class="shop-card" data-item="${esc(it.slug)}" data-kind="product" data-cat="${esc(it.category?.key || "")}" data-thumb="${live ? "live" : "placeholder"}">
    <a class="sc-thumb" href="${esc(href)}" aria-label="${esc(it.name)} 검증 결과 보기" tabindex="-1">${shopThumb(it, price)}</a>
    <div class="sc-body">
      <span class="sc-cat">${esc(it.categoryLabel || it.category?.name || "")}</span>
      <h3 class="sc-name"><a href="${esc(href)}">${esc(it.name)}</a></h3>
      <span class="sc-badge${mentioned === 0 ? " is-zero" : ""}">${icon("shieldCheck", "", 12)}<span>AI ${mentioned}/${of} 추천 · 광고 없음</span></span>
      ${factScoreChip(factScoreForItem(it, prices, peers))}
      <div class="sc-foot">${slotFor(it, prices, { size: "ps-sm" })}</div>
    </div>
  </article>`;
}

export function renderExplore({ snap, freshness, simQuery = "", prices = {}, cat = "all", sort = "popular", page = 1 }) {
  const m = snap.meta;
  const { tab, sort: sortObj, sortId, items, total, page: curPage, pages, pageSize } = exploreItems(snap, cat, sort, page);
  const tabs = categoryTabs(snap);
  const cats = categoriesOf(snap);
  const allProducts = productItems(snap);
  const unanimous = sortProducts(allProducts.filter((it) => it.consensus && it.consensus.of === 6 && it.consensus.mentioned === 6), "consensus").slice(0, 3);
  const rising = sortProducts(allProducts, "trending").filter((it) => (it.delta || 0) > 0).slice(0, 3);
  const topGroups = (m.groups || []).slice().sort((a, b) => b.count - a.count).slice(0, 4);
  const firstGroupCat = (gid) => cats.find((c) => c.group === gid);

  const slideUnanimous = `<article class="banner-slide bs-unanimous" data-slide="0" aria-label="기획전 1: 이주의 만장일치">
    <div class="bs-copy">
      <p class="bs-kicker">기획전 ① · 이주의 만장일치</p>
      <h2 class="bs-title">AI 6곳이 모두 꼽은 만장일치 1위</h2>
      <p class="bs-desc">Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews · Naver AI Tab · Naver AI Briefing — 6곳 답변 모두에 들어간 제품만 모았어요. 광고가 아니라 합의로 고릅니다.</p>
      <div class="bs-cta">
        ${unanimous[0] ? `<a class="btn btn-ok" href="${esc(checkPath(unanimous[0].slug))}">${esc(unanimous[0].name)} 검증하기 ${icon("arrowRight", "", 14)}</a>` : ""}
        <a class="btn btn-ghost" href="/ranking">순위 전체 보기 ${icon("arrowRight", "", 14)}</a>
      </div>
    </div>
    <ol class="bs-list">${unanimous.map((it, i) => `<li data-slide-item="${esc(it.slug)}"><span class="bs-n">${i + 1}</span><div class="bs-item"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><span>${esc(it.categoryLabel || it.category?.name || "")} · AI 6/6 추천</span></div></li>`).join("")}</ol>
  </article>`;

  const slideRising = `<article class="banner-slide bs-rising" data-slide="1" aria-label="기획전 2: 급상승 주목 제품">
    <div class="bs-copy">
      <p class="bs-kicker">기획전 ② · 급상승 주목</p>
      <h2 class="bs-title">지난주보다 순위가 오른 제품</h2>
      <p class="bs-desc">GenRank.com 카테고리 순위가 지난 에디션보다 올라간 제품이에요. 이번 주 새로 주목받는 순서로 정렬했습니다.</p>
      <div class="bs-cta">
        <a class="btn btn-ok" href="/explore?cat=all&amp;sort=trending#catalog">급상승 제품 보기 ${icon("arrowRight", "", 14)}</a>
      </div>
    </div>
    <ol class="bs-list">${rising.length ? rising.map((it, i) => `<li data-slide-item="${esc(it.slug)}"><span class="bs-n">${i + 1}</span><div class="bs-item"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><span>${esc(it.categoryLabel || it.category?.name || "")} · ▲ ${esc(it.delta)}계단 상승</span></div></li>`).join("") : `<li class="bs-empty">이번 주 상승 폭이 큰 제품을 모으고 있어요.</li>`}</ol>
  </article>`;

  const slideCategories = `<article class="banner-slide bs-categories" data-slide="2" aria-label="기획전 3: 광고 없는 쇼핑 카테고리">
    <div class="bs-copy">
      <p class="bs-kicker">기획전 ③ · 광고 없는 쇼핑 카테고리</p>
      <h2 class="bs-title">${esc(m.categories?.length || 0)}개 쇼핑 카테고리 · ${esc(allProducts.length)}개 제품</h2>
      <p class="bs-desc">전자기기·뷰티·패션·홈·식품·반려동물까지 실제 구매 가능한 제품만 담았어요. 카테고리별 AI 6곳 합의 순위와 인용 출처로 비교해 보세요.</p>
      <div class="bs-cta">
        <a class="btn btn-ok" href="/ranking">카테고리별 순위 보기 ${icon("arrowRight", "", 14)}</a>
        <a class="btn btn-ghost" href="/explore?cat=all&amp;sort=popular#catalog">전체 상품 보기 ${icon("arrowRight", "", 14)}</a>
      </div>
    </div>
    <ol class="bs-list">${topGroups.map((g, i) => {
      const gc = firstGroupCat(g.id);
      return `<li><span class="bs-n">${i + 1}</span><div class="bs-item"><a href="${esc(gc ? `/explore?cat=${encodeURIComponent(gc.key)}#catalog` : "/explore#catalog")}">${esc(g.name)}</a><span>제품 ${esc(g.count)}개</span></div></li>`;
    }).join("")}</ol>
  </article>`;

  const slides = [slideUnanimous, slideRising, slideCategories];
  const carousel = `<section class="main-banner" data-carousel aria-roledescription="carousel" aria-label="메인 기획전 배너">
    <div class="banner-track" data-carousel-track tabindex="0">
      ${slides.join("")}
    </div>
    <div class="banner-bar">
      <div class="banner-dots" aria-hidden="true">${slides.map((_, i) => `<button type="button" class="banner-dot${i === 0 ? " is-on" : ""}" data-carousel-dot="${i}" tabindex="-1"></button>`).join("")}</div>
      <span class="banner-ind" data-carousel-indicator aria-live="polite">1 / ${slides.length}</span>
      <div class="banner-btns">
        <button class="banner-arrow" type="button" data-carousel-prev aria-label="이전 배너"><span class="flip-x">${icon("arrowRight", "", 15)}</span></button>
        <button class="banner-arrow" type="button" data-carousel-next aria-label="다음 배너">${icon("arrowRight", "", 15)}</button>
        <button class="banner-pause" type="button" data-carousel-pause aria-pressed="false">일시정지</button>
      </div>
    </div>
  </section>`;

  const stripBanner = `<aside class="strip-banner" data-strip-banner aria-label="스토어 링크 직접 검증">
    <div class="sb-in">
      <div class="sb-copy"><p class="sb-kicker">${icon("link", "", 14)} 직접 검증</p><p class="sb-text"><strong>스토어 링크를 붙여넣으면</strong> 그 상품이 정말 AI 6곳이 추천한 제품인지 바로 판독해 드려요. 광고·후기 대신 합의 순위와 인용 출처로 확인하세요.</p></div>
      <a class="btn btn-ghost sb-cta" href="/verify">스토어 링크로 직접 검증하기 ${icon("arrowRight", "", 14)}</a>
    </div>
  </aside>`;

  const qs = (id, sId, p) => `/explore?cat=${encodeURIComponent(id)}&amp;sort=${encodeURIComponent(sId)}${p && p > 1 ? `&amp;page=${p}` : ""}#catalog`;
  const chips = tabs.map((t) => `<a class="cat-chip${t.id === tab.id ? " is-on" : ""}" href="${qs(t.id, sortId, 1)}"${t.id === tab.id ? ' aria-current="page"' : ""}>${esc(t.label)}<span class="cc-n">${esc(t.count)}</span></a>`).join("");
  const cards = items.map((it) => shopCard(it, prices, items)).join("");
  const start = (curPage - 1) * pageSize;
  const range = total ? `${start + 1}–${start + items.length} / 전체 ${total}개` : "0개";
  const pager = pages > 1 ? `<nav class="pager" aria-label="상품 페이지">
    ${curPage > 1 ? `<a class="btn btn-ghost btn-sm" href="${qs(tab.id, sortId, curPage - 1)}" data-page="prev">이전</a>` : `<span class="pager-ghost">이전</span>`}
    <span class="pager-pos" data-page-pos>${curPage} / ${pages}</span>
    ${curPage < pages ? `<a class="btn btn-ok btn-sm" href="${qs(tab.id, sortId, curPage + 1)}" data-load-more data-page="next">더 보기 ${icon("chevronDown", "", 14)}</a>` : `<span class="pager-end">마지막 페이지</span>`}
  </nav>` : "";

  const catalogHead = tab.id === "all" ? "전체 쇼핑 제품" : tab.name;
  const body = `<div class="wrap page-wrap page-explore-v3">
    ${banner(freshness, simQuery)}
    <header class="page-head page-head-explore">
      <p class="eyebrow">둘러보기 · ${esc(m.edition_label)}</p>
      <h1>광고 없이 고르는 인기 제품.</h1>
      <p class="lede">GenRank.com AI 6곳이 실제 답변에 넣은 쇼핑 제품을 카테고리별로 둘러봅니다. 카드를 누르면 3초 결론과 AI 6곳 합의·인용 출처·가격 비교로 이동합니다.</p>
    </header>
    ${carousel}
    ${stripBanner}
    <section class="explore-catalog" id="catalog" aria-label="쇼핑 상품">
      <div class="cat-head">
        <div><p class="eyebrow">상품 둘러보기 · ${esc(sortObj.label)}</p><h2>${esc(catalogHead)} <span class="cat-count" data-total-count>${esc(total)}개</span></h2></div>
        <form class="sort-form" method="get" action="/explore" data-sort-form>
          <input type="hidden" name="cat" value="${esc(tab.id)}">
          <label class="sr-only" for="sort">정렬</label>
          <select id="sort" name="sort" data-sort-select aria-label="정렬 방식">${SORTS.map((s) => `<option value="${s.id}"${s.id === sortId ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
          <button class="btn btn-ghost btn-sm" type="submit">적용</button>
        </form>
      </div>
      <nav class="cat-chips" aria-label="쇼핑 카테고리">${chips}</nav>
      <p class="result-range" data-result-range>${esc(range)}</p>
      <div class="shop-grid" data-shop-grid>${cards || `<p class="empty-note">이 카테고리의 제품이 아직 없어요.</p>`}</div>
      ${pager}
    </section>
    <p class="h-note">모든 순위·합의 지표는 GenRank.com ${esc(m.edition_label)} 실측값입니다. 썸네일은 Serper.dev Google Shopping이 연결되면 실제 상품 사진으로 바뀌며, 연결되지 않으면 가짜 이미지 없이 카테고리 아이콘·모노그램으로 표시합니다. 가격 슬롯도 연결 시 ‘최저가 ○○,○○○원 · 판매처’, 미연결 시 ‘가격 비교 ↗’로 동작합니다.</p>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: "둘러보기 — 팩트쇼핑", url: `${SITE.base}/explore`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    mainEntity: { "@type": "ItemList", itemListElement: items.slice(0, 10).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE.base}${checkPath(it.slug)}` })) },
  };
  return layout({
    snap,
    title: `둘러보기 — ${catalogHead} | 팩트쇼핑`,
    description: "광고 없이 AI 6곳 합의 순위와 인용 출처, 가격 비교로 쇼핑 제품을 둘러봅니다. 메인 기획전 배너, 카테고리 칩, 인기순·AI 합의 높은 순·급상승순 정렬을 지원합니다.",
    canonical: `${SITE.base}/explore${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`, ogImage: `${SITE.base}/og/home.png`, active: "explore", body, jsonLd, bodyClass: "page-explore",
  });
}

export function renderRanking({ snap, freshness, simQuery = "", prices = {}, cat = "all" }) {
  const m = snap.meta;
  const { tab, items, total } = rankItems(snap, cat);
  const tabs = categoryTabs(snap);
  const tabsHtml = tabs.map((t) => `<a class="tab${t.id === tab.id ? " is-on" : ""}" href="/ranking?cat=${encodeURIComponent(t.id)}"${t.id === tab.id ? ' aria-current="page"' : ""}>${esc(t.label)}</a>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head page-head-ranking">
      <p class="eyebrow">순위 · GenRank.com API v2 실측 · ${esc(m.edition_label)}</p>
      <h1>${esc(tab.title)}</h1>
      <p class="lede">AI 6곳이 실제 답변에 넣은 빈도(언급 수)와 평균 순위로 정렬한 이번 주 쇼핑 제품 순위입니다. 실제 구매 가능한 제품만 담았고, 각 카드의 가격 슬롯은 최저가가 연결되면 가격으로, 아니면 가격 비교 링크로 표시됩니다.</p>
      <p class="rank-count" data-rank-count>상위 ${esc(items.length)}개 표시 · 전체 ${esc(total)}개 · ${esc(tabs.length - 1)}개 쇼핑 카테고리</p>
    </header>
    <nav class="tabs tabs-scroll" aria-label="순위 카테고리">${tabsHtml}</nav>
    <section class="podium-sec" aria-label="${esc(tab.title)} 시상대">
      ${podiumHtml(items, prices)}
    </section>
    <p class="h-note">순위는 광고비·판매량이 아니라 GenRank.com ${esc(m.edition_label)}의 AI 6곳 답변 합의(언급 수 → 평균 순위 → GenRank 카테고리 순위)로 정한 값입니다. 출처: GenRank.com · 방법론 v${esc(m.methodology_version)}.</p>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "ItemList", name: tab.title, url: `${SITE.base}/ranking${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`,
    itemListElement: items.slice(0, 10).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE.base}${checkPath(it.slug)}` })),
  };
  return layout({
    snap,
    title: `${tab.title} — AI 6곳 합의 순위 | 팩트쇼핑`,
    description: `${tab.title}: GenRank.com AI 6곳 합의 순위와 인용 출처, 가격 슬롯을 시상대와 목록으로 확인합니다. 쇼핑 제품 카테고리 전용.`,
    canonical: `${SITE.base}/ranking${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`, ogImage: `${SITE.base}/og/home.png`, active: "ranking", body, jsonLd, bodyClass: "page-ranking",
  });
}

// "순위에 없음" screen: the product is not in the GenRank snapshot. Never jump to another brand —
// show the exact-query price/review slots and the same category's real AI 6/6 top 1-3 instead.
function unlistedSubject(snap, p, prices, reviews = null) {
  const m = snap.meta;
  const q = p.query || "";
  if (!q) {
    return `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>검색 결과</span></p>
    <header class="page-head"><p class="eyebrow">검증 결과 없음</p><h1>검색어가 비어 있어요.</h1><p class="lede">${esc(p.message || "상품명·브랜드명·장소명을 입력해 주세요.")}</p></header>
    <div class="empty-box"><p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "", quick: false, placeholder: "제품명 또는 스토어 링크 입력" })}</div>`;
  }
  const total = Number((m.counts && m.counts.products) || 0);
  const price = priceEntry(prices, q);
  const rec = unlistedRecommendations(snap, q, 3);
  const links = price.links || priceLinks(q);
  const rev = reviewLinks(q);
  const liveAmount = !!(price.configured && price.matched && price.amount);
  const liveRating = liveAmount && !!price.rating;
  const fsUnlisted = factScoreForUnlisted(liveAmount ? price : null, priceAmountsForCategory(rec.items || [], prices));
  const revLive = !!(reviews && reviews.configured && (((reviews.reviews || []).length) || ((reviews.videos || []).length)));
  const ratingBlock = liveRating
    ? `<p class="ul-rating" data-review-live data-review-rating="${esc(price.rating)}"><strong>평점 ${esc(Number(price.rating).toFixed(1))}</strong>${price.ratingCount ? ` · 리뷰 ${esc(Number(price.ratingCount).toLocaleString("ko-KR"))}건` : ""}<span>${esc(price.mall || "판매처")} 기준 · Serper.dev Google Shopping 실측 응답${price.delivery ? ` · ${esc(price.delivery)}` : ""}</span></p>`
    : `<p class="ul-rating-note">아직 실측 평점이 없어요. 가짜 별점·가짜 리뷰는 만들지 않습니다. 입력한 검색어 그대로 실제 후기를 확인하세요.</p>`;
  const reviewRows = revLive
    ? `<ul class="ul-revs" data-reviews-live data-review-count="${esc((reviews.reviews || []).length)}">
        ${(reviews.reviews || []).map((r) => `<li class="ul-rev" data-review-item>
          <a class="ul-rev-title" href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.title)} ${icon("arrowUpRight", "", 12)}</a>
          <span class="ul-rev-meta">${esc(r.kind || "웹")} · ${esc(r.domain || "")}${r.date ? ` · ${esc(r.date)}` : ""}</span>
          ${r.snippet ? `<p class="ul-rev-snip">${esc(r.snippet)}</p>` : ""}
        </li>`).join("")}
      </ul>
      ${(reviews.videos || []).length ? `<p class="kicker">실사용 리뷰 영상</p><ul class="ul-vids" data-videos-live data-video-count="${esc(reviews.videos.length)}">
        ${(reviews.videos || []).map((v) => `<li class="ul-vid" data-video-item>
          <a class="ul-rev-title" href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)} ${icon("arrowUpRight", "", 12)}</a>
          <span class="ul-rev-meta">${esc(v.channel || v.source || "YouTube")}${v.length ? ` · ${esc(v.length)}` : ""}${v.date ? ` · ${esc(v.date)}` : ""}</span>
        </li>`).join("")}
      </ul>` : ""}`
    : "";
  const reviewNote = reviews && reviews.error
    ? `<p class="ul-rating-note">리뷰 서비스가 지금 응답하지 않아요(${esc(String(reviews.error))}). 아래 직링크로 대신 확인해 주세요.</p>`
    : (reviews && reviews.configured && !revLive ? `<p class="ul-rating-note">Serper.dev에서 리뷰·영상을 찾지 못했어요. 아래 직링크로 확인해 주세요.</p>` : "");
  const linksBlock = `<div class="ul-links" ${revLive ? "data-review-more" : "data-review-links"}>
        <a class="btn btn-ghost" href="${esc(rev.naverBlog)}" target="_blank" rel="noopener" data-review-link="naver-blog">${icon("quote", "", 15)} 네이버 블로그 후기 ${icon("arrowUpRight", "", 13)}</a>
        <a class="btn btn-ghost" href="${esc(rev.youtube)}" target="_blank" rel="noopener" data-review-link="youtube">${icon("search", "", 15)} 유튜브 실사용 리뷰 ${icon("arrowUpRight", "", 13)}</a>
        <a class="btn btn-ghost" href="${esc(rev.danawa)}" target="_blank" rel="noopener" data-review-link="danawa">${icon("list", "", 15)} 다나와 상품의견 ${icon("arrowUpRight", "", 13)}</a>
      </div>`;
  const reviewsBody = `${ratingBlock}${reviewNote}${reviewRows}${linksBlock}`;
  const topCards = rec.items.map((it, i) => `<li class="alt-row ul-top" data-unlisted-top="${esc(it.slug)}">
      <span class="alt-rank">${i + 1}위</span>
      <div class="alt-body"><a class="alt-name ul-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><p class="alt-meta">${esc(it.category?.name || "")} · ${consensusPill(it)}</p></div>
      <div class="alt-side">${slotFor(it, prices, { size: "ps-sm" })}<a class="alt-link" href="${esc(checkPath(it.slug))}">검증 ${icon("arrowRight", "", 14)}</a></div>
    </li>`).join("");
  const catTitle = rec.category ? `${esc(rec.category.name)} · AI 6곳 합의 1~3위` : "비슷한 제품";
  const coupang = links.coupang || `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}`;
  return `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>${esc(q)}</span></p>
    <header class="page-head page-head-unlisted">
      <p class="eyebrow"><span class="kind-tag kind-unlisted" data-verdict="unlisted">순위에 없음</span> · GenRank ${esc(m.edition_label)} 기준 ${esc(total)}개 제품 목록</p>
      <h1>‘${esc(q)}’${josaKo(q, "은는")} 아직 GenRank ${esc(total)}개 검증 목록에 없는 제품이에요.</h1>
      <p class="lede"><strong>순위에 없음</strong> — AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품입니다. 비슷한 이름의 다른 브랜드 제품으로 보내지 않고 여기서 멈췄어요.</p>
    </header>
    <section class="conclusion tone-none" data-unlisted-verdict aria-label="순위에 없음 판정">
      <div class="conclusion-top">
        <div class="conclusion-main">
          <p class="kicker">판정</p>
          <p class="conclusion-badge"><span class="cb-ic">${icon("alert", "", 20)}</span><strong class="cb-label">순위에 없음</strong><span class="cb-sub">AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품</span></p>
          <p class="conclusion-reason">GenRank.com ${esc(m.edition_label)} 기준 ${esc(total)}개 쇼핑 제품 목록에서 ‘${esc(q)}’${josaKo(q, "을를")} 찾지 못했어요. 다른 브랜드 제품으로 대신 연결하지 않습니다.</p>
        </div>
      </div>
      ${factScoreBlock(fsUnlisted)}
    </section>

    <section class="sec-tight" data-unlisted-reviews>
      <div class="sec-head"><p class="eyebrow">리뷰 · 평가</p><h2>‘${esc(q)}’ 리뷰와 평가</h2></div>
      <div class="panel">
        ${reviewsBody}
        <p class="h-note">Serper.dev Google Shopping 응답에 <code>rating</code>·<code>ratingCount</code>가 있으면 실제 평점·리뷰 수·판매처를 표시합니다. 실사용 후기·영상은 <code>/api/reviews</code>(Serper.dev <code>/search</code>·<code>/videos</code>, 72시간 캐시, <code>/images</code> 미사용)가 연결되면 제목·출처·링크만 보여 주고, 키 연결 전이거나 평점·결과가 없으면 입력한 검색어 그대로 여는 외부 후기 바로가기만 안내합니다.</p>
      </div>
    </section>

    <section class="sec-tight" data-unlisted-price>
      <div class="sec-head"><p class="eyebrow">최저가 · 가격 비교</p><h2>‘${esc(q)}’ 가격 비교</h2></div>
      <div class="panel">
        <div class="ul-price-row">${priceSlot(price, { size: "ps-lg" })}</div>
        <div class="ul-links" data-unlisted-price-links>
          <a class="btn btn-ghost" href="${esc(links.naver)}" target="_blank" rel="noopener" data-price-link="naver">네이버 쇼핑에서 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(links.danawa)}" target="_blank" rel="noopener" data-price-link="danawa">다나와에서 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(coupang)}" target="_blank" rel="noopener" data-price-link="coupang">쿠팡에서 보기 ${icon("arrowUpRight", "", 13)}</a>
        </div>
        <p class="h-note">검색어 ‘${esc(q)}’ 그대로 조회합니다. Serper.dev Google Shopping(<code>SERPER_API_KEY</code>)이 연결되면 이 슬롯이 실제 최저가·판매처·평점으로 바뀝니다.</p>
      </div>
    </section>

    <section class="sec-tight" data-unlisted-category="${esc(rec.category ? rec.category.key : "")}">
      <div class="sec-head"><p class="eyebrow">같은 카테고리 추천</p><h2>${catTitle}</h2></div>
      <p class="h-note">‘${esc(q)}’의 순위가 아니라, 같은 카테고리에서 GenRank.com ${esc(m.edition_label)} AI 6곳이 합의한 상위 제품입니다. 비교 참고용으로 보여 드려요.</p>
      <div class="panel"><ol class="alts ul-tops">${topCards || `<li class="alt-empty">이 카테고리의 추천을 찾지 못했어요.</li>`}</ol></div>
      <div class="cta-row">${rec.category ? `<a class="btn btn-ghost" href="/ranking?cat=${encodeURIComponent(rec.category.key)}">${esc(rec.category.name)} 순위 전체 보기 ${icon("arrowRight", "", 14)}</a>` : ""}<a class="btn btn-ghost" href="/explore">둘러보기</a></div>
    </section>

    <div class="empty-box">
      <p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "", quick: false, placeholder: "제품명 또는 스토어 링크 입력" })}
    </div>`;
}

export function renderCheck({ snap, payload: p, freshness, simQuery = "", canonical, prices = {}, reviews = null }) {
  const related = relatedChecks(snap, p, 4);
  const scorePeers = p.matched
    ? [...(p.alternatives || []).map((a) => findAltItem(snap, a)).filter(Boolean), ...related]
    : [];
  const factScore = p.matched ? factScoreForItem(p, prices, scorePeers) : null;
  const title = p.matched
    ? `${p.name} — ${p.category.name} AI 6곳 합의 ${p.category.rank}위 | 팩트쇼핑`
    : `‘${p.query}’ — 순위에 없음 | 팩트쇼핑`;
  const cs = p.consensus || {};
  const totalProducts = Number((snap.meta.counts && snap.meta.counts.products) || 0);
  const description = p.matched
    ? `${p.name}: AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳이 답에 넣은 ${p.category.name} ${p.category.rank}위/${p.category.total}. 인용 출처 ${(p.citation && p.citation.domain) || (p.sources[0] && p.sources[0].domain) || "GenRank.com"} · 최저가 비교 · 출처: GenRank.com ${p.editionLabel || ""}.`
    : `‘${p.query}’${josaKo(p.query, "은는")} 아직 GenRank ${totalProducts}개 검증 목록에 없는 제품이에요. 순위에 없음 — AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품입니다. 정확한 검색어 그대로의 가격 비교·리뷰 바로가기와 같은 카테고리 AI 6곳 합의 1~3위를 보여 드립니다.`;
  const hasOg = !!(p.slug && Array.isArray(snap.meta.og_slugs) && snap.meta.og_slugs.includes(p.slug));
  const og = hasOg ? `${SITE.base}/og/check-${p.slug}.png` : `${SITE.base}/og/check.png`;
  const subject = p.matched ? `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>${esc(p.name)}</span></p>
    <header class="page-head">
      <p class="eyebrow"><span><span class="kind-tag">${esc(KIND_LABEL[p.kind] || "제품")}</span> · ${esc(p.category.name)} · ${esc(p.editionLabel || "")}</span></p>
      <h1>${esc(p.name)}</h1>
      <p class="lede">${esc(p.blurb || `${esc(p.category.name)} 카테고리에서 GenRank.com이 매주 측정한 AI 6곳의 합의 순위와 인용 출처입니다.`)}</p>
    </header>
    ${conclusionCard(p, prices, factScore)}
    <h2 class="result-h2">AI 6곳 합의 순위</h2>
    ${verdictCard(p)}` : unlistedSubject(snap, p, prices, reviews);
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    ${subject}
    ${p.matched ? trendPanel(p) : ""}
    ${p.matched ? actionSections(snap, p, prices) : ""}
  </div>
  ${p.matched ? `<section class="band sec-related"><div class="wrap">
    <div class="sec-head"><p class="eyebrow">다른 제품</p><h2>함께 비교하면 좋은 항목</h2></div>
    <div class="item-grid item-grid-4">${related.map((it) => itemCard(it, prices)).join("")}</div>
    <div class="related-cta"><a class="btn btn-ghost" href="/verify">다른 제품 검증하기</a><a class="btn btn-ghost" href="/explore">둘러보기</a><a class="btn btn-ghost" href="/ranking">순위 보기</a></div>
  </div></section>` : ""}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: canonical,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    about: p.matched ? { "@type": "Thing", name: p.name, description: `${p.category.name} GenRank 순위 ${p.category.rank}위 / ${p.category.total}` } : undefined,
    publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({ snap, title, description, canonical, ogImage: og, ogType: "article", active: p.matched ? "verify" : "", body, jsonLd, bodyClass: "page-check" });
}

const URL_FAIL_REASON = {
  blocked: "쇼핑몰이 자동 조회를 막았어요(봇 차단·보안 확인).",
  login: "쇼핑몰이 로그인·보안 확인을 요구해 상품명을 읽지 못했어요.",
  "rate-limited": "쇼핑몰이 요청을 일시적으로 제한했어요(429).",
  http: "쇼핑몰이 오류로 응답했어요.",
  timeout: "쇼핑몰 응답이 4초 안에 오지 않았어요.",
  "no-title": "페이지에서 상품명(제목)을 찾지 못했어요.",
  "content-type": "링크가 상품 페이지(HTML)가 아니에요.",
  host: "이 쇼핑몰은 자동으로 상품명을 읽을 수 없어요.",
  network: "쇼핑몰에 연결하지 못했어요.",
};

export function renderUrlUnreadable({ snap, freshness, simQuery = "", inputUrl = "", host = "", reason = "blocked" }) {
  const why = URL_FAIL_REASON[reason] || "링크에서 상품명을 읽지 못했어요.";
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>링크 확인</span></p>
    <header class="page-head">
      <p class="eyebrow">링크 확인 · 상품명을 읽지 못했어요</p>
      <h1>링크에서 상품명을 읽지 못했어요.</h1>
      <p class="lede"><strong>링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요.</strong> ${esc(why)} 엉뚱한 상품으로 연결하지 않도록 여기서 멈췄어요.</p>
    </header>
    <div class="url-fail-box" data-url-unreadable data-host="${esc(host)}" data-reason="${esc(reason)}">
      <p class="kicker">붙여넣은 링크</p>
      <p class="url-fail-url">${esc(inputUrl)}</p>
      <p class="url-fail-host">${esc(host || "알 수 없는 주소")} · ${esc(why)}</p>
      <p class="kicker">상품명을 직접 입력해 검증</p>
      ${searchForm(snap, { id: "q-direct", quick: false, placeholder: "상품명 직접 입력 (예: 갤럭시 S26 울트라)", button: "직접 검증" })}
    </div>
    <div class="cta-row" style="margin-top:18px">
      <a class="btn btn-ghost" href="/explore">인기 제품 둘러보기 ${icon("arrowRight", "", 14)}</a>
      <a class="btn btn-ghost" href="/ranking">이주의 순위 보기 ${icon("arrowRight", "", 14)}</a>
    </div>
    <p class="h-note">스마트스토어의 판매자 아이디나 쿠팡 상품 번호처럼 주소에 있는 숫자·영문 조각을 상품명으로 추측하지 않습니다. 상품명을 입력하면 AI 6곳 합의 순위와 인용 출처, 가격 비교를 바로 보여 드려요.</p>
  </div>`;
  return layout({
    snap,
    title: "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요 | 팩트쇼핑",
    description: "붙여넣은 스토어 링크에서 상품명을 읽지 못했습니다. 엉뚱한 상품으로 보내지 않고 상품명 직접 입력을 안내합니다.",
    canonical: `${SITE.base}/verify`, ogImage: `${SITE.base}/og/check.png`, active: "verify", body, bodyClass: "page-check page-url-fail",
  });
}

export function renderExtension({ snap, freshness, simQuery = "" }) {
  const steps = [
    ["1", "zip 내려받기", `아래 버튼으로 <code>${esc(SITE.zipName)}</code>을 내려받습니다.`],
    ["2", "압축 풀기", "파일 관리자에서 압축을 풀면 <code>factbadge-extension-v1.0.0</code> 폴더가 생깁니다. 폴더째로 있어야 합니다."],
    ["3", "확장 프로그램 화면 열기", "크롬·엣지·웨일 주소창에 <code>chrome://extensions</code> 입력(엣지는 <code>edge://extensions</code>)."],
    ["4", "개발자 모드 켜기", "화면 오른쪽 위 ‘개발자 모드’ 스위치를 켭니다."],
    ["5", "압축해제된 확장 로드", "‘압축해제된 확장 프로그램을 로드’를 눌러 압축을 푼 <code>factbadge-extension-v1.0.0</code> 폴더를 고릅니다."],
  ].map(([n, t, d]) => `<li class="ins-step"><span class="ins-n">${n}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join("");
  const sites = EXT_SITES.map((s) => `<tr><td><strong>${esc(s.name)}</strong></td><td><code>${esc(s.host)}</code></td><td>${esc(s.where)}</td></tr>`).join("");
  const faq = QUESTIONS_FAQ.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head page-head-ext">
      <p class="eyebrow">크롬 확장 프로그램 · Manifest V3 · v${esc(SITE.extVersion)}</p>
      <h1>광고 옆에 붙는 <span class="h1-mark">팩트쇼핑 배지</span>.</h1>
      <p class="lede">쿠팡·네이버 쇼핑에서 상품을 볼 때, 네이버 지도·카카오맵에서 장소를 찾을 때 — 상품명·장소명 옆에 <strong>AI 6곳 합의 순위 · 출처 보기</strong> 배지가 조용히 붙습니다. 누르면 인용 출처 1줄과 대체 1위가 열립니다.</p>
      <div class="cta-row">
        <a class="btn btn-ok btn-lg" href="${SITE.zip}" download>${icon("download", "", 18)} 크롬 확장 프로그램 내려받기 <span class="btn-sub">${esc(SITE.zipName)}</span></a>
        <a class="btn btn-ghost btn-lg" href="#sim">배지 미리보기 ${icon("arrowRight", "", 15)}</a>
      </div>
      <p class="h-note">Chrome · Edge · Whale 등 Chromium 기반 브라우저에서 동작합니다. GenRank API 키는 확장 프로그램에 들어 있지 않고 팩트쇼핑 Worker에만 있습니다.</p>
    </header>

    <section class="sec-tight" id="sim">
      <div class="sec-head"><p class="eyebrow">배지 미리보기</p><h2>상품명·장소명 옆에 이렇게 붙습니다</h2></div>
      ${simulator(snap, { id: "sim-ext" })}
    </section>

    <section class="sec-tight" id="install">
      <div class="sec-head"><p class="eyebrow">설치 방법</p><h2>5단계, 1분이면 끝납니다</h2></div>
      <ol class="ins-steps">${steps}</ol>
      <div class="callout">${icon("info", "", 17)}<p>크롬 웹 스토어에 올리지 않은 <strong>압축해제(개발자) 설치</strong> 방식이라, 처음 설치나 업데이트 때 위 5단계만 한 번 하면 됩니다. 설치 후 쿠팡 상품 페이지를 새로고침하면 상품명 옆에 배지가 나타납니다.</p></div>
    </section>

    <section class="sec-tight" id="where">
      <div class="sec-head"><p class="eyebrow">동작하는 곳</p><h2>어디에 붙나요</h2></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>사이트</th><th>호스트</th><th>붙는 위치</th></tr></thead><tbody>${sites}</tbody></table></div>
      <p class="h-note">그 외 사이트에서는 동작하지 않습니다. 확장 아이콘을 눌러 열리는 팝업에서는 현재 탭의 상품·장소 이름으로 바로 판독하거나 직접 검색할 수 있습니다.</p>
    </section>

    <section class="sec-tight" id="popup">
      <div class="sec-head"><p class="eyebrow">팝업</p><h2>툴바 아이콘을 누르면</h2></div>
      <div class="grid-2">
        <div class="panel"><h3>현재 탭 빠른 판독</h3><p>지금 보고 있는 쿠팡·네이버 쇼핑·지도 페이지의 제목에서 상품·장소 이름을 뽑아 자동으로 판독합니다. 결과에는 카테고리 순위, 6곳 언급 수, 인용 출처 1줄, 대체 1위, GenRank 원문 링크가 나옵니다.</p></div>
        <div class="panel"><h3>직접 검색</h3><p>지원 사이트가 아닐 때도 팝업 입력창에 상품·브랜드·장소 이름을 넣으면 같은 결과 카드를 보여 줍니다. 모든 카드에 <strong>출처: GenRank.com</strong>과 측정 주가 함께 표시됩니다.</p></div>
      </div>
    </section>

    <section class="sec-tight" id="privacy">
      <div class="sec-head"><p class="eyebrow">권한과 개인정보</p><h2>무엇을 읽고, 무엇을 보내나</h2></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>권한</th><th>이유</th></tr></thead><tbody>
        <tr><td><code>activeTab</code></td><td>팝업을 열었을 때 현재 탭의 제목·주소에서 상품·장소 이름만 읽습니다.</td></tr>
        <tr><td><code>storage</code></td><td>같은 페이지에서 5분 안에 같은 이름을 다시 묻지 않도록 마지막 판독만 이 브라우저에 잠시 저장합니다.</td></tr>
        <tr><td><code>factbadge.helpaboutflux.workers.dev</code></td><td>상품·장소 이름 한 줄을 <code>/api/badge</code>로 보내 판독 결과를 받습니다. GenRank API 키는 Worker에만 있습니다.</td></tr>
        <tr><td>쿠팡·네이버 쇼핑·네이버 지도·카카오맵 호스트</td><td>해당 페이지의 상품명·장소명 옆에 배지를 붙입니다.</td></tr>
      </tbody></table></div>
      <p class="h-note">방문 기록 수집·광고·계정 없음. 읽은 이름과 판독 결과 외의 정보는 보내지 않습니다.</p>
    </section>

    <section class="sec-tight" id="faq">
      <div class="sec-head"><p class="eyebrow">자주 묻는 질문</p><h2>설치 전에 확인하세요</h2></div>
      <div class="faqs">${faq}</div>
    </section>

    <section class="sec-tight" id="files">
      <div class="sec-head"><p class="eyebrow">구성 파일 · v${esc(SITE.extVersion)}</p><h2>확장 프로그램 안에는 무엇이 들어 있나</h2></div>
      <div class="file-list"><code>manifest.json</code><code>content.js</code><code>popup.html</code><code>popup.js</code><code>icons/icon16.png · 32 · 48 · 128</code></div>
      <p class="h-note">모든 호출은 팩트쇼핑 Worker의 <code>/api/badge?q=이름</code> 하나로만 나갑니다. 시크릿·API 키 노출 0건.</p>
    </section>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: "팩트쇼핑 크롬 확장 프로그램", operatingSystem: "Chrome, Edge, Whale (Manifest V3)",
    applicationCategory: "BrowserApplication", softwareVersion: SITE.extVersion, downloadUrl: `${SITE.base}${SITE.zip}`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" }, description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처를 띄우는 확장 프로그램.",
  };
  return layout({
    snap,
    title: "크롬 확장 프로그램 — 광고 옆 AI 6곳 합의 순위 배지 | 팩트쇼핑",
    description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처 1줄을 띄우는 크롬 확장 프로그램(MV3). zip 내려받기와 5단계 설치 안내.",
    canonical: `${SITE.base}/extension`, ogImage: `${SITE.base}/og/extension.png`, active: "extension", body, jsonLd,
  });
}

export function renderAbout({ snap, freshness, simQuery = "" }) {
  const m = snap.meta;
  const W = FACT_SCORE_WEIGHTS;
  const models = (m.models || []).map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.provider)}</span></li>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head">
      <p class="eyebrow">소개 · 데이터 · 방법론</p>
      <h1>광고 대신, <span class="h1-mark">AI 6곳의 합의</span>와 <span class="h1-mark">인용 출처</span>.</h1>
      <p class="lede">팩트쇼핑(FACT shopping)은 쇼핑 탐색 흐름 한가운데에 GenRank.com의 실측 AI 추천 데이터를 가져다 놓는 제품 검증 서비스입니다. 제품명이나 스토어 링크를 넣으면 3초 결론, AI 6곳 합의 순위, 인용 출처 1줄, 대체 1위, 구매 전 체크리스트, 그리고 연결된 경우 최저가까지 한 화면에 보여 줍니다.</p>
    </header>

    <section class="sec-tight">
      <h2>무엇을 보여 주나</h2>
      <div class="grid-2">
        <div class="panel"><h3>3초 결론 + 바로 할 일</h3><p>결과 맨 위에 ‘추천 신뢰 높음(믿고 볼 후보)’, ‘대체 1위와 비교 추천’, ‘AI 언급 적음 — 광고·후기 주의’ 같은 결론 배지와 ① 대체 1위와 비교 ② 최저가 · 실구매 후기 확인 ③ 구매 전 체크 저장 버튼을 배치합니다.</p></div>
        <div class="panel"><h3>AI 6곳 합의</h3><p>GenRank.com이 매주 측정하는 한국어 색인 AI 6곳의 답변을 문항별로 봅니다. 이 항목을 답에 넣은 AI가 몇 곳인지, 평균 순위가 몇 위인지, 1순위로 꼽은 곳이 몇 곳인지 보여 줍니다.</p></div>
        <div class="panel"><h3>인용 출처 1줄</h3><p>이 항목을 상위에 꼽은 AI 답변이 실제로 참조한 페이지 URL·제목·도메인을 보여 줍니다. 답변이 참조한 도메인 통계와 ‘더 보기’도 함께 표시합니다.</p></div>
        <div class="panel"><h3>가격 슬롯 · 최저가</h3><p>Serper.dev Google Shopping이 연결되면 ‘최저가 ○○,○○○원 · 판매처’와 대체 판매처·평점·상품 이미지를 검증 결과·둘러보기·순위 시상대·오늘의 대결·대체 추천 카드에 모두 표시합니다. 연결되지 않거나 응답이 느린 경우에도 숫자를 지어내지 않고 ‘가격 비교 ↗’(네이버 쇼핑·다나와 검색)만 보여 줍니다.</p></div>
      </div>
    </section>

    <section class="sec-tight" id="fact-score">
      <h2>팩트 점수 (100점 만점) — 공식 산정 방식</h2>
      <p class="h-note">팩트 점수 v${esc(FACT_SCORE_VERSION)}은 네 가지 항목을 합산한 100점 만점 종합 점수입니다. 측정할 수 없는 항목은 숫자를 만들지 않고, 측정 가능한 항목만으로 100점 환산해 <strong>잠정</strong> 배지와 산출 근거를 함께 표시합니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>배점</th><th>산정식</th><th>데이터 출처</th></tr></thead><tbody>
        <tr><td>AI 6곳 합의</td><td><strong>${W.ai}점</strong></td><td>언급한 AI 수(0~6) × 30/6 (최대 30) + 평균 순위 점수 20 × (1 − (평균 순위 − 1)/9) (최대 20). AI 0/6 언급이면 정확히 0점.</td><td>GenRank.com API v2 실측 (언급 수·평균 순위)</td></tr>
        <tr><td>순위 안정성</td><td><strong>${W.stability}점</strong></td><td>최근 4주 순위 변화 8 × (변화 + 4)/8 (최대 8, 4계단 상승 이상 만점) + 4주 평균 순위 수준 7 × (1 − (평균 − 1)/19) (최대 7). 4주 이력이 2주 미만이면 채점하지 않고 ‘미확인’.</td><td>GenRank.com API v2 4주 추이(trend)</td></tr>
        <tr><td>가격 경쟁력</td><td><strong>${W.price}점</strong></td><td>같은 카테고리 가격 중앙값 대비 저렴한 비율 rel = (중앙값 − 최저가) / 중앙값 → 10 + rel×50, 0~20으로 제한. 같은 카테고리 가격 표본이 3개 미만이면 채점하지 않음.</td><td>Serper.dev Google Shopping 최저가 (<code>SERPER_API_KEY</code> 연결 후)</td></tr>
        <tr><td>실구매 평가</td><td><strong>${W.rating}점</strong></td><td>평점 10 × (rating − 3)/2 (0~10, 3.0 미만은 0·5.0 만점) + 리뷰 수 신뢰 가중치 5 × log10(1+ratingCount)/log10(1001). 평점이 없으면 채점하지 않음.</td><td>Serper.dev Google Shopping rating·ratingCount (<code>SERPER_API_KEY</code> 연결 후)</td></tr>
      </tbody></table></div>
      <ul class="bullets">
        <li><strong>잠정 환산</strong>: <code>SERPER_API_KEY</code> 미연결이거나 가격·평점·4주 이력이 없으면 없는 숫자를 지어내지 않고, 측정 가능한 항목(예: AI 합의 50 + 순위 안정성 15 = 65점)만으로 100점 환산해 <strong>잠정</strong>으로 표시합니다. 예: AI 6곳 중 6곳 · 47.4/50 + 안정성 11.8/15 · 가격·평점 미연결 → 측정 가능 65점 만점 기준 91.1점(잠정).</li>
        <li><strong>AI 0/6 · 순위에 없음</strong>: AI 6곳이 한 번도 언급하지 않았거나 GenRank 983개 목록에 없는 제품은 AI 합의 <strong>0/50</strong>으로 처리합니다. 가짜 점수는 만들지 않습니다.</li>
        <li><strong>밴드</strong>: 80점 이상 ‘매우 높음’ · 65점 이상 ‘높음’ · 50점 이상 ‘보통’ · 35점 이상 ‘낮음’ · 그 미만 ‘매우 낮음’.</li>
        <li><strong>표시 위치</strong>: 검증 결과의 3초 결론 카드, <code>/ranking</code> 시상대·목록, <code>/explore</code> 상품 카드, <code>순위에 없음</code> 화면. 점수는 <code>data-fact-score-value</code>·<code>data-fact-provisional</code> 속성으로도 노출됩니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>스토어 링크는 이렇게 처리합니다</h2>
      <ul class="bullets">
        <li>추적·제휴 파라미터(<code>NaPm</code>, <code>ct</code>, <code>nl-au</code>, <code>utm_*</code>, <code>n_*</code> 등)를 지웁니다.</li>
        <li>스마트스토어 <code>smartstore.naver.com/{seller}/products/{id}</code>, 브랜드스토어 <code>brand.naver.com/{seller}/products/{id}</code>, <code>coupang.com/vp/products/{id}</code> 같은 상품 링크에서 <strong>판매자 슬러그·상품 번호를 상품명으로 사용하지 않습니다</strong>.</li>
        <li>허용된 쇼핑몰 호스트에 한해 4초 타임아웃으로 페이지의 <code>og:title</code>/<code>&lt;title&gt;</code>을 읽어 실제 상품명을 추출합니다. 그 밖의 호스트는 가져오지 않습니다.</li>
        <li>봇 차단·429·타임아웃 등으로 상품명을 읽지 못하면 <strong>엉뚱한 상품으로 리다이렉트하지 않고</strong> “링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요” 화면을 보여 줍니다.</li>
        <li>스냅샷 매칭은 엄격 기준(정확한 이름·별칭, 길이를 제한한 포함 관계, 모든 핵심 토큰 일치)만 통과시키며, ‘케이스·필름·중고’ 같은 수식어가 붙은 질의는 본품으로 매핑하지 않습니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>최저가 연동 · Serper.dev Google Shopping</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>
        <tr><td>엔드포인트</td><td><code>GET /api/price?q=상품명</code> → Worker가 <code>POST https://google.serper.dev/shopping</code> 조회 (<code>gl=kr</code> · <code>hl=ko</code> · <code>num=10</code>)</td></tr>
        <tr><td>시크릿</td><td><code>SERPER_API_KEY</code> (Cloudflare Worker 시크릿 — 클라이언트 JS·크롬 확장에는 시크릿 0건)</td></tr>
        <tr><td>캐시</td><td><strong>72시간</strong> Cache API(<code>caches.default</code>, <code>max-age=259200</code>) + 보조 KV(<code>PRICE_CACHE</code>, 무료 네임스페이스) — 같은 상품명은 72시간 동안 다시 호출하지 않아 무료 2,500회를 아낍니다. 미설정·인증 오류·429·5xx·타임아웃 응답은 장기 캐시하지 않습니다.</td></tr>
        <tr><td>응답 필드</td><td>최저가(<code>amount</code>·<code>amountText</code>) · 판매처(<code>mall</code>) · 대표 이미지(<code>image</code>) · 평점·리뷰 수(<code>rating</code>·<code>ratingCount</code>) · 배송(<code>delivery</code>) · 대체 판매처 최대 3곳(<code>alternates</code>) · 대체 링크(<code>fallbackLinks</code>)</td></tr>
        <tr><td>표시 형식</td><td>연결 시 <code>최저가 ○○,○○○원 · 판매처</code> + 대체 판매처 / 미연결·미일치 시 <code>가격 비교 ↗</code> (네이버 쇼핑 · 다나와)</td></tr>
        <tr><td>타임아웃 · 오류</td><td>6초 타임아웃 · 401/403/429/5xx/네트워크 오류 시 화면을 멈추지 않고 정직한 폴백(<code>가격 비교 ↗</code>)과 안내 문구를 표시합니다.</td></tr>
        <tr><td>정직성 규칙</td><td>가짜 가격·임의 숫자·가짜 이미지 0건. 케이스·필름·거치대·중고·리퍼 상품은 최저가 후보에서 제외하고, 상품명 토큰 60% 이상이 실제 제목에 있는 상품만 사용합니다. 원화(₩·원)가 아닌 가격은 환율로 추정하지 않고 제외합니다.</td></tr>
      </tbody></table></div>
      <p class="h-note">시크릿 설정: <code>wrangler secret put SERPER_API_KEY</code> — 코드 수정 없이 모든 가격 슬롯이 즉시 최저가로 바뀝니다. 네이버 쇼핑 검색 Open API는 2026-07-31 완전 종료돼 대체 API가 없으며, 팩트쇼핑은 이전 <code>NAVER_CLIENT_ID</code>·<code>NAVER_CLIENT_SECRET</code> 대신 Serper.dev Google Shopping을 사용합니다.</p>
    </section>

    <section class="sec-tight">
      <h2>AI 6곳 패널</h2>
      <ul class="model-list">${models}</ul>
      <p class="h-note">GenRank.com이 이번 주 에디션(${esc(m.edition_label)})에 측정한 모델입니다. 방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}.</p>
    </section>

    <section class="sec-tight">
      <h2>사용한 GenRank.com API v2 경로</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>용도</th><th>엔드포인트</th><th>쓰는 곳</th></tr></thead><tbody>
        <tr><td>완료 주차·신선도 확인</td><td><code>GET /runs?language=ko&amp;weeks=2</code></td><td>Worker 1시간 캐시 · 화면 상단 안내</td></tr>
        <tr><td>쇼핑 제품 카테고리 목록</td><td><code>GET /categories?language=ko&amp;limit=1000</code></td><td>스냅샷 카탈로그 구축(${esc(m.categories?.length || 0)}개 쇼핑 카테고리 · ${esc(m.counts?.products || 0)}개 제품)</td></tr>
        <tr><td>카테고리 순위(제품·가격대)</td><td><code>GET /categories/{key}/rankings?language=ko&amp;limit=10</code></td><td>순위·대체 1위·지난주 순위</td></tr>
        <tr><td>카테고리 질문 목록</td><td><code>GET /categories/{key}/questions?language=ko</code></td><td>제품별 대표 AI 질문 선택</td></tr>
        <tr><td>카테고리 4주 추이</td><td><code>GET /categories/{key}/history?language=ko&amp;weeks=4&amp;top=10</code></td><td>최근 4주 순위 변화</td></tr>
        <tr><td>이름 → 항목 찾기</td><td><code>GET /entities/search?q=…&amp;language=ko</code></td><td><code>/api/badge</code> 실시간 판독</td></tr>
        <tr><td>항목 요약(카테고리 순위·질문·함께 언급·인용 도메인·4주 추이)</td><td><code>GET /entities/{id}/overview?language=ko</code></td><td><code>/api/badge</code> 실시간 판독</td></tr>
        <tr><td>질문별 AI 6곳 답변·순위·인용 URL</td><td><code>GET /questions/{slug}/results?language=ko</code></td><td>합의 계산·인용 출처 1줄</td></tr>
        <tr><td>카테고리 상위 후보(대체 1위)</td><td><code>GET /categories/{key}/rankings?language=ko&amp;limit=10</code></td><td>스냅샷 빌드(판독 카드)</td></tr>
      </tbody></table></div>
      <p class="h-note">API 키는 Cloudflare Worker 시크릿(<code>GENRANK_API_KEY</code>)에만 저장합니다. 웹 페이지·크롬 확장·공개 저장소 어디에도 키가 없습니다.</p>
    </section>

    <section class="sec-tight">
      <h2>캐시·신선도·폴백</h2>
      <ul class="bullets">
        <li>같은 이름의 판독은 5분 동안 Cache API에서 바로 돌려주고, 이후에는 GenRank의 강한 <code>ETag</code>로 <code>If-None-Match</code> 재검증합니다(304면 본문 0).</li>
        <li><code>/api/badge</code> 응답도 자체 <code>ETag</code>를 가져 조건부 요청에 304로 답합니다.</li>
        <li>GenRank가 429(요청 한도)·503·네트워크 오류를 반환하면 직전 정상 응답, 없으면 빌드 시점 스냅샷(${esc(m.edition_label)})으로 같은 화면을 그리고 상단에 폴백 안내를 띄웁니다.</li>
        <li><code>?sim=error</code>를 붙이면 API를 호출하지 않고 같은 폴백 안내를 재현합니다. 페이지·<code>/api/badge</code> 모두 지원.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>합의 지표 계산</h2>
      <ul class="bullets">
        <li><strong>언급 수</strong>: AI 6곳의 답변 중 이 항목을 상위에 올린 곳의 수.</li>
        <li><strong>평균 순위</strong>: 언급한 AI들의 항목 순위 평균. <strong>1순위</strong>: 이 항목을 1위로 꼽은 AI 수.</li>
        <li><strong>GenRank 카테고리 순위</strong>: GenRank.com이 카테고리 안에서 산출한 주간 순위와 점수(공식 순위는 GenRank.com 원문 참고).</li>
        <li><strong>순위 탭 정렬</strong>: 언급 수 → 평균 순위 → GenRank 카테고리 순위 → 점수 순으로 정렬한 스냅샷 실측값입니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>개인정보</h2>
      <ul class="bullets">
        <li>계정·로그인 없음. 개인 기록은 브라우저의 <code>localStorage</code> 키 <code>factbadge.v1</code>(체크리스트)에만 저장됩니다.</li>
        <li>크롬 확장은 지원 사이트의 상품명·장소명 한 줄만 팩트쇼핑 Worker로 보냅니다. 방문 기록·쿠키는 보내지 않습니다.</li>
        <li>GenRank.com 공식 앱이 아닌 별도 도구이며, 모든 판독 카드·배지에 <strong>출처: GenRank.com</strong>을 표시합니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <div class="cta-row">
        <a class="btn btn-ok" href="${SITE.zip}" download>${icon("download", "", 17)} 크롬 확장 프로그램 내려받기</a>
        <a class="btn btn-ghost" href="/extension">설치 안내</a>
        <a class="btn btn-ghost" href="${SITE.grApiPage}" target="_blank" rel="noopener">GenRank 데이터 API ${icon("arrowUpRight", "", 14)}</a>
      </div>
    </section>
  </div>`;
  return layout({
    snap,
    title: "소개 — 데이터·방법론·가격 연동 | 팩트쇼핑",
    description: "팩트쇼핑이 GenRank.com API v2의 AI 6곳 합의 순위·인용 출처를 어떻게 읽고, 스토어 링크를 안전하게 처리하며, Serper.dev Google Shopping 최저가를 정직하게 표시하는지 설명합니다.",
    canonical: `${SITE.base}/about`, ogImage: `${SITE.base}/og/about.png`, active: "about", body,
  });
}

export function renderNotFound(snap) {
  const body = `<div class="wrap page-wrap"><header class="page-head"><p class="eyebrow">404</p><h1>이 페이지를 찾지 못했어요.</h1><p class="lede">주소를 다시 확인하거나 홈에서 제품·브랜드·장소를 검색해 보세요.</p><div class="cta-row"><a class="btn btn-ok" href="/">홈으로</a><a class="btn btn-ghost" href="/verify">제품 검증</a><a class="btn btn-ghost" href="/explore">둘러보기</a></div></header></div>`;
  return layout({ snap, title: "페이지를 찾지 못했어요 | 팩트쇼핑", description: "요청한 페이지를 찾지 못했습니다.", canonical: `${SITE.base}/`, ogImage: OG_DEFAULT, active: "", body });
}

export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.base}/sitemap.xml\n`;
}

export function renderSitemap(snap) {
  const urls = [
    { loc: `${SITE.base}/`, p: "1.0", f: "weekly" },
    { loc: `${SITE.base}/verify`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/explore`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/ranking`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/extension`, p: "0.7", f: "weekly" },
    { loc: `${SITE.base}/about`, p: "0.6", f: "monthly" },
    ...itemsList(snap).map((it) => ({ loc: `${SITE.base}${checkPath(it.slug)}`, p: "0.8", f: "weekly" })),
  ];
  const rows = urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${snap.meta.week_start}</lastmod><changefreq>${u.f}</changefreq><priority>${u.p}</priority></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}
