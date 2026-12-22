// Vercel Serverless Function: /api/login
// GET = cek sesi, POST = login dengan kode, DELETE = keluar.
// Kode akses disimpan di Environment Variable ACCESS_CODE (bukan di file publik).
const crypto = require("crypto");

const sign = () => crypto.createHmac("sha256", process.env.ACCESS_CODE || "").update("plego-ok").digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const getCookie = req => {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(/;\s*/)) {
    const idx = part.indexOf("=");
    if (idx !== -1 && part.slice(0, idx).trim() === "plego_auth") {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); } catch { return ""; }
    }
  }
  return "";
};

module.exports = (req, res) => {
  if (!process.env.ACCESS_CODE) return res.status(500).json({ ok: false, error: "ACCESS_CODE belum diatur" });

  if (req.method === "GET") return res.status(200).json({ ok: same(getCookie(req), sign()) });

  if (req.method === "POST") {
    const code = (req.body && req.body.code) || "";
    if (!same(code, process.env.ACCESS_CODE)) return res.status(401).json({ ok: false });
    res.setHeader("Set-Cookie", `plego_auth=${sign()}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800`);
    return res.status(200).json({ ok: true });
  }

  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", "plego_auth=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
    return res.status(200).json({ ok: true });
  }
  res.status(405).end();
};
