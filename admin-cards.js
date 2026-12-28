/* CRUD Modal (Edit & Hapus) untuk kartu misi di /flashcard dan /quiz.
   Hanya dipakai setelah /api/misi mengonfirmasi sesi tutor yang valid. */
(function () {
  var css = document.createElement("style");
  css.textContent =
    ".card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:16px}" +
    ".card-top .icon{margin-bottom:0}" +
    ".card-admin-btns{display:flex;gap:6px}" +
    ".icon-btn{width:34px;height:34px;border-radius:10px;border:1.5px solid var(--line);background:var(--surface);color:var(--muted);display:grid;place-items:center;cursor:pointer;padding:0;transition:border-color .15s,color .15s,background .15s}" +
    ".icon-btn:hover{border-color:var(--gold);color:var(--ink)}" +
    ".icon-btn.del:hover{border-color:var(--err);color:var(--err)}" +
    ".icon-btn svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}" +
    ".plego-backdrop{position:fixed;inset:0;z-index:100;background:rgba(14,22,48,.58);display:grid;place-items:center;padding:18px;overflow-y:auto}" +
    ".plego-modal{width:100%;max-width:620px;background:var(--surface);color:var(--ink);border:1.5px solid var(--line);border-radius:24px;padding:26px;box-shadow:0 24px 60px rgba(0,0,0,.28);max-height:92vh;overflow-y:auto}" +
    ".plego-modal h2{margin:0 0 6px;font-size:22px;font-weight:800}" +
    ".plego-modal .msub{margin:0 0 18px;color:var(--muted);font-size:14px}" +
    ".pm-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}" +
    ".pm-full{grid-column:1/-1}" +
    ".pm-field{display:flex;flex-direction:column;gap:6px}" +
    ".pm-field label{font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--ink)}" +
    ".pm-field input,.pm-field select,.pm-field textarea{font:inherit;font-size:14px;padding:10px 13px;border:1.5px solid var(--btn-line);border-radius:12px;background:var(--surface);color:var(--ink);width:100%}" +
    ".pm-field input[readonly]{opacity:.7;background:var(--chip);cursor:not-allowed}" +
    ".pm-field textarea{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;min-height:110px;resize:vertical}" +
    ".pm-checks{display:flex;gap:16px;flex-wrap:wrap;padding:6px 0}" +
    ".pm-check{display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:600;cursor:pointer}" +
    ".pm-check input{width:17px;height:17px;accent-color:var(--gold)}" +
    ".pm-err{margin-top:12px;padding:10px 14px;border-radius:12px;background:rgba(179,38,30,.1);color:var(--err);font-size:13px;font-weight:600}" +
    ".pm-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px;padding-top:14px;border-top:1px solid var(--line)}" +
    ".pm-btn{font:inherit;font-size:14px;font-weight:700;padding:10px 20px;border-radius:12px;border:0;cursor:pointer}" +
    ".pm-btn.sec{background:var(--surface);color:var(--ink);border:1.5px solid var(--btn-line)}" +
    ".pm-btn.pri{background:var(--gold);color:#18223F}" +
    ".pm-btn.dan{background:var(--err);color:#fff}" +
    ".pm-btn:disabled{opacity:.5;cursor:not-allowed}" +
    ".pm-radio{display:flex;flex-direction:column;gap:10px;margin:12px 0 16px}" +
    ".pm-radio label{display:flex;align-items:flex-start;gap:10px;padding:12px;border:1.5px solid var(--line);border-radius:14px;cursor:pointer;font-size:14px}" +
    ".pm-radio input{margin-top:3px;accent-color:var(--err)}" +
    ".slug-chip{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:rgba(232,183,48,.14);color:#E8B730;border:1px solid rgba(232,183,48,.38);border-radius:6px;padding:2px 7px;font-weight:600;user-select:all}" +
    "#pm-del-confirm{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}" +
    ".plego-toast{position:fixed;bottom:20px;right:20px;z-index:120;max-width:400px;background:var(--navy);color:#fff;padding:14px 18px;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.28);font-size:14px;font-weight:600;border-left:4px solid var(--gold)}" +
    "@media(max-width:600px){.pm-grid{grid-template-columns:1fr}}";
  document.head.appendChild(css);

  var host = document.createElement("div");
  host.innerHTML =
    '<div class="plego-backdrop" id="pm-edit-wrap" hidden>' +
      '<div class="plego-modal" role="dialog" aria-modal="true" aria-labelledby="pm-edit-title">' +
        '<h2 id="pm-edit-title">Edit Misi</h2>' +
        '<p class="msub">Slug dikunci agar link bertoken yang sudah dibagikan tidak rusak.</p>' +
        '<form id="pm-edit-form">' +
          '<div class="pm-grid">' +
            '<div class="pm-field"><label for="pm-slug">Slug</label><input id="pm-slug" type="text" readonly></div>' +
            '<div class="pm-field"><label for="pm-judul">Judul Misi</label><input id="pm-judul" type="text" required></div>' +
            '<div class="pm-field" id="pm-misi-wrap"><label for="pm-misi">Label Misi</label><input id="pm-misi" type="text"></div>' +
            '<div class="pm-field" id="pm-usia-wrap"><label for="pm-usia-sel">Usia</label>' +
              '<select id="pm-usia-sel">' +
                '<option value="5-7 tahun">5-7 tahun</option>' +
                '<option value="5-8 tahun">5-8 tahun</option>' +
                '<option value="6-8 tahun">6-8 tahun</option>' +
                '<option value="custom">Custom…</option>' +
              '</select>' +
              '<input id="pm-usia-cus" type="text" placeholder="Contoh: 7-10 tahun" hidden>' +
            '</div>' +
            '<div class="pm-field pm-full"><label for="pm-komp" id="pm-komp-lbl">Komponen (pisah koma)</label><input id="pm-komp" type="text" placeholder="Conduct, Motor DC, LED"></div>' +
            '<div class="pm-field pm-full"><label>Status Modul Aktif</label>' +
              '<div class="pm-checks">' +
                '<label class="pm-check"><input type="checkbox" id="pm-fc"> Flashcard aktif</label>' +
                '<label class="pm-check"><input type="checkbox" id="pm-qz"> Quiz aktif</label>' +
                '<label class="pm-check"><input type="checkbox" id="pm-mt"> Materi (PDF) aktif</label>' +
              '</div>' +
            '</div>' +
            '<div class="pm-field pm-full" id="pm-html-wrap"><label for="pm-html">Timpa File <code>index.html</code> (Opsional)</label>' +
              '<input id="pm-file" type="file" accept=".html,.htm,text/html">' +
              '<textarea id="pm-html" placeholder="Kosongkan jika tidak ingin mengubah file HTML yang ada..."></textarea>' +
            '</div>' +
            '<div class="pm-field pm-full" id="pm-pdf-wrap" hidden>' +
              '<label>Sumber File Materi (Opsional, pilih salah satu untuk mengganti)</label>' +
              '<div class="pm-checks">' +
                '<label class="pm-check"><input type="radio" name="pm-msrc" value="upload" checked> Upload PDF baru (maks 3 MB)</label>' +
                '<label class="pm-check"><input type="radio" name="pm-msrc" value="gdrive"> Link Google Drive</label>' +
              '</div>' +
              '<div id="pm-pdf-upload-box">' +
                '<input id="pm-pdf-file" type="file" accept=".pdf,application/pdf">' +
                '<small id="pm-pdf-note" style="color:var(--muted)">Kosongkan jika tidak ingin mengubah file PDF yang sudah ada.</small>' +
              '</div>' +
              '<div id="pm-pdf-gdrive-box" hidden>' +
                '<input id="pm-gdrive-url" type="text" placeholder="https://drive.google.com/file/d/.../view?usp=sharing">' +
                '<small style="color:var(--muted)">Pastikan akses Google Drive diset ke Anyone with the link (Viewer).</small>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="pm-err" id="pm-edit-err" hidden></div>' +
          '<div class="pm-actions">' +
            '<button type="button" class="pm-btn sec" id="pm-edit-cancel">Batal</button>' +
            '<button type="submit" class="pm-btn pri" id="pm-edit-save">Simpan Perubahan</button>' +
          '</div>' +
        '</form>' +
      '</div>' +
    '</div>' +
    '<div class="plego-backdrop" id="pm-del-wrap" hidden>' +
      '<div class="plego-modal" role="dialog" aria-modal="true" aria-labelledby="pm-del-title">' +
        '<h2 id="pm-del-title">Hapus Misi</h2>' +
        '<p class="msub" id="pm-del-sub"></p>' +
        '<div class="pm-radio">' +
          '<label><input type="radio" name="pm-del-mode" value="module" checked><div><strong>Hapus modul <span id="pm-del-mod-name"></span> saja</strong><br><small>Menghapus file HTML modul ini dan menonaktifkannya. Modul lain tetap aman.</small></div></label>' +
          '<label><input type="radio" name="pm-del-mode" value="all"><div><strong>Hapus seluruh misi</strong><br><small>Menghapus file Flashcard, Quiz, &amp; Materi serta menghapus entry dari <code>api/misi.js</code>.</small></div></label>' +
        '</div>' +
        '<div class="pm-field"><label for="pm-del-confirm">Ketik <code id="pm-del-slug-lbl" class="slug-chip"></code> untuk konfirmasi</label><input id="pm-del-confirm" type="text" autocomplete="off" placeholder="Ketik slug di sini..."></div>' +
        '<div class="pm-err" id="pm-del-err" hidden></div>' +
        '<div class="pm-actions">' +
          '<button type="button" class="pm-btn sec" id="pm-del-cancel">Batal</button>' +
          '<button type="button" class="pm-btn dan" id="pm-del-go" disabled>Hapus Permanen</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="plego-toast" id="pm-toast" hidden></div>';
  document.body.appendChild(host);

  var el = function (id) { return document.getElementById(id); };
  var state = { tipe: "flashcard", item: null, onDone: null };
  var toastTimer = null;
  var editPdfBase64 = "";
  var editMateriSource = "upload";

  function setEditMateriSource(mode) {
    editMateriSource = mode === "gdrive" ? "gdrive" : "upload";
    var isGd = editMateriSource === "gdrive";
    el("pm-pdf-upload-box").hidden = isGd;
    el("pm-pdf-gdrive-box").hidden = !isGd;
    if (isGd) {
      el("pm-pdf-file").value = "";
      editPdfBase64 = "";
      el("pm-pdf-note").textContent = "Kosongkan jika tidak ingin mengubah file PDF yang sudah ada.";
    } else {
      el("pm-gdrive-url").value = "";
    }
  }

  document.querySelectorAll('input[name="pm-msrc"]').forEach(function (r) {
    r.addEventListener("change", function (e) { setEditMateriSource(e.target.value); });
  });

  function showToast(msg) {
    var t = el("pm-toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 5500);
  }

  el("pm-usia-sel").addEventListener("change", function (e) {
    var isCustom = e.target.value === "custom";
    el("pm-usia-cus").hidden = !isCustom;
  });

  el("pm-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () { el("pm-html").value = String(r.result || ""); };
    r.readAsText(f, "UTF-8");
  });

  el("pm-pdf-file").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) { editPdfBase64 = ""; return; }
    if (f.size > 3 * 1024 * 1024) {
      el("pm-pdf-note").textContent = "Ukuran PDF terlalu besar (maks 3 MB).";
      editPdfBase64 = "";
      return;
    }
    el("pm-pdf-note").textContent = "PDF baru siap diunggah: " + f.name;
    var r = new FileReader();
    r.onload = function () { editPdfBase64 = String(r.result || ""); };
    r.readAsDataURL(f);
  });

  el("pm-edit-cancel").addEventListener("click", function () { el("pm-edit-wrap").hidden = true; });
  el("pm-del-cancel").addEventListener("click", function () { el("pm-del-wrap").hidden = true; });

  el("pm-del-confirm").addEventListener("input", function (e) {
    var target = state.item ? state.item.slug : "";
    el("pm-del-go").disabled = e.target.value.trim() !== target;
  });

  el("pm-edit-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    el("pm-edit-err").hidden = true;
    var usia = el("pm-usia-sel").value === "custom" ? el("pm-usia-cus").value.trim() : el("pm-usia-sel").value;
    var komponen = el("pm-komp").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    var btn = el("pm-edit-save");
    btn.disabled = true;
    btn.textContent = "Menyimpan…";

    try {
      var res = await fetch("/api/admin-update-misi", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: el("pm-slug").value,
          tipe: state.tipe,
          judul: el("pm-judul").value.trim(),
          misi: el("pm-misi").value.trim(),
          usia: usia,
          komponen: komponen,
          flashcard: el("pm-fc").checked,
          quiz: el("pm-qz").checked,
          materi: el("pm-mt").checked,
          html: state.tipe === "materi" ? "" : el("pm-html").value,
          sourceType: state.tipe === "materi" ? editMateriSource : undefined,
          pdfBase64: state.tipe === "materi" && editMateriSource === "upload" ? editPdfBase64 : "",
          gdriveUrl: state.tipe === "materi" && editMateriSource === "gdrive" ? el("pm-gdrive-url").value.trim() : ""
        })
      });
      if (res.status === 401) return location.replace("/");
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        el("pm-edit-err").textContent = data.error || "Gagal menyimpan perubahan.";
        el("pm-edit-err").hidden = false;
        return;
      }
      el("pm-edit-wrap").hidden = true;
      showToast("Perubahan disimpan ke GitHub. Vercel sedang redeploy (±30–60 detik).");
      if (typeof state.onDone === "function") state.onDone("update", data);
    } catch {
      el("pm-edit-err").textContent = "Tidak bisa terhubung ke server.";
      el("pm-edit-err").hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Simpan Perubahan";
    }
  });

  el("pm-del-go").addEventListener("click", async function () {
    if (!state.item) return;
    el("pm-del-err").hidden = true;
    var modeEl = document.querySelector('input[name="pm-del-mode"]:checked');
    var mode = modeEl ? modeEl.value : "module";
    var btn = el("pm-del-go");
    btn.disabled = true;
    btn.textContent = "Menghapus…";

    try {
      var res = await fetch("/api/admin-delete-misi", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: state.item.slug,
          tipe: state.tipe,
          mode: mode
        })
      });
      if (res.status === 401) return location.replace("/");
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.ok) {
        el("pm-del-err").textContent = data.error || "Gagal menghapus misi.";
        el("pm-del-err").hidden = false;
        return;
      }
      el("pm-del-wrap").hidden = true;
      showToast("Berhasil dihapus dari GitHub. Vercel sedang redeploy (±30–60 detik).");
      if (typeof state.onDone === "function") state.onDone("delete", data);
    } catch {
      el("pm-del-err").textContent = "Tidak bisa terhubung ke server.";
      el("pm-del-err").hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = "Hapus Permanen";
    }
  });

  window.PLEGO_CARD_CRUD = {
    openEdit: function (item, tipe, onDone) {
      state = { tipe: tipe, item: item, onDone: onDone };
      el("pm-slug").value = item.slug || "";
      el("pm-judul").value = item.judul || "";
      el("pm-misi").value = item.misi || "";
      el("pm-misi").required = tipe !== "materi";
      el("pm-misi-wrap").hidden = tipe === "materi";
      el("pm-usia-wrap").hidden = tipe === "materi";
      var presets = ["5-7 tahun", "5-8 tahun", "6-8 tahun"];
      if (presets.indexOf(item.usia) !== -1) {
        el("pm-usia-sel").value = item.usia;
        el("pm-usia-cus").hidden = true;
      } else {
        el("pm-usia-sel").value = "custom";
        el("pm-usia-cus").hidden = false;
        el("pm-usia-cus").value = item.usia || "";
      }
      el("pm-komp").value = (item.komponen || []).join(", ");
      el("pm-komp").required = tipe !== "materi";
      el("pm-komp-lbl").textContent = tipe === "materi" ? "Alat / Tools / Software (opsional, pisah koma)" : "Komponen (pisah koma)";
      el("pm-komp").placeholder = tipe === "materi" ? "Roblox Studio, Luau, Scratch" : "Conduct, Motor DC, LED";
      el("pm-fc").checked = Boolean(item.flashcard);
      el("pm-qz").checked = Boolean(item.quiz);
      el("pm-mt").checked = Boolean(item.materi);
      el("pm-html-wrap").hidden = tipe === "materi";
      el("pm-pdf-wrap").hidden = tipe !== "materi";
      el("pm-file").value = "";
      el("pm-html").value = "";
      el("pm-pdf-file").value = "";
      el("pm-gdrive-url").value = "";
      editPdfBase64 = "";
      var initSrc = item.materiSource === "gdrive" ? "gdrive" : "upload";
      var radio = document.querySelector('input[name="pm-msrc"][value="' + initSrc + '"]');
      if (radio) radio.checked = true;
      setEditMateriSource(initSrc);
      el("pm-pdf-note").textContent = "Kosongkan jika tidak ingin mengubah file PDF yang sudah ada.";
      el("pm-edit-err").hidden = true;
      el("pm-edit-wrap").hidden = false;
    },
    openDelete: function (item, tipe, onDone) {
      state = { tipe: tipe, item: item, onDone: onDone };
      el("pm-del-sub").textContent = (item.judul || "") + " (" + (item.slug || "") + ")";
      el("pm-del-mod-name").textContent = tipe;
      el("pm-del-slug-lbl").textContent = item.slug || "";
      el("pm-del-confirm").value = "";
      el("pm-del-confirm").placeholder = item.slug || "Ketik slug di sini...";
      el("pm-del-go").disabled = true;
      el("pm-del-err").hidden = true;
      var firstRadio = document.querySelector('input[name="pm-del-mode"][value="module"]');
      if (firstRadio) firstRadio.checked = true;
      el("pm-del-wrap").hidden = false;
    }
  };
})();
