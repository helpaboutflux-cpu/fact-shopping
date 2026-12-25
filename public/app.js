/* FactBadge client script: simulator tabs + badge popovers, checklist (localStorage), share copy. */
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

  // ---------- search form: pasted shopping/map URL → pull a readable name out before sending ----------
  function pullNameFromUrl(value) {
    var s = String(value || "").trim();
    if (!/^https?:\/\//i.test(s) && !/^(www\.)?[a-z0-9-]+\.(com|co\.kr|net|kr)(\/|\?|$)/i.test(s)) return null;
    try {
      var u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
      var keys = ["query", "q", "search", "keyword", "kw"];
      for (var i = 0; i < keys.length; i++) {
        var v = u.searchParams.get(keys[i]);
        if (v && v.trim().length >= 2) return v.trim();
      }
      return "";
    } catch (e) { return ""; }
  }
  document.querySelectorAll("[data-search-form]").forEach(function (form) {
    var input = form.querySelector("input[name=q]");
    if (!input) return;
    form.addEventListener("submit", function () {
      var pulled = pullNameFromUrl(input.value);
      if (pulled) input.value = pulled;
    });
  });
})();
