import {useSyncExternalStore} from "react";
import {bangkokToday} from "./customerActivity";

/** All mounted observers use the same day and midnight timer; resume after sleep. */
export function createBangkokClock(watchResume: (sync:()=>void)=>()=>void){
 let date=bangkokToday();
 let timer:ReturnType<typeof setTimeout>|undefined;
 let stopResume:(()=>void)|undefined;
 const listeners=new Set<()=>void>();
 function sync(){
  if(timer!==undefined)clearTimeout(timer);
  const next=bangkokToday();
  if(next!==date){date=next; for(const listener of [...listeners])listener();}
  // Asia/Bangkok is UTC+7: tonight's local midnight is 17:00 UTC on this local date.
  if(listeners.size)timer=setTimeout(sync,Math.max(1,Date.parse(`${date}T17:00:00Z`)-Date.now()));
 }
 function subscribe(listener:()=>void){
  listeners.add(listener);
  if(listeners.size===1){stopResume=watchResume(sync);sync();}
  return ()=>{
   listeners.delete(listener);
   if(!listeners.size){
    if(timer!==undefined)clearTimeout(timer);
    timer=undefined;
    stopResume?.();stopResume=undefined;
   }
  };
 }
 return {subscribe,getSnapshot:()=>date};
}

const clock=createBangkokClock(sync=>{
 const onVisibility=()=>{if(document.visibilityState==="visible")sync();};
 window.addEventListener("focus",sync);
 document.addEventListener("visibilitychange",onVisibility);
 return ()=>{window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",onVisibility);};
});
export function useBangkokToday(){return useSyncExternalStore(clock.subscribe,clock.getSnapshot,clock.getSnapshot);}
