import { useState, type FormEvent } from "react";
import { ExternalLink, Users } from "lucide-react";
import { getCreatorFollowers, saveCreatorProfile, type CreatorFollowers, type RankEntry, type StoredCreatorProfile } from "@/api/performance";
import { creatorTier, creatorTiers, type CreatorTier } from "@/lib/creatorTier";
import "./creatorTier.css";

const number=new Intl.NumberFormat("th-TH",{maximumFractionDigits:1});
const tierName:Record<CreatorTier,string>={nano:"Nano",micro:"Micro",mid:"Mid+",starter:"ต่ำกว่า 1K",unknown:"ยังไม่จัด Tier"};
const marketplaceMessages = {
  not_connected: "ร้านนี้ยังไม่ได้เชื่อม TikTok One Creator Marketplace",
  identity_unverified: "ต้องยืนยันชื่อบัญชี TikTok ของ Creator ก่อน",
  not_found: "TikTok One ไม่พบชื่อบัญชีที่ตรงกับการค้นหา",
  unavailable: "อ่านยอดผู้ติดตามจาก TikTok One ไม่สำเร็จ",
};
const lookupDate = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" });
type Sort="sales"|"followers"|"views";
type Editor={id:string;profileUrl:string;verifiedPostUrl:string;checkedOn:string;followers:string;median:string;count:string;clips:string;verified:boolean};
function tierOf(profile?:StoredCreatorProfile|null){
  const n=profile?.followerCount;
  if(!profile||n==null)return "unknown";
  const tier=creatorTier(n);
  if(!profile.approximate)return tier;
  const low=Math.max(0,Math.ceil(n-profile.uncertainty));
  const high=Math.ceil(n+profile.uncertainty)-1;
  return creatorTier(low)===creatorTier(high)?tier:"unknown";
}
function parseClips(text:string){
  return text.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const [publishedOn,url,views,...extra]=line.trim().split(/\s+/);
    if(!publishedOn||!url||!views||extra.length||!/^\d[\d,]*$/.test(views))throw Error("กรอกหนึ่งคลิปต่อบรรทัดตามรูปแบบที่ระบุ");
    return {publishedOn,url,views:Number(views.replaceAll(",",""))};
  });
}

export function CreatorTierPanel({rows,currency,advertiserId,storeId}:{rows:RankEntry[];currency:string|null;advertiserId:string;storeId:string}) {
  const [saved,setSaved]=useState<Record<string,StoredCreatorProfile>>({});
  const [marketplace, setMarketplace] = useState<Record<string, CreatorFollowers>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [tier,setTier]=useState<CreatorTier|"all">("all");
  const [sort,setSort]=useState<Sort>("sales");
  const [edit,setEdit]=useState<Editor|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [error,setError]=useState("");
  const active=edit&&rows.find(row=>row.id===edit.id);
  const merged=rows.map(row=>{
    const profile=Object.hasOwn(saved,row.id)?saved[row.id]:row.profile;
    return {...row,profile,tier:tierOf(profile)};
  });
  const ranked=merged.filter(row=>tier==="all"||row.tier===tier).sort((a,b)=>{
    const value=(r:typeof a)=>sort==="followers"?r.profile?.followerCount:sort==="views"?r.profile?.medianViews:r.grossRevenue;
    return (value(b)??-1)-(value(a)??-1)||a.name.localeCompare(b.name,"th");
  });
  function open(row:typeof merged[number]){
    setError("");setFeedback("");
    setEdit({id:row.id,profileUrl:row.profile?.profileUrl??(row.profileHandle?"https://www.tiktok.com/@"+row.profileHandle:""),
      verifiedPostUrl:row.profile&&row.videoId?row.profile.profileUrl+"/video/"+row.videoId:(row.profileHandle&&row.videoId?"https://www.tiktok.com/@"+row.profileHandle+"/video/"+row.videoId:""),
      checkedOn:row.profile?.checkedOn??new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Bangkok"}).format(new Date()),
      followers:row.profile?.followerText??"",median:row.profile?.viewsSource==="manual-median"?String(row.profile.medianViews):"",
      count:row.profile?.viewsSource==="manual-median"?String(row.profile.clipCount??""):"",
      clips:row.profile?.clips.map(clip=>`${clip.publishedOn} ${clip.url} ${clip.views}`).join("\n")??"",verified:false});
  }
  async function checkFollowers(id: string, proof: string) {
    if (checking) return;
    setChecking(id);
    try {
      const result = await getCreatorFollowers(advertiserId, storeId, proof);
      setMarketplace(previous => ({ ...previous, [id]: result }));
    } catch {
      setMarketplace(previous => ({ ...previous, [id]: { status: "unavailable" } }));
    } finally {
      setChecking(null);
    }
  }
  async function save(event:FormEvent){
    event.preventDefault();
    if(!edit||!active?.profileProof||!edit.verified||busy)return;
    setBusy(true);setError("");
    try{
      const profile=await saveCreatorProfile(advertiserId,storeId,active.profileProof,{
        profileUrl:edit.profileUrl,verifiedPostUrl:edit.verifiedPostUrl,checkedOn:edit.checkedOn,
        followerText:edit.followers,verified:true,manualMedian:edit.median===""?null:Number(edit.median),
        manualCount:edit.count===""?null:Number(edit.count),clips:parseClips(edit.clips),
      });
      setSaved(previous=>({...previous,[active.id]:profile}));setEdit(null);setFeedback("บันทึกใน WhaleBuddy แล้ว");
    }catch(e){setError(e instanceof Error?e.message:"บันทึกไม่ได้");}
    finally{setBusy(false);}
  }
  return <section className="wb-tier" aria-labelledby="creator-tier-title">
    <div className="wb-tier-hero"><div>
      <span className="wb-tier-eyebrow"><Users size={15} aria-hidden/> PRODUCT GMV MAX / CREATOR SHORTLIST</span>
      <h3 id="creator-tier-title">Creator Tier</h3>
      <p>ผู้ติดตามและยอดวิวกลางจากโปรไฟล์ที่ทีมบันทึกใน WhaleBuddy</p>
    </div><span className="wb-tier-source">TOP {rows.length} · ยอดขายจาก TikTok</span></div>
    <div className="wb-tier-cards">{creatorTiers.map(item=><button type="button" key={item.id} aria-pressed={tier===item.id}
      onClick={()=>setTier(tier===item.id?"all":item.id)}><span><strong>{item.label}</strong><small>{item.range} ผู้ติดตาม</small></span>
      <b>{merged.filter(row=>row.tier===item.id).length}</b></button>)}</div>
    <div className="wb-tier-controls">
      <label>Tier <select value={tier} onChange={e=>setTier(e.target.value as typeof tier)}>
        <option value="all">ทุก Tier</option>{Object.entries(tierName).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>เรียงตาม <select value={sort} onChange={e=>setSort(e.target.value as Sort)}>
        <option value="sales">ยอดขาย</option><option value="followers">ผู้ติดตาม</option><option value="views">ยอดวิวกลาง</option>
      </select></label>
    </div>
    <p className="wb-tier-note">ตรวจตัวเลขจาก TikTok แล้วกรอกใน WhaleBuddy · Tier ใช้จำนวนผู้ติดตาม หากค่าประมาณคาบเส้นแบ่ง ระบบจะแสดง “ยังไม่จัด Tier”</p>
    <div className="wb-tier-scroll" tabIndex={0} role="region" aria-label="ตาราง Creator Tier">
      <table><thead><tr><th>Creator</th><th>Tier</th><th>ผู้ติดตาม (ทีมตรวจ)</th><th>ผู้ติดตาม (TikTok One)</th><th>ยอดวิวกลาง</th><th>แหล่งและวันที่ตรวจ</th><th>ยอดขาย</th><th>คลิปยอดสูงสุด</th><th>โปรไฟล์</th></tr></thead>
      <tbody>{ranked.map(row=>{
        const result = marketplace[row.id];
        const proof = row.profileProof;
        return <tr key={row.id}>
        <th scope="row">{row.profile?<a href={row.profile.profileUrl} target="_blank" rel="noopener noreferrer">{row.name}</a>:row.name}</th>
        <td><span className={"wb-tier-badge "+row.tier}>{tierName[row.tier]}</span></td>
        <td>{row.profile?.followerCount==null?"ไม่ทราบ":row.profile.approximate?"≈ "+row.profile.followerText:number.format(row.profile.followerCount)}</td>
        <td>
          {proof ? <button type="button" className="wb-text-button" disabled={checking !== null}
            onClick={() => void checkFollowers(row.id, proof)}>
            {checking === row.id ? "กำลังตรวจ" : "ตรวจจาก TikTok One"}<span className="sr-only"> {row.name}</span>
          </button> : <small>ยังไม่มีคลิปอ้างอิง</small>}
          <small role="status" style={{ display: "block" }}>{result?.status === "available"
            ? <>{number.format(result.followersCount)}<br/>TikTok One · ตรวจ {lookupDate.format(new Date(result.checkedAt))}</>
            : result && marketplaceMessages[result.status]}</small>
        </td>
        <td>{row.profile?.medianViews==null?"ไม่ทราบ":<>{number.format(row.profile.medianViews)}<br/><small>{row.profile.clipCount==null?"ไม่ทราบจำนวนคลิป":row.profile.clipCount+" คลิป"}</small></>}</td>
        <td>{row.profile?<>{row.profile.viewsSource==="public-clip-sample"?"คลิปสาธารณะที่ทีมตรวจ":"ทีมตรวจและกรอก"}<br/>{row.profile.checkedOn}</>:"—"}</td>
        <td>{row.grossRevenue==null?"ไม่ทราบ":number.format(row.grossRevenue)+(currency?" "+currency:"")}</td>
        <td>{row.videoId?<a href={`https://www.tiktok.com/@/video/${row.videoId}`} target="_blank" rel="noopener noreferrer">ดูคลิป <ExternalLink size={13} aria-hidden/></a>:"—"}</td>
        <td>{row.profileProof?<button type="button" className="wb-text-button" aria-expanded={edit?.id===row.id} onClick={()=>open(row)}>
          {row.profile?"แก้ไข":"เพิ่มข้อมูล"}<span className="sr-only"> {row.name}</span>
        </button>:<small>ยังไม่มีคลิปอ้างอิง</small>}</td>
      </tr>})}</tbody></table>
      {!ranked.length&&<p className="wb-tier-note wb-tier-empty">ยังไม่มี Creator ใน Tier นี้</p>}
    </div>
    {active&&edit&&<form onSubmit={save} className="wb-tier-editor" aria-label={"ข้อมูลโปรไฟล์ "+active.name}>
      <strong>{active.name}</strong>
      <label>ลิงก์โปรไฟล์ TikTok<input type="url" required value={edit.profileUrl} onChange={e=>setEdit({...edit,profileUrl:e.target.value})}/></label>
      <label>ลิงก์เต็มของคลิปอ้างอิงจากรายงาน<input type="url" required value={edit.verifiedPostUrl} onChange={e=>setEdit({...edit,verifiedPostUrl:e.target.value})}/></label>
      <label>วันที่ตรวจ<input type="date" required value={edit.checkedOn} onChange={e=>setEdit({...edit,checkedOn:e.target.value})}/></label>
      <label>จำนวนผู้ติดตาม<input type="text" placeholder="เช่น 12.5K หรือ 12540" value={edit.followers} onChange={e=>setEdit({...edit,followers:e.target.value})}/></label>
      <label>ยอดวิวกลางที่ตรวจได้<input type="number" min="0" step="0.5" disabled={Boolean(edit.clips.trim())} value={edit.median} onChange={e=>setEdit({...edit,median:e.target.value})}/></label>
      <label>จำนวนคลิปที่ใช้หาค่ากลาง<input type="number" min="1" max="20" disabled={Boolean(edit.clips.trim())} value={edit.count} onChange={e=>setEdit({...edit,count:e.target.value})}/></label>
      <label className="wb-tier-wide">ยอดวิวคลิปสาธารณะรายคลิป <small>รูปแบบหนึ่งคลิปต่อบรรทัด วันที่เผยแพร่ ลิงก์คลิป ยอดวิว · ระบบใช้ 20 คลิปล่าสุดที่ไม่ซ้ำ</small>
        <textarea rows={4} value={edit.clips} onChange={e=>setEdit({...edit,clips:e.target.value})}/></label>
      <label className="wb-tier-wide"><span><input type="checkbox" required checked={edit.verified} onChange={e=>setEdit({...edit,verified:e.target.checked})}/> ตรวจแล้วว่าโปรไฟล์เป็นเจ้าของคลิปอ้างอิง และคลิปที่นำมาคำนวณเป็นคลิปสาธารณะของบัญชีนี้</span></label>
      <button type="submit" disabled={busy} className="wb-tier-save">บันทึก</button>
      <button type="button" disabled={busy} className="wb-text-button" onClick={()=>{setEdit(null);setError("");}}>ยกเลิก</button>
      {error&&<p role="alert">{error}</p>}
    </form>}
    {feedback&&<p role="status" className="wb-tier-note">{feedback}</p>}
  </section>;
}
