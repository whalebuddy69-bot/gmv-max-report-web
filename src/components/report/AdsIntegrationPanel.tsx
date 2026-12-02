import { useRef, useState } from "react";
import { z } from "zod";
import { http, request } from "@/api/client";
import { Button } from "@/components/ui/button";
import type { StoreAuthorizationRow } from "@/types/storeAuth";

const base = "/ads/integration-readiness";
const shopMessages = {
  verified_read: "อ่านข้อมูลร้านผ่าน TikTok API ได้ และ TikTok ระบุว่าเป็นบัญชีหลักของร้าน",
  unverified_shop: "ไม่พบร้านนี้ผ่านบัญชีโฆษณาที่เลือก หรือข้อมูลร้านซ้ำ",
  different_primary: "บัญชีที่เลือกไม่ใช่บัญชี GMV Max หลักของร้าน",
  gmv_max_unavailable: "ร้านนี้ยังไม่พร้อมใช้งาน GMV Max",
  unverified_binding: "ยังยืนยันบัญชีหลักหรือสิทธิ์ Business Center ไม่ได้",
  provider_unavailable: "อ่านข้อมูลสดจาก TikTok API ไม่สำเร็จ ลองใหม่หรือตรวจสิทธิ์บัญชี",
} as const;
const shop = z.object({
  advertiserId: z.string(), storeId: z.string(), writeEnabled: z.literal(false),
  status: z.enum(["verified_read", "unverified_shop", "different_primary", "gmv_max_unavailable", "unverified_binding", "provider_unavailable"]),
});
const mcp = z.discriminatedUnion("status", [
  z.object({ status: z.literal("discovered"), toolCount: z.number().int().nonnegative(), gmvMaxTools: z.array(z.string()), writeEnabled: z.literal(false) }),
  z.object({ status: z.literal("not_configured"), writeEnabled: z.literal(false) }),
  z.object({ status: z.literal("mcp_access_denied"), writeEnabled: z.literal(false) }),
  z.object({ status: z.literal("mcp_unavailable"), writeEnabled: z.literal(false) }),
]);

type StoreOption = Pick<StoreAuthorizationRow, "advertiserId" | "storeId" | "storeName">;

export function AdsIntegrationPanel({ stores }: { stores: StoreOption[] }) {
  const [selection, setSelection] = useState("");
  const [shopResult, setShopResult] = useState("");
  const [shopLoading, setShopLoading] = useState(false);
  const [mcpResult, setMcpResult] = useState("");
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const running = useRef({ shop: false, mcp: false });
  const key = (row: StoreOption) => row.advertiserId + ":" + row.storeId;
  const selected = stores.find((row) => key(row) === selection);

  async function probeShop() {
    if (!selected || running.current.shop) return;
    const { advertiserId, storeId } = selected;
    running.current.shop = true;
    setShopLoading(true);
    setShopResult("");
    try {
      const result = await request(shop, base + "/shop", () => http.get(base + "/shop", { params: { advertiserId, storeId } }));
      setShopResult(result.advertiserId === advertiserId && result.storeId === storeId
        ? shopMessages[result.status]
        : "ผลไม่ตรงกับร้านและบัญชีที่เลือก");
    } catch (err) {
      setShopResult(err instanceof Error ? err.message : "ตรวจ TikTok API ไม่สำเร็จ");
    } finally {
      running.current.shop = false;
      setShopLoading(false);
    }
  }

  async function probeMcp() {
    if (running.current.mcp) return;
    running.current.mcp = true;
    setMcpLoading(true);
    setMcpResult("");
    setMcpTools([]);
    try {
      const result = await request(mcp, base + "/mcp", () => http.get(base + "/mcp"));
      switch (result.status) {
        case "discovered":
          setMcpResult(`อ่านรายการเครื่องมือ MCP ได้ ${result.toolCount} รายการ ไม่ได้ยืนยันสิทธิ์รายร้านหรือสิทธิ์สร้างแคมเปญ`);
          setMcpTools(result.gmvMaxTools);
          break;
        case "not_configured": setMcpResult("ยังไม่ได้ตั้งสิทธิ์เชื่อม TikTok MCP บนเซิร์ฟเวอร์"); break;
        case "mcp_access_denied": setMcpResult("TikTok MCP ไม่อนุญาตการเข้าถึง ตรวจสิทธิ์ของการเชื่อมต่อ"); break;
        case "mcp_unavailable": setMcpResult("ยังอ่านรายการเครื่องมือ TikTok MCP ไม่สำเร็จ"); break;
      }
    } catch (err) {
      setMcpResult(err instanceof Error ? err.message : "ตรวจ TikTok MCP ไม่สำเร็จ");
    } finally {
      running.current.mcp = false;
      setMcpLoading(false);
    }
  }

  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">ตรวจการเชื่อมต่อ TikTok API / MCP (อ่านอย่างเดียว)</summary>
      <div className="mt-3 space-y-3 text-sm">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-col gap-1">
            ร้านค้าและบัญชีโฆษณา
            <select className="max-w-full rounded border border-border bg-background p-2" value={selection}
              disabled={shopLoading} onChange={(event) => { setSelection(event.target.value); setShopResult(""); }}>
              <option value="">เลือกร้านค้า</option>
              {stores.map((row) => (
                <option key={key(row)} value={key(row)}>{row.storeName} · {row.advertiserId} · {row.storeId}</option>
              ))}
            </select>
          </label>
          <Button size="sm" variant="outline" disabled={!selected || shopLoading} onClick={() => void probeShop()}>
            {shopLoading ? "กำลังตรวจ API…" : "ตรวจ API ของร้าน"}
          </Button>
        </div>
        {shopResult && selected && <p role="status">{selected.storeName} · {selected.advertiserId}: {shopResult}</p>}
        <Button size="sm" variant="outline" disabled={mcpLoading} onClick={() => void probeMcp()}>
          {mcpLoading ? "กำลังตรวจ MCP…" : "ตรวจรายการเครื่องมือ MCP"}
        </Button>
        {mcpResult && <p role="status">{mcpResult}</p>}
        {mcpTools.length > 0 && <p className="break-words text-xs text-muted-foreground">{mcpTools.join(" · ")}</p>}
      </div>
    </details>
  );
}
