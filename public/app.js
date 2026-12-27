/* 팩트쇼핑 client script: simulator tabs + badge popovers, checklist (localStorage), share copy, todo anchors, v4.2 price/review hydration. */
(function () {
  "use strict";
  var FBH = null; // v4.2 hydration controller (assigned at the bottom of this IIFE)

  // ================= v5.5: 느린 응답 안내 (2.5초) — 모든 비동기 호출 공용 =================
  // 응답이 2.5초를 넘기면 "응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요" + [다시 시도] [취소]를
  // 화면 안에 인라인으로 띄웁니다. 취소는 AbortController 로 요청 자체를 중단합니다.
  var FB_SLOW_MS = 2500;
  var FB_SLOW_MSG = "응답이 조금 지연되고 있어요 — 잠시만 기다려 주세요";
  function fbSlowNote(host, opts) {
    opts = opts || {};
    var h = typeof host === "string" ? document.querySelector(host) : host;
    if (!h) h = document.querySelector("[data-hydrate-status]") || document.querySelector("main") || document.body;
    if (!h || !h.appendChild) return null;
    try {
      var oldList = h.querySelectorAll(":scope > [data-slow-note]");
      Array.prototype.forEach.call(oldList, function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
    } catch (e) { /* older engine */ }
    var box = document.createElement("div");
    box.className = "slow-note";
    box.setAttribute("data-slow-note", "1");
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    var txt = document.createElement("span");
    txt.className = "slow-note-txt";
    txt.textContent = opts.message || FB_SLOW_MSG;
    var acts = document.createElement("span");
    acts.className = "slow-note-acts";
    var retry = document.createElement("button");
    retry.type = "button";
    retry.setAttribute("data-slow-retry", "1");
    retry.textContent = opts.retryLabel || "다시 시도";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.setAttribute("data-slow-cancel", "1");
    cancel.textContent = opts.cancelLabel || "취소";
    function remove() { if (box.parentNode) box.parentNode.removeChild(box); }
    retry.addEventListener("click", function () { remove(); if (typeof opts.onRetry === "function") opts.onRetry(); });
    cancel.addEventListener("click", function () { remove(); if (typeof opts.onCancel === "function") opts.onCancel(); });
    acts.appendChild(retry);
    acts.appendChild(cancel);
    box.appendChild(txt);
    box.appendChild(acts);
    h.appendChild(box);
    return box;
  }
  /**
   * fbFetchSlow(url, fetchOpts, { host, slowMs=2500, onRetry, onCancel }) → Promise<{ ok, status, data } | { aborted, error }>
   * 2.5초 초과 시 인라인 느린 응답 안내(다시 시도/취소)를 host 안에 띄웁니다.
   */
  function fbFetchSlow(url, fetchOpts, opts) {
    opts = opts || {};
    var ms = opts.slowMs || FB_SLOW_MS;
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = null, note = null, finished = false, started = false;
    return new Promise(function (resolve) {
      function cleanup() { if (timer) { clearTimeout(timer); timer = null; } if (note && note.parentNode) note.parentNode.removeChild(note); note = null; }
      function done(res) { if (finished) return; finished = true; cleanup(); resolve(res); }
      function start() {
        if (started) return;
        started = true;
        timer = setTimeout(function () {
          timer = null;
          if (finished) return;
          note = fbSlowNote(opts.host, {
            message: opts.message,
            onRetry: function () {
              note = null; cleanup();
              try { if (ctrl) ctrl.abort(); } catch (e) { /* ignore */ }
              if (typeof opts.onRetry === "function") opts.onRetry();
            },
            onCancel: function () {
              note = null; cleanup();
              try { if (ctrl) ctrl.abort(); } catch (e) { /* ignore */ }
              if (typeof opts.onCancel === "function") opts.onCancel();
              done({ aborted: true, error: "aborted" });
            },
          });
        }, ms);
        var o = {};
        if (fetchOpts) for (var k in fetchOpts) if (Object.prototype.hasOwnProperty.call(fetchOpts, k)) o[k] = fetchOpts[k];
        if (ctrl) o.signal = ctrl.signal;
        fetch(url, o).then(function (r) {
          return r.text().then(function (t) {
            var d = null;
            try { d = t ? JSON.parse(t) : null; } catch (e) { d = { error: "parse" }; }
            return { ok: r.ok, status: r.status, data: d };
          });
        }).then(function (res) { done(res); }).catch(function (err) {
          done({ ok: false, error: (err && err.name === "AbortError") ? "aborted" : "network", aborted: !!(err && err.name === "AbortError") });
        });
      }
      start();
    });
  }
  window.FB_SLOW_MS = FB_SLOW_MS;
  window.FB_SLOW_MSG = FB_SLOW_MSG;
  window.fbSlowNote = fbSlowNote;
  window.fbFetchSlow = fbFetchSlow;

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
      // v5.3: 아이콘 동기화 — 항목 데이터의 SVG(it.i)를 그대로 넣어 단어와 아이콘이 함께 바뀝니다.
      var svg = it.i || "";
      if (!svg && it.t) { var tpl = document.querySelector('[data-chip-tpl="' + it.t + '"]'); if (tpl) svg = tpl.innerHTML; }
      if (ic && svg) ic.innerHTML = svg;
      chip.setAttribute("data-chip-index", String(idx));
      chip.setAttribute("data-chip-kind", it.t || "");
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

  // ---------- v5.2: 모드 토글 — [data-mode-wrap] 안의 [data-mode-switch] (홈: 검증·탐색·장바구니 / verify: 제품·장바구니) ----------
  function initModeSwitches() {
    document.querySelectorAll("[data-mode-wrap]").forEach(function (wrap) {
      if (wrap.getAttribute("data-mode-bound") === "1") return;
      wrap.setAttribute("data-mode-bound", "1");
      var switches = Array.prototype.slice.call(wrap.querySelectorAll("[data-mode-switch]"));
      if (!switches.length) return;
      var form = wrap.querySelector("[data-v4-search-form]");
      var hint = wrap.querySelector("[data-v4-hint]");
      var hintInitHidden = hint ? hint.hidden : true;
      var scanHost = wrap.querySelector("[data-cart-scan-host]");
      var panes = Array.prototype.slice.call(wrap.querySelectorAll("[data-vf-pane]"));
      if (form && !form.getAttribute("data-ph-verify")) form.setAttribute("data-ph-verify", (form.querySelector("input[name=q]") || {}).placeholder || "제품명 · 스토어/유튜브/블로그 링크");
      function setMode(mode) {
        switches.forEach(function (sw) {
          Array.prototype.forEach.call(sw.querySelectorAll("[data-mode-tab]"), function (t) {
            var on = t.getAttribute("data-mode-tab") === mode;
            t.classList.toggle("is-on", on);
            t.setAttribute("aria-selected", on ? "true" : "false");
          });
          sw.setAttribute("data-mode", mode);
        });
        wrap.setAttribute("data-mode", mode);
        var isCart = mode === "cart";
        if (form) {
          form.hidden = isCart;
          form.setAttribute("action", mode === "search" ? "/explore" : "/check");
          form.setAttribute("data-mode", mode);
          var input = form.querySelector("input[name=q]");
          if (input) input.setAttribute("placeholder", mode === "search" ? "검색어를 입력하세요" : form.getAttribute("data-ph-verify"));
        }
        if (hint) hint.hidden = isCart ? true : hintInitHidden;
        if (scanHost) scanHost.hidden = !isCart;
        panes.forEach(function (pn) {
          var key = pn.getAttribute("data-vf-pane");
          var on = isCart ? key === "cart" : key === "product";
          pn.hidden = !on;
        });
        if (isCart) { try { initCartScanners(); } catch (e) {} }
      }
      switches.forEach(function (sw) {
        Array.prototype.forEach.call(sw.querySelectorAll("[data-mode-tab]"), function (t) {
          t.addEventListener("click", function () { setMode(t.getAttribute("data-mode-tab")); });
        });
      });
      setMode(wrap.getAttribute("data-mode") || "verify");
    });
  }
  initModeSwitches();

  // ---------- 오늘의 비교: 예측 → 공개 (localStorage factbadge.duel.v1, 당일 한정) ----------
  function todayKst() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  function initDuelWidgets() {
    document.querySelectorAll("[data-widget='duel']").forEach(function (w) {
      var box = w.querySelector("[data-duel-box]");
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

  // ---------- v5.2: 최근 찾아본 제품 → 추천 카드(홈 추천 · /explore 이번 주 추천)를 서버 카드로 교체 ----------
  // 서버(/api/reco-card)가 /check 와 같은 점수 기준(checkFactScore)으로 가격·판매처·사진·점수·잠정 여부를 채운
  // 완성 카드를 돌려줍니다 → 타 제품 판매처 잔존·빈 아이콘·점수 불일치가 원천적으로 없습니다.
  function readRecents() {
    try { var arr = JSON.parse(localStorage.getItem("factbadge.recents") || "[]"); return Array.isArray(arr) && arr.length ? arr[0] : null; } catch (e) { return null; }
  }
  var recoCardSeq = 0;
  function loadRecoCard(rec, isRefresh) {
    if (!rec || !rec.cat || !rec.slug) return;
    var node = document.querySelector("[data-widget='reco']");
    if (!node) return;
    var view = node.getAttribute("data-reco-view") || (node.classList.contains("ex-reco") ? "explore" : "home");
    var url = "/api/reco-card?view=" + encodeURIComponent(view) + "&cat=" + encodeURIComponent(rec.cat) + "&exclude=" + encodeURIComponent(rec.slug) + "&name=" + encodeURIComponent(rec.name || "");
    var seq = ++recoCardSeq;
    fbFetchSlow(url, { headers: { Accept: "application/json" } }, {
      host: node,
      onRetry: function () { loadRecoCard(rec, isRefresh); },
    })
      .then(function (r) {
        var res = r && r.data;
        if (seq !== recoCardSeq || !res || !res.ok || !res.html) return;
        var cur = document.querySelector("[data-widget='reco']");
        if (!cur) return;
        var tpl = document.createElement("template");
        tpl.innerHTML = String(res.html).trim();
        var first = tpl.content.firstElementChild;
        if (!first) return;
        cur.replaceWith(first);
        syncUnifiedUI();
        if (window.FBMotion && window.FBMotion.refresh) window.FBMotion.refresh();
        if (!isRefresh && res.name) {
          // /check 와 같은 최종 점수로 수렴: 상품 가격·리뷰를 캐시에 채운 뒤 카드를 한 번 더 갱신합니다.
          window.__fbRecentsPick = res.name;
          var jobs = [];
          if (FBH && FBH.ready) { try { FBH.addPrice(res.name); } catch (e) {} }
          jobs.push(fbFetchSlow("/api/reviews?q=" + encodeURIComponent(res.name), { headers: { Accept: "application/json" } }, { host: first, onRetry: function () { loadRecoCard(rec, true); } }).then(function (x) { return x && x.data; }).catch(function () { return null; }));
          jobs.push(fbFetchSlow("/api/price?q=" + encodeURIComponent(res.name), { headers: { Accept: "application/json" } }, { host: first, onRetry: function () { loadRecoCard(rec, true); } }).then(function (x) { return x && x.data; }).catch(function () { return null; }));
          Promise.all(jobs).then(function () { setTimeout(function () { loadRecoCard(rec, true); }, 60); });
        }
      })
      .catch(function () { /* keep SSR card */ });
  }
  function applyRecentsReco() {
    var rec = readRecents();
    if (!rec || !rec.cat || !rec.slug) return;
    var w = document.querySelector("[data-widget='reco']");
    if (!w) return;
    if (w.getAttribute("data-reco-mode") === "recent") return; // already switched
    if (w.getAttribute("data-reco-pending") === "1") return;
    w.setAttribute("data-reco-pending", "1");
    loadRecoCard(rec, false);
  }
  applyRecentsReco();

  // ---------- v5.1: 내 목록 — 저장(북마크) + 장바구니 통합 (localStorage factbadge.cart.v1, 최대 20개) ----------
  // 기존 factbadge.v1.bookmarks(저장 항목)는 첫 로드 때 자동으로 읽어 중복 없이 합치고, 원본 bookmarks만 비웁니다.
  var CART_KEY = "factbadge.cart.v1";
  var CART_MAX = 20;
  var LEGACY_STORE_KEY = "factbadge.v1";

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; });
  }
  var TRASH_SVG = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M7 7l1 12h8l1-12"/><path d="M10.5 10.5v5"/><path d="M13.5 10.5v5"/></svg>';

  function normalizeListEntry(x) {
    if (!x || typeof x !== "object") return null;
    var slug = String(x.slug || "").trim();
    if (!slug) return null;
    return {
      slug: slug,
      name: String(x.name || slug),
      cat: String(x.cat || ""),
      score: x.score != null ? String(x.score) : "",
      at: Number(x.at) || 0,
    };
  }
  function readCartRaw() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) arr = [];
      var out = [];
      arr.forEach(function (x) {
        var e = normalizeListEntry(x);
        if (e && !out.some(function (o) { return o.slug === e.slug; })) out.push(e);
      });
      return out.slice(0, CART_MAX);
    } catch (e) { return []; }
  }
  function writeCart(arr) {
    try { localStorage.setItem(CART_KEY, JSON.stringify((arr || []).map(normalizeListEntry).filter(Boolean).slice(0, CART_MAX))); } catch (e) { /* private mode */ }
  }
  function readLegacyBookmarks() {
    try {
      var raw = localStorage.getItem(LEGACY_STORE_KEY);
      var s = raw ? JSON.parse(raw) : null;
      if (!s || typeof s !== "object" || !s.bookmarks || typeof s.bookmarks !== "object") return [];
      return Object.keys(s.bookmarks).map(function (k) {
        var b = s.bookmarks[k] || {};
        return normalizeListEntry(b.slug ? b : { slug: k, name: b.name || k, cat: b.cat || "", score: b.score || "", at: b.at || 0 });
      }).filter(Boolean);
    } catch (e) { return []; }
  }
  function clearLegacyBookmarks() {
    try {
      var raw = localStorage.getItem(LEGACY_STORE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && typeof s === "object" && s.bookmarks) {
        delete s.bookmarks;
        localStorage.setItem(LEGACY_STORE_KEY, JSON.stringify(s));
      }
    } catch (e) { /* private mode */ }
  }
  function mergeListEntries(a, b) {
    var map = {};
    var order = [];
    function add(x) {
      var e = normalizeListEntry(x);
      if (!e) return;
      var cur = map[e.slug];
      if (!cur) { map[e.slug] = e; order.push(e.slug); return; }
      if ((!cur.name || cur.name === cur.slug) && e.name) cur.name = e.name;
      if (!cur.cat && e.cat) cur.cat = e.cat;
      if (!cur.score && e.score) cur.score = e.score;
      if ((e.at || 0) > (cur.at || 0)) cur.at = e.at;
    }
    (a || []).forEach(add);
    (b || []).forEach(add);
    return order.map(function (k) { return map[k]; })
      .sort(function (x, y) { return (y.at || 0) - (x.at || 0) || String(x.slug).localeCompare(String(y.slug)); })
      .slice(0, CART_MAX);
  }
  // 기존 저장(북마크) 항목 → 통합 목록으로 중복 없이 1회 병합(무손실). checks(체크리스트)는 그대로 둡니다.
  function migrateLegacyList() {
    var legacy = readLegacyBookmarks();
    if (!legacy.length) return false;
    var merged = mergeListEntries(readCartRaw(), legacy);
    writeCart(merged);
    clearLegacyBookmarks();
    return true;
  }
  function readCart() {
    migrateLegacyList();
    return readCartRaw();
  }
  function cartUrlFor(slugs) {
    return "/cart?items=" + (slugs || []).map(function (s) { return encodeURIComponent(s); }).join(",");
  }
  function popHeart(btn) {
    if (!btn) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    btn.classList.remove("is-pop");
    void btn.offsetWidth;
    btn.classList.add("is-pop");
    clearTimeout(btn.__fbPopTimer);
    btn.__fbPopTimer = setTimeout(function () { btn.classList.remove("is-pop"); }, 560);
  }
  function renderHomeUnifiedList(arr) {
    var host = document.querySelector("[data-home-list-host]");
    if (!host) return;
    var empty = document.querySelector("[data-home-empty]");
    if (!arr.length) {
      host.innerHTML = ""; host.hidden = true;
      host.removeAttribute("data-home-slug"); host.removeAttribute("data-home-count");
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    host.hidden = false;
    var first = arr[0];
    if (host.getAttribute("data-home-slug") === first.slug && host.getAttribute("data-home-count") === String(arr.length)) return;
    host.setAttribute("data-home-slug", first.slug);
    host.setAttribute("data-home-count", String(arr.length));
    fbFetchSlow("/api/reco-card?view=list&slug=" + encodeURIComponent(first.slug) + "&count=" + arr.length, { headers: { Accept: "application/json" } }, {
      host: host,
      onRetry: function () { host.removeAttribute("data-home-slug"); host.removeAttribute("data-home-count"); renderHomeUnifiedList(readCart()); },
    })
      .then(function (x) {
        var res = x && x.data;
        if (!res || !res.ok || !res.html) return;
        if (host.getAttribute("data-home-slug") !== first.slug) return;
        host.innerHTML = res.html;
        try { applyTargetUI(); } catch (e) {}
        if (window.FBMotion && window.FBMotion.refresh) window.FBMotion.refresh();
      })
      .catch(function () {});
  }
  function syncUnifiedUI() {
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
      var lbl = btn.querySelector("[data-cart-add-txt]");
      if (lbl) lbl.textContent = on ? (lbl.getAttribute("data-on-label") || "담김") : (lbl.getAttribute("data-off-label") || "담기");
    });
    renderHomeUnifiedList(arr);
  }
  // 단일 담기/담김 토글 — 저장(북마크)과 장바구니가 하나로 합쳐진 내 목록.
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
      toast("내 목록에서 뺐어요");
    } else if (arr.length >= CART_MAX) {
      toast("내 목록은 최대 " + CART_MAX + "개까지 담을 수 있어요");
      return;
    } else {
      arr.unshift({ slug: slug, name: btn.getAttribute("data-cart-name") || slug, cat: btn.getAttribute("data-cart-cat") || "", at: Date.now() });
      writeCart(arr);
      toast("내 목록에 담았어요 (" + arr.length + "/" + CART_MAX + ")");
      popHeart(btn);
    }
    syncUnifiedUI();
  });
  // 홈 인라인 내 목록에서 바로 빼기.
  document.addEventListener("click", function (ev) {
    var rmv = ev.target.closest ? ev.target.closest("[data-home-remove]") : null;
    if (!rmv) return;
    var slug = rmv.getAttribute("data-home-remove");
    var arr = readCart().filter(function (x) { return x.slug !== slug; });
    writeCart(arr);
    toast("내 목록에서 뺐어요");
    syncUnifiedUI();
  });
  syncUnifiedUI();

  // ================= v5.3: 구주차 안내 배너 닫기 (localStorage factbadge.dismissed-week.v1 — 새 주차가 오면 다시 표시) =================
  (function () {
    var KEY = "factbadge.dismissed-week.v1";
    document.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest("[data-banner-dismiss]") : null;
      if (!btn) return;
      ev.preventDefault();
      var wrap = btn.closest("[data-banner-wrap]") || btn.closest(".wrap") || btn.closest(".banner");
      var banner = btn.closest(".banner");
      var wk = (wrap && wrap.getAttribute("data-banner-week")) || (banner && banner.getAttribute("data-banner-week")) || "";
      try { if (wk) localStorage.setItem(KEY, wk); } catch (e) { /* private */ }
      if (wrap) wrap.hidden = true;
      else if (banner) banner.hidden = true;
    });
  })();

  // ================= v5.3: 목표가 하락 알림 (0원 · 로그인 불필요 · localStorage · 알림 권한은 클릭 시에만 요청) =================
  var TARGET_KEY = "factbadge.targets.v1";
  var TARGET_NOTIFY_KEY = "factbadge.targets.notified.v1";
  function readTargets() {
    try { var o = JSON.parse(localStorage.getItem(TARGET_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; }
  }
  function writeTargets(o) { try { localStorage.setItem(TARGET_KEY, JSON.stringify(o || {})); } catch (e) { /* private */ } }
  function wonFmt(n) { var v = Math.round(Number(n)); return isFinite(v) && v > 0 ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원" : ""; }
  function parseTarget(raw) { var d = String(raw == null ? "" : raw).replace(/[^\d]/g, ""); var n = Number(d); return d && isFinite(n) && n > 0 ? Math.round(n) : null; }
  function tgToday() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  function notifSupported() { return typeof window.Notification === "function"; }
  function notifPermission() { try { return notifSupported() ? Notification.permission : "unsupported"; } catch (e) { return "unsupported"; } }

  function applyTargetBox(box, targets) {
    var slug = box.getAttribute("data-target-slug") || "";
    if (!slug) return;
    var price = Number(box.getAttribute("data-target-price"));
    var live = isFinite(price) && price > 0;
    var t = targets[slug];
    var target = t && Number(t.target) > 0 ? Math.round(Number(t.target)) : null;
    var input = box.querySelector("[data-target-input]");
    var clearBtn = box.querySelector("[data-target-clear]");
    var status = box.querySelector("[data-target-status]");
    var notify = box.querySelector("[data-target-notify]");
    if (input && document.activeElement !== input) input.value = target ? String(target).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "";
    if (clearBtn) clearBtn.hidden = !target;
    var hit = !!(target && live && price <= target);
    box.classList.toggle("is-hit", hit);
    if (status) {
      if (!target) { status.hidden = true; status.textContent = ""; status.classList.remove("is-hit"); }
      else if (!live) { status.hidden = false; status.textContent = "목표가 " + wonFmt(target) + " · 지금은 가격을 확인하지 못했어요. 가격이 확인되면 비교해 드려요."; status.classList.remove("is-hit"); }
      else if (hit) { status.hidden = false; status.textContent = "목표가 도달! 지금 " + wonFmt(price); status.classList.add("is-hit"); }
      else { status.hidden = false; status.textContent = "목표가 " + wonFmt(target) + " · 지금 " + wonFmt(price) + " · " + wonFmt(price - target) + " 더 내려야 도달해요"; status.classList.remove("is-hit"); }
    }
    if (notify) {
      var perm = notifPermission();
      notify.hidden = !(hit && perm !== "denied" && perm !== "unsupported");
      notify.textContent = perm === "granted" ? "브라우저 알림 켜짐 — 도달 시 1일 1회 알려드려요" : "목표가 도달 — 브라우저 알림 받기";
      notify.disabled = perm === "granted";
    }
  }

  function applyTargetUI(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var targets = readTargets();
    Array.prototype.forEach.call(scope.querySelectorAll("[data-target-box]"), function (box) { applyTargetBox(box, targets); });
    // 홈 내 목록 카드 — 잡음 없이 목표가 도달 시에만 깔끔한 1줄 알림.
    Array.prototype.forEach.call(scope.querySelectorAll("[data-home-list-item]"), function (itemEl) {
      var slug = itemEl.getAttribute("data-list-slug") || itemEl.getAttribute("data-item") || "";
      var price = Number(itemEl.getAttribute("data-list-price"));
      var t = slug ? targets[slug] : null;
      var target = t && Number(t.target) > 0 ? Math.round(Number(t.target)) : null;
      var line = itemEl.querySelector("[data-list-target]");
      if (!line) return;
      if (target && isFinite(price) && price > 0 && price <= target) {
        line.hidden = false;
        line.textContent = "목표가 도달! 지금 " + wonFmt(price);
        itemEl.classList.add("is-target-hit");
      } else {
        line.hidden = true;
        line.textContent = "";
        itemEl.classList.remove("is-target-hit");
      }
    });
  }
  window.__fbApplyTargets = applyTargetUI;

  function saveTargetFromBox(box) {
    if (!box) return;
    var slug = box.getAttribute("data-target-slug") || "";
    var input = box.querySelector("[data-target-input]");
    if (!slug || !input) return;
    var n = parseTarget(input.value);
    if (!n) { toast("목표가를 숫자로 입력해 주세요 (예: 240,000)"); return; }
    var targets = readTargets();
    targets[slug] = { target: n, name: box.getAttribute("data-target-name") || "", at: Date.now() };
    writeTargets(targets);
    applyTargetUI();
    var price = Number(box.getAttribute("data-target-price"));
    toast(isFinite(price) && price > 0 && price <= n ? "목표가 도달! 지금 " + wonFmt(price) : "목표가 " + wonFmt(n) + "을 저장했어요");
  }

  document.addEventListener("click", function (ev) {
    var save = ev.target.closest ? ev.target.closest("[data-target-save]") : null;
    if (save) { ev.preventDefault(); saveTargetFromBox(save.closest("[data-target-box]")); return; }
    var clr = ev.target.closest ? ev.target.closest("[data-target-clear]") : null;
    if (clr) {
      ev.preventDefault();
      var box = clr.closest("[data-target-box]");
      var slug = box ? box.getAttribute("data-target-slug") : "";
      if (slug) { var targets = readTargets(); delete targets[slug]; writeTargets(targets); applyTargetUI(); toast("목표가 알림을 해제했어요"); }
      return;
    }
    var nt = ev.target.closest ? ev.target.closest("[data-target-notify]") : null;
    if (nt) {
      ev.preventDefault();
      if (!notifSupported()) { toast("이 브라우저는 알림을 지원하지 않아요"); return; }
      // 알림 권한은 이 버튼을 누를 때만 요청합니다(자동 팝업 금지).
      try {
        Notification.requestPermission().then(function (p) {
          if (p === "granted") { toast("브라우저 알림을 허용했어요"); maybeNotifyTargets(); } else { toast("브라우저 알림 권한이 허용되지 않았어요"); }
          applyTargetUI();
        }).catch(function () {});
      } catch (e) {
        try { Notification.requestPermission(function () { applyTargetUI(); }); } catch (e2) {}
      }
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter") return;
    var t = ev.target;
    if (t && t.matches && t.matches("[data-target-input]")) { ev.preventDefault(); saveTargetFromBox(t.closest("[data-target-box]")); }
  });

  function maybeNotifyTargets() {
    if (notifPermission() !== "granted") return;
    var targets = readTargets();
    var slugs = Object.keys(targets);
    if (!slugs.length) return;
    var notified = {};
    try { notified = JSON.parse(localStorage.getItem(TARGET_NOTIFY_KEY) || "{}") || {}; } catch (e) { notified = {}; }
    var today = tgToday();
    var changed = false;
    slugs.forEach(function (slug) {
      var t = targets[slug] || {};
      var target = Number(t.target);
      if (!(target > 0)) return;
      var els = document.querySelectorAll("[data-target-box], [data-home-list-item]");
      var price = 0;
      Array.prototype.forEach.call(els, function (el) {
        if (price > 0) return;
        var s = el.getAttribute("data-target-slug") || el.getAttribute("data-list-slug") || el.getAttribute("data-item");
        if (s !== slug) return;
        var p = Number(el.getAttribute("data-target-price") || el.getAttribute("data-list-price"));
        if (isFinite(p) && p > 0) price = p;
      });
      if (!(price > 0) || price > target) return;
      var key = slug + "|" + target + "|" + price;
      if (notified[slug] && notified[slug].key === key && notified[slug].date === today) return;
      try {
        var n = new Notification("목표가 도달! 지금 " + wonFmt(price), { body: (t.name || slug) + " · 목표가 " + wonFmt(target), tag: "fb-target-" + slug });
        n.onclick = function () { try { window.focus(); } catch (e) {} };
        notified[slug] = { key: key, date: today, price: price, at: Date.now() };
        changed = true;
      } catch (e) { /* notification blocked */ }
    });
    if (changed) { try { localStorage.setItem(TARGET_NOTIFY_KEY, JSON.stringify(notified)); } catch (e) {} }
  }

  applyTargetUI();
  setTimeout(function () { try { maybeNotifyTargets(); } catch (e) {} }, 700);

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
        var entries = [];
        try { entries = JSON.parse(ex.getAttribute("data-cart-entries") || "[]"); } catch (e) { entries = []; }
        var emap = {};
        (Array.isArray(entries) ? entries : []).forEach(function (x) { if (x && x.slug) emap[x.slug] = x; });
        writeCart(slugs.map(function (s) { var x = emap[s] || {}; return { slug: s, name: x.name || s, cat: x.cat || "", at: Date.now() }; }));
        syncUnifiedUI();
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
        syncUnifiedUI();
        location.href = cartUrlFor(arr.map(function (x) { return x.slug; }));
        return;
      }
      var rem = t.closest ? t.closest("[data-cart-remove]") : null;
      if (rem) {
        var rslug = rem.getAttribute("data-cart-remove");
        var arr2 = readCart().filter(function (x) { return x.slug !== rslug; });
        writeCart(arr2);
        syncUnifiedUI();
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
        syncUnifiedUI();
        toast("내 목록을 비웠어요");
        location.href = "/cart";
      }
    });
  })();

  // ================= v5.2: 장바구니 검증 — 캡처 업로드 · 4단계 OCR 폴백 · 확인 체크리스트 · 한 번에 팩트 진단 =================
  // 1~3차는 서버(POST /api/cart-ocr: Workers AI → OCR.space → OpenRouter :free), 모두 실패/미설정이면
  // 4차로 브라우저 자체 Tesseract.js(kor+eng, /vendor/tesseract)를 실행합니다. 이미지·키는 저장·로깅하지 않습니다.
  var tesseractLoading = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoading) return tesseractLoading;
    tesseractLoading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "/vendor/tesseract/tesseract.min.js?v=" + (window.__FB_ASSET_V || "52");
      s.async = true;
      s.onload = function () { window.Tesseract ? resolve(window.Tesseract) : reject(new Error("no_tesseract")); };
      s.onerror = function () { reject(new Error("load_failed")); };
      document.head.appendChild(s);
    });
    return tesseractLoading;
  }
  function readFileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || "")); };
      fr.onerror = function () { reject(new Error("read_failed")); };
      fr.readAsDataURL(file);
    });
  }
  function downscaleImage(dataUrl, maxSide) {
    return new Promise(function (resolve) {
      try {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h));
          if (scale >= 0.999 && dataUrl.length < 2500000) { resolve(dataUrl); return; }
          try {
            var c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
            var ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL("image/jpeg", 0.9));
          } catch (e) { resolve(dataUrl); }
        };
        img.onerror = function () { resolve(dataUrl); };
        img.src = dataUrl;
      } catch (e) { resolve(dataUrl); }
    });
  }
  function manualParseCartLines(text) {
    var out = [], seen = {};
    String(text || "").split(/\n+/).forEach(function (line) {
      var s = line.replace(/^[\s•·*\-✓✔>]+/, "").replace(/^\d{1,2}[.)]\s+/, "").trim();
      if (!s) return;
      var key = s.toLowerCase().replace(/\s+/g, "");
      if (seen[key]) return;
      seen[key] = 1;
      if (out.length < 20) out.push({ name: s.slice(0, 120) });
    });
    return out;
  }
  function initCartScanners() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-cart-scan]"), function (scan) {
      if (scan.getAttribute("data-cs-bound") === "1") return;
      scan.setAttribute("data-cs-bound", "1");
      var drop = scan.querySelector("[data-cs-drop]");
      var fileInput = scan.querySelector("[data-cs-file]");
      var statusEl = scan.querySelector("[data-cs-status]");
      var reviewEl = scan.querySelector("[data-cs-review]");
      var reviewH = scan.querySelector("[data-cs-review-h]");
      var listEl = scan.querySelector("[data-cs-list]");
      var goBtn = scan.querySelector("[data-cs-go]");
      var resetBtn = scan.querySelector("[data-cs-reset]");
      var roundBtn = scan.querySelector("[data-cs-go-round]");
      var textBox = scan.querySelector("[data-cs-textbox]");
      var textarea = scan.querySelector("[data-cs-text]");
      var textGo = scan.querySelector("[data-cs-text-go]");
      var addInput = scan.querySelector("[data-cs-add-input]");
      var addBtn = scan.querySelector("[data-cs-add-btn]");
      var guideBtn = scan.querySelector("[data-cs-guide]");
      var guideBox = scan.querySelector("[data-cs-guide-box]");
      var items = [];        // [{ name, checked }]
      var pendingImage = null;
      var busy = false;
      var analyzeSeq = 0;

      function setStatus(msg, tone) {
        if (!statusEl) return;
        statusEl.hidden = !msg;
        statusEl.textContent = msg || "";
        statusEl.setAttribute("data-tone", tone || "");
      }
      function escAttr(s) { return escHtml(s); }
      function renderReview() {
        if (!reviewEl || !listEl) return;
        var checked = items.filter(function (x) { return x.checked; }).length;
        reviewEl.hidden = items.length === 0;
        if (reviewH) reviewH.textContent = "이 상품 " + items.length + "개로 진단할까요?";
        if (goBtn) { goBtn.disabled = checked === 0; goBtn.innerHTML = "한 번에 팩트 진단" + (checked ? " (" + checked + "개)" : "") + ' <svg class="ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>'; }
        listEl.innerHTML = items.map(function (it, i) {
          return '<li class="cs-item" data-cs-item="' + i + '">' +
            '<label class="cs-item-check"><input type="checkbox" data-cs-check="' + i + '"' + (it.checked ? " checked" : "") + ' aria-label="' + escAttr(it.name) + ' 선택"></label>' +
            '<input class="cs-item-name" type="text" data-cs-name="' + i + '" value="' + escAttr(it.name) + '" maxlength="120" aria-label="상품명 수정">' +
            '<button class="cs-item-del" type="button" data-cs-del="' + i + '" aria-label="이 상품 빼기">×</button></li>';
        }).join("");
      }
      function setItems(list) {
        var seen = {};
        items = (list || []).map(function (x) {
          var name = String((x && x.name) || "").replace(/\s+/g, " ").trim().slice(0, 120);
          return { name: name, checked: true };
        }).filter(function (x) {
          var k = x.name.toLowerCase(); if (!x.name || seen[k]) return false; seen[k] = 1; return true;
        }).slice(0, 20);
        renderReview();
        if (items.length && reviewEl) {
          try { reviewEl.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
        }
      }
      function enableRound(on) {
        if (!roundBtn) return;
        if (on) roundBtn.removeAttribute("disabled"); else roundBtn.setAttribute("disabled", "");
      }
      function resetAll() {
        items = []; pendingImage = null; busy = false;
        renderReview(); setStatus("", ""); enableRound(false);
        if (fileInput) fileInput.value = "";
      }

      // 4차: 브라우저 자체 OCR (Tesseract.js, kor+eng) → 원문을 서버 파서(/api/cart-ocr {text})로 상품명만 추출
      function runBrowserOcr(dataUrl) {
        setStatus("서버 OCR 1~3차를 쓸 수 없어 브라우저에서 직접 읽어요 (4차 · Tesseract.js kor+eng) — 이미지는 이 브라우저 밖으로 보내지 않아요.", "info");
        return loadTesseract().then(function (T) {
          return T.recognize(dataUrl, "kor+eng", {
            workerPath: "/vendor/tesseract/worker.min.js?v=" + (window.__FB_ASSET_V || "52"),
            corePath: "/vendor/tesseract/",
            langPath: "/vendor/tesseract/lang",
            logger: function (m) {
              if (m && typeof m.progress === "number" && m.status === "recognizing text") {
                setStatus("4차 브라우저 OCR로 읽는 중… " + Math.round(m.progress * 100) + "% (화면에 따라 10~25초 걸려요)", "info");
              }
            },
          });
        }).then(function (r) {
          var rawText = (r && r.data && r.data.text) || "";
          if (!rawText.trim()) return { ok: false, items: [] };
          return fbFetchSlow("/api/cart-ocr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: rawText }) }, {
            host: statusEl ? statusEl.parentNode : scan,
            onRetry: function () { analyzeImage(dataUrl); },
            onCancel: function () { busy = false; setStatus("요청을 취소했어요. 다시 시도하거나 ‘텍스트·링크로 직접 붙여넣기’를 이용해 주세요.", "warn"); },
          }).then(function (x) { return (x && x.data) || { ok: false, items: [] }; })
            .catch(function () { return { ok: false, items: [] }; });
        });
      }

      function analyzeImage(dataUrl) {
        if (busy) return;
        busy = true;
        var mySeq = ++analyzeSeq;
        setStatus("캡처에서 상품명을 읽는 중이에요… 1차 Workers AI → 2차 OCR.space → 3차 OpenRouter → 4차 브라우저 OCR 순서로 시도합니다.", "info");
        fbFetchSlow("/api/cart-ocr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: dataUrl }) }, {
          host: statusEl ? statusEl.parentNode : scan,
          onRetry: function () { busy = false; analyzeImage(dataUrl); },
          onCancel: function () { if (mySeq !== analyzeSeq) return; busy = false; setStatus("요청을 취소했어요. 다시 시도하거나 ‘텍스트·링크로 직접 붙여넣기’로 상품명을 붙여넣어 주세요.", "warn"); if (textBox) textBox.open = true; },
        })
          .then(function (x) {
            if (mySeq !== analyzeSeq) return null;
            if (!x || x.aborted) return null;
            var res = x.data;
            if (res && res.ok && res.items && res.items.length) {
              busy = false;
              setItems(res.items);
              setStatus("✓ " + (res.engineLabel || res.engine || "OCR") + "로 상품 " + res.items.length + "개를 읽었어요. 확인·수정 후 ‘한 번에 팩트 진단’을 눌러 주세요.", "ok");
              return null;
            }
            return runBrowserOcr(dataUrl).then(function (b) {
              if (mySeq !== analyzeSeq) return;
              busy = false;
              if (b && b.ok && b.items && b.items.length) {
                setItems(b.items);
                setStatus("✓ 4차 브라우저 OCR(Tesseract.js)로 상품 " + b.items.length + "개를 읽었어요. 확인·수정 후 진단해 주세요.", "ok");
              } else {
                setItems([]);
                setStatus("상품명을 읽지 못했어요. ‘텍스트·링크로 직접 붙여넣기’에서 상품명을 붙여넣어 주세요.", "warn");
                if (textBox) textBox.open = true;
              }
            });
          })
          .catch(function () {
            if (mySeq !== analyzeSeq) return;
            busy = false;
            setStatus("OCR 요청이 실패했어요. 잠시 후 다시 시도하거나 텍스트로 붙여넣어 주세요.", "warn");
            if (textBox) textBox.open = true;
          });
      }

      function handleFile(f) {
        if (!f || !/^image\//.test(f.type || "")) { setStatus("이미지(PNG·JPG·WEBP) 파일만 올릴 수 있어요.", "warn"); return; }
        setStatus("이미지를 준비하는 중이에요…", "info");
        readFileToDataUrl(f).then(function (d) { return downscaleImage(d, 1600); }).then(function (d) {
          pendingImage = d;
          if (roundBtn) {
            enableRound(true);
            setStatus("이미지를 올렸어요 — 오른쪽 → 버튼을 누르면 분석을 시작해요.", "ok");
          } else {
            analyzeImage(d);
          }
        }).catch(function () { setStatus("이미지를 읽지 못했어요. 다른 이미지로 다시 시도해 주세요.", "warn"); });
      }

      if (drop && fileInput) {
        drop.addEventListener("click", function () { fileInput.click(); });
        drop.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fileInput.click(); } });
        fileInput.addEventListener("change", function () { if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]); });
        ["dragenter", "dragover"].forEach(function (n) { drop.addEventListener(n, function (ev) { ev.preventDefault(); drop.classList.add("is-drag"); }); });
        ["dragleave", "drop"].forEach(function (n) { drop.addEventListener(n, function (ev) { ev.preventDefault(); drop.classList.remove("is-drag"); }); });
        drop.addEventListener("drop", function (ev) {
          var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
          if (f) handleFile(f);
        });
      }
      // Ctrl+V 붙여넣기 — 페이지 어디에서 붙여넣어도 이 스캐너(보이는 것)가 이미지를 받습니다.
      document.addEventListener("paste", function (ev) {
        if (scan.offsetParent === null) return; // 숨겨진 스캐너는 무시
        var t = ev.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
        var cd = ev.clipboardData; if (!cd || !cd.items) return;
        for (var i = 0; i < cd.items.length; i++) {
          var it = cd.items[i];
          if (it && it.kind === "file" && /^image\//.test(it.type || "")) {
            var f = it.getAsFile(); if (f) { ev.preventDefault(); handleFile(f); return; }
          }
        }
      });
      if (guideBtn && guideBox) {
        guideBtn.addEventListener("click", function () {
          var open = guideBox.hidden; guideBox.hidden = !open;
          guideBtn.setAttribute("aria-expanded", open ? "true" : "false");
        });
      }
      if (roundBtn) roundBtn.addEventListener("click", function () { if (pendingImage) analyzeImage(pendingImage); });
      if (textGo) textGo.addEventListener("click", function () {
        var parsed = manualParseCartLines(textarea ? textarea.value : "");
        if (!parsed.length) { setStatus("붙여넣은 줄에서 상품명을 찾지 못했어요.", "warn"); return; }
        setItems(parsed);
        setStatus("텍스트에서 상품 " + parsed.length + "개를 불러왔어요. 확인·수정 후 진단해 주세요.", "ok");
      });
      if (addBtn && addInput) {
        var addOne = function () {
          var v = String(addInput.value || "").replace(/\s+/g, " ").trim();
          if (!v) return;
          if (items.length >= 20) { setStatus("최대 20개까지 담을 수 있어요.", "warn"); return; }
          items.push({ name: v.slice(0, 120), checked: true });
          addInput.value = "";
          renderReview();
        };
        addBtn.addEventListener("click", addOne);
        addInput.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); addOne(); } });
      }
      if (listEl) {
        listEl.addEventListener("change", function (ev) {
          var t = ev.target;
          if (t.hasAttribute && t.hasAttribute("data-cs-check")) { items[Number(t.getAttribute("data-cs-check"))].checked = t.checked; renderReview(); }
        });
        listEl.addEventListener("input", function (ev) {
          var t = ev.target;
          if (t.hasAttribute && t.hasAttribute("data-cs-name")) { items[Number(t.getAttribute("data-cs-name"))].name = t.value.slice(0, 120); }
        });
        listEl.addEventListener("click", function (ev) {
          var del = ev.target.closest ? ev.target.closest("[data-cs-del]") : null;
          if (!del) return;
          items.splice(Number(del.getAttribute("data-cs-del")), 1);
          renderReview();
        });
      }
      if (resetBtn) resetBtn.addEventListener("click", resetAll);
      // 한 번에 팩트 진단 → 상품명을 스냅샷 slug 로 매칭(/api/cart-resolve) → 내 목록(localStorage)에 담고 /cart 로 이동
      if (goBtn) goBtn.addEventListener("click", function () {
        var names = items.filter(function (x) { return x.checked; }).map(function (x) { return String(x.name || "").trim(); }).filter(Boolean);
        if (!names.length) return;
        goBtn.disabled = true;
        setStatus("상품을 내 목록에 담고 팩트 진단을 준비하는 중…", "info");
        fbFetchSlow("/api/cart-resolve?names=" + encodeURIComponent(names.join("|")), { headers: { Accept: "application/json" } }, {
          host: statusEl ? statusEl.parentNode : scan,
          onRetry: function () { goBtn.disabled = false; goBtn.click(); },
          onCancel: function () { goBtn.disabled = false; setStatus("요청을 취소했어요. 다시 [한 번에 팩트 진단]을 눌러 주세요.", "warn"); },
        })
          .then(function (x) {
            if (!x || x.aborted) return;
            var res = x.data || {};
            var resolved = (res && res.resolved) || [];
            var matched = resolved.filter(function (x) { return x.slug; });
            var missed = resolved.filter(function (x) { return !x.slug; });
            if (!matched.length) {
              setStatus("읽은 상품이 아직 GenRank 569개 검증 목록에 없어요. 상품명을 조금 더 짧게 고쳐 보거나 직접 검증(/verify)으로 확인해 주세요.", "warn");
              goBtn.disabled = false;
              return;
            }
            var arr = readCart();
            var added = 0;
            resolved.forEach(function (x) {
              if (!x.slug) return;
              if (arr.some(function (y) { return y.slug === x.slug; })) return;
              if (arr.length >= CART_MAX) return;
              arr.unshift({ slug: x.slug, name: x.name || x.q, cat: x.category || "", at: Date.now() });
              added++;
            });
            writeCart(arr);
            syncUnifiedUI();
            try { sessionStorage.setItem("factbadge.cart.fromScan", JSON.stringify({ total: resolved.length, matched: matched.length, missed: missed.map(function (x) { return x.name || x.q; }) })); } catch (e) {}
            var slugs = resolved.filter(function (x) { return x.slug; }).map(function (x) { return x.slug; });
            // 내 목록에 이미 있던 다른 상품도 함께 진단되도록 전체 목록으로 이동
            var allSlugs = readCart().slice(0, CART_MAX).map(function (x) { return x.slug; });
            location.href = cartUrlFor(allSlugs.length ? allSlugs : slugs);
          })
          .catch(function () { setStatus("목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.", "warn"); goBtn.disabled = false; });
      });
    });
  }
  initCartScanners();

  // ================= v5.3: /cart 내 목록 실시간 필터 (스케치: 우측 ‘찾기’ 입력창) =================
  (function () {
    var inp = document.querySelector("[data-cart-filter]");
    if (!inp) return;
    function apply() {
      var q = String(inp.value || "").trim().toLowerCase();
      var cards = document.querySelectorAll("[data-cart-card]");
      var shown = 0;
      Array.prototype.forEach.call(cards, function (c) {
        var nm = (c.getAttribute("data-cart-card-name") || "").toLowerCase();
        var hit = !q || nm.indexOf(q) !== -1;
        c.hidden = !hit;
        if (hit) shown++;
      });
      var empty = document.querySelector("[data-cart-filter-empty]");
      if (empty) empty.hidden = !(q && shown === 0);
    }
    inp.addEventListener("input", apply);
    window.__fbApplyCartFilter = apply;
    apply();
  })();

  // ================= v5.2: 홈 카드 편집 (표시/숨김 · 순서, localStorage factbadge.home.layout.v1) =================
  (function () {
    var grid = document.querySelector("[data-bento-grid]");
    if (!grid) return;
    var KEY = "factbadge.home.layout.v1";
    var DEFAULT_ORDER = ["duel", "reco", "rank", "rising", "mylist"];
    function cardEl(id) { return grid.querySelector('[data-card="' + id + '"]'); }
    function readLayout() {
      try {
        var v = JSON.parse(localStorage.getItem(KEY) || "null");
        if (v && Array.isArray(v.order) && Array.isArray(v.hidden)) return v;
      } catch (e) {}
      return { order: DEFAULT_ORDER.slice(), hidden: [] };
    }
    function saveLayout(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} }
    function apply() {
      var l = readLayout();
      var order = l.order.filter(function (id) { return DEFAULT_ORDER.indexOf(id) >= 0; });
      DEFAULT_ORDER.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
      order.forEach(function (id) {
        var el = cardEl(id);
        if (!el) return;
        grid.appendChild(el);
        el.hidden = l.hidden.indexOf(id) >= 0;
        el.setAttribute("data-card-order", String(order.indexOf(id)));
      });
      document.querySelectorAll("[data-bento-toggle]").forEach(function (cb) {
        var id = cb.getAttribute("data-bento-toggle");
        cb.checked = l.hidden.indexOf(id) < 0;
      });
    }
    var editBtn = document.querySelector("[data-bento-edit]");
    var editPanel = document.querySelector("[data-bento-edit-panel]");
    if (editBtn && editPanel) editBtn.addEventListener("click", function () {
      var open = editPanel.hidden;
      editPanel.hidden = !open;
      editBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("change", function (ev) {
      var cb = ev.target.closest ? ev.target.closest("[data-bento-toggle]") : null;
      if (!cb) return;
      var id = cb.getAttribute("data-bento-toggle");
      var l = readLayout();
      l.hidden = cb.checked ? l.hidden.filter(function (x) { return x !== id; }) : l.hidden.concat(l.hidden.indexOf(id) < 0 ? [id] : []);
      saveLayout(l); apply();
    });
    document.addEventListener("click", function (ev) {
      var mv = ev.target.closest ? ev.target.closest("[data-bento-move]") : null;
      if (mv) {
        var id = mv.getAttribute("data-bento-card");
        var dir = mv.getAttribute("data-bento-move") === "up" ? -1 : 1;
        var l = readLayout();
        var order = l.order.filter(function (x) { return DEFAULT_ORDER.indexOf(x) >= 0; });
        DEFAULT_ORDER.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
        var i = order.indexOf(id), j = i + dir;
        if (i >= 0 && j >= 0 && j < order.length) { var t = order[i]; order[i] = order[j]; order[j] = t; l.order = order; saveLayout(l); apply(); }
        return;
      }
      var rs = ev.target.closest ? ev.target.closest("[data-bento-reset]") : null;
      if (rs) { try { localStorage.removeItem(KEY); } catch (e) {} apply(); return; }
    });
    apply();
  })();

  // ================= v5.2: 홈 순위 카드 카테고리 · /ranking 카테고리 드롭다운 · URL 붙여넣기 =================
  document.addEventListener("change", function (ev) {
    var rk = ev.target.closest ? ev.target.closest("[data-ranking-cat]") : null;
    if (rk) { location.href = "/ranking?cat=" + encodeURIComponent(rk.value || "all"); return; }
    var hr = ev.target.closest ? ev.target.closest("[data-home-rank-select]") : null;
    if (hr) {
      var card = hr.closest("[data-frag='home-rank']");
      var cat = hr.value || "all";
      if (!card) return;
      fbFetchSlow("/api/reco-card?view=rank&cat=" + encodeURIComponent(cat), { headers: { Accept: "application/json" } }, {
        host: card,
        onRetry: function () { hr.dispatchEvent(new Event("change", { bubbles: true })); },
      })
        .then(function (r) {
          var res = r && r.data;
          if (!res || !res.ok || !res.html) return;
          var tpl = document.createElement("template"); tpl.innerHTML = res.html.trim();
          var first = tpl.content.firstElementChild; if (!first) return;
          card.replaceWith(first);
          if (window.FBMotion && window.FBMotion.refresh) window.FBMotion.refresh();
          syncUnifiedUI();
        }).catch(function () {});
    }
  });
  // ================= v5.5: 링크 붙여넣기 검증 — POST /api/resolve + 느린 응답 2.5초 안내(다시 시도/취소) =================
  (function () {
    var URL_RE = /^(https?:\/\/|(?:www\.)?(?:youtube\.com|youtu\.be|m\.youtube\.com|blog\.naver\.com|m\.blog\.naver\.com|blog\.me|coupang\.com|smartstore\.naver\.com|brand\.naver\.com|shopping\.naver\.com|m\.smartstore\.naver\.com)\b)/i;
    document.addEventListener("submit", function (ev) {
      var form = ev.target;
      if (!form || !form.matches || !form.matches("[data-search-form], [data-v4-search-form]")) return;
      var input = form.querySelector("input[name=q]");
      var q = input ? String(input.value || "").trim() : "";
      if (!q || !URL_RE.test(q)) return;
      var action = form.getAttribute("action") || "/check";
      if (/\/(explore|ranking|cart)$/.test(action)) return; // 탐색 모드의 텍스트 검색은 기존 흐름 그대로
      if (form.getAttribute("data-resolve-busy") === "1") { ev.preventDefault(); return; }
      ev.preventDefault();
      var hint = form.parentNode ? form.parentNode.querySelector("[data-v4-hint]") : null;
      if (hint) { hint.hidden = false; hint.textContent = "링크에서 영상·글 제목을 읽어 제품을 찾는 중이에요…"; }
      var cancelled = false;
      function run() {
        if (cancelled) return;
        form.setAttribute("data-resolve-busy", "1");
        fbFetchSlow("/api/resolve", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ url: q }) }, {
          host: form.parentNode || form,
          onRetry: function () { run(); },
          onCancel: function () {
            cancelled = true;
            form.removeAttribute("data-resolve-busy");
            if (hint) { hint.hidden = false; hint.textContent = "링크 확인을 취소했어요 — 다시 검색하거나 잠시 후 시도해 주세요."; }
          },
        }).then(function (res) {
          if (cancelled || (res && res.aborted)) return;
          form.removeAttribute("data-resolve-busy");
          var d = res && res.data;
          if (d && d.ok && d.redirect) { location.href = d.redirect; return; }
          // 해석하지 못한 링크는 기존 서버 흐름(/check?q=)으로 보내 정직한 안내를 받게 합니다.
          form.submit();
        }).catch(function () {
          if (cancelled) return;
          form.removeAttribute("data-resolve-busy");
          form.submit();
        });
      }
      run();
    }, true);
  })();

  document.addEventListener("click", function (ev) {
    var pasteBtn = ev.target.closest ? ev.target.closest("[data-vf-paste-url]") : null;
    if (pasteBtn) {
      var form = pasteBtn.closest("form"); var input = form ? form.querySelector("input[name=q]") : null;
      if (!input) return;
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (txt) {
          var v = String(txt || "").trim();
          if (v) { input.value = v; input.focus(); toast(/youtu\.be|youtube\.com/i.test(v) ? "유튜브 링크를 붙여넣었어요" : /blog\.naver\.com|blog\.me/i.test(v) ? "네이버 블로그 링크를 붙여넣었어요" : "클립보드의 주소를 붙여넣었어요"); }
          else toast("클립보드가 비어 있어요");
        }).catch(function () { input.focus(); toast("클립보드 읽기 권한이 없어요 — 직접 붙여넣어 주세요"); });
      } else { input.focus(); toast("이 브라우저는 클립보드 읽기를 지원하지 않아요 — 직접 붙여넣어 주세요"); }
      return;
    }
    var scanBtn = ev.target.closest ? ev.target.closest("[data-cart-open-scan]") : null;
    if (scanBtn) {
      var sw = document.querySelector("[data-mode-switch] [data-mode-tab='cart']");
      if (sw) sw.click();
      var host = document.querySelector("[data-cart-scan-host]");
      if (host && host.scrollIntoView) { try { host.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {} }
      return;
    }
  });

  // ================= v5.2: /check 뒤로가기 — 직전 페이지로 정확히 복귀 (같은 출처 referrer + 기록이 있으면 history.back) =================
  var ckBackAborted = false;
  window.addEventListener("pagehide", function () { ckBackAborted = true; });
  window.addEventListener("pageshow", function (ev) { ckBackAborted = false; if (ev.persisted) { try { syncUnifiedUI(); initDuelWidgets(); initCkInfo(); initCkAnalysis(); initModeSwitches(); } catch (e) {} } });
  document.addEventListener("click", function (ev) {
    var back = ev.target.closest ? ev.target.closest("[data-ck-back]") : null;
    if (!back) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button > 0) return;
    var refSame = false;
    try { refSame = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) { refSame = false; }
    if (!(refSame && window.history && history.length > 1)) return; // 직전 기록이 없으면 기본 href(=/verify) 로 이동
    ev.preventDefault();
    history.back();
    setTimeout(function () {
      if (!ckBackAborted && document.visibilityState === "visible" && document.querySelector("[data-ck-back]")) {
        location.href = back.getAttribute("data-ck-back-fallback") || back.getAttribute("href") || "/verify";
      }
    }, 500);
  }, false);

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

  // ---------- v5.2 check: 점수 분석 카드 → 그 카드가 있는 줄 바로 아래에 이어서 펼쳐지는 인라인 패널 ----------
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
      // 같은 시각 줄(row)의 마지막 카드 뒤에 패널을 넣어 그리드의 다음 줄 전체 폭으로 펼칩니다.
      function placePanel(card, panel) {
        var top = card.getBoundingClientRect().top;
        var rowCards = cards.filter(function (c) { return Math.abs(c.getBoundingClientRect().top - top) < 3; });
        var anchor = rowCards.length ? rowCards[rowCards.length - 1] : card;
        if (anchor.nextElementSibling !== panel) anchor.insertAdjacentElement("afterend", panel);
      }
      function parkPanels() {
        panels.forEach(function (p) { if (p.parentElement !== panelsBox) panelsBox.appendChild(p); });
      }
      function hideAll() { panels.forEach(function (p) { p.hidden = true; p.classList.remove("is-open"); }); panelsBox.hidden = true; panelsBox.classList.remove("is-closing"); parkPanels(); }
      function open(key) {
        clearHideTimer();
        panelsBox.classList.remove("is-closing");
        if (!key) {
          if (!currentKey) return;
          currentKey = null;
          syncCards(null);
          panels.forEach(function (p) { p.classList.remove("is-open"); });
          if (reduce) { hideAll(); return; }
          hideTimer = setTimeout(function () {
            hideTimer = null;
            if (currentKey) return;
            hideAll();
          }, 250);
          return;
        }
        var wasClosed = currentKey === null;
        currentKey = key;
        syncCards(key);
        panels.forEach(function (p) {
          var on = p.getAttribute("data-ck-panel") === key;
          if (!on) { p.hidden = true; p.classList.remove("is-open"); if (p.parentElement !== panelsBox) panelsBox.appendChild(p); }
          else {
            p.hidden = false;
            p.classList.remove("is-open");
            var card = cards.filter(function (c) { return c.getAttribute("data-ck-card") === key; })[0];
            if (card) placePanel(card, p);
          }
        });
        panelsBox.hidden = true;
        var expand = function () { if (currentKey !== key) return; panels.forEach(function (p) { if (p.getAttribute("data-ck-panel") === key) p.classList.add("is-open"); }); };
        if (reduce) expand(); else requestAnimationFrame(function () { requestAnimationFrame(expand); });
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
      window.addEventListener("resize", function () {
        if (!currentKey) return;
        var card = cards.filter(function (c) { return c.getAttribute("data-ck-card") === currentKey; })[0];
        var panel = panels.filter(function (p) { return p.getAttribute("data-ck-panel") === currentKey; })[0];
        if (card && panel && !panel.hidden) placePanel(card, panel);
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
    // v5.3: 실제로 지금 불러오는 중인 작업(vis·run)만 ‘확인 중’ 토스트 대상으로 삼는다 — 화면에 닻이 없어 대기(wait)로
    // 남은 작업 때문에 ‘순위에 없음’ 같은 화면에서 토스트가 영원히 남지 않게.
    function activeCount() { return tasks.filter(function (t) { return t.state === "vis" || t.state === "run"; }).length; }
    var errTimer = null;
    // v5.5: 느린 응답 안내는 fbFetchSlow 가 2.5초에 인라인 [다시 시도]·[취소]와 함께 띄웁니다.
    function armSlow() { /* handled by fbFetchSlow (2500ms) */ }
    var ERR_MSG = "일부 가격·후기를 불러오지 못했어요 — 가격 비교 링크로 확인해 주세요.";
    function finishStatus() {
      if (activeCount() === 0) {
        if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
        if (errTimer) { clearTimeout(errTimer); errTimer = null; }
        if (hadError) {
          showStatus(ERR_MSG);
          errTimer = setTimeout(function () { errTimer = null; if (activeCount() === 0) hideStatus(); }, 5000);
        } else hideStatus();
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
      armSlow();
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
      var host = statusEl && statusEl.parentNode ? statusEl.parentNode : document.body;
      t.runId = (t.runId || 0) + 1;
      var myRun = t.runId;
      fbFetchSlow(url, { headers: { "Accept": "application/json" } }, {
        host: host,
        onRetry: function () { t.state = "vis"; pump(); },
        onCancel: function () { stopped = true; hideStatus(); },
      }).then(function (res) {
        if (res && res.aborted) { active--; if (myRun === t.runId) t.state = "done"; return; }
        if (myRun !== t.runId) { active--; return; } // retry 로 대체된 이전 요청
        settle(t, (res && res.data) || { error: "parse" });
      });
    }

    function settle(t, data) {
      active--;
      t.state = "done";
      var isErr = !!(data && data.error);
      if (isErr) { hadError = true; consecErr++; } else consecErr = 0;
      if (!isErr) { storeResult(t.kind, t.name, data); gotAny = true; }
      if (t.kind === "price" && window.__fbRecentsPick === t.name) updateRecentsPrice(t.name, data);
      if (consecErr >= 2) {
        stopped = true;
        showStatus(ERR_MSG); // 서버/한도 오류가 반복되면 크레딧 · 요청 낭비를 멈춘다
        if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
        if (errTimer) { clearTimeout(errTimer); }
        errTimer = setTimeout(function () { errTimer = null; hideStatus(); }, 5000);
      }
      if (!isErr || gotAny) scheduleFragments();
      if (!stopped) { finishStatus(); armSlow(); }
      pump();
    }

    function updateRecentsPrice(name, price) {
      // v5.2: 최근 찾아본 추천 카드는 /api/reco-card 서버 카드로 통째로 교체·갱신되므로 여기서 따로 DOM 을 고치지 않습니다.
      return;
    }

    function scheduleFragments() {
      if (dirtyTimer || stopped && !gotAny) return;
      dirtyTimer = setTimeout(function () { dirtyTimer = null; flushFragments(); }, DEBOUNCE_MS);
    }

    function flushFragments() {
      if (fragInFlight) { fragAgain = true; return; }
      fragInFlight = true;
      var path = location.pathname + location.search;
      fbFetchSlow("/api/fragments?path=" + encodeURIComponent(path), { headers: { "Accept": "application/json" } }, {
        host: (statusEl && statusEl.parentNode) || document.body,
        onRetry: function () { flushFragments(); },
        onCancel: function () { fragAgain = false; },
      })
        .then(function (res) {
          if (!res || res.aborted) return;
          if (!res.ok || !res.data || !res.data.fragments) throw new Error("frag");
          applyFragments(res.data);
        })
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
      syncUnifiedUI();
      applyTargetUI();
      if (window.__fbApplyCartFilter) { try { window.__fbApplyCartFilter(); } catch (e) {} }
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
