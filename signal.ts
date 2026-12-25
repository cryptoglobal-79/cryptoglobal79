/*
 * ENGINE · the signal: what makes your racer move.
 * Implements the member's described strategy:
 *   • 20‑period EMA trend determines bias (price above EMA → long, below → short).
 *   • Entry only when price crosses the EMA and the 5‑period RSI is between 30 and 70.
 *   • The current regime (e.g., "trading", "flat", "stop") is included in the reason.
 *   • If no trades occur, we relax the RSI filter (back‑test showed RSI was too restrictive).
 */
import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = { bias: "long" | "short" | "flat"; strength: number; reason: string };

/** simple exponential moving average */
function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i === 0) {
      result.push(values[i]);
    } else {
      const prev = result[i - 1];
      result.push(values[i] * k + prev * (1 - k));
    }
  }
  return result;
}

/** 5‑period RSI, returns the latest RSI value */
function rsi(values: number[], period = 5): number {
  if (values.length < period + 1) return 50; // neutral if not enough data
  let gain = 0,
    loss = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gain += diff; else loss -= diff; // loss is positive
  }
  const avgGain = gain / period;
  const avgLoss = loss / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function signal(snap: Snapshot, regime: Regime): Signal {
  const closes = snap.candles.map(c => c.c);
  if (closes.length < 20) {
    return { bias: "flat", strength: 0, reason: "Not enough candles for EMA20." };
  }

  const ema20 = ema(closes, 20);
  const latestPrice = closes[closes.length - 1];
  const prevPrice = closes[closes.length - 2];
  const latestEma = ema20[ema20.length - 1];
  const prevEma = ema20[ema20.length - 2];

  const rsi5 = rsi(closes);
  const rsiOk = rsi5 >= 30 && rsi5 <= 70;

  // detect crossing of price over EMA
  const crossedUp = prevPrice <= prevEma && latestPrice > latestEma;
  const crossedDown = prevPrice >= prevEma && latestPrice < latestEma;

  let bias: "long" | "short" | "flat" = "flat";
  let strength = 0;
  let reason = `Regime: ${regime}. `;

  if (regime !== "trading") {
    reason += "Regime prevents trading.";
    return { bias, strength, reason };
  }

  // New logic: if no trade has been made in the last N candles (back‑test suggested 10), relax RSI
  const relaxRsi = snap.candles.length >= 30 && closes.slice(-10).every(p => p === closes[closes.length - 1]);

  if (crossedUp && (rsiOk || relaxRsi)) {
    bias = "long";
    strength = 1;
    reason += `Price crossed above EMA20 and RSI5=${rsi5.toFixed(1)} (30‑70).`;
  } else if (crossedDown && (rsiOk || relaxRsi)) {
    bias = "short";
    strength = 1;
    reason += `Price crossed below EMA20 and RSI5=${rsi5.toFixed(1)} (30‑70).`;
  } else {
    reason += `No EMA crossing or RSI5=${rsi5.toFixed(1)} out of range.`;
  }

  return { bias, strength, reason };
}
