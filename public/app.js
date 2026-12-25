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
      return obj;
    } catch (e) { return { checks: {} }; }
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
      window.location.href = "/explore?" + params.toString() + "#catalog";
    });
  });
})();
