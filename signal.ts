import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = {
  bias: "long" | "short" | "flat";
  confidence: number;
  reason: string;
};

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function ema(values: number[], period: number): number {
  const alpha = 2 / (period + 1);
  let result = values[0] ?? 0;

  for (let i = 1; i < values.length; i++) {
    result = alpha * values[i] + (1 - alpha) * result;
  }

  return result;
}

function rsi(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = closes.length - period; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];

    if (change > 0) gains += change;
    else losses -= change;
  }

  if (losses === 0) return gains === 0 ? 50 : 100;

  const strength = (gains / period) / (losses / period);
  return 100 - 100 / (1 + strength);
}

export function signal(snapshot: Snapshot, regime: Regime): Signal {
  const bars = snapshot.candles;

  if (bars.length < 55) {
    return {
      bias: "flat",
      confidence: 0,
      reason: "need at least 55 closed 4H candles",
    };
  }

  const closes = bars.map((bar) => bar.c);
  const price = closes[closes.length - 1];

  const fast = ema(closes.slice(-35), 20);
  const slow = ema(closes.slice(-55), 50);
  const momentum = price / closes[closes.length - 4] - 1;
  const strength = rsi(closes, 14);

  const priorHigh = Math.max(...bars.slice(-21, -1).map((bar) => bar.h));
  const priorLow = Math.min(...bars.slice(-21, -1).map((bar) => bar.l));

  const funding = snapshot.funding ?? 0;

  const fundingPenaltyLong = funding > 0.0008;
  const fundingPenaltyShort = funding < -0.0008;

  if (regime === "high-volatility" || regime === "unknown") {
    return {
      bias: "flat",
      confidence: 0,
      reason: `stand aside: ${regime}`,
    };
  }

  if (regime === "trend-up") {
    const aligned = price > fast && fast > slow && momentum > 0;
    const breakout = price > priorHigh;
    const pullbackRecovery = price > fast && strength >= 48 && strength <= 68;

    if (aligned && (breakout || pullbackRecovery) && !fundingPenaltyLong) {
      const confidence = Math.min(
        0.95,
        0.55 + Math.abs(momentum) * 8 + (breakout ? 0.12 : 0)
      );

      return {
        bias: "long",
        confidence,
        reason: breakout
          ? "4H upside range break with bullish trend alignment"
          : "4H bullish trend pullback recovery",
      };
    }
  }

  if (regime === "trend-down") {
    const aligned = price < fast && fast < slow && momentum < 0;
    const breakdown = price < priorLow;
    const pullbackRecovery = price < fast && strength >= 32 && strength <= 52;

    if (aligned && (breakdown || pullbackRecovery) && !fundingPenaltyShort) {
      const confidence = Math.min(
        0.95,
        0.55 + Math.abs(momentum) * 8 + (breakdown ? 0.12 : 0)
      );

      return {
        bias: "short",
        confidence,
        reason: breakdown
          ? "4H downside range break with bearish trend alignment"
          : "4H bearish trend pullback rejection",
      };
    }
  }

  if (regime === "range") {
    const window = closes.slice(-20);
    const center = mean(window);
    const deviation = (price - center) / center;

    if (deviation < -0.012 && strength < 38 && !fundingPenaltyLong) {
      return {
        bias: "long",
        confidence: 0.58,
        reason: "range-market downside stretch with RSI recovery zone",
      };
    }

    if (deviation > 0.012 && strength > 62 && !fundingPenaltyShort) {
      return {
        bias: "short",
        confidence: 0.58,
        reason: "range-market upside stretch with RSI exhaustion zone",
      };
    }
  }

  return {
    bias: "flat",
    confidence: 0,
    reason: `no confirmed setup (${regime}, RSI ${strength.toFixed(1)})`,
  };
}
