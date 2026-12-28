// POST /api/admin-add-materi
// Mengunggah file PDF ke materi/<slug>/index.pdf, membuat viewer materi/<slug>/index.html,
// dan melakukan upsert entry misi di api/misi.js.
const {
  requireTutorEnv,
  githubRequest,
  putGithubFile,
  putGithubFileBase64,
  upsertMisiEntry,
  normalizeKomponen,
  validatePdfBase64,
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

  if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
    return res.status(400).json({
      ok: false,
      error:
        "Slug tidak valid. Gunakan huruf, angka, tanda hubung (-), atau underscore (_) tanpa spasi (2–80 karakter)."
    });
  }
  if (!judul) return res.status(400).json({ ok: false, error: "Judul materi/misi wajib diisi." });
  if (!misi) return res.status(400).json({ ok: false, error: "Label misi wajib diisi." });
  if (!usia) return res.status(400).json({ ok: false, error: "Usia wajib diisi." });

  const pdfCheck = validatePdfBase64(body.pdfBase64);
  if (pdfCheck.error) {
    return res.status(400).json({ ok: false, error: pdfCheck.error });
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
      { slug, judul, misi, komponen, usia },
      "materi"
    );

    const canonicalSlug = upserted.canonicalSlug;
    const pdfPath = `materi/${canonicalSlug}/index.pdf`;
    const htmlPath = `materi/${canonicalSlug}/index.html`;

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

    const viewerHtml = buildMateriViewerHtml({
      slug: canonicalSlug,
      judul,
      misi,
      usia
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
        message: `feat(misi): ${upserted.action} ${canonicalSlug} (materi)`,
        content: Buffer.from(upserted.source, "utf8").toString("base64"),
        sha: misiRes.data.sha,
        branch: env.githubBranch
      })
    });

    if (!putMisiRes.ok) {
      return res.status(502).json({
        ok: false,
        error: `PDF sudah ter-commit, tetapi gagal update ${misiPath} (${putMisiRes.status}): ${(putMisiRes.data && putMisiRes.data.message) || "Unknown error"}`
      });
    }

    const token = env.shareSecret
      ? signScope(env.shareSecret, `materi:${canonicalSlug}`)
      : "";
    const href = token
      ? `/materi/${canonicalSlug}?token=${token}`
      : `/materi/${canonicalSlug}`;
    const pdfHref = token
      ? `/materi/${canonicalSlug}/index.pdf?token=${token}`
      : `/materi/${canonicalSlug}/index.pdf`;

    return res.status(200).json({
      ok: true,
      type: "materi",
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
