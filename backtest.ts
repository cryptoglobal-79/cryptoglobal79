/* 4h walk-forward replay; no keys or Arena orders.
 * Signals use only closed bars; target applies at the next open.
 * Flat/exit and hold use the same mapping as arena.ts.
 * Approximation: target exposure is applied per 4h interval with fixed
 * one-way turnover cost; no funding, slippage, or intrabar stops.
 */
import { readFileSync } from "node:fs";
import { candles } from "./data.js";
import { decide, targetForDecision, type Candle, type Decision, type Snapshot } from "./racer.js";

export async function replay(asset: string, all: Candle[], start: number, end: number,
  feeRate: number, decisionFn: (snap: Snapshot) => Promise<Decision> = decide,
  targetFn: (d: Decision, held: number) => number | null = targetForDecision) {
  if (all.length < 46 || all.some((c, i) => ![c.t,c.o,c.h,c.l,c.c,c.v].every(Number.isFinite) ||
      c.l <= 0 || c.h < Math.max(c.o,c.c) || c.l > Math.min(c.o,c.c) ||
      c.v < 0 || (i > 0 && c.t - all[i-1].t !== 14_400_000))) throw new Error("Invalid or non-contiguous 4h OHLCV.");
  let equity = 1, peak = 1, drawdown = 0, pos = 0, previous = 0, active = 0, wins = 0, orders = 0, periods = 0, turnover = 0;
  let longs = 0, shorts = 0, exits = 0;
  const mark = () => { peak = Math.max(peak,equity); drawdown = Math.max(drawdown, 1-equity/peak); };
  for (let i = 45; i < all.length; i++) {
    const bar = all[i];
    if (bar.t < start || bar.t + 14_400_000 > end) continue;
    const history = all.slice(Math.max(0,i-60),i);
    const d = await decisionFn({asset,interval:"4h",candles:history});
    const next = targetFn(d, pos);
    previous = pos;
    if (next !== null) pos = next;
    const change = Math.abs(pos-previous);
    if (change > 1e-10) {orders++; turnover += change; if (pos > 0) longs++; else if (pos < 0) shorts++; else exits++;}
    const exitPrice = all[i+1]?.t === bar.t + 14_400_000 && all[i+1].t < end ? all[i+1].o : bar.c;
    const net = pos*(exitPrice/bar.o-1) - feeRate*change;
    equity *= Math.max(0,1+net);
    mark(); periods++;
    if (pos !== 0) {active++; if (net > 0) wins++;}
  }
  if (pos !== 0) {equity *= 1-feeRate*Math.abs(pos); turnover += Math.abs(pos); mark();}
  if (!periods) throw new Error("No replay periods within the specified dates.");
  return {asset, periods, orders, longs, shorts, exits, active, profitableActive: wins, turnover: +turnover.toFixed(4),
    returnPct: +((equity-1)*100).toFixed(4), maxDrawdownPct: +(drawdown*100).toFixed(4), feeRate};
}

if (process.argv[1]?.endsWith("backtest.ts")) {
  const asset = process.argv[2] ?? "BTC";
  const arg = process.argv[3];
  const file = arg && !/^\d+$/.test(arg) ? arg : undefined;
  const warmup = file ? 90 : Number(arg ?? "90");
  const testDays = file ? 30 : Number(process.argv[4] ?? "30");
  if (!Number.isFinite(warmup) || !Number.isFinite(testDays) || warmup < 7 || testDays <= 0)
    throw new Error("Invalid day count.");
  const all: Candle[] = file
    ? JSON.parse(readFileSync(file,"utf8")).map((x: Candle) => ({t:+x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}))
    : await candles(asset,"4h",warmup+testDays);
  const end = file && process.argv[5] ? Date.parse(process.argv[5]) : all.at(-1)!.t+14_400_000;
  const start = file && process.argv[4] ? Date.parse(process.argv[4]) : end - testDays*86_400_000;
  const feeRate = Number(process.env.BACKTEST_FEE_RATE ?? "0.0005");
  if (![start,end,feeRate].every(Number.isFinite) || start >= end || feeRate < 0 || feeRate > 0.01) throw new Error("Invalid replay parameters.");
  const result = await replay(asset,all,start,end,feeRate);
  console.log(JSON.stringify({start:new Date(start).toISOString(),end:new Date(end).toISOString(),...result},null,2));
}
