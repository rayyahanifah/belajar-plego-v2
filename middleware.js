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

  if (!["flashcard", "quiz", "materi"].includes(section)) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  const cookies = getCookies(request);
  const fullAuthExpected = await hmacHex(secret, "plego-ok");
  const isFullAuth = cookies.plego_auth === fullAuthExpected;

  // Halaman indeks (/flashcard, /quiz, /materi) hanya boleh dibuka jika login penuh
  if (!missionSlug) {
    if (isFullAuth) {
      return new Response(null, { headers: { "x-middleware-next": "1" } });
    }
    return Response.redirect(new URL("/", request.url), 302);
  }

  // Validasi format slug agar konsisten dengan api/misi.js
  const cleanSlug = missionSlug.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanSlug || cleanSlug !== missionSlug) {
    return Response.redirect(new URL("/", request.url), 302);
  }

  const scope = `${section}:${cleanSlug}`;
  const expectedSig = await hmacHex(secret, `misi:${scope}`);
  const queryToken = url.searchParams.get("token") || "";

  // Validasi token dari URL (?token=...) lalu pasang cookie misi lewat respons 200
  if (queryToken && queryToken === expectedSig) {
    const cleanUrl = url.pathname;
    const cookieVal = encodeURIComponent(`${scope}.${expectedSig}`);
    return new Response(
      `<!doctype html><html><head><meta charset="utf-8"><script>window.location.replace(${JSON.stringify(cleanUrl)});</script></head><body></body></html>`,
      {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Set-Cookie": `plego_misi=${cookieVal}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`
        }
      }
    );
  }

  // Izinkan jika login penuh atau cookie misi cocok dengan section:cleanSlug saat ini
  if (isFullAuth || cookies.plego_misi === `${scope}.${expectedSig}`) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  // Jika ganti slash ke misi lain tanpa akses yang sesuai -> kembali ke /
  return Response.redirect(new URL("/", request.url), 302);
}