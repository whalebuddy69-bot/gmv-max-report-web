import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AdsIntegrationPanel } from "./AdsIntegrationPanel";

it("uses an exact store and advertiser pair and leaves the API check disabled until selected", () => {
  const row = { storeId: "100", advertiserId: "200", storeName: "Pilot Shop" };
  const html = renderToStaticMarkup(<AdsIntegrationPanel stores={[row]} />);
  expect(html).toContain('value="200:100"');
  expect(html).toContain("Pilot Shop · 200 · 100");
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>ตรวจ API ของร้าน/);
  expect(html).toContain("ตรวจรายการเครื่องมือ MCP");
  expect(html).not.toContain("สร้างแคมเปญ");
});
