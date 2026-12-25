/* FactBadge content script (Manifest V3)
 * Reads the product / place name on supported shopping & map pages,
 * asks the FactBadge Worker (/api/badge) and injects one small badge next to the title.
 * No API key, no secrets, no browsing history. Source shown on every badge: GenRank.com
 */
(function () {
  "use strict";
  if (window.top !== window.self) return; // top frame only

  var WORKER = "https://factbadge.helpaboutflux.workers.dev";
  var FRESH_MS = 5 * 60 * 1000;
  var SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.2 10"/></svg>';

  var BADGE_CSS = [
    ":host{all:initial;display:inline-block;vertical-align:middle;margin:2px 0 2px 8px;line-height:1;font-family:Pretendard,-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;}",
    ".b{display:inline-flex;align-items:center;gap:5px;padding:4px 9px 4px 7px;border-radius:999px;border:1px solid #A7F3D0;background:#ECFDF5;color:#065F46;font-family:inherit;font-size:12px;font-weight:700;line-height:1.25;letter-spacing:-0.01em;cursor:pointer;white-space:nowrap;box-shadow:0 1px 0 rgba(17,24,39,.04);}",
    ".b:hover{background:#D1FAE5;border-color:#6EE7B7;}",
    ".b svg{width:13px;height:13px;flex:none;}",
    ".b.loading{border-color:#E7E5E4;background:#F5F5F4;color:#6B7280;}",
    ".b.err{border-color:#FDE68A;background:#FFFBEB;color:#92400E;}",
    ".b.float{box-shadow:0 6px 18px rgba(17,24,39,.16);}"
  ].join("");

  var POP_CSS = [
    ":host{all:initial;position:fixed;top:0;left:0;z-index:2147483646;font-family:Pretendard,-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;color:#111827;}",
    ".p{width:328px;max-width:calc(100vw - 16px);background:#fff;border:1px solid #D6D3D1;border-radius:12px;box-shadow:0 16px 40px rgba(17,24,39,.2);padding:13px;font-size:13px;line-height:1.5;letter-spacing:-0.01em;box-sizing:border-box;}",
    ".head{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;}",
    ".head svg{width:15px;height:15px;color:#047857;align-self:center;flex:none;}",
    ".head strong{font-size:15.5px;font-weight:800;letter-spacing:-0.02em;}",
    ".head .of{font-size:12px;color:#6B7280;}",
    ".cons{margin:3px 0 0;color:#374151;}",
    ".q{margin:6px 0 0;padding:7px 9px;background:#F5F5F4;border-radius:8px;font-size:12.5px;font-weight:600;color:#111827;}",
    ".cite{display:flex;align-items:center;gap:7px;margin:9px 0;padding:8px 0;border-top:1px solid #E7E5E4;border-bottom:1px solid #E7E5E4;text-decoration:none;color:#111827;min-width:0;}",
    ".lbl{flex:none;font-size:10.5px;font-weight:800;color:#065F46;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:4px;padding:1px 5px;}",
    ".dom{font-weight:700;font-size:12.5px;white-space:nowrap;}",
    ".tit{font-size:12px;color:#6B7280;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;}",
    ".alt{margin:0;color:#374151;font-size:12.5px;}",
    ".alt em{font-style:normal;color:#6B7280;font-size:11.5px;}",
    ".msg{margin:6px 0 0;color:#374151;font-size:12.5px;}",
    ".stale{margin:8px 0 0;padding:7px 9px;border:1px solid #FDE68A;background:#FFFBEB;color:#92400E;border-radius:8px;font-size:12px;}",
    ".sugs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}",
    ".sugs a{font-size:12px;font-weight:700;color:#065F46;border:1px solid #A7F3D0;background:#ECFDF5;border-radius:999px;padding:4px 9px;text-decoration:none;}",
    ".foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:9px;padding-top:9px;border-top:1px solid #E7E5E4;font-size:12px;}",
    ".src{color:#6B7280;font-size:11.5px;}",
    ".foot a{display:inline-flex;align-items:center;gap:2px;font-weight:700;color:#065F46;text-decoration:none;}",
    ".foot a:hover{text-decoration:underline;}"
  ].join("");

  // ---------- small DOM helper ----------
  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") e.className = v;
        else if (k === "text") e.textContent = v;
        else if (k === "html") e.innerHTML = v;
        else if (k === "onclick") e.addEventListener("click", v);
        else e.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var kid = arguments[i];
      if (kid === null || kid === undefined) continue;
      e.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
    }
    return e;
  }

  function hostOf(hostname) {
    var hname = String(hostname || "").toLowerCase();
    if (/(^|\.)coupang\.com$/.test(hname)) return "coupang";
    if (/(^|\.)shopping\.naver\.com$/.test(hname)) return "naver-shopping";
    if (/^map\.naver\.com$/.test(hname)) return "naver-map";
    if (/^map\.kakao\.com$/.test(hname)) return "kakao-map";
    return null;
  }

  // ---------- name extraction ----------
  var TAILS = [
    /\s*[:|\-–]\s*네이버\s*쇼핑.*$/i, /\s*[:|\-–]\s*네이버\s*지도.*$/i, /\s*[:|\-–]\s*네이버.*$/i,
    /\s*[:|\-–]\s*카카오맵.*$/i, /\s*[:|\-–]\s*카카오.*$/i, /\s*[:|\-–]\s*쿠팡!?.*$/i,
    /\s*[:|\-–]\s*N\s*Pay.*$/i, /\s*[:|\-–]\s*다나와.*$/i, /\s*[:|\-–]\s*G마켓.*$/i, /\s*[:|\-–]\s*11번가.*$/i
  ];
  var NOISE = /\[[^\]]{0,30}\]|\b(무료배송|로켓배송|로켓직구|특가|세일|할인|최저가|정품|당일배송|새벽배송|리뷰\s*\d+|쿠팡)\b|N\s?Pay|N\s?포인트|\d+%\s*할인/gi;

  function cleanTitle(raw, site) {
    var s = String(raw || "").replace(/\s+/g, " ").trim();
    if (!s) return "";
    TAILS.forEach(function (re) { s = s.replace(re, ""); });
    if (site !== "naver-map" && site !== "kakao-map") {
      // long shopping titles: keep the leading product name chunk
      var cut = s.split(/\s[|:]\s|\s-\s|,\s/)[0];
      if (cut && cut.length >= 2) s = cut;
    }
    s = s.replace(NOISE, " ").replace(/\s+/g, " ").trim();
    s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").replace(/[.\s]+$/g, "").trim();
    if (s.length > 54) s = s.slice(0, 54).trim();
    return s.length >= 2 ? s : "";
  }

  function parseUrlName(site) {
    try {
      var u = new URL(location.href);
      var keys = ["query", "q", "search", "keyword", "kw"];
      for (var i = 0; i < keys.length; i++) {
        var v = u.searchParams.get(keys[i]);
        if (v && v.trim().length >= 2) return v.trim();
      }
      if (site === "naver-map" || site === "kakao-map") {
        var m = u.pathname.match(/\/search\/([^/]+)/);
        if (m) { try { return decodeURIComponent(m[1]).replace(/[+]/g, " "); } catch (e) { /* ignore */ } }
      }
    } catch (e) { /* ignore */ }
    return "";
  }

  function visible(el) {
    if (!el) return false;
    try {
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }

  var SELECTORS = {
    "coupang": [".prod-buy-header__title", "[class*='prod-buy-header__title']", "h1.product-title", "h2.prod-title"],
    "naver-shopping": ["h2[class*='productTitle']", "[class*='productTitle']", "h2._1sW4J", "h2[class*='title']", ".product_title"],
    "naver-map": ["[class*='place_name']", "[class*='PlaceName']", "h1", "span[class*='place']"],
    "kakao-map": [".tit_name", "[class*='tit_name']", "[class*='place_name']", "h1"]
  };

  function anchorCandidates(site) {
    var out = [];
    (SELECTORS[site] || []).forEach(function (sel) { try { document.querySelectorAll(sel).forEach(function (el) { out.push(el); }); } catch (e) { /* ignore */ } });
    return out;
  }

  function findAnchor(site) {
    var cands = anchorCandidates(site).filter(visible);
    for (var i = 0; i < cands.length; i++) {
      var t = (cands[i].textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 2 && t.length <= 200) return cands[i];
    }
    var hs = Array.prototype.slice.call(document.querySelectorAll("h1, h2")).filter(visible);
    return hs.length ? hs[0] : null;
  }

  function ogTitle() {
    var m = document.querySelector('meta[property="og:title"]');
    return m ? m.getAttribute("content") || "" : "";
  }

  function extractName(site) {
    var cands = anchorCandidates(site).filter(visible);
    for (var i = 0; i < cands.length; i++) {
      var t = cleanTitle(cands[i].textContent, site);
      if (t && t.length >= 2 && t.length <= 54) return t;
    }
    var og = cleanTitle(ogTitle(), site);
    if (og) return og;
    var dt = cleanTitle(document.title, site);
    if (dt) return dt;
    var fromUrl = cleanTitle(parseUrlName(site), site);
    return fromUrl || "";
  }

  // ---------- cache + fetch (5-minute local cache, same key as popup.js) ----------
  function normKey(s) {
    return String(s || "").toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, "");
  }
  function getCached(q) {
    return new Promise(function (resolve) {
      try {
        var key = "fb.cache." + normKey(q);
        chrome.storage.local.get(key, function (obj) {
          var it = obj && obj[key];
          if (it && it.data && Date.now() - it.ts < FRESH_MS) resolve(it.data);
          else resolve(null);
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
  function fetchBadge(q) {
    return getCached(q).then(function (hit) {
      if (hit) return hit;
      return fetch(WORKER + "/api/badge?q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
        .then(function (data) { setCached(q, data); return data; });
    });
  }

  // ---------- inject state ----------
  var state = { site: null, name: "", anchor: null, badgeHost: null, popHost: null, popOpen: false, data: null, token: 0 };

  function removeInjected() {
    if (state.badgeHost && state.badgeHost.parentNode) state.badgeHost.parentNode.removeChild(state.badgeHost);
    if (state.popHost && state.popHost.parentNode) state.popHost.parentNode.removeChild(state.popHost);
    if (state.anchor && state.anchor.getAttribute) state.anchor.removeAttribute("data-factbadge-anchor");
    state.badgeHost = null; state.popHost = null; state.popOpen = false; state.anchor = null;
    closePop();
  }

  function positionPop() {
    if (!state.popHost || !state.badgeHost) return;
    var r = state.badgeHost.getBoundingClientRect();
    var w = Math.min(340, window.innerWidth - 16);
    var left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    var top = r.bottom + 8;
    var pop = state.popHost.shadowRoot && state.popHost.shadowRoot.querySelector(".p");
    var ph = pop ? pop.getBoundingClientRect().height : 220;
    if (top + ph > window.innerHeight - 8 && r.top - ph - 8 > 8) top = r.top - ph - 8;
    state.popHost.style.left = left + "px";
    state.popHost.style.top = Math.max(8, top) + "px";
  }

  function closePop() {
    state.popOpen = false;
    if (state.popHost) state.popHost.style.display = "none";
  }

  function linkEl(href, label, external) {
    var a = h("a", { href: href, text: label });
    if (external) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); }
    return a;
  }

  function buildPopover(data) {
    var pop = h("div", { class: "p" });
    if (!data || !data.matched) {
      pop.appendChild(h("div", { class: "head" }, h("span", { html: SHIELD }), h("strong", { text: "GenRank 판독 정보 없음" })));
      pop.appendChild(h("p", { class: "msg", text: (data && data.message) || "이 이름에 해당하는 항목을 찾지 못했어요. 상품명·장소명을 조금 더 짧게 줄여 팝업에서 검색해 보세요." }));
      var sugs = h("div", { class: "sugs" });
      ((data && data.suggestions) || []).forEach(function (s) {
        sugs.appendChild(linkEl(WORKER + s.page, s.name, true));
      });
      if (sugs.childNodes.length) pop.appendChild(sugs);
      pop.appendChild(h("div", { class: "foot" }, h("span", { class: "src", text: "출처: GenRank.com" }), linkEl(WORKER + "/check?q=" + encodeURIComponent((data && data.query) || state.name), "팩트배지에서 판독", true), linkEl(WORKER + "/", "팩트배지 홈", true)));
      return pop;
    }
    var c = data.category || {};
    var cs = data.consensus || {};
    pop.appendChild(h("div", { class: "head" }, h("span", { html: SHIELD }), h("strong", { text: c.name + " " + c.rank + "위" }), h("span", { class: "of", text: "/ " + c.total })));
    pop.appendChild(h("p", { class: "cons", text: "AI " + (cs.of || 6) + "곳 중 " + (cs.mentioned || 0) + "곳이 답에 넣음" + (cs.meanRank ? " · 평균 " + cs.meanRank + "위" : "") + " · " + data.name }));
    if (data.question && data.question.text) pop.appendChild(h("p", { class: "q", text: "“" + data.question.text + "”" }));
    var cit = data.citation;
    if (cit && cit.url) {
      pop.appendChild(h("a", { class: "cite", href: cit.url, target: "_blank", rel: "noopener noreferrer" },
        h("span", { class: "lbl", text: "인용 출처 1줄" }),
        h("span", { class: "dom", text: cit.domain }),
        h("span", { class: "tit", text: cit.title && cit.title !== cit.domain ? cit.title : "AI 답변이 인용한 페이지" })));
    } else if (data.sources && data.sources.length) {
      pop.appendChild(h("a", { class: "cite", href: "https://" + data.sources[0].domain, target: "_blank", rel: "noopener noreferrer" },
        h("span", { class: "lbl", text: "인용 출처 1줄" }),
        h("span", { class: "dom", text: data.sources[0].domain }),
        h("span", { class: "tit", text: "AI 답변 " + (data.sources[0].answers || 0) + "건이 인용한 도메인" })));
    }
    var alt = data.alternatives && data.alternatives[0];
    if (alt) {
      pop.appendChild(h("p", { class: "alt" }, h("span", { class: "lbl", text: "대체 1위" }), " " + alt.name + " ", alt.rank ? h("em", { text: alt.rank + "위" }) : null));
    }
    if (data.stale) pop.appendChild(h("p", { class: "stale", text: data.message || "폴백 스냅샷으로 표시 중이에요." }));
    pop.appendChild(h("div", { class: "foot" },
      h("span", { class: "src", text: "출처: GenRank.com · " + (data.weekLabel || "") }),
      linkEl(WORKER + (data.page || "/"), "판독 카드", true),
      linkEl((data.links && data.links.genrankEntity) || "https://www.genrank.com/ko-kr", "GenRank 원문", true)));
    return pop;
  }

  function renderPopover() {
    var host = state.popHost;
    if (!host) {
      host = document.createElement("div");
      host.id = "factbadge-pop-host";
      host.style.position = "fixed";
      host.style.top = "0"; host.style.left = "0";
      host.style.zIndex = "2147483646";
      document.documentElement.appendChild(host);
      var sh = host.attachShadow({ mode: "open" });
      var st = document.createElement("style"); st.textContent = POP_CSS; sh.appendChild(st);
      host.addEventListener("click", function (ev) { ev.stopPropagation(); });
      state.popHost = host;
    }
    var root = host.shadowRoot;
    var old = root.querySelector(".p");
    if (old) old.parentNode.removeChild(old);
    root.appendChild(buildPopover(state.data));
    host.style.display = "block";
    positionPop();
  }

  function badgeText(data) {
    if (!data) return "판독 불러오는 중…";
    if (!data.matched) return "GenRank 미등록 · 출처 보기";
    return "AI 합의 " + data.category.rank + "위 · 출처 보기";
  }

  function renderBadge(data, floating) {
    if (!state.badgeHost) return;
    var sh = state.badgeHost.shadowRoot;
    var btn = sh.querySelector(".b");
    if (!btn) return;
    btn.className = "b" + (floating ? " float" : "") + (data ? "" : " loading");
    btn.textContent = "";
    btn.appendChild(h("span", { html: SHIELD }));
    btn.appendChild(h("span", { text: badgeText(data) }));
    btn.setAttribute("aria-label", "팩트배지: " + badgeText(data) + (data && data.name ? " · " + data.name : ""));
  }

  function createBadgeHost(anchor, floating) {
    var host = document.createElement("span");
    host.id = "factbadge-badge-host";
    host.setAttribute("data-factbadge", "1");
    host.style.all = "initial";
    host.style.display = "inline-block";
    host.style.verticalAlign = "middle";
    var sh = host.attachShadow({ mode: "open" });
    var st = document.createElement("style"); st.textContent = BADGE_CSS; sh.appendChild(st);
    var btn = h("button", { class: "b loading", type: "button" });
    btn.addEventListener("click", function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (state.popOpen) { closePop(); return; }
      state.popOpen = true;
      renderPopover();
    });
    sh.appendChild(btn);
    if (floating) {
      host.style.position = "fixed";
      host.style.right = "16px";
      host.style.bottom = "16px";
      host.style.zIndex = "2147483645";
      document.documentElement.appendChild(host);
    } else {
      anchor.appendChild(host);
      anchor.setAttribute("data-factbadge-anchor", "1");
    }
    state.badgeHost = host;
  }

  document.addEventListener("click", function () { if (state.popOpen) closePop(); });
  window.addEventListener("resize", function () { if (state.popOpen) positionPop(); });
  window.addEventListener("scroll", function () { if (state.popOpen) positionPop(); }, true);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && state.popOpen) closePop(); });

  function runForName(site, name) {
    removeInjected();
    state.site = site; state.name = name; state.data = null;
    var anchor = findAnchor(site);
    var floating = !anchor;
    createBadgeHost(anchor, floating);
    if (anchor) state.anchor = anchor;
    renderBadge(null, floating);
    var token = ++state.token;
    fetchBadge(name).then(function (data) {
      if (token !== state.token) return;
      state.data = data;
      renderBadge(data, floating);
      if (state.popOpen) renderPopover();
    }).catch(function () {
      if (token !== state.token) return;
      state.data = { matched: false, query: name, message: "팩트배지 Worker에 연결하지 못했어요. 잠시 뒤 페이지를 새로고침해 주세요." };
      renderBadge(state.data, floating);
    });
  }

  function tick() {
    var site = hostOf(location.hostname);
    if (!site) return;
    var name = extractName(site);
    if (!name) return;
    if (name !== state.name || !state.badgeHost || !state.badgeHost.isConnected) {
      runForName(site, name);
    } else if (state.anchor && !state.anchor.isConnected && state.badgeHost && !state.badgeHost.isConnected) {
      runForName(site, name);
    }
  }

  var ticks = 0;
  function start() {
    var site = hostOf(location.hostname);
    if (!site) return;
    tick();
    var timer = setInterval(function () {
      ticks++;
      tick();
      if (ticks > 24) clearInterval(timer); // watch SPA navigation for ~1 minute
    }, 2500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
