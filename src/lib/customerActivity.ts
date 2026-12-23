export type ActivityStatus="active"|"inactive"|"unknown";
export type ActivitySpend={spend:number|null;complete:boolean;reason?:string|null};
export function activityStatus(row:ActivitySpend):ActivityStatus {
 if(row.spend!==null&&row.spend>0)return "active";
 if(row.complete&&row.spend===0)return "inactive";
 if(row.reason==="noRows")return "inactive";
 return "unknown";
}
export function bangkokToday(now=new Date()){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);}

export function focusedInactiveCount(rows:(ActivitySpend&{id:string})[],focused:string[]){const ids=new Set(focused);return rows.filter(r=>ids.has(r.id)&&activityStatus(r)==="inactive").length;}

export type FocusedAlertState = {kind:"fresh"|"stale"|"unavailable"|"pending";count:number|null};
export function focusedAlertState(rows: (ActivitySpend&{id:string})[]|undefined,focused:string[],isError:boolean):FocusedAlertState{
 const count=rows?focusedInactiveCount(rows,focused):null;
 return {kind:isError?(rows?"stale":"unavailable"):(rows?"fresh":"pending"),count};
}
export function focusedAlertLabel(alert:FocusedAlertState):string {
 if(alert.kind==="fresh")return `${alert.count} บัญชี Focus Inactive วันนี้`;
 return alert.kind==="stale"?`ยังตรวจสอบสถานะล่าสุดไม่ได้ · รอบล่าสุด ${alert.count} บัญชี Focus Inactive`:"ยังตรวจสอบสถานะล่าสุดไม่ได้";
}
export const customerActivityQueryKey=(userId:number|undefined,today:string)=>["customer-activity-live",userId,today] as const;
export function isCustomerActivityRange(range:{from:string;to:string},today:string){return range.from===today&&range.to===today;}
