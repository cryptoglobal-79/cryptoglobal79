/*
 * AERODYNAMICS · market data for practice and backtests.
 * Candles, funding rates and open interest come from Hyperliquid's public API (no key needed).
 */
import type { Candle, Snapshot } from "./racer.js";

/**
 * Fetch 1‑minute candles (or any interval) for the given asset.
 * The API returns numbers as strings, we convert them to numbers.
 */
export async function candles(asset: string, interval = "4h", days = 120): Promise<Candle[]> {
  const endTime = Date.now();
  const startTime = endTime - days * 864e5;
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot",
      req: { coin: asset, interval, startTime, endTime },
    }),
  });
  if (!r.ok) throw new Error(`market data answered ${r.status}`);
  const rows = (await r.json()) as { t: number; o: string; h: string; l: string; c: string; v: string }[];
  return rows.map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }));
}

/**
 * Fetch the latest funding rate and open interest for the asset.
 * The "metaAndAssetCtxs" endpoint returns two parallel arrays:
 *   - universe: list of assets (name field)
 *   - assetCtxs: list of objects containing funding, openInterest, etc.
 * We locate the index of the requested asset and return its values.
 */
export async function fundingAndOi(asset: string): Promise<{ funding: number; openInterest: number }> {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
  });
  if (!r.ok) throw new Error(`meta data answered ${r.status}`);
  const [universe, assetCtxs] = (await r.json()) as [
    { name: string }[],
    { funding: string; openInterest: string }[]
  ];
  const idx = universe.findIndex(u => u.name === asset);
  if (idx === -1) throw new Error(`asset ${asset} not found in meta data`);
  const ctx = assetCtxs[idx];
  return { funding: +ctx.funding, openInterest: +ctx.openInterest };
}

/**
 * Build a full snapshot used by the racer: candles plus the most recent funding rate
 * and open interest. The snapshot contains the last 60 candles (or fewer if not enough).
 */
export async function snapshot(asset: string, interval = "4h"): Promise<Snapshot> {
  const candleList = await candles(asset, interval, 20);
  const recentCandles = candleList.slice(-60);
  const { funding, openInterest } = await fundingAndOi(asset);
  return { asset, interval, candles: recentCandles, funding, openInterest };
}
