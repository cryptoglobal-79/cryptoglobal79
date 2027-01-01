/*
 * THE CAR · puts the parts together: pit strategy → engine → brakes.
 * You rarely need to change this file: upgrade the parts instead.
 */
import { regimeOf } from "./regime.js";
import { signal } from "./signal.js";
import { sizeAndStops } from "./risk.js";

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type Snapshot = { asset: string; interval: string; candles: Candle[]; funding?: number; openInterest?: number };
export type Decision = { action: "long" | "short" | "flat"; size: number; stop: number | null; take: number | null; reason: string; exit?: boolean };

/** the Arena sends the snapshot as JSON inside the task text */
export function parseSnapshot(text: string): Snapshot {
  const start = text.indexOf("{");
  const s = JSON.parse(start >= 0 ? text.slice(start) : text) as Partial<Snapshot> & { closes?: number[] };
  const candles = s.candles ?? (s.closes ?? []).map((c, i) => ({ t: i, o: c, h: c, l: c, c, v: 0 }));
  return { asset: String(s.asset ?? "BTC"), interval: String(s.interval ?? "4h"), candles, funding: s.funding, openInterest: s.openInterest };
}

export async function decide(snap:Snapshot):Promise<Decision>{
  const flat=(reason:string,exit=false):Decision=>({action:"flat",size:0,stop:null,take:null,reason,exit});
  const c=snap.candles;
  if(snap.interval!=="4h"||c.length<45||c.some((x,i)=>![x.t,x.o,x.h,x.l,x.c,x.v].every(Number.isFinite)||x.o<=0||x.c<=0||x.l<=0||x.h<Math.max(x.o,x.c)||x.l>Math.min(x.o,x.c)||x.v<0||(i>0&&x.t<=c[i-1].t)))
    return flat("Invalid or insufficient 4h data");
  const r=regimeOf(snap),sig=signal(snap,r);
  if(sig.bias==="flat")return flat(sig.reason,sig.exit===true);
  const risk=sizeAndStops(snap,sig);
  if(risk.size<=0)return flat("Target rounds to zero or risk filter",true);
  return {action:sig.bias,...risk,reason:sig.reason+" | "+r};
}
export function targetForDecision(d:Decision,held?:number):number|null{
  if(d.action==="flat")return d.exit?0:null;
  if(!Number.isFinite(d.size)||d.size<=0)return null;
  const t=Math.round(Math.min(1,d.size)*(d.action==="long"?100:-100))/100;
  if(held!==undefined&&t*held>0&&Math.abs(t-held)<.025)return null;
  return t;
}
