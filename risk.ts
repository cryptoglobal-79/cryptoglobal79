/*
 * BRAKES · position size, stop and take‑profit.
 * The size is calculated so that each trade risks the same share of capital.
 * We use the 20‑period average true range (ATR) as a proxy for volatility.
 * The stop‑loss is set at 0.5 % of the entry price and the take‑profit at 1.0 %.
 * A daily loss limit is not implemented here – it is handled in the main
 * decision logic where we keep a running daily loss counter.
 */
import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";

/**
 * Calculate the 20‑period ATR from the last 20 candles.
 * ATR = average of (high‑low) over the period.
 */
function atr(candles: Snapshot["candles"]): number {
  const len = Math.min(20, candles.length);
  if (len === 0) return 0;
  let sum = 0;
  for (let i = candles.length - len; i < candles.length; i++) {
    const c = candles[i];
    sum += c.h - c.l;
  }
  return sum / len;
}

/**
 * Size and stops for a trade.
 * @param snap   market snapshot
 * @param sig    signal with bias and strength
 * @returns size, stop and take values
 */
export function sizeAndStops(snap: Snapshot, sig: Signal): { size: number; stop: number; take: number } {
  const last = snap.candles[snap.candles.length - 1].c;
  const dir = sig.bias === "long" ? 1 : -1;

  // 10 % of equity risked per trade – we use 0.1 as a relative unit.
  const riskPerTrade = 0.1;

  // Volatility proxy – ATR over the last 20 candles.
  const volatility = atr(snap.candles) || 1; // avoid division by zero

  // Stop‑loss at 0.5 % of entry price.
  const stopDist = last * 0.005;
  const stop = last * (1 - 0.005 * dir);

  // Take‑profit at 1.0 % of entry price.
  const take = last * (1 + 0.01 * dir);

  // Position size so that riskPerTrade = size * stopDist.
  let size = riskPerTrade / stopDist;
  // Cap at 3× leverage.
  if (size > 3) size = 3;

  return { size, stop, take };
}
