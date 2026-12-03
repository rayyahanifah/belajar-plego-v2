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
        return idx === -1 ? [part, ""] : [part.slice(0, idx), decodeURIComponent(part.slice(idx + 1))];
      })
  );
}

export default async function middleware(request) {
  const secret = process.env.ACCESS_CODE || "";
  if (!secret) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const section = parts[0] || "";
  const missionSlug = parts[1] || "";

  const cookies = getCookies(request);

  // Akses penuh (tutor / internal yang sudah login lewat halaman utama)
  const fullAuthExpected = await hmacHex(secret, "plego-ok");
  if (cookies.plego_auth === fullAuthExpected) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  // Halaman indeks (/flashcard, /quiz, /materi) wajib login penuh
  if (!missionSlug) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  // Halaman misi (/flashcard/<slug>, /quiz/<slug>) hanya boleh dibuka jika cookie misi cocok
  const scope = `${section}:${missionSlug}`;
  const expectedSig = await hmacHex(secret, `misi:${scope}`);
  if (cookies.plego_misi === `${scope}.${expectedSig}`) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  // Jika ganti slash ke misi lain tanpa izin -> balik ke login (/)
  return Response.redirect(new URL("/", request.url), 302);
}