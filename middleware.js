import { next } from "@vercel/functions";

export const config = {
  matcher: [
    "/flashcard",
    "/flashcard/:path*",
    "/quiz",
    "/quiz/:path*",
    "/materi",
    "/materi/:path*"
  ]
};

const encoder = new TextEncoder();

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function getCookies(req) {
  const raw = req.headers.get("cookie") || "";
  return Object.fromEntries(
    raw
      .split("; ")
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf("=");
        return idx === -1 ? [part, ""] : [part.slice(0, idx), part.slice(idx + 1)];
      })
  );
}

export default async function middleware(request) {
  const secret = process.env.ACCESS_CODE || "";
  if (!secret) return Response.redirect(new URL("/", request.url), 302);

  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean); // contoh: ["flashcard", "Misi-RajaAmpat"]
  const section = parts[0] || "";
  const missionSlug = parts[1] || "";

  const cookies = getCookies(request);

  // 1. Cek apakah sudah login penuh (tutor/internal)
  const fullAuthExpected = await hmacHex(secret, "plego-ok");
  if (cookies.plego_auth === fullAuthExpected) {
    return next();
  }

  // 2. Halaman indeks (/flashcard, /quiz, /materi) wajib login penuh
  if (!missionSlug) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  // 3. Halaman misi spesifik (/flashcard/<slug> atau /quiz/<slug>):
  // cek izin yang terikat ke section + missionSlug tertentu
  const missionScope = `${section}:${missionSlug}`;
  const expectedMissionSig = await hmacHex(secret, `misi:${missionScope}`);
  if (cookies.plego_misi === `${missionScope}.${expectedMissionSig}`) {
    return next();
  }

  // Jika ganti slash ke misi lain atau belum punya izin misi tersebut -> balik ke login
  return Response.redirect(new URL("/", request.url), 302);
}