/* Alat khusus tutor di halaman misi: "← Daftar misi" dan "Salin link".
   Hanya muncul jika sudah login penuh (/api/misi membalas 401 untuk orang lain),
   jadi penerima link tidak melihat apa pun di sini. File ini tidak berisi rahasia. */
(function () {
  var m = location.pathname.split("/").filter(Boolean);
  var tipe = m[0], slug = m[1];
  if ((tipe !== "quiz" && tipe !== "flashcard") || !slug) return;

  fetch("/api/misi?tipe=" + encodeURIComponent(tipe) + "&slug=" + encodeURIComponent(slug), { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.ok || !d.href) return;
      var url = location.origin + d.href;

      var css = document.createElement("style");
      css.textContent =
        "#tutor-bar{position:fixed;top:calc(12px + env(safe-area-inset-top,0px));right:12px;z-index:50;display:flex;gap:8px;font:600 14px/1 system-ui,-apple-system,'Segoe UI',Arial,sans-serif}" +
        "#tutor-bar a,#tutor-bar button{font:inherit;cursor:pointer;text-decoration:none;color:#18223F;background:#E8B730;border:0;border-radius:999px;padding:10px 16px;box-shadow:0 4px 14px rgba(24,34,63,.2)}" +
        "#tutor-bar a{background:#fff;border:1.5px solid #C3C8D4}" +
        "#tutor-bar a:focus-visible,#tutor-bar button:focus-visible{outline:3px solid #E8B730;outline-offset:2px}";
      document.head.appendChild(css);

      var bar = document.createElement("div");
      bar.id = "tutor-bar";

      var back = document.createElement("a");
      back.href = "/" + tipe;
      back.textContent = "← Daftar misi";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Salin link";
      btn.addEventListener("click", function () {
        function done(ok) {
          btn.textContent = ok ? "Link tersalin ✓" : "Gagal, salin manual";
          if (!ok) window.prompt("Salin link ini:", url);
          setTimeout(function () { btn.textContent = "Salin link"; }, 2000);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(false); });
        } else {
          done(false);
        }
      });

      bar.appendChild(back);
      bar.appendChild(btn);
      document.body.appendChild(bar);
    })
    .catch(function () {});
})();
