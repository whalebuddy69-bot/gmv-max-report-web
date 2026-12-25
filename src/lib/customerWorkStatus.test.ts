import {describe,it,expect} from "vitest";
import {readWorkMarks,writeWorkMarks,isWorkDone,matchWorkFilter} from "./customerWorkStatus";
const storage=()=>{const map=new Map<string,string>();return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}}};
describe("Watchlist work tracking",()=>{
 it("persists marks for today's user and clears scope on a new day",()=>{
  const s=storage();expect(writeWorkMarks(s,1,"2026-12-25",{"1":123})).toBe(true);expect(readWorkMarks(s,1,"2026-12-25")).toEqual({"1":123});expect(readWorkMarks(s,2,"2026-12-25")).toEqual({});expect(readWorkMarks(s,1,"2026-12-26")).toEqual({});
 });
 it("new email after work was resolved reopens the task",()=>{
  const mark=Date.parse("2026-12-25T05:00:00Z");expect(isWorkDone(mark,"2026-12-25T04:00:00Z")).toBe(true);expect(isWorkDone(mark,"2026-12-25T06:00:00Z")).toBe(false);
 });
 it("only inactive accounts match the filters and stale reports do not claim resolution",()=>{
  const inactive={spend:0,complete:true},active={spend:10,complete:true},unknown={spend:null,complete:false};
  expect(matchWorkFilter(inactive,"open",false,false)).toBe(true);expect(matchWorkFilter(inactive,"done",true,false)).toBe(true);expect(matchWorkFilter(active,"done",true,false)).toBe(false);expect(matchWorkFilter(unknown,"open",false,false)).toBe(false);expect(matchWorkFilter(inactive,"done",true,true)).toBe(false);expect(matchWorkFilter(active,"all",false,false)).toBe(true);
 });
});
