/** Local-only report integrity rules. Never fetch, log payloads, or persist data. */
type Obj=Record<string,unknown>;
type Range={from:string;to:string};
export type HealthIssue={tone:"warning"|"error";message:string;action:string};
export type HealthRecord={source:string;scope:string;range:string;checkedAt:number;fetchedAt:number|null;issues:HealthIssue[];checks:number;cross:"not-checked"|"matched"|"difference"};
export type HealthPeer={key:readonly unknown[];data:unknown;updatedAt:number};
const object=(v:unknown):Obj=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Obj:{};
const array=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const range=(v:unknown):Range|null=>{const a=object(v);return typeof a.from==="string"&&typeof a.to==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.from)&&/^\d{4}-\d{2}-\d{2}$/.test(a.to)?{from:a.from,to:a.to}:null;};
const equalRange=(a:Range|null,b:Range|null)=>!!a&&!!b&&a.from===b.from&&a.to===b.to;
const duration=(r:Range)=>(Date.parse(r.to)-Date.parse(r.from))/86400000+1;
const near=(a:number,b:number)=>Math.abs(a-b)<=Math.max(.05,Math.abs(a)*1e-5,Math.abs(b)*1e-5);
const ratioNear=(a:number,b:number)=>Math.abs(a-b)<=Math.max(.005,Math.abs(a)*1e-5,Math.abs(b)*1e-5);
const sameIds=(a:unknown[],b:unknown[])=>new Set(a).size===a.length&&new Set(b).size===b.length&&a.length===b.length&&a.every(id=>b.includes(id));
const idLabel=(v:unknown)=>typeof v==="string"&&/^\d{1,24}$/.test(v)?"บัญชีท้าย "+v.slice(-4):"บัญชีที่มีสิทธิ์";
const dates=(r:Range|null)=>r?r.from+" ถึง "+r.to:"ไม่ระบุช่วง";
const sourceNames:Record<string,string>={"account-summary":"TikTok · Overview","ads-campaigns":"Ads Manager · Campaign","ads-creatives":"Ads Manager · Creative","ads-campaign-statuses":"Ads Manager · Status","rankings":"Product · Creator rankings","product-campaigns":"Product · Campaign","product-campaign-creatives":"Product · Creative breakdown"};
export function inspectHealth(key:readonly unknown[],data:unknown,error:unknown,when:number,peers:HealthPeer[]=[]):HealthRecord|null{
 const root=key[0],kind=key[1],perf=root==="performance",summary=perf&&kind==="account-summary",report=perf&&kind==="report";
 const source=report?"TikTok · "+({ads:"Ads Manager",product:"Product GMV Max",live:"LIVE GMV Max"}[String(key[2])]??"Report"):perf?sourceNames[String(kind)]:root==="shop-insights-business-overview"?"Business Overview":root==="shop-binding-spend"?"Business Overview · Since Binding":root==="shop-insights-report"?"Shop Insights · GMV Max":root==="shop-insights-table"?"Shop Insights · หลายร้าน":root==="customer-activity-live"?"Ad Active":null;
 if(!source)return null;
 const advertiser=summary?key[2]:report?key[3]:perf?key[2]:undefined;
 const r=summary?range(key[3]):report?range(key[5]):root==="customer-activity-live"&&typeof key[2]==="string"?range({from:key[2],to:key[2]}):key.map(range).find(Boolean)??null;
 const prior=summary?range(key[4]):report?range(key[6]):null;
 const cohort=summary?key[5]==="current-campaigns":report&&key[2]==="ads"&&key.includes("same-campaigns");
 const d=object(data),timestamp=typeof d.fetchedAt==="string"?Date.parse(d.fetchedAt):NaN;
 const result:HealthRecord={source,scope:idLabel(advertiser)+(summary||report&&key[2]==="ads"?cohort?" · แคมเปญชุดเดียวกัน":" · ทั้งบัญชี":""),range:dates(r)+(prior?" · เทียบ "+dates(prior):""),checkedAt:when,fetchedAt:Number.isFinite(timestamp)?timestamp:null,issues:[],checks:0,cross:"not-checked"};
 const add=(tone:HealthIssue["tone"],message:string,action:string)=>{if(!result.issues.some(i=>i.message===message))result.issues.push({tone,message,action});};
 const unknown=()=>add("warning","ข้อมูลบางส่วนยังไม่ยืนยัน ไม่ใช่ยอดศูนย์","ตรวจแหล่งข้อมูล/สิทธิ์ และรอรอบข้อมูลครบ");
 const mismatch=(message:string)=>add("error",message,"ไม่ใช้ยอดที่ไม่สอดคล้องจนกว่าจะตรวจขอบเขตและต้นทาง");
 const check=(pass:boolean,message:string)=>{result.checks++;if(!pass)mismatch(message);};
 if(error!=null){
  const e=object(error),code=String(e.code??""),status=e.status;
  if(status===429||/THROTTL|BUSY|RATE_LIMIT/.test(code))add("warning","ต้นทางจำกัดคำขอหรือกำลังประมวลผล","รอรอบต่อไป ไม่ต้องรีเฟรชซ้ำ");
  else if(status===401||status===403||/AUTH|FORBIDDEN|NOT_CONFIGURED/.test(code))add("error","สิทธิ์หรือการเชื่อมต่อบัญชีไม่สำเร็จ","ตรวจสิทธิ์ TikTok/การเชื่อมต่อกับผู้ดูแล");
  else if(code==="REPORT_DATE_MISMATCH")mismatch("ช่วงวันที่ที่ได้รับไม่ตรงกับช่วงที่เลือก");
  else if(/UPSTREAM_DOWN|SERVICE_UNREACHABLE|TIMEOUT/.test(code))add("error","การเชื่อมต่อหรือคำขอรายงานไม่สำเร็จ","รอการเชื่อมต่อแล้วลองรีเฟรชครั้งเดียว");
  else add("error","อ่านรายงานไม่สำเร็จ","ตรวจหน้ารายงานเดิมหรือแจ้งผู้ดูแล");
  return result;
 }
 if(r)check(duration(r)>0,"ช่วงวันที่ไม่ถูกต้อง");
 if(r&&prior)check(duration(prior)>0&&duration(r)===duration(prior),"ช่วงเปรียบเทียบมีจำนวนวันไม่เท่ากัน");
 const verifyRatio=(t:Obj,a:string,b:string,c:string)=>{
  if(numeric(t[a])&&numeric(t[b])&&t[b]>0&&numeric(t[c]))check(ratioNear(t[c],t[a]/t[b]),c==="roas"?"ROAS ไม่ตรงกับ Revenue ÷ Cost":"ROI ไม่ตรงกับ GMV ÷ Cost");
  if(numeric(t[c])&&t[b]===0)mismatch("แสดงอัตราส่วนทั้งที่ตัวหารเป็นศูนย์");
 };
 const checkDays=(p:Obj,expected:Range|null)=>{
  if(!expected||!Array.isArray(p.days))return;
  const ds=array(p.days).map(v=>object(v).date);
  check(new Set(ds).size===ds.length&&ds.every(day=>typeof day==="string"&&day>=expected.from&&day<=expected.to),"พบวันซ้ำหรือวันที่นอกช่วงรายงาน");
 };
 if(summary||report){
  if(summary){check(d.adsComparisonBasis===key[5],"ขอบเขต Ads Manager ที่ได้รับไม่ตรงกับตัวเลือก");if(cohort&&!numeric(d.adsCohortCount))unknown();}
  if(report&&cohort){const ids=array(key[key.indexOf("same-campaigns")+1]);check(d.cohortCount===ids.length&&new Set(ids).size===ids.length,"จำนวนแคมเปญไม่ตรงกับชุดที่เลือก");}
  for(const [name,expected] of [["current",r],["comparison",prior]] as const){
   const p=object(d[name]),t=object(p.totals);checkDays(p,expected);
   if(!numeric(t.spend))unknown();
   if(summary){
    const c=object(p.coverage),s=object(p.sources),a=object(s.ads),g=object(s.product),l=object(s.live);
    if(c.ads!==true||!numeric(c.stores)||c.product!==c.stores||c.live!==c.stores)unknown();
    else if(numeric(t.spend)&&numeric(a.spend)&&numeric(g.spend)&&numeric(l.spend))check(near(t.spend,a.spend+g.spend+l.spend),"ค่าใช้จ่ายรวมไม่ตรงกับ Ads + Product + LIVE");
    if(numeric(a.spend)&&numeric(object(p.adsMetrics).spend))check(near(a.spend,object(p.adsMetrics).spend as number),"ค่าใช้จ่าย Ads ในสรุปไม่ตรงกับตัวชี้วัด");
    verifyRatio(t,"gmv","spend","roi");
    if(numeric(c.stores)&&c.stores>0&&(object(p.sourceRoiComplete).product===false||object(p.sourceRoiComplete).live===false))unknown();
   }else if(key[2]==="ads"){
    if(key.includes("shop-commerce")&&(!numeric(t.revenue)||!numeric(t.purchase)))unknown();
    verifyRatio(t,"revenue","spend","roas");
   }else{if(!numeric(t.gmv)||p.sourceRoiComplete===false)unknown();verifyRatio(t,"gmv","spend","roi");}
  }
 }
 if(perf&&(kind==="ads-campaigns"||kind==="product-campaigns")&&Array.isArray(data)){
  const rows=array(data),ids=rows.map(v=>object(v).id);check(ids.every(id=>typeof id==="string")&&new Set(ids).size===ids.length,"พบรหัสแคมเปญซ้ำหรือไม่ถูกต้อง");
  if(rows.some(v=>!numeric(object(object(v).values).spend)))unknown();
 }
 if(kind==="product-campaign-creatives"){check(d.campaignId===key[5],"รายละเอียดไม่ตรงกับแคมเปญที่เลือก");if(d.status==="partial"||numeric(d.checkedPairs)&&numeric(d.totalPairs)&&d.checkedPairs<d.totalPairs)unknown();}
 if(kind==="ads-campaign-statuses"){const ids=array(key[3]),returned=array(d.statuses).map(v=>object(v).id);check(sameIds(ids,returned),"สถานะแคมเปญไม่ตรงกับชุดรหัสที่ขอ");if(d.incomplete===true||array(d.statuses).some(x=>["unknown","enabled_unknown"].includes(String(object(x).status))))unknown();}
 if(kind==="rankings"&&key.includes("creators")&&d.creatorStatus!=="available")unknown();
 if(root==="shop-insights-business-overview"||root==="shop-binding-spend"||root==="customer-activity-live"){
  const actual=range(d.range);if(r)check(equalRange(r,actual),"วันที่รายงานไม่ตรงกับช่วงที่เลือก");
  const rows=array(d.accountRows??d.rows);if(rows.some(v=>object(v).complete!==true))unknown();
 }
 // Compare only independent already-loaded responses with exact matching scopes.
 // Current campaign report ↔ campaign table, both use the same exact campaign ID set.
 // Whole-account summary ↔ whole-account Ads report; cohort summary lacks exact IDs and is NOT assumed matching.
 const peerWindow=15_000;
 const compare=(a:unknown,b:unknown)=>{
  if(!numeric(a)||!numeric(b))return;
  result.checks++;
  if(near(a,b)){if(result.cross==="not-checked")result.cross="matched";}
  else {result.cross="difference";add("warning","ยอดจากรายงานที่มีขอบเขตตรงกันยังต่างกัน","อาจเกิดจากต้นทางอัปเดตคนละเวลา ให้ตรวจรอบถัดไปก่อนใช้ตัวเลข");}
 };
 for(const peer of peers){
  if(Math.abs(peer.updatedAt-when)>peerWindow)continue;
  const k=peer.key;if(k[0]!=="performance")continue;
  const pd=object(peer.data);
  if(report&&key[2]==="ads"&&cohort&&k[1]==="ads-campaigns"&&k[2]===advertiser&&equalRange(r,range(k[3]))){
   const ids=array(key[key.indexOf("same-campaigns")+1]),rows=array(peer.data);
   if(sameIds(ids,rows.map(v=>object(v).id))&&d.cohortCount===ids.length){
    const vals=rows.map(v=>object(object(v).values).spend);
    if(vals.every(numeric))compare(object(object(d.current).totals).spend,vals.reduce((a,b)=>a+b,0));
   }
  }
  if(summary&&!cohort&&k[1]==="report"&&k[2]==="ads"&&k[3]===advertiser&&!k.includes("same-campaigns")&&equalRange(r,range(k[5]))&&equalRange(prior,range(k[6]))&&d.adsComparisonBasis==="all-account"){
   for(const period of ["current","comparison"]){const source=object(object(object(d[period]).sources).ads);if(object(object(d[period]).coverage).ads===true)compare(source.spend,object(object(pd[period]).totals).spend);}
  }
 }
 return result;
}
export function healthTone(record:HealthRecord,now:number):"error"|"warning"|"ok"|"unchecked"{
 if(record.issues.some(i=>i.tone==="error"))return "error";
 if(record.issues.length||now-(record.fetchedAt??record.checkedAt)>5*60_000)return "warning";
 return record.checks>0?"ok":"unchecked";
}
