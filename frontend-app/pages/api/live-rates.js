let cachedRate = {
  usdToInr: 85.0,
  source: "Baseline Fallback",
  live: false,
  fetchedAtMs: 0,
  marketUpdatedAt: null,
};

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache

async function fetchWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const forceRefresh = req.query.refresh === "1";
  const nowMs = Date.now();

  if (
    !forceRefresh &&
    cachedRate.live &&
    nowMs - cachedRate.fetchedAtMs < CACHE_TTL_MS
  ) {
    return res.status(200).json({
      ok: true,
      ...cachedRate,
      serverTimeIso: new Date(nowMs).toISOString(),
    });
  }

  // Primary Live FX Feed: Open Exchange Rates (No API key needed, supports INR)
  try {
    const data = await fetchWithTimeout("https://open.er-api.com/v6/latest/USD");
    const rate = Number(data?.rates?.INR);
    if (rate && rate > 50 && rate < 150) {
      cachedRate = {
        usdToInr: Number(rate.toFixed(2)),
        source: "Live FX Oracle (ER-API)",
        live: true,
        fetchedAtMs: nowMs,
        marketUpdatedAt: data.time_last_update_utc || new Date(nowMs).toISOString(),
      };
      return res.status(200).json({
        ok: true,
        ...cachedRate,
        serverTimeIso: new Date(nowMs).toISOString(),
      });
    }
  } catch {
    // Try secondary feed
  }

  // Secondary Live FX Feed: Frankfurter (European Central Bank)
  try {
    const data = await fetchWithTimeout(
      "https://api.frankfurter.app/latest?from=USD&to=INR"
    );
    const rate = Number(data?.rates?.INR);
    if (rate && rate > 50 && rate < 150) {
      cachedRate = {
        usdToInr: Number(rate.toFixed(2)),
        source: "Live FX Oracle (ECB Frankfurter)",
        live: true,
        fetchedAtMs: nowMs,
        marketUpdatedAt: data.date || new Date(nowMs).toISOString(),
      };
      return res.status(200).json({
        ok: true,
        ...cachedRate,
        serverTimeIso: new Date(nowMs).toISOString(),
      });
    }
  } catch {
    // Graceful offline fallback
  }

  return res.status(200).json({
    ok: true,
    ...cachedRate,
    live: false,
    source: cachedRate.fetchedAtMs > 0 ? "Cached Last Live Rate" : "Offline Safe Fallback",
    serverTimeIso: new Date(nowMs).toISOString(),
  });
}
