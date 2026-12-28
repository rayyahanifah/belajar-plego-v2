// DELETE /api/admin-delete-misi
// Menghapus modul (flashcard/quiz/materi) saja atau seluruh misi dari GitHub & api/misi.js.
const {
  requireTutorEnv,
  githubRequest,
  deleteGithubFile,
  parseMisiBlock,
  upsertMisiEntry,
  removeMisiEntry
} = require("../lib/admin-misi");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "DELETE") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const env = requireTutorEnv(req, res);
  if (!env) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const slug = String(body.slug || "").trim();
  const tipe = String(body.tipe || "").trim();
  const mode = body.mode === "all" ? "all" : "module";

  if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
    return res.status(400).json({ ok: false, error: "Slug misi tidak valid." });
  }
  if (mode === "module" && tipe !== "flashcard" && tipe !== "quiz" && tipe !== "materi") {
    return res.status(400).json({
      ok: false,
      error: "Tipe modul harus flashcard, quiz, atau materi untuk mode hapus modul."
    });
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
    const filesToDelete = [];
    const mods = mode === "all" ? ["flashcard", "quiz", "materi"] : [tipe];
    for (const mod of mods) {
      if (mod === "materi") {
        filesToDelete.push(`materi/${canonicalSlug}/index.pdf`);
      }
      filesToDelete.push(`${mod}/${canonicalSlug}/index.html`);
    }

    const deletedFiles = [];
    for (const filePath of filesToDelete) {
      const delRes = await deleteGithubFile(
        env.apiBase,
        filePath,
        env.githubBranch,
        env.githubToken,
        `chore(misi): delete ${filePath}`
      );
      if (!delRes.ok) {
        return res.status(502).json({ ok: false, error: delRes.error });
      }
      if (delRes.deleted) deletedFiles.push(filePath);
    }

    let nextSource = misiSource;
    let removedEntry = false;

    if (mode === "all") {
      nextSource = removeMisiEntry(misiSource, canonicalSlug).source;
      removedEntry = true;
    } else {
      const nextFlashcard = tipe === "flashcard" ? false : Boolean(existing.flashcard);
      const nextQuiz = tipe === "quiz" ? false : Boolean(existing.quiz);
      const nextMateri = tipe === "materi" ? false : Boolean(existing.materi);

      if (!nextFlashcard && !nextQuiz && !nextMateri) {
        nextSource = removeMisiEntry(misiSource, canonicalSlug).source;
        removedEntry = true;
      } else {
        nextSource = upsertMisiEntry(
          misiSource,
          {
            slug: canonicalSlug,
            judul: existing.judul,
            misi: existing.misi,
            komponen: existing.komponen,
            usia: existing.usia,
            flashcard: nextFlashcard,
            quiz: nextQuiz,
            materi: nextMateri
          },
          tipe
        ).source;
      }
    }

    const putMisiRes = await githubRequest(`${env.apiBase}/${misiPath}`, env.githubToken, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: removedEntry
          ? `chore(misi): remove ${canonicalSlug}`
          : `chore(misi): disable ${tipe} for ${canonicalSlug}`,
        content: Buffer.from(nextSource, "utf8").toString("base64"),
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
      mode,
      removedEntry,
      deletedFiles,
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
