/* FactBadge popup: quick read for the current tab + direct name search. Calls only the FactBadge Worker. */
(function () {
  "use strict";
  var WORKER = "https://factbadge.helpaboutflux.workers.dev";
  var FRESH_MS = 5 * 60 * 1000;
  var $ = function (id) { return document.getElementById(id); };
  var input = $("q"), form = $("f"), out = $("out"), ctx = $("ctx");

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(u) {
    return /^https?:\/\//i.test(String(u || "")) ? u : "";
  }
  function normKey(s) { return String(s || "").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, ""); }

  function siteOfUrl(url) {
    try {
      var host = new URL(url).hostname.toLowerCase();
      if (/(^|\.)coupang\.com$/.test(host)) return { id: "coupang", name: "쿠팡" };
      if (/(^|\.)shopping\.naver\.com$/.test(host)) return { id: "naver-shopping", name: "네이버 쇼핑" };
      if (/^map\.naver\.com$/.test(host)) return { id: "naver-map", name: "네이버 지도" };
      if (/^map\.kakao\.com$/.test(host)) return { id: "kakao-map", name: "카카오맵" };
    } catch (e) { /* ignore */ }
    return null;
  }

  var TAILS = [
    /\s*[:|\-–]\s*네이버\s*쇼핑.*$/i, /\s*[:|\-–]\s*네이버\s*지도.*$/i, /\s*[:|\-–]\s*네이버.*$/i,
    /\s*[:|\-–]\s*카카오맵.*$/i, /\s*[:|\-–]\s*카카오.*$/i, /\s*[:|\-–]\s*쿠팡!?.*$/i,
    /\s*[:|\-–]\s*N\s*Pay.*$/i, /\s*[:|\-–]\s*다나와.*$/i, /\s*[:|\-–]\s*G마켓.*$/i, /\s*[:|\-–]\s*11번가.*$/i
  ];
  var NOISE = /\[[^\]]{0,30}\]|\b(무료배송|로켓배송|로켓직구|특가|세일|할인|최저가|정품|당일배송|새벽배송|리뷰\s*\d+|쿠팡)\b|N\s?Pay|N\s?포인트|\d+%\s*할인/gi;

  function cleanName(raw, siteId) {
    var s = String(raw || "").replace(/\s+/g, " ").trim();
    TAILS.forEach(function (re) { s = s.replace(re, ""); });
    if (siteId !== "naver-map" && siteId !== "kakao-map") {
      var cut = s.split(/\s[|:]\s|\s-\s|,\s/)[0];
      if (cut && cut.length >= 2) s = cut;
    }
    s = s.replace(NOISE, " ").replace(/\s+/g, " ").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    if (s.length > 54) s = s.slice(0, 54).trim();
    return s.length >= 2 ? s : "";
  }

  function nameFromTab(tab, site) {
    var n = cleanName(tab.title || "", site.id);
    if (n && n.length >= 2) return n;
    try {
      var u = new URL(tab.url);
      var keys = ["query", "q", "search", "keyword", "kw"];
      for (var i = 0; i < keys.length; i++) {
        var v = u.searchParams.get(keys[i]);
        if (v && v.trim().length >= 2) return v.trim();
      }
      var m = u.pathname.match(/\/search\/([^/]+)/);
      if (m) return decodeURIComponent(m[1]).replace(/\+/g, " ");
    } catch (e) { /* ignore */ }
    return "";
  }

  function link(href, label, cls) {
    var u = safeUrl(href);
    if (!u) return "";
    return '<a class="' + (cls || "") + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>";
  }
  function wlink(path) {
    return WORKER + (String(path || "/").charAt(0) === "/" ? path : "/" + path);
  }

  function renderLoading(q) {
    out.innerHTML = '<div class="empty">‘' + esc(q) + '’ 판독 중… GenRank.com 실측 데이터를 불러오고 있어요.</div>';
  }

  function renderError(q, msg) {
    out.innerHTML = '<div class="card"><p class="msg">' + esc(msg || "판독하지 못했어요.") + '</p><div class="sugs"><button class="retry" id="retry" type="button">다시 시도</button></div></div>';
    var r = $("retry");
    if (r) r.addEventListener("click", function () { search(q); });
  }

  function renderEmpty(data) {
    var html = "";
    if (data.stale) html += '<p class="stale">' + esc(data.message || "폴백 스냅샷으로 표시 중이에요.") + "</p>";
    html += '<div class="card"><p class="msg">' + esc(data.message || "이 이름에 해당하는 항목을 찾지 못했어요.") + "</p>";
    if (data.suggestions && data.suggestions.length) {
      html += '<div class="sugs">';
      data.suggestions.forEach(function (s) { html += link(wlink(s.page), s.name); });
      html += "</div>";
    }
    html += '<p class="src">' + link(wlink("/check?q=" + encodeURIComponent(data.query || "")), "팩트배지에서 직접 판독") + " · " + link(wlink("/"), "팩트배지 홈") + "</p></div>";
    out.innerHTML = html;
  }

  function renderResult(data) {
    if (!data.matched) { renderEmpty(data); return; }
    var c = data.category || {}, cs = data.consensus || {}, q = data.question, cit = data.citation;
    var html = "";
    if (data.stale) html += '<p class="stale">' + esc(data.message || "폴백 스냅샷으로 표시 중이에요.") + "</p>";
    html += '<article class="card">';
    html += '<p class="kicker">GenRank 카테고리 순위 · ' + esc(c.name) + "</p>";
    html += '<div class="rank"><strong>' + esc(c.rank) + "</strong><span>위 / " + esc(c.total) + "개 중</span></div>";
    html += '<p class="name">' + esc(data.name) + "</p>";
    if (cs && cs.of) {
      html += '<p class="cons">AI ' + esc(cs.of) + "곳 중 <b>" + esc(cs.mentioned) + "</b>곳이 답에 넣음" + (cs.meanRank ? " · 평균 " + esc(cs.meanRank) + "위" : "") + (cs.rank1 ? " · 1순위 " + esc(cs.rank1) + "곳" : "") + "</p>";
      html += '<ul class="models">';
      (cs.models || []).forEach(function (m) {
        var none = m.rank === null || m.rank === undefined;
        html += '<li class="' + (none ? "none" : "") + '"><span class="mn">' + esc(m.name) + "<em>" + esc(m.provider || "") + '</em></span><span class="mr">' + (none ? "언급 없음" : m.rank === 1 ? "1위" : esc(m.rank) + "위") + "</span></li>";
      });
      html += "</ul>";
    }
    if (q && q.text) html += '<p class="q">“' + esc(q.text) + "”</p>";
    if (cit && safeUrl(cit.url)) {
      html += '<a class="cite" href="' + esc(cit.url) + '" target="_blank" rel="noopener noreferrer"><span class="lbl">인용 출처 1줄</span><span class="dom">' + esc(cit.domain) + '</span><span class="tit">' + esc(cit.title && cit.title !== cit.domain ? cit.title : "AI 답변이 인용한 페이지") + "</span></a>";
    } else if (data.sources && data.sources.length) {
      html += '<a class="cite" href="https://' + esc(data.sources[0].domain) + '" target="_blank" rel="noopener noreferrer"><span class="lbl">인용 출처 1줄</span><span class="dom">' + esc(data.sources[0].domain) + '</span><span class="tit">AI 답변 ' + esc(data.sources[0].answers || 0) + "건이 인용한 도메인</span></a>";
    }
    var alt = data.alternatives && data.alternatives[0];
    if (alt) html += '<p class="alt"><span class="lbl">대체 1위</span> ' + esc(alt.name) + (alt.rank ? " <em>" + esc(alt.rank) + "위</em>" : "") + (alt.answers ? " <em>· " + esc(alt.answers) + "개 답변에서 함께 언급</em>" : "") + "</p>";
    html += '<div class="links">' + link(wlink(data.page || "/"), "판독 카드 열기", "primary") + link((data.links && data.links.genrankEntity) || "https://www.genrank.com/ko-kr", "GenRank 원문") + "</div>";
    html += '<p class="src">출처: GenRank.com · ' + esc(data.editionLabel || data.weekLabel || "") + (data.methodologyVersion ? " · 방법론 v" + esc(data.methodologyVersion) : "") + (data.stale ? " · 폴백 스냅샷" : "") + "</p>";
    html += "</article>";
    out.innerHTML = html;
  }

  function getCached(q) {
    return new Promise(function (resolve) {
      try {
        var key = "fb.cache." + normKey(q);
        chrome.storage.local.get(key, function (obj) {
          var it = obj && obj[key];
          resolve(it && it.data && Date.now() - it.ts < FRESH_MS ? it.data : null);
        });
      } catch (e) { resolve(null); }
    });
  }
  function setCached(q, data) {
    try {
      var key = "fb.cache." + normKey(q);
      var o = {}; o[key] = { ts: Date.now(), data: data };
      chrome.storage.local.set(o);
    } catch (e) { /* ignore */ }
  }

  var seq = 0;
  function search(raw) {
    var q = String(raw || "").trim();
    if (!q) { input.focus(); return; }
    var mySeq = ++seq;
    renderLoading(q);
    getCached(q).then(function (hit) {
      if (hit) return hit;
      return fetch(WORKER + "/api/badge?q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
        .then(function (data) { setCached(q, data); return data; });
    }).then(function (data) {
      if (mySeq !== seq) return;
      renderResult(data);
    }).catch(function (err) {
      if (mySeq !== seq) return;
      renderError(q, "팩트배지 Worker에 연결하지 못했어요 (" + (err && err.message ? err.message : "network") + "). 잠시 뒤 다시 시도해 주세요.");
    });
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    search(input.value);
  });

  function init() {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        var tab = tabs && tabs[0];
        if (!tab) return;
        var site = siteOfUrl(tab.url || "");
        if (!site) {
          ctx.innerHTML = "지원 사이트가 아니에요. 이름을 직접 입력해 검색하세요.";
          return;
        }
        var name = nameFromTab(tab, site);
        if (name) {
          input.value = name;
          ctx.innerHTML = "지금 탭 · <b>" + esc(site.name) + "</b>";
          search(name);
        } else {
          ctx.innerHTML = "지금 탭 · <b>" + esc(site.name) + "</b> — 이름을 입력해 주세요";
          input.focus();
        }
      });
    } catch (e) { /* opened outside the extension */ }
  }

  init();
})();
