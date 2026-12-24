import {describe,expect,it} from "vitest";
import {deltaTone,deltaTextTone} from "./deltaTone";
describe("signed comparison colors",()=>{
  it("uses sign only, not metric direction",()=>{
    expect(deltaTone(3)).toBe("positive");expect(deltaTone(-3)).toBe("negative");
    expect(deltaTone(0)).toBe("neutral");expect(deltaTone(null)).toBe("neutral");expect(deltaTone(NaN)).toBe("neutral");
    expect(deltaTone(.03)).toBe("positive");expect(deltaTone(-.03)).toBe("negative");
    expect(deltaTone(.001)).toBe("neutral");
  });
  it("accepts localized signed prefix",()=>{expect(deltaTextTone("▲ +2.1%")).toBe("positive");expect(deltaTextTone("▼ −2.1%")).toBe("negative");expect(deltaTextTone("= 0%")).toBe("neutral");expect(deltaTextTone("—")).toBe("neutral");});
});
