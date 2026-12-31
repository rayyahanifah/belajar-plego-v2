// Vercel Serverless Function: /api/login
// GET = cek sesi & role, POST = login (admin atau tutor), DELETE = keluar.
const {
  TUTOR_COOKIE,
  ADMIN_COOKIE,
  getSessionSecret,
  signTutor,
  signAdmin,
  getAuthState,
  makeCookieHeader,
  verifyAdminCode,
  verifyTutorCode
} = require("../lib/auth");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const sessionSecret = getSessionSecret();
  if (!sessionSecret) {
    return res.status(500).json({ ok: false, error: "Konfigurasi auth server belum lengkap" });
  }

  if (req.method === "GET") {
    const auth = getAuthState(req);
    return res.status(200).json({ ok: auth.isFullAuth, role: auth.role });
  }

  if (req.method === "POST") {
    const code = (req.body && req.body.code) || "";
    if (typeof code !== "string" || !code) {
      return res.status(401).json({ ok: false });
    }

    if (verifyAdminCode(code)) {
      res.setHeader("Set-Cookie", [
        makeCookieHeader(ADMIN_COOKIE, signAdmin(sessionSecret)),
        makeCookieHeader(TUTOR_COOKIE, "", 0)
      ]);
      return res.status(200).json({ ok: true, role: "admin" });
    }

    try {
      const okTutor = await verifyTutorCode(code);
      if (!okTutor) {
        return res.status(401).json({ ok: false });
      }
      res.setHeader("Set-Cookie", [
        makeCookieHeader(TUTOR_COOKIE, signTutor(sessionSecret)),
        makeCookieHeader(ADMIN_COOKIE, "", 0)
      ]);
      return res.status(200).json({ ok: true, role: "tutor" });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: (err && err.message) || "Gagal memverifikasi kode akses"
      });
    }
  }

  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", [
      makeCookieHeader(TUTOR_COOKIE, "", 0),
      makeCookieHeader(ADMIN_COOKIE, "", 0)
    ]);
    return res.status(200).json({ ok: true });
  }

  return res.status(405).end();
};
