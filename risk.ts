
import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";

const EQUITY = Number(process.env.EQUITY ?? "1000");
const RISK_PER_TRADE = 0.005;
const MAX_EXPOSURE = 0.25;
const STOP_ATR_MULTIPLIER = 1.8;
const REWARD_RISK = 2;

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

  if (
    candles.length < 15 ||
    !Number.isFinite(EQUITY) ||
    EQUITY <= 0
  ) {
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

  const direction = sig.bias === "long" ? 1 : -1;

  const stopDistance = atr * STOP_ATR_MULTIPLIER;

  const riskAmount = EQUITY * RISK_PER_TRADE;

  const positionNotional = Math.min(
    (riskAmount / stopDistance) * lastClose,
    EQUITY * MAX_EXPOSURE
  );

  const size = positionNotional / EQUITY;

  const stop = lastClose - direction * stopDistance;

  const take =
    lastClose +
    direction * stopDistance * REWARD_RISK;

  return {
    size: Math.max(0, Math.min(MAX_EXPOSURE, size)),
    stop,
    take
  };
}
