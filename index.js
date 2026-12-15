const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;
const JIKAN_BASE = "https://api.jikan.moe/v4";

// Разрешаем запросы с любого origin (на случай клиентских запросов/тестов)
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  next();
});

// Health-check, чтобы можно было пинговать и будить Render
app.get("/health", (req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// Проксируем только нужный путь — чтобы не превратить сервис в открытый прокси
app.get("/v4/anime", async (req, res) => {
  const qs = new URLSearchParams(req.query).toString();
  const target = `${JIKAN_BASE}/anime${qs ? `?${qs}` : ""}`;

  try {
    const upstream = await fetch(target, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    });

    const text = await upstream.text();

    res.status(upstream.status);
    res.setHeader(
      "Content-Type",
      upstream.headers.get("content-type") || "application/json"
    );
    // Кэшируем на CDN/браузере на 10 минут
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=600");
    res.send(text);
  } catch (e) {
    console.error("[jikan-proxy] upstream error:", {
      target,
      message: e instanceof Error ? e.message : String(e),
      cause: e?.cause?.message,
      code: e?.cause?.code,
    });

    res.status(502).json({
      error: "upstream_fetch_failed",
      message: e instanceof Error ? e.message : String(e),
      cause: e?.cause?.message ?? null,
    });
  }
});

app.listen(PORT, () => {
  console.log(`jikan-proxy listening on port ${PORT}`);
});