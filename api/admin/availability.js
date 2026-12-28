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

    const upstream = await fetch(url.toString(), {
      method: "GET",
      redirect: "follow",
    });
    const text = await upstream.text();
    const jsonpMatch = text.match(/^[^(]+\(([\s\S]*)\);?\s*$/);
    const data = JSON.parse(jsonpMatch ? jsonpMatch[1] : text);

    if (!upstream.ok || !data || data.success === false) {
      const status = data && data.code === "UNAUTHORIZED" ? 401 : 502;
      return res.status(status).json({
        error: (data && data.error) || "Failed to load availability",
      });
    }

    const blockedValues = new Set(["false", "0", "no", "אזל", "אזל להיום"]);
    const products = (Array.isArray(data.products) ? data.products : []).map(
      (p) => {
        const raw = String(p.available ?? "")
          .trim()
          .toLowerCase();
        return {
          id: p.id,
          name: p.name,
          available: !blockedValues.has(raw),
        };
      },
    );

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=30, stale-while-revalidate=120",
    );
    return res.status(200).json({ products });
  } catch {
    return res.status(502).json({ error: "Failed to load availability" });
  }
};
