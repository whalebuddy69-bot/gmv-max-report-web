import {describe,expect,it} from "vitest";
import {overviewPngFilename} from "./overviewPng";
describe("Overview PNG filename",()=>{
  const scope={account:"ร้านค้า Example / Team",shop:"Shop",from:"2026-12-01",to:"2026-12-24",compareFrom:"2026-11-07",compareTo:"2026-11-30"};
  it("preserves Thai names and exact range without path separators",()=>{
    expect(overviewPngFilename(scope)).toBe("WhaleBuddy-Overview-ร้านค้า Example _ Team-2026-12-01_2026-12-24.png");
    expect(overviewPngFilename({...scope,account:"../ A\\B:?"})).not.toMatch(/[/\\:?]/);
  });
});
