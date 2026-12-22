import PptxGenJS from "pptxgenjs";
import type { ReportPage } from "./weeklySlides";

export function makeWeeklyPowerPoint(pages: ReportPage[], report: string) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "WB_16X9", width: 10, height: 5.625 });
  pptx.layout = "WB_16X9";
  pptx.title = report;
  pptx.author = "Whalebuddy";
  pptx.subject = "TikTok Ads & GMV Max Performance Report";
  const inch = (pt: number) => pt / 72;
  for (const page of pages) {
    const slide = pptx.addSlide();
    slide.background = { color: page.background };
    for (const element of page.elements) {
      const b = { x: inch(element.x), y: inch(element.y), w: inch(element.w), h: inch(element.h) };
      if (element.kind === "box") {
        const corner = element.round && Math.min(b.w,b.h) > 0.22;
        slide.addShape(element.funnel ? pptx.ShapeType.trapezoid : corner ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, {
          ...b, ...(element.funnel ? { rotate: 180 } : {}), rectRadius: corner ? 0.07 : undefined,
          fill: { color: element.color }, line: { color: element.color, transparency: 100 }
        });
      } else if (element.kind === "line") {
        slide.addShape(pptx.ShapeType.line,{...b,flipV:element.flipV,line:{color:element.color,width:element.stroke,beginArrowType:undefined,endArrowType:undefined}});
      } else if (element.kind === "dot") {
        slide.addShape(pptx.ShapeType.ellipse,{...b,fill:{color:element.color},line:{color:"FFFFFF",width:.5}});
      } else if (element.kind === "picture") {
        slide.addImage({ ...b, data: element.data, hyperlink: { url: element.url } });
      } else {
        slide.addText(element.text, { ...b, fontFace: "Sarabun", fontSize: element.size,
          bold: element.bold, color: element.color, ...(element.url ? { hyperlink: { url: element.url } } : {}), margin: 0, valign: "middle", wrap: false, fit: "shrink", lang: "th-TH" });
      }
    }
  }
  return pptx;
}
export function weeklyPowerPointFilename(shop: string, from: string, to: string) {
  const label = shop.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").trim().replace(/\s+/g,"-").slice(0, 65) || "Shop";
  return "Whalebuddy-Report-" + label + "-" + (from===to?from:from+"_to_"+to) + ".pptx";
}
