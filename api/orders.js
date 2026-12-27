module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const webhookUrl = process.env.MAKE_WEBHOOK_URL;
  if (!webhookUrl) {
    return res.status(500).json({ error: "Missing MAKE_WEBHOOK_URL" });
  }

  let payload = req.body;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    !Array.isArray(payload.items) ||
    payload.items.length === 0
  ) {
    return res.status(400).json({ error: "Invalid order payload" });
  }

  try {
    const upstream = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json(parsed || { error: "Webhook error" });
    }

    if (parsed && typeof parsed === "object") {
      return res.status(200).json(parsed);
    }

    // גיבוי למקרה ש-Make מחזיר Accepted טקסטואלי
    return res.status(200).json({ success: true });
  } catch {
    return res.status(502).json({ error: "Failed to reach order webhook" });
  }
};
