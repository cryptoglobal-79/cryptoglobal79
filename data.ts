
/*
 * AERODYNAMICS · market data for practice and backtests.
 * Candles, funding rates and open interest come from Hyperliquid's public API (no key needed).
 */
import type { Candle, Snapshot } from "./racer.js";

/**
 * Fetch 5-minute candles (or any interval) for the given asset.
 */
export async function candles(
  asset: string,
  interval = "4h",
  days = 30
): Promise<Candle[]> {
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

  if (!r.ok) {
    throw new Error(`market data answered ${r.status}`);
  }

  const rows = (await r.json()) as {
    t: number;
    o: string;
    h: string;
    l: string;
    c: string;
    v: string;
  }[];

  return rows.filter(x => interval !== "4h" || x.t + 14400000 <= endTime).map(x => ({
    t: x.t,
    o: +x.o,
    h: +x.h,
    l: +x.l,
    c: +x.c,
    v: +x.v,
  }));
}

/**
 * Fetch the latest funding rate for the asset.
 */
export async function fundingRate(asset: string): Promise<number> {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "fundingHistory",
      coin: asset,
      startTime: Date.now() - 24 * 3600e3,
    }),
  });

  if (!r.ok) {
    throw new Error(`funding data answered ${r.status}`);
  }

  const rows = (await r.json()) as { fundingRate: string }[];

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("no funding data returned");
  }

  return Number(rows[rows.length - 1].fundingRate);
}

/**
 * Fetch current open interest for the asset.
 * Hyperliquid returns [meta, assetCtxs].
 * The market list is inside meta.universe.
 */
export async function openInterest(asset: string): Promise<number> {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "metaAndAssetCtxs",
    }),
  });

  if (!r.ok) {
    throw new Error(`meta data answered ${r.status}`);
  }

  const payload: unknown = await r.json();

  if (!Array.isArray(payload) || payload.length < 2) {
    throw new Error("invalid metaAndAssetCtxs response");
  }

  const meta = payload[0] as {
    universe?: unknown;
  } | null;

  const assets = payload[1] as unknown;

  if (
    !meta ||
    !Array.isArray(meta.universe) ||
    !Array.isArray(assets)
  ) {
    throw new Error("invalid Hyperliquid universe or asset contexts");
  }

  const universe = meta.universe as { name?: string }[];
  const contexts = assets as { openInterest?: string }[];

  const idx = universe.findIndex(u => u.name === asset);

  if (idx < 0) {
    throw new Error(`asset ${asset} not found in universe`);
  }

  if (!contexts[idx]) {
    throw new Error(`asset context missing for ${asset}`);
  }

  const oi = Number(contexts[idx].openInterest);

  if (!Number.isFinite(oi)) {
    throw new Error(`invalid open interest for ${asset}`);
  }

  return oi;
}

/**
 * Build a full snapshot that includes candles, funding rate and open interest.
 */
export async function snapshot(
  asset: string,
  interval = "4h"
): Promise<Snapshot> {
  const [c, f, oi] = await Promise.all([
    candles(asset, interval, 30),
    fundingRate(asset).catch(() => undefined),
    openInterest(asset).catch(() => undefined),
  ]);

  // Keep only the most recent 60 candles for speed.
  const recent = c.slice(-60);
  if (interval === "4h" && (!recent.length || Date.now() - (recent.at(-1)!.t+14400000) >= 14400000)) throw new Error("Stale 4h market candles");

  return {
    asset,
    interval,
    candles: recent,
    funding: f,
    openInterest: oi,
  };
}
