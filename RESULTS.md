# cryptoglobal79 — verification (2027-01-01 UTC)

Strategy: Wilder-smoothed 16-bar directional movement, 12-sample DX average, signed close-location volume, 4h impulse and range recovery. Base target 0.20x, no fixed minimum, maximum 1.00x per market. 0.025x same-side rebalance deadband is not a minimum entry target.

## Original code verification

The supplied project failed compilation: missing signal export and missing EMA/RSI helper modules. Agent also referenced missing journal record export; restored a compatibility alias without changing agent.ts. Original snapshot default 5m and driver cap 0.25x. No valid old backtest available; no quantitative improvement claim.

## Historical replay — actual public Hyperliquid data

Data collected 2027-01-01; signals on completed 4h candles, applied at next open, maximum 60-bar lookback. 0.05% fee per unit turnover including terminal close fee. Each asset/month starts flat. No historical funding, slippage or intrabar stop execution; stop/take values are diagnostic, not independent orders.

| Month UTC | Asset | 4h bars | Target changes | Return % | Max drawdown % |
|---|---|---:|---:|---:|---:|
| 2026-11 | BTC | 180 | 58 | 2.3130 | 1.8847 |
| 2026-12 | BTC | 186 | 69 | 1.8832 | 1.9370 |
| 2026-11 | ETH | 180 | 62 | 5.5660 | 1.4170 |
| 2026-12 | ETH | 186 | 66 | -0.7589 | 2.0785 |
| 2026-11 | SOL | 180 | 63 | -0.0834 | 2.6132 |
| 2026-12 | SOL | 186 | 66 | -2.2470 | 3.3881 |

Total target changes: 384 including entries, exits and resizes (not closed trade count). Positive return in 3 of 6 samples; negative in 3. Maximum sampled drawdown 3.3881%. Historical results are not assurance of future gains. No independent prospective testing.

Reproduce with npm run backtest -- BTC 90 30 or npm run backtest -- BTC market-data/BTC.json 2026-11-01 2026-12-01 using matching data; repeat ETH and SOL. Input SHA-256 hashes (historical API retention may change):
- BTC: df6560960853ddc29e52de09287b00e2abfe9a343d6976c5f1a5a8f51b8ac6de
- ETH: 6138e8dcc38792ec76f532032e1aa5b89f4346372019255845124c15aecd2efc
- SOL: aa4a1cf2c2ea865a0d652b24704c3fea9abd454a8a8b7f338ca0ade16e11b1bd

## Actual local practice — 2027-01-01

| Observed UTC | Market | Last closed candle opened UTC | Bars | Action | Target |
|---|---|---|---:|---|---:|
| 2027-01-01T09:18:38.754Z | BTC | 2027-01-01T04:00:00.000Z | 60 | flat | 0 |
| 2027-01-01T09:18:39.179Z | ETH | 2027-01-01T04:00:00.000Z | 60 | flat | 0 |
| 2027-01-01T09:18:37.954Z | SOL | 2027-01-01T04:00:00.000Z | 60 | flat | 0 |

All three markets were flat at this snapshot; no entry was confirmed. No signed orders, wallet or Arena interaction. These are local checks, not Garage laps.

## Code verification

TypeScript compile including agent.ts, Racer and SDK dependencies passed. Five deterministic tests passed: directional movement both ways, directional entries/funding gate, sizing below 0.10/cap at 1, invalid input hold, target mapping/deadband. Agent, SDK, package, identities and workflow preserved; no workflow supplied in ZIP. The journal change adds the missing record alias only; old outcome helper is not used as backtest evidence. Driver keeps signed payload and 61-second order spacing, scans every 15 minutes. Accepts RACER_KEY or AGENT_KEY. Positions are in-memory, and first valid target after restart may be resent. Live fills, ranking, Quality Check and Garage practice credit remain unverified.
