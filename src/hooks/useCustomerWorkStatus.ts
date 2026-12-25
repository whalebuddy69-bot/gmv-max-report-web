import {useEffect,useState} from "react";
import {readWorkMarks,writeWorkMarks,type WorkMarks} from "@/lib/customerWorkStatus";
const storage=()=>{try{return window.localStorage;}catch{return undefined;}};
const event="wb-customer-work-changed";
export function useCustomerWorkStatus(userId:number,today:string){
 const [state,setState]=useState(()=>({userId,today,marks:readWorkMarks(storage(),userId,today),failed:false}));
 useEffect(()=>{
  const sync=()=>setState({userId,today,marks:readWorkMarks(storage(),userId,today),failed:false});
  sync();window.addEventListener(event,sync);window.addEventListener("storage",sync);
  return()=>{window.removeEventListener(event,sync);window.removeEventListener("storage",sync);};
 },[userId,today]);
 const marks=state.userId===userId&&state.today===today?state.marks:{};
 const setDone=(id:string,done:boolean)=>{
  if(!/^\d{1,24}$/.test(id))return;
  const next:WorkMarks={...readWorkMarks(storage(),userId,today)};
  if(done)next[id]=Date.now();else delete next[id];
  const ok=writeWorkMarks(storage(),userId,today,next);
  if(ok){setState({userId,today,marks:next,failed:false});window.dispatchEvent(new Event(event));}
  else setState({userId,today,marks,failed:true});
 };
 return {marks,setDone,failed:state.userId===userId&&state.today===today&&state.failed};
}
