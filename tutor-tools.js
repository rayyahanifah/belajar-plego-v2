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

      var hasToken = false;
      try { hasToken = new URLSearchParams(location.search).has("token"); } catch (e) {}

      if (!hasToken) {
        var tourBtn = document.createElement("button");
        tourBtn.type = "button";
        tourBtn.textContent = "Ulangi Panduan";
        tourBtn.style.background = "#fff";
        tourBtn.style.border = "1.5px solid #C3C8D4";
        bar.appendChild(tourBtn);

        function startPageTour(auto) {
          if (!window.PLEGO_TOUR) return;
          var steps = tipe === "flashcard"
            ? [
                {
                  target: "#card",
                  title: "Interaksi Kartu Flashcard",
                  body: "Ketuk kartu atau tekan tombol Balik (atau Spasi) untuk melihat jawaban di sisi belakang."
                },
                {
                  target: ".actions",
                  title: "Navigasi & Acak Kartu",
                  body: "Gunakan Sebelumnya / Berikutnya (atau panah kiri/kanan), Acak kartu, atau Mulai ulang."
                },
                {
                  target: "#tutor-bar",
                  title: "Pindah Misi & Bagikan",
                  body: "Klik '← Daftar misi' untuk pindah ke misi lain, atau 'Salin link' untuk membagikan link misi ini."
                }
              ]
            : [
                {
                  target: "#prog",
                  title: "Progres & Bahasa Quiz",
                  body: "Pantau nomor soal di sini. Anda juga bisa mengganti bahasa Indonesia / English di atas."
                },
                {
                  target: "#body",
                  title: "Kerjakan Soal",
                  body: "Pilih jawaban (atau isi jawaban terbuka), lalu tekan Cek Jawaban / Kirim di bagian bawah."
                },
                {
                  target: "#acts",
                  title: "Lanjut & Lihat Hasil",
                  body: "Setelah mengecek jawaban dan membaca penjelasan, klik Berikutnya hingga Selesai untuk melihat skor & review."
                },
                {
                  target: "#tutor-bar",
                  title: "Pindah Misi & Bagikan",
                  body: "Klik '← Daftar misi' untuk kembali ke daftar kuis atau 'Salin link' untuk membagikan ke siswa."
                }
              ];
          window.PLEGO_TOUR.start({
            page: tipe,
            auto: Boolean(auto),
            steps: steps
          });
        }

        tourBtn.addEventListener("click", function () { startPageTour(false); });

        function loadTourScript(cb) {
          if (window.PLEGO_TOUR) return cb();
          var s = document.createElement("script");
          s.src = "/onboarding-tour.js";
          s.onload = cb;
          document.head.appendChild(s);
        }
        loadTourScript(function () { startPageTour(true); });
      }

      document.body.appendChild(bar);
    })
    .catch(function () {});
})();
