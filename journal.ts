/*
 * TELEMETRY · every decision with its inputs, and its outcome when the next round arrives.
 * The file keeps a JSON‑line per decision.  The first time a decision is made we
 * store the asset, price, action, size, stop, take and a timestamp.  When the
 * next round comes around we read the last line, compute a very simple profit
 * estimate based on the price change between the decision time and the new
 * snapshot, and append that estimate as an "outcome" field.
 */

import { appendFile, readFile, writeFile } from "node:fs/promises";
import type { Decision, Snapshot } from "./racer.js";

const JOURNAL = "journal.jsonl";

/**
 * Record a decision.  The snapshot contains the most recent candle, whose close
 * price is used as the entry price for the trade.
 */
export async function recordDecision(snap: Snapshot, d: Decision): Promise<void> {
  const lastPrice = snap.candles[snap.candles.length - 1]?.c ?? null;
  const entry = {
    at: new Date().toISOString(),
    asset: snap.asset,
    price: lastPrice,
    ...d,
  };
  await appendFile(JOURNAL, JSON.stringify(entry) + "\n");
}

/**
 * Call this at the start of a round to attach an outcome to the previous
 * decision.  It reads the last line, calculates a simple PnL estimate based on
 * the price change between the decision time and the current snapshot, and
 * rewrites the file with the updated line.
 */
export async function recordOutcome(snap: Snapshot): Promise<void> {
  // Load existing journal lines
  const data = await readFile(JOURNAL, "utf8").catch(() => "");
  const lines = data.trim().length ? data.trim().split("\n") : [];
  if (lines.length === 0) return; // nothing to update

  const lastLine = lines[lines.length - 1];
  const last = JSON.parse(lastLine);
  if (last.outcome !== undefined) return; // already recorded

  const currentPrice = snap.candles[snap.candles.length - 1]?.c;
  if (currentPrice === undefined || last.price === null) return;

  const direction = last.action === "long" ? 1 : last.action === "short" ? -1 : 0;
  const pnl = direction * (currentPrice - last.price) * last.size;
  const updated = { ...last, outcome: pnl };

  // Replace the last line with the updated entry and write the whole file
  const newLines = [...lines.slice(0, -1), JSON.stringify(updated)];
  await writeFile(JOURNAL, newLines.join("\n") + "\n");
}

/*
 * Usage in agent.ts:
 *   await recordOutcome(snap); // at the very start of the round
 *   const d = await decide(snap);
 *   await recordDecision(snap, d);
 */

// Compatibility entry point used by the existing Agent.
export const record = recordDecision;
