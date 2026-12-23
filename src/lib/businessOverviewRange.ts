import type {DateRange} from "@/api/performance";
export type Quarter=1|2|3|4;
export type QuarterPeriod=`${number}-Q${Quarter}`;
export type BusinessPeriod="month"|"threeMonths"|QuarterPeriod;
const iso=(d:Date)=>d.toISOString().slice(0,10);
const bangkokDay=(now:Date)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
export function currentBusinessQuarter(now=new Date()):QuarterPeriod{
 const [y,m]=bangkokDay(now).split("-").map(Number);
 return `${y!}-Q${Math.ceil(m!/3) as Quarter}`;
}
export function businessQuarterOptions(now=new Date(),count=12):QuarterPeriod[]{
 const [y,m]=bangkokDay(now).split("-").map(Number);const current=y!*4+Math.floor((m!-1)/3);
 return Array.from({length:count},(_,i):QuarterPeriod=>{const n=current-i;return `${Math.floor(n/4)}-Q${(n%4+1) as Quarter}`;});
}
export function businessOverviewRange(period:BusinessPeriod,now=new Date()):DateRange{
 const today=bangkokDay(now),[y,m]=today.split("-").map(Number);
 if(period==="month"||period==="threeMonths")return {from:iso(new Date(Date.UTC(y!,m!-1-(period==="threeMonths"?2:0),1))),to:today};
 const match=/^(\d{4})-Q([1-4])$/.exec(period);if(!match)throw Error("Invalid quarter");
 const year=Number(match[1]),month=(Number(match[2])-1)*3;
 const from=iso(new Date(Date.UTC(year,month,1))),end=iso(new Date(Date.UTC(year,month+3,0)));
 if(from>today)throw Error("Future quarter");
 return {from,to:end>today?today:end};
}
export function businessMonthComparison(asOf:string):{current:DateRange;previous:DateRange}{
 const [y,m,d]=asOf.split("-").map(Number);const currentEnd=new Date(Date.UTC(y!,m!,0)).getUTCDate(),priorEnd=new Date(Date.UTC(y!,m!-1,0)).getUTCDate();
 return {current:{from:iso(new Date(Date.UTC(y!,m!-1,1))),to:asOf},previous:{from:iso(new Date(Date.UTC(y!,m!-2,1))),to:iso(new Date(Date.UTC(y!,m!-2,d===currentEnd?priorEnd:Math.min(d!,priorEnd))))}};
}
export function monthlyChange(now:number|null|undefined,before:number|null|undefined){return now!=null&&before!=null&&before>0?(now-before)/before*100:null;}
export function compareNullableAmounts(a:number|null|undefined,b:number|null|undefined,direction:"asc"|"desc"){
 const av=a!=null&&Number.isFinite(a)?a:null,bv=b!=null&&Number.isFinite(b)?b:null;
 if(av===null)return bv===null?0:1;if(bv===null)return -1;return direction==="asc"?av-bv:bv-av;
}

export function businessYearQuarters(year:number, now=new Date()) {
 return ([1,2,3,4] as const).map(quarter=>{const period=`${year}-Q${quarter}` as QuarterPeriod;const from=iso(new Date(Date.UTC(year,(quarter-1)*3,1)));return {quarter,period,range:from>bangkokDay(now)?null:businessOverviewRange(period,now)};});
}
