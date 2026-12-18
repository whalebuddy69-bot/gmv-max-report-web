import type { DateRange, MetricValues, Section } from "@/api/performance";

const dayMs=86_400_000;
export const spendSources=["ads","product","live"] as const;
type SpendDay={ date:string; values:MetricValues };
export const buildSpendTrend=(range:DateRange,input:Partial<Record<Section,SpendDay[]>>) => {
  const start=Date.parse(range.from), stop=Date.parse(range.to);
  if(!Number.isFinite(start)||!Number.isFinite(stop)||stop<start||stop-start>89*dayMs)return [];
  const from=(section:Section)=>new Map((input[section]??[]).map(row=>[row.date,row.values.spend]));
  const [ads,product,live]=spendSources.map(from);
  const rows:{date:string;ads:number|null;product:number|null;live:number|null}[]=[];
  for(let t=start;t<=stop;t+=dayMs){
    const date=new Date(t).toISOString().slice(0,10);
    rows.push({date,ads:ads?.get(date)??null,product:product?.get(date)??null,live:live?.get(date)??null});
  }
  return rows;
};
export function costPerSkuOrder(spend:number|null|undefined,orders:number|null|undefined) {
  return spend != null && orders != null && orders > 0
    && Number.isFinite(spend) && Number.isFinite(orders) ? spend / orders : null;
}
