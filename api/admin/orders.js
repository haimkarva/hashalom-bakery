const DELIVERY_FEE_ILS = 20;
const MAX_QTY_PER_ITEM = 100;

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: "Empty cart" };
  }

  const normalized = [];
  for (const item of rawItems) {
    const id = Number(item && item.id);
    const qty = Number(item && item.qty);

    if (!Number.isInteger(id) || id <= 0) {
      return { error: `Invalid product id: ${item && item.id}` };
    }
    if (!Number.isInteger(qty) || qty <= 0 || qty > MAX_QTY_PER_ITEM) {
      return { error: `Invalid qty for product ${id}` };
    }

    normalized.push({ id, qty });
  }

  return { items: normalized };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  const appsScriptUrl = process.env.APPS_SCRIPT_URL;
  const appsScriptToken = process.env.APPS_SCRIPT_TOKEN;

  if (!appsScriptUrl || !appsScriptToken) {
    return res.status(500).json({
      success: false,
      error:
        "Server configuration missing (APPS_SCRIPT_URL / APPS_SCRIPT_TOKEN)",
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res
        .status(400)
        .json({ success: false, error: "Invalid JSON body" });
    }
  }

  if (!body || typeof body !== "object") {
    return res
      .status(400)
      .json({ success: false, error: "Invalid order payload" });
  }

  const deliveryMethod =
    body.deliveryMethod === "pickup"
      ? "pickup"
      : body.deliveryMethod === "delivery"
        ? "delivery"
        : null;

  if (!deliveryMethod) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid deliveryMethod" });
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
    return res
      .status(400)
      .json({ success: false, error: "Missing required customer details" });
  }

  const checked = normalizeItems(body.items);
  if (checked.error) {
    return res.status(400).json({ success: false, error: checked.error });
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
        return res.status(409).json(parsed);
      }
      if (parsed && parsed.code === "UNAUTHORIZED") {
        return res
          .status(401)
          .json({ success: false, error: "Unauthorized upstream token" });
      }
      return res.status(upstream.ok ? 502 : upstream.status).json({
        success: false,
        error:
          (parsed && parsed.error) || "Order creation failed in Apps Script",
      });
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
    return res
      .status(502)
      .json({ success: false, error: "Failed to reach Apps Script" });
  }
};
