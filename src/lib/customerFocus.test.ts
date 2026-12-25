import {describe,it,expect} from "vitest";
import {customerFocusKey,readCustomerFocus,writeCustomerFocus,missingCustomerFocus} from "./customerFocus";
function fakeStorage(){
 const data=new Map<string,string>();
 return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};
}
describe("saved Focus Accounts",()=>{
 it("restores selected IDs after reopening and isolates users",()=>{
  const storage=fakeStorage();
  expect(writeCustomerFocus(storage,100,["9000000000000000001","9000000000000000002"])).toBe(true);
  expect(readCustomerFocus(storage,100)).toEqual({ids:["9000000000000000001","9000000000000000002"],saved:true});
  expect(readCustomerFocus(storage,101)).toEqual({ids:[],saved:true});
  writeCustomerFocus(storage,100,["9000000000000000002"]);
  expect(readCustomerFocus(storage,100).ids).toEqual(["9000000000000000002"]);
 });
 it("preserves selections while a partial report is loading",()=>{
  expect(missingCustomerFocus(["1","2"],[{id:"2"}])).toEqual(["1"]);
  expect(missingCustomerFocus(["1","2"],[])).toEqual(["1","2"]);
 });
 it("keeps original v1 storage and validates IDs",()=>{
  const storage=fakeStorage();storage.setItem(customerFocusKey(100),JSON.stringify(["1","1","invalid","2"]));
  expect(readCustomerFocus(storage,100).ids).toEqual(["1","2"]);
 });
 it("reports a blocked or corrupt storage rather than claiming a save",()=>{
  const disabled={getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}};
  expect(readCustomerFocus(disabled,100).saved).toBe(false);
  expect(writeCustomerFocus(disabled,100,["1"])).toBe(false);
  expect(writeCustomerFocus(fakeStorage(),undefined,["1"])).toBe(false);
 });
});
