import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";
import { movement,regimeOf } from "./regime.js";

const BASE=.20,MAX=1;
export function sizeAndStops(s:Snapshot,sig:Signal):{size:number;stop:number|null;take:number|null}{
  const m=movement(s),regime=regimeOf(s);
  if(!m||sig.bias==="flat"||regime==="shock"||!Number.isFinite(sig.confidence))
    return {size:0,stop:null,take:null};
  const confidence=Math.max(0,Math.min(1,sig.confidence));
  const vol=Math.min(2.25,.0125/m.ratio);
  const mode=regime==="rotation"?.74:1;
  const raw=BASE*(.45+2.05*confidence)*vol*mode;
  const size=Math.round(Math.min(MAX,raw)*100)/100; // No hard minimum.
  const p=s.candles.at(-1)!.c,dir=sig.bias==="long"?1:-1;
  const distance=m.atr*(regime==="rotation"?1.5:1.85);
  return {size,stop:p-dir*distance,take:p+dir*distance*1.9};
}
