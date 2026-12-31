import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = {
  bias: "long" | "short" | "flat";
  confidence: number;
  reason: string;
};

function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);
  let result = values[0] ?? 0;

  for (let i = 1; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function calculateRsi(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = closes.length - period; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];

    if (change > 0) gains += change;
    else losses -= change;
  }

  if (losses === 0) return gains === 0 ? 50 : 100;

  const rs = gains / Math.max(losses, 1e-12);
  return 100 - 100 / (1 + rs);
}

export function signal(snap: Snapshot, regime: Regime): Signal {
  const candles = snap.candles;

  if (candles.length < 50) {
    return { bias: "flat", confidence: 0, reason: "insufficient 4H history" };
  }

  const closes = candles.map(c => c.c);
  const price = closes[closes.length - 1];

  const ema20 = ema(closes.slice(-30), 20);
  const ema50 = ema(closes.slice(-50), 50);
  const rsi = calculateRsi(closes, 14);

  const momentum = price / closes[closes.length - 4] - 1;
  const funding = snap.funding ?? 0;

  // Funding is a crowding filter, not a standalone entry signal.
  const crowdedLong = funding > 0.0005;
  const crowdedShort = funding < -0.0005;

  if (regime === "unknown" || regime === "volatile") {
    return {
      bias: "flat",
      confidence: 0,
      reason: `market filter: ${regime}`,
    };
  }

  if (regime === "trending") {
    const bullish =
      price > ema20 &&
      ema20 > ema50 &&
      momentum > 0 &&
      rsi >= 48 &&
      rsi <= 68;

    const bearish =
      price < ema20 &&
      ema20 < ema50 &&
      momentum < 0 &&
      rsi >= 32 &&
      rsi <= 52;

    if (bullish && !crowdedLong) {
      return {
        bias: "long",
        confidence: Math.min(0.95, 0.60 + Math.abs(momentum) * 8),
        reason: "4H bullish trend, positive momentum and RSI confirmation",
      };
    }

    if (bearish && !crowdedShort) {
      return {
        bias: "short",
        confidence: Math.min(0.95, 0.60 + Math.abs(momentum) * 8),
        reason: "4H bearish trend, negative momentum and RSI confirmation",
      };
    }
  }

  if (regime === "ranging") {
    const recent = closes.slice(-20);
    const average = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    const deviation = (price - average) / average;

    if (deviation < -0.012 && rsi < 35 && !crowdedLong) {
      return {
        bias: "long",
        confidence: 0.58,
        reason: "range low with oversold RSI",
      };
    }

    if (deviation > 0.012 && rsi > 65 && !crowdedShort) {
      return {
        bias: "short",
        confidence: 0.58,
        reason: "range high with overbought RSI",
      };
    }
  }

  return {
    bias: "flat",
    confidence: 0,
    reason: `no confirmed setup; RSI=${rsi.toFixed(1)}`,
  };
}
