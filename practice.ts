import { snapshot } from "./data.js";
import { decide, targetForDecision } from "./racer.js";
const s=await snapshot(process.argv[2]??"BTC","4h");
const d=await decide(s);
console.log(JSON.stringify({source:"Hyperliquid",asset:s.asset,observedAt:new Date().toISOString(),
  lastClosedCandle:new Date(s.candles.at(-1)!.t).toISOString(),candles:s.candles.length,
  decision:d,target:targetForDecision(d,0)},null,2));
