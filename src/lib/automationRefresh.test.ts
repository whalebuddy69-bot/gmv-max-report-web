import { QueryClient,QueryObserver } from "@tanstack/react-query";
import { expect,it,vi } from "vitest";
import { refreshMountedAutomationReads } from "./automationRefresh";

it("refreshes only mounted display reads for this operator without starting inactive scans or policy reads",async()=>{
  const queries=new QueryClient(),reads=vi.fn(async()=>({ok:true})),other=vi.fn(async()=>({ok:true}));
  const stops:Array<()=>void>=[];
  for(const key of [["campaigns-today",4,"scope"],["performance",4,"scope","campaign"],["live-discovery",4],
    ["cap-status",4,"scope"],["budget-status",4,"scope"],["budget-auto-status",4,"scope"],["campaigns-today",5,"scope"]]){
    const queryKey=["automation",...key],target=["campaigns-today","performance","live-discovery"].includes(String(key[0]))&&key[1]===4;
    queries.setQueryData(queryKey,{ok:true});
    const observer=new QueryObserver(queries,{queryKey,queryFn:target?reads:other,staleTime:Infinity});
    stops.push(observer.subscribe(()=>{}));
  }
  const inactive=vi.fn(async()=>({ok:true}));
  await queries.fetchQuery({queryKey:["automation","campaigns-today",4,"unmounted"],queryFn:inactive,staleTime:Infinity});
  inactive.mockClear();await refreshMountedAutomationReads(queries,4);
  expect(reads).toHaveBeenCalledTimes(3);expect(other).not.toHaveBeenCalled();expect(inactive).not.toHaveBeenCalled();
  expect(queries.getQueryState(["automation","campaigns-today",4,"unmounted"])?.isInvalidated).toBe(true);
  stops.forEach(stop=>stop());queries.clear();
});
