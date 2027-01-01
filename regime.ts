import type { Snapshot } from "./racer.js";

export type Regime="directional"|"rotation"|"shock"|"unknown";
const avg=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
export function movement(s:Snapshot){
  const b=s.candles;
  if(s.interval!=="4h"||b.length<45)return null;
  const tr:number[]=[], pos:number[]=[], neg:number[]=[];
  for(let i=1;i<b.length;i++){
    const x=b[i],p=b[i-1];
    const u=x.h-p.h,d=p.l-x.l;
    tr.push(Math.max(x.h-x.l,Math.abs(x.h-p.c),Math.abs(x.l-p.c)));
    pos.push(u>d&&u>0?u:0);neg.push(d>u&&d>0?d:0);
  }
  const period=16;
  let r=avg(tr.slice(0,period)),p=avg(pos.slice(0,period)),n=avg(neg.slice(0,period));
  const dx:number[]=[];
  let plus=0,minus=0;
  for(let i=period-1;i<tr.length;i++){
    if(i>=period){r+=(tr[i]-r)/period;p+=(pos[i]-p)/period;n+=(neg[i]-n)/period;}
    if(r<=0)continue;
    plus=p/r;minus=n/r;
    dx.push(plus+minus>0?Math.abs(plus-minus)/(plus+minus):0);
  }
  const atr=r,price=b.at(-1)!.c;
  if(!(atr>0)||!Number.isFinite(atr)||dx.length<12)return null;
  const adx=avg(dx.slice(-12));
  const ratio=atr/price,recentAtr=avg(tr.slice(-4));
  return {atr,ratio,plus,minus,adx,shockRatio:recentAtr/atr};
}
export function regimeOf(s:Snapshot):Regime{
  const m=movement(s);
  if(!m)return "unknown";
  if(m.ratio>=.034||m.shockRatio>2.5)return "shock";
  return m.adx>=.19&&Math.abs(m.plus-m.minus)>=.045?"directional":"rotation";
}
