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

  if (losses === 0) return 100;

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

  const ema8 = ema(closes.slice(-40), 8);
  const ema21 = ema(closes.slice(-40), 21);

  const rsi = calculateRsi(closes, 14);

  const previousPrice = closes[closes.length - 4];
  const momentum = price - previousPrice;

  if (
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(ema8) ||
    !Number.isFinite(ema21)
  ) {
    return {
      bias: "flat",
      strength: 0,
      reason: "Invalid market data."
    };
  }

  // LONG: short-term trend is above long-term trend.
  if (
    ema8 > ema21 &&
    price > ema8 &&
    rsi >= 52 &&
    rsi <= 72 &&
    momentum > 0
  ) {
    const strength = Math.min(
      0.85,
      0.55 + Math.abs(ema8 - ema21) / price * 20
    );

    return {
      bias: "long",
      strength,
      reason: "EMA8 above EMA21, RSI " + rsi.toFixed(1) + ", upward momentum. Regime: " + regime + "."
    };
  }

  // SHORT: short-term trend is below long-term trend.
  if (
    ema8 < ema21 &&
    price < ema8 &&
    rsi >= 28 &&
    rsi <= 48 &&
    momentum < 0
  ) {
    const strength = Math.min(
      0.85,
      0.55 + Math.abs(ema21 - ema8) / price * 20
    );

    return {
      bias: "short",
      strength,
      reason: "EMA8 below EMA21, RSI " + rsi.toFixed(1) + ", downward momentum. Regime: " + regime + "."
    };
  }

  return {
    bias: "flat",
    strength: 0,
    reason: "No confirmed trend. RSI " + rsi.toFixed(1) + ", regime " + regime + "."
  };
}
