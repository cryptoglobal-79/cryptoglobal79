/*
 * PIT STRATEGY · classifies the current market environment.
 */
import type { Snapshot } from "./racer.js";

export type Regime = "trending" | "ranging" | "volatile" | "unknown";

function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);
  let result = values[0] ?? 0;

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

export function regimeOf(snap: Snapshot): Regime {
  const candles = snap.candles;
  if (candles.length < 50) return "unknown";

  const closes = candles.map(c => c.c);
  const lastPrice = closes[closes.length - 1];

  if (!Number.isFinite(lastPrice) || lastPrice <= 0) return "unknown";

  const ema20 = ema(closes.slice(-30), 20);
  const ema50 = ema(closes.slice(-50), 50);

  const highs = candles.slice(-20).map(c => c.h);
  const lows = candles.slice(-20).map(c => c.l);

  const rangePct =
    (Math.max(...highs) - Math.min(...lows)) / lastPrice;

  // Avoid taking fresh signals during unusually wide 4H movement.
  if (rangePct > 0.045) return "volatile";

  const diffPct = (lastPrice - ema20) / ema20;
  const trendGap = (ema20 - ema50) / lastPrice;

  if (diffPct > 0.004 && trendGap > 0.0015) return "trending";
  if (diffPct < -0.004 && trendGap < -0.0015) return "trending";

  return "ranging";
}
