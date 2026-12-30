import type { Snapshot } from "./racer.js";

export type Regime = "trending" | "ranging" | "volatile" | "unknown";

function ema(values: number[], period: number): number {
  if (values.length < period) return 0;

  const k = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function atr(candles: Snapshot["candles"], period = 20): number {
  if (candles.length < period + 1) return 0;

  const trs: number[] = [];

  for (let i = candles.length - period; i < candles.length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    trs.push(
      Math.max(
        current.h - current.l,
        Math.abs(current.h - previous.c),
        Math.abs(current.l - previous.c)
      )
    );
  }

  return trs.reduce((sum, value) => sum + value, 0) / trs.length;
}

export function regimeOf(snap: Snapshot): Regime {
  const candles = snap.candles;

  if (candles.length < 30) return "unknown";

  const closes = candles.map(c => c.c);
  const price = closes[closes.length - 1];

  if (!Number.isFinite(price) || price <= 0) return "unknown";

  const atrValue = atr(candles);
  if (!Number.isFinite(atrValue) || atrValue <= 0) return "unknown";

  const atrPct = atrValue / price;
  const ema8 = ema(closes.slice(-40), 8);
  const ema21 = ema(closes.slice(-40), 21);
  const trendGap = Math.abs(ema8 - ema21) / price;

  if (atrPct >= 0.015) return "volatile";

  if (trendGap < 0.0012 && atrPct < 0.004) {
    return "ranging";
  }

  return "trending";
}
