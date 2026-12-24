import {useEffect,useSyncExternalStore} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {inspectHealth,type HealthRecord,type HealthPeer} from "@/lib/dataHealth";
import {useAuthStore} from "@/store/authStore";
let records:HealthRecord[]=[];let owner:number|undefined;
const entries=new Map<string,HealthRecord>(),listeners=new Set<()=>void>();
const publish=()=>{records=[...entries.values()].sort((a,b)=>b.checkedAt-a.checkedAt);listeners.forEach(fn=>fn());};
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function useDataHealth(){return useSyncExternalStore(subscribe,()=>records,()=>records);}
export function useDataHealthObserver(userId:number|undefined){
 const client=useQueryClient();const session=useAuthStore(s=>s.token);
 useEffect(()=>{
  owner=userId;entries.clear();publish();if(userId===undefined)return;
  const cache=client.getQueryCache(),trusted=new Set<string>(),started=new Set<string>();
  const stop=cache.subscribe(event=>{
   if(owner!==userId||useAuthStore.getState().token!==session||event.type!=="updated")return;
   const q=event.query;
   const monitored=inspectHealth(q.queryKey,undefined,{code:"pending"},Date.now())!==null;
   if(!monitored)return;
   if(event.action.type==="fetch"){started.add(q.queryHash);return;}
   if(event.action.type!=="success"&&event.action.type!=="error")return;
   // Ignore in-flight results started before login (or before observer attached).
   if(!started.delete(q.queryHash))return;
   if(event.action.type==="success"&&event.action.manual)return;
   if(event.action.type==="success"){trusted.delete(q.queryHash);trusted.add(q.queryHash);if(trusted.size>80){const first=trusted.keys().next().value;if(first!==undefined)trusted.delete(first);}}else trusted.delete(q.queryHash);
   // Only responses received during this authenticated observer session; no old cache on sign-in.
   const currentTime=Date.now();
   const candidates=cache.getAll().filter(x=>trusted.has(x.queryHash)&&x.state.status==="success"&&currentTime-x.state.dataUpdatedAt<=15_000);
   const peers:HealthPeer[]=candidates.map(x=>({key:x.queryKey,data:x.state.data,updatedAt:x.state.dataUpdatedAt}));
   const update=(query:typeof q,error:unknown)=>{
    const record=inspectHealth(query.queryKey,query.state.data,error,error?currentTime:query.state.dataUpdatedAt,peers.filter(p=>p.key!==query.queryKey));
    if(!record)return;
    entries.delete(query.queryHash);entries.set(query.queryHash,record);
    if(entries.size>80){const first=entries.keys().next().value;if(first!==undefined)entries.delete(first);}
   };
   update(q,event.action.type==="error"?q.state.error:null);
   // Re-evaluate recently received report/summary peers once an independent response arrives.
   if(event.action.type==="success")for(const x of candidates)if(x!==q&&x.queryKey[0]==="performance"&&["report","account-summary"].includes(String(x.queryKey[1])))update(x,null);
   publish();
  });
  return()=>{stop();trusted.clear();started.clear();if(owner===userId){owner=undefined;entries.clear();publish();}};
 },[client,userId,session]);
}
