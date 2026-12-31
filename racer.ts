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

export function parseSnapshot(input: string): Snapshot {
  const start = input.indexOf("{");

  const parsed = JSON.parse(
    start >= 0 ? input.slice(start) : input
  ) as Partial<Snapshot> & { closes?: number[] };

  const candles = parsed.candles ?? (parsed.closes ?? []).map(
    (close, index) => ({
      t: index,
      o: close,
      h: close,
      l: close,
      c: close,
      v: 0,
    })
  );

  return {
    asset: String(parsed.asset ?? "BTC"),
    interval: String(parsed.interval ?? "4h"),
    candles,
    funding: parsed.funding,
    openInterest: parsed.openInterest,
  };
}

export function decide(snapshot: Snapshot): Decision {
  if (snapshot.candles.length < 55) {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: "not enough closed candles",
    };
  }

  const regime = regimeOf(snapshot);
  const setup = signal(snapshot, regime);

  if (setup.bias === "flat") {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: setup.reason,
    };
  }

  const sizing = sizeAndStops(snapshot, setup);

  if (sizing.size <= 0) {
    return {
      action: "flat",
      size: 0,
      stop: null,
      take: null,
      reason: "risk filter rejected setup",
    };
  }

  return {
    action: setup.bias,
    ...sizing,
    reason: `${setup.reason}; regime=${regime}; confidence=${setup.confidence.toFixed(2)}`,
  };
}
