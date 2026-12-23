export type BusinessAccountSelection=string[]|null; // null = all current and future accounts; [] = none
export type BusinessScopeRow={id:string;status:string|null;currency:string|null;spend:number|null;basicSpend?:number|null;gmvSpend?:number|null;complete:boolean;reason?:string|null};

export function selectedBusinessRows<T extends BusinessScopeRow>(rows:T[],selection:BusinessAccountSelection):T[]{
 if(selection===null)return rows;
 const ids=new Set(selection);
 return rows.filter(row=>ids.has(row.id));
}
export function reconcileBusinessSelection(selection:BusinessAccountSelection,rows:{id:string}[]|undefined):BusinessAccountSelection{
 if(selection===null||!rows)return selection;
 const ids=new Set(rows.map(r=>r.id)),next=selection.filter(id=>ids.has(id));
 return next.length===selection.length?selection:next;
}
export function toggleBusinessSelection(selection:BusinessAccountSelection,rows:{id:string}[],id:string):BusinessAccountSelection{
 if(!rows.some(row=>row.id===id))return selection;
 const ids=new Set(selection??rows.map(row=>row.id));
 if(ids.has(id))ids.delete(id);else ids.add(id);
 return [...ids];
}
const known=new Set(["STATUS_ENABLE","STATUS_DISABLE","STATUS_PENDING_CONFIRM","STATUS_PENDING_VERIFIED","STATUS_CONFIRM_FAIL","STATUS_CONFIRM_FAIL_END"]);
function amounts(rows:BusinessScopeRow[],field:"spend"|"basicSpend"|"gmvSpend"){
 const sums=new Map<string,number>();let count=0;
 for(const row of rows){
  const value=row[field];if(value==null||!Number.isFinite(value)||!row.currency)continue;
  sums.set(row.currency,(sums.get(row.currency)??0)+value);count++;
 }
 return {totals:[...sums].sort(([a],[b])=>a.localeCompare(b)).map(([currency,total])=>({currency,total})),count};
}
export function summarizeSelectedBusinessRows<T extends BusinessScopeRow>(rows:T[]){
 const spend=amounts(rows,"spend"),basic=amounts(rows,"basicSpend"),gmv=amounts(rows,"gmvSpend");
 const gaps={noRows:0,missingCurrency:0,requestError:0,unauthorized:0,directoryOnly:0,pendingApproval:0,other:0};
 for(const row of rows)if(!row.complete){
  if(row.reason==="noRows")gaps.noRows++;else if(row.reason==="missingCurrency")gaps.missingCurrency++;
  else if(row.reason==="requestError")gaps.requestError++;else if(row.reason==="unauthorized")gaps.unauthorized++;else if(row.reason==="directoryOnly")gaps.directoryOnly++;else if(row.reason==="pendingApproval")gaps.pendingApproval++;else gaps.other++;
 }
 return {
  count:rows.length,active:rows.filter(row=>row.status==="STATUS_ENABLE").length,
  statusChecked:rows.filter(row=>row.status!=null&&known.has(row.status)).length,
  spendChecked:rows.filter(row=>row.complete&&row.spend!=null&&!!row.currency).length,
  partial:rows.filter(row=>!row.complete).length,
  spend:spend.totals,basicSpend:basic.totals,gmvSpend:gmv.totals,basicRows:basic.count,gmvRows:gmv.count,
  hasSourceBreakdown:rows.some(row=>row.basicSpend!==undefined||row.gmvSpend!==undefined),
  gaps
 };
}

export type BusinessAccountStatusFilter="all"|"active"|"inactive"|"missing"|"unknown"|"pending";
export function matchesBusinessAccountStatus(row:BusinessScopeRow,filter:BusinessAccountStatusFilter){
 const isPending=row.reason==="pendingApproval"||!!row.status?.startsWith("STATUS_PENDING_");
 switch(filter){
  case "all":return true;
  case "active":return row.status==="STATUS_ENABLE";
  case "pending":return isPending;
  case "inactive":return !isPending&&row.status!==null&&known.has(row.status)&&row.status!=="STATUS_ENABLE";
  case "unknown":return !isPending&&(row.status===null||!known.has(row.status));
  case "missing":return !row.complete;
 }
}
export function canOpenBusinessPerformance(reason:string|null|undefined){
 return reason!=="directoryOnly"&&reason!=="pendingApproval"&&reason!=="unauthorized";
}
