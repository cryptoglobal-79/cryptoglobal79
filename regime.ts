/*
 * PIT STRATEGY · what kind of market is this?
 * The function classifies a market as trending, ranging or volatile.
 * It uses the last 20 candles to compute a simple 20‑period EMA.
 * If the current price is far above or below the EMA (more than 0.5 %) the market is
 * considered trending.  If the recent candles show a high price range (more than
 * 2 % of the current price) the market is considered volatile.  Otherwise it is
 * ranging.
 */
import type { Snapshot } from "./racer.js";

export type Regime = "trending" | "ranging" | "volatile" | "unknown";

/**
 * Simple exponential moving average.
 * @param values array of numbers, newest last
 * @param period number of periods for the EMA
 */
function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

export function regimeOf(snap: Snapshot): Regime {
  const candles = snap.candles;
  if (candles.length < 20) return "unknown";

  const closes = candles.map(c => c.c);
  const lastPrice = closes[closes.length - 1];
  const ema20 = ema(closes.slice(-20), 20);

  // Trending if price is more than 0.5 % away from EMA
  const diffPct = (lastPrice - ema20) / ema20;
  if (Math.abs(diffPct) > 0.005) return "trending";

  // Volatile if recent high‑low range > 2 % of price
  const highs = candles.slice(-20).map(c => c.h);
  const lows = candles.slice(-20).map(c => c.l);
  const rangePct = (Math.max(...highs) - Math.min(...lows)) / lastPrice;
  if (rangePct > 0.02) return "volatile";

  return "ranging";
}
