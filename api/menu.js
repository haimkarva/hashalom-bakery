const BLOCKED_AVAILABILITY = new Set(["false", "0", "no", "אזל", "אזל להיום"]);

function normalizeAvailable(value) {
  if (typeof value === "boolean") return value;
  const raw = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!raw) return true;
  return !BLOCKED_AVAILABILITY.has(raw);
}

function parseAppsScriptPayload(text) {
  const trimmed = String(text || "").trim();
  const jsonpMatch = trimmed.match(/^[^(]+\(([\s\S]*)\);?\s*$/);
  return JSON.parse(jsonpMatch ? jsonpMatch[1] : trimmed);
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { APPS_SCRIPT_URL, APPS_SCRIPT_TOKEN } = process.env;
  if (!APPS_SCRIPT_URL || !APPS_SCRIPT_TOKEN) {
    return res.status(500).json({
      error: "Missing APPS_SCRIPT_URL or APPS_SCRIPT_TOKEN",
    });
  }

  try {
    const url = new URL(APPS_SCRIPT_URL);
    url.searchParams.set("token", APPS_SCRIPT_TOKEN);
    url.searchParams.set("action", "menu");

    const upstream = await fetch(url.toString(), {
      method: "GET",
      redirect: "follow",
    });

    const rawText = await upstream.text();
    const data = parseAppsScriptPayload(rawText);

    if (!upstream.ok || !data || data.success === false) {
      const status = data && data.code === "UNAUTHORIZED" ? 401 : 502;
      return res.status(status).json({
        error: (data && data.error) || "Failed to load menu",
      });
    }

    const rawProducts = Array.isArray(data.products) ? data.products : [];
    const products = rawProducts.map((p) => ({
      id: p.id,
      name: String(p.name ?? "").trim(),
      category: String(p.category ?? "all").trim() || "all",
      price: Number(p.price) || 0,
      available: normalizeAvailable(p.available),
      tag: String(p.tag ?? "").trim(),
      description: String(p.description ?? "").trim(),
      image: String(p.image ?? "").trim(),
    }));

    const categoryMap = new Map();
    if (Array.isArray(data.categories)) {
      for (const cat of data.categories) {
        if (!cat || cat.id === undefined || cat.id === null) continue;
        const id = String(cat.id).trim();
        if (!id || id === "all") continue;
        categoryMap.set(id, String(cat.label ?? id).trim() || id);
      }
    }

    for (const product of products) {
      if (
        product.category &&
        product.category !== "all" &&
        !categoryMap.has(product.category)
      ) {
        categoryMap.set(product.category, product.category);
      }
    }

    const categories = [
      { id: "all", label: "הכל" },
      ...Array.from(categoryMap.entries()).map(([id, label]) => ({
        id,
        label,
      })),
    ];

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=30, stale-while-revalidate=120",
    );
    return res.status(200).json({
      success: true,
      categories,
      products,
    });
  } catch {
    return res.status(502).json({ error: "Failed to load menu" });
  }
};
