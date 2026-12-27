const crypto = require("crypto");

const COOKIE_NAME = "bakery_admin_session";

function parseCookies(cookieHeader = "") {
  return Object.fromEntries(
    cookieHeader
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.indexOf("=");
        return idx === -1
          ? [part, ""]
          : [part.slice(0, idx), part.slice(idx + 1)];
      }),
  );
}

function isAuthenticated(req, secret) {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes(".")) return false;

  const [payloadB64, sig] = token.split(".");
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    );
    return Boolean(payload && payload.exp && Date.now() < payload.exp);
  } catch {
    return false;
  }
}

module.exports = async (req, res) => {
  const { SESSION_SECRET, APPS_SCRIPT_URL, APPS_SCRIPT_TOKEN } = process.env;
  if (!SESSION_SECRET || !APPS_SCRIPT_URL) {
    return res.status(500).json({ error: "Missing server config" });
  }

  if (!isAuthenticated(req, SESSION_SECRET)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const url = new URL(APPS_SCRIPT_URL);
    if (APPS_SCRIPT_TOKEN) {
      url.searchParams.set("token", APPS_SCRIPT_TOKEN);
    }

    const upstream = await fetch(url.toString(), { method: "GET" });
    const text = await upstream.text();

    // תמיכה בתשובת JSON רגילה או JSONP מ-Apps Script
    const jsonpMatch = text.match(/^[^(]+\(([\s\S]*)\);?\s*$/);
    const jsonPayload = jsonpMatch ? jsonpMatch[1] : text;

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(upstream.ok ? 200 : upstream.status).send(jsonPayload);
  } catch {
    return res
      .status(502)
      .json({ error: "Failed to fetch orders from Apps Script" });
  }
};
