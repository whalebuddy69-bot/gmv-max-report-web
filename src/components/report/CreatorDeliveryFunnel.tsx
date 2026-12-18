import { useState } from "react";
import type { fetchProductRankings } from "@/api/performance";

type Clip = NonNullable<Awaited<ReturnType<typeof fetchProductRankings>>["deliveredClips"]>[number];
const stages = ["Awareness", "Consideration", "Conversion"] as const;
type Stage = typeof stages[number];
const format = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
export function CreatorDeliveryFunnel({clips,storageKey,currency}:{clips:Clip[];storageKey:string;currency:string|null}) {
  const [tags,setTags]=useState<Record<string,Stage>>(()=>{
    try {
      return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(storageKey)??"{}"))
        .filter(([,value])=>stages.includes(value as Stage))) as Record<string,Stage>;
    } catch { return {}; }
  });
  const creators=[...new Map(clips.map(clip=>[clip.creatorId,clip.name])).entries()];
  const [limit,setLimit]=useState(20);
  function tag(id:string,value:string) {
    const next={...tags};
    if(stages.includes(value as Stage))next[id]=value as Stage;
    else delete next[id];
    setTags(next);
    try {localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Tag remains within the current page. */}
  }
  return <section className="wb-panel wb-panel-padded" aria-labelledby="creator-funnel-heading">
    <div className="wb-section-heading"><div><h3 id="creator-funnel-heading">Creator Funnel</h3>
      <p>นับ Creator ไม่ซ้ำ · Stage ที่เลือกเป็นการจัดของทีมในเบราว์เซอร์นี้</p></div></div>
    <div className="wb-delivery-funnel" role="list">
      {[...stages,"ยังไม่จัด Funnel"].map((stage,i)=>{
        const count=creators.filter(([id])=>(tags[id]??"ยังไม่จัด Funnel")===stage).length;
        return <div key={stage} role="listitem"><strong>{stage}</strong>
          <div className="wb-product-track" aria-hidden="true"><span style={{width:(creators.length?100*count/creators.length:0)+"%",background:["#0239e8","#3768e9","#12a5a0","#9aaacb"][i]}} /></div>
          <span>{format.format(count)} คน</span>
        </div>;
      })}
    </div>
    <h3>Creator ที่ตรวจพบการใช้จ่ายโฆษณา</h3>
    <p className="wb-note">ค่าแอดใช้ยืนยันการยิงระดับคลิป · ยอดขายรายงานแยกจากค่าแอด</p>
    {!clips.length?<p>ยังไม่พบคลิปที่ยืนยันการยิงและชื่อ Creator ได้ในช่วงนี้</p>:
    <div className="wb-insight-scroll"><table className="wb-insight-table" aria-label="คลิป Creator ที่นำไปยิง">
      <thead><tr><th>Creator</th><th>คลิป</th><th>ค่าแอด</th><th>ยอดขาย</th><th>Funnel</th></tr></thead>
      <tbody>{clips.slice(0,limit).map(clip=><tr key={clip.creatorId+":"+clip.postId}>
        <th scope="row">{clip.name}</th>
        <td><a className="wb-video-link" href={`https://www.tiktok.com/@/video/${clip.postId}`} target="_blank" rel="noopener noreferrer">เปิดคลิป</a></td>
        <td>{format.format(clip.cost)} {currency}</td>
        <td>{clip.grossRevenue==null?"ไม่ทราบ":format.format(clip.grossRevenue)+" "+(currency??"")}</td>
        <td><select aria-label={"Funnel ของ "+clip.name} value={tags[clip.creatorId]??""} onChange={e=>tag(clip.creatorId,e.target.value)}>
          <option value="">ยังไม่จัด Funnel</option>{stages.map(stage=><option key={stage}>{stage}</option>)}
        </select></td>
      </tr>)}</tbody>
    </table></div>}
    {clips.length>limit&&<button type="button" className="wb-text-button" onClick={()=>setLimit(limit+20)}>แสดงคลิปเพิ่ม</button>}
  </section>;
}
