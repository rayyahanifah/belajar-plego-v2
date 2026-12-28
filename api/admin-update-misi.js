// POST /api/admin-update-misi
// Update metadata misi di api/misi.js dan opsional menimpa file HTML atau PDF modulnya.
const {
  requireTutorEnv,
  githubRequest,
  putGithubFile,
  putGithubFileBase64,
  deleteGithubFile,
  parseMisiBlock,
  upsertMisiEntry,
  normalizeKomponen,
  validateHtmlForType,
  validatePdfBase64,
  parseGoogleDriveId,
  buildMateriViewerHtml,
  ensureTutorTools
} = require("../lib/admin-misi");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "POST" && req.method !== "PATCH") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const env = requireTutorEnv(req, res);
  if (!env) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const slug = String(body.slug || "").trim();
  const tipe = String(body.tipe || "").trim();
  const judul = String(body.judul || "").trim();
  const misi = String(body.misi || "").trim();
  const usia = String(body.usia || "").trim();
  const komponen = normalizeKomponen(body.komponen);
  const rawHtml = typeof body.html === "string" ? body.html : "";
  const htmlTrimmed = rawHtml.trim();
  const sourceType = body.sourceType === "gdrive" ? "gdrive" : (body.sourceType === "upload" ? "upload" : "");
  const rawPdf = typeof body.pdfBase64 === "string" ? body.pdfBase64.trim() : "";
  const rawGdrive = typeof body.gdriveUrl === "string" ? body.gdriveUrl.trim() : "";

  if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
    return res.status(400).json({ ok: false, error: "Slug misi tidak valid." });
  }
  if (tipe !== "flashcard" && tipe !== "quiz" && tipe !== "materi") {
    return res.status(400).json({
      ok: false,
      error: "Tipe modul harus flashcard, quiz, atau materi."
    });
  }
  if (!judul) return res.status(400).json({ ok: false, error: "Judul misi wajib diisi." });
  if (tipe !== "materi" && !misi) return res.status(400).json({ ok: false, error: "Label misi wajib diisi." });
  if (tipe !== "materi" && !usia) return res.status(400).json({ ok: false, error: "Usia wajib diisi." });
  if (tipe !== "materi" && komponen.length === 0) {
    return res.status(400).json({ ok: false, error: "Minimal 1 komponen wajib diisi." });
  }

  if (tipe !== "materi" && htmlTrimmed) {
    const htmlErr = validateHtmlForType(htmlTrimmed, tipe);
    if (htmlErr) {
      return res.status(400).json({ ok: false, error: htmlErr });
    }
  }

  if (rawPdf && rawGdrive) {
    return res.status(400).json({
      ok: false,
      error: "Sumber file saling eksklusif: tidak boleh mengirim file PDF dan link Google Drive bersamaan."
    });
  }

  let pdfCheck = null;
  let gdriveId = null;
  if (tipe === "materi" && rawPdf) {
    pdfCheck = validatePdfBase64(rawPdf);
    if (pdfCheck.error) {
      return res.status(400).json({ ok: false, error: pdfCheck.error });
    }
  }
  if (tipe === "materi" && rawGdrive) {
    gdriveId = parseGoogleDriveId(rawGdrive);
    if (!gdriveId) {
      return res.status(400).json({ ok: false, error: "Link atau ID Google Drive tidak valid." });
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
    const { existingList } = parseMisiBlock(misiSource);
    const existing = existingList.find(
      m => m && typeof m.slug === "string" && m.slug.toLowerCase() === slug.toLowerCase()
    );
    if (!existing) {
      return res.status(404).json({
        ok: false,
        error: `Misi dengan slug "${slug}" tidak ditemukan di api/misi.js.`
      });
    }

    const canonicalSlug = existing.slug;
    const flashcardFlag =
      typeof body.flashcard === "boolean" ? body.flashcard : Boolean(existing.flashcard);
    const quizFlag =
      typeof body.quiz === "boolean" ? body.quiz : Boolean(existing.quiz);
    const materiFlag =
      typeof body.materi === "boolean" ? body.materi : Boolean(existing.materi);

    let fileUpdated = false;
    let nextMateriSource = existing.materiSource || "upload";
    let nextGdriveId = existing.gdriveId || "";

    if (tipe === "materi" && (sourceType === "gdrive" || gdriveId)) {
      if (!gdriveId) {
        return res.status(400).json({ ok: false, error: "Link atau ID Google Drive wajib diisi saat memilih sumber Google Drive." });
      }
      nextMateriSource = "gdrive";
      nextGdriveId = gdriveId;
      await deleteGithubFile(
        env.apiBase,
        `materi/${canonicalSlug}/index.pdf`,
        env.githubBranch,
        env.githubToken,
        `chore(materi): switch ${canonicalSlug} to gdrive`
      );
      const viewerCommit = await putGithubFile(
        env.apiBase,
        `materi/${canonicalSlug}/index.html`,
        env.githubBranch,
        env.githubToken,
        buildMateriViewerHtml({ slug: canonicalSlug, judul, misi, usia, materiSource: "gdrive" }),
        `feat(materi): update viewer ${canonicalSlug}`
      );
      if (!viewerCommit.ok) {
        return res.status(502).json({ ok: false, error: viewerCommit.error });
      }
      fileUpdated = true;
    } else if (tipe === "materi" && pdfCheck) {
      nextMateriSource = "upload";
      nextGdriveId = "";
      const pdfCommit = await putGithubFileBase64(
        env.apiBase,
        `materi/${canonicalSlug}/index.pdf`,
        env.githubBranch,
        env.githubToken,
        pdfCheck.cleanBase64,
        `feat(materi): update PDF ${canonicalSlug}`
      );
      if (!pdfCommit.ok) {
        return res.status(502).json({ ok: false, error: pdfCommit.error });
      }
      const viewerCommit = await putGithubFile(
        env.apiBase,
        `materi/${canonicalSlug}/index.html`,
        env.githubBranch,
        env.githubToken,
        buildMateriViewerHtml({ slug: canonicalSlug, judul, misi, usia, materiSource: "upload" }),
        `feat(materi): update viewer ${canonicalSlug}`
      );
      if (!viewerCommit.ok) {
        return res.status(502).json({ ok: false, error: viewerCommit.error });
      }
      fileUpdated = true;
    } else if (tipe !== "materi" && htmlTrimmed) {
      const targetPath = `${tipe}/${canonicalSlug}/index.html`;
      const htmlCommit = await putGithubFile(
        env.apiBase,
        targetPath,
        env.githubBranch,
        env.githubToken,
        ensureTutorTools(htmlTrimmed),
        `feat(${tipe}): update ${canonicalSlug}`
      );
      if (!htmlCommit.ok) {
        return res.status(502).json({ ok: false, error: htmlCommit.error });
      }
      fileUpdated = true;
    }

    const upserted = upsertMisiEntry(
      misiSource,
      {
        slug: canonicalSlug,
        judul,
        misi,
        komponen,
        usia,
        flashcard: flashcardFlag,
        quiz: quizFlag,
        materi: materiFlag,
        materiSource: materiFlag ? nextMateriSource : undefined,
        gdriveId: materiFlag && nextMateriSource === "gdrive" ? nextGdriveId : ""
      },
      tipe
    );

    const putMisiRes = await githubRequest(`${env.apiBase}/${misiPath}`, env.githubToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `feat(misi): update ${canonicalSlug}`,
        content: Buffer.from(upserted.source, "utf8").toString("base64"),
        sha: misiRes.data.sha,
        branch: env.githubBranch
      })
    });

    if (!putMisiRes.ok) {
      return res.status(502).json({
        ok: false,
        error: `Gagal update ${misiPath} (${putMisiRes.status}): ${(putMisiRes.data && putMisiRes.data.message) || "Unknown error"}`
      });
    }

    return res.status(200).json({
      ok: true,
      slug: canonicalSlug,
      htmlUpdated: fileUpdated,
      entry: upserted.entry,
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
