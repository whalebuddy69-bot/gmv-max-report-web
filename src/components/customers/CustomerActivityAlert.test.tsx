import {describe,it,expect,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {CustomerActivityMonitor} from "./CustomerActivityMonitor";
import {AppShell} from "../layout/AppShell";
const fixture=vi.hoisted(()=>({
 focused:["1"],error:false,loading:false,rows:[{id:"1",name:"Test account",spend:0,currency:"THB",complete:true}] as {id:string;name:string;spend:number;currency:string;complete:boolean}[]|undefined,
}));
vi.mock("@/hooks/useCustomerActivity",()=>({
 useCustomerFocus:()=>({focused:fixture.focused,setFocused:vi.fn(),saved:true}),
 useCustomerActivity:()=>({today:"2026-12-24",q:{data:fixture.rows?{accountRows:fixture.rows,businessAccountCount:fixture.rows.length,fetchedAt:"2026-12-24T03:00:00Z"}:undefined,isError:fixture.error,isFetching:fixture.loading,error:new Error("fixture error"),refetch:vi.fn()}}),
}));
vi.mock("@/store/authStore",()=>({useAuthStore:(selector:(s:{user:{role:string;id:number}})=>unknown)=>selector({user:{role:"admin",id:1}})}));
vi.mock("@/hooks/useBudgetEmailAlerts",()=>({useBudgetEmailAlerts:()=>({data:{status:"available",syncedAt:"2026-12-24T03:00:00Z",alerts:[{advertiserId:"1",kind:"budget_exhausted",receivedAt:"2026-12-24T03:00:00Z"}]},isFetching:false,isError:false})}));
vi.mock("./FocusedDeliveryDiagnostic",()=>({FocusedDeliveryDiagnostic:()=>null}));
vi.mock("../layout/UserMenu",()=>({UserMenu:()=>null}));
vi.mock("@/hooks/useDataHealth",()=>({useDataHealthObserver:()=>{},useDataHealth:()=>[]}));
vi.mock("react-router-dom",()=>({
 NavLink:({children,to}:{children:React.ReactNode;to:string})=><a href={to}>{children}</a>,
 Link:({children,to}:{children:React.ReactNode;to:string})=><a href={to}>{children}</a>,
 Outlet:()=>null,
}));
function renderBoth(){return [renderToStaticMarkup(<AppShell/>),renderToStaticMarkup(<CustomerActivityMonitor userId={1} onPortfolio={()=>{}}/>)];}
describe("shared banner and navigation parity",()=>{
 it("fresh inactive → stale inactive → successful zero count",()=>{
  fixture.focused=["1"];fixture.error=false;fixture.loading=false;fixture.rows=[{id:"1",name:"Test account",spend:0,currency:"THB",complete:true}];
  for(const markup of renderBoth())expect(markup).toContain("1 บัญชี Focus Inactive วันนี้");
  fixture.error=true;
  for(const markup of renderBoth()){
   expect(markup).toContain("ยังตรวจสอบสถานะล่าสุดไม่ได้");expect(markup).toContain("รอบล่าสุด 1 บัญชี Focus Inactive");expect(markup).not.toContain("1 บัญชี Focus Inactive วันนี้");
  }
  fixture.error=false;fixture.rows[0]!.spend=10;
  for(const markup of renderBoth())expect(markup).not.toMatch(/ยังตรวจสอบสถานะล่าสุดไม่ได้|บัญชี Focus Inactive วันนี้/);
  fixture.error=true;
  for(const markup of renderBoth())expect(markup).toContain("รอบล่าสุด 0 บัญชี Focus Inactive");
  fixture.focused=[];
  for(const markup of renderBoth())expect(markup).not.toContain("ยังตรวจสอบสถานะล่าสุดไม่ได้");
 });
 it("new-day loading has no stale count; failure with no cache still warns",()=>{
  fixture.focused=["1"];fixture.rows=undefined;fixture.error=false;fixture.loading=true;
  const [,watchlist]=renderBoth();expect(watchlist).toContain("1 บัญชีที่เลือกติดตาม");expect(watchlist).toContain("Ad Account 1");expect(watchlist).toContain("รอข้อมูล");expect(watchlist).toContain("วงเงินเต็ม");expect(watchlist).toContain("จากอีเมล TikTok");
  for(const markup of renderBoth())expect(markup).not.toMatch(/ยังตรวจสอบสถานะล่าสุดไม่ได้|บัญชี Focus Inactive วันนี้/);
  fixture.error=true;fixture.loading=false;
  for(const markup of renderBoth())expect(markup).toContain("ยังตรวจสอบสถานะล่าสุดไม่ได้");
 });
});
