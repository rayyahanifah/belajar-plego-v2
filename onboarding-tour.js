/* Onboarding Tour (UI-only) untuk Belajar Bareng PLEGO.
   Menyimpan status selesai/dilewati di localStorage per halaman (plego_tour_<page>_v1).
   Tidak mengubah auth, cookie, atau logika token per-misi. */
(function () {
  if (window.PLEGO_TOUR) return;

  var css = document.createElement("style");
  css.textContent =
    ".ptour-layer{position:fixed;inset:0;z-index:10000;pointer-events:auto}" +
    ".ptour-layer[hidden]{display:none!important}" +
    ".ptour-dim{position:fixed;inset:0;background:rgba(10,17,36,.62)}" +
    ".ptour-spot{position:fixed;border-radius:16px;box-shadow:0 0 0 9999px rgba(10,17,36,.62),0 0 0 3px #E8B730;pointer-events:none;transition:top .22s ease,left .22s ease,width .22s ease,height .22s ease;z-index:10001}" +
    ".ptour-card{position:fixed;z-index:10002;width:min(360px,calc(100vw - 28px));background:var(--surface,#FFFFFF);color:var(--ink,#18223F);border:1.5px solid var(--line,#E3E6EE);border-radius:20px;padding:20px;box-shadow:0 20px 50px rgba(10,17,36,.35);font-family:'Inter',system-ui,-apple-system,'Segoe UI',Arial,sans-serif;line-height:1.45}" +
    ".ptour-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}" +
    ".ptour-step{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--gold-ink,#8A6A0F);background:var(--chip,#EEF1F7);padding:4px 10px;border-radius:999px}" +
    ".ptour-close{border:0;background:transparent;color:var(--muted,#4A5163);font-size:20px;line-height:1;cursor:pointer;padding:4px 6px;border-radius:8px}" +
    ".ptour-close:hover{color:var(--ink,#18223F);background:var(--chip,#EEF1F7)}" +
    ".ptour-title{margin:0 0 6px;font-size:18px;font-weight:800;line-height:1.25}" +
    ".ptour-body{margin:0 0 16px;font-size:14px;color:var(--muted,#4A5163)}" +
    ".ptour-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}" +
    ".ptour-nav{display:flex;align-items:center;gap:8px;margin-left:auto}" +
    ".ptour-btn{font:inherit;font-size:13px;font-weight:700;padding:8px 14px;border-radius:10px;border:1.5px solid var(--btn-line,#C3C8D4);background:var(--surface,#FFFFFF);color:var(--ink,#18223F);cursor:pointer}" +
    ".ptour-btn:hover:not(:disabled){border-color:#E8B730}" +
    ".ptour-btn:disabled{opacity:.45;cursor:not-allowed}" +
    ".ptour-btn.pri{background:#E8B730;border-color:#E8B730;color:#18223F}" +
    ".ptour-btn.pri:hover{filter:brightness(.95)}" +
    ".ptour-btn.ghost{border-color:transparent;background:transparent;color:var(--soft,#6B7280);padding:8px 6px}" +
    ".ptour-btn.ghost:hover{color:var(--ink,#18223F);border-color:transparent}" +
    ".ptour-btn:focus-visible,.ptour-close:focus-visible{outline:3px solid #E8B730;outline-offset:2px}" +
    ".ptour-replay-btn{font:inherit;font-size:13px;font-weight:700;padding:9px 14px;border-radius:999px;border:1.5px solid var(--btn-line,#C3C8D4);background:var(--surface,#FFFFFF);color:var(--ink,#18223F);cursor:pointer;display:inline-flex;align-items:center;gap:6px}" +
    ".ptour-replay-btn:hover{border-color:#E8B730}" +
    ".ptour-replay-btn:focus-visible{outline:3px solid #E8B730;outline-offset:2px}";
  document.head.appendChild(css);

  var layer = document.createElement("div");
  layer.className = "ptour-layer";
  layer.hidden = true;
  layer.innerHTML =
    '<div class="ptour-dim" id="ptour-dim"></div>' +
    '<div class="ptour-spot" id="ptour-spot" hidden></div>' +
    '<div class="ptour-card" id="ptour-card" role="dialog" aria-modal="true" aria-labelledby="ptour-title">' +
      '<div class="ptour-head">' +
        '<span class="ptour-step" id="ptour-step"></span>' +
        '<button type="button" class="ptour-close" id="ptour-close" aria-label="Tutup panduan">×</button>' +
      '</div>' +
      '<h3 class="ptour-title" id="ptour-title"></h3>' +
      '<p class="ptour-body" id="ptour-body"></p>' +
      '<div class="ptour-foot">' +
        '<button type="button" class="ptour-btn ghost" id="ptour-skip">Lewati</button>' +
        '<div class="ptour-nav">' +
          '<button type="button" class="ptour-btn" id="ptour-prev">Sebelumnya</button>' +
          '<button type="button" class="ptour-btn pri" id="ptour-next">Lanjut</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  function mountLayer() {
    if (!layer.parentNode && document.body) {
      document.body.appendChild(layer);
    }
  }

  var state = {
    page: "",
    steps: [],
    idx: 0,
    active: false
  };

  function storageKey(page) {
    return "plego_tour_" + page + "_v1";
  }

  function readState(page) {
    try {
      var raw = localStorage.getItem(storageKey(page));
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function writeState(page, status, step) {
    try {
      localStorage.setItem(storageKey(page), JSON.stringify({
        status: status,
        step: step,
        updatedAt: Date.now()
      }));
    } catch (e) {}
  }

  function isVisible(el) {
    if (!el) return false;
    if (el.hidden) return false;
    var style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function resolveTarget(step) {
    if (!step || !step.target) return null;
    var el = typeof step.target === "function" ? step.target() : document.querySelector(step.target);
    return isVisible(el) ? el : null;
  }

  function positionPopover() {
    if (!state.active) return;
    var step = state.steps[state.idx];
    var targetEl = resolveTarget(step);
    var dim = document.getElementById("ptour-dim");
    var spot = document.getElementById("ptour-spot");
    var card = document.getElementById("ptour-card");
    if (!card || !spot || !dim) return;

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var cardRect = card.getBoundingClientRect();

    if (targetEl) {
      var r = targetEl.getBoundingClientRect();
      var pad = 6;
      var sTop = Math.max(4, r.top - pad);
      var sLeft = Math.max(4, r.left - pad);
      var sWidth = Math.min(vw - sLeft - 4, r.width + pad * 2);
      var sHeight = Math.min(vh - sTop - 4, r.height + pad * 2);

      dim.hidden = true;
      spot.hidden = false;
      spot.style.top = sTop + "px";
      spot.style.left = sLeft + "px";
      spot.style.width = sWidth + "px";
      spot.style.height = sHeight + "px";

      var gap = 14;
      var top = sTop + sHeight + gap;
      if (top + cardRect.height > vh - 12) {
        var above = sTop - cardRect.height - gap;
        top = above >= 12 ? above : Math.max(12, Math.min(vh - cardRect.height - 12, (vh - cardRect.height) / 2));
      }
      var left = Math.max(14, Math.min(vw - cardRect.width - 14, sLeft));
      card.style.top = top + "px";
      card.style.left = left + "px";
    } else {
      spot.hidden = true;
      dim.hidden = false;
      card.style.top = Math.max(14, (vh - cardRect.height) / 2) + "px";
      card.style.left = Math.max(14, (vw - cardRect.width) / 2) + "px";
    }
  }

  function renderStep() {
    if (!state.active) return;
    var step = state.steps[state.idx];
    if (!step) return close("done");

    var targetEl = resolveTarget(step);
    if (targetEl && typeof targetEl.scrollIntoView === "function") {
      try {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      } catch (e) {
        targetEl.scrollIntoView();
      }
    }

    document.getElementById("ptour-step").textContent = "Langkah " + (state.idx + 1) + " dari " + state.steps.length;
    document.getElementById("ptour-title").textContent = step.title || "";
    document.getElementById("ptour-body").textContent = step.body || "";

    var prevBtn = document.getElementById("ptour-prev");
    var nextBtn = document.getElementById("ptour-next");
    prevBtn.disabled = state.idx === 0;
    nextBtn.textContent = state.idx === state.steps.length - 1 ? "Selesai" : "Lanjut";

    writeState(state.page, "in_progress", state.idx);
    positionPopover();
    setTimeout(positionPopover, 260);
  }

  function close(status) {
    if (!state.active) return;
    state.active = false;
    layer.hidden = true;
    writeState(state.page, status || "done", state.idx);
  }

  function start(opts) {
    if (!opts || !opts.page || !Array.isArray(opts.steps)) return;
    if (opts.auto && hasTokenInUrl()) return;

    var saved = readState(opts.page);
    if (opts.auto && saved && (saved.status === "done" || saved.status === "skipped")) {
      return;
    }

    var activeSteps = opts.steps.filter(function (s) {
      if (!s) return false;
      if (s.optional && !resolveTarget(s)) return false;
      return true;
    });
    if (!activeSteps.length) return;

    mountLayer();
    state.page = opts.page;
    state.steps = activeSteps;
    state.idx = 0;
    state.active = true;
    layer.hidden = false;
    renderStep();
    var nextBtn = document.getElementById("ptour-next");
    if (nextBtn) nextBtn.focus();
  }

  function hasTokenInUrl() {
    try {
      return new URLSearchParams(location.search).has("token");
    } catch (e) {
      return /[?&]token=/.test(location.search);
    }
  }

  layer.addEventListener("click", function (e) {
    if (e.target.id === "ptour-dim") {
      close("skipped");
    }
  });

  document.addEventListener("click", function (e) {
    if (!state.active) return;
    var t = e.target;
    if (t.id === "ptour-close" || t.id === "ptour-skip") {
      close("skipped");
    } else if (t.id === "ptour-prev") {
      if (state.idx > 0) {
        state.idx--;
        renderStep();
      }
    } else if (t.id === "ptour-next") {
      if (state.idx < state.steps.length - 1) {
        state.idx++;
        renderStep();
      } else {
        close("done");
      }
    }
  });

  document.addEventListener("keydown", function (e) {
    if (!state.active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close("skipped");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      if (state.idx < state.steps.length - 1) {
        state.idx++;
        renderStep();
      } else {
        close("done");
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      e.stopPropagation();
      if (state.idx > 0) {
        state.idx--;
        renderStep();
      }
    }
  }, true);

  window.addEventListener("resize", positionPopover);
  window.addEventListener("scroll", positionPopover, { passive: true });

  window.PLEGO_TOUR = {
    start: start,
    close: close,
    hasToken: hasTokenInUrl
  };
})();
