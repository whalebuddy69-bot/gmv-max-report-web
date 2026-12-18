import type JSZip from "jszip";

import { maxCreativeFileSize, maxCreativeRows, summarizeCreativeAuthorization } from "./creativeAuthorization";

type ZipEntry = JSZip.JSZipObject;
type Stream = JSZip.JSZipStreamHelper<Uint8Array>;
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

function readXml(entry: ZipEntry, maxBytes: number) {
  return new Promise<Document>((resolve, reject) => {
    // Stream the selected members so even an incorrect ZIP size header cannot defeat the limit.
    const stream = (entry as ZipEntry & { internalStream(type: "uint8array"): Stream }).internalStream("uint8array");
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const parts: string[] = [];
    let bytes = 0;
    stream.on("data", chunk => {
      bytes += chunk.length;
      try {
        if (bytes > maxBytes) throw Error("โครงสร้างไฟล์มีขนาดใหญ่เกินกำหนด");
        parts.push(decoder.decode(chunk, { stream: true }));
      } catch (error) {
        stream.pause();
        reject(error);
      }
    }).on("error", reject).on("end", () => {
      try {
        parts.push(decoder.decode());
        const xml = parts.join("");
        if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("รูปแบบ XML ในไฟล์ไม่รองรับ");
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        if (doc.documentElement.namespaceURI !== ns) throw Error("รูปแบบ XML ในไฟล์ไม่รองรับ");
        resolve(doc);
      } catch (error) { reject(error); }
    }).resume();
  });
}

function elements(root: Document | Element, tag: string) {
  return root.getElementsByTagNameNS(ns, tag);
}
function cellText(element: Element) {
  return Array.from(elements(element, "t"), part => part.textContent ?? "").join("");
}

export async function readCreativeAuthorizationWorkbook(file: File) {
  if (!/\.xlsx$/i.test(file.name) || file.size > maxCreativeFileSize) {
    throw Error("เลือกไฟล์ Creatives .xlsx ขนาดไม่เกิน 5 MB");
  }
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const sheets = zip.filter(path => /^xl\/worksheets\/sheet\d+\.xml$/.test(path));
  const [worksheet] = sheets;
  if (!worksheet || sheets.length !== 1) throw Error("ต้องใช้ไฟล์ Creatives ที่มีชีตข้อมูลเดียว");
  const stringTable = zip.file("xl/sharedStrings.xml");
  const [sheet, shared] = await Promise.all([
    readXml(worksheet, 24 * 1024 * 1024),
    stringTable ? readXml(stringTable, 12 * 1024 * 1024) : null,
  ]);
  const strings = shared ? Array.from(elements(shared, "si"), cellText) : [];
  const rows = elements(sheet, "row");
  if (rows.length > maxCreativeRows + 1) throw Error("ไฟล์เกิน 30,000 แถว กรุณาแบ่งช่วงรายงาน");
  const data = Array.from(rows, row => {
    const values = Array<string | number | null>(64).fill(null);
    for (const cell of elements(row, "c")) {
      const address = /^([A-Z]{1,2})\d+$/.exec(cell.getAttribute("r") ?? "");
      if (!address?.[1]) continue;
      const index = Array.from(address[1]).reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      if (index >= values.length || elements(cell, "f").length) continue;
      const type = cell.getAttribute("t");
      const raw = elements(cell, "v")[0]?.textContent;
      if (type === "inlineStr") values[index] = cellText(cell);
      else if (type === "s" && raw && /^\d+$/.test(raw)) values[index] = strings[Number(raw)] ?? null;
      else if (type === "str") values[index] = raw || null;
      else if ((!type || type === "n") && raw && Number.isFinite(Number(raw))) values[index] = Number(raw);
    }
    return values;
  });
  return summarizeCreativeAuthorization(data);
}
