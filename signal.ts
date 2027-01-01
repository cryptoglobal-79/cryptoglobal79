import type { Snapshot } from "./racer.js";
import { movement,type Regime } from "./regime.js";

export type Signal={bias:"long"|"short"|"flat";confidence:number;reason:string;exit?:boolean};
const avg=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
export function signal(s:Snapshot,regime:Regime):Signal{
  const neutral=(reason:string,exit=true):Signal=>({bias:"flat",confidence:0,reason,exit});
  const m=movement(s);
  if(!m||regime==="unknown")return neutral("Directional movement not ready",false);
  if(regime==="shock")return neutral("Volatility shock");
  const b=s.candles,c=b.at(-1)!,prev=b.at(-2)!;
  const mid=avg(b.slice(-17).map(x=>x.c));
  const fast=avg(b.slice(-5).map(x=>x.c));
  const gap=(c.c-mid)/m.atr,roc=(c.c-b.at(-4)!.c)/m.atr;
  // Net signed close-location volume over the latest seven completed bars.
  const sample=b.slice(-7),v=sample.reduce((a,x)=>a+x.v,0);
  const flow=v>0?sample.reduce((a,x)=>a+x.v*(x.h>x.l?(2*x.c-x.h-x.l)/(x.h-x.l):0),0)/v:0;
  const f=Number(s.funding??0),longOK=!Number.isFinite(f)||f<=.0007,shortOK=!Number.isFinite(f)||f>=-.0007;
  const emit=(bias:"long"|"short",confidence:number,reason:string):Signal=>({bias,confidence:Math.max(0,Math.min(1,confidence)),reason});
  const spread=m.plus-m.minus;
  // Directional movement and closing pressure confirm a continuation, even
  // where trend strength is only moderate. Avoid chasing stretched bars.
  if(spread>.035&&c.c>=fast&&roc>.05&&gap<2.9&&flow>-.28&&longOK)
    return emit("long",.35+.45*m.adx+.30*Math.min(1,Math.abs(spread)*3),"4h positive directional movement and volume pressure");
  if(spread<-.035&&c.c<=fast&&roc<-.05&&gap>-2.9&&flow<.28&&shortOK)
    return emit("short",.35+.45*m.adx+.30*Math.min(1,Math.abs(spread)*3),"4h negative directional movement and volume pressure");
  // A range reversal requires a previous outer-band excursion and an inward close.
  if(regime==="rotation"){
    const prevGap=(prev.c-mid)/m.atr;
    if(prevGap<-.90&&c.c>prev.c&&gap<.20&&flow>-.50&&longOK)
      return emit("long",.40+.18*Math.min(1,-prevGap),"4h lower range recovery");
    if(prevGap>.90&&c.c<prev.c&&gap>-.20&&flow<.50&&shortOK)
      return emit("short",.40+.18*Math.min(1,prevGap),"4h upper range rejection");
  }
  return neutral("No supported 4h directional or range entry");
}
