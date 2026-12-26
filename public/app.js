/* 팩트쇼핑 client script: simulator tabs + badge popovers, checklist (localStorage), share copy, todo anchors. */
(function () {
  "use strict";

  // ---------- toast ----------
  var toastEl = null;
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2200);
  }

  // ---------- simulator tabs ----------
  document.querySelectorAll("[data-sim]").forEach(function (sim) {
    var tabs = sim.querySelectorAll("[data-sim-tab]");
    var panes = sim.querySelectorAll("[data-sim-pane]");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var id = tab.getAttribute("data-sim-tab");
        tabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle("is-on", on);
          t.setAttribute("aria-selected", on ? "true" : "false");
        });
        panes.forEach(function (p) {
          var show = p.getAttribute("data-sim-pane") === id;
          if (show) p.removeAttribute("hidden"); else p.setAttribute("hidden", "");
        });
        closePops(sim);
      });
    });
  });

  // ---------- badge popovers ----------
  function closePops(root) {
    (root || document).querySelectorAll(".fb-pop").forEach(function (pop) { pop.setAttribute("hidden", ""); });
    (root || document).querySelectorAll(".fb-badge").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
  }

  document.addEventListener("click", function (ev) {
    var badge = ev.target.closest ? ev.target.closest(".fb-badge") : null;
    if (badge) {
      ev.preventDefault();
      ev.stopPropagation();
      var mock = badge.closest(".mock") || document;
      var pop = mock.querySelector(".fb-pop");
      if (!pop) return;
      var willOpen = pop.hasAttribute("hidden");
      closePops(document);
      if (willOpen) {
        pop.removeAttribute("hidden");
        badge.setAttribute("aria-expanded", "true");
      }
      return;
    }
    if (ev.target.closest && ev.target.closest(".fb-pop")) return;
    closePops(document);
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") closePops(document);
  });

  // ---------- checklist (localStorage: factbadge.v1) ----------
  var STORE_KEY = "factbadge.v1";
  function readStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      if (!obj || typeof obj !== "object") obj = {};
      if (!obj.checks || typeof obj.checks !== "object") obj.checks = {};
      if (!obj.bookmarks || typeof obj.bookmarks !== "object") obj.bookmarks = {};
      return obj;
    } catch (e) { return { checks: {}, bookmarks: {} }; }
  }
  function writeStore(obj) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(obj)); } catch (e) { /* private mode */ }
  }
  function updateProgress(list) {
    var panel = list.closest(".panel") || list.parentElement;
    var out = panel ? panel.querySelector("[data-check-progress]") : null;
    if (!out) return;
    var boxes = list.querySelectorAll("input[type=checkbox]");
    var done = 0;
    boxes.forEach(function (b) { if (b.checked) done++; });
    out.textContent = done + " / " + boxes.length;
  }
  document.querySelectorAll("[data-checklist]").forEach(function (list) {
    var key = list.getAttribute("data-key") || "";
    var store = readStore();
    var saved = store.checks[key] || [];
    var boxes = list.querySelectorAll("input[type=checkbox]");
    boxes.forEach(function (box) {
      var idx = Number(box.getAttribute("data-check-index") || 0);
      box.checked = !!saved[idx];
      box.addEventListener("change", function () {
        var s = readStore();
        var arr = [];
        list.querySelectorAll("input[type=checkbox]").forEach(function (b) { arr[Number(b.getAttribute("data-check-index") || 0)] = !!b.checked; });
        s.checks[key] = arr;
        writeStore(s);
        updateProgress(list);
      });
    });
    updateProgress(list);
  });

  // ---------- todo anchors (#alts, #checklist) — highlight the target panel ----------
  document.querySelectorAll(".todo-btn[href^='#']").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = document.querySelector(btn.getAttribute("href"));
      if (!target) return;
      target.classList.remove("flash-target");
      void target.offsetWidth;
      target.classList.add("flash-target");
    });
  });

  // ---------- share link copy ----------
  function shareUrl() {
    try {
      var u = new URL(window.location.href);
      u.searchParams.delete("sim");
      return u.toString();
    } catch (e) { return window.location.href; }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  document.querySelectorAll("[data-share]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var url = shareUrl();
      copyText(url).then(function (ok) {
        if (ok) toast("공유 링크를 복사했어요");
        else toast("복사하지 못했어요. 주소창의 주소를 복사해 주세요.");
      });
    });
  });

  // ---------- explore: main banner carousel (arrows, dots, swipe, indicator, autoplay, pause) ----------
  document.querySelectorAll("[data-carousel]").forEach(function (car) {
    var track = car.querySelector("[data-carousel-track]");
    var slides = Array.prototype.slice.call(car.querySelectorAll("[data-slide]"));
    var ind = car.querySelector("[data-carousel-indicator]");
    var dots = Array.prototype.slice.call(car.querySelectorAll("[data-carousel-dot]"));
    var prevBtn = car.querySelector("[data-carousel-prev]");
    var nextBtn = car.querySelector("[data-carousel-next]");
    var pauseBtn = car.querySelector("[data-carousel-pause]");
    if (!track || !slides.length) return;
    var idx = 0;
    var timer = null;
    var paused = false;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var INTERVAL = 5000;

    function renderInd() {
      if (ind) ind.textContent = (idx + 1) + " / " + slides.length;
      dots.forEach(function (d, i) { d.classList.toggle("is-on", i === idx); });
      car.setAttribute("data-active-slide", String(idx));
    }
    function slideLeft(i) {
      var a = slides[i].getBoundingClientRect();
      var b = track.getBoundingClientRect();
      return a.left - b.left + track.scrollLeft;
    }
    function goTo(i, instant) {
      idx = Math.max(0, Math.min(slides.length - 1, i));
      try {
        track.scrollTo({ left: slideLeft(idx), behavior: instant || reduce ? "auto" : "smooth" });
      } catch (e) { track.scrollLeft = slideLeft(idx); }
      renderInd();
    }
    function next() { goTo(idx + 1 >= slides.length ? 0 : idx + 1); }
    function prev() { goTo(idx - 1 < 0 ? slides.length - 1 : idx - 1); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      stop();
      if (paused || reduce || document.hidden) return;
      timer = setInterval(next, INTERVAL);
    }
    if (prevBtn) prevBtn.addEventListener("click", function () { prev(); start(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { next(); start(); });
    dots.forEach(function (d, i) {
      d.addEventListener("click", function () { goTo(i); start(); });
    });
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        paused = !paused;
        pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
        pauseBtn.textContent = paused ? "재생" : "일시정지";
        if (paused) stop(); else start();
      });
    }
    var ticking = false;
    track.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var w = track.clientWidth || 1;
        var i = Math.round(track.scrollLeft / w);
        i = Math.max(0, Math.min(slides.length - 1, i));
        if (i !== idx) { idx = i; renderInd(); }
      });
    }, { passive: true });
    track.addEventListener("touchend", function () { start(); }, { passive: true });
    track.addEventListener("pointerup", function () { start(); });
    track.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowRight") { ev.preventDefault(); next(); start(); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); prev(); start(); }
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
    renderInd();
    start();
  });

  // ---------- explore: sort select auto-submit ----------
  document.querySelectorAll("[data-sort-form]").forEach(function (form) {
    var sel = form.querySelector("[data-sort-select]");
    if (!sel) return;
    sel.addEventListener("change", function () {
      var cat = form.querySelector("input[name=cat]");
      var params = new URLSearchParams();
      params.set("cat", cat ? cat.value : "all");
      params.set("sort", sel.value);
      var qEl = form.querySelector("input[name=q]");
      if (qEl && qEl.value) params.set("q", qEl.value);
      window.location.href = "/explore?" + params.toString() + "#catalog";
    });
  });

  // ================= v4 home · theme · bookmarks =================

  // ---------- theme toggle (localStorage: factbadge.theme) ----------
  function applyTheme(theme, persist) {
    var t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    if (persist) { try { localStorage.setItem("factbadge.theme", t); } catch (e) { /* private */ } }
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
      btn.setAttribute("aria-label", t === "dark" ? "라이트 모드 전환" : "다크 모드 전환");
      btn.setAttribute("title", t === "dark" ? "라이트 모드" : "다크 모드");
    });
  }
  applyTheme(document.documentElement.getAttribute("data-theme"), false);
  document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark", true);
    });
  });

  // ---------- hero category chip (auto rotate + click) ----------
  (function () {
    var chip = document.querySelector("[data-hero-chip]");
    var dataEl = document.getElementById("v4-chip-data");
    if (!chip || !dataEl) return;
    var items = [];
    try { items = JSON.parse(dataEl.textContent || "[]"); } catch (e) { items = []; }
    if (!items.length) return;
    var txt = chip.querySelector("[data-hero-chip-txt]");
    var ic = chip.querySelector("[data-hero-chip-ic]");
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var idx = 0;
    var timer = null;
    function show(i) {
      idx = ((i % items.length) + items.length) % items.length;
      var it = items[idx];
      if (txt) txt.textContent = it.l;
      var tpl = document.querySelector('[data-chip-tpl="' + it.t + '"]');
      if (ic && tpl) ic.innerHTML = tpl.innerHTML;
      chip.setAttribute("data-chip-index", String(idx));
      if (!reduce) { chip.classList.remove("is-swap"); void chip.offsetWidth; chip.classList.add("is-swap"); }
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() { stop(); if (reduce || document.hidden) return; timer = setInterval(function () { show(idx + 1); }, 2800); }
    chip.addEventListener("click", function () { show(idx + 1); start(); });
    chip.addEventListener("mouseenter", stop);
    chip.addEventListener("mouseleave", start);
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
    show(0);
    start();
  })();

  // ---------- 검증 | 검색 mode switch ----------
  document.querySelectorAll("[data-mode-switch]").forEach(function (sw) {
    var form = document.querySelector("[data-v4-search-form]");
    var tabs = sw.querySelectorAll("[data-mode-tab]");
    function setMode(mode) {
      tabs.forEach(function (t) {
        var on = t.getAttribute("data-mode-tab") === mode;
        t.classList.toggle("is-on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      sw.setAttribute("data-mode", mode);
      if (form) {
        form.setAttribute("action", mode === "search" ? "/explore" : "/check");
        form.setAttribute("data-mode", mode);
        var input = form.querySelector("input[name=q]");
        if (input) input.setAttribute("placeholder", mode === "search" ? "검색어를 입력하세요" : "갤럭시 S26 울트라");
      }
    }
    tabs.forEach(function (t) {
      t.addEventListener("click", function () { setMode(t.getAttribute("data-mode-tab")); });
    });
    sw.setAttribute("data-mode", "verify");
  });

  // ---------- 오늘의 비교: 예측 → 공개 (localStorage factbadge.duel.v1, 당일 한정) ----------
  function todayKst() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  document.querySelectorAll("[data-widget='duel']").forEach(function (w) {
    var box = w.querySelector(".duel-cmp");
    if (!box) return;
    var sides = Array.prototype.slice.call(box.querySelectorAll(".dc-side"));
    var hint = w.querySelector("[data-dc-hint]");
    var duelId = box.getAttribute("data-duel") || "";
    var date = box.getAttribute("data-duel-date") || "";
    var KEY = "factbadge.duel.v1";
    function reveal(choice, save) {
      box.classList.add("is-revealed");
      sides.forEach(function (s) {
        var picked = s.getAttribute("data-duel-pick") === choice;
        s.classList.toggle("is-picked", picked);
        s.setAttribute("aria-pressed", picked ? "true" : "false");
      });
      if (hint) hint.hidden = true;
      w.setAttribute("data-duel-choice", choice);
      if (save) {
        try { localStorage.setItem(KEY, JSON.stringify({ date: date || todayKst(), duel: duelId, choice: choice })); } catch (e) { /* private */ }
      }
    }
    sides.forEach(function (s) {
      s.addEventListener("click", function () { reveal(s.getAttribute("data-duel-pick"), true); });
    });
    if (date && date === todayKst()) {
      try {
        var saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved && saved.date === date && saved.duel === duelId && sides.some(function (s) { return s.getAttribute("data-duel-pick") === saved.choice; })) {
          reveal(saved.choice, false);
        }
      } catch (e) { /* ignore */ }
    }
  });

  // ---------- 최근 찾아본 제품 기록 (localStorage factbadge.recents) ----------
  (function () {
    var el = document.querySelector("[data-recent-product]");
    if (!el) return;
    var rec = {
      slug: el.getAttribute("data-slug") || "", name: el.getAttribute("data-name") || "",
      cat: el.getAttribute("data-cat") || "", catName: el.getAttribute("data-cat-name") || "", at: Date.now(),
    };
    if (!rec.slug || !rec.cat) return;
    var KEY = "factbadge.recents";
    try {
      var arr = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(arr)) arr = [];
      arr = arr.filter(function (x) { return x && x.slug !== rec.slug; });
      arr.unshift(rec);
      localStorage.setItem(KEY, JSON.stringify(arr.slice(0, 12)));
    } catch (e) { /* private */ }
  })();

  // ---------- 홈 추천 위젯: 최근 찾아본 제품과 같은 카테고리 상위 제품으로 동적 갱신 ----------
  (function () {
    var w = document.querySelector("[data-widget='reco']");
    var dataEl = document.getElementById("v4-reco-data");
    if (!w || !dataEl) return;
    var data = {};
    try { data = JSON.parse(dataEl.textContent || "{}"); } catch (e) { return; }
    var rec = null;
    try { var arr = JSON.parse(localStorage.getItem("factbadge.recents") || "[]"); rec = Array.isArray(arr) && arr.length ? arr[0] : null; } catch (e) { rec = null; }
    if (!rec || !rec.cat || !rec.slug) return;
    var entry = data[rec.cat];
    if (!entry) return;
    var pick = entry.top && entry.top.u !== rec.slug ? entry.top : (entry.next || entry.top);
    if (!pick) return;
    function setTxt(sel, v) { var n = w.querySelector(sel); if (n) n.textContent = v; }
    var href = "/check/" + encodeURIComponent(pick.u);
    w.setAttribute("data-reco-mode", "recent");
    w.setAttribute("data-reco-slug", pick.u);
    w.setAttribute("data-reco-cat", rec.cat);
    setTxt("[data-reco-pre]", "최근 찾아본");
    var pill = w.querySelector("[data-reco-pill]");
    if (pill) { pill.textContent = rec.name; pill.setAttribute("href", "/check/" + encodeURIComponent(rec.slug)); }
    setTxt("[data-reco-post]", "관련 제품");
    setTxt("[data-reco-score]", pick.s === null || pick.s === undefined ? "-" : (Number.isInteger(Number(pick.s)) ? String(pick.s) : Number(pick.s).toFixed(1)));
    setTxt("[data-reco-basis]", pick.b || "");
    var nameEl = w.querySelector("[data-reco-name]");
    if (nameEl) { nameEl.textContent = pick.n; nameEl.setAttribute("href", href); }
    var card = w.querySelector("[data-reco-card]");
    if (card) card.setAttribute("href", href);
    var arrow = w.querySelector("[data-reco-arrow]");
    if (arrow) arrow.setAttribute("href", href);
    var thumb = w.querySelector("[data-reco-thumb]");
    if (thumb) {
      var tpl = document.querySelector('[data-thumb-tpl="' + pick.t + '"]');
      thumb.innerHTML = '<span class="v4-thumb" data-thumb="svg" data-thumb-kind="' + pick.t + '" aria-hidden="true">' + (tpl ? tpl.innerHTML : "") + "</span>";
    }
    var priceEl = w.querySelector("[data-reco-price]");
    if (priceEl) {
      var oldA = priceEl.querySelector("a");
      var oldIc = oldA ? oldA.querySelector("svg") : null;
      var a = document.createElement("a");
      a.className = "vw-price";
      a.setAttribute("data-price", "compare");
      a.href = "https://search.shopping.naver.com/search/all?query=" + encodeURIComponent(pick.n);
      a.target = "_blank";
      a.rel = "noopener";
      a.appendChild(document.createTextNode("가격 비교 "));
      if (oldIc) a.appendChild(oldIc.cloneNode(true));
      priceEl.innerHTML = "";
      priceEl.appendChild(a);
    }
  })();

  // ---------- 저장한 제품 (북마크) — localStorage factbadge.v1.bookmarks ----------
  function readBookmarks() {
    var b = readStore().bookmarks || {};
    return Object.keys(b).map(function (k) { return b[k]; }).filter(Boolean).sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
  }
  function syncBookmarkButtons() {
    var b = readStore().bookmarks || {};
    document.querySelectorAll("[data-bookmark-toggle]").forEach(function (btn) {
      var on = !!b[btn.getAttribute("data-bm-slug")];
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-on", on);
      var lbl = btn.querySelector("[data-bm-label]");
      if (lbl) lbl.textContent = on ? "저장됨" : "저장";
    });
  }
  document.querySelectorAll("[data-bookmark-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var slug = btn.getAttribute("data-bm-slug");
      if (!slug) return;
      var s = readStore();
      if (s.bookmarks[slug]) {
        delete s.bookmarks[slug];
        writeStore(s);
        toast("저장을 해제했어요");
      } else {
        s.bookmarks[slug] = {
          slug: slug, name: btn.getAttribute("data-bm-name") || slug,
          cat: btn.getAttribute("data-bm-cat") || "", score: btn.getAttribute("data-bm-score") || "", at: Date.now(),
        };
        writeStore(s);
        toast("저장한 제품에 담았어요");
      }
      syncBookmarkButtons();
    });
  });
  syncBookmarkButtons();

  // ---------- /saved: 저장한 제품 목록 렌더 ----------
  (function () {
    var list = document.querySelector("[data-saved-list]");
    if (!list) return;
    var empty = document.querySelector("[data-saved-empty]");
    var TRASH = '<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/><path d="M10.5 10.5v5"/><path d="M13.5 10.5v5"/></svg>';
    function h(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; });
    }
    function dayLabel(at) {
      try { return new Date(at).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }); } catch (e) { return ""; }
    }
    function render() {
      var items = readBookmarks();
      if (!items.length) {
        list.innerHTML = "";
        list.hidden = true;
        if (empty) empty.hidden = false;
        return;
      }
      if (empty) empty.hidden = true;
      list.hidden = false;
      list.innerHTML = items.map(function (it) {
        var href = "/check/" + encodeURIComponent(it.slug);
        var score = it.score ? '<span class="sv-score">팩트 점수 <strong>' + h(it.score) + '</strong></span>' : "";
        return '<li class="saved-item" data-saved-item="' + h(it.slug) + '">' +
          '<div class="sv-main"><a class="sv-name" href="' + href + '">' + h(it.name) + '</a>' +
          '<span class="sv-meta">' + h(it.cat || "제품") + (it.at ? " · " + h(dayLabel(it.at)) + " 저장" : "") + '</span></div>' +
          score +
          '<div class="sv-acts"><a class="btn btn-ghost btn-sm" href="' + href + '">다시 보기</a>' +
          '<button class="sv-remove" type="button" data-saved-remove="' + h(it.slug) + '" aria-label="' + h(it.name) + ' 저장 해제">' + TRASH + '</button></div></li>';
      }).join("");
    }
    list.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest("[data-saved-remove]") : null;
      if (!btn) return;
      var slug = btn.getAttribute("data-saved-remove");
      var s = readStore();
      if (s.bookmarks[slug]) {
        delete s.bookmarks[slug];
        writeStore(s);
        toast("저장을 해제했어요");
        render();
      }
    });
    render();
  })();

  // ---------- v4 explore: 인기 순위 카테고리 드롭다운 → /explore?cat=…#rank ----------
  document.querySelectorAll("[data-rank-form]").forEach(function (form) {
    var sel = form.querySelector("[data-rank-select]");
    if (!sel) return;
    sel.addEventListener("change", function () {
      var v = sel.value || "all";
      window.location.href = "/explore?cat=" + encodeURIComponent(v) + "#rank";
    });
  });

  // ---------- v4 check: 최저가 안내 (i) ----------
  document.querySelectorAll("[data-ck-info]").forEach(function (btn) {
    var pop = document.getElementById(btn.getAttribute("aria-controls") || "ck-info-pop");
    if (!pop) return;
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var willOpen = pop.hasAttribute("hidden");
      if (willOpen) pop.removeAttribute("hidden"); else pop.setAttribute("hidden", "");
      btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
  });
  document.addEventListener("click", function (ev) {
    document.querySelectorAll("[data-ck-info-pop]").forEach(function (pop) {
      if (pop.hasAttribute("hidden")) return;
      if (pop.contains(ev.target) || (ev.target.closest && ev.target.closest("[data-ck-info]"))) return;
      pop.setAttribute("hidden", "");
      var btn = document.querySelector('[data-ck-info][aria-controls="' + pop.id + '"]');
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  });

  // ---------- v4 check: 점수 분석 카드 → 인라인 상세 패널 (팝업/모달 없음) ----------
  document.querySelectorAll("[data-ck-cards]").forEach(function (grid) {
    var wrap = grid.parentElement;
    var panelsBox = wrap ? wrap.querySelector("[data-ck-panels]") : null;
    if (!panelsBox) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll("[data-ck-card]"));
    var panels = Array.prototype.slice.call(panelsBox.querySelectorAll("[data-ck-panel]"));
    var currentKey = null;
    function open(key) {
      currentKey = key;
      cards.forEach(function (c) {
        var on = c.getAttribute("data-ck-card") === key;
        c.classList.toggle("is-open", on);
        c.setAttribute("aria-expanded", on ? "true" : "false");
      });
      panels.forEach(function (p) { p.hidden = p.getAttribute("data-ck-panel") !== key; });
      panelsBox.hidden = !key;
      if (key) {
        panelsBox.classList.remove("is-swap");
        void panelsBox.offsetWidth;
        panelsBox.classList.add("is-swap");
      }
    }
    cards.forEach(function (c) {
      c.addEventListener("click", function () {
        var key = c.getAttribute("data-ck-card");
        open(currentKey === key ? null : key);
      });
    });
    panelsBox.querySelectorAll("[data-ck-panel-close]").forEach(function (b) {
      b.addEventListener("click", function () { open(null); });
    });
  });
})();
