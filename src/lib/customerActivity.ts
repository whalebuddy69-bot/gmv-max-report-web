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
