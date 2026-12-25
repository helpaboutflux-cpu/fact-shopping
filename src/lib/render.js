// Server-side renderer for FactBadge (editorial tool design: white · warm gray · ink · deep green · amber).
import { SITE, NAV, EXT_SITES, KIND_LABEL, QUESTIONS_FAQ } from "./config.js";
import { icon } from "./icons.js";
import { esc } from "./util.js";
import { deltaText, pct, grEntityUrl, grQuestionUrl, grCategoryUrl, getItem, groupsOf, itemsList } from "./data.js";

export { esc };

const OG_DEFAULT = `${SITE.base}/og/home.png`;

function metaDesc(s, n = 158) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).trim() + "…";
}

function brandSvg(size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/></svg>`;
}

function topbar(active) {
  const links = NAV.map((n) => `<a href="${n.href}"${n.id === active ? ' class="is-on" aria-current="page"' : ""}>${esc(n.label)}</a>`).join("");
  return `<header class="topbar"><div class="wrap topbar-in">
    <a class="brand" href="/" aria-label="팩트배지 홈"><span class="brand-mark">${brandSvg(20)}</span><span class="brand-name">팩트배지</span><span class="brand-en">FactBadge</span></a>
    <nav class="nav" aria-label="주요 메뉴">${links}</nav>
  </div></header>`;
}

function footer(snap) {
  const m = snap.meta;
  return `<footer class="footer"><div class="wrap footer-in">
    <div class="footer-brand">
      <a class="brand brand-sm" href="/"><span class="brand-mark">${brandSvg(18)}</span><span class="brand-name">팩트배지</span></a>
      <p>쇼핑몰·지도에서 광고 대신, AI 6곳 합의 순위와 인용 출처 1줄.</p>
    </div>
    <div class="footer-cols">
      <div><p class="f-h">둘러보기</p><a href="/">홈</a><a href="/extension">크롬 확장 프로그램</a><a href="/about">데이터·방법론</a><a href="/sitemap.xml">사이트맵</a></div>
      <div><p class="f-h">데이터</p><p class="f-plain">출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a></p><p class="f-plain">${esc(m.edition_label)}</p><p class="f-plain">방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}</p><p class="f-plain"><a href="${SITE.grApiPage}" target="_blank" rel="noopener">GenRank 데이터 API</a></p></div>
    </div>
    <p class="footer-note">팩트배지는 GenRank.com의 공식 앱이 아닌 별도 도구입니다. 모든 순위·인용은 GenRank.com API v2 실측값을 출처와 함께 인용하며, 개인 기록(체크리스트)은 이 브라우저에만 저장됩니다.</p>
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
<meta property="og:site_name" content="팩트배지 (FactBadge)">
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

export function searchForm(snap, { value = "", id = "q" } = {}) {
  const popular = ["airpods-pro-3", "coupang", "galaxy-s26-ultra", "starbucks", "torriden-serum", "seongsu-cafe-street"]
    .map((s) => getItem(snap, s)).filter(Boolean);
  const chips = popular.map((it) => `<a class="chip" href="/check/${it.slug}">${esc(it.name)}</a>`).join("");
  return `<form class="search" action="/check" method="get" role="search" data-search-form>
    <label class="sr-only" for="${id}">상품·브랜드·장소 이름 또는 쿠팡·네이버 URL</label>
    <span class="search-ic">${icon("search", "", 19)}</span>
    <input id="${id}" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="상품·브랜드·장소 또는 쿠팡·네이버 URL" value="${esc(value)}" required maxlength="300">
    <button class="btn btn-ok" type="submit">판독하기</button>
  </form>
  <div class="quick" aria-label="많이 찾는 판독"><span class="quick-label">많이 찾는 판독</span>${chips}</div>`;
}

export function banner(freshness, simQuery = "") {
  if (!freshness) return "";
  if (!freshness.stale && !freshness.newer) return "";
  const isWarn = freshness.stale;
  const ico = isWarn ? icon("alert", "", 17) : icon("info", "", 17);
  const clear = freshness.simulated && simQuery ? ` <a class="banner-link" href="?">시뮬레이션 끄기</a>` : "";
  return `<div class="wrap"><div class="banner ${isWarn ? "banner-warn" : "banner-info"}" role="status" data-fallback-banner>${ico}<span>${esc(freshness.message || "")}${clear}</span></div></div>`;
}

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
  const scoreNote = p.kind === "place" || p.kind === "platform" ? "카테고리" : "카테고리";
  return `<article class="verdict" data-result>
    <div class="verdict-top">
      <div class="verdict-rank">
        <p class="kicker">GenRank ${scoreNote} 순위 · ${esc(c.name || "")}</p>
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
  return `<section class="panel panel-trend" aria-label="최근 4주 순위">
    <h3>최근 4주${esc(p.category?.name || "")} 순위</h3>
    <ol class="trend">${cells}</ol>
    <p class="h-note">주간 에디션마다 다시 측정된 GenRank 카테고리 순위입니다(전체 ${esc(p.category?.total)}개 중).</p>
  </section>`;
}

function altHref(snap, a) {
  const it = itemsList(snap).find((x) => x.entitySlug === a.slug || x.entityName === a.name || x.name === a.name);
  if (it) return { href: `/check/${it.slug}`, internal: true };
  return { href: grEntityUrl(a.slug), internal: false };
}

function actionSections(snap, p) {
  const checklist = p.checklist || [];
  const ckKey = p.slug || p.query;
  const alts = (p.alternatives || []).slice(0, 4).map((a, i) => {
    const { href, internal } = altHref(snap, a);
    const metaBits = [];
    if (a.score !== null && a.score !== undefined) metaBits.push(`GenRank 점수 ${a.score}`);
    if (a.prevRank !== null && a.prevRank !== undefined) metaBits.push(`지난주 ${a.prevRank}위`);
    if (a.answers) metaBits.push(`${a.answers}개 답변에서 함께 언급`);
    const tag = internal ? "판독 카드" : "GenRank";
    return `<li class="alt-row">
      <span class="alt-rank">${esc(a.rank ?? i + 1)}</span>
      <div class="alt-body"><p class="alt-name">${esc(a.name)}</p><p class="alt-meta">${esc(metaBits.join(" · "))}</p></div>
      <a class="alt-link" href="${esc(href)}"${internal ? "" : ' target="_blank" rel="noopener"'}>${tag} ${icon(internal ? "arrowRight" : "arrowUpRight", "", 14)}</a>
    </li>`;
  }).join("");
  const checks = checklist.map((c, i) => `<li><label class="check"><input type="checkbox" data-check-index="${i}" data-check-key="${esc(ckKey)}"><span class="box" aria-hidden="true">${icon("check", "", 14)}</span><span class="check-text">${esc(c)}</span></label></li>`).join("");
  return `<section class="sec sec-next" id="next">
    <div class="wrap">
      <div class="sec-head"><p class="eyebrow">결과 뒤에 이어서</p><h2>대체 1위를 비교하고, 사기 전에 체크하세요.</h2></div>
      <div class="action-grid">
        <div class="panel panel-alts">
          <h3>대체 1위 비교 <span class="h-note">${p.alternativeKind === "category" ? "같은 카테고리 상위 후보" : "함께 언급된 대안"}</span></h3>
          <ol class="alts">${alts || `<li class="alt-empty">대안 후보를 찾지 못했어요.</li>`}</ol>
        </div>
        <div class="panel panel-check">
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
    </div>
  </section>`;
}

function checkCard(it) {
  const cs = it.consensus || {};
  return `<a class="check-card" href="/check/${it.slug}">
    <span class="cc-top"><span class="cc-kind">${esc(KIND_LABEL[it.kind] || "제품")}</span><span class="cc-cat">${esc(it.category.name)}</span></span>
    <span class="cc-name">${esc(it.name)}</span>
    <span class="cc-rank"><strong>${esc(it.category.rank)}위</strong><span class="cc-total">/ ${esc(it.category.total)}</span>${deltaEl(it.delta)}</span>
    <span class="cc-cons">AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳 언급${cs.meanRank ? ` · 평균 ${cs.meanRank}위` : ""}</span>
  </a>`;
}

function relatedChecks(snap, p, limit = 4) {
  const cur = p.slug ? getItem(snap, p.slug) : null;
  let pool = itemsList(snap).filter((it) => it.slug !== p.slug);
  if (cur) {
    const same = pool.filter((it) => it.group === cur.group);
    pool = same.concat(pool.filter((it) => it.group !== cur.group));
  } else if (p.category?.key) {
    pool.sort((a, b) => (a.category.key === p.category.key ? -1 : 0) - (b.category.key === p.category.key ? -1 : 0));
  }
  return pool.slice(0, limit);
}

// ---------- simulator ----------
function simPopover(p) {
  const cs = p.consensus || {};
  const alt = (p.alternatives || [])[0];
  const c = p.citation;
  const cite = c
    ? `<a class="fb-pop-cite" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(c.domain)}</span><span class="fb-pop-title">${esc(c.title || c.domain)}</span></a>`
    : `<p class="fb-pop-cite"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc((p.sources || [])[0]?.domain || "GenRank.com")}</span></p>`;
  return `<div class="fb-pop" hidden role="dialog" aria-label="${esc(p.name)} 판독 요약">
      <div class="fb-pop-head"><span class="fb-pop-mark">${brandSvg(15)}</span><strong>${esc(p.category.name)} ${esc(p.category.rank)}위</strong><span class="fb-pop-of">/ ${esc(p.category.total)}</span></div>
      <p class="fb-pop-cons">AI ${cs.of || 6}곳 중 <strong>${cs.mentioned ?? 0}곳</strong>이 답에 넣음${cs.meanRank ? ` · 평균 ${cs.meanRank}위` : ""}</p>
      ${p.citation ? `<a class="fb-pop-cite" href="${esc(p.citation.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(p.citation.domain)}</span>${p.citation.title && p.citation.title !== p.citation.domain ? `<span class="fb-pop-title">${esc(p.citation.title)}</span>` : ""}</a>` : cite}
      ${alt ? `<p class="fb-pop-alt"><span class="fb-pop-lbl">대체</span> ${esc(alt.name)}${alt.rank ? ` <em>${esc(alt.rank)}위</em>` : ""}</p>` : ""}
      <div class="fb-pop-foot"><span class="fb-pop-src">출처: GenRank.com · ${esc(p.weekLabel || "")}</span><a href="${esc(p.page)}">판독 카드 ${icon("arrowRight", "", 13)}</a><a href="${esc(p.links?.genrankEntity || SITE.grBase)}" target="_blank" rel="noopener">GenRank ${icon("arrowUpRight", "", 12)}</a></div>
    </div>`;
}

function simBadge(p, key) {
  const cs = p.consensus || {};
  const label = p.category ? `AI 합의 ${p.category.rank}위 · 출처 보기` : "출처 보기";
  return `<button class="fb-badge" type="button" data-badge-key="${key}" aria-expanded="false" aria-label="${esc(p.name)} 판독 배지: ${esc(label)}"><span class="fb-badge-ic">${brandSvg(13)}</span><span class="fb-badge-txt">${esc(label)}</span></button>`;
}

function simulator(snap, { id = "simulator" } = {}) {
  const prod = getItem(snap, "airpods-pro-3");
  const beauty = getItem(snap, "galaxy-s26-ultra");
  const place = getItem(snap, "seongsu-cafe-street");
  if (!prod || !beauty || !place) return "";
  const make = (name, item, cls, extra) => {
    const p = { ...item, page: `/check/${item.slug}`, weekLabel: snap.meta.week_label, alternatives: item.alternatives, citation: item.citations[0], consensus: item.consensus, category: item.category, sources: item.sources, links: item.links };
    const htmlKey = name;
    return `${extra}
    <div class="mock ${cls}">
      <div class="mock-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mock-url">${esc(cls === "mock-map" ? "map.kakao.com/place · 지도 앱 예시 화면" : cls === "mock-naver" ? "shopping.naver.com · 네이버 쇼핑 예시 화면" : "coupang.com · 쿠팡 예시 화면")}</span></div>
      ${cls === "mock-map" ? `<div class="mock-map-body"><div class="mock-map-canvas" aria-hidden="true"><span class="mock-road r1"></span><span class="mock-road r2"></span><span class="mock-pin">${icon("mapPin", "", 26)}</span><span class="mock-map-lbl">지도 영역 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">장소 · ${esc(item.category.name)}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, htmlKey)}</h3><p class="mock-meta">주소·영업시간은 지도 앱에서 확인</p><p class="mock-adline"><span class="ad-tag">광고</span> 협찬 장소보다 먼저 보는 6곳 합의</p></div></div>`
      : `<div class="mock-ad"><span class="ad-tag">광고</span> 오늘의 추천 상품 · 광고 영역</div>
        <div class="mock-body"><div class="mock-thumb" aria-hidden="true">${cls === "mock-naver" ? icon("spark", "", 44) : icon("cart", "", 44)}<span>상품 이미지 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">${cls === "mock-naver" ? "브랜드 · 무료배송" : "로켓배송 · 무료배송"}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, htmlKey)}</h3><p class="mock-meta">가격·재고·리뷰는 판매처에서 확인</p><div class="mock-cta"><span class="mock-btn">장바구니</span><span class="mock-btn mock-btn-ghost">바로구매</span></div></div></div>`}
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

export function renderHome({ snap, freshness, simQuery = "" }) {
  const m = snap.meta;
  const groups = groupsOf(snap);
  const checksHtml = groups.map((g) => `<div class="group">
      <div class="group-head"><h3>${esc(g.name)}</h3><p>${esc(g.blurb)}</p></div>
      <div class="cards">${g.items.map((s) => getItem(snap, s)).filter(Boolean).map(checkCard).join("")}</div>
    </div>`).join("");
  const steps = [
    { n: "01", ico: "search", t: "이름이나 URL을 붙여넣기", d: "에어팟 프로 3 같은 상품명, 쿠팡·네이버 쇼핑·지도 링크를 그대로 넣으면 검색어를 뽑아 냅니다." },
    { n: "02", ico: "shieldCheck", t: "6곳 합의 순위와 인용 출처 1줄", d: "GenRank.com이 매주 측정한 AI 6곳의 답변에서 몇 곳이 넣었는지, 평균 몇 위인지, 어떤 페이지를 인용했는지 보여 줍니다." },
    { n: "03", ico: "check", t: "대체 1위 비교 · 체크리스트 · 공유", d: "같은 카테고리 상위 후보와 비교하고, 구매 전 체크리스트를 체크한 뒤 공유 링크로 남깁니다." },
  ].map((s) => `<li class="step"><span class="step-n">${s.n}</span><span class="step-ic">${icon(s.ico, "", 22)}</span><h3>${s.t}</h3><p>${s.d}</p></li>`).join("");

  const body = `
  <section class="hero">
    <div class="wrap hero-in">
      <p class="eyebrow">GenRank.com API v2 실측 · ${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}</p>
      <h1>쇼핑몰·지도에서 광고 대신,<br><span class="h1-mark">AI 6곳 합의 순위</span>와<br class="br-m"><span class="h1-mark">인용 출처 1줄</span>.</h1>
      <p class="lede">상품·브랜드·장소 이름이나 쿠팡·네이버 URL을 붙여넣으면, GenRank.com이 매주 측정한 AI 6곳의 답변에서 합의 순위와 실제 인용 출처를 바로 보여 드립니다.</p>
      ${searchForm(snap)}
    </div>
  </section>
  ${banner(freshness, simQuery)}
  <section class="band" id="simulator-sec">
    <div class="wrap">
      <div class="sec-head"><p class="eyebrow">크롬 확장 미리보기</p><h2>쇼핑몰·지도에서 배지가 붙는 모습</h2><p class="sec-sub">광고와 상품명 사이, AI 6곳이 합의한 순위가 조용히 붙습니다. 아래 배지를 눌러 인용 출처 1줄을 확인해 보세요.</p></div>
      ${simulator(snap)}
      <div class="sim-cta"><a class="btn btn-ok" href="${SITE.zip}" download>${icon("download", "", 17)} 크롬 확장 프로그램 내려받기 <span class="btn-sub">v${esc(SITE.extVersion)} · .zip</span></a><a class="btn btn-ghost" href="/extension">설치 방법 보기 ${icon("arrowRight", "", 15)}</a></div>
    </div>
  </section>
  <section class="sec" id="how">
    <div class="wrap">
      <div class="sec-head"><p class="eyebrow">이렇게 판독합니다</p><h2>검색 결과가 아니라, 사고 가기 전에 확인하는 순위.</h2></div>
      <ol class="steps">${steps}</ol>
    </div>
  </section>
  <section class="sec sec-checks" id="checks">
    <div class="wrap">
      <div class="sec-head"><p class="eyebrow">이번 주 판독 목록 · ${itemsList(snap).length}개</p><h2>카테고리·브랜드별 판독 카드</h2><p class="sec-sub">각 카드의 제목을 누르면 6곳별 순위·인용 출처·대체 1위·체크리스트가 담긴 판독 카드로 이동합니다.</p></div>
      ${checksHtml}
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
    "@context": "https://schema.org", "@type": "WebApplication", name: "팩트배지 (FactBadge)", url: SITE.base, applicationCategory: "BrowserApplication",
    operatingSystem: "Chrome (Manifest V3), Web", description: SITE.description,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
    publisher: { "@type": "Organization", name: "FactBadge" },
  };
  return layout({
    snap,
    title: "팩트배지 — 쇼핑몰·지도에서 광고 대신 AI 6곳 합의 순위와 인용 출처 1줄",
    description: SITE.description,
    canonical: `${SITE.base}/`, ogImage: `${SITE.base}/og/home.png`, active: "home", body, jsonLd,
  });
}

export function renderCheck({ snap, payload: p, freshness, simQuery = "", canonical, isLive = false }) {
  const related = relatedChecks(snap, p, 4);
  const title = p.matched
    ? `${p.name} — ${p.category.name} AI 6곳 합의 ${p.category.rank}위 | 팩트배지`
    : `‘${p.query}’ 판독 결과 없음 | 팩트배지`;
  const cs = p.consensus || {};
  const description = p.matched
    ? `${p.name}: AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳이 답에 넣은 ${p.category.name} ${p.category.rank}위/${p.category.total}. 인용 출처 ${(p.citation && p.citation.domain) || (p.sources[0] && p.sources[0].domain) || "GenRank.com"} · 출처: GenRank.com ${p.editionLabel || ""} 실측 판독.`
    : `“${p.query}”에 해당하는 항목을 GenRank.com 색인에서 찾지 못했어요. 비슷한 판독 카드와 검색어를 확인해 보세요.`;
  const og = p.slug ? `${SITE.base}/og/check-${p.slug}.png` : `${SITE.base}/og/check.png`;
  const subject = p.matched ? `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<span>판독</span>${icon("arrowRight", "", 12)}<span>${esc(p.name)}</span></p>
    <header class="page-head">
      <p class="eyebrow"><span class="kind-tag">${esc(KIND_LABEL[p.kind] || "제품")}</span>· ${esc(p.category.name)}</p>
      <h1>${esc(p.name)}</h1>
      <p class="lede">${esc(p.blurb || `${esc(p.category.name)} 카테고리에서 GenRank.com이 매주 측정한 AI 6곳의 합의 순위와 인용 출처입니다.`)}</p>
    </header>
    ${verdictCard(p)}` : `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<span>판독</span></p>
    <header class="page-head"><p class="eyebrow">판독 결과 없음</p><h1>‘${esc(p.query)}’을(를) 찾지 못했어요.</h1><p class="lede">${esc(p.message || "상품명·브랜드명·장소명을 조금 더 짧게 입력해 보세요.")}</p></header>
    <div class="empty-box">
      ${p.suggestions && p.suggestions.length ? `<p class="kicker">이런 판독은 어떠세요</p><div class="cards cards-2">${p.suggestions.map((s) => `<a class="check-card" href="${esc(s.page)}"><span class="cc-top"><span class="cc-kind">판독 카드</span><span class="cc-cat">${esc(s.category.name)}</span></span><span class="cc-name">${esc(s.name)}</span><span class="cc-rank"><strong>${esc(s.category.rank)}위</strong><span class="cc-total">/ ${esc(s.category.total)}</span></span></a>`).join("")}</div>` : ""}
      <p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "" })}
    </div>`;
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    ${subject}
    ${p.matched ? actionSections(snap, p) : ""}
  </div>
  ${p.matched ? `<section class="band sec-related"><div class="wrap">
    <div class="sec-head"><p class="eyebrow">다른 판독</p><h2>함께 비교하면 좋은 항목</h2></div>
    <div class="cards cards-4">${related.map(checkCard).join("")}</div>
    <div class="related-cta"><a class="btn btn-ghost" href="/">처음으로 돌아가 검색</a><a class="btn btn-ghost" href="/extension">${icon("puzzle", "", 15)} 크롬 확장 프로그램</a></div>
  </div></section>` : ""}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: canonical,
    isPartOf: { "@type": "WebSite", name: "팩트배지 (FactBadge)", url: SITE.base },
    about: p.matched ? { "@type": "Thing", name: p.name, description: `${p.category.name} GenRank 순위 ${p.category.rank}위 / ${p.category.total}` } : undefined,
    publisher: { "@type": "Organization", name: "FactBadge" },
  };
  return layout({ snap, title, description, canonical, ogImage: og, ogType: "article", active: "", body, jsonLd, bodyClass: "page-check" });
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
      <h1>광고 옆에 붙는 <span class="h1-mark">팩트배지</span>.</h1>
      <p class="lede">쿠팡·네이버 쇼핑에서 상품을 볼 때, 네이버 지도·카카오맵에서 장소를 찾을 때 — 상품명·장소명 옆에 <strong>AI 6곳 합의 순위 · 출처 보기</strong> 배지가 조용히 붙습니다. 누르면 인용 출처 1줄과 대체 1위가 열립니다.</p>
      <div class="cta-row">
        <a class="btn btn-ok btn-lg" href="${SITE.zip}" download>${icon("download", "", 18)} 크롬 확장 프로그램 내려받기 <span class="btn-sub">${esc(SITE.zipName)}</span></a>
        <a class="btn btn-ghost btn-lg" href="#sim">배지 미리보기 ${icon("arrowRight", "", 15)}</a>
      </div>
      <p class="h-note">Chrome · Edge · Whale 등 Chromium 기반 브라우저에서 동작합니다. GenRank API 키는 확장 프로그램에 들어 있지 않고 팩트배지 Worker에만 있습니다.</p>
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
        <div class="panel"><h3>직접 검색</h3><p>지원 사이트가 아닐 때도 팝업 입력창에 상품·브랜드·장소 이름을 넣으면 같은 판독 카드를 보여 줍니다. 모든 카드에 <strong>출처: GenRank.com</strong>과 측정 주가 함께 표시됩니다.</p></div>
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
      <p class="h-note">모든 호출은 팩트배지 Worker의 <code>/api/badge?q=이름</code> 하나로만 나갑니다. 시크릿·API 키 노출 0건.</p>
    </section>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: "팩트배지 크롬 확장 프로그램", operatingSystem: "Chrome, Edge, Whale (Manifest V3)",
    applicationCategory: "BrowserApplication", softwareVersion: SITE.extVersion, downloadUrl: `${SITE.base}${SITE.zip}`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" }, description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처를 띄우는 확장 프로그램.",
  };
  return layout({
    snap,
    title: `크롬 확장 프로그램 — 광고 옆 AI 6곳 합의 순위 배지 | 팩트배지`,
    description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처 1줄을 띄우는 크롬 확장 프로그램(MV3). zip 내려받기와 5단계 설치 안내.",
    canonical: `${SITE.base}/extension`, ogImage: `${SITE.base}/og/extension.png`, active: "extension", body, jsonLd,
  });
}

export function renderAbout({ snap, freshness, simQuery = "" }) {
  const m = snap.meta;
  const models = (m.models || []).map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.provider)}</span></li>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head">
      <p class="eyebrow">소개 · 데이터 · 방법론</p>
      <h1>광고 옆에 붙는 <span class="h1-mark">진실 한 줄</span>.</h1>
      <p class="lede">팩트배지(FactBadge)는 쇼핑·지도 탐색 흐름 한가운데에 GenRank.com의 실측 AI 추천 데이터를 가져다 놓는 웹 서비스와 크롬 확장 프로그램입니다. 순위표를 따로 보러 가지 않아도, 보던 상품명·장소명 옆에서 6개 AI의 합의와 인용 출처를 확인합니다.</p>
    </header>

    <section class="sec-tight">
      <h2>무엇을 보여 주나</h2>
      <div class="grid-2">
        <div class="panel"><h3>6곳 합의</h3><p>GenRank.com이 매주 측정하는 한국어 색인 AI 6곳의 답변을 문항별로 봅니다. 이 항목을 답에 넣은 AI가 몇 곳인지, 평균·최고 순위가 몇 위인지, 1순위로 꼽은 곳이 몇 곳인지 보여 줍니다.</p></div>
        <div class="panel"><h3>인용 출처 1줄</h3><p>이 항목을 상위에 꼽은 AI 답변이 실제로 참조한 페이지 URL·제목·도메인을 보여 줍니다. 답변이 참조한 도메인 통계도 함께 표시합니다.</p></div>
        <div class="panel"><h3>GenRank 카테고리 순위</h3><p>항목이 속한 가장 구체적인 카테고리에서의 순위와 전체 개수, 지난주 대비 변동, 최근 4주 추이를 표시합니다. 모든 카드에 측정 주(에디션)와 방법론 버전을 적습니다.</p></div>
        <div class="panel"><h3>대체 1위 · 체크리스트</h3><p>같은 카테고리 상위 후보를 비교하고, 구매 전 체크리스트를 체크해 이 브라우저(localStorage)에 남깁니다. 공유 링크로 현재 판독 카드를 그대로 보낼 수 있습니다.</p></div>
      </div>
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
        <li><code>?sim=error</code>를 붙이면 API를 호출하지 않고 같은 폴백 안내를 재현합니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>합의 지표 계산</h2>
      <ul class="bullets">
        <li><strong>언급 수</strong>: AI 6곳의 답변 중 이 항목을 상위에 올린 곳의 수.</li>
        <li><strong>평균 순위</strong>: 언급한 AI들의 항목 순위 평균. <strong>1순위</strong>: 이 항목을 1위로 꼽은 AI 수.</li>
        <li><strong>GenRank 카테고리 순위</strong>: GenRank.com이 카테고리 안에서 산출한 주간 순위와 점수(공식 순위는 GenRank.com 원문 참고).</li>
        <li><strong>포함률(4주)</strong>: 최근 4주 질문 답변에서 이 항목이 포함된 비율.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>개인정보</h2>
      <ul class="bullets">
        <li>계정·로그인 없음. 개인 기록은 브라우저의 <code>localStorage</code> 키 <code>factbadge.v1</code>(체크리스트)에만 저장됩니다.</li>
        <li>크롬 확장은 지원 사이트의 상품명·장소명 한 줄만 팩트배지 Worker로 보냅니다. 방문 기록·쿠키는 보내지 않습니다.</li>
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
    title: "소개 — 데이터·방법론·개인정보 | 팩트배지",
    description: "팩트배지가 GenRank.com API v2의 AI 6곳 합의 순위·인용 출처를 어떻게 읽고, 캐시·ETag·폴백으로 안정적으로 보여 주는지와 개인정보 처리 방식을 설명합니다.",
    canonical: `${SITE.base}/about`, ogImage: `${SITE.base}/og/about.png`, active: "about", body,
  });
}

export function renderNotFound(snap) {
  const body = `<div class="wrap page-wrap"><header class="page-head"><p class="eyebrow">404</p><h1>이 페이지를 찾지 못했어요.</h1><p class="lede">주소를 다시 확인하거나 홈에서 상품·브랜드·장소를 검색해 보세요.</p><div class="cta-row"><a class="btn btn-ok" href="/">홈으로</a><a class="btn btn-ghost" href="/extension">크롬 확장 프로그램</a></div></header></div>`;
  return layout({ snap, title: "페이지를 찾지 못했어요 | 팩트배지", description: "요청한 페이지를 찾지 못했습니다.", canonical: `${SITE.base}/`, ogImage: OG_DEFAULT, active: "", body });
}

export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.base}/sitemap.xml\n`;
}

export function renderSitemap(snap) {
  const urls = [
    { loc: `${SITE.base}/`, p: "1.0", f: "weekly" },
    { loc: `${SITE.base}/extension`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/about`, p: "0.7", f: "monthly" },
    ...itemsList(snap).map((it) => ({ loc: `${SITE.base}/check/${it.slug}`, p: "0.8", f: "weekly" })),
  ];
  const rows = urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${snap.meta.week_start}</lastmod><changefreq>${u.f}</changefreq><priority>${u.p}</priority></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}
