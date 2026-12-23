import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {QueryClient,QueryObserver} from "@tanstack/react-query";
import {createBangkokClock} from "./bangkokClock";
import {customerActivityQueryKey} from "./customerActivity";

describe("shared Bangkok daily clock",()=>{
 beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date("2026-12-23T16:59:59.999Z"));});
 afterEach(()=>vi.useRealTimers());
 it("changes both observers at Thai midnight using one clock and timer",()=>{
  const cleanup=vi.fn(),watch=vi.fn(()=>cleanup);
  const clock=createBangkokClock(watch);
  const a=vi.fn(()=>clock.getSnapshot()),b=vi.fn(()=>clock.getSnapshot());
  const stopA=clock.subscribe(a),stopB=clock.subscribe(b);
  expect(clock.getSnapshot()).toBe("2026-12-23");
  expect(watch).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(1);
  expect(clock.getSnapshot()).toBe("2026-12-24");
  expect(a).toHaveReturnedWith("2026-12-24");
  expect(b).toHaveReturnedWith("2026-12-24");
  expect(vi.getTimerCount()).toBe(1);
  stopA();expect(vi.getTimerCount()).toBe(1);
  stopB();expect(vi.getTimerCount()).toBe(0);expect(cleanup).toHaveBeenCalledTimes(1);
 });
 it("catches up on resume and on re-subscription after being unmounted",()=>{
  let resume:()=>void=()=>{};
  const cleanup=vi.fn(),watch=vi.fn((cb:()=>void)=>{resume=cb;return cleanup;});
  const clock=createBangkokClock(watch);
  const changed=vi.fn(),stop=clock.subscribe(changed);
  vi.setSystemTime(new Date("2026-12-25T08:00:00Z"));resume();
  expect(clock.getSnapshot()).toBe("2026-12-25");
  expect(changed).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(1);
  stop();
  vi.setSystemTime(new Date("2026-12-26T08:00:00Z"));
  const stopAgain=clock.subscribe(changed);
  expect(clock.getSnapshot()).toBe("2026-12-26");
  expect(watch).toHaveBeenCalledTimes(2);
  stopAgain();expect(cleanup).toHaveBeenCalledTimes(2);expect(vi.getTimerCount()).toBe(0);
 });
});
it("late previous-day response cannot replace the new day's query",async()=>{
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
 const oldKey=customerActivityQueryKey(1,"2026-12-23"),newKey=customerActivityQueryKey(1,"2026-12-24");
 let resolveOld:(value:string)=>void=()=>{},resolveNew:(value:string)=>void=()=>{};
 const oldPromise=new Promise<string>(resolve=>{resolveOld=resolve;});
 const newPromise=new Promise<string>(resolve=>{resolveNew=resolve;});
 const observer=new QueryObserver(client,{queryKey:oldKey,queryFn:()=>oldPromise});
 const stop=observer.subscribe(()=>{});
 observer.setOptions({queryKey:newKey,queryFn:()=>newPromise,placeholderData:undefined});
 expect(observer.getCurrentResult().data).toBeUndefined();
 resolveOld("previous");await oldPromise;await Promise.resolve();
 expect(observer.getCurrentResult().data).toBeUndefined();
 resolveNew("current");await newPromise;await Promise.resolve();
 expect(observer.getCurrentResult().data).toBe("current");
 stop();client.clear();
});
