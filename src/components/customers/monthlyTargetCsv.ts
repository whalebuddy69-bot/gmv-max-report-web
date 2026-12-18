export type TargetCurrency = "THB" | "USD";
export type MonthlyTargetEntry = { key:string; currency:TargetCurrency; amount:number };
const schemaHeader=["month","platform","key","currency","target"];
export function targetAmount(s:string):number|null {
  const v=s.trim();
  return /^\d{1,12}(?:\.\d{1,2})?$/.test(v)&&Number(v)<=999999999999.99?Number(v):null;
}
export function parseMonthlyTargetsCsv(raw:string, month:string, platform:string, keys:Set<string>):MonthlyTargetEntry[]{
  const lines=raw.replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim());
  const fields=(line:string)=>line.split(",").map(s=>s.trim().replace(/^"([^"]*)"$/,"$1"));
  const header=fields(lines.shift()??"").map(x=>x.toLowerCase());
  if(header.length!==schemaHeader.length||header.some((x,i)=>x!==schemaHeader[i]))throw new Error("หัวตารางต้องเป็น month,platform,key,currency,target");
  if(!lines.length||lines.length>200)throw new Error("ไฟล์ต้องมี 1–200 รายการ");
  const seen=new Set<string>();
  return lines.map((line,i)=>{
    const parts=fields(line);
    const [m,p,key,currency,rawAmount]=parts;
    const amount=targetAmount(rawAmount??"");
    const error=(message:string):never=>{throw new Error("แถว "+(i+2)+": "+message);};
    if(parts.length!==5) return error("ต้องมี 5 คอลัมน์");
    if(m!==month||p?.toLowerCase()!==platform)return error("เดือนหรือแพลตฟอร์มไม่ตรงกับที่เลือก");
    if(!key||!keys.has(key))return error("ไม่พบรหัสร้านหรือบัญชี");
    if(seen.has(key))return error("รหัสร้านหรือบัญชีซ้ำ");
    if(currency!=="THB"&&currency!=="USD")return error("สกุลเงินต้องเป็น THB หรือ USD");
    if(amount===null)return error("Target ต้องเป็นเลขไม่ติดลบ ไม่ใส่คอมมา และมีทศนิยมไม่เกินสองตำแหน่ง");
    seen.add(key);
    return {key,currency,amount};
  });
}
