/* Viewer PDF & Mode Presentasi untuk /materi/<slug>/index.html
   Menggunakan self-hosted pdf.js (/vendor/pdfjs/pdf.min.js) agar aman dari CSP & X-Frame-Options. */
(function () {
  var meta = window.PLEGO_MATERI || {};
  var parts = location.pathname.split("/").filter(Boolean);
  var slug = meta.slug || parts[1] || "";
  var params = new URLSearchParams(location.search);
  var token = params.get("token") || "";
  var startPresent = params.get("mode") === "presentasi";
  var isGdrive = meta.materiSource === "gdrive";
  var HIDE_DOWNLOAD_IN_PRESENTATION = meta.hideDownloadInPresentation !== false;
  var pdfUrl = isGdrive
    ? "/api/materi/file?slug=" + encodeURIComponent(slug) + (token ? "&token=" + encodeURIComponent(token) : "")
    : "/materi/" + encodeURIComponent(slug) + "/index.pdf" + (token ? "?token=" + encodeURIComponent(token) : "");
  var downloadUrl = isGdrive ? pdfUrl + "&download=1" : pdfUrl;

  var css = document.createElement("style");
  css.textContent =
    ":root{--bg:#FAFAF6;--surface:#FFFFFF;--ink:#18223F;--muted:#4A5163;--line:#E3E6EE;--chip:#EEF1F7;--btn-line:#C3C8D4;--gold:#E8B730;--navy:#18223F;--err:#B3261E}" +
    "@media(prefers-color-scheme:dark){:root{--bg:#0E1630;--surface:#1A2748;--ink:#F4F5F9;--muted:#B4BCD0;--line:#2C3A60;--chip:#26345A;--btn-line:#3E4E7A;--navy:#0A1124;--err:#FF8A7A}}" +
    "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:'Inter',system-ui,-apple-system,'Segoe UI',Arial,sans-serif;min-height:100vh;display:flex;flex-direction:column}" +
    "[hidden]{display:none!important}" +
    ".mv-bar{position:sticky;top:0;z-index:30;background:var(--surface);border-bottom:1.5px solid var(--line);padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}" +
    ".mv-left,.mv-ctrl,.mv-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".mv-title{font-weight:800;font-size:15px;max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".mv-btn{font:inherit;font-size:13px;font-weight:700;padding:8px 13px;border-radius:10px;border:1.5px solid var(--btn-line);background:var(--surface);color:var(--ink);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:5px}" +
    ".mv-btn:hover{border-color:var(--gold)}" +
    ".mv-btn.pri{background:var(--gold);border-color:var(--gold);color:#18223F}" +
    ".mv-btn:disabled{opacity:.45;cursor:not-allowed}" +
    ".mv-page-info{font-size:13px;font-weight:700;padding:0 6px;min-width:68px;text-align:center}" +
    ".mv-stage{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:20px 14px 40px;overflow:auto}" +
    ".mv-canvas-wrap{background:#fff;border-radius:12px;box-shadow:0 14px 36px rgba(24,34,63,.16);overflow:hidden;max-width:100%}" +
    "#mv-canvas{display:block;max-width:100%;height:auto}" +
    ".mv-status{padding:32px 16px;text-align:center;color:var(--muted);font-weight:600}" +
    ".mv-fallback{background:var(--surface);border:1.5px solid var(--line);border-radius:18px;padding:24px;text-align:center;max-width:460px;margin-top:24px}" +
    ".mv-notice{max-width:860px;width:100%;margin:0 auto 14px;padding:10px 14px;border-radius:12px;background:rgba(232,183,48,.12);border:1px solid rgba(232,183,48,.45);color:var(--ink);font-size:13px;line-height:1.45}" +
    "body.mv-pres{background:#0E1630;color:#F4F5F9;overflow:hidden}" +
    "body.mv-pres .mv-notice{display:none!important}" +
    "body.mv-pres .mv-bar{position:fixed;bottom:16px;top:auto;left:50%;transform:translateX(-50%) translateY(0);border-radius:999px;border:1.5px solid rgba(255,255,255,.16);background:rgba(24,34,63,.92);backdrop-filter:blur(8px);padding:8px 14px;box-shadow:0 14px 36px rgba(0,0,0,.45);transition:opacity .25s ease,transform .25s ease}" +
    "body.mv-pres.mv-bar-hidden .mv-bar{opacity:0;pointer-events:none;transform:translateX(-50%) translateY(16px)}" +
    "body.mv-pres.mv-hide-dl #mv-dl{display:none!important}" +
    "body.mv-pres .mv-title,body.mv-pres .mv-tutor-only{display:none!important}" +
    "body.mv-pres .mv-stage{height:100vh;padding:14px 14px 82px;justify-content:center;align-items:center}" +
    "body.mv-pres .mv-canvas-wrap{max-height:calc(100vh - 96px);display:flex;align-items:center;justify-content:center;background:#fff}" +
    "body.mv-pres #mv-canvas{max-height:calc(100vh - 96px);width:auto;max-width:96vw;object-fit:contain}" +
    "@media(max-width:640px){.mv-title{max-width:180px}.mv-btn{padding:7px 10px;font-size:12px}}";
  document.head.appendChild(css);

  document.body.innerHTML =
    '<header class="mv-bar">' +
      '<div class="mv-left">' +
        '<a class="mv-btn mv-tutor-only" id="mv-back" href="/materi" hidden>← Daftar</a>' +
        '<div class="mv-title" id="mv-title"></div>' +
      '</div>' +
      '<div class="mv-ctrl">' +
        '<button type="button" class="mv-btn" id="mv-prev" disabled>← Prev</button>' +
        '<span class="mv-page-info" id="mv-page">- / -</span>' +
        '<button type="button" class="mv-btn" id="mv-next" disabled>Next →</button>' +
        '<button type="button" class="mv-btn" id="mv-zoom-out" title="Perkecil">−</button>' +
        '<button type="button" class="mv-btn" id="mv-zoom-in" title="Perbesar">+</button>' +
      '</div>' +
      '<div class="mv-right">' +
        '<button type="button" class="mv-btn pri" id="mv-pres-btn">Presentasi</button>' +
        '<a class="mv-btn" id="mv-dl" href="' + downloadUrl + '" download="' + slug + '.pdf">Download</a>' +
        '<button type="button" class="mv-btn mv-tutor-only" id="mv-copy" hidden>Salin link</button>' +
        '<button type="button" class="mv-btn mv-tutor-only" id="mv-tour" hidden>Ulangi Panduan</button>' +
      '</div>' +
    '</header>' +
    '<main class="mv-stage" id="mv-stage">' +
      '<div class="mv-notice" role="note">⚠️ <strong>Catatan Penggunaan:</strong> Harap hindari buka-tutup atau navigasi bolak-balik berulang kali demi menjaga stabilitas kuota layanan.</div>' +
      '<div class="mv-status" id="mv-status">Memuat dokumen PDF…</div>' +
      '<div class="mv-canvas-wrap" id="mv-wrap" hidden><canvas id="mv-canvas"></canvas></div>' +
      '<div class="mv-fallback" id="mv-fallback" hidden>' +
        '<p id="mv-fallback-msg">Dokumen PDF tidak dapat ditampilkan langsung di pratinjau.</p>' +
        '<a class="mv-btn pri" href="' + downloadUrl + '" download="' + slug + '.pdf">Download PDF</a>' +
      '</div>' +
    '</main>';

  var el = function (id) { return document.getElementById(id); };
  el("mv-title").textContent = meta.judul || slug || "Materi PLEGO";

  var pdfDoc = null;
  var pageNum = 1;
  var scale = 1.25;
  var rendering = false;
  var pendingPage = null;
  var isPres = false;
  var hideTimer = null;
  var hoveringBar = false;
  var barEl = document.querySelector(".mv-bar");

  if (HIDE_DOWNLOAD_IN_PRESENTATION) {
    document.body.classList.add("mv-hide-dl");
  }

  function showPresBar() {
    document.body.classList.remove("mv-bar-hidden");
    clearTimeout(hideTimer);
    if (!isPres || hoveringBar) return;
    hideTimer = setTimeout(function () {
      if (isPres && !hoveringBar) {
        document.body.classList.add("mv-bar-hidden");
      }
    }, 2800);
  }

  if (barEl) {
    barEl.addEventListener("mouseenter", function () {
      hoveringBar = true;
      clearTimeout(hideTimer);
      document.body.classList.remove("mv-bar-hidden");
    });
    barEl.addEventListener("mouseleave", function () {
      hoveringBar = false;
      if (isPres) showPresBar();
    });
  }

  function updateControls() {
    var total = pdfDoc ? pdfDoc.numPages : 0;
    el("mv-page").textContent = total ? pageNum + " / " + total : "- / -";
    el("mv-prev").disabled = !pdfDoc || pageNum <= 1;
    el("mv-next").disabled = !pdfDoc || pageNum >= total;
    el("mv-pres-btn").textContent = isPres ? "Keluar (ESC)" : "Presentasi";
  }

  function renderPage(num) {
    if (!pdfDoc) return;
    rendering = true;
    pdfDoc.getPage(num).then(function (page) {
      var containerW = Math.max(300, (el("mv-stage").clientWidth || window.innerWidth) - 32);
      var baseVp = page.getViewport({ scale: 1 });
      var fitScale = Math.min(scale, containerW / baseVp.width);
      var effectiveScale = isPres
        ? Math.min((window.innerWidth * 0.94) / baseVp.width, ((window.innerHeight - 104) / baseVp.height))
        : (fitScale > 0 ? fitScale : 1);

      var vp = page.getViewport({ scale: effectiveScale });
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var canvas = el("mv-canvas");
      var ctx = canvas.getContext("2d");

      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = Math.floor(vp.width) + "px";
      canvas.style.height = Math.floor(vp.height) + "px";

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return page.render({ canvasContext: ctx, viewport: vp }).promise;
    }).then(function () {
      rendering = false;
      el("mv-status").hidden = true;
      el("mv-wrap").hidden = false;
      updateControls();
      if (pendingPage !== null) {
        var next = pendingPage;
        pendingPage = null;
        renderPage(next);
      }
    }).catch(function () {
      rendering = false;
      el("mv-status").hidden = true;
      el("mv-wrap").hidden = true;
      el("mv-fallback").hidden = false;
    });
  }

  function queueRender(num) {
    if (rendering) pendingPage = num;
    else renderPage(num);
  }

  function goPrev() {
    if (!pdfDoc || pageNum <= 1) return;
    pageNum--;
    queueRender(pageNum);
  }

  function goNext() {
    if (!pdfDoc || pageNum >= pdfDoc.numPages) return;
    pageNum++;
    queueRender(pageNum);
  }

  function setPresentation(on) {
    isPres = Boolean(on);
    document.body.classList.toggle("mv-pres", isPres);
    if (isPres) {
      showPresBar();
    } else {
      clearTimeout(hideTimer);
      document.body.classList.remove("mv-bar-hidden");
    }
    if (isPres && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else if (!isPres && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
    updateControls();
    if (pdfDoc) queueRender(pageNum);
  }

  el("mv-prev").addEventListener("click", goPrev);
  el("mv-next").addEventListener("click", goNext);
  el("mv-zoom-in").addEventListener("click", function () {
    scale = Math.min(3, +(scale + 0.25).toFixed(2));
    if (pdfDoc) queueRender(pageNum);
  });
  el("mv-zoom-out").addEventListener("click", function () {
    scale = Math.max(0.6, +(scale - 0.25).toFixed(2));
    if (pdfDoc) queueRender(pageNum);
  });
  el("mv-pres-btn").addEventListener("click", function () { setPresentation(!isPres); });

  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && isPres) {
      isPres = false;
      clearTimeout(hideTimer);
      document.body.classList.remove("mv-pres", "mv-bar-hidden");
      updateControls();
      if (pdfDoc) queueRender(pageNum);
    }
  });

  document.addEventListener("mousemove", function () { if (isPres) showPresBar(); }, { passive: true });
  document.addEventListener("pointerdown", function () { if (isPres) showPresBar(); }, { passive: true });

  document.addEventListener("keydown", function (e) {
    if (isPres) showPresBar();
    if (e.key === "ArrowLeft" || e.key === "PageUp") goPrev();
    else if (e.key === "ArrowRight" || e.key === "PageDown" || (isPres && e.key === " ")) {
      if (isPres && e.key === " ") e.preventDefault();
      goNext();
    } else if (e.key === "Escape" && isPres) {
      setPresentation(false);
    }
  });

  var touchStartX = 0;
  el("mv-stage").addEventListener("touchstart", function (e) {
    if (e.changedTouches && e.changedTouches[0]) touchStartX = e.changedTouches[0].clientX;
  }, { passive: true });
  el("mv-stage").addEventListener("touchend", function (e) {
    if (!e.changedTouches || !e.changedTouches[0]) return;
    var dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 48) {
      if (dx < 0) goNext();
      else goPrev();
    }
  }, { passive: true });

  window.addEventListener("resize", function () {
    if (pdfDoc) queueRender(pageNum);
  });

  // Cek sesi tutor untuk tombol ← Daftar & Salin link
  if (slug) {
    fetch("/api/misi?tipe=materi&slug=" + encodeURIComponent(slug), { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.ok || !d.href) return;
        var shareUrl = location.origin + d.href;
        el("mv-back").hidden = false;
        el("mv-copy").hidden = false;
        el("mv-copy").addEventListener("click", function () {
          var btn = el("mv-copy");
          var done = function (ok) {
            btn.textContent = ok ? "Link tersalin ✓" : "Salin manual";
            if (!ok) window.prompt("Salin link ini:", shareUrl);
            setTimeout(function () { btn.textContent = "Salin link"; }, 2000);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareUrl).then(function () { done(true); }, function () { done(false); });
          } else done(false);
        });
        if (!token) {
          el("mv-tour").hidden = false;
          function startViewerTour(auto) {
            if (!window.PLEGO_TOUR) return;
            window.PLEGO_TOUR.start({
              page: "materi_viewer",
              auto: Boolean(auto),
              steps: [
                {
                  target: "#mv-stage",
                  title: "Isi Materi PDF",
                  body: "Dokumen materi tampil di area ini. Geser layar atau gunakan tombol panah keyboard untuk berpindah halaman."
                },
                {
                  target: ".mv-ctrl",
                  title: "Navigasi & Zoom",
                  body: "Gunakan Prev / Next untuk pindah halaman dan tombol − / + untuk mengatur ukuran tampilan."
                },
                {
                  target: ".mv-right",
                  title: "Aksi Utama Materi",
                  body: "Klik 'Presentasi' untuk mode layar penuh, 'Download' untuk mengunduh PDF, atau 'Salin link' untuk membagikan materi."
                }
              ]
            });
          }
          el("mv-tour").addEventListener("click", function () { startViewerTour(false); });
          function loadViewerTour(cb) {
            if (window.PLEGO_TOUR) return cb();
            var s = document.createElement("script");
            s.src = "/onboarding-tour.js";
            s.onload = cb;
            document.head.appendChild(s);
          }
          loadViewerTour(function () {
            if (!startPresent) startViewerTour(true);
          });
        }
      })
      .catch(function () {});
  }

  function initPdf() {
    if (!window.pdfjsLib) {
      el("mv-status").hidden = true;
      el("mv-fallback").hidden = false;
      return;
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
    window.pdfjsLib.getDocument({ url: pdfUrl, withCredentials: true }).promise
      .then(function (doc) {
        pdfDoc = doc;
        updateControls();
        if (startPresent) {
          isPres = true;
          document.body.classList.add("mv-pres");
          showPresBar();
          updateControls();
        }
        renderPage(1);
      })
      .catch(function (err) {
        el("mv-status").hidden = true;
        if (isGdrive) {
          el("mv-fallback-msg").textContent =
            "Gagal memuat PDF dari Google Drive (file berukuran besar mungkin melebihi batas ukuran/timeout serverless Vercel, atau akses file belum dibuka ke publik).";
        }
        el("mv-fallback").hidden = false;
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPdf);
  } else {
    initPdf();
  }
})();
