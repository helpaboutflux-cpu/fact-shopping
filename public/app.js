/* 팩트쇼핑 client script: simulator tabs + badge popovers, checklist (localStorage), share copy, todo anchors, v4.2 price/review hydration. */
(function () {
  "use strict";
  var FBH = null; // v4.2 hydration controller (assigned at the bottom of this IIFE)

  // ================= v4.8: product photo error fallback =================
  // A Google Shopping thumbnail can fail later (expired URL, hotlink block, network). Instead of a
  // broken-image icon, replace the <img> with the honest monogram placeholder built from its
  // data-fb-mono letter (explore card · weekly reco · /check hero). Works on swapped fragments too.
  (function () {
    function imgFallback(img) {
      if (!img || img.nodeType !== 1 || img.tagName !== "IMG") return false;
      var cls = img.classList;
      if (!cls || !(cls.contains("sc-img") || cls.contains("ex-reco-img") || cls.contains("pdp-photo-img"))) return false;
      if (img.getAttribute("data-img-failed") === "1") return true;
      img.setAttribute("data-img-failed", "1");
      var mono = img.getAttribute("data-fb-mono") || "?";
      var card = img.closest ? img.closest("[data-thumb]") : null;
      var parent = img.parentNode;
      if (!parent) return false;
      if (cls.contains("pdp-photo-img")) {
        var photo = img.closest ? img.closest(".pdp-photo") : null;
        if (photo) {
          photo.classList.remove("is-live");
          photo.classList.add("is-empty");
          photo.setAttribute("data-pdp-photo", "placeholder");
          var pm = document.createElement("span");
          pm.className = "pdp-mono";
          pm.setAttribute("aria-hidden", "true");
          pm.textContent = mono;
          photo.insertBefore(pm, photo.firstChild);
        }
        img.hidden = true;
        return true;
      }
      var ph = document.createElement("span");
      ph.className = (cls.contains("ex-reco-img") ? "ex-reco-ill" : "sc-ph") + " img-fb-mono";
      ph.setAttribute("aria-hidden", "true");
      ph.textContent = mono;
      parent.replaceChild(ph, img);
      if (card) card.setAttribute("data-thumb", "placeholder");
      return true;
    }
    document.addEventListener("error", function (ev) { imgFallback(ev.target); }, true);
    try {
      var imgs = document.querySelectorAll("img.sc-img, img.ex-reco-img, img.pdp-photo-img");
      for (var i = 0; i < imgs.length; i++) if (imgs[i].complete && imgs[i].naturalWidth === 0) imgFallback(imgs[i]);
    } catch (e) { /* ignore */ }
  })();

  // ================= v4.7 motion: scroll-reveal + hero score count-up =================
  // Progressive enhancement: CSS hides [data-fb-reveal] only while <html class="fb-anim"> (set in <head> with a
  // 2.6s failsafe). No JS / reduced motion → nothing is hidden and every value is the SSR final value.
  (function () {
    var docEl = document.documentElement;
    window.__fbAnimReady = true;
    if (!docEl.classList.contains("fb-anim")) return;
    var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduce || typeof IntersectionObserver !== "function") { docEl.classList.remove("fb-anim"); return; }
    var DUR_MED = 420;
    var STAGGER = 55;
    var revealIO = null;
    var countIO = null;

    function delayFor(el) {
      if (el.hasAttribute("data-fb-delay")) return Math.max(0, Number(el.getAttribute("data-fb-delay")) || 0) * STAGGER;
      var group = el.parentElement;
      if (!group || !group.hasAttribute("data-fb-stagger")) return 0;
      var idx = 0;
      for (var i = 0; i < group.children.length; i++) {
        var c = group.children[i];
        if (c === el) break;
        if (c.hasAttribute("data-fb-reveal") && !c.hasAttribute("data-fb-done")) idx++;
      }
      return Math.min(idx, 6) * STAGGER;
    }

    function finishReveal(el) {
      if (el.__fbDoneTimer) { clearTimeout(el.__fbDoneTimer); el.__fbDoneTimer = null; }
      if (el.hasAttribute("data-fb-done")) return;
      el.setAttribute("data-fb-done", "1");
      el.classList.remove("is-in");
      try { el.style.removeProperty("--fb-d"); } catch (e) { /* ignore */ }
    }

    function reveal(el) {
      if (el.classList.contains("is-in") || el.hasAttribute("data-fb-done")) return;
      var delay = delayFor(el);
      try { el.style.setProperty("--fb-d", delay + "ms"); } catch (e) { /* ignore */ }
      el.classList.add("is-in");
      if (revealIO) revealIO.unobserve(el);
      var done = function (ev) {
        if (ev && ev.target !== el) return;
        if (ev && ev.propertyName && ev.propertyName !== "opacity" && ev.propertyName !== "transform") return;
        finishReveal(el);
      };
      el.addEventListener("transitionend", done);
      el.__fbDoneTimer = setTimeout(function () { finishReveal(el); }, delay + DUR_MED + 180);
    }

    function bindReveals(root) {
      if (!revealIO) {
        revealIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) { if (en.isIntersecting) reveal(en.target); });
        }, { rootMargin: "0px 0px -6% 0px", threshold: 0 });
      }
      var nodes = (root || document).querySelectorAll("[data-fb-reveal]:not([data-fb-done]):not([data-fb-bound])");
      Array.prototype.forEach.call(nodes, function (el) {
        el.setAttribute("data-fb-bound", "1");
        revealIO.observe(el);
      });
    }

    function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }

    function runCount(el) {
      if (el.getAttribute("data-fb-count-done") === "1") return;
      var targetEl = el.querySelector(".ck-score-n, [data-reco-score]") || el;
      var finalText = (targetEl.textContent || "").trim();
      var target = parseFloat(finalText.replace(/,/g, ""));
      if (!finalText || !isFinite(target) || target <= 0) return;
      el.setAttribute("data-fb-count-done", "1");
      var dec = (finalText.split(".")[1] || "").length;
      var dur = 650;
      try { dur = parseFloat(getComputedStyle(docEl).getPropertyValue("--dur-draw")) || 650; } catch (e) { dur = 650; }
      var start = null;
      function step(ts) {
        if (start === null) start = ts;
        var t = Math.min(1, (ts - start) / dur);
        var val = target * easeOutQuart(t);
        targetEl.textContent = t < 1 ? (dec ? val.toFixed(dec) : String(Math.round(val))) : finalText;
        if (t < 1) requestAnimationFrame(step); else targetEl.textContent = finalText;
      }
      requestAnimationFrame(step);
    }

    function bindCounts(root) {
      if (!countIO) {
        countIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            countIO.unobserve(en.target);
            runCount(en.target);
          });
        }, { rootMargin: "0px 0px -4% 0px", threshold: 0 });
      }
      var nodes = (root || document).querySelectorAll("[data-fb-count]:not([data-fb-count-bound])");
      Array.prototype.forEach.call(nodes, function (el) {
        el.setAttribute("data-fb-count-bound", "1");
        countIO.observe(el);
      });
    }

    // SVG draw-in: the charts keep vector-effect: non-scaling-stroke (stretched viewBox), so stroke dashes are
    // measured in screen pixels. Measure each line's real screen-space length → set --fb-len so the 650ms draw
    // finishes exactly at the end of the path; afterwards clear the dash pattern (resize-safe solid line).
    function screenPathLength(el) {
      var L = el.getTotalLength();
      var m = el.getScreenCTM();
      if (!L || !m) return 0;
      var n = 48, prev = null, total = 0;
      for (var i = 0; i <= n; i++) {
        var pt = el.getPointAtLength((L * i) / n);
        var sp = new DOMPoint(pt.x, pt.y).matrixTransform(m);
        if (prev) total += Math.sqrt((sp.x - prev.x) * (sp.x - prev.x) + (sp.y - prev.y) * (sp.y - prev.y));
        prev = sp;
      }
      return total;
    }
    function bindDraws(root) {
      var nodes = (root || document).querySelectorAll(".pdp-chart:not(.is-baseline) .pdp-chart-line, .ck-spark-line");
      Array.prototype.forEach.call(nodes, function (el) {
        if (el.getAttribute("data-fb-draw-bound") === "1") return;
        el.setAttribute("data-fb-draw-bound", "1");
        try {
          var len = screenPathLength(el);
          if (len > 0) el.style.setProperty("--fb-len", Math.ceil(len + 4) + "px");
        } catch (e) { /* keep CSS fallback */ }
        var clear = function () {
          el.style.strokeDasharray = "none";
          el.style.strokeDashoffset = "0";
        };
        el.addEventListener("animationend", function (ev) {
          if (ev.target === el && ev.animationName === "pdpLineDraw") clear();
        });
        setTimeout(clear, 950);
      });
    }

    window.FBMotion = {
      refresh: function (root) { bindReveals(root); bindCounts(root); bindDraws(root); },
    };
    bindReveals(document);
    bindCounts(document);
    bindDraws(document);
  })();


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
  // v4.6: delegated share handler — also works for buttons swapped in by /api/fragments hydration.
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-share]") : null;
    if (!btn) return;
    ev.preventDefault();
    var url = shareUrl();
    copyText(url).then(function (ok) {
      if (ok) toast("공유 링크를 복사했어요");
      else toast("복사하지 못했어요. 주소창의 주소를 복사해 주세요.");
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
  function initDuelWidgets() {
    document.querySelectorAll("[data-widget='duel']").forEach(function (w) {
      var box = w.querySelector(".duel-cmp");
      if (!box || box.getAttribute("data-duel-bound") === "1") return;
      box.setAttribute("data-duel-bound", "1");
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
  }
  initDuelWidgets();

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
  function applyRecentsReco() {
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
      a.setAttribute("data-price-q", pick.n);
      a.href = "https://search.shopping.naver.com/search/all?query=" + encodeURIComponent(pick.n);
      a.target = "_blank";
      a.rel = "noopener";
      a.appendChild(document.createTextNode("가격 비교 "));
      if (oldIc) a.appendChild(oldIc.cloneNode(true));
      priceEl.innerHTML = "";
      priceEl.appendChild(a);
    }
    // v4.2: let the hydration controller know this pick's price is also needed.
    window.__fbRecentsPick = pick.n;
    if (FBH && FBH.ready) FBH.addPrice(pick.n);
  }
  applyRecentsReco();

  // ---------- 저장한 제품 (북마크) — localStorage factbadge.v1.bookmarks ----------
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; });
  }
  var TRASH_SVG = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/><path d="M10.5 10.5v5"/><path d="M13.5 10.5v5"/></svg>';
  function readBookmarks() {
    var b = readStore().bookmarks || {};
    return Object.keys(b).map(function (k) { return b[k]; }).filter(Boolean).sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
  }
  // v5.0: 홈 ‘내 저장 목록’ 인라인 렌더 + 상단/홈 카운트 갱신 (다시 찾아올 이유).
  function updateSavedUI() {
    var items = readBookmarks();
    document.querySelectorAll("[data-saved-count]").forEach(function (el) { el.textContent = String(items.length); });
    document.querySelectorAll("[data-saved-count-badge]").forEach(function (el) {
      el.textContent = String(items.length);
      if (items.length) el.removeAttribute("hidden"); else el.setAttribute("hidden", "");
    });
    var list = document.querySelector("[data-home-saved-list]");
    if (!list) return;
    var empty = document.querySelector("[data-home-saved-empty]");
    if (!items.length) { list.hidden = true; list.innerHTML = ""; if (empty) empty.hidden = false; return; }
    if (empty) empty.hidden = true;
    list.hidden = false;
    list.innerHTML = items.slice(0, 6).map(function (it) {
      var href = "/check/" + encodeURIComponent(it.slug);
      return '<li class="hv-saved-row" data-saved-item="' + escHtml(it.slug) + '">' +
        '<a class="hv-saved-name" href="' + href + '">' + escHtml(it.name) + '</a>' +
        (it.score ? '<span class="hv-saved-score">팩트 <strong>' + escHtml(it.score) + '</strong></span>' : "") +
        '<span class="hv-saved-acts"><a class="hv-saved-go" href="' + href + '">다시 보기</a>' +
        '<button class="hv-saved-x" type="button" data-saved-remove="' + escHtml(it.slug) + '" aria-label="' + escHtml(it.name) + ' 저장 해제">' + TRASH_SVG + '</button></span></li>';
    }).join("") + (items.length > 6 ? '<li class="hv-saved-more"><a href="/saved">전체 ' + items.length + '개 보기</a></li>' : "");
  }
  function syncBookmarkButtons() {
    var b = readStore().bookmarks || {};
    document.querySelectorAll("[data-bookmark-toggle]").forEach(function (btn) {
      var on = !!b[btn.getAttribute("data-bm-slug")];
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-on", on);
      var lbl = btn.querySelector("[data-bm-label]");
      if (lbl) lbl.textContent = on ? (lbl.getAttribute("data-on-label") || "저장됨") : (lbl.getAttribute("data-off-label") || "저장");
    });
    updateSavedUI();
  }
  // v4.5: delegated bookmark handler — /explore cards (and cards swapped in by /api/fragments hydration)
  // are clickable without rebinding after every fragment swap.
  function popHeart(btn) {
    if (!btn) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    btn.classList.remove("is-pop");
    void btn.offsetWidth;
    btn.classList.add("is-pop");
    clearTimeout(btn.__fbPopTimer);
    btn.__fbPopTimer = setTimeout(function () { btn.classList.remove("is-pop"); }, 560);
  }
  function toggleBookmark(btn) {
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
      popHeart(btn);
    }
    syncBookmarkButtons();
  }
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-bookmark-toggle]") : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    toggleBookmark(btn);
  });
  // v5.0: 저장 해제 — /saved 목록과 홈 ‘내 저장 목록’ 공용 위임 핸들러.
  document.addEventListener("click", function (ev) {
    var rmv = ev.target.closest ? ev.target.closest("[data-saved-remove]") : null;
    if (!rmv) return;
    var slug = rmv.getAttribute("data-saved-remove");
    var s = readStore();
    if (s.bookmarks[slug]) {
      delete s.bookmarks[slug];
      writeStore(s);
      toast("저장을 해제했어요");
    }
    syncBookmarkButtons();
    if (typeof window.__fbSavedRender === "function") window.__fbSavedRender();
  });
  syncBookmarkButtons();

  // ---------- v5.0: 장바구니 팩트 진단 (localStorage factbadge.cart.v1, 최대 10개) ----------
  var CART_KEY = "factbadge.cart.v1";
  var CART_MAX = 10;
  function readCart() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) arr = [];
      return arr.filter(function (x) { return x && x.slug && typeof x.slug === "string"; }).slice(0, CART_MAX);
    } catch (e) { return []; }
  }
  function writeCart(arr) {
    try { localStorage.setItem(CART_KEY, JSON.stringify((arr || []).slice(0, CART_MAX))); } catch (e) { /* private mode */ }
  }
  function syncCartUI() {
    var arr = readCart();
    document.querySelectorAll("strong[data-cart-count]").forEach(function (el) { el.textContent = String(arr.length); });
    document.querySelectorAll("[data-cart-count-badge]").forEach(function (el) {
      el.textContent = String(arr.length);
      if (arr.length) el.removeAttribute("hidden"); else el.setAttribute("hidden", "");
    });
    document.querySelectorAll("[data-cart-add]").forEach(function (btn) {
      var on = arr.some(function (x) { return x.slug === btn.getAttribute("data-cart-slug"); });
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-on", on);
    });
  }
  function cartUrlFor(slugs) {
    return "/cart?items=" + (slugs || []).map(function (s) { return encodeURIComponent(s); }).join(",");
  }
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-cart-add]") : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    var slug = btn.getAttribute("data-cart-slug");
    if (!slug) return;
    var arr = readCart();
    var idx = -1;
    for (var i = 0; i < arr.length; i++) if (arr[i].slug === slug) { idx = i; break; }
    if (idx >= 0) {
      arr.splice(idx, 1);
      writeCart(arr);
      toast("장바구니에서 뺐어요");
    } else if (arr.length >= CART_MAX) {
      toast("장바구니는 최대 " + CART_MAX + "개까지 담을 수 있어요");
      return;
    } else {
      arr.push({ slug: slug, name: btn.getAttribute("data-cart-name") || slug, cat: btn.getAttribute("data-cart-cat") || "", at: Date.now() });
      writeCart(arr);
      toast("장바구니 진단에 담았어요 (" + arr.length + "/" + CART_MAX + ")");
    }
    syncCartUI();
  });
  syncCartUI();

  // ---------- v5.0: /cart — 예시 불러오기 · 1클릭 교체 · 빼기 · 공유 · 비우기 ----------
  (function () {
    var shell = document.querySelector(".ct-shell");
    if (!shell) return;
    function currentSlugs() {
      try {
        var p = new URLSearchParams(location.search).get("items") || "";
        if (!p) return null;
        var out = [];
        p.split(",").forEach(function (t) {
          t = t.trim(); if (!t) return;
          try { t = decodeURIComponent(t); } catch (e) { /* keep */ }
          if (t) out.push(t);
        });
        return out.length ? out : null;
      } catch (e) { return null; }
    }
    var cur = currentSlugs();
    if (!cur && readCart().length) {
      location.replace(cartUrlFor(readCart().map(function (x) { return x.slug; })));
      return;
    }
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      var ex = t.closest ? t.closest("button[data-cart-example]") : null;
      if (ex) {
        var slugs = (ex.getAttribute("data-cart-slugs") || "").split(",").map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } }).filter(Boolean).slice(0, CART_MAX);
        if (!slugs.length) return;
        writeCart(slugs.map(function (s) { return { slug: s, name: s, at: Date.now() }; }));
        syncCartUI();
        location.href = cartUrlFor(slugs);
        return;
      }
      var rep = t.closest ? t.closest("[data-cart-replace]") : null;
      if (rep) {
        var oldSlug = rep.getAttribute("data-cart-old"), newSlug = rep.getAttribute("data-cart-alt");
        var arr = readCart();
        var done = false;
        for (var i = 0; i < arr.length; i++) {
          if (arr[i].slug === oldSlug) {
            arr[i].slug = newSlug;
            arr[i].name = rep.getAttribute("data-cart-alt-name") || newSlug;
            arr[i].at = Date.now();
            done = true;
          }
        }
        if (!done) arr.push({ slug: newSlug, name: rep.getAttribute("data-cart-alt-name") || newSlug, at: Date.now() });
        writeCart(arr);
        toast("대체 1위로 바꿨어요 — 다시 진단합니다");
        syncCartUI();
        location.href = cartUrlFor(arr.map(function (x) { return x.slug; }));
        return;
      }
      var rem = t.closest ? t.closest("[data-cart-remove]") : null;
      if (rem) {
        var rslug = rem.getAttribute("data-cart-remove");
        var arr2 = readCart().filter(function (x) { return x.slug !== rslug; });
        writeCart(arr2);
        syncCartUI();
        location.href = arr2.length ? cartUrlFor(arr2.map(function (x) { return x.slug; })) : "/cart";
        return;
      }
      var sh = t.closest ? t.closest("[data-cart-share]") : null;
      if (sh) {
        copyText(location.href).then(function (ok) { toast(ok ? "진단 결과 링크를 복사했어요" : "복사하지 못했어요 — 주소창의 주소를 복사해 주세요."); });
        return;
      }
      var cl = t.closest ? t.closest("[data-cart-clear]") : null;
      if (cl) {
        writeCart([]);
        syncCartUI();
        toast("장바구니를 비웠어요");
        location.href = "/cart";
      }
    });
  })();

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
    window.__fbSavedRender = render;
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
  function initCkInfo() {
    document.querySelectorAll("[data-ck-info]").forEach(function (btn) {
      if (btn.getAttribute("data-ck-info-bound") === "1") return;
      btn.setAttribute("data-ck-info-bound", "1");
      var pop = document.getElementById(btn.getAttribute("aria-controls") || "ck-info-pop");
      if (!pop) return;
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var willOpen = pop.hasAttribute("hidden");
        if (willOpen) pop.removeAttribute("hidden"); else pop.setAttribute("hidden", "");
        btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });
    });
  }
  initCkInfo();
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
  function initCkAnalysis() {
    document.querySelectorAll("[data-ck-cards]").forEach(function (grid) {
      if (grid.getAttribute("data-ck-bound") === "1") return;
      grid.setAttribute("data-ck-bound", "1");
      var wrap = grid.parentElement;
      var panelsBox = wrap ? wrap.querySelector("[data-ck-panels]") : null;
      if (!panelsBox) return;
      var cards = Array.prototype.slice.call(grid.querySelectorAll("[data-ck-card]"));
      var panels = Array.prototype.slice.call(panelsBox.querySelectorAll("[data-ck-panel]"));
      var currentKey = null;
      var hideTimer = null;
      var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      function clearHideTimer() { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } }
      function syncCards(key) {
        cards.forEach(function (c) {
          var on = c.getAttribute("data-ck-card") === key;
          c.classList.toggle("is-open", on);
          c.setAttribute("aria-expanded", on ? "true" : "false");
        });
      }
      function hideAll() {
        panels.forEach(function (p) { p.hidden = true; p.classList.remove("is-open"); });
        panelsBox.hidden = true;
        panelsBox.classList.remove("is-closing");
      }
      function open(key) {
        clearHideTimer();
        panelsBox.classList.remove("is-closing");
        // v4.7: close → collapse (grid-template-rows 1fr → 0fr, 240ms) then hide
        if (!key) {
          if (!currentKey) return;
          currentKey = null;
          syncCards(null);
          panels.forEach(function (p) { p.classList.remove("is-open"); });
          if (reduce) { hideAll(); return; }
          panelsBox.classList.add("is-closing");
          hideTimer = setTimeout(function () {
            hideTimer = null;
            if (currentKey) return;
            hideAll();
          }, 250);
          return;
        }
        var wasClosed = currentKey === null || panelsBox.hidden;
        currentKey = key;
        syncCards(key);
        panels.forEach(function (p) {
          var on = p.getAttribute("data-ck-panel") === key;
          if (!on) { p.hidden = true; p.classList.remove("is-open"); }
          else {
            p.hidden = false;
            if (wasClosed) p.classList.remove("is-open");
          }
        });
        panelsBox.hidden = false;
        if (wasClosed) {
          panelsBox.classList.remove("is-swap");
          void panelsBox.offsetWidth;
          panelsBox.classList.add("is-swap");
          var expand = function () {
            if (currentKey !== key) return;
            panels.forEach(function (p) { if (p.getAttribute("data-ck-panel") === key) p.classList.add("is-open"); });
          };
          if (reduce) expand();
          else requestAnimationFrame(function () { requestAnimationFrame(expand); });
        } else {
          // switching directly A → B: stay expanded, just fade the new content in
          panels.forEach(function (p) { if (p.getAttribute("data-ck-panel") === key) p.classList.add("is-open"); });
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
  }
  initCkAnalysis();

  // ================= v4.2: 비동기 가격·리뷰 하이드레이션 =================
  // SSR은 캐시 hit 가격만 주입한다. 캐시 miss 상품명은 여기서 /api/price·/api/reviews로
  // 화면에 보이는 것부터(동시성 4, IntersectionObserver) 가져와 캐시에 쌓고,
  // 서버가 같은 빌더로 다시 그린 /api/fragments 조각으로 가격·점수·후기 영역만 교체한다.
  (function () {
    var el = document.getElementById("fb-hydrate");
    if (!el) return;
    var H = null;
    try { H = JSON.parse(el.textContent || "null"); } catch (e) { H = null; }
    if (!H || !((H.price && H.price.length) || (H.reviews && H.reviews.length))) return;
    try { if (new URLSearchParams(location.search).get("sim") === "error") return; } catch (e) { /* ignore */ }

    var CONCURRENCY = 4;
    var DEBOUNCE_MS = 140;
    var SS_KEY = "factbadge.pricecache.v2";
    var ss = {};
    try { ss = JSON.parse(sessionStorage.getItem(SS_KEY) || "{}") || {}; } catch (e) { ss = {}; }
    var tasks = [];
    var byKey = {};
    var active = 0;
    var stopped = false;
    var consecErr = 0;
    var dirtyTimer = null;
    var fragInFlight = false;
    var fragAgain = false;
    var observer = null;
    var observed = {};
    var gotAny = false;

    function tkey(kind, name) { return kind + "::" + name; }
    function ssTtl(kind, v) {
      if (!v) return 0;
      if (v.error) return 30 * 1000;
      if (kind === "price") return v.matched ? 10 * 60 * 1000 : 3 * 60 * 1000;
      return ((v.reviews && v.reviews.length) || (v.videos && v.videos.length)) ? 10 * 60 * 1000 : 3 * 60 * 1000;
    }
    function cachedResult(kind, name) {
      var e = ss[tkey(kind, name)];
      if (!e || !e.v) return null;
      if (Date.now() - (e.at || 0) > ssTtl(kind, e.v)) return null;
      return e.v;
    }
    function storeResult(kind, name, v) {
      var now = Date.now();
      ss[tkey(kind, name)] = { at: now, v: v };
      var keys = Object.keys(ss);
      if (keys.length > 40) {
        keys.sort(function (a, b) { return (ss[a].at || 0) - (ss[b].at || 0); });
        for (var i = 0; i < keys.length - 40; i++) delete ss[keys[i]];
      }
      try { sessionStorage.setItem(SS_KEY, JSON.stringify(ss)); } catch (e) { /* private */ }
    }
    function addTask(kind, name) {
      if (!name) return false;
      var k = tkey(kind, name);
      if (byKey[k]) return false;
      var t = { kind: kind, name: name, key: k, state: "wait", el: null };
      byKey[k] = t;
      tasks.push(t);
      var cached = cachedResult(kind, name);
      if (cached) { t.state = "done"; gotAny = true; }
      return true;
    }

    (H.price || []).forEach(function (n) { addTask("price", n); });
    (H.reviews || []).forEach(function (n) { addTask("reviews", n); });
    if (window.__fbRecentsPick) addTask("price", window.__fbRecentsPick);
    if (!tasks.length) return;

    // v5.0: 느린 응답·오류 안내 — 1.5초 넘게 걸리면 상태 문구를 화면에 표시한다.
    var statusEl = document.querySelector("[data-hydrate-status]");
    var slowTimer = null;
    var hadError = false;
    function showStatus(msg) { if (!statusEl) return; statusEl.textContent = msg; statusEl.hidden = false; }
    function hideStatus() { if (statusEl) statusEl.hidden = true; }
    function pendingCount() { return tasks.filter(function (t) { return t.state !== "done"; }).length; }
    function armSlow() {
      if (slowTimer || pendingCount() === 0) return;
      slowTimer = setTimeout(function () {
        slowTimer = null;
        if (!stopped && pendingCount() > 0) showStatus("AI 6곳·최저가 확인 중… 조금 걸리고 있어요");
      }, 1500);
    }
    var ERR_MSG = "일부 가격·후기를 불러오지 못했어요 — 가격 비교 링크로 확인해 주세요.";
    function finishStatus() {
      if (pendingCount() === 0) {
        if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
        if (hadError) showStatus(ERR_MSG); else hideStatus();
      }
    }

    FBH = {
      ready: true,
      addPrice: function (n) {
        var added = addTask("price", n);
        if (!added) return;
        if (cachedResult("price", n)) { scheduleFragments(); return; }
        observeWaiting();
        pump();
      },
    };

    function setVisible(t) {
      if (t.state === "wait") t.state = "vis";
    }
    function observeWaiting() {
      var waiting = tasks.filter(function (t) { return t.state === "wait"; });
      if (!waiting.length) return;
      if (typeof IntersectionObserver !== "function") {
        waiting.forEach(setVisible);
        return;
      }
      if (!observer) {
        observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var name = en.target.getAttribute("data-price-q");
            if (!name) return;
            observer.unobserve(en.target);
            tasks.forEach(function (t) { if (t.name === name) setVisible(t); });
            pump();
          });
        }, { rootMargin: "240px 0px" });
      }
      // map name → first element currently in DOM carrying data-price-q
      var nodes = document.querySelectorAll("[data-price-q]");
      var wanted = {};
      waiting.forEach(function (t) { if (t.kind === "price") wanted[t.name] = true; });
      var seen = {};
      Array.prototype.forEach.call(nodes, function (n) {
        var nm = n.getAttribute("data-price-q");
        if (!wanted[nm] || seen[nm]) return;
        seen[nm] = true;
        observer.observe(n);
        observed[nm] = true;
      });
      // names without any DOM anchor → fetch right away
      waiting.forEach(function (t) {
        if (t.kind !== "price") { setVisible(t); return; }
        if (!seen[t.name]) setVisible(t);
      });
      pump();
    }

    function pump() {
      if (stopped || active >= CONCURRENCY) return;
      var next = null;
      for (var i = 0; i < tasks.length; i++) {
        if (tasks[i].state === "vis") { next = tasks[i]; break; }
      }
      if (!next) return;
      next.state = "run";
      active++;
      runTask(next);
      if (active < CONCURRENCY) pump();
    }

    function runTask(t) {
      var url = t.kind === "price"
        ? "/api/price?q=" + encodeURIComponent(t.name)
        : "/api/reviews?q=" + encodeURIComponent(t.name);
      fetch(url, { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { error: "parse" }; }); })
        .then(function (data) { settle(t, data || { error: "parse" }); })
        .catch(function () { settle(t, { error: "network" }); });
    }

    function settle(t, data) {
      active--;
      t.state = "done";
      var isErr = !!(data && data.error);
      if (isErr) { hadError = true; consecErr++; } else consecErr = 0;
      if (!isErr) { storeResult(t.kind, t.name, data); gotAny = true; }
      if (t.kind === "price" && window.__fbRecentsPick === t.name) updateRecentsPrice(t.name, data);
      if (consecErr >= 2) { stopped = true; showStatus(ERR_MSG); } // 서버/한도 오류가 반복되면 크레딧 · 요청 낭비를 멈춘다
      if (!isErr || gotAny) scheduleFragments();
      if (!stopped) { finishStatus(); armSlow(); }
      pump();
    }

    function updateRecentsPrice(name, price) {
      var a = document.querySelector(".vw-card.vw-reco .vw-price, .ex-reco .vw-price, .ex-reco .ex-reco-price a");
      if (!a || !price || !price.configured || !price.matched || !price.amount) return;
      var won = String(Math.round(Number(price.amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " 원";
      a.classList.add("is-live");
      a.setAttribute("data-price", "live");
      if (price.link) a.setAttribute("href", price.link);
      a.textContent = won + " 부터";
    }

    function scheduleFragments() {
      if (dirtyTimer || stopped && !gotAny) return;
      dirtyTimer = setTimeout(function () { dirtyTimer = null; flushFragments(); }, DEBOUNCE_MS);
    }

    function flushFragments() {
      if (fragInFlight) { fragAgain = true; return; }
      fragInFlight = true;
      var path = location.pathname + location.search;
      fetch("/api/fragments?path=" + encodeURIComponent(path), { headers: { "Accept": "application/json" } })
        .then(function (r) { if (!r.ok) throw new Error("frag " + r.status); return r.json(); })
        .then(function (res) { applyFragments(res); })
        .catch(function () { /* keep SSR markup */ })
        .then(function () {
          fragInFlight = false;
          if (fragAgain) { fragAgain = false; flushFragments(); }
        });
    }

    function applyFragments(res) {
      if (!res || !res.fragments) return;
      var recoEl = document.querySelector("[data-widget='reco']");
      var recentsMode = !!(recoEl && recoEl.getAttribute("data-reco-mode") === "recent");
      // capture interactive state before swapping
      var openCard = document.querySelector("[data-ck-card].is-open");
      var openPanelKey = openCard ? openCard.getAttribute("data-ck-card") : null;
      var infoPop = document.querySelector("[data-ck-info-pop]");
      var infoOpen = !!(infoPop && !infoPop.hasAttribute("hidden"));
      var swap = function (name, html) {
        if (typeof html !== "string") return;
        var cur = document.querySelector('[data-frag="' + name + '"]');
        if (!cur) return;
        var tpl = document.createElement("template");
        tpl.innerHTML = html.trim();
        var first = tpl.content.firstElementChild;
        if (!first) return;
        cur.replaceWith(first);
      };
      Object.keys(res.fragments).forEach(function (k) {
        // recents-mode recommendation card is rebuilt from reco-data just below — keep it in place.
        if (recentsMode && (k === "reco" || k === "ex-reco")) return;
        swap(k, res.fragments[k]);
      });
      syncBookmarkButtons();
      if (res.attrs && typeof res.attrs.bookmarkScore === "string") {
        var bm = document.querySelector("[data-bookmark-toggle]");
        if (bm) bm.setAttribute("data-bm-score", res.attrs.bookmarkScore);
      }
      initDuelWidgets();
      initCkInfo();
      initCkAnalysis();
      applyRecentsReco();
      if (window.FBMotion && window.FBMotion.refresh) window.FBMotion.refresh();
      if (openPanelKey) {
        var card = document.querySelector('[data-ck-card="' + openPanelKey + '"]');
        if (card) card.click();
      }
      if (infoOpen) {
        var ib = document.querySelector("[data-ck-info]");
        if (ib) ib.click();
      }
      observeWaiting();
    }

    observeWaiting();
    armSlow();
    if (gotAny) scheduleFragments();
  })();
})();
