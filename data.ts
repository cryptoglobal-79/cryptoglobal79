import type { Candle, Snapshot } from "./racer.js";

const API = "https://api.hyperliquid.xyz/info";
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

async function postInfo<T>(body: unknown): Promise<T> {
  const response = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Hyperliquid API ${response.status}`);
  return await response.json() as T;
}

export async function candles(asset: string, interval = "4h", days = 60): Promise<Candle[]> {
  const endTime = Date.now();
  const raw = await postInfo<Array<{ t: number; o: string; h: string; l: string; c: string; v: string }>>({
    type: "candleSnapshot",
    req: { coin: asset, interval, startTime: endTime - days * 86_400_000, endTime },
  });

  if (!Array.isArray(raw)) throw new Error(`Invalid candle response for ${asset}`);

  const parsed = raw.map((row) => ({
    t: Number(row.t),
    o: Number(row.o),
    h: Number(row.h),
    l: Number(row.l),
    c: Number(row.c),
    v: Number(row.v),
  }));

  // Exclude the still-forming 4H candle.
  const intervalMs = interval === "4h" ? FOUR_HOURS_MS : 0;
  const closed = intervalMs
    ? parsed.filter((bar) => bar.t + intervalMs <= Date.now())
    : parsed;

  return closed.filter((bar) =>
    [bar.t, bar.o, bar.h, bar.l, bar.c, bar.v].every(Number.isFinite) &&
    bar.c > 0 && bar.h >= bar.l
  ).slice(-100);
}

export async function fundingRate(asset: string): Promise<number> {
  const rows = await postInfo<Array<{ fundingRate: string }>>({
    type: "fundingHistory",
    coin: asset,
    startTime: Date.now() - 24 * 60 * 60 * 1000,
  });

  if (!Array.isArray(rows) || rows.length === 0) return 0;

  const value = Number(rows[rows.length - 1].fundingRate);
  return Number.isFinite(value) ? value : 0;
}

export async function openInterest(asset: string): Promise<number> {
  const payload = await postInfo<[
    { universe?: Array<{ name?: string }> },
    Array<{ openInterest?: string }>
  ]>({ type: "metaAndAssetCtxs" });

  const universe = payload?.[0]?.universe;
  const contexts = payload?.[1];

  if (!Array.isArray(universe) || !Array.isArray(contexts)) return 0;

  const index = universe.findIndex((item) => item.name === asset);
  if (index < 0) return 0;

  const value = Number(contexts[index]?.openInterest ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export async function snapshot(asset: string, interval = "4h"): Promise<Snapshot> {
  const [bars, funding, oi] = await Promise.all([
    candles(asset, interval),
    fundingRate(asset),
    openInterest(asset),
  ]);

  return { asset, interval, candles: bars, funding, openInterest: oi };
}
