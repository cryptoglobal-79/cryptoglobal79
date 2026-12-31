import type { Snapshot, Decision } from "./racer.js";
import type { Signal } from "./signal.js";
import { atr } from "./regime.js";

const EQUITY = Number(process.env.EQUITY ?? "10000");
const BASE_TARGET = 0.20;
const MAX_TARGET = 1.00;
const RISK_BUDGET = 0.005;
const STOP_ATR = 2.0;
const REWARD_RISK = 1.8;

export function sizeAndStops(
  snapshot: Snapshot,
  signal: Signal
): Pick<Decision, "size" | "stop" | "take"> {
  const bars = snapshot.candles;
  const price = bars[bars.length - 1]?.c;
  const volatility = atr(bars, 14);

  if (
    bars.length < 15 ||
    !Number.isFinite(EQUITY) ||
    EQUITY <= 0 ||
    !price ||
    !Number.isFinite(volatility) ||
    volatility <= 0
  ) {
    return { size: 0, stop: null, take: null };
  }

  const stopDistance = volatility * STOP_ATR;
  const stopPct = stopDistance / price;

  if (!Number.isFinite(stopPct) || stopPct <= 0 || stopPct > 0.06) {
    return { size: 0, stop: null, take: null };
  }

  // Theoretical risk-based exposure cap.
  const riskCap = Math.min(MAX_TARGET, RISK_BUDGET / stopPct);

  const confidenceScale =
    0.75 + Math.max(0, Math.min(1, signal.confidence)) * 0.5;

  const requested = BASE_TARGET * confidenceScale;

  const size = Math.max(
    0,
    Math.min(MAX_TARGET, requested, riskCap)
  );

  const direction = signal.bias === "long" ? 1 : -1;

  return {
    size: Number(size.toFixed(4)),
    stop: price - direction * stopDistance,
    take: price + direction * stopDistance * REWARD_RISK,
  };
}
