import {activityStatus,type ActivitySpend} from "./customerActivity";
export type WorkFilter="all"|"open"|"done";
export type WorkMarks=Record<string,number>;
type StorageLike=Pick<Storage,"getItem"|"setItem">;
const key=(userId:number)=>`wb-customer-work-v1:${userId}`;
export function readWorkMarks(storage:StorageLike|undefined,userId:number,today:string):WorkMarks{
 try{
  const d=JSON.parse(storage?.getItem(key(userId))??"null");
  if(!d||d.date!==today||!d.marks||typeof d.marks!=="object")return {};
  return Object.fromEntries(Object.entries(d.marks).filter((entry):entry is [string,number]=>/^\d{1,24}$/.test(entry[0])&&typeof entry[1]==="number"&&Number.isFinite(entry[1])&&entry[1]>0));
 }catch{return {};}
}
export function writeWorkMarks(storage:StorageLike|undefined,userId:number,today:string,marks:WorkMarks){
 if(!storage)return false;
 try{storage.setItem(key(userId),JSON.stringify({date:today,marks}));return true;}catch{return false;}
}
export function isWorkDone(mark:number|undefined,latestEmail?:string){
 if(!mark)return false;
 const received=latestEmail?Date.parse(latestEmail):NaN;
 return !Number.isFinite(received)||received<=mark;
}
export function matchWorkFilter(row:ActivitySpend,filter:WorkFilter,done:boolean,stale:boolean){
 if(filter==="all")return true;
 if(stale||activityStatus(row)!=="inactive")return false;
 return filter==="done"?done:!done;
}
