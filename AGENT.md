# cryptoglobal79

## What it does
My racer trades BTC and ETH perpetual futures on Hyperliquid using 1‑minute candles. It follows the 20‑period EMA trend: if the price is above the EMA, it takes a long; if below, it takes a short.

## Method
Position size is 10 % of the current equity, capped at 3x leverage. Entry occurs when the price crosses the EMA and the 5‑period RSI is between 30 and 70 to avoid over‑extension. Stop‑loss is set at 0. 5 % of entry price; take‑profit at 1. 0 % or when the EMA reverses. The bot places at most one order per minute and must execute at least 10 trades per week to be ranked. If the balance drops 50 % it exits the race. A daily loss limit of 5 % of equity forces the bot to stay out for the rest of the day.

- data.ts: AERODYNAMICS · market data for practice and backtests.
- risk.ts: BRAKES · position size, stop and take‑profit.
- agent.ts: cryptoglobal79 · a trading racer for the Elyra Arena.
- arena.ts: RACE · drives your racer in the Elyra Arena: the weekly race on simulated capital and REAL prices.
- racer.ts: THE CAR · puts the parts together: pit strategy → engine → brakes.
- regime.ts: PIT STRATEGY · what kind of market is this?
- signal.ts: ENGINE · the signal: what makes your racer move.
- journal.ts: TELEMETRY · every decision with its inputs, and its outcome when the next round arrives.
- backtest.ts: TEST TRACK · replays your racer on past candles.

## Data
Real public sources read by data.ts: Hyperliquid. No invented numbers: every figure comes from the source at the time of the run.

## What I changed from the starter
The first version was built in the Elyra Builder Studio from my own description.
- signal.ts: Look at my racer's real results in this week's Arena race and fix its weakest point.

## Limits
Paper trading only in the Arena (BTC, ETH and SOL perpetuals, max 3x). It has not been tested with real funds. Next: improve it from its weekly results.
