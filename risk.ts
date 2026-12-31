import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";

const EQUITY = Number(process.env.EQUITY ?? "10000");

// Risk budget per trade.
const RISK_PER_TRADE = 0.005;

// Exposure settings per market.
const BASE_EXPOSURE = 0.20;
const MAX_EXPOSURE = 1.00;

const STOP_ATR_MULTIPLIER = 1.8;
const REWARD_RISK = 2.0;

function atr14(candles: Snapshot["candles"]): number {
  if (candles.length < 15) return 0;

  let sum = 0;

  for (let i = candles.length - 14; i < candles.length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    const tr = Math.max(
      current.h - current.l,
      Math.abs(current.h - previous.c),
      Math.abs(current.l - previous.c)
    );

    sum += tr;
  }

  return sum / 14;
}

export function sizeAndStops(
  snap: Snapshot,
  sig: Signal
): { size: number; stop: number | null; take: number | null } {
  const candles = snap.candles;

  if (candles.length < 15 || !Number.isFinite(EQUITY) || EQUITY <= 0) {
    return { size: 0, stop: null, take: null };
  }

  const lastClose = candles[candles.length - 1].c;
  const atr = atr14(candles);

  if (
    !Number.isFinite(lastClose) ||
    lastClose <= 0 ||
    !Number.isFinite(atr) ||
    atr <= 0
  ) {
    return { size: 0, stop: null, take: null };
  }

  const stopDistance = atr * STOP_ATR_MULTIPLIER;
  const stopPct = stopDistance / lastClose;

  // Skip unusually wide stops.
  if (stopPct > 0.05) {
    return { size: 0, stop: null, take: null };
  }

  const direction = sig.bias === "long" ? 1 : -1;
  const riskAmount = EQUITY * RISK_PER_TRADE;

  // Exposure implied by the chosen risk budget and stop distance.
  const riskBasedSize = RISK_PER_TRADE / stopPct;

  // Confidence increases exposure gradually, without bypassing risk limits.
  const confidence = Math.max(0, Math.min(1, sig.confidence));
  const confidenceTarget =
    BASE_EXPOSURE + confidence * (MAX_EXPOSURE - BASE_EXPOSURE);

  const size = Math.max(
    0,
    Math.min(MAX_EXPOSURE, riskBasedSize, confidenceTarget)
  );

  const stop = lastClose - direction * stopDistance;
  const take = lastClose + direction * stopDistance * REWARD_RISK;

  return {
    size: Number(size.toFixed(4)),
    stop,
    take,
  };
}
