// POST /api/admin-add-materi
// Menambahkan materi PDF dengan sumber file saling eksklusif:
// - sourceType: "upload" -> commit ke materi/<slug>/index.pdf
// - sourceType: "gdrive" -> simpan gdriveId di api/misi.js (disajikan via /api/materi/file)
const {
  requireTutorEnv,
  githubRequest,
  putGithubFile,
  putGithubFileBase64,
  deleteGithubFile,
  upsertMisiEntry,
  normalizeKomponen,
  validatePdfBase64,
  parseGoogleDriveId,
  buildMateriViewerHtml,
  signScope
} = require("../lib/admin-misi");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const env = requireTutorEnv(req, res);
  if (!env) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const slug = String(body.slug || "").trim();
  const judul = String(body.judul || "").trim();
  const misi = String(body.misi || "").trim();
  const usia = String(body.usia || "").trim();
  const komponen = normalizeKomponen(body.komponen);
  const sourceType = String(body.sourceType || "").trim();
  const rawPdf = typeof body.pdfBase64 === "string" ? body.pdfBase64.trim() : "";
  const rawGdrive = typeof body.gdriveUrl === "string" ? body.gdriveUrl.trim() : "";

  if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
    return res.status(400).json({
      ok: false,
      error:
        "Slug tidak valid. Gunakan huruf, angka, tanda hubung (-), atau underscore (_) tanpa spasi (2–80 karakter)."
    });
  }
  if (!judul) return res.status(400).json({ ok: false, error: "Judul materi wajib diisi." });

  if (sourceType !== "upload" && sourceType !== "gdrive") {
    return res.status(400).json({
      ok: false,
      error: "Pilih tepat satu sumber file: Upload File PDF atau Link Google Drive."
    });
  }
  if (rawPdf && rawGdrive) {
    return res.status(400).json({
      ok: false,
      error: "Sumber file saling eksklusif: tidak boleh mengirim file PDF dan link Google Drive bersamaan."
    });
  }

  let pdfCheck = null;
  let gdriveId = null;

  if (sourceType === "upload") {
    if (!rawPdf) {
      return res.status(400).json({ ok: false, error: "File PDF wajib diunggah untuk sumber Upload." });
    }
    pdfCheck = validatePdfBase64(rawPdf);
    if (pdfCheck.error) {
      return res.status(400).json({ ok: false, error: pdfCheck.error });
    }
  } else {
    if (!rawGdrive) {
      return res.status(400).json({ ok: false, error: "Link atau ID Google Drive wajib diisi." });
    }
    gdriveId = parseGoogleDriveId(rawGdrive);
    if (!gdriveId) {
      return res.status(400).json({
        ok: false,
        error: "Link atau ID Google Drive tidak valid. Gunakan URL drive.google.com atau ID file yang valid."
      });
    }
  }

  const misiPath = "api/misi.js";

  try {
    const misiRes = await githubRequest(
      `${env.apiBase}/${misiPath}?ref=${encodeURIComponent(env.githubBranch)}`,
      env.githubToken
    );
    if (!misiRes.ok || !misiRes.data || !misiRes.data.content) {
      return res.status(502).json({
        ok: false,
        error: `Gagal membaca ${misiPath} dari GitHub (${misiRes.status}).`
      });
    }

    const misiSource = Buffer.from(misiRes.data.content, "base64").toString("utf8");
    const upserted = upsertMisiEntry(
      misiSource,
      {
        slug,
        judul,
        misi,
        komponen,
        usia,
        materiSource: sourceType,
        gdriveId: sourceType === "gdrive" ? gdriveId : ""
      },
      "materi"
    );

    const canonicalSlug = upserted.canonicalSlug;
    const pdfPath = `materi/${canonicalSlug}/index.pdf`;
    const htmlPath = `materi/${canonicalSlug}/index.html`;

    if (sourceType === "upload") {
      const pdfCommit = await putGithubFileBase64(
        env.apiBase,
        pdfPath,
        env.githubBranch,
        env.githubToken,
        pdfCheck.cleanBase64,
        `feat(materi): add/update PDF ${canonicalSlug}`
      );
      if (!pdfCommit.ok) {
        return res.status(502).json({ ok: false, error: pdfCommit.error });
      }
    } else {
      // Pastikan tidak ada sisa file upload lama jika beralih ke Google Drive
      const cleanup = await deleteGithubFile(
        env.apiBase,
        pdfPath,
        env.githubBranch,
        env.githubToken,
        `chore(materi): switch ${canonicalSlug} to gdrive`
      );
      if (!cleanup.ok) {
        return res.status(502).json({ ok: false, error: cleanup.error });
      }
    }

    const viewerHtml = buildMateriViewerHtml({
      slug: canonicalSlug,
      judul,
      misi,
      usia,
      materiSource: sourceType
    });
    const htmlCommit = await putGithubFile(
      env.apiBase,
      htmlPath,
      env.githubBranch,
      env.githubToken,
      viewerHtml,
      `feat(materi): add/update viewer ${canonicalSlug}`
    );
    if (!htmlCommit.ok) {
      return res.status(502).json({ ok: false, error: htmlCommit.error });
    }

    const putMisiRes = await githubRequest(`${env.apiBase}/${misiPath}`, env.githubToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `feat(misi): ${upserted.action} ${canonicalSlug} (materi:${sourceType})`,
        content: Buffer.from(upserted.source, "utf8").toString("base64"),
        sha: misiRes.data.sha,
        branch: env.githubBranch
      })
    });

    if (!putMisiRes.ok) {
      return res.status(502).json({
        ok: false,
        error: `Materi sudah ter-commit, tetapi gagal update ${misiPath} (${putMisiRes.status}): ${(putMisiRes.data && putMisiRes.data.message) || "Unknown error"}`
      });
    }

    const token = env.shareSecret
      ? signScope(env.shareSecret, `materi:${canonicalSlug}`)
      : "";
    const href = token
      ? `/materi/${canonicalSlug}?token=${token}`
      : `/materi/${canonicalSlug}`;
    const pdfHref = sourceType === "gdrive"
      ? `/api/materi/file?slug=${encodeURIComponent(canonicalSlug)}${token ? "&token=" + token : ""}`
      : `/materi/${canonicalSlug}/index.pdf${token ? "?token=" + token : ""}`;

    return res.status(200).json({
      ok: true,
      type: "materi",
      sourceType,
      slug: canonicalSlug,
      action: upserted.action,
      href,
      pdfHref,
      commitUrl:
        (putMisiRes.data && putMisiRes.data.commit && putMisiRes.data.commit.html_url) ||
        null
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : "Terjadi kesalahan pada server"
    });
  }
};
