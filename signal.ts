import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = {
  bias: "long" | "short" | "flat";
  strength: number;
  reason: string;
};

function ema(values: number[], period: number): number {
  if (values.length < period) return 0;

  const k = 2 / (period + 1);
  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function calculateRsi(values: number[], period = 14): number {
  if (values.length <= period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];

    if (change > 0) gains += change;
    else losses -= change;
  }

  if (losses === 0) return gains > 0 ? 100 : 50;

  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

export function signal(
  snap: Snapshot,
  regime: Regime
): Signal {
  const candles = snap.candles;

  if (candles.length < 30) {
    return {
      bias: "flat",
      strength: 0,
      reason: "Not enough candles."
    };
  }

  const closes = candles.map(c => c.c);
  const price = closes[closes.length - 1];

  if (!Number.isFinite(price) || price <= 0) {
    return {
      bias: "flat",
      strength: 0,
      reason: "Invalid market price."
    };
  }

  const recent = closes.slice(-40);
  const ema8 = ema(recent, 8);
  const ema21 = ema(recent, 21);
  const rsi = calculateRsi(closes, 14);

  const previousPrice = closes[closes.length - 4];
  const momentum = (price - previousPrice) / previousPrice;
  const trendGap = Math.abs(ema8 - ema21) / price;

  if (
    !Number.isFinite(ema8) ||
    !Number.isFinite(ema21) ||
    !Number.isFinite(rsi) ||
    !Number.isFinite(momentum)
  ) {
    return {
      bias: "flat",
      strength: 0,
      reason: "Invalid indicator data."
    };
  }

  const volatile = regime === "volatile";
  const ranging = regime === "ranging";

  const longRsiMax = volatile ? 72 : 76;
  const shortRsiMin = volatile ? 28 : 24;

  const longTrend =
    ema8 > ema21 &&
    price > ema8 &&
    momentum > 0 &&
    rsi >= (volatile ? 54 : ranging ? 50 : 48) &&
    rsi <= longRsiMax;

  const shortTrend =
    ema8 < ema21 &&
    price < ema8 &&
    momentum < 0 &&
    rsi <= (volatile ? 46 : ranging ? 50 : 52) &&
    rsi >= shortRsiMin;

  const strongEnough = !volatile || trendGap >= 0.0012;

  const strength = Math.min(
    0.90,
    Math.max(
      0.40,
      0.45 + trendGap * 35 + Math.abs(momentum) * 8
    )
  );

  if (longTrend && strongEnough) {
    return {
      bias: "long",
      strength,
      reason:
        `LONG: EMA8 above EMA21, RSI ${rsi.toFixed(1)}, ` +
        `momentum ${(momentum * 100).toFixed(2)}%, regime ${regime}.`
    };
  }

  if (shortTrend && strongEnough) {
    return {
      bias: "short",
      strength,
      reason:
        `SHORT: EMA8 below EMA21, RSI ${rsi.toFixed(1)}, ` +
        `momentum ${(momentum * 100).toFixed(2)}%, regime ${regime}.`
    };
  }

  return {
    bias: "flat",
    strength: 0,
    reason:
      `No confirmed direction. RSI ${rsi.toFixed(1)}, ` +
      `regime ${regime}.`
  };
}
