const DELIVERY_FEE_ILS = 20;
const MAX_QTY_PER_ITEM = 100;

function reject(res, status, step, error, extra = {}) {
  console.warn("[api/orders] rejected", { status, step, error });
  return res.status(status).json({
    success: false,
    step,
    error,
    ...extra,
  });
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { step: "items_empty", error: "Empty cart" };
  }

  const normalized = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const id = Number(item && item.id);
    const qty = Number(item && item.qty);

    if (!Number.isInteger(id) || id <= 0) {
      return {
        step: "item_id",
        error: `Invalid product id at index ${i}: ${item && item.id}`,
      };
    }
    if (!Number.isInteger(qty) || qty <= 0 || qty > MAX_QTY_PER_ITEM) {
      return { step: "item_qty", error: `Invalid qty for product ${id}` };
    }

    normalized.push({ id, qty });
  }

  return { items: normalized };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return reject(res, 405, "method", "Method not allowed");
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

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return reject(res, 400, "parse_json", "Invalid JSON body");
    }
  }

  if (!body || typeof body !== "object") {
    return reject(res, 400, "payload_type", "Invalid order payload");
  }

  const deliveryMethod =
    body.deliveryMethod === "pickup"
      ? "pickup"
      : body.deliveryMethod === "delivery"
        ? "delivery"
        : null;

  if (!deliveryMethod) {
    return reject(res, 400, "delivery_method", "Invalid deliveryMethod");
  }

  const customerName = String(body.customerName || "").trim();
  const customerPhone = String(body.customerPhone || "").trim();
  const address = String(body.address || "").trim();
  const notes = String(body.notes || "").trim();

  if (
    !customerName ||
    !customerPhone ||
    (deliveryMethod === "delivery" && !address)
  ) {
    return reject(
      res,
      400,
      "customer_fields",
      "Missing required customer details",
    );
  }

  const checked = normalizeItems(body.items);
  if (checked.error) {
    return reject(res, 400, checked.step, checked.error);
  }

  const clientTotal =
    body.clientTotal !== undefined &&
    body.clientTotal !== null &&
    body.clientTotal !== ""
      ? Number(body.clientTotal)
      : undefined;

  const scriptPayload = {
    action: "createOrder",
    token: appsScriptToken,
    orderDate: String(body.orderDate || "").trim(),
    orderNumber: String(body.orderNumber || "").trim(),
    orderTime: String(body.orderTime || "").trim(),
    customerName,
    customerPhone,
    deliveryMethod,
    address: deliveryMethod === "delivery" ? address : "",
    notes,
    items: checked.items,
    itemsJson: JSON.stringify(checked.items),
    clientTotal,
  };

  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(scriptPayload),
      redirect: "follow",
    });

    const text = await upstream.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!upstream.ok || !parsed || parsed.success !== true) {
      if (parsed && parsed.code === "PRICE_MISMATCH") {
        return reject(
          res,
          409,
          "upstream_price_mismatch",
          parsed.error || "Price mismatch",
          parsed,
        );
      }
      if (parsed && parsed.code === "UNAUTHORIZED") {
        return reject(res, 401, "upstream_auth", "Unauthorized upstream token");
      }
      const upstreamError =
        (parsed && typeof parsed.error === "string" && parsed.error.trim()) ||
        "Order creation failed in Apps Script";
      return reject(
        res,
        upstream.ok ? 502 : upstream.status,
        "upstream_failed",
        upstreamError,
      );
    }

    const deliveryFee = deliveryMethod === "delivery" ? DELIVERY_FEE_ILS : 0;

    return res.status(200).json({
      success: true,
      orderNumber: parsed.orderNumber || scriptPayload.orderNumber,
      subtotal: Number.isFinite(Number(parsed.subtotal))
        ? Number(parsed.subtotal)
        : undefined,
      deliveryFee: Number.isFinite(Number(parsed.deliveryFee))
        ? Number(parsed.deliveryFee)
        : deliveryFee,
      total: Number.isFinite(Number(parsed.total))
        ? Number(parsed.total)
        : undefined,
    });
  } catch {
    return reject(res, 502, "upstream_network", "Failed to reach Apps Script");
  }
};
