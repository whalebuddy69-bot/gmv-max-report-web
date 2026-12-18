import { useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { http, request } from "@/api/client";
import type { CustomerDirectoryRow } from "@/api/customers";
import { fetchPerformanceStores } from "@/api/performance";
import { parseMonthlyTargetsCsv, targetAmount, type MonthlyTargetEntry, type TargetCurrency } from "./monthlyTargetCsv";
import "./monthlyTargets.css";

type Platform="tiktok"|"facebook"|"shopee"|"google";
const response=z.object({entries:z.array(z.object({key:z.string(),currency:z.enum(["THB","USD"]),amount:z.number(),label:z.string().optional()}))});
const monthNow=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit"}).format(new Date());
const formatAmount=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
const explain=(e:unknown)=>e instanceof Error?e.message:"ไม่สามารถบันทึกได้";
export function fetchMonthlyTargets(signal:AbortSignal,month:string) {
  return request(response,"Monthly Targets",()=>http.get("/customers/targets",{params:{month,platform:"tiktok"},signal}));
}
export function MonthlyTargets({customers,platform="tiktok"}:{customers:CustomerDirectoryRow[];platform?:Platform}){
  const client=useQueryClient();
  const file=useRef<HTMLInputElement>(null);
  const [month,setMonth]=useState(monthNow);
  const [selected,setSelected]=useState("");
  const [shopAccount,setShopAccount]=useState("");
  const [currency,setCurrency]=useState<TargetCurrency>("THB");
  const [draft,setDraft]=useState("");
  const [problem,setProblem]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const accounts=useMemo(()=>[...new Map(customers.flatMap(c=>c.accounts.map(a=>[a.id,a] as const))).values()],[customers]);
  const shopQuery=useQuery({queryKey:["customer-target-shops",shopAccount],queryFn:({signal})=>fetchPerformanceStores(shopAccount,signal),
    enabled:platform==="tiktok"&&accounts.some(a=>a.id===shopAccount),retry:false});
  const query=useQuery({queryKey:["customer-targets",month],queryFn:({signal})=>fetchMonthlyTargets(signal,month),enabled:platform==="tiktok"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month),retry:false});
  const entries=query.data?.entries??[];
  const options=[...new Map([
    ...accounts.map(a=>({key:"account:"+a.id,label:a.name+" · บัญชีโฆษณา"})),
    ...customers.flatMap(c=>(c.shops??[]).map(shop=>({key:"shop:"+shop.advertiserId+":"+shop.storeId,label:c.name+" · TikTok Shop "+shop.storeId}))),
    ...entries.filter(e=>e.key.startsWith("shop:")&&e.label).map(e=>({key:e.key,label:e.label!})),
    ...(shopQuery.data??[]).map(shop=>({key:"shop:"+shopAccount+":"+shop.id,label:shop.name+" · TikTok Shop"})),
  ].map(o=>[o.key,o])).values()];
  const optionMap=new Map(options.map(o=>[o.key,o.label]));
  const keys=new Set(optionMap.keys());
  function select(key:string){
    const t=entries.find(x=>x.key===key);setSelected(key);setDraft(t?String(t.amount):"");setCurrency(t?.currency??"THB");setNotice("");setProblem("");
  }
  async function save(items:MonthlyTargetEntry[]){
    setBusy(true);setProblem("");setNotice("");
    try{
      const result=await request(response,"Monthly Targets",()=>http.put("/customers/targets",{month,platform:"tiktok",entries:items}));
      client.setQueryData(["customer-targets",month],(previous:typeof result|undefined)=>({
        entries:[...new Map([...(previous?.entries??[]),...result.entries].map(e=>[e.key,e])).values()],
      }));
      setNotice("บันทึกแล้ว "+items.length+" รายการ สำหรับ "+month);
    }catch(e){setProblem(explain(e));}
    finally{setBusy(false);}
  }
  function submit(event:FormEvent){
    event.preventDefault();
    const amount=targetAmount(draft);
    if(!keys.has(selected)||amount===null){setProblem("เลือกร้านหรือบัญชีและกรอกยอดไม่ติดลบ ไม่ใส่คอมมา ทศนิยมไม่เกินสองตำแหน่ง");return;}
    void save([{key:selected,currency,amount}]);
  }
  async function importCsv(csv:File|undefined){
    if(!csv)return;
    setProblem("");setNotice("");
    try{
      if(csv.size>100_000)throw new Error("กรุณาใช้ไฟล์ CSV ขนาดไม่เกิน 100 KB");
      const draftCsv=await csv.text();
      const accountIds=new Set(accounts.map(a=>a.id));
      const candidates=new Set(keys);
      // Shop keys from another authorized account are allowed into server
      // verification; TikTok must confirm the actual association before save.
      for(const match of draftCsv.matchAll(/shop:(\d{1,24}):(\d{1,24})/g)){
        if(match[1]&&accountIds.has(match[1]))candidates.add(match[0]);
      }
      await save(parseMonthlyTargetsCsv(draftCsv,month,"tiktok",candidates));
    }catch(e){setProblem(explain(e));}
    finally{if(file.current)file.current.value="";}
  }
  function downloadTemplate(){
    const rows=options.map(({key})=>[month,"tiktok",key,"THB",""].join(","));
    const url=URL.createObjectURL(new Blob(["\uFEFFmonth,platform,key,currency,target\r\n"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="whalebuddy-monthly-targets-"+month+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="wb-customer-card wb-targets" aria-labelledby="wb-monthly-targets-heading">
    <div className="wb-targets-heading"><div><h2 id="wb-monthly-targets-heading">Monthly Target</h2><p>บันทึกเป้าหมายรายร้านหรือบัญชีต่อเดือน แยกจากยอดใช้จ่ายจริง</p></div>
      {platform==="tiktok"&&<label>เดือน<input type="month" value={month} disabled={busy} onChange={e=>{if(!e.target.value)return;setMonth(e.target.value);select("");}} /></label>}</div>
    {platform!=="tiktok"?<p role="status">ยังไม่มีข้อมูลร้านหรือบัญชีที่เชื่อมสำหรับแพลตฟอร์มนี้</p>:<>
      <div className="wb-targets-form">
        <label>ค้นหาร้าน TikTok Shop จากบัญชี<select value={shopAccount} disabled={busy} onChange={e=>setShopAccount(e.target.value)}>
          <option value="">เลือกบัญชีเพื่อโหลดรายชื่อร้านจริง</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        {shopAccount&&<p className="wb-customer-note" role="status">{shopQuery.isFetching?"กำลังตรวจรายชื่อร้านกับ TikTok…":
          shopQuery.isError?"ยังโหลดร้านไม่ได้ ลองใหม่หรือเลือกบัญชีอื่น":
          shopQuery.data?.length?`พบ ${shopQuery.data.length} ร้าน เลือกร้านได้ที่ช่องเป้าหมายด้านล่าง`:"TikTok ไม่คืนร้านสำหรับบัญชีนี้"}</p>}
        {shopQuery.isError&&<button type="button" onClick={()=>void shopQuery.refetch()}>ลองโหลดร้านอีกครั้ง</button>}
      </div>
      <form className="wb-targets-form" onSubmit={submit}>
        <label>ร้าน / บัญชี<select value={selected} disabled={busy} onChange={e=>select(e.target.value)} required><option value="">เลือกร้าน / บัญชี</option>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
        <label>สกุลเงิน<select value={currency} disabled={busy} onChange={e=>setCurrency(e.target.value as TargetCurrency)}><option>THB</option><option>USD</option></select></label>
        <label>ยอดเป้าหมาย<input inputMode="decimal" placeholder="เช่น 25000" value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)} required /></label>
        <button type="submit" className="wb-customer-primary" disabled={busy||query.isError||!options.length}>{busy?"กำลังบันทึก…":"บันทึก Target"}</button>
      </form>
      <div className="wb-targets-upload"><button type="button" onClick={downloadTemplate} disabled={!options.length||busy}>ดาวน์โหลด CSV แม่แบบ</button><label>อัปโหลด CSV<input ref={file} type="file" accept=".csv,text/csv" disabled={busy||!options.length||query.isError} onChange={e=>void importCsv(e.target.files?.[0])}/></label></div>
      <p className="wb-customer-note">CSV: ใช้แม่แบบ เลือกร้านเพื่อเพิ่มในแม่แบบ กรอกยอด และลบแถวที่ยังไม่ตั้งเป้า ระบบจะอัปเดตเฉพาะรายการในไฟล์</p>
      {query.isError&&<p role="alert">อ่าน Target ไม่ได้: {explain(query.error)} <button type="button" onClick={()=>void query.refetch()}>ลองใหม่</button></p>}
      {problem&&<p role="alert" className="wb-targets-error">{problem}</p>}{notice&&<p role="status">{notice}</p>}
      {query.isPending?<p role="status">กำลังโหลด Target…</p>:entries.length>0?<div className="wb-targets-table"><table aria-label="เป้าหมายรายเดือน"><thead><tr><th>ร้าน / บัญชี</th><th>Target</th><th>จัดการ</th></tr></thead><tbody>{entries.map(e=><tr key={e.key}><td>{optionMap.get(e.key)??e.key}</td><td>{formatAmount.format(e.amount)} {e.currency}</td><td><button type="button" disabled={busy} onClick={()=>select(e.key)}>แก้ไข</button></td></tr>)}</tbody></table></div>:query.isSuccess?<p>ยังไม่ได้ตั้ง Target เดือนนี้</p>:null}
    </>}
  </section>;
}
