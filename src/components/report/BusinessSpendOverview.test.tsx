import {beforeEach,describe,it,expect,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {BusinessSpendOverview} from "./BusinessSpendOverview";
const fixture=vi.hoisted(()=>({
 options:[] as {queryKey:unknown[];queryFn:(context:{signal:AbortSignal})=>Promise<unknown>}[],get:vi.fn(),range:{from:"2026-12-10",to:"2026-12-12"},spend:undefined as {currency:string;total:number}[]|undefined,accountRows:undefined as {id:string;name:string;status:string|null;currency:string|null;spend:number|null;complete:boolean}[]|undefined,
}));
vi.mock("@/lib/bangkokClock",()=>({useBangkokToday:()=>"2026-12-23"}));
vi.mock("@tanstack/react-query",()=>({useQuery:(options:typeof fixture.options[number])=>{fixture.options.push(options);return {data:fixture.options.length===1&&fixture.spend?{active:1,statusChecked:1,spendChecked:1,authorized:1,businessAccountCount:2,gaps:{noRows:1,missingCurrency:0,invalidReport:0,requestError:0},spend:fixture.spend,accountRows:fixture.accountRows,fetchedAt:"2026-12-23T10:00:00Z",range:fixture.range}:undefined,isFetching:false,isSuccess:false,isError:false,refetch:vi.fn()};}}));
vi.mock("@/api/client",async(importOriginal)=>{
 const real=await importOriginal<typeof import("@/api/client")>();return {...real,http:{get:fixture.get}};
});
const selected={kind:"custom",from:"2026-12-10",to:"2026-12-12"} as const;
beforeEach(()=>{fixture.options.length=0;fixture.get.mockReset();fixture.spend=undefined;fixture.accountRows=undefined;fixture.range={from:selected.from,to:selected.to};});
describe("Business Overview selected dates",()=>{
 it("renders exact custom dates and distinguishes table periods",()=>{
  const markup=renderToStaticMarkup(<BusinessSpendOverview period={selected} onPeriodChange={()=>{}} showAllAccounts/>);
  expect(markup).toContain("2026-12-10 ถึง 2026-12-12");
  expect(markup).toContain("10 ธ.ค. 2569 ถึง 12 ธ.ค. 2569");
  expect(markup).toContain('aria-label="วันเริ่มต้น Business Overview"');
  expect(markup).toContain('value="2026-12-10"');
  expect(markup).toContain('value="2026-12-12"');
  expect(markup).toContain('max="2026-12-23"');
  expect(markup).toContain("2026-12-01 ถึง 2026-12-12");
  expect(markup).toContain("2026-11-01 ถึง 2026-11-12");
  expect(markup).toContain("Ad Spending by Quarter · ปี 2026");
 });
 it("fetches and re-fetches the exact selected endpoints; rejects mismatched response",async()=>{
  renderToStaticMarkup(<BusinessSpendOverview period={selected} onPeriodChange={()=>{}}/>);
  const overview=fixture.options[0]!;
  expect(overview.queryKey).toEqual(["shop-insights-business-overview",fixture.range,0]);
  fixture.get.mockImplementation(()=>Promise.resolve({data:{active:0,statusChecked:0,spendChecked:0,gaps:{noRows:0,missingCurrency:0,invalidReport:0,requestError:0},authorized:0,businessAccountCount:0,spend:[],fetchedAt:"2026-12-23T10:00:00Z",range:fixture.range}}));
  const signal=new AbortController().signal;
  await overview.queryFn({signal});await overview.queryFn({signal});
  expect(fixture.get.mock.calls.map(call=>call[1].params)).toEqual([fixture.range,fixture.range]);
  fixture.range={from:"2026-12-01",to:"2026-12-12"};
  await expect(overview.queryFn({signal})).rejects.toMatchObject({code:"REPORT_DATE_MISMATCH"});
 });
 it("keeps existing quarter selector and current quarter exact date range",()=>{
  const markup=renderToStaticMarkup(<BusinessSpendOverview period="2026-Q4" onPeriodChange={()=>{}}/>);
  expect(markup).toContain('aria-label="เลือก Quarter"');
  expect(markup).toContain('value="2026-Q3"');
  expect(markup).toContain("2026-10-01 ถึง 2026-12-23");
  expect(fixture.options[0]!.queryKey).toEqual(["shop-insights-business-overview",{from:"2026-10-01",to:"2026-12-23"},0]);
 });
});

describe("fixed THB to USD equivalent",()=>{
 const render=(spend:{currency:string;total:number}[]|undefined)=>{
  fixture.options.length=0;fixture.spend=spend;
  return renderToStaticMarkup(<BusinessSpendOverview period={selected} onPeriodChange={()=>{}}/>);
 };
 it("converts only the THB total with the fixed 33 rate, preserving source and partial labels",()=>{
  const markup=render([{currency:"THB",total:10107784},{currency:"USD",total:123}]);
  expect(markup).toContain("≈ US$306,296.48");expect(markup).toContain("1 USD = ฿33.00");
  expect(markup).toContain("THB");expect(markup).toContain("$123.00");
  expect(markup.match(/wsi-spend-usd/g)).toHaveLength(1);
  expect(markup).toContain("ไม่แทนค่าที่ขาดด้วยศูนย์");
 });
 it("shows zero, not missing, and updates equivalent with new report data",()=>{
  expect(render([{currency:"THB",total:0}])).toContain("≈ US$0.00");
  expect(render([{currency:"THB",total:330}])).toContain("≈ US$10.00");
 });
 it("no conversion if report is missing or has no THB value",()=>{
  for(const spend of [undefined,[],[{currency:"USD",total:33}]]){
   expect(render(spend)).not.toContain("wsi-spend-usd");
  }
 });
});

it("renders searchable account selector with all accounts checked by default and an explicitly whole-BC lower table",()=>{
 fixture.spend=[{currency:"THB",total:330}];fixture.accountRows=[
  {id:"1",name:"Account A",status:"STATUS_ENABLE",currency:"THB",spend:330,complete:true},
  {id:"2",name:"Account B",status:"STATUS_DISABLE",currency:"THB",spend:null,complete:false}
 ];
 const markup=renderToStaticMarkup(<BusinessSpendOverview period={selected} onPeriodChange={()=>{}} showAllAccounts/>);
 expect(markup).toContain("เลือก Ad Accounts · All Ad Accounts");
 expect(markup).toContain("ค้นหา Ad Accounts สำหรับ Business Overview");
 expect(markup).toMatch(/aria-label="เลือกบัญชี Account A \(1\)" checked/);
 expect(markup).toMatch(/aria-label="เลือกบัญชี Account B \(2\)" checked/);
 expect(markup).toContain("เลือกทั้งหมด");
 expect(markup).toContain("ล้างที่เลือก");
 expect(markup).toContain("ไม่ใช้ตัวกรอง Business Overview");
 expect(markup).toContain("≈ US$10.00");
 expect(fixture.options[0]!.queryKey).toEqual(["shop-insights-business-overview",fixture.range,0]);
});
