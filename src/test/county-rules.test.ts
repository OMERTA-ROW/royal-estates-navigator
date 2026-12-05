import { describe, expect, it } from "vitest";
import { getCountyRules, getCountyRulesOrNull, resolveCountyKey } from "@/lib/county-rules";

describe("County registry and strict lookup", () => {
  it("resolves DeKalb County variants to dekalb_ga", () => {
    expect(resolveCountyKey("dekalb_ga")).toBe("dekalb_ga");
    expect(resolveCountyKey("DeKalb County, GA")).toBe("dekalb_ga");
    expect(resolveCountyKey("DeKalb County Georgia")).toBe("dekalb_ga");
    expect(resolveCountyKey("DeKalb")).toBe("dekalb_ga");
    expect(getCountyRules("DeKalb County, GA").countyKey).toBe("dekalb_ga");
  });

  it("rejects unknown counties instead of falling back to DeKalb", () => {
    expect(resolveCountyKey("Fulton County, GA")).toBeNull();
    expect(resolveCountyKey("Gwinnett")).toBeNull();
    expect(resolveCountyKey("")).toBeNull();
    expect(resolveCountyKey(null)).toBeNull();
    expect(getCountyRulesOrNull("Fulton County, GA")).toBeNull();
    expect(() => getCountyRules("Fulton County, GA")).toThrow(/Unsupported or unknown county/i);
    expect(() => getCountyRules("")).toThrow(/Unsupported or unknown county/i);
  });
});