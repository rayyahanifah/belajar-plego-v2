// Vercel Routing Middleware.
// Aturan akses:
//  - /quiz, /flashcard, /materi (halaman daftar)  -> hanya tutor yang login penuh (cookie plego_auth).
//  - /<tipe>/<slug>?token=...                      -> hanya untuk misi <slug> milik <tipe> tersebut.
//    Token dicek di SETIAP request (tanpa cookie), jadi link bisa disalin dari address bar,
//    dan mengganti nama misi / tipe setelah "/" membuat token tidak cocok -> kembali ke "/".
// Env: ACCESS_CODE (login tutor) dan SHARE_SECRET (kunci penanda link, acak & panjang, BEDA dari ACCESS_CODE).
export const config = {
  matcher: [
    "/flashcard",
    "/flashcard/:path*",
    "/quiz",
    "/quiz/:path*",
    "/materi",
    "/materi/:path*",
    "/admin",
    "/admin/:path*"
  ]
};

const encoder = new TextEncoder();
const SECTIONS = ["flashcard", "quiz", "materi", "admin"];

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

// Perbandingan waktu-tetap
function same(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return ""; }
}

function getCookies(req) {
  const raw = req.headers.get("cookie") || "";
  return Object.fromEntries(
    raw
      .split(/;\s*/)
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf("=");
        return idx === -1
          ? [part.trim(), ""]
          : [part.slice(0, idx).trim(), safeDecode(part.slice(idx + 1).trim())];
      })
  );
}

const toHome = request => Response.redirect(new URL("/", request.url), 302);

const allow = () =>
  new Response(null, {
    headers: {
      "x-middleware-next": "1",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow"
    }
  });

export default async function middleware(request) {
  const accessCode = process.env.ACCESS_CODE || "";
  const shareSecret = process.env.SHARE_SECRET || "";
  const sessionSecret = process.env.AUTH_SECRET || shareSecret || accessCode;
  if (!sessionSecret) return toHome(request);

  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const section = parts[0] || "";
  const slug = parts[1] || "";

  if (!SECTIONS.includes(section)) return toHome(request);

  const cookies = getCookies(request);
  const isTutorAuth = Boolean(cookies.plego_auth && same(cookies.plego_auth, await hmacHex(sessionSecret, "plego-ok")));
  const isAdminAuth = Boolean(cookies.plego_admin && same(cookies.plego_admin, await hmacHex(sessionSecret, "plego-admin")));
  const isFullAuth = isTutorAuth || isAdminAuth;

  // Halaman admisi: selalu wajib login penuh (tidak pernah memakai token)
  if (section === "admin") return isFullAuth ? allow() : toHome(request);

  // Halaman daftar: hanya login penuh (tidak membutuhkan SHARE_SECRET)
  if (!slug || slug === "index.html") return isFullAuth ? allow() : toHome(request);

  // Format slug harus sama dengan api/misi.js
  if (!/^[a-zA-Z0-9_-]+$/.test(slug)) return toHome(request);

  // Tutor login penuh boleh membuka semua misi
  if (isFullAuth) return allow();

  // Selain itu wajib ada SHARE_SECRET & token yang cocok persis dengan <tipe>:<slug> ini
  if (!shareSecret) return toHome(request);
  const expected = await hmacHex(shareSecret, `misi:${section}:${slug}`);
  const token = url.searchParams.get("token") || "";
  if (token && same(token, expected)) return allow();

  return toHome(request);
}
