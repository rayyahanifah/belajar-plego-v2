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

  // 1. Login penuh (tutor/internal)
  const fullAuthExpected = await hmacHex(secret, "plego-ok");
  if (cookies.plego_auth === fullAuthExpected) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  // 2. Halaman indeks wajib login penuh
  if (!missionSlug) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  // 3. Halaman misi spesifik: izinkan jika cookie misi cocok ATAU ?token=... di URL valid untuk misi ini
  const scope = `${section}:${missionSlug}`;
  const expectedSig = await hmacHex(secret, `misi:${scope}`);
  const queryToken = url.searchParams.get("token") || "";

  if (queryToken && queryToken === expectedSig) {
    const cleanUrl = new URL(url.pathname, request.url);
    return new Response(null, {
      status: 302,
      headers: {
        Location: cleanUrl.toString(),
        "Set-Cookie": `plego_misi=${encodeURIComponent(`${scope}.${expectedSig}`)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`
      }
    });
  }

  if (cookies.plego_misi === `${scope}.${expectedSig}`) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  return Response.redirect(new URL("/", request.url), 302);
}