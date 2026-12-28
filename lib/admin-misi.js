// Helper bersama untuk /api/admin-add-flashcard, /api/admin-add-quiz, /api/admin-add-materi,
// /api/admin-update-misi, dan /api/admin-delete-misi.
// Mengelola autentikasi tutor, validasi, upsert/update/delete entry api/misi.js (anti-duplikat),
// serta operasi GitHub Contents API.
const crypto = require("crypto");
const vm = require("vm");

const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB (aman untuk batas payload 4.5 MB Vercel setelah base64)

const signFull = secret =>
  crypto.createHmac("sha256", secret).update("plego-ok").digest("hex");

const signScope = (secret, scope) =>
  crypto.createHmac("sha256", secret).update(`misi:${scope}`).digest("hex");

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
}

function getCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(
    raw
      .split(/;\s*/)
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf("=");
        return idx === -1
          ? [part.trim(), ""]
          : [part.slice(0, idx).trim(), safeDecode(part.slice(idx + 1).trim())];
      })
  );
}

function normalizeKomponen(input) {
  if (Array.isArray(input)) {
    return input.map(v => String(v).trim()).filter(Boolean);
  }
  if (typeof input === "string") {
    return input
      .split(",")
      .map(v => v.trim())
      .filter(Boolean);
  }
  return [];
}

function parseRepo(repoStr) {
  const parts = String(repoStr || "").trim().split("/").filter(Boolean);
  if (parts.length !== 2) return null;
  return { owner: parts[0], repo: parts[1] };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function requireTutorEnv(req, res) {
  const accessCode = process.env.ACCESS_CODE || "";
  const shareSecret = process.env.SHARE_SECRET || "";
  const githubToken = process.env.GITHUB_TOKEN || "";
  const githubRepo = process.env.GITHUB_REPO || "rayyahanifah/belajar-plego-v2";
  const githubBranch = process.env.GITHUB_BRANCH || "main";

  if (!accessCode) {
    res.status(500).json({ ok: false, error: "ACCESS_CODE belum diatur" });
    return null;
  }

  const cookies = getCookies(req);
  if (!same(cookies.plego_auth || "", signFull(accessCode))) {
    res.status(401).json({ ok: false, error: "Unauthorized" });
    return null;
  }

  if (!githubToken) {
    res.status(500).json({
      ok: false,
      error: "GITHUB_TOKEN belum diatur di environment variables"
    });
    return null;
  }

  const repoInfo = parseRepo(githubRepo);
  if (!repoInfo) {
    res.status(500).json({
      ok: false,
      error: "Format GITHUB_REPO tidak valid (harus owner/repo)"
    });
    return null;
  }

  return {
    accessCode,
    shareSecret,
    githubToken,
    githubBranch,
    repoInfo,
    apiBase: `https://api.github.com/repos/${repoInfo.owner}/${repoInfo.repo}/contents`
  };
}

async function githubRequest(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "belajar-plego-admin",
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function putGithubFileBase64(apiBase, path, branch, token, contentBase64, message) {
  const existingRes = await githubRequest(
    `${apiBase}/${path}?ref=${encodeURIComponent(branch)}`,
    token
  );
  if (!existingRes.ok && existingRes.status !== 404) {
    return {
      ok: false,
      status: existingRes.status,
      error: `Gagal memeriksa ${path} di GitHub (${existingRes.status}).`
    };
  }
  const existingSha =
    existingRes.ok && existingRes.data ? existingRes.data.sha : undefined;
  const payload = {
    message,
    content: contentBase64,
    branch
  };
  if (existingSha) payload.sha = existingSha;

  const putRes = await githubRequest(`${apiBase}/${path}`, token, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!putRes.ok) {
    return {
      ok: false,
      status: putRes.status,
      error: `Gagal commit ${path} ke GitHub (${putRes.status}): ${(putRes.data && putRes.data.message) || "Unknown error"}`
    };
  }
  return { ok: true, data: putRes.data, updated: Boolean(existingSha) };
}

function putGithubFile(apiBase, path, branch, token, contentUtf8, message) {
  return putGithubFileBase64(
    apiBase,
    path,
    branch,
    token,
    Buffer.from(contentUtf8, "utf8").toString("base64"),
    message
  );
}

async function deleteGithubFile(apiBase, path, branch, token, message) {
  const existingRes = await githubRequest(
    `${apiBase}/${path}?ref=${encodeURIComponent(branch)}`,
    token
  );
  if (existingRes.status === 404) {
    return { ok: true, deleted: false, notFound: true };
  }
  if (!existingRes.ok || !existingRes.data || !existingRes.data.sha) {
    return {
      ok: false,
      status: existingRes.status,
      error: `Gagal memeriksa ${path} di GitHub (${existingRes.status}).`
    };
  }

  const delRes = await githubRequest(`${apiBase}/${path}`, token, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      sha: existingRes.data.sha,
      branch
    })
  });
  if (!delRes.ok) {
    return {
      ok: false,
      status: delRes.status,
      error: `Gagal menghapus ${path} di GitHub (${delRes.status}): ${(delRes.data && delRes.data.message) || "Unknown error"}`
    };
  }
  return { ok: true, deleted: true, data: delRes.data };
}

function formatMisiEntry(obj) {
  let extra = "";
  if (obj.materi && obj.materiSource) {
    extra += `, materiSource: ${JSON.stringify(obj.materiSource)}`;
  }
  if (obj.materi && obj.materiSource === "gdrive" && obj.gdriveId) {
    extra += `, gdriveId: ${JSON.stringify(obj.gdriveId)}`;
  }
  return (
    `  { slug: ${JSON.stringify(obj.slug)}, ` +
    `judul: ${JSON.stringify(obj.judul)}, ` +
    `misi: ${JSON.stringify(obj.misi)}, ` +
    `komponen: ${JSON.stringify(obj.komponen)}, ` +
    `usia: ${JSON.stringify(obj.usia)}, ` +
    `flashcard: ${Boolean(obj.flashcard)}, quiz: ${Boolean(obj.quiz)}, materi: ${Boolean(obj.materi)}${extra} }`
  );
}

function parseMisiBlock(misiSource) {
  const startMarker = "const MISI = [";
  const startIdx = misiSource.indexOf(startMarker);
  if (startIdx === -1) {
    throw new Error("Struktur 'const MISI = [' tidak ditemukan di api/misi.js");
  }
  const endIdx = misiSource.indexOf("\n];", startIdx);
  if (endIdx === -1) {
    throw new Error("Penutup array '];' pada MISI tidak ditemukan di api/misi.js");
  }
  const arrayLiteral = misiSource.slice(startIdx + "const MISI = ".length, endIdx + 2);
  const existingList = vm.runInNewContext(`(${arrayLiteral})`, Object.create(null), {
    timeout: 200
  });
  if (!Array.isArray(existingList)) {
    throw new Error("MISI bukan array yang valid");
  }
  return { startIdx, endIdx, existingList };
}

/**
 * Upsert entry ke dalam array `const MISI = [...]` di api/misi.js.
 * - Pencarian slug bersifat case-insensitive agar tidak pernah ada duplikat.
 * - Jika slug sudah ada: update entry tersebut (merge flag flashcard/quiz/materi & metadata).
 * - Jika slug belum ada: tambah 1 entry baru.
 */
function upsertMisiEntry(misiSource, entryObj, type) {
  if (type !== "flashcard" && type !== "quiz" && type !== "materi") {
    throw new Error("Tipe misi tidak valid");
  }

  const { startIdx, endIdx, existingList } = parseMisiBlock(misiSource);
  const targetLower = entryObj.slug.toLowerCase();
  const existing = existingList.find(
    m => m && typeof m.slug === "string" && m.slug.toLowerCase() === targetLower
  );

  if (existing) {
    const canonicalSlug = existing.slug;
    const merged = {
      slug: canonicalSlug,
      judul: entryObj.judul || existing.judul || "",
      misi: entryObj.misi || existing.misi || "",
      komponen:
        entryObj.komponen && entryObj.komponen.length
          ? entryObj.komponen
          : existing.komponen || [],
      usia: entryObj.usia || existing.usia || "",
      flashcard:
        typeof entryObj.flashcard === "boolean"
          ? entryObj.flashcard
          : type === "flashcard"
            ? true
            : Boolean(existing.flashcard),
      quiz:
        typeof entryObj.quiz === "boolean"
          ? entryObj.quiz
          : type === "quiz"
            ? true
            : Boolean(existing.quiz),
      materi:
        typeof entryObj.materi === "boolean"
          ? entryObj.materi
          : type === "materi"
            ? true
            : Boolean(existing.materi),
      materiSource:
        entryObj.materiSource !== undefined
          ? entryObj.materiSource
          : existing.materiSource,
      gdriveId:
        entryObj.gdriveId !== undefined
          ? entryObj.gdriveId
          : existing.gdriveId
    };

    const arrayBody = misiSource.slice(startIdx, endIdx);
    const objRegex = new RegExp(
      `[ \\t]*\\{[^{}]*\\bslug\\s*:\\s*["']${escapeRegex(canonicalSlug)}["'][^{}]*\\}`
    );
    if (!objRegex.test(arrayBody)) {
      throw new Error(`Entry untuk slug "${canonicalSlug}" tidak dapat di-update di api/misi.js`);
    }

    const updatedBody = arrayBody.replace(objRegex, formatMisiEntry(merged));
    return {
      source: misiSource.slice(0, startIdx) + updatedBody + misiSource.slice(endIdx),
      canonicalSlug,
      entry: merged,
      action: "updated"
    };
  }

  const created = {
    slug: entryObj.slug,
    judul: entryObj.judul,
    misi: entryObj.misi,
    komponen: entryObj.komponen || [],
    usia: entryObj.usia,
    flashcard: type === "flashcard",
    quiz: type === "quiz",
    materi: type === "materi",
    materiSource: entryObj.materiSource,
    gdriveId: entryObj.gdriveId
  };

  const beforeEnd = misiSource.slice(0, endIdx);
  const afterEnd = misiSource.slice(endIdx);
  const trimmedBefore = beforeEnd.replace(/\s+$/, "");
  const needsComma =
    !trimmedBefore.endsWith("[") && !trimmedBefore.endsWith(",");
  const prefix = needsComma ? `${trimmedBefore},` : trimmedBefore;

  return {
    source: `${prefix}\n${formatMisiEntry(created)},${afterEnd}`,
    canonicalSlug: entryObj.slug,
    entry: created,
    action: "created"
  };
}

/**
 * Hapus entry berdasarkan slug (case-insensitive) dari `const MISI = [...]` di api/misi.js.
 */
function removeMisiEntry(misiSource, slug) {
  const { startIdx, endIdx, existingList } = parseMisiBlock(misiSource);
  const targetLower = String(slug || "").toLowerCase();
  const existing = existingList.find(
    m => m && typeof m.slug === "string" && m.slug.toLowerCase() === targetLower
  );
  if (!existing) {
    return { source: misiSource, canonicalSlug: slug, removed: false, existing: null };
  }

  const canonicalSlug = existing.slug;
  const arrayBody = misiSource.slice(startIdx, endIdx);
  const lineRegex = new RegExp(
    `\\r?\\n?[ \\t]*\\{[^{}]*\\bslug\\s*:\\s*["']${escapeRegex(canonicalSlug)}["'][^{}]*\\}\\s*,?`
  );
  if (!lineRegex.test(arrayBody)) {
    throw new Error(`Entry untuk slug "${canonicalSlug}" tidak dapat dihapus dari api/misi.js`);
  }

  let updatedBody = arrayBody.replace(lineRegex, "");
  updatedBody = updatedBody.replace(/^const MISI = \[\s*,?/, "const MISI = [");

  return {
    source: misiSource.slice(0, startIdx) + updatedBody + misiSource.slice(endIdx),
    canonicalSlug,
    removed: true,
    existing
  };
}

function ensureTutorTools(html) {
  if (/tutor-tools\.js/i.test(html)) return html;
  if (/<\/body>/i.test(html)) {
    return html.replace(
      /<\/body>/i,
      '<script src="/tutor-tools.js" defer></script>\n</body>'
    );
  }
  return `${html}\n<script src="/tutor-tools.js" defer></script>\n`;
}

function validateHtmlForType(htmlTrimmed, type) {
  if (!htmlTrimmed) {
    return `Kode HTML ${type} tidak boleh kosong.`;
  }
  if (!/<!doctype\s+html>/i.test(htmlTrimmed)) {
    return `HTML tidak valid sebagai ${type} PLEGO (wajib mengandung <!DOCTYPE html>).`;
  }
  if (type === "flashcard" && !/\bDECK\b/.test(htmlTrimmed)) {
    return "HTML tidak valid sebagai flashcard PLEGO (wajib mengandung objek DECK).";
  }
  if (type === "quiz" && (!/\bQ\s*=/.test(htmlTrimmed) || !/\bUI\b/.test(htmlTrimmed))) {
    return "HTML tidak valid sebagai quiz PLEGO (wajib mengandung var Q= dan objek UI).";
  }
  return null;
}

function validatePdfBase64(rawBase64) {
  const clean = String(rawBase64 || "")
    .replace(/^data:application\/pdf;base64,/i, "")
    .replace(/\s+/g, "");
  if (!clean) {
    return { error: "File PDF tidak boleh kosong." };
  }
  const buf = Buffer.from(clean, "base64");
  if (!buf.length) {
    return { error: "File PDF tidak valid." };
  }
  if (buf.length > MAX_PDF_BYTES) {
    return {
      error: `Ukuran file PDF terlalu besar (${(buf.length / (1024 * 1024)).toFixed(2)} MB). Maksimal 3 MB untuk upload via web.`
    };
  }
  if (buf.slice(0, 5).toString("ascii") !== "%PDF-") {
    return { error: "File yang diunggah bukan PDF yang valid (header %PDF- tidak ditemukan)." };
  }
  return { cleanBase64: clean, byteLength: buf.length };
}

function parseGoogleDriveId(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{15,120}$/.test(raw)) return raw;
  try {
    const u = new URL(raw);
    if (!/(\.|^)google\.com$/i.test(u.hostname)) return null;
    const dMatch = u.pathname.match(/\/d\/([a-zA-Z0-9_-]{15,120})/);
    if (dMatch) return dMatch[1];
    const idParam = u.searchParams.get("id");
    if (idParam && /^[a-zA-Z0-9_-]{15,120}$/.test(idParam)) return idParam;
  } catch {
    return null;
  }
  return null;
}

function buildMateriViewerHtml({ slug, judul, misi, usia, materiSource }) {
  const safeTitle = escapeHtml(judul || slug);
  const metaJson = JSON.stringify({
    slug,
    judul,
    misi,
    usia,
    materiSource: materiSource === "gdrive" ? "gdrive" : "upload"
  }).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${safeTitle} · Materi · PLEGO</title>
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
</head>
<body>
<script>window.PLEGO_MATERI=${metaJson};</script>
<script src="/vendor/pdfjs/pdf.min.js" defer></script>
<script src="/materi-viewer.js" defer></script>
</body>
</html>
`;
}

function createAddHandler(type) {
  return async (req, res) => {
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
    const rawHtml = typeof body.html === "string" ? body.html : "";

    if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
      return res.status(400).json({
        ok: false,
        error:
          "Slug tidak valid. Gunakan huruf, angka, tanda hubung (-), atau underscore (_) tanpa spasi (2–80 karakter)."
      });
    }
    if (!judul) return res.status(400).json({ ok: false, error: "Judul misi wajib diisi." });
    if (!misi) return res.status(400).json({ ok: false, error: "Label misi wajib diisi." });
    if (!usia) return res.status(400).json({ ok: false, error: "Usia wajib diisi." });
    if (komponen.length === 0) {
      return res.status(400).json({ ok: false, error: "Minimal 1 komponen wajib diisi." });
    }

    const htmlTrimmed = rawHtml.trim();
    const htmlErr = validateHtmlForType(htmlTrimmed, type);
    if (htmlErr) {
      return res.status(400).json({ ok: false, error: htmlErr });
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
          error: `Gagal membaca ${misiPath} dari GitHub (${misiRes.status}): ${(misiRes.data && misiRes.data.message) || "Unknown error"}`
        });
      }

      const misiSource = Buffer.from(misiRes.data.content, "base64").toString("utf8");
      const upserted = upsertMisiEntry(
        misiSource,
        { slug, judul, misi, komponen, usia },
        type
      );

      const canonicalSlug = upserted.canonicalSlug;
      const targetPath = `${type}/${canonicalSlug}/index.html`;
      const finalHtml = ensureTutorTools(htmlTrimmed);

      const htmlCommit = await putGithubFile(
        env.apiBase,
        targetPath,
        env.githubBranch,
        env.githubToken,
        finalHtml,
        `feat(${type}): add/update ${canonicalSlug}`
      );
      if (!htmlCommit.ok) {
        return res.status(502).json({ ok: false, error: htmlCommit.error });
      }

      const putMisiRes = await githubRequest(`${env.apiBase}/${misiPath}`, env.githubToken, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `feat(misi): ${upserted.action} ${canonicalSlug} (${type})`,
          content: Buffer.from(upserted.source, "utf8").toString("base64"),
          sha: misiRes.data.sha,
          branch: env.githubBranch
        })
      });

      if (!putMisiRes.ok) {
        return res.status(502).json({
          ok: false,
          error: `File ${targetPath} sudah ter-commit, tetapi gagal update ${misiPath} (${putMisiRes.status}): ${(putMisiRes.data && putMisiRes.data.message) || "Unknown error"}`
        });
      }

      const href = env.shareSecret
        ? `/${type}/${canonicalSlug}?token=${signScope(env.shareSecret, `${type}:${canonicalSlug}`)}`
        : `/${type}/${canonicalSlug}`;

      return res.status(200).json({
        ok: true,
        type,
        slug: canonicalSlug,
        action: upserted.action,
        href,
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
}

module.exports = {
  MAX_PDF_BYTES,
  createAddHandler,
  requireTutorEnv,
  githubRequest,
  putGithubFile,
  putGithubFileBase64,
  deleteGithubFile,
  parseMisiBlock,
  upsertMisiEntry,
  removeMisiEntry,
  normalizeKomponen,
  validateHtmlForType,
  validatePdfBase64,
  parseGoogleDriveId,
  buildMateriViewerHtml,
  ensureTutorTools,
  signFull,
  signScope,
  same,
  getCookies
};
