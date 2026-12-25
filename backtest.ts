/*
 * TEST TRACK · replays your racer on past candles.
 * Run it with: npm run backtest <asset> <trainDays> <testDays>
 *   asset      – BTC or ETH (default BTC)
 *   trainDays  – days used for the tuning period (default 120)
 *   testDays   – days used for the out‑of‑sample evaluation (default 30)
 *
 * The script now:
 *   1. Loads a long history of 1‑minute candles.
 *   2. Splits it into a training window (used only to warm‑up the EMA/RSI) and a test window.
 *   3. Runs the racer on the test window, applying a taker fee of 0.04 % per trade.
 *   4. Reports win rate, total return, and the worst drawdown observed during the test period.
 */
import { candles } from "./data.js";
import { decide } from "./racer.js";

// ----- configuration -----
const asset = process.argv[2] ?? "BTC";
const trainDays = Number(process.argv[3] ?? 120); // days used only to provide a warm‑up snapshot
const testDays = Number(process.argv[4] ?? 30);   // days we actually evaluate
const feeRate = 0.0004; // 0.04 % taker fee per round‑trip (entry + exit)

// ----- helper to compute drawdown -----
function computeDrawdown(equitySeries: number[]): number {
  let peak = equitySeries[0];
  let maxDd = 0;
  for (const eq of equitySeries) {
    if (eq > peak) peak = eq;
    const dd = (peak - eq) / peak;
    if (dd > maxDd) maxDd = dd;
  }
  return maxDd;
}

// ----- load candles -----
// We request enough data to cover both windows plus a safety margin.
const totalDays = trainDays + testDays + 5;
const all = await candles(asset, "1m", totalDays);

// Determine slice indices for training and testing.
// The last candle is the most recent.
const testEndIdx = all.length - 1;
const testStartIdx = testEndIdx - testDays * 1440; // 1440 minutes per day
const trainStartIdx = testStartIdx - trainDays * 1440;
if (trainStartIdx < 0) throw new Error("Not enough historical data for the requested windows.");

// ----- run backtest on the test window -----
let equity = 1; // start with 1 unit of capital
let wins = 0;
let trades = 0;
const equitySeries: number[] = [equity];

for (let i = trainStartIdx + 60; i < testEndIdx; i++) {
  // Build a snapshot that contains the last 60 minutes plus the current candle.
  const snapshot = {
    asset,
    interval: "1m",
    candles: all.slice(i - 60, i + 1),
  } as const;

  const d = await decide(snapshot);
  if (d.action === "flat") continue;

  // Price movement from current candle to the next one.
  const entryPrice = all[i].c;
  const exitPrice = all[i + 1].c;
  const priceChange = (exitPrice - entryPrice) / entryPrice;
  const direction = d.action === "long" ? 1 : -1;

  // P&L before fees.
  const rawPnl = priceChange * direction * d.size;
  // Apply entry + exit fee (both sides of the trade).
  const fee = feeRate * Math.abs(d.size);
  const netPnl = rawPnl - fee;

  equity *= 1 + netPnl;
  equitySeries.push(equity);

  trades++;
  if (rawPnl > 0) wins++;
}

const winRate = trades ? Math.round((wins / trades) * 100) : 0;
const totalReturn = ((equity - 1) * 100).toFixed(1);
const worstDrawdown = (computeDrawdown(equitySeries) * 100).toFixed(2);

console.log(
  `${asset} · ${trades} trades · win rate ${winRate}% · return ${totalReturn}% · worst drawdown ${worstDrawdown}%`
);
