
import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Bias = "long" | "short" | "flat";

export type Signal = {
  bias: Bias;
  reason: string;
};

function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);

  let result = values[0];

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function calculateRSI(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = closes.length - period; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];

    if (change > 0) {
      gains += change;
    } else {
      losses -= change;
    }
  }

  if (gains + losses === 0) return 50;

  return (100 * gains) / (gains + losses);
}

export function signal(
  snap: Snapshot,
  regime: Regime
): Signal {
  const closes = snap.candles.map(c => c.c);

  if (closes.length < 28) {
    return {
      bias: "flat",
      reason: "not enough candle data"
    };
  }

  if (regime !== "trending") {
    return {
      bias: "flat",
      reason: `market regime filter: ${regime}`
    };
  }

  const fast = ema(closes, 8);
  const slow = ema(closes, 21);

  const last = closes[closes.length - 1];
  const previous = closes[closes.length - 4];

  const rsi = calculateRSI(closes);

  const momentum = ((last - previous) / previous) * 100;

  if (
    fast > slow &&
    last > fast &&
    rsi >= 50 &&
    rsi <= 70 &&
    momentum >= -0.2
  ) {
    return {
      bias: "long",
      reason: `trend LONG · EMA8 above EMA21 · RSI ${rsi.toFixed(1)} · momentum ${momentum.toFixed(2)}%`
    };
  }

  if (
    fast < slow &&
    last < fast &&
    rsi >= 30 &&
    rsi <= 50 &&
    momentum <= 0.2
  ) {
    return {
      bias: "short",
      reason: `trend SHORT · EMA8 below EMA21 · RSI ${rsi.toFixed(1)} · momentum ${momentum.toFixed(2)}%`
    };
  }

  return {
    bias: "flat",
    reason: `no valid setup · RSI ${rsi.toFixed(1)}`
  };
}
