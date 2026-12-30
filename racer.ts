import { regimeOf } from "./regime.js";
import { signal } from "./signal.js";
import { sizeAndStops } from "./risk.js";

export type Candle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type Snapshot = {
  asset: string;
  interval: string;
  candles: Candle[];
  funding?: number;
  openInterest?: number;
};

export type Decision = {
  action: "long" | "short" | "flat";
  size: number;
  stop: number | null;
  take: number | null;
  reason: string;
};

export function parseSnapshot(text: string): Snapshot {
  const start = text.indexOf("{");

  const s = JSON.parse(
    start >= 0 ? text.slice(start) : text
  ) as Partial<Snapshot> & { closes?: number[] };

  const candles =
    s.candles ??
    (s.closes ?? []).map((c, i) => ({
      t: i,
      o: c,
      h: c,
      l: c,
      c,
      v: 0
    }));

  return {
    asset: String(s.asset ?? "BTC"),
    interval: String(s.interval ?? "5m"),
    candles,
    funding: s.funding,
    openInterest: s.openInterest
  };
}

export async function decide(snap: Snapshot): Promise<Decision> {
  if (snap.candles.length < 30) {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: "Not enough candles to decide."
    };
  }

  const regime = regimeOf(snap);
  const sig = signal(snap, regime);

  if (sig.bias === "flat") {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: sig.reason
    };
  }

  const risk = sizeAndStops(snap, sig, regime);

  if (risk.size <= 0) {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: "Position size unavailable; staying flat."
    };
  }

  return {
    action: sig.bias,
    ...risk,
    reason: `${sig.reason} | strength=${sig.strength.toFixed(2)}`
  };
}
