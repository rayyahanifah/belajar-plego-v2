// Helper autentikasi terpusat (tutor & admin) + penyimpanan override sandi tutor di luar env.
// Mendukung Vercel KV / Upstash Redis REST atau Supabase REST, dengan fallback ke process.env.ACCESS_CODE.
const crypto = require("crypto");

const TUTOR_COOKIE = "plego_auth";
const ADMIN_COOKIE = "plego_admin";
const COOKIE_MAX_AGE = 28800; // 8 jam

// Hash scrypt server-side untuk kode admin default (bukan di frontend JS).
// Dapat di-override lewat env ADMIN_ACCESS_CODE atau ADMIN_ACCESS_CODE_HASH.
const DEFAULT_ADMIN_HASH =
  "scrypt$e9d477312e01befc427980cf7a173469$ee197c052b43d274267c3b83dd753d4ccfe7d7a084c8ef424945842191767fe04ea404ee4fbce2938f72fd9065980ec4908df26ce2db5000ef594a814fa62885";

function getSessionSecret() {
  return process.env.AUTH_SECRET || process.env.SHARE_SECRET || process.env.ACCESS_CODE || "";
}

function signTutor(secret = getSessionSecret()) {
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update("plego-ok").digest("hex");
}

function signAdmin(secret = getSessionSecret()) {
  if (!secret) return "";
  return crypto.createHmac("sha256", secret).update("plego-admin").digest("hex");
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
}

function getCookies(req) {
  const raw = (req && req.headers && req.headers.cookie) || "";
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

function getAuthState(req) {
  const secret = getSessionSecret();
  if (!secret) {
    return { isTutor: false, isAdmin: false, isFullAuth: false, role: null };
  }
  const cookies = getCookies(req);
  const isTutor = Boolean(cookies[TUTOR_COOKIE] && same(cookies[TUTOR_COOKIE], signTutor(secret)));
  const isAdmin = Boolean(cookies[ADMIN_COOKIE] && same(cookies[ADMIN_COOKIE], signAdmin(secret)));
  return {
    isTutor,
    isAdmin,
    isFullAuth: isTutor || isAdmin,
    role: isAdmin ? "admin" : (isTutor ? "tutor" : null)
  };
}

function makeCookieHeader(name, value, maxAge = COOKIE_MAX_AGE) {
  const encoded = value ? encodeURIComponent(value) : "";
  return `${name}=${encoded}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordHash(password, stored) {
  if (typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyAdminCode(code) {
  const input = String(code || "");
  if (!input) return false;
  if (process.env.ADMIN_ACCESS_CODE) {
    return same(input, process.env.ADMIN_ACCESS_CODE);
  }
  if (process.env.ADMIN_ACCESS_CODE_HASH) {
    return verifyPasswordHash(input, process.env.ADMIN_ACCESS_CODE_HASH);
  }
  return verifyPasswordHash(input, DEFAULT_ADMIN_HASH);
}

function getStorageConfig() {
  const kvUrl = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
  const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (kvUrl && kvToken) {
    return {
      provider: "kv",
      url: kvUrl,
      token: kvToken,
      key: process.env.TUTOR_CODE_KEY || "plego:tutor_code_hash"
    };
  }

  const sbUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "";
  if (sbUrl && sbKey) {
    return {
      provider: "supabase",
      url: sbUrl,
      key: sbKey,
      table: process.env.SUPABASE_AUTH_TABLE || "plego_settings",
      settingKey: process.env.TUTOR_CODE_KEY || "tutor_code_hash"
    };
  }

  return null;
}

async function getTutorCodeOverrideHash() {
  const cfg = getStorageConfig();
  if (!cfg) {
    return { configured: false, provider: null, hash: null };
  }

  if (cfg.provider === "kv") {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(["GET", cfg.key])
    });
    if (!res.ok) {
      throw new Error(`Gagal membaca override sandi dari KV/Redis (${res.status})`);
    }
    const data = await res.json();
    const hash = typeof data.result === "string" && data.result.trim() ? data.result.trim() : null;
    return { configured: true, provider: "kv", hash };
  }

  if (cfg.provider === "supabase") {
    const endpoint =
      `${cfg.url}/rest/v1/${encodeURIComponent(cfg.table)}?key=eq.${encodeURIComponent(cfg.settingKey)}&select=value&limit=1`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`
      }
    });
    if (!res.ok) {
      throw new Error(`Gagal membaca override sandi dari Supabase (${res.status})`);
    }
    const rows = await res.json();
    const val = Array.isArray(rows) && rows[0] && typeof rows[0].value === "string"
      ? rows[0].value.trim()
      : "";
    return { configured: true, provider: "supabase", hash: val || null };
  }

  return { configured: false, provider: null, hash: null };
}

async function setTutorCodeOverrideHash(hash) {
  const cfg = getStorageConfig();
  if (!cfg) {
    throw new Error(
      "Penyimpanan override belum dikonfigurasi. Set env KV_REST_API_URL & KV_REST_API_TOKEN (atau UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN, atau SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY)."
    );
  }

  if (cfg.provider === "kv") {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(["SET", cfg.key, hash])
    });
    if (!res.ok) {
      throw new Error(`Gagal menyimpan hash sandi tutor ke KV/Redis (${res.status})`);
    }
    return { provider: "kv" };
  }

  if (cfg.provider === "supabase") {
    const endpoint = `${cfg.url}/rest/v1/${encodeURIComponent(cfg.table)}?on_conflict=key`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify({
        key: cfg.settingKey,
        value: hash,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      throw new Error(`Gagal menyimpan hash sandi tutor ke Supabase (${res.status})`);
    }
    return { provider: "supabase" };
  }

  throw new Error("Provider penyimpanan tidak dikenal");
}

async function verifyTutorCode(code) {
  const input = String(code || "");
  if (!input) return false;

  const override = await getTutorCodeOverrideHash();
  if (override.hash) {
    return verifyPasswordHash(input, override.hash);
  }

  const fallback = process.env.ACCESS_CODE || "";
  if (!fallback) return false;
  return same(input, fallback);
}

module.exports = {
  TUTOR_COOKIE,
  ADMIN_COOKIE,
  getSessionSecret,
  signTutor,
  signAdmin,
  same,
  getCookies,
  getAuthState,
  makeCookieHeader,
  hashPassword,
  verifyPasswordHash,
  verifyAdminCode,
  getStorageConfig,
  getTutorCodeOverrideHash,
  setTutorCodeOverrideHash,
  verifyTutorCode
};
