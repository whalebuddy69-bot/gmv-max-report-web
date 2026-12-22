import type {DateRange} from "@/api/performance";
export type BusinessPeriod="month"|"threeMonths";
export function businessOverviewRange(period:BusinessPeriod,now=new Date()):DateRange{
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const [y,m]=today.split("-").map(Number);
 const from=new Date(Date.UTC(y!,m!-1-(period==="threeMonths"?2:0),1)).toISOString().slice(0,10);
 return {from,to:today};
}
