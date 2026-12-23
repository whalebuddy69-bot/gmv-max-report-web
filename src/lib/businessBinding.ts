import {type BusinessScopeRow} from "./businessOverviewSelection";
type Range={from:string;to:string};
export type BindingSpendRow=BusinessScopeRow&{effectiveFrom:string};
const unavailable=(reason:string|null|undefined)=>reason==="unauthorized"||reason==="directoryOnly"||reason==="pendingApproval";
export function bindingClippedIds(rows:BusinessScopeRow[],dates:Map<string,string>,range:Range){
 return [...new Set(rows.filter(r=>{const date=dates.get(r.id)?.slice(0,10);return date&&date>range.from&&date<=range.to&&!unavailable(r.reason);}).map(r=>r.id))].sort();
}
export type BoundRow<T extends BusinessScopeRow>=Omit<T,keyof BusinessScopeRow>&BusinessScopeRow&{bindingApprovedAt:string|null;effectiveFrom:string|null;bindingFallback?:boolean};
export function bindingRows<T extends BusinessScopeRow>(rows:T[],dates:Map<string,string>,clipped:BindingSpendRow[],range:Range,loading:boolean,error:boolean,fallbackUnknown=false):BoundRow<T>[]{
 const byId=new Map(clipped.map(r=>[r.id,r]));
 return rows.map(row=>{
 const approval=dates.get(row.id),date=approval?.slice(0,10);
 const empty=(reason:string)=>({...row,spend:null,basicSpend:null,gmvSpend:null,complete:false,reason,bindingApprovedAt:approval??null,effectiveFrom:null});
 if(!date)return fallbackUnknown?{...row,bindingApprovedAt:null,effectiveFrom:range.from,bindingFallback:true}:empty("bindingUnknown");
 if(date>range.to)return empty("notYetBound");
 const effectiveFrom=date>range.from?date:range.from;
 if(unavailable(row.reason))return {...empty(row.reason!),effectiveFrom};
 if(effectiveFrom===range.from)return {...row,bindingApprovedAt:approval!,effectiveFrom};
 const value=byId.get(row.id);
 if(!value||value.effectiveFrom!==effectiveFrom)return {...empty(loading?"bindingLoading":error?"requestError":"bindingUnavailable"),effectiveFrom};
 return {...row,currency:value.currency,spend:value.spend,basicSpend:value.basicSpend,gmvSpend:value.gmvSpend,complete:value.complete,reason:value.reason,bindingApprovedAt:approval!,effectiveFrom};
 });
}
