// GET /api/materi/file?slug=<slug>&token=<hmac>&download=1
// Proxy PDF dari Google Drive secara server-side agar URL drive.google.com tidak terekspos ke klien.
const { Readable } = require("stream");
const { MISI } = require("../misi");
const { signFull, signScope, same, getCookies } = require("../../lib/admin-misi");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const accessCode = process.env.ACCESS_CODE || "";
  const shareSecret = process.env.SHARE_SECRET || "";
  if (!accessCode || !shareSecret) {
    return res.status(500).json({ ok: false, error: "Konfigurasi auth server belum lengkap" });
  }

  const slug = String(req.query.slug || "").trim();
  const token = String(req.query.token || "").trim();
  const isDownload = req.query.download === "1" || req.query.download === "true";

  if (!slug || !/^[a-zA-Z0-9_-]{2,80}$/.test(slug)) {
    return res.status(400).json({ ok: false, error: "Slug materi tidak valid" });
  }

  const cookies = getCookies(req);
  const isFullAuth = same(cookies.plego_auth || "", signFull(accessCode));
  const isTokenAuth = token && same(token, signScope(shareSecret, `materi:${slug}`));

  if (!isFullAuth && !isTokenAuth) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }

  const item = Array.isArray(MISI)
    ? MISI.find(m => m && m.slug === slug && m.materi)
    : null;

  if (!item || item.materiSource !== "gdrive" || !item.gdriveId) {
    return res.status(404).json({ ok: false, error: "Materi Google Drive tidak ditemukan" });
  }

  const driveUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(item.gdriveId)}&export=download&confirm=t`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const upstream = await fetch(driveUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "belajar-plego-proxy" }
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return res.status(502).json({
        ok: false,
        error: `Gagal mengambil PDF dari Google Drive (${upstream.status}).`
      });
    }

    const ctype = (upstream.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/html")) {
      return res.status(502).json({
        ok: false,
        error: "File Google Drive tidak dapat diakses publik. Pastikan izin berbagi diatur ke 'Anyone with the link'."
      });
    }

    const disposition = isDownload ? "attachment" : "inline";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${disposition}; filename="${slug}.pdf"`);
    res.setHeader("X-Content-Type-Options", "nosniff");

    const len = upstream.headers.get("content-length");
    if (len) res.setHeader("Content-Length", len);

    if (upstream.body && typeof Readable.fromWeb === "function") {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(200).send(buf);
    }
  } catch (err) {
    clearTimeout(timer);
    const isTimeout = err && err.name === "AbortError";
    return res.status(504).json({
      ok: false,
      error: isTimeout
        ? "Waktu muat file Google Drive habis (timeout serverless Vercel). File besar (>20 MB) mungkin melebihi batas eksekusi serverless."
        : "Gagal mengunduh file PDF dari Google Drive."
    });
  }
};
