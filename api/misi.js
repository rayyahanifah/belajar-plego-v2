// GET /api/misi?tipe=quiz|flashcard              -> daftar misi + link bertoken (hanya login penuh)
// GET /api/misi?tipe=quiz&slug=Misi-Ambon        -> satu link bertoken untuk dibagikan (hanya login penuh)
// Env: ACCESS_CODE (login tutor) dan SHARE_SECRET (kunci penanda link; acak, panjang, beda dari ACCESS_CODE).
const crypto = require("crypto");
const { getAuthState } = require("../lib/auth");

const MISI = [{ slug: "Misi-Ambon",     judul: "Spice Conveyor",        misi: "Mission Ambon",      komponen: ["Touch Sensor", "Motor DC"],           usia: "5-7 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Banda",     judul: "Submarine Exhaust Fan", misi: "Mission Banda",      komponen: ["IR Sensor", "Motor DC"],              usia: "5-7 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Merauke",   judul: "Patrol Helicopter",     misi: "Mission Merauke",    komponen: ["Push Button", "Motor DC"],            usia: "5-7 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Moratai",   judul: "Dodola Tide Alarm",     misi: "Mission Moratai",    komponen: ["Conductivity Sensor", "Buzzer"],      usia: "5-7 tahun", flashcard: true, quiz: true },
  { slug: "Misi-RajaAmpat", judul: "Treasure Hunter Robot", misi: "Mission Raja Ampat", komponen: ["Conductivity Sensor", "Motor DC"],    usia: "5-7 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Larantuka", judul: "Smart Thread Spinning Machine", misi: "Mission Larantuka", komponen: ["Touch Sensor", "Logic NOT", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Dompu",     judul: "Night Rescue Drone", misi: "Mission Dompu", komponen: ["Light Sensor", "Push Button", "Logic OR" , "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Buton",     judul: "Smart Asphalt Conveyor", misi: "Mission Buton", komponen: ["IR Sensor", "Logic NOT", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Bima",      judul: "Smart Rocket Launch System", misi: "Mission Bima", komponen: ["Push Button", "Logic AND", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Muna",      judul: "Kabori Explorer Car", misi: "Mission Muna", komponen: ["Push Button", "Lock Switch", "Logic AND", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Ruteng",    judul: "Coffee Courier", misi: "Mission Ruteng", komponen: ["Touch Sensor", "Logic AND", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Enggano",   judul: "Smart Rocket Launch System Enggano", misi: "Mission Enggano", komponen: ["Touch Sensor", "Logic AND", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Bangka",    judul: "Dome Dryer Exhaust Fan", misi: "Mission Bangka", komponen: ["Light Sensor", "Logic AND", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Palembang", judul: "Smart Lift Bridge Palembang", misi: "Mission Palembang", komponen: ["Touch Sensor", "Logic AND", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Riau",      judul: "Pacu Jalur Boat", misi: "Mission Riau", komponen: ["Push Button", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Padang",    judul: "Nasi Padang Delivery Bot", misi: "Mission Padang", komponen: ["Robot", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-NusaPenida", judul: "Automated Fisherman’s Lights", misi: "Mission Nusa Penida", komponen: ["Light Sensor"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Wakatobi",  judul: "Footsteps of a Marine Researcher", misi: "Mission Wakatobi", komponen: ["Push Button", "Light Sensor"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Alor", judul: "Seaweed Solar Dryer Dome", misi: "Mission Alor", komponen: ["Light Sensor", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-SulawesiTengah", judul: "Disaster Response Simulation: Alert Signal", misi: "Mission Sulawesi Tengah", komponen: ["LED", "Buzzer", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Maumere",   judul: "Balanced Flight", misi: "Mission Maumere", komponen: ["Tilt Sensor", "LED"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Banjarmasin", judul: "Klotok Boat", misi: "Mission Banjarmasin", komponen: ["Lock Switch", "Motor DC"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Kintamani", judul: "Selivery bot", misi: "Mission Kintamani", komponen: ["Robot Basic"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Biak", judul: "Inventor's Challenge", misi: "Mission Biak", komponen: ["Light Sensor", "Motor DC", "Push Button","LED", "Lock", "Touch Sensor", "Buzzer"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Jayapura", judul: "Youtefa Red Bridge Light", misi: "Mission Jayapura", komponen: ["Light Sensor", "LED", "Logic NOT"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Ternate", judul: "The Fire Tower's Secret Button", misi: "Mission Ternate", komponen: ["Push Button", "LED"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Wamena", judul: "Baliem Valley Inventor's Challenge", misi: "Mission Wamena", komponen: ["Light Sensor", "Motor DC", "Push Button","LED", "Lock", "Touch Sensor", "Buzzer"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Toba", judul: "Sumatra Inventor's Challenge", misi: "Mission Toba", komponen: ["Light Sensor", "Motor DC", "Push Button", "Touch Sensor", "Buzzer", "Splitter"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Yogyakarta", judul: "Automatic fan for the blind", misi: "Mission Yogyakarta", komponen: ["IR Sensor", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-WaeRebo", judul: "Traditional House Alarm", misi: "Mission WaeRebo", komponen: ["Scratch"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Palu", judul: "Earthquake Alarm Detective", misi: "Mission Palu", komponen: ["Push Button", "Buzzer"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Kintamani-Yellow", judul: "Delivery Bot-Lego", misi: "Mission Kintamani-Yellow", komponen: ["Lock", "LED"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Jayapura-Yellow", judul: "Bridge Lights", misi: "Mission Jayapura-Yellow", komponen: ["IR Sensor", "LED"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Bunaken", judul: "Coral Reef Alarm", misi: "Mission Bunaken", komponen: ["Scratch"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Rinjani", judul: "Keeping The Deer Trail", misi: "Mission Rinjani", komponen: ["IR Sensor", "LED"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-NusaPenidaRed", judul: "Automatic Fisherman's Light", misi: "Mission Nusa Penida Red", komponen: ["Light Sensor"], usia: "5-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Bitung", judul: "Mini Crane", misi: "Mission Bitung", komponen: ["Robot Basic"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Sumba", judul: "Fire Alarm", misi: "Mission Sumba", komponen: ["Flame Sensor", "Mainboard", "LED", "Battery Pack"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Kalimantan", judul: "Sei Tabuk Floodgate Barrier", misi: "Mission Kalimantan", komponen: ["Servo Motor", "micro:bit", "Conduct Sensor"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-RinjaniRed", judul: "Maintaining the Deer Trail", misi: "Mission RinjaniRed", komponen: ["micro:bit", "DC Motor", "Kabel konektor"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Bitung-Yellow", judul: "Mini Crane", misi: "Mission Bitung Yellow", komponen: ["Push Button", "Motor DC", "Robot Basic"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Kolaka", judul: "Automatic Nickel Conveyor", misi: "Mission Kolaka", komponen: ["IR Sensor", "Motor DC", "Touch Sensor", "AND"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-NTT", judul: "Disaster Response Simulation: Alert Signal", misi: "Mission NTT", komponen: ["LED", "Buzzer", "Push Button", "Tilt Sensor"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Mandalika", judul: "Delivery Bot", misi: "Mission Mandalika", komponen: ["IR Sensor", "LED", "Push Button", "Motor DC"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-KalimantanSelatan-Yellow", judul: "Sei Tabuk Water Barrier", misi: "Mission KalimantanSelatan-Yellow", komponen: ["Conduct", "Motor DC", "Push Button", "LED"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-MandalikaRed", judul: "Delivery Bot", misi: "Mission MandalikaRed", komponen: ["micro:bit", "Expansion Board", "Ultrasonic Sensor", "Servo", "DC Motor"," Katrol"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Uluwatu", judul: "Golf Picker Bot", misi: "Mission Uluwatu", komponen: ["micro:bit", "Expansion Board", "Grove WiFi 8266 Module", "Sensor Suhu/LDR", "koneksi ke Blynk App"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Sumbawa", judul: "FireFighter Drone", misi: "Mission Sumbawa", komponen: ["micro:bit", "Expansion Board", "Grove WiFi 8266 Module", "Servo/DC Motor", "Blynk Button Widget"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-BiakRed", judul: "Design Your Solution", misi: "Mission BiakRed", komponen: ["micro:bit", "Expansion Board", "Servo/DC Motor/Katrol"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Misi-Waingapu", judul: "Automatic Windows", misi: "Mission Waingapu", komponen: ["micro:bit", "Expansion Board", "Ultrasonic Sensor","LDR","Servo Motor"], usia: "6-8 tahun", flashcard: true, quiz: true },
  { slug: "Roblox-Scripting-Pemula", judul: "Pemrograman untuk Pemula di Roblox", misi: "Mission Roblox-Scripting-Pemula", komponen: ["Roblox Studio"], usia: "", flashcard: false, quiz: false, materi: true, materiSource: "gdrive", gdriveId: "11eHNvrRpXX1yy9fhbz3dTP8m7nVpwcjs" },
  { slug: "materi-tes", judul: "tes", misi: "Mission materi-tes", komponen: ["reds"], usia: "", flashcard: false, quiz: false, materi: true, materiSource: "gdrive", gdriveId: "1FpLazXozpDCDGhVyVyjA74EK1GPPGqG51ZZN1uZL1Zg" },
  { slug: "misi-tes", judul: "tes", misi: "Mission tes", komponen: ["wds"], usia: "6-8 tahun", flashcard: false, quiz: true, materi: false },
  { slug: "misi-tes-flaschad", judul: "tes", misi: "Mission tes-flaschad", komponen: ["sd"], usia: "6-8 tahun", flashcard: true, quiz: false, materi: false },
];

const signFull = secret => crypto.createHmac("sha256", secret).update("plego-ok").digest("hex");
const signScope = (secret, scope) => crypto.createHmac("sha256", secret).update(`misi:${scope}`).digest("hex");

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return ""; }
}

function getCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(
    raw
      .split("; ")
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf("=");
        return idx === -1 ? [part, ""] : [part.slice(0, idx), safeDecode(part.slice(idx + 1))];
      })
  );
}

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const shareSecret = process.env.SHARE_SECRET || "";
  if (!shareSecret) {
    return res.status(500).json({ ok: false, error: "SHARE_SECRET belum diatur" });
  }

  // Semua yang di bawah ini khusus tutor/admin (login penuh)
  if (!getAuthState(req).isFullAuth) {
    return res.status(401).json({ ok: false });
  }

  const tipe = String(req.query.tipe || "");
  const slug = String(req.query.slug || "");
  if (tipe !== "flashcard" && tipe !== "quiz" && tipe !== "materi") {
    return res.status(400).json({ ok: false });
  }

  const link = item => `/${tipe}/${item.slug}?token=${signScope(shareSecret, `${tipe}:${item.slug}`)}`;

  // Satu misi: untuk tombol "Salin link"
  if (slug) {
    const item = MISI.find(m => m.slug === slug && m[tipe]);
    if (!item) return res.status(404).json({ ok: false });
    return res.status(200).json({ ok: true, href: link(item) });
  }

  // Daftar misi
  const misi = MISI.filter(m => m[tipe]).map(m => {
    const token = signScope(shareSecret, `${tipe}:${m.slug}`);
    const isGdrive = m.materiSource === "gdrive" && Boolean(m.gdriveId);
    return {
      slug: m.slug,
      judul: m.judul,
      misi: m.misi,
      komponen: m.komponen,
      usia: m.usia,
      flashcard: Boolean(m.flashcard),
      quiz: Boolean(m.quiz),
      materi: Boolean(m.materi),
      materiSource: m.materi ? (isGdrive ? "gdrive" : "upload") : undefined,
      href: `/${tipe}/${m.slug}?token=${token}`,
      pdfHref: tipe === "materi"
        ? (isGdrive
          ? `/api/materi/file?slug=${encodeURIComponent(m.slug)}&token=${token}`
          : `/materi/${m.slug}/index.pdf?token=${token}`)
        : undefined
    };
  });
  return res.status(200).json({ ok: true, misi });
};

module.exports.MISI = MISI;
