const crypto = require("crypto");

const COOKIE_NAME = "bakery_admin_session";
const MAX_AGE_SEC = 60 * 60 * 12; // 12 שעות

function signSession(payloadB64, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on("data", (chunk) => {
      if (settled) return;
      raw += chunk;
      if (raw.length > 10_000) {
        fail(new Error("Body too large"));
      }
    });
    req.on("end", () => {
      if (settled) return;
      try {
        settled = true;
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        fail(new Error("Invalid JSON"));
      }
    });
    req.on("error", fail);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { ADMIN_USER, ADMIN_PASSWORD_HASH, SESSION_SECRET } = process.env;
  if (!ADMIN_USER || !ADMIN_PASSWORD_HASH || !SESSION_SECRET) {
    return res.status(500).json({ error: "Missing auth env vars" });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const username = String(body.username || "");
  const password = String(body.password || "");

  const userBuf = Buffer.from(username);
  const expectedUserBuf = Buffer.from(ADMIN_USER);
  const userMatch =
    userBuf.length === expectedUserBuf.length &&
    crypto.timingSafeEqual(userBuf, expectedUserBuf);
  const passMatch = verifyPassword(password, ADMIN_PASSWORD_HASH);

  if (!userMatch || !passMatch) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const payload = { u: ADMIN_USER, exp: Date.now() + MAX_AGE_SEC * 1000 };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signSession(payloadB64, SESSION_SECRET);
  const token = `${payloadB64}.${sig}`;

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_SEC}`,
  );
  return res.status(200).json({ ok: true });
};
