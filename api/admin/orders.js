const crypto = require("crypto");

const COOKIE_NAME = "bakery_admin_session";

function reject(res, status, step, error, extra = {}) {
  console.warn("[api/admin/orders] rejected", { status, step, error });
  return res.status(status).json({
    success: false,
    step,
    error,
    ...extra,
  });
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function verifySessionToken(rawToken, secret) {
  if (!rawToken || !secret) return false;
  const dotIdx = rawToken.indexOf(".");
  if (dotIdx === -1) return false;

  const payloadB64 = rawToken.slice(0, dotIdx);
  const sig = rawToken.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return false;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    );
    if (
      payload &&
      typeof payload.exp === "number" &&
      Date.now() > payload.exp
    ) {
      return false;
    }
  } catch {
    return false;
  }

  return true;
}

function isAdminAuthorized(req) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return false;
  const cookies = parseCookies(req.headers && req.headers.cookie);
  return verifySessionToken(cookies[COOKIE_NAME] || "", secret);
}

function parseBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return { error: "Invalid JSON body" };
    }
  }
  if (!body || typeof body !== "object") {
    return { error: "Invalid request body" };
  }
  return { body };
}

async function parseUpstreamJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  if (!isAdminAuthorized(req)) {
    return reject(res, 401, "auth", "Unauthorized");
  }

  const appsScriptUrl = process.env.APPS_SCRIPT_URL;
  const appsScriptToken = process.env.APPS_SCRIPT_TOKEN;

  if (!appsScriptUrl || !appsScriptToken) {
    return reject(
      res,
      500,
      "env",
      "Server configuration missing (APPS_SCRIPT_URL / APPS_SCRIPT_TOKEN)",
    );
  }

  if (req.method === "GET") {
    try {
      const separator = appsScriptUrl.includes("?") ? "&" : "?";
      const url = `${appsScriptUrl}${separator}token=${encodeURIComponent(appsScriptToken)}`;
      const upstream = await fetch(url, {
        method: "GET",
        redirect: "follow",
      });

      const parsed = await parseUpstreamJson(upstream);
      if (!upstream.ok || !parsed || parsed.success === false) {
        const isAuthError = parsed && parsed.code === "UNAUTHORIZED";
        return reject(
          res,
          isAuthError ? 401 : upstream.ok ? 502 : upstream.status,
          isAuthError ? "upstream_auth" : "upstream_failed",
          (parsed && parsed.error) || "Failed to fetch orders from Apps Script",
        );
      }

      return res.status(200).json({
        success: true,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        products: Array.isArray(parsed.products) ? parsed.products : [],
      });
    } catch {
      return reject(
        res,
        502,
        "upstream_network",
        "Failed to reach Apps Script",
      );
    }
  }

  if (req.method === "PATCH") {
    const { body, error } = parseBody(req);
    if (error) {
      return reject(res, 400, "parse_json", error);
    }

    const orderNumber = String(body.orderNumber || "").trim();
    const status = String(body.status || "").trim();
    if (!orderNumber || !status) {
      return reject(res, 400, "validation", "Missing orderNumber or status");
    }

    try {
      const upstream = await fetch(appsScriptUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateOrderStatus",
          token: appsScriptToken,
          orderNumber,
          status,
        }),
        redirect: "follow",
      });

      const parsed = await parseUpstreamJson(upstream);
      if (!upstream.ok || !parsed || parsed.success !== true) {
        return reject(
          res,
          upstream.ok ? 502 : upstream.status,
          "upstream_failed",
          (parsed && parsed.error) || "Failed to update order status",
        );
      }

      return res.status(200).json({ success: true, orderNumber, status });
    } catch {
      return reject(
        res,
        502,
        "upstream_network",
        "Failed to reach Apps Script",
      );
    }
  }

  if (req.method === "POST") {
    const { body, error } = parseBody(req);
    if (error) {
      return reject(res, 400, "parse_json", error);
    }

    const id = body.id;
    const available = body.available;
    if (
      id === undefined ||
      id === null ||
      String(id).trim() === "" ||
      typeof available !== "boolean"
    ) {
      return reject(
        res,
        400,
        "validation",
        "Missing or invalid id / available",
      );
    }

    try {
      const upstream = await fetch(appsScriptUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggleProductAvailability",
          token: appsScriptToken,
          id,
          available,
        }),
        redirect: "follow",
      });

      const parsed = await parseUpstreamJson(upstream);
      if (!upstream.ok || !parsed || parsed.success !== true) {
        const isAuthError = parsed && parsed.code === "UNAUTHORIZED";
        return reject(
          res,
          isAuthError ? 401 : upstream.ok ? 502 : upstream.status,
          isAuthError ? "upstream_auth" : "upstream_failed",
          (parsed && parsed.error) || "Failed to update product availability",
        );
      }

      return res.status(200).json({
        success: true,
        id,
        available:
          typeof parsed.available === "boolean" ? parsed.available : available,
      });
    } catch {
      return reject(
        res,
        502,
        "upstream_network",
        "Failed to reach Apps Script",
      );
    }
  }

  return reject(res, 405, "method", "Method not allowed");
};
