const crypto = require("crypto");

// Daftar slug misi yang valid (samakan huruf besar-kecilnya dengan nama folder)
const VALID_SLUGS = new Set(["Misi-RajaAmpat", "Misi-Banda"]);

function signScope(secret, scope) {
  return crypto.createHmac("sha256", secret).update(`misi:${scope}`).digest("hex");
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.ACCESS_CODE || "";
  const tipe = String(req.query.tipe || "");
  const slug = String(req.query.slug || "");
  const token = String(req.query.token || "");

  if (!secret || !["flashcard", "quiz", "materi"].includes(tipe) || !VALID_SLUGS.has(slug)) {
    return res.redirect(302, "/");
  }

  const scope = `${tipe}:${slug}`;
  const expectedToken = signScope(secret, scope);

  if (!same(token, expectedToken)) {
    return res.redirect(302, "/");
  }

  // Cookie khusus misi ini saja (tidak berlaku untuk misi lain)
  res.setHeader(
    "Set-Cookie",
    `plego_misi=${encodeURIComponent(`${scope}.${expectedToken}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
  );

  return res.redirect(302, `/${tipe}/${slug}`);
};