// Vercel Serverless Function: /api/admin-tutor-code
// Khusus session admin (cookie plego_admin).
// GET  = cek status penyimpanan override (tanpa pernah mengembalikan sandi/hash aktif).
// POST = simpan hash sandi tutor baru ke penyimpanan override (tanpa commit/redeploy GitHub).
const {
  getAuthState,
  hashPassword,
  verifyAdminCode,
  getTutorCodeOverrideHash,
  setTutorCodeOverrideHash
} = require("../lib/auth");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");

  const auth = getAuthState(req);
  if (!auth.isAdmin) {
    const status = auth.isTutor ? 403 : 401;
    return res.status(status).json({
      ok: false,
      error: auth.isTutor ? "Khusus sesi admin" : "Unauthorized"
    });
  }

  if (req.method === "GET") {
    try {
      const status = await getTutorCodeOverrideHash();
      const overrideActive = Boolean(status.hash);
      return res.status(200).json({
        ok: true,
        storageConfigured: status.configured,
        storageProvider: status.provider,
        overrideActive,
        source: overrideActive ? "override" : "env",
        fallbackConfigured: Boolean(process.env.ACCESS_CODE)
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: (err && err.message) || "Gagal memeriksa status penyimpanan sandi tutor"
      });
    }
  }

  if (req.method === "POST") {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const newCode = typeof body.newCode === "string" ? body.newCode : "";
    const confirmCode = typeof body.confirmCode === "string" ? body.confirmCode : "";

    if (newCode.length < 6 || newCode.length > 128) {
      return res.status(400).json({
        ok: false,
        error: "Kode akses tutor baru harus terdiri dari 6–128 karakter."
      });
    }

    if (newCode !== confirmCode) {
      return res.status(400).json({
        ok: false,
        error: "Konfirmasi kode akses tutor tidak cocok."
      });
    }

    if (verifyAdminCode(newCode)) {
      return res.status(400).json({
        ok: false,
        error: "Kode akses tutor tidak boleh sama dengan kode admin."
      });
    }

    try {
      const hash = hashPassword(newCode);
      const saved = await setTutorCodeOverrideHash(hash);
      return res.status(200).json({
        ok: true,
        overrideActive: true,
        source: "override",
        storageProvider: saved.provider
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: (err && err.message) || "Gagal menyimpan kode akses tutor baru"
      });
    }
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
};
