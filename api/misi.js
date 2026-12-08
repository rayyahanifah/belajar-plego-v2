const crypto = require("crypto");

const MISI = [
  {
    slug: "Misi-Ambon",
    judul: "Spice Conveyor",
    misi: "Mission Ambon",
    komponen: ["Touch Sensor", "Motor DC"],
    usia: "5-7 tahun",
    flashcard: true,
    quiz: true
  },
  {
    slug: "Misi-Banda",
    judul: "Submarine Exhaust Fan",
    misi: "Mission Banda",
    komponen: ["IR Sensor", "Motor DC"],
    usia: "5-7 tahun",
    flashcard: true,
    quiz: true
  },
  {
    slug: "Misi-Merauke",
    judul: "Patrol Helicopter",
    misi: "Mission Merauke",
    komponen: ["Push Button", "Motor DC"],
    usia: "5-7 tahun",
    flashcard: true,
    quiz: true
  },
  {
    slug: "Misi-Moratai",
    judul: "Dodola Tide Alarm",
    misi: "Mission Moratai",
    komponen: ["Conductivity Sensor", "Buzzer"],
    usia: "5-7 tahun",
    flashcard: true,
    quiz: true
  },
  {
    slug: "Misi-RajaAmpat",
    judul: "Treasure Hunter Robot",
    misi: "Mission Raja Ampat",
    komponen: ["Conductivity Sensor", "Motor DC"],
    usia: "5-7 tahun",
    flashcard: true,
    quiz: true
  },
];

function signFull(secret) {
  return crypto.createHmac("sha256", secret).update("plego-ok").digest("hex");
}

function signScope(secret, scope) {
  return crypto.createHmac("sha256", secret).update(`misi:${scope}`).digest("hex");
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function getCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(
    raw
      .split("; ")
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf("=");
        return idx === -1 ? [part, ""] : [part.slice(0, idx), decodeURIComponent(part.slice(idx + 1))];
      })
  );
}

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.ACCESS_CODE || "";
  const tipe = String(req.query.tipe || "");
  const slug = String(req.query.slug || "");
  const token = String(req.query.token || "");

  if (!secret) {
    return res.status(500).json({ ok: false, error: "ACCESS_CODE belum diatur" });
  }

  // Validasi otomatis untuk slug misi apa pun (termasuk misi baru) selama format slug valid dan token cocok
  if (slug || token) {
    const cleanSlug = slug.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!["flashcard", "quiz", "materi"].includes(tipe) || !cleanSlug || cleanSlug !== slug) {
      return res.redirect(302, "/");
    }

    const scope = `${tipe}:${cleanSlug}`;
    const expectedToken = signScope(secret, scope);
    if (!same(token, expectedToken)) {
      return res.redirect(302, "/");
    }

    res.setHeader(
      "Set-Cookie",
      `plego_misi=${encodeURIComponent(`${scope}.${expectedToken}`)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`
    );
    return res.redirect(302, `/${tipe}/${cleanSlug}`);
  }

  // Ambil daftar misi untuk halaman /flashcard atau /quiz saat sudah login penuh
  const cookies = getCookies(req);
  if (!same(cookies.plego_auth || "", signFull(secret))) {
    return res.status(401).json({ ok: false });
  }

  if (tipe !== "flashcard" && tipe !== "quiz") {
    return res.status(400).json({ ok: false });
  }

  const misi = MISI.filter(m => m[tipe]).map(({ slug: itemSlug, judul, misi: namaMisi, komponen, usia }) => {
    const scope = `${tipe}:${itemSlug}`;
    const tokenVal = signScope(secret, scope);
    return {
      judul,
      misi: namaMisi,
      komponen,
      usia,
      href: `/${tipe}/${itemSlug}?token=${tokenVal}`
    };
  });

  return res.status(200).json({ ok: true, misi });
};