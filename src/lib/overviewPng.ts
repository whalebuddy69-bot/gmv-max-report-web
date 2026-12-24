/** Render only the displayed report, entirely in the browser. No network requests. */
export type OverviewPngContext = {account:string;shop:string;from:string;to:string;compareFrom:string;compareTo:string;timezone?:string|null;currency?:string|null;adsComparisonBasis?:"current-campaigns"|"all-account"};
export const overviewPngFilename=(context:OverviewPngContext)=>{
  const name=context.account.replace(/[^\p{L}\p{N}\p{M} _.-]/gu,"_").trim().slice(0,75)||"account";
  return `WhaleBuddy-Overview-${name}-${context.from}_${context.to}.png`;
};
const styleProperties=[
  "display","position","top","right","bottom","left","z-index","box-sizing","width","height","min-width","min-height","max-width","max-height",
  "margin-top","margin-right","margin-bottom","margin-left","padding-top","padding-right","padding-bottom","padding-left",
  "background-color","background-image","border-top-width","border-right-width","border-bottom-width","border-left-width",
  "border-top-style","border-right-style","border-bottom-style","border-left-style",
  "border-top-color","border-right-color","border-bottom-color","border-left-color","border-radius","box-shadow",
  "color","font-family","font-size","font-weight","font-style","font-variant-numeric","line-height","letter-spacing","text-align","text-decoration-line",
  "white-space","overflow-wrap","word-break","vertical-align","opacity","visibility","overflow-x","overflow-y",
  "flex-direction","flex-wrap","flex-grow","flex-shrink","flex-basis","justify-content","justify-items","align-content","align-items","align-self",
  "grid-template-columns","grid-template-rows","grid-column-start","grid-column-end","grid-row-start","grid-row-end","column-gap","row-gap",
  "border-collapse","border-spacing","table-layout","list-style-type","object-fit","transform","transform-origin",
  "fill","fill-opacity","stroke","stroke-width","stroke-opacity","stroke-linecap","stroke-linejoin","stroke-dasharray","text-anchor","dominant-baseline",
] as const;
const svgNamespace="http://www.w3.org/2000/svg";
function staticStyles(node:Element){
  const style=getComputedStyle(node);
  const inline=(node as HTMLElement|SVGElement).style;
  if(!inline)return;
  for(const prop of styleProperties){
    if(node.namespaceURI===svgNamespace){
      if(["transform","transform-origin"].includes(prop))continue;
      // Outer chart SVG must retain measured stage dimensions when CSS rules are removed.
      if(["width","height","min-width","max-width","min-height","max-height"].includes(prop)&&!node.matches("svg.recharts-surface"))continue;
    }
    const value=style.getPropertyValue(prop);
    // Never inline external asset URLs. Recharts references its own SVG ids through attrs.
    if(value&&!value.includes("url("))inline.setProperty(prop,value);
  }
}
function staticSvg(svg:SVGSVGElement){
  const width=svg.getAttribute("width"),height=svg.getAttribute("height");
  if(!svg.getAttribute("viewBox")&&width&&height&&Number(width)>0&&Number(height)>0)svg.setAttribute("viewBox",`0 0 ${width} ${height}`);
}
function replaceTag(node:Element,tag:string){
  const replacement=document.createElement(tag);
  for(const attr of Array.from(node.attributes))replacement.setAttribute(attr.name,attr.value);
  while(node.firstChild)replacement.append(node.firstChild);
  node.replaceWith(replacement);
  return replacement;
}
export function makeOverviewSnapshot(root:HTMLElement,context:OverviewPngContext){
  const summary=root.querySelector(".wb-account-summary");
  const cards=root.querySelector(".wb-overview-grid");
  if(!summary||!cards||!summary.querySelector(".wb-summary-kpis"))throw new Error("ยังไม่มีข้อมูลสรุปให้ส่งออก");
  const snapshot=document.createElement("div");
  snapshot.className="wb-performance wb-png-report";
  const heading=document.createElement("header");
  heading.className="wb-png-heading";
  const append=(tag:string,text:string)=>{const element=document.createElement(tag);element.textContent=text;heading.append(element);};
  append("h1","WhaleBuddy · TikTok Overview");
  append("h2",context.account);
  append("p",`ช่วงรายงาน ${context.from} – ${context.to}   |   เปรียบเทียบ ${context.compareFrom} – ${context.compareTo}`);
  append("p",`สรุป GMV Max: ทุกร้านที่มีสิทธิ์   |   การ์ดด้านล่าง: ${context.shop||"ยังไม่ได้เลือกร้านค้า"}${context.currency?` · ${context.currency}`:""}${context.timezone?` · ${context.timezone}`:""}`);
  if(context.adsComparisonBasis)append("p",context.adsComparisonBasis==="current-campaigns"?"Ads Manager: เทียบชุดแคมเปญเดียวกันจากช่วงปัจจุบัน":"Ads Manager: ข้อมูลย้อนหลังทั้งบัญชี");
  snapshot.append(heading,summary.cloneNode(true),cards.cloneNode(true));
  snapshot.querySelectorAll(".wb-overview-ads-basis-controls").forEach(node=>node.remove());
  snapshot.querySelectorAll("details").forEach(d=>{
    if(!d.open||d.classList.contains("wb-kpi-settings"))d.remove();
    else {const label=d.querySelector("summary");if(label)replaceTag(label,"p");replaceTag(d,"div");}
  });
  snapshot.querySelectorAll("button").forEach(button=>{
    if(button.classList.contains("wb-selectable-kpi")||(button.classList.contains("wb-trend-chip")&&button.getAttribute("aria-pressed")==="true"))replaceTag(button,"div");
    else button.remove();
  });
  snapshot.querySelectorAll(".recharts-tooltip-wrapper, .recharts-cursor, script, iframe, img, video, audio, input, select, textarea, a").forEach(node=>node.remove());
  // A long currency total cannot stay readable inside a small donut hole.
  // Keep its exact value in the same chart card, directly below the donut.
  snapshot.querySelectorAll<HTMLElement>(".wb-spend-center").forEach(center=>{
    const amount=center.querySelector("strong")?.textContent?.trim()??"";
    const donut=center.closest(".wb-spend-donut");
    if(donut&&amount.length>11){center.classList.add("wb-png-donut-total");donut.after(center);}
  });
  snapshot.querySelectorAll("svg").forEach(staticSvg);
  // Recharts IDs would collide with the original visible charts during measurement.
  const idMap=new Map<string,string>();
  snapshot.querySelectorAll("[id]").forEach(node=>{const id=node.id;const newId="wb-png-"+id;idMap.set(id,newId);node.id=newId;});
  snapshot.querySelectorAll("*").forEach(node=>{
    for(const attr of Array.from(node.attributes)){
      if(attr.name.startsWith("on"))node.removeAttribute(attr.name);
      else if(attr.value.includes("url(#"))node.setAttribute(attr.name,attr.value.replace(/url\(#([^)]*)\)/g,(_,id:string)=>`url(#${idMap.get(id)??id})`));
    }
  });
  return snapshot;
}
const numericSelector=[
  ".wb-trend-chip",
  ".wb-overview-card .wb-source-title > div > h3",
  ".wb-overview-card .wb-source-title > div > p",
  ".wb-summary-metric > strong",
  ".wb-summary-previous",
  ".wb-overview-metrics .wb-metric-value",
  ".wb-trend-table td",
  ".wb-spend-center strong",
  ".wb-spend-key strong",
  ".wb-sales-key small",
  ".wb-sales-incomplete strong",
].join(",");
/** Fit the actual text width to the measured export rail; never truncate or round the value. */
export function fitOverviewPngNumbers(snapshot:HTMLElement){
  const nodes=Array.from(snapshot.querySelectorAll<HTMLElement>(numericSelector));
  let resized=0,overflow=0;
  for(const node of nodes){
    // Separate the baht glyph visually without changing any digit or decimal.
    for(const child of Array.from(node.childNodes)){
      if(child.nodeType===Node.TEXT_NODE&&child.textContent)child.textContent=child.textContent.replace(/฿(?=-?\d)/g,"฿ ").replace(/· (?=[A-Z]{3}$)/g,"· ");
    }
    const range=document.createRange();range.selectNodeContents(node);
    const width=()=>{
      const style=getComputedStyle(node),bounds=node.getBoundingClientRect();
      return Math.max(0,bounds.width-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0)-(parseFloat(style.borderLeftWidth)||0)-(parseFloat(style.borderRightWidth)||0));
    };
    let current=range.getBoundingClientRect().width,available=width();
    const initial=parseFloat(getComputedStyle(node).fontSize);
    if(current>available&&available>0&&initial>0){
      resized++;
      // Re-measure after each adjustment because the browser may use a fallback Thai glyph.
      for(let tries=0;tries<3&&current>available+.5;tries++){
        const size=parseFloat(getComputedStyle(node).fontSize);
        node.style.fontSize=Math.max(5,Math.floor(size*(available-1)/current*10)/10)+"px";
        current=range.getBoundingClientRect().width;available=width();
      }
    }
    if(current>available+1&&available>0)overflow++;
  }
  return {count:nodes.length,resized,overflow};
}
async function rasterize(svg:string,width:number,height:number):Promise<Blob>{
  const image=new Image();
  // A data URI stays local and permits canvas readback of SVG foreignObject in Chromium.
  const url="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("สร้างภาพนานเกินไป")),12000);image.onload=()=>{clearTimeout(timer);resolve()};image.onerror=()=>{clearTimeout(timer);reject(new Error("เบราว์เซอร์แปลงภาพไม่สำเร็จ"))};image.src=url;});
  const scale=Math.min(2,Math.sqrt(22_000_000/(width*height)),8192/Math.max(width,height));
  if(scale<1)throw new Error("รายงานยาวเกินไป ลองปิดตารางรายวันก่อน");
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("เบราว์เซอร์ไม่รองรับการสร้างภาพ");
  ctx.fillStyle="#f3f6fb";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("บันทึกภาพไม่สำเร็จ")),"image/png"));
}
export async function renderOverviewPng(root:HTMLElement,context:OverviewPngContext):Promise<Blob>{
  // Clone synchronously before waiting for fonts: the exported result is the on-screen snapshot at click time.
  const snapshot=makeOverviewSnapshot(root,context);
  const stage=document.createElement("div");
  stage.className="wb-png-stage";
  stage.setAttribute("aria-hidden","true");stage.inert=true;
  stage.append(snapshot);document.body.append(stage);
  try{
    await document.fonts.ready;
    fitOverviewPngNumbers(snapshot);
    const width=Math.ceil(snapshot.scrollWidth),height=Math.ceil(snapshot.scrollHeight);
    if(width<1||height<1||width>2000||height>8192)throw new Error("ขนาดรายงานไม่รองรับ");
    [snapshot,...Array.from(snapshot.querySelectorAll("*"))].forEach(staticStyles);
    snapshot.style.width=`${width}px`;snapshot.style.height=`${height}px`;
    snapshot.style.overflow="visible";
    snapshot.setAttribute("xmlns","http://www.w3.org/1999/xhtml");
    const markup=new XMLSerializer().serializeToString(snapshot);
    const svg=`<svg xmlns="${svgNamespace}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
    return await rasterize(svg,width,height);
  }finally{stage.remove();}
}
export async function downloadOverviewPng(root:HTMLElement,context:OverviewPngContext){
  const blob=await renderOverviewPng(root,context);
  const url=URL.createObjectURL(blob);
  try{const link=document.createElement("a");link.href=url;link.download=overviewPngFilename(context);document.body.append(link);link.click();link.remove();}
  finally{setTimeout(()=>URL.revokeObjectURL(url),30_000);}
}
