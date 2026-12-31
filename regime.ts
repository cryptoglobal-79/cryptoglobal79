import type { Snapshot } from "./racer.js";

export type Regime = "trend-up" | "trend-down" | "range" | "high-volatility" | "unknown";

function ema(values: number[], period: number): number {
  if (values.length === 0) return 0;

  const alpha = 2 / (period + 1);
  let value = values[0];

  for (let i = 1; i < values.length; i++) {
    value = alpha * values[i] + (1 - alpha) * value;
  }

  return value;
}

export function atr(candles: Snapshot["candles"], period = 14): number {
  if (candles.length < period + 1) return 0;

  let total = 0;

  for (let i = candles.length - period; i < candles.length; i++) {
    const current = candles[i];
    const previousClose = candles[i - 1].c;

    total += Math.max(
      current.h - current.l,
      Math.abs(current.h - previousClose),
      Math.abs(current.l - previousClose)
    );
  }

  return total / period;
}

export function regimeOf(snapshot: Snapshot): Regime {
  const bars = snapshot.candles;

  if (bars.length < 55) return "unknown";

  const closes = bars.map((bar) => bar.c);
  const price = closes[closes.length - 1];

  const fast = ema(closes.slice(-35), 20);
  const slow = ema(closes.slice(-55), 50);
  const volatility = atr(bars, 14) / price;

  if (!Number.isFinite(volatility) || price <= 0) return "unknown";
  if (volatility > 0.035) return "high-volatility";

  const separation = (fast - slow) / price;

  if (separation > 0.0025 && price > fast) return "trend-up";
  if (separation < -0.0025 && price < fast) return "trend-down";

  return "range";
}
