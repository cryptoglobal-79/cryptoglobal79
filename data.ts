/*
 * AERODYNAMICS · market data for practice and backtests.
 * Candles, funding rates and open interest come from Hyperliquid's public API.
 */
import type { Candle, Snapshot } from "./racer.js";

export async function candles(
  asset: string,
  interval = "4h",
  days = 60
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

  if (!r.ok) throw new Error(`market data answered ${r.status}`);

  const rows = await r.json() as {
    t: number;
    o: string;
    h: string;
    l: string;
    c: string;
    v: string;
  }[];

  const intervalMs: Record<string, number> = {
    "1m": 60_000,
    "5m": 300_000,
    "15m": 900_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
  };

  const duration = intervalMs[interval] ?? 14_400_000;

  return rows
    .filter(x => x.t + duration <= Date.now())
    .map(x => ({
      t: x.t,
      o: Number(x.o),
      h: Number(x.h),
      l: Number(x.l),
      c: Number(x.c),
      v: Number(x.v),
    }))
    .filter(x =>
      [x.t, x.o, x.h, x.l, x.c, x.v].every(Number.isFinite) &&
      x.c > 0 && x.h >= x.l
    );
}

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

  if (!r.ok) throw new Error(`funding data answered ${r.status}`);

  const rows = await r.json() as { fundingRate: string }[];

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("no funding data returned");
  }

  const value = Number(rows[rows.length - 1].fundingRate);
  if (!Number.isFinite(value)) throw new Error("invalid funding rate");

  return value;
}

export async function openInterest(asset: string): Promise<number> {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
  });

  if (!r.ok) throw new Error(`meta data answered ${r.status}`);

  const payload: unknown = await r.json();

  if (!Array.isArray(payload) || payload.length < 2) {
    throw new Error("invalid metaAndAssetCtxs response");
  }

  const meta = payload[0] as { universe?: unknown } | null;
  const assets = payload[1] as unknown;

  if (!meta || !Array.isArray(meta.universe) || !Array.isArray(assets)) {
    throw new Error("invalid Hyperliquid universe or asset contexts");
  }

  const universe = meta.universe as { name?: string }[];
  const contexts = assets as { openInterest?: string }[];

  const idx = universe.findIndex(u => u.name === asset);
  if (idx < 0 || !contexts[idx]) {
    throw new Error(`asset context missing for ${asset}`);
  }

  const oi = Number(contexts[idx].openInterest);
  if (!Number.isFinite(oi)) throw new Error(`invalid open interest for ${asset}`);

  return oi;
}

export async function snapshot(
  asset: string,
  interval = "4h"
): Promise<Snapshot> {
  const [c, f, oi] = await Promise.all([
    candles(asset, interval, 60),
    fundingRate(asset),
    openInterest(asset),
  ]);

  return {
    asset,
    interval,
    candles: c.slice(-60),
    funding: f,
    openInterest: oi,
  };
}
