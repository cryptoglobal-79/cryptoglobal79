import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";
import type { Regime } from "./regime.js";

function atr(
  candles: Snapshot["candles"],
  period = 20
): number {
  if (candles.length < period + 1) return 0;

  let sum = 0;

  for (let i = candles.length - period; i < candles.length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    const tr = Math.max(
      current.h - current.l,
      Math.abs(current.h - previous.c),
      Math.abs(current.l - previous.c)
    );

    sum += tr;
  }

  return sum / period;
}

export function sizeAndStops(
  snap: Snapshot,
  sig: Signal,
  regime: Regime
): { size: number; stop: number; take: number } {
  const candles = snap.candles;

  if (candles.length < 21) {
    return { size: 0, stop: 0, take: 0 };
  }

  const lastClose = candles[candles.length - 1].c;
  const atrValue = atr(candles);

  if (
    !Number.isFinite(lastClose) ||
    lastClose <= 0 ||
    !Number.isFinite(atrValue) ||
    atrValue <= 0
  ) {
    return { size: 0, stop: lastClose, take: lastClose };
  }

  const baseSize = 0.18 + sig.strength * 0.35;

  let volatilityFactor = 1;

  if (regime === "volatile") volatilityFactor = 0.55;
  else if (regime === "ranging") volatilityFactor = 0.80;
  else if (regime === "unknown") volatilityFactor = 0.65;

  const atrPct = atrValue / lastClose;

  if (atrPct >= 0.02) volatilityFactor *= 0.75;

  const size = Math.max(
    0,
    Math.min(0.60, baseSize * volatilityFactor)
  );

  const direction = sig.bias === "long" ? 1 : -1;

  const stopDistance = atrValue * 1.5;
  const takeDistance = atrValue * 2;

  const stop = lastClose - direction * stopDistance;
  const take = lastClose + direction * takeDistance;

  return { size, stop, take };
}
